"""Password hashing with the ``bcrypt`` package."""

import bcrypt

# bcrypt only uses the first 72 bytes of a password; longer inputs raise in bcrypt>=4.1.
_BCRYPT_MAX_BYTES = 72


def _encode(password: str) -> bytes:
    return password.encode("utf-8")[:_BCRYPT_MAX_BYTES]


def hash_password(password: str) -> str:
    """Return a bcrypt hash of ``password`` (as a str for storage)."""
    return bcrypt.hashpw(_encode(password), bcrypt.gensalt()).decode("utf-8")


def verify_password(password: str, hashed_password: str) -> bool:
    """Return True when ``password`` matches ``hashed_password``."""
    try:
        return bcrypt.checkpw(_encode(password), hashed_password.encode("utf-8"))
    except ValueError:
        return False


# A valid hash used to equalise timing when the email is unknown.
DUMMY_PASSWORD_HASH = hash_password("dummy-password-for-timing")
