import calendar as py_calendar
from datetime import date, datetime, timedelta, timezone
from typing import Optional
from zoneinfo import ZoneInfo

from sqlalchemy import delete, select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from app.core.datetime_utils import ensure_utc_aware, get_user_zoneinfo, to_utc_naive
from app.core.exceptions import AppException, ResourceNotFoundError
from app.models.calendar_event import CalendarEvent, CalendarEventException
from app.models.task import Task
from app.models.user import User
from app.schemas.calendar import (
    CalendarEventCreate,
    CalendarEventOut,
    CalendarEventUpdate,
    CalendarRangeResponse,
    DueTaskSummary,
)

MAX_RANGE_DAYS = 93


def _get_user_event(
    db: Session, user_id: int, event_id: int, *, lock: bool = False
) -> CalendarEvent:
    stmt = select(CalendarEvent).where(
        CalendarEvent.id == event_id,
        CalendarEvent.user_id == user_id,
    )
    if lock:
        stmt = stmt.with_for_update()
    event = db.scalar(stmt)
    if event is None:
        raise ResourceNotFoundError(message="Calendar event not found.")
    return event


def _validate_range(start_utc: datetime, end_utc: datetime) -> None:
    if end_utc < start_utc:
        raise AppException(
            code="INVALID_DATE_RANGE",
            message="end_at must be greater than or equal to start_at.",
            status_code=422,
        )


def _resolve_local_to_utc_dst_safe(local_dt: datetime, user_tz: ZoneInfo) -> datetime:
    """Convert a naive local datetime to naive UTC for recurring occurrences.

    - Ordinary times keep exact wall-clock time.
    - Nonexistent spring-forward times shift forward by the DST gap while keeping
      minute offset (Python ZoneInfo fold=0 -> astimezone(UTC) achieves this).
    - Ambiguous fall-back times deterministically select the earlier occurrence (fold=0).
    """
    aware_fold0 = local_dt.replace(tzinfo=user_tz, fold=0)
    return aware_fold0.astimezone(timezone.utc).replace(tzinfo=None)


def _add_months_clamped(anchor: date, months: int, preferred_day: int) -> date:
    zero_month = anchor.month - 1 + months
    target_year = anchor.year + zero_month // 12
    target_month = zero_month % 12 + 1
    last_day = py_calendar.monthrange(target_year, target_month)[1]
    return date(target_year, target_month, min(preferred_day, last_day))


def _add_years_clamped(anchor: date, years: int, preferred_month: int, preferred_day: int) -> date:
    target_year = anchor.year + years
    last_day = py_calendar.monthrange(target_year, preferred_month)[1]
    return date(target_year, preferred_month, min(preferred_day, last_day))


def _iter_series_local_dates(
    event: CalendarEvent,
    user_tz: ZoneInfo,
    range_end_local_date: date,
):
    """Yield local occurrence dates in chronological order starting at the series anchor."""
    start_local = ensure_utc_aware(event.start_at).astimezone(user_tz)
    anchor_date = start_local.date()
    freq = event.recurrence_frequency
    interval = max(1, int(event.recurrence_interval or 1))
    end_date = event.recurrence_end_date
    max_count = event.recurrence_count

    hard_limit_date = range_end_local_date
    if end_date is not None and end_date < hard_limit_date:
        hard_limit_date = end_date

    if anchor_date > hard_limit_date:
        return

    count = 0

    if freq == "daily":
        cur = anchor_date
        while cur <= hard_limit_date:
            count += 1
            if max_count is not None and count > max_count:
                return
            yield cur
            cur += timedelta(days=interval)
        return

    if freq == "weekly":
        weekdays = sorted(set(event.recurrence_days_of_week or [anchor_date.weekday()]))
        # Align to Monday of the anchor week
        anchor_week_monday = anchor_date - timedelta(days=anchor_date.weekday())
        week_idx = 0
        while True:
            week_monday = anchor_week_monday + timedelta(weeks=week_idx * interval)
            if week_monday > hard_limit_date:
                return
            for wd in weekdays:
                cand = week_monday + timedelta(days=wd)
                if cand < anchor_date:
                    continue
                if cand > hard_limit_date:
                    return
                count += 1
                if max_count is not None and count > max_count:
                    return
                yield cand
            week_idx += 1

    if freq == "monthly":
        step = 0
        while True:
            cand = _add_months_clamped(anchor_date, step * interval, anchor_date.day)
            if cand > hard_limit_date:
                return
            count += 1
            if max_count is not None and count > max_count:
                return
            yield cand
            step += 1

    if freq == "yearly":
        step = 0
        while True:
            cand = _add_years_clamped(
                anchor_date, step * interval, anchor_date.month, anchor_date.day
            )
            if cand > hard_limit_date:
                return
            count += 1
            if max_count is not None and count > max_count:
                return
            yield cand
            step += 1


