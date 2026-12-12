"""Form CRUD business logic. Every function is scoped to the owning user.

Helpers other modules use:
    get_owned_form(db, form_id, user_id) -> Form   (raises NotFoundError)
    active_questions(form) -> list[Question]        (non-archived, ordered by position)
"""

import logging

from sqlalchemy import delete, func, select
from sqlalchemy.orm import Session

from app.exceptions import NotFoundError
from app.models import Answer, Form, Question, Response, generate_public_id, utcnow
from app.schemas.form import FormCreate, FormOut, FormSummary, FormUpdate, QuestionIn, QuestionOut
from app.services.form_templates import get_template_questions

logger = logging.getLogger(__name__)

TITLE_MAX_LENGTH = 120
COPY_SUFFIX = " (copy)"


def get_owned_form(db: Session, form_id: int, user_id: int) -> Form:
    """Return the form if it exists and belongs to ``user_id``; else raise NotFoundError (404)."""
    form = db.scalar(select(Form).where(Form.id == form_id, Form.user_id == user_id))
    if form is None:
        raise NotFoundError("Form not found")
    return form


def active_questions(form: Form) -> list[Question]:
    """Non-archived questions of ``form`` ordered by position."""
    return sorted(
        (q for q in form.questions if not q.is_archived), key=lambda q: (q.position, q.id)
    )


def to_form_out(form: Form) -> FormOut:
    """Serialize a form with its active questions only."""
    return FormOut(
        id=form.id,
        public_id=form.public_id,
        title=form.title,
        description=form.description,
        thank_you_message=form.thank_you_message,
        is_active=form.is_active,
        collect_contact=form.collect_contact,
        created_at=form.created_at,
        updated_at=form.updated_at,
        questions=[QuestionOut.model_validate(q) for q in active_questions(form)],
    )


def _new_question(data: QuestionIn, position: int) -> Question:
    return Question(
        position=position,
        type=data.type,
        label=data.label,
        help_text=data.help_text,
        required=data.required,
        options=list(data.options) if data.options is not None else None,
        is_archived=False,
    )


def list_forms(db: Session, user_id: int) -> list[FormSummary]:
    """All forms of the user, newest first, with counts from aggregate subqueries (no N+1).

    The subqueries are restricted to the user's forms so cost scales with their data.
    """
    question_counts = (
        select(Question.form_id, func.count(Question.id).label("question_count"))
        .join(Form, Form.id == Question.form_id)
        .where(Form.user_id == user_id, Question.is_archived.is_(False))
        .group_by(Question.form_id)
        .subquery()
    )
    response_stats = (
        select(
            Response.form_id,
            func.count(Response.id).label("response_count"),
            func.max(Response.submitted_at).label("last_response_at"),
        )
        .join(Form, Form.id == Response.form_id)
        .where(Form.user_id == user_id)
        .group_by(Response.form_id)
        .subquery()
    )
    stmt = (
        select(
            Form,
            func.coalesce(question_counts.c.question_count, 0),
            func.coalesce(response_stats.c.response_count, 0),
            response_stats.c.last_response_at,
        )
        .outerjoin(question_counts, question_counts.c.form_id == Form.id)
        .outerjoin(response_stats, response_stats.c.form_id == Form.id)
        .where(Form.user_id == user_id)
        .order_by(Form.created_at.desc(), Form.id.desc())
    )
    summaries: list[FormSummary] = []
    for form, question_count, response_count, last_response_at in db.execute(stmt).all():
        summaries.append(
            FormSummary(
                id=form.id,
                public_id=form.public_id,
                title=form.title,
                is_active=form.is_active,
                created_at=form.created_at,
                updated_at=form.updated_at,
                question_count=int(question_count),
                response_count=int(response_count),
                last_response_at=last_response_at,
            )
        )
    return summaries


