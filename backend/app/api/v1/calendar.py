from datetime import date, datetime
from typing import Optional

from fastapi import APIRouter, Depends, Query, Response, status
from sqlalchemy.orm import Session

from app.api.deps import get_current_user, get_db
from app.models.user import User
from app.schemas.calendar import (
    CalendarEventCreate,
    CalendarEventOut,
    CalendarEventUpdate,
    CalendarRangeResponse,
    RecurrenceScope,
)
from app.services import calendar_service

router = APIRouter(prefix="/calendar", tags=["Calendar"])


@router.get(
    "/events",
    response_model=CalendarRangeResponse,
    summary="List calendar events overlapping a date/time range and due tasks",
)
def list_events(
    start: datetime = Query(..., description="Range start ISO-8601 datetime (UTC or user local)."),
    end: datetime = Query(..., description="Range end ISO-8601 datetime (UTC or user local)."),
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> CalendarRangeResponse:
    return calendar_service.list_events_in_range(
        db,
        user=current_user,
        start=start,
        end=end,
    )


@router.get(
    "/events/{event_id}",
    response_model=CalendarEventOut,
    summary="Get a master calendar event by ID",
)
def get_event(
    event_id: int,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> CalendarEventOut:
    return calendar_service.get_master_event(
        db,
        user=current_user,
        event_id=event_id,
    )


@router.post(
    "/events",
    response_model=CalendarEventOut,
    status_code=status.HTTP_201_CREATED,
    summary="Create a calendar event",
)
def create_event(
    payload: CalendarEventCreate,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> CalendarEventOut:
    return calendar_service.create_event(db, user=current_user, payload=payload)


@router.patch(
    "/events/{event_id}",
    response_model=CalendarEventOut,
    summary="Update a calendar event",
)
def update_event(
    event_id: int,
    payload: CalendarEventUpdate,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> CalendarEventOut:
    return calendar_service.update_event(
        db,
        user=current_user,
        event_id=event_id,
        payload=payload,
    )


@router.delete(
    "/events/{event_id}",
    status_code=status.HTTP_204_NO_CONTENT,
    summary="Delete a calendar event",
)
def delete_event(
    event_id: int,
    scope: Optional[RecurrenceScope] = Query(default=None),
    occurrence_date: Optional[date] = Query(default=None),
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> Response:
    calendar_service.delete_event(
        db,
        user=current_user,
        event_id=event_id,
        scope=scope,
        occurrence_date=occurrence_date,
    )
    return Response(status_code=status.HTTP_204_NO_CONTENT)
