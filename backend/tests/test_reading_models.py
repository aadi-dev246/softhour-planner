from datetime import date

import pytest
from sqlalchemy import select
from sqlalchemy.exc import IntegrityError, OperationalError

from app.core.security import hash_password
from app.models.garden import GardenPointEvent
from app.models.reading import Book, BookQuote, ReadingProgressLog
from app.models.user import User


def _create_user(db_session, email: str) -> User:
    user = User(
        display_name="Reader",
        email=email,
        password_hash=hash_password("Password123!"),
    )
    db_session.add(user)
    db_session.commit()
    db_session.refresh(user)
    return user


def test_reading_models_creation_relationships_and_unknown_pages(db_session):
    user = _create_user(db_session, "reader1@example.com")

    # Unknown total_pages is supported with current_page > 0
    book = Book(
        user_id=user.id,
        title="The Secret Garden",
        author="Frances Hodgson Burnett",
        status="currently_reading",
        total_pages=None,
        current_page=42,
        rating=5,
        cover_image_url="https://example.com/cover.jpg",
        personal_notes="Peaceful chapters.",
        started_at=date(2026, 12, 20),
    )
    db_session.add(book)
    db_session.commit()
    db_session.refresh(book)

    quote = BookQuote(
        user_id=user.id,
        book_id=book.id,
        quote_text="Where you tend a rose, a thistle cannot grow.",
        page_number=40,
        note="Chapter 27",
    )
    log_pos = ReadingProgressLog(
        user_id=user.id,
        book_id=book.id,
        log_date=date(2026, 12, 24),
        previous_page=0,
        new_page=45,
        pages_read=45,
        note="Evening reading",
    )
    # Signed pages_read supports negative adjustments when correcting a page entry
    log_neg = ReadingProgressLog(
        user_id=user.id,
        book_id=book.id,
        log_date=date(2026, 12, 25),
        previous_page=45,
        new_page=42,
        pages_read=-3,
        note="Typo correction",
    )
    db_session.add_all([quote, log_pos, log_neg])
    db_session.commit()
    db_session.refresh(user)
    db_session.refresh(book)

    assert len(user.books) == 1
    assert len(book.quotes) == 1
    assert len(book.progress_logs) == 2
    assert book.progress_logs[1].pages_read == -3

    # Reopening a completed book is allowed at the DB layer
    book.status = "completed"
    book.completed_at = date(2026, 12, 25)
    db_session.commit()
    book.status = "currently_reading"
    book.completed_at = None
    db_session.commit()
    assert book.status == "currently_reading"


def test_reading_composite_foreign_keys_and_check_constraints(db_session):
    alice = _create_user(db_session, "alice.read@example.com")
    bob = _create_user(db_session, "bob.read@example.com")

    alice_book = Book(
        user_id=alice.id,
        title="Atomic Habits",
        total_pages=300,
        current_page=50,
    )
    db_session.add(alice_book)
    db_session.commit()

    # Composite FK rejects Bob inserting a quote or log referencing Alice's book
    with pytest.raises(IntegrityError):
        db_session.add(
            BookQuote(
                user_id=bob.id,
                book_id=alice_book.id,
                quote_text="Cross-user quote attempt",
            )
        )
        db_session.commit()
    db_session.rollback()

    with pytest.raises(IntegrityError):
        db_session.add(
            ReadingProgressLog(
                user_id=bob.id,
                book_id=alice_book.id,
                log_date=date(2026, 12, 25),
                previous_page=0,
                new_page=10,
                pages_read=10,
            )
        )
        db_session.commit()
    db_session.rollback()

    # Check constraint: current_page cannot exceed total_pages
    with pytest.raises(OperationalError, match="ck_books_current_le_total"):
        db_session.add(
            Book(
                user_id=alice.id,
                title="Overflow Book",
                total_pages=100,
                current_page=101,
            )
        )
        db_session.commit()
    db_session.rollback()

    # Check constraint: total_pages >= 1
    with pytest.raises(OperationalError, match="ck_books_total_pages_pos"):
        db_session.add(
            Book(
                user_id=alice.id,
                title="Zero Page Book",
                total_pages=0,
                current_page=0,
            )
        )
        db_session.commit()
    db_session.rollback()

    # Check constraint: rating 1..5
    for bad_rating in (0, 6):
        with pytest.raises(OperationalError, match="ck_books_rating_range"):
            db_session.add(
                Book(
                    user_id=alice.id,
                    title=f"Bad Rating {bad_rating}",
                    rating=bad_rating,
                )
            )
            db_session.commit()
        db_session.rollback()


def test_reading_cascade_deletes_and_preserves_garden_events(db_session):
    user = _create_user(db_session, "cascade.read@example.com")

    book = Book(
        user_id=user.id,
        title="Deep Work",
        total_pages=250,
        current_page=250,
        status="completed",
    )
    db_session.add(book)
    db_session.commit()

    db_session.add(
        BookQuote(user_id=user.id, book_id=book.id, quote_text="Clarity about what matters.")
    )
    db_session.add(
        ReadingProgressLog(
            user_id=user.id,
            book_id=book.id,
            log_date=date(2026, 12, 25),
            previous_page=200,
            new_page=250,
            pages_read=50,
        )
    )
    gp_event = GardenPointEvent(
        user_id=user.id,
        source_type="reading",
        source_id=book.id,
        event_key=f"reading_complete:{book.id}",
        points=25,
        description="Completed Deep Work",
    )
    db_session.add(gp_event)
    db_session.commit()

    book_id = book.id
    db_session.delete(book)
    db_session.commit()

    assert db_session.scalars(select(BookQuote).where(BookQuote.book_id == book_id)).all() == []
    assert (
        db_session.scalars(
            select(ReadingProgressLog).where(ReadingProgressLog.book_id == book_id)
        ).all()
        == []
    )
    # Existing GardenPointEvent remains untouched when book is deleted
    remaining_gp = db_session.scalar(
        select(GardenPointEvent).where(
            GardenPointEvent.user_id == user.id,
            GardenPointEvent.event_key == f"reading_complete:{book_id}",
        )
    )
    assert remaining_gp is not None
    assert remaining_gp.points == 25