def _serialize_master(event: CalendarEvent) -> CalendarEventOut:
    is_rec = event.recurrence_frequency != "none"
    return CalendarEventOut(
        id=event.id,
        title=event.title,
        description=event.description,
        start_at=event.start_at,
        end_at=event.end_at,
        all_day=event.all_day,
        color_tag=event.color_tag,
        category=event.category,
        recurrence_frequency=event.recurrence_frequency,
        recurrence_interval=event.recurrence_interval,
        recurrence_days_of_week=event.recurrence_days_of_week,
        recurrence_end_date=event.recurrence_end_date,
        recurrence_count=event.recurrence_count,
        is_recurring=is_rec,
        occurrence_date=None,
        is_exception=False,
        created_at=event.created_at,
        updated_at=event.updated_at,
    )


def _serialize_exception_occurrence(
    event: CalendarEvent, exc: CalendarEventException
) -> CalendarEventOut:
    return CalendarEventOut(
        id=event.id,
        title=exc.override_title if exc.override_title is not None else event.title,
        description=(
            exc.override_description
            if exc.override_description is not None
            else event.description
        ),
        start_at=exc.override_start_at if exc.override_start_at is not None else event.start_at,
        end_at=exc.override_end_at if exc.override_end_at is not None else event.end_at,
        all_day=exc.override_all_day if exc.override_all_day is not None else event.all_day,
        color_tag=(
            exc.override_color_tag if exc.override_color_tag is not None else event.color_tag
        ),
        category=(
            exc.override_category if exc.override_category is not None else event.category
        ),
        recurrence_frequency=event.recurrence_frequency,
        recurrence_interval=event.recurrence_interval,
        recurrence_days_of_week=event.recurrence_days_of_week,
        recurrence_end_date=event.recurrence_end_date,
        recurrence_count=event.recurrence_count,
        is_recurring=True,
        occurrence_date=exc.occurrence_date,
        is_exception=True,
        created_at=event.created_at,
        updated_at=exc.updated_at,
    )