def create_form(db: Session, user_id: int, data: FormCreate) -> Form:
    """Create a form; uses the template's questions when ``data.questions`` is omitted."""
    questions = (
        data.questions if data.questions is not None else get_template_questions(data.template)
    )
    form = Form(
        user_id=user_id,
        public_id=generate_public_id(),
        title=data.title,
        description=data.description,
        thank_you_message=data.thank_you_message,
        collect_contact=data.collect_contact,
        is_active=True,
    )
    form.questions = [_new_question(q, i) for i, q in enumerate(questions)]
    db.add(form)
    db.commit()
    db.refresh(form)
    logger.info("Form %s created by user %s", form.id, user_id)
    return form


def _question_ids_with_answers(db: Session, question_ids: list[int]) -> set[int]:
    if not question_ids:
        return set()
    rows = db.scalars(
        select(Answer.question_id).where(Answer.question_id.in_(question_ids)).distinct()
    )
    return set(rows)


def update_form(db: Session, form_id: int, user_id: int, data: FormUpdate) -> Form:
    """Update form fields and replace its question list in one transaction.

    Positions follow list order. Payload questions whose ``id`` matches an active question
    of this form are updated in place; others are created. Questions left out are deleted,
    or archived when they already have answers. Changing the type of a question that has
    answers archives the old question and creates a new one, so old answers stay valid.
    """
    form = get_owned_form(db, form_id, user_id)
    try:
        form.title = data.title
        form.description = data.description
        form.thank_you_message = data.thank_you_message
        form.is_active = data.is_active
        form.collect_contact = data.collect_contact
        form.updated_at = utcnow()

        existing = {q.id: q for q in form.questions if not q.is_archived}
        answered = _question_ids_with_answers(db, list(existing))
        kept: set[int] = set()

        for position, q_in in enumerate(data.questions):
            current = existing.get(q_in.id) if q_in.id is not None else None
            if current is not None and current.type != q_in.type and current.id in answered:
                current = None  # type change on an answered question: archive + recreate
            if current is None:
                form.questions.append(_new_question(q_in, position))
                continue
            kept.add(current.id)
            current.position = position
            current.type = q_in.type
            current.label = q_in.label
            current.help_text = q_in.help_text
            current.required = q_in.required
            current.options = list(q_in.options) if q_in.options is not None else None

        for qid, question in existing.items():
            if qid in kept:
                continue
            if qid in answered:
                question.is_archived = True
            else:
                form.questions.remove(question)  # delete-orphan -> DELETE

        db.commit()
    except Exception:
        db.rollback()
        raise
    db.refresh(form)
    return form


def delete_form(db: Session, form_id: int, user_id: int) -> None:
    """Delete the form; questions, responses and answers go with it (ON DELETE CASCADE)."""
    form = get_owned_form(db, form_id, user_id)
    # Core DELETE so the database cascades everything in one statement (answers reference
    # questions without ON DELETE, so the ORM must not delete loaded questions first).
    db.execute(delete(Form).where(Form.id == form.id).execution_options(synchronize_session=False))
    db.expunge(form)
    db.commit()
    logger.info("Form %s deleted by user %s", form_id, user_id)


def duplicate_form(db: Session, form_id: int, user_id: int) -> Form:
    """Copy a form and its active questions with a new public id."""
    source = get_owned_form(db, form_id, user_id)
    base_title = source.title[: TITLE_MAX_LENGTH - len(COPY_SUFFIX)]
    copy = Form(
        user_id=user_id,
        public_id=generate_public_id(),
        title=f"{base_title}{COPY_SUFFIX}",
        description=source.description,
        thank_you_message=source.thank_you_message,
        is_active=source.is_active,
        collect_contact=source.collect_contact,
    )
    copy.questions = [
        Question(
            position=i,
            type=q.type,
            label=q.label,
            help_text=q.help_text,
            required=q.required,
            options=list(q.options) if q.options is not None else None,
            is_archived=False,
        )
        for i, q in enumerate(active_questions(source))
    ]
    db.add(copy)
    db.commit()
    db.refresh(copy)
    return copy
