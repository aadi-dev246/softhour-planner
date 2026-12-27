from datetime import date
from typing import Optional

from sqlalchemy import func, or_, select
from sqlalchemy.orm import Session

from app.core.datetime_utils import get_user_today
from app.core.exceptions import AppException, ResourceNotFoundError
from app.models.reading import Book, BookQuote, ReadingProgressLog
from app.models.user import User
from app.schemas.garden import GardenAwardSummary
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
    ReadingCountsOut,
    ReadingProgressLogOut,
    ReadingProgressUpdate,
    ReadingSummaryBookItem,
    ReadingSummaryOut,
)
from app.services import garden_service


def _compute_progress_pct(current_page: int, total_pages: Optional[int]) -> Optional[float]:
    if total_pages is None or total_pages <= 0:
        return None
    return round(min(100.0, (current_page / total_pages) * 100.0), 1)


def _get_user_book(
    db: Session, user_id: int, book_id: int, *, lock: bool = False
) -> Book:
    stmt = select(Book).where(Book.id == book_id, Book.user_id == user_id)
    if lock:
        stmt = stmt.with_for_update()
    book = db.scalar(stmt)
    if book is None:
        raise ResourceNotFoundError(message="Book not found.")
    return book


def _to_book_out(
    book: Book, *, garden_award: Optional[GardenAwardSummary] = None
) -> BookOut:
    return BookOut(
        id=book.id,
        title=book.title,
        author=book.author,
        status=book.status,
        total_pages=book.total_pages,
        current_page=book.current_page,
        progress_pct=_compute_progress_pct(book.current_page, book.total_pages),
        rating=book.rating,
        cover_image_url=book.cover_image_url,
        personal_notes=book.personal_notes,
        started_at=book.started_at,
        completed_at=book.completed_at,
        created_at=book.created_at,
        updated_at=book.updated_at,
        garden_award=garden_award,
    )


def create_book(db: Session, *, user: User, payload: BookCreate) -> BookOut:
    user_today = get_user_today(user)
    started_at = payload.started_at
    completed_at = payload.completed_at

    if payload.status == "currently_reading" and started_at is None:
        started_at = user_today
    elif payload.status == "completed":
        if completed_at is None:
            completed_at = user_today
        if started_at is None:
            started_at = completed_at

    book = Book(
        user_id=user.id,
        title=payload.title,
        author=payload.author,
        status=payload.status,
        total_pages=payload.total_pages,
        current_page=payload.current_page,
        rating=payload.rating,
        cover_image_url=payload.cover_image_url,
        personal_notes=payload.personal_notes,
        started_at=started_at,
        completed_at=completed_at,
    )
    db.add(book)
    try:
        db.flush()

        garden_award = None
        if book.status == "completed":
            garden_award = garden_service.award_points(
                db,
                user_id=user.id,
                source_type="reading",
                source_id=book.id,
                event_key=f"reading_complete:{book.id}",
                points=garden_service.REWARD_POINTS["book_complete"],
                description=f"Completed '{book.title}'",
            )

        db.commit()
    except Exception:
        db.rollback()
        raise

    db.refresh(book)
    return _to_book_out(book, garden_award=garden_award)