def get_expanded_events_in_range(
    db: Session,
    *,
    user: User,
    start_utc: datetime,
    end_utc: datetime,
) -> list[CalendarEventOut]:
    user_tz = get_user_zoneinfo(user)
    duration_pad = timedelta(days=2)
    range_end_local_date = (
        (end_utc + duration_pad).replace(tzinfo=timezone.utc).astimezone(user_tz).date()
    )

    # 1. Ordinary non-recurring events overlapping [start_utc, end_utc]
    one_time_events = db.scalars(
        select(CalendarEvent).where(
            CalendarEvent.user_id == user.id,
            CalendarEvent.recurrence_frequency == "none",
            CalendarEvent.start_at <= end_utc,
            CalendarEvent.end_at >= start_utc,
        )
    ).all()

    results: list[CalendarEventOut] = [_serialize_master(e) for e in one_time_events]

    # 2. Recurring series starting on or before end_utc
    recurring_events = db.scalars(
        select(CalendarEvent).where(
            CalendarEvent.user_id == user.id,
            CalendarEvent.recurrence_frequency != "none",
            CalendarEvent.start_at <= end_utc,
        )
    ).all()

    # Also include recurring series whose anchor is after end_utc if they have
    # a non-cancelled moved/override exception overlapping [start_utc, end_utc].
    override_excs_in_range = db.scalars(
        select(CalendarEventException).where(
            CalendarEventException.user_id == user.id,
            CalendarEventException.is_cancelled.is_(False),
            CalendarEventException.override_start_at.is_not(None),
            CalendarEventException.override_end_at.is_not(None),
            CalendarEventException.override_start_at <= end_utc,
            CalendarEventException.override_end_at >= start_utc,
        )
    ).all()
    seen_event_ids = {e.id for e in recurring_events}
    extra_event_ids = {exc.event_id for exc in override_excs_in_range} - seen_event_ids
    extra_events = (
        db.scalars(
            select(CalendarEvent).where(
                CalendarEvent.user_id == user.id,
                CalendarEvent.recurrence_frequency != "none",
                CalendarEvent.id.in_(extra_event_ids),
            )
        ).all()
        if extra_event_ids
        else []
    )
    all_recurring_events = list(recurring_events) + list(extra_events)

    if not all_recurring_events:
        results.sort(key=lambda e: (e.start_at, e.id))
        return results

    exc_rows = db.scalars(
        select(CalendarEventException).where(
            CalendarEventException.user_id == user.id,
            CalendarEventException.event_id.in_([e.id for e in all_recurring_events]),
        )
    ).all()
    exc_by_event: dict[int, dict[date, CalendarEventException]] = {}
    for exc in exc_rows:
        exc_by_event.setdefault(exc.event_id, {})[exc.occurrence_date] = exc

    for event in all_recurring_events:
        series_excs = exc_by_event.get(event.id, {})
        start_local = ensure_utc_aware(event.start_at).astimezone(user_tz)
        local_time = start_local.time()
        duration = event.end_at - event.start_at

        # A) Emit non-overridden, non-cancelled generated occurrences overlapping [start_utc, end_utc]
        if event.start_at <= end_utc:
            for occ_date in _iter_series_local_dates(event, user_tz, range_end_local_date):
                if occ_date in series_excs:
                    # Either cancelled or overridden (handled in step B so moved dates work cleanly)
                    continue
                occ_start_utc = _resolve_local_to_utc_dst_safe(
                    datetime.combine(occ_date, local_time), user_tz
                )
                occ_end_utc = occ_start_utc + duration
                if occ_start_utc <= end_utc and occ_end_utc >= start_utc:
                    results.append(
                        CalendarEventOut(
                            id=event.id,
                            title=event.title,
                            description=event.description,
                            start_at=occ_start_utc,
                            end_at=occ_end_utc,
                            all_day=event.all_day,
                            color_tag=event.color_tag,
                            category=event.category,
                            recurrence_frequency=event.recurrence_frequency,
                            recurrence_interval=event.recurrence_interval,
                            recurrence_days_of_week=event.recurrence_days_of_week,
                            recurrence_end_date=event.recurrence_end_date,
                            recurrence_count=event.recurrence_count,
                            is_recurring=True,
                            occurrence_date=occ_date,
                            is_exception=False,
                            created_at=event.created_at,
                            updated_at=event.updated_at,
                        )
                    )

        # B) Emit non-cancelled override exceptions whose modified window overlaps [start_utc, end_utc]
        for exc in series_excs.values():
            if exc.is_cancelled:
                continue
            eff_start = exc.override_start_at if exc.override_start_at is not None else event.start_at
            eff_end = exc.override_end_at if exc.override_end_at is not None else event.end_at
            if eff_start <= end_utc and eff_end >= start_utc:
                results.append(_serialize_exception_occurrence(event, exc))

    results.sort(key=lambda e: (e.start_at, e.id))
    return results


