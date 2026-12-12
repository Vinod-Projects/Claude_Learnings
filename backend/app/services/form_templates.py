"""Starter question sets for new forms (``POST /forms`` with ``template``)."""

from app.models import QuestionType
from app.schemas.form import FormTemplateName, QuestionIn

_NPS_LABEL = "How likely are you to recommend us to a friend or colleague?"

_TEMPLATES: dict[str, list[QuestionIn]] = {
    "blank": [
        QuestionIn(
            type=QuestionType.RATING, label="How would you rate your experience?", required=True
        ),
    ],
    "restaurant": [
        QuestionIn(
            type=QuestionType.RATING,
            label="How would you rate your overall experience?",
            required=True,
        ),
        QuestionIn(type=QuestionType.NPS, label=_NPS_LABEL),
        QuestionIn(
            type=QuestionType.SINGLE_CHOICE,
            label="How did you dine with us today?",
            options=["Dine-in", "Takeaway", "Delivery"],
        ),
        QuestionIn(type=QuestionType.LONG_TEXT, label="What did you enjoy most?"),
        QuestionIn(type=QuestionType.LONG_TEXT, label="What could we improve?"),
    ],
    "retail": [
        QuestionIn(
            type=QuestionType.RATING,
            label="How would you rate your shopping experience?",
            required=True,
        ),
        QuestionIn(type=QuestionType.NPS, label=_NPS_LABEL),
        QuestionIn(
            type=QuestionType.SINGLE_CHOICE,
            label="Did you find what you were looking for?",
            options=["Yes", "Partly", "No"],
        ),
        QuestionIn(
            type=QuestionType.MULTI_CHOICE,
            label="What stood out today?",
            options=["Product selection", "Prices", "Staff help", "Store layout", "Checkout speed"],
        ),
        QuestionIn(type=QuestionType.LONG_TEXT, label="Anything we could do better?"),
    ],
    "service": [
        QuestionIn(
            type=QuestionType.RATING, label="How satisfied are you with our service?", required=True
        ),
        QuestionIn(type=QuestionType.NPS, label=_NPS_LABEL),
        QuestionIn(
            type=QuestionType.SINGLE_CHOICE,
            label="Was the job completed on time?",
            options=["Yes", "Slightly late", "Very late"],
        ),
        QuestionIn(
            type=QuestionType.SHORT_TEXT, label="Who helped you today?", help_text="Optional"
        ),
        QuestionIn(type=QuestionType.LONG_TEXT, label="Tell us more about your experience"),
    ],
    "event": [
        QuestionIn(
            type=QuestionType.RATING, label="How would you rate the event overall?", required=True
        ),
        QuestionIn(
            type=QuestionType.MULTI_CHOICE,
            label="Which parts did you enjoy?",
            options=["Talks", "Networking", "Venue", "Food & drinks", "Organisation"],
        ),
        QuestionIn(type=QuestionType.NPS, label="How likely are you to attend our next event?"),
        QuestionIn(type=QuestionType.LONG_TEXT, label="What was the highlight for you?"),
        QuestionIn(type=QuestionType.LONG_TEXT, label="What should we change next time?"),
    ],
}

TEMPLATE_NAMES: tuple[str, ...] = tuple(_TEMPLATES)


def get_template_questions(name: FormTemplateName) -> list[QuestionIn]:
    """Return fresh copies of the template's questions (``blank`` for unknown names)."""
    questions = _TEMPLATES.get(name, _TEMPLATES["blank"])
    return [q.model_copy(deep=True) for q in questions]
