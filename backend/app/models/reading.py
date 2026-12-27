from datetime import date, datetime
from typing import Optional

from sqlalchemy import (
    CheckConstraint,
    Date,
    Enum,
    ForeignKey,
    ForeignKeyConstraint,
    Index,
    String,
    Text,
    UniqueConstraint,
    text,
)
from sqlalchemy.dialects.mysql import BIGINT, DATETIME, INTEGER, TINYINT
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.db.base_class import Base


class Book(Base):
    __tablename__ = "books"
    __table_args__ = (
        UniqueConstraint("user_id", "id", name="uq_books_user_id"),
        CheckConstraint(
            "total_pages IS NULL OR total_pages >= 1",
            name="ck_books_total_pages_pos",
        ),
        CheckConstraint(
            "total_pages IS NULL OR current_page <= total_pages",
            name="ck_books_current_le_total",
        ),
        CheckConstraint(
            "rating IS NULL OR (rating >= 1 AND rating <= 5)",
            name="ck_books_rating_range",
        ),
        Index("idx_books_user_status", "user_id", "status"),
        Base.__table_args__,
    )

    id: Mapped[int] = mapped_column(BIGINT(unsigned=True), primary_key=True, autoincrement=True)
    user_id: Mapped[int] = mapped_column(
        BIGINT(unsigned=True),
        ForeignKey("users.id", ondelete="CASCADE"),
        nullable=False,
    )
    title: Mapped[str] = mapped_column(String(200), nullable=False)
    author: Mapped[Optional[str]] = mapped_column(String(150), nullable=True)
    status: Mapped[str] = mapped_column(
        Enum(
            "want_to_read",
            "currently_reading",
            "completed",
            "paused",
            name="book_status_enum",
        ),
        nullable=False,
        server_default=text("'want_to_read'"),
    )
    total_pages: Mapped[Optional[int]] = mapped_column(INTEGER(unsigned=True), nullable=True)
    current_page: Mapped[int] = mapped_column(
        INTEGER(unsigned=True), nullable=False, server_default=text("0")
    )
    rating: Mapped[Optional[int]] = mapped_column(TINYINT(unsigned=True), nullable=True)
    cover_image_url: Mapped[Optional[str]] = mapped_column(String(500), nullable=True)
    personal_notes: Mapped[Optional[str]] = mapped_column(Text, nullable=True)
    started_at: Mapped[Optional[date]] = mapped_column(Date, nullable=True)
    completed_at: Mapped[Optional[date]] = mapped_column(Date, nullable=True)
    created_at: Mapped[datetime] = mapped_column(
        DATETIME(fsp=6), nullable=False, server_default=text("CURRENT_TIMESTAMP(6)")
    )
    updated_at: Mapped[datetime] = mapped_column(
        DATETIME(fsp=6),
        nullable=False,
        server_default=text("CURRENT_TIMESTAMP(6) ON UPDATE CURRENT_TIMESTAMP(6)"),
    )

    user: Mapped["User"] = relationship(back_populates="books")
    quotes: Mapped[list["BookQuote"]] = relationship(
        back_populates="book",
        cascade="all, delete-orphan",
        overlaps="user",
    )
    progress_logs: Mapped[list["ReadingProgressLog"]] = relationship(
        back_populates="book",
        cascade="all, delete-orphan",
        overlaps="user",
    )


class BookQuote(Base):
    __tablename__ = "book_quotes"
    __table_args__ = (
        ForeignKeyConstraint(
            ["user_id", "book_id"],
            ["books.user_id", "books.id"],
            name="fk_book_quotes_user_book",
            ondelete="CASCADE",
        ),
        Index("idx_book_quotes_user_book", "user_id", "book_id"),
        Base.__table_args__,
    )

    id: Mapped[int] = mapped_column(BIGINT(unsigned=True), primary_key=True, autoincrement=True)
    user_id: Mapped[int] = mapped_column(
        BIGINT(unsigned=True),
        ForeignKey("users.id", ondelete="CASCADE"),
        nullable=False,
    )
    book_id: Mapped[int] = mapped_column(BIGINT(unsigned=True), nullable=False)
    quote_text: Mapped[str] = mapped_column(Text, nullable=False)
    page_number: Mapped[Optional[int]] = mapped_column(INTEGER(unsigned=True), nullable=True)
    note: Mapped[Optional[str]] = mapped_column(String(500), nullable=True)
    created_at: Mapped[datetime] = mapped_column(
        DATETIME(fsp=6), nullable=False, server_default=text("CURRENT_TIMESTAMP(6)")
    )

    book: Mapped["Book"] = relationship(
        back_populates="quotes",
        overlaps="user",
    )


class ReadingProgressLog(Base):
    __tablename__ = "reading_progress_logs"
    __table_args__ = (
        ForeignKeyConstraint(
            ["user_id", "book_id"],
            ["books.user_id", "books.id"],
            name="fk_reading_logs_user_book",
            ondelete="CASCADE",
        ),
        Index("idx_reading_logs_user_date", "user_id", "log_date"),
        Index("idx_reading_logs_user_book_date", "user_id", "book_id", "log_date"),
        Base.__table_args__,
    )

    id: Mapped[int] = mapped_column(BIGINT(unsigned=True), primary_key=True, autoincrement=True)
    user_id: Mapped[int] = mapped_column(
        BIGINT(unsigned=True),
        ForeignKey("users.id", ondelete="CASCADE"),
        nullable=False,
    )
    book_id: Mapped[int] = mapped_column(BIGINT(unsigned=True), nullable=False)
    log_date: Mapped[date] = mapped_column(Date, nullable=False)
    previous_page: Mapped[int] = mapped_column(INTEGER(unsigned=True), nullable=False)
    new_page: Mapped[int] = mapped_column(INTEGER(unsigned=True), nullable=False)
    pages_read: Mapped[int] = mapped_column(INTEGER, nullable=False)
    note: Mapped[Optional[str]] = mapped_column(String(300), nullable=True)
    created_at: Mapped[datetime] = mapped_column(
        DATETIME(fsp=6), nullable=False, server_default=text("CURRENT_TIMESTAMP(6)")
    )

    book: Mapped["Book"] = relationship(
        back_populates="progress_logs",
        overlaps="user",
    )