def list_events_in_range(
    db: Session,
    *,
    user: User,
    start: datetime,
    end: datetime,
) -> CalendarRangeResponse:
    user_tz = get_user_zoneinfo(user)
    start_utc = to_utc_naive(start, user_tz)
    end_utc = to_utc_naive(end, user_tz)
    _validate_range(start_utc, end_utc)

    if (end_utc - start_utc) > timedelta(days=MAX_RANGE_DAYS):
        raise AppException(
            code="DATE_RANGE_TOO_LARGE",
            message=f"Calendar range queries cannot exceed {MAX_RANGE_DAYS} days.",
            status_code=422,
        )

    expanded_events = get_expanded_events_in_range(
        db, user=user, start_utc=start_utc, end_utc=end_utc
    )

    start_local_date = start_utc.replace(tzinfo=timezone.utc).astimezone(user_tz).date()
    end_local_date = end_utc.replace(tzinfo=timezone.utc).astimezone(user_tz).date()

    due_tasks = db.scalars(
        select(Task)
        .where(
            Task.user_id == user.id,
            Task.due_date.is_not(None),
            Task.due_date >= start_local_date,
            Task.due_date <= end_local_date,
        )
        .order_by(Task.due_date.asc(), Task.due_time.asc(), Task.id.asc())
    ).all()

    return CalendarRangeResponse(
        events=expanded_events,
        due_tasks=[DueTaskSummary.model_validate(t) for t in due_tasks],
    )


def get_master_event(
    db: Session,
    *,
    user: User,
    event_id: int,
) -> CalendarEventOut:
    event = _get_user_event(db, user.id, event_id)
    return _serialize_master(event)


def create_event(
    db: Session,
    *,
    user: User,
    payload: CalendarEventCreate,
) -> CalendarEventOut:
    user_tz = get_user_zoneinfo(user)
    start_utc = to_utc_naive(payload.start_at, user_tz)
    end_utc = to_utc_naive(payload.end_at, user_tz)
    _validate_range(start_utc, end_utc)

    event = CalendarEvent(
        user_id=user.id,
        title=payload.title,
        description=payload.description,
        start_at=start_utc,
        end_at=end_utc,
        all_day=payload.all_day,
        color_tag=payload.color_tag,
        category=payload.category,
        recurrence_frequency=payload.recurrence_frequency,
        recurrence_interval=payload.recurrence_interval,
        recurrence_days_of_week=payload.recurrence_days_of_week,
        recurrence_end_date=payload.recurrence_end_date,
        recurrence_count=payload.recurrence_count,
    )
    db.add(event)
    db.commit()
    db.refresh(event)
    return _serialize_master(event)


def _default_occurrence_window_utc(
    event: CalendarEvent, occurrence_date: date, user_tz: ZoneInfo
) -> tuple[datetime, datetime]:
    start_local = ensure_utc_aware(event.start_at).astimezone(user_tz)
    occ_start_utc = _resolve_local_to_utc_dst_safe(
        datetime.combine(occurrence_date, start_local.time()), user_tz
    )
    occ_end_utc = occ_start_utc + (event.end_at - event.start_at)
    return occ_start_utc, occ_end_utc


def _reconcile_series_exceptions(
    db: Session, *, event: CalendarEvent, user_tz: ZoneInfo
) -> None:
    """Reconcile existing exceptions after an ``all_events`` series update.

    Exception Lifecycle Policy:
    - If an exception's original ``occurrence_date`` still belongs to the
      updated recurrence schedule, preserve it (both cancellations and explicit
      overrides) with its original ``occurrence_date`` identity intact.
    - If an exception's original ``occurrence_date`` is no longer generated by
      the updated schedule (e.g., anchor moved later, frequency/weekdays/
      interval changed, or count/end_date shortened), delete the stale
      exception so it cannot become a ghost occurrence outside the series.
    """
    excs = db.scalars(
        select(CalendarEventException)
        .where(
            CalendarEventException.user_id == event.user_id,
            CalendarEventException.event_id == event.id,
        )
        .with_for_update()
    ).all()
    if not excs:
        return

    max_occ_date = max(exc.occurrence_date for exc in excs)
    valid_dates = set(_iter_series_local_dates(event, user_tz, max_occ_date))
    for exc in excs:
        if exc.occurrence_date not in valid_dates:
            db.delete(exc)


