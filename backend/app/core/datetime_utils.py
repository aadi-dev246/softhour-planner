from datetime import date, datetime, timezone
from typing import Optional
from zoneinfo import ZoneInfo

from app.core.exceptions import AppException
from app.models.user import User


def get_user_zoneinfo(user: User) -> ZoneInfo:
    """Return the user's configured ZoneInfo, defaulting to UTC."""
    tz_name = user.preferences.timezone if user.preferences and user.preferences.timezone else "UTC"
    return ZoneInfo(tz_name)


def get_user_today(user: User) -> date:
    """Return today's local calendar date in the user's configured IANA timezone."""
    return datetime.now(get_user_zoneinfo(user)).date()


def utc_now_naive() -> datetime:
    """Return current UTC datetime without tzinfo for MySQL DATETIME(6) storage."""
    return datetime.now(timezone.utc).replace(tzinfo=None)


def to_utc_naive(dt: datetime, user_tz: ZoneInfo) -> datetime:
    """Convert an aware or naive datetime to naive UTC.

    Timezone-naive inputs are interpreted in `user_tz` and rejected if they fall
    into a DST nonexistent gap or ambiguous fold.
    """
    if dt.tzinfo is not None and dt.utcoffset() is not None:
        return dt.astimezone(timezone.utc).replace(tzinfo=None)

    dt_fold0 = dt.replace(tzinfo=user_tz, fold=0)
    dt_fold1 = dt.replace(tzinfo=user_tz, fold=1)

    roundtrip = dt_fold0.astimezone(timezone.utc).astimezone(user_tz).replace(tzinfo=None)
    if roundtrip != dt:
        raise AppException(
            code="INVALID_LOCAL_TIME",
            message="The specified local time does not exist due to a daylight saving transition.",
            status_code=422,
        )

    if dt_fold0.utcoffset() != dt_fold1.utcoffset():
        raise AppException(
            code="AMBIGUOUS_LOCAL_TIME",
            message=(
                "The specified local time is ambiguous due to a daylight saving transition; "
                "please include an explicit UTC offset."
            ),
            status_code=422,
        )

    return dt_fold0.astimezone(timezone.utc).replace(tzinfo=None)


def ensure_utc_aware(dt: Optional[datetime]) -> Optional[datetime]:
    """Attach UTC tzinfo to a naive UTC datetime loaded from MySQL."""
    if dt is None:
        return None
    if dt.tzinfo is None:
        return dt.replace(tzinfo=timezone.utc)
    return dt.astimezone(timezone.utc)