def list_books(
    db: Session,
    *,
    user: User,
    status: Optional[BookStatus] = None,
    q: Optional[str] = None,
    sort: BookSort = "updated_desc",
    page: int = 1,
    page_size: int = 20,
) -> BookListResponse:
    base_where = [Book.user_id == user.id]
    if status is not None:
        base_where.append(Book.status == status)
    if q and q.strip():
        pattern = f"%{q.strip()}%"
        base_where.append(or_(Book.title.ilike(pattern), Book.author.ilike(pattern)))

    total = int(db.scalar(select(func.count(Book.id)).where(*base_where)) or 0)

    if sort == "title_asc":
        order_clauses = (Book.title.asc(), Book.id.asc())
    elif sort == "created_desc":
        order_clauses = (Book.created_at.desc(), Book.id.desc())
    else:
        order_clauses = (Book.updated_at.desc(), Book.id.desc())

    offset = (page - 1) * page_size
    rows = db.scalars(
        select(Book)
        .where(*base_where)
        .order_by(*order_clauses)
        .offset(offset)
        .limit(page_size)
    ).all()

    counts_rows = db.execute(
        select(Book.status, func.count(Book.id))
        .where(Book.user_id == user.id)
        .group_by(Book.status)
    ).all()
    counts_map = {row[0]: int(row[1]) for row in counts_rows}

    return BookListResponse(
        items=[_to_book_out(b) for b in rows],
        total=total,
        page=page,
        page_size=page_size,
        summary=ReadingCountsOut(
            want_to_read=counts_map.get("want_to_read", 0),
            currently_reading=counts_map.get("currently_reading", 0),
            completed=counts_map.get("completed", 0),
            paused=counts_map.get("paused", 0),
        ),
    )


def get_book_detail(db: Session, *, user: User, book_id: int) -> BookDetailOut:
    book = _get_user_book(db, user.id, book_id)
    quotes = db.scalars(
        select(BookQuote)
        .where(BookQuote.user_id == user.id, BookQuote.book_id == book.id)
        .order_by(BookQuote.created_at.desc(), BookQuote.id.desc())
    ).all()
    logs = db.scalars(
        select(ReadingProgressLog)
        .where(
            ReadingProgressLog.user_id == user.id,
            ReadingProgressLog.book_id == book.id,
        )
        .order_by(ReadingProgressLog.log_date.desc(), ReadingProgressLog.id.desc())
    ).all()

    base = _to_book_out(book)
    return BookDetailOut(
        **base.model_dump(),
        quotes=[BookQuoteOut.model_validate(q_item) for q_item in quotes],
        progress_logs=[ReadingProgressLogOut.model_validate(l_item) for l_item in logs],
    )


def update_book(
    db: Session, *, user: User, book_id: int, payload: BookUpdate
) -> BookOut:
    book = _get_user_book(db, user.id, book_id, lock=True)
    updates = payload.model_dump(exclude_unset=True)

    next_total = updates.get("total_pages", book.total_pages)
    next_current = updates.get("current_page", book.current_page)
    if next_total is not None and next_current > next_total:
        raise AppException(
            code="INVALID_PAGE_RANGE",
            message="current_page cannot exceed total_pages.",
            status_code=422,
        )

    previous_status = book.status
    next_status = updates.get("status", previous_status)
    user_today = get_user_today(user)

    for field, value in updates.items():
        setattr(book, field, value)

    if next_status == "currently_reading" and book.started_at is None and "started_at" not in updates:
        book.started_at = user_today

    if next_status == "completed" and previous_status != "completed":
        if "completed_at" not in updates or book.completed_at is None:
            book.completed_at = user_today
        if book.started_at is None:
            book.started_at = book.completed_at
    elif previous_status == "completed" and next_status != "completed":
        if "completed_at" not in updates:
            book.completed_at = None

    try:
        db.flush()

        garden_award = None
        if next_status == "completed" and previous_status != "completed":
            garden_award = garden_service.award_points(
                db,
                user_id=user.id,
                source_type="reading",
                source_id=book.id,
                event_key=f"reading_complete:{book.id}",
                points=garden_service.REWARD_POINTS["book_complete"],
                description=f"Completed '{book.title}'",
            )

        db.commit()
    except Exception:
        db.rollback()
        raise

    db.refresh(book)
    return _to_book_out(book, garden_award=garden_award)


def delete_book(db: Session, *, user: User, book_id: int) -> None:
    book = _get_user_book(db, user.id, book_id, lock=True)
    db.delete(book)
    db.commit()