def _validate_occurrence_belongs_to_series(
    event: CalendarEvent, occ_date: date, user_tz: ZoneInfo
) -> None:
    for cand in _iter_series_local_dates(event, user_tz, occ_date):
        if cand == occ_date:
            return
        if cand > occ_date:
            break
    raise AppException(
        code="INVALID_OCCURRENCE_DATE",
        message="The specified occurrence_date does not belong to this recurring series.",
        status_code=422,
    )


def update_event(
    db: Session,
    *,
    user: User,
    event_id: int,
    payload: CalendarEventUpdate,
) -> CalendarEventOut:
    event = _get_user_event(db, user.id, event_id, lock=True)
    user_tz = get_user_zoneinfo(user)
    updates = payload.model_dump(exclude_unset=True)
    scope = updates.pop("scope", None)
    occurrence_date = updates.pop("occurrence_date", None)

    if event.recurrence_frequency == "none":
        if scope == "this_occurrence":
            raise AppException(
                code="INVALID_RECURRENCE_SCOPE",
                message="this_occurrence scope is only valid for recurring events.",
                status_code=422,
            )
    else:
        if scope is None:
            raise AppException(
                code="MISSING_RECURRENCE_SCOPE",
                message="Specify scope ('this_occurrence' or 'all_events') when updating a recurring event.",
                status_code=422,
            )

    if scope == "this_occurrence":
        if occurrence_date is None:
            raise AppException(
                code="MISSING_OCCURRENCE_DATE",
                message="occurrence_date is required when scope is 'this_occurrence'.",
                status_code=422,
            )
        for rec_field in (
            "recurrence_frequency",
            "recurrence_interval",
            "recurrence_days_of_week",
            "recurrence_end_date",
            "recurrence_count",
        ):
            if rec_field in updates:
                raise AppException(
                    code="INVALID_OCCURRENCE_UPDATE",
                    message="Recurrence rules can only be changed with scope 'all_events'.",
                    status_code=422,
                )

        exc = db.scalar(
            select(CalendarEventException)
            .where(
                CalendarEventException.event_id == event.id,
                CalendarEventException.occurrence_date == occurrence_date,
            )
            .with_for_update()
        )
        default_start_utc, default_end_utc = _default_occurrence_window_utc(
            event, occurrence_date, user_tz
        )
        if exc is None:
            _validate_occurrence_belongs_to_series(event, occurrence_date, user_tz)
            exc = CalendarEventException(
                user_id=user.id,
                event_id=event.id,
                occurrence_date=occurrence_date,
                is_cancelled=False,
                override_start_at=default_start_utc,
                override_end_at=default_end_utc,
            )
            db.add(exc)
            try:
                db.flush()
            except IntegrityError:
                db.rollback()
                raise

        cur_start = exc.override_start_at if exc.override_start_at is not None else default_start_utc
        cur_end = exc.override_end_at if exc.override_end_at is not None else default_end_utc
        next_start = (
            to_utc_naive(updates["start_at"], user_tz)
            if "start_at" in updates and updates["start_at"] is not None
            else cur_start
        )
        next_end = (
            to_utc_naive(updates["end_at"], user_tz)
            if "end_at" in updates and updates["end_at"] is not None
            else cur_end
        )
        _validate_range(next_start, next_end)

        exc.is_cancelled = False
        exc.override_start_at = next_start
        exc.override_end_at = next_end
        if "title" in updates and updates["title"] is not None:
            exc.override_title = updates["title"]
        if "description" in updates:
            exc.override_description = updates["description"]
        if "all_day" in updates and updates["all_day"] is not None:
            exc.override_all_day = updates["all_day"]
        if "color_tag" in updates and updates["color_tag"] is not None:
            exc.override_color_tag = updates["color_tag"]
        if "category" in updates:
            exc.override_category = updates["category"]

        db.commit()
        db.refresh(exc)
        return _serialize_exception_occurrence(event, exc)

    # all_events (or non-recurring)
    next_start = (
        to_utc_naive(updates["start_at"], user_tz)
        if "start_at" in updates and updates["start_at"] is not None
        else event.start_at
    )
    next_end = (
        to_utc_naive(updates["end_at"], user_tz)
        if "end_at" in updates and updates["end_at"] is not None
        else event.end_at
    )
    _validate_range(next_start, next_end)

    updates.pop("start_at", None)
    updates.pop("end_at", None)
    event.start_at = next_start
    event.end_at = next_end

    next_freq = updates.get("recurrence_frequency", event.recurrence_frequency)
    next_days = (
        updates["recurrence_days_of_week"]
        if "recurrence_days_of_week" in updates
        else event.recurrence_days_of_week
    )
    if next_freq == "none":
        updates["recurrence_interval"] = 1
        updates["recurrence_days_of_week"] = None
        updates["recurrence_end_date"] = None
        updates["recurrence_count"] = None
        db.execute(
            delete(CalendarEventException).where(CalendarEventException.event_id == event.id)
        )
    elif next_freq != "weekly" and next_days:
        if "recurrence_days_of_week" not in updates:
            updates["recurrence_days_of_week"] = None
        else:
            raise AppException(
                code="INVALID_RECURRENCE_RULE",
                message="recurrence_days_of_week is only valid for weekly recurrence.",
                status_code=422,
            )

    for field, value in updates.items():
        setattr(event, field, value)

    if event.recurrence_frequency != "none":
        _reconcile_series_exceptions(db, event=event, user_tz=user_tz)

    db.commit()
    db.refresh(event)
    return _serialize_master(event)


