from typing import Optional

from fastapi import APIRouter, Depends, Query, Response, status
from sqlalchemy.orm import Session

from app.api.deps import get_current_user, get_db
from app.models.user import User
from app.schemas.reading import (
    BookCreate,
    BookDetailOut,
    BookListResponse,
    BookOut,
    BookQuoteCreate,
    BookQuoteOut,
    BookSort,
    BookStatus,
    BookUpdate,
    ReadingProgressUpdate,
    ReadingSummaryOut,
)
from app.services import reading_service

router = APIRouter(prefix="/reading", tags=["Reading Library"])


@router.get(
    "/summary",
    response_model=ReadingSummaryOut,
    summary="Get lightweight reading library summary",
)
def get_summary(
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> ReadingSummaryOut:
    return reading_service.get_reading_summary(db, user=current_user)


@router.get(
    "/books",
    response_model=BookListResponse,
    summary="List books in the user's reading library",
)
def list_books(
    status_filter: Optional[BookStatus] = Query(default=None, alias="status"),
    q: Optional[str] = Query(default=None, max_length=200),
    sort: BookSort = Query(default="updated_desc"),
    page: int = Query(default=1, ge=1),
    page_size: int = Query(default=20, ge=1, le=100),
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> BookListResponse:
    return reading_service.list_books(
        db,
        user=current_user,
        status=status_filter,
        q=q,
        sort=sort,
        page=page,
        page_size=page_size,
    )


@router.post(
    "/books",
    response_model=BookOut,
    status_code=status.HTTP_201_CREATED,
    summary="Add a book to the reading library",
)
def create_book(
    payload: BookCreate,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> BookOut:
    return reading_service.create_book(db, user=current_user, payload=payload)


@router.get(
    "/books/{book_id}",
    response_model=BookDetailOut,
    summary="Retrieve book details, quotes, and progress history",
)
def get_book(
    book_id: int,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> BookDetailOut:
    return reading_service.get_book_detail(db, user=current_user, book_id=book_id)


@router.patch(
    "/books/{book_id}",
    response_model=BookOut,
    summary="Update book metadata or lifecycle status",
)
def update_book(
    book_id: int,
    payload: BookUpdate,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> BookOut:
    return reading_service.update_book(db, user=current_user, book_id=book_id, payload=payload)


@router.delete(
    "/books/{book_id}",
    status_code=status.HTTP_204_NO_CONTENT,
    summary="Delete a book from the reading library",
)
def delete_book(
    book_id: int,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> Response:
    reading_service.delete_book(db, user=current_user, book_id=book_id)
    return Response(status_code=status.HTTP_204_NO_CONTENT)


@router.put(
    "/books/{book_id}/progress",
    response_model=BookOut,
    summary="Update current page and record reading progress history",
)
def update_progress(
    book_id: int,
    payload: ReadingProgressUpdate,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> BookOut:
    return reading_service.update_progress(
        db, user=current_user, book_id=book_id, payload=payload
    )


@router.post(
    "/books/{book_id}/quotes",
    response_model=BookQuoteOut,
    status_code=status.HTTP_201_CREATED,
    summary="Add a favorite quote to a book",
)
def create_quote(
    book_id: int,
    payload: BookQuoteCreate,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> BookQuoteOut:
    return reading_service.create_quote(db, user=current_user, book_id=book_id, payload=payload)


@router.delete(
    "/books/{book_id}/quotes/{quote_id}",
    status_code=status.HTTP_204_NO_CONTENT,
    summary="Delete a quote from a book",
)
def delete_quote(
    book_id: int,
    quote_id: int,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> Response:
    reading_service.delete_quote(db, user=current_user, book_id=book_id, quote_id=quote_id)
    return Response(status_code=status.HTTP_204_NO_CONTENT)