def update_progress(
    db: Session, *, user: User, book_id: int, payload: ReadingProgressUpdate
) -> BookOut:
    book = _get_user_book(db, user.id, book_id, lock=True)

    if book.total_pages is not None and payload.current_page > book.total_pages:
        raise AppException(
            code="PAGE_EXCEEDS_TOTAL",
            message="current_page cannot exceed total_pages.",
            status_code=422,
        )

    if payload.current_page == book.current_page:
        return _to_book_out(book)

    previous_page = book.current_page
    new_page = payload.current_page
    pages_read = new_page - previous_page
    user_today = get_user_today(user)

    book.current_page = new_page
    if book.status == "want_to_read" and new_page > 0:
        book.status = "currently_reading"
        if book.started_at is None:
            book.started_at = user_today

    log = ReadingProgressLog(
        user_id=user.id,
        book_id=book.id,
        log_date=user_today,
        previous_page=previous_page,
        new_page=new_page,
        pages_read=pages_read,
        note=payload.note,
    )
    db.add(log)
    try:
        db.commit()
    except Exception:
        db.rollback()
        raise
    db.refresh(book)
    return _to_book_out(book)


def create_quote(
    db: Session, *, user: User, book_id: int, payload: BookQuoteCreate
) -> BookQuoteOut:
    book = _get_user_book(db, user.id, book_id)

    if (
        payload.page_number is not None
        and book.total_pages is not None
        and payload.page_number > book.total_pages
    ):
        raise AppException(
            code="INVALID_PAGE_NUMBER",
            message="Quote page_number cannot exceed the book's total_pages.",
            status_code=422,
        )

    quote = BookQuote(
        user_id=user.id,
        book_id=book.id,
        quote_text=payload.quote_text,
        page_number=payload.page_number,
        note=payload.note,
    )
    db.add(quote)
    db.commit()
    db.refresh(quote)
    return BookQuoteOut.model_validate(quote)


def delete_quote(db: Session, *, user: User, book_id: int, quote_id: int) -> None:
    _get_user_book(db, user.id, book_id)
    quote = db.scalar(
        select(BookQuote).where(
            BookQuote.id == quote_id,
            BookQuote.book_id == book_id,
            BookQuote.user_id == user.id,
        )
    )
    if quote is None:
        raise ResourceNotFoundError(message="Quote not found.")
    db.delete(quote)
    db.commit()


def get_reading_summary(db: Session, *, user: User) -> ReadingSummaryOut:
    counts_rows = db.execute(
        select(Book.status, func.count(Book.id))
        .where(Book.user_id == user.id)
        .group_by(Book.status)
    ).all()
    counts_map = {row[0]: int(row[1]) for row in counts_rows}

    active_books = db.scalars(
        select(Book)
        .where(Book.user_id == user.id, Book.status == "currently_reading")
        .order_by(Book.updated_at.desc(), Book.id.desc())
        .limit(2)
    ).all()

    user_today = get_user_today(user)
    month_start = date(user_today.year, user_today.month, 1)
    pages_this_month = int(
        db.scalar(
            select(func.coalesce(func.sum(ReadingProgressLog.pages_read), 0)).where(
                ReadingProgressLog.user_id == user.id,
                ReadingProgressLog.log_date >= month_start,
                ReadingProgressLog.log_date <= user_today,
            )
        )
        or 0
    )

    return ReadingSummaryOut(
        currently_reading_count=counts_map.get("currently_reading", 0),
        completed_count=counts_map.get("completed", 0),
        want_to_read_count=counts_map.get("want_to_read", 0),
        paused_count=counts_map.get("paused", 0),
        pages_read_this_month=pages_this_month,
        currently_reading=[
            ReadingSummaryBookItem(
                id=b.id,
                title=b.title,
                author=b.author,
                current_page=b.current_page,
                total_pages=b.total_pages,
                progress_pct=_compute_progress_pct(b.current_page, b.total_pages),
                started_at=b.started_at,
            )
            for b in active_books
        ],
    )