def delete_event(
    db: Session,
    *,
    user: User,
    event_id: int,
    scope: Optional[str] = None,
    occurrence_date: Optional[date] = None,
) -> None:
    event = _get_user_event(db, user.id, event_id, lock=True)
    user_tz = get_user_zoneinfo(user)

    if event.recurrence_frequency == "none":
        if scope == "this_occurrence":
            raise AppException(
                code="INVALID_RECURRENCE_SCOPE",
                message="this_occurrence scope is only valid for recurring events.",
                status_code=422,
            )
        db.delete(event)
        db.commit()
        return

    if scope is None:
        raise AppException(
            code="MISSING_RECURRENCE_SCOPE",
            message="Specify scope ('this_occurrence' or 'all_events') when deleting a recurring event.",
            status_code=422,
        )

    if scope == "all_events":
        db.delete(event)
        db.commit()
        return

    if occurrence_date is None:
        raise AppException(
            code="MISSING_OCCURRENCE_DATE",
            message="occurrence_date is required when scope is 'this_occurrence'.",
            status_code=422,
        )

    exc = db.scalar(
        select(CalendarEventException)
        .where(
            CalendarEventException.event_id == event.id,
            CalendarEventException.occurrence_date == occurrence_date,
        )
        .with_for_update()
    )
    if exc is None:
        _validate_occurrence_belongs_to_series(event, occurrence_date, user_tz)
        exc = CalendarEventException(
            user_id=user.id,
            event_id=event.id,
            occurrence_date=occurrence_date,
            is_cancelled=True,
        )
        db.add(exc)
    else:
        exc.is_cancelled = True

    db.commit()
