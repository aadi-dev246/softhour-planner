from concurrent.futures import ThreadPoolExecutor
from datetime import date, datetime, timezone

from sqlalchemy import select
from sqlalchemy.orm import sessionmaker

from app.db.seed import seed_catalogs
from app.models.garden import GardenPointEvent, GardenProfile
from app.models.reading import Book, ReadingProgressLog
from app.models.user import User
from app.schemas.reading import BookUpdate, ReadingProgressUpdate
from app.services import garden_service, reading_service


def _auth_headers(client, email="reader@example.com", tz="UTC"):
    resp = client.post(
        "/api/v1/auth/register",
        json={"name": "Reader", "email": email, "password": "Password123"},
    )
    assert resp.status_code == 201
    headers = {"Authorization": f"Bearer {resp.json()['access_token']}"}
    if tz != "UTC":
        pref = client.patch(
            "/api/v1/users/me/preferences",
            headers=headers,
            json={"timezone": tz},
        )
        assert pref.status_code == 200
    return headers, resp.json()["user"]["id"]


def test_reading_crud_filters_pagination_cover_url_and_isolation(client, db_session):
    seed_catalogs(db_session)
    headers_a, _ = _auth_headers(client, email="read.crud.a@example.com")
    headers_b, _ = _auth_headers(client, email="read.crud.b@example.com")

    # Reject unsafe cover_image_url schemes
    for bad_url in ("javascript:alert(1)", "data:text/html,hi", "file:///etc/passwd", "not-a-url"):
        bad = client.post(
            "/api/v1/reading/books",
            headers=headers_a,
            json={"title": "Bad Cover", "cover_image_url": bad_url},
        )
        assert bad.status_code == 422

    # Create books
    b1 = client.post(
        "/api/v1/reading/books",
        headers=headers_a,
        json={
            "title": "The Secret Garden",
            "author": "Frances Hodgson Burnett",
            "total_pages": 250,
            "cover_image_url": "https://example.com/garden.jpg",
            "personal_notes": "Private reflection A",
        },
    )
    assert b1.status_code == 201
    assert b1.json()["status"] == "want_to_read"
    assert b1.json()["garden_award"] is None

    b2 = client.post(
        "/api/v1/reading/books",
        headers=headers_a,
        json={"title": "Atomic Habits", "author": "James Clear", "status": "currently_reading"},
    )
    assert b2.status_code == 201
    assert b2.json()["started_at"] is not None
    assert b2.json()["progress_pct"] is None

    b3 = client.post(
        "/api/v1/reading/books",
        headers=headers_a,
        json={"title": "Braiding Sweetgrass", "author": "Robin Wall Kimmerer", "status": "paused"},
    )
    assert b3.status_code == 201

    # Search, status filter, sort, pagination
    search_res = client.get("/api/v1/reading/books?q=Burnett", headers=headers_a).json()
    assert search_res["total"] == 1
    assert search_res["items"][0]["title"] == "The Secret Garden"
    assert search_res["summary"] == {
        "want_to_read": 1,
        "currently_reading": 1,
        "completed": 0,
        "paused": 1,
    }

    sorted_page1 = client.get(
        "/api/v1/reading/books?sort=title_asc&page=1&page_size=2", headers=headers_a
    ).json()
    assert sorted_page1["total"] == 3
    assert [b["title"] for b in sorted_page1["items"]] == ["Atomic Habits", "Braiding Sweetgrass"]

    # Update metadata
    b1_id = b1.json()["id"]
    upd = client.patch(
        f"/api/v1/reading/books/{b1_id}",
        headers=headers_a,
        json={"rating": 5, "personal_notes": "Updated private note"},
    )
    assert upd.status_code == 200
    assert upd.json()["rating"] == 5

    # Cross-user isolation -> 404
    assert client.get(f"/api/v1/reading/books/{b1_id}", headers=headers_b).status_code == 404
    assert (
        client.patch(f"/api/v1/reading/books/{b1_id}", headers=headers_b, json={"title": "Steal"}).status_code
        == 404
    )
    assert client.delete(f"/api/v1/reading/books/{b1_id}", headers=headers_b).status_code == 404

    # Delete own book
    assert client.delete(f"/api/v1/reading/books/{b1_id}", headers=headers_a).status_code == 204
    assert client.get(f"/api/v1/reading/books/{b1_id}", headers=headers_a).status_code == 404


def test_reading_progress_corrections_idempotency_and_no_auto_complete(client, db_session, test_engine):
    seed_catalogs(db_session)
    headers, user_id = _auth_headers(client, email="read.prog@example.com", tz="America/New_York")

    book = client.post(
        "/api/v1/reading/books",
        headers=headers,
        json={"title": "Deep Work", "total_pages": 200},
    ).json()
    bid = book["id"]

    # Forward progress: 0 -> 80 transitions want_to_read -> currently_reading, no GP
    p1 = client.put(
        f"/api/v1/reading/books/{bid}/progress",
        headers=headers,
        json={"current_page": 80, "note": "Great start"},
    )
    assert p1.status_code == 200
    assert p1.json()["status"] == "currently_reading"
    assert p1.json()["progress_pct"] == 40.0
    assert p1.json()["garden_award"] is None

    # Identical update is an idempotent no-op (no duplicate ReadingProgressLog)
    p_dup = client.put(
        f"/api/v1/reading/books/{bid}/progress",
        headers=headers,
        json={"current_page": 80, "note": "Duplicate"},
    )
    assert p_dup.status_code == 200

    # Backwards correction: 80 -> 65 produces signed pages_read = -15
    p_back = client.put(
        f"/api/v1/reading/books/{bid}/progress",
        headers=headers,
        json={"current_page": 65, "note": "Misread page number"},
    )
    assert p_back.status_code == 200
    assert p_back.json()["current_page"] == 65

    # Reaching current_page == total_pages NEVER auto-completes
    p_end = client.put(
        f"/api/v1/reading/books/{bid}/progress",
        headers=headers,
        json={"current_page": 200},
    )
    assert p_end.status_code == 200
    assert p_end.json()["status"] == "currently_reading"
    assert p_end.json()["progress_pct"] == 100.0
    assert p_end.json()["completed_at"] is None
    assert p_end.json()["garden_award"] is None

    # Exceeding total_pages or negative -> 422
    assert (
        client.put(
            f"/api/v1/reading/books/{bid}/progress",
            headers=headers,
            json={"current_page": 201},
        ).status_code
        == 422
    )
    assert (
        client.put(
            f"/api/v1/reading/books/{bid}/progress",
            headers=headers,
            json={"current_page": -1},
        ).status_code
        == 422
    )

    detail = client.get(f"/api/v1/reading/books/{bid}", headers=headers).json()
    assert len(detail["progress_logs"]) == 3
    assert sorted(l["pages_read"] for l in detail["progress_logs"]) == [-15, 80, 135]

    summary = client.get("/api/v1/reading/summary", headers=headers).json()
    assert summary["pages_read_this_month"] == 200
    db_session.commit()

    # Concurrent progress updates against MySQL InnoDB stay consistent
    SessionLocal = sessionmaker(bind=test_engine, autoflush=False, autocommit=False)

    def set_page(target_page: int):
        s = SessionLocal()
        try:
            u = s.scalar(select(User).where(User.id == user_id))
            reading_service.update_progress(
                s, user=u, book_id=bid, payload=ReadingProgressUpdate(current_page=target_page)
            )
            return "ok"
        finally:
            s.close()

    with ThreadPoolExecutor(max_workers=2) as pool:
        res = list(pool.map(set_page, [150, 175]))
    assert res == ["ok", "ok"]
    with SessionLocal() as s:
        b_final = s.scalar(select(Book).where(Book.id == bid))
        logs_final = s.scalars(
            select(ReadingProgressLog)
            .where(ReadingProgressLog.book_id == bid)
            .order_by(ReadingProgressLog.id.asc())
        ).all()
        assert b_final.current_page in (150, 175)
        assert sum(l.pages_read for l in logs_final) == b_final.current_page


def test_reading_lifecycle_garden_rewards_achievements_and_rollback(client, db_session, monkeypatch, test_engine):
    seed_catalogs(db_session)
    headers, user_id = _auth_headers(client, email="read.garden@example.com")

    # 1. Create book and explicitly complete it -> +25 GP + 15 GP (first-book-completed) = 40 GP
    b1 = client.post(
        "/api/v1/reading/books",
        headers=headers,
        json={"title": "Book One", "total_pages": 100, "current_page": 100},
    ).json()
    comp1 = client.patch(
        f"/api/v1/reading/books/{b1['id']}",
        headers=headers,
        json={"status": "completed"},
    )
    assert comp1.status_code == 200
    award1 = comp1.json()["garden_award"]
    assert award1["points_awarded"] == 50
    assert "first-book-completed" in award1["newly_unlocked_achievements"]
    # 25 (book) + 10 (first-seed-planted, since >=10 GP) + 15 (first-book-completed) = 50 GP
    assert award1["total_points"] == 50

    # 2. Reopen and re-complete -> 0 additional GP
    reopen = client.patch(
        f"/api/v1/reading/books/{b1['id']}",
        headers=headers,
        json={"status": "currently_reading"},
    )
    assert reopen.status_code == 200
    assert reopen.json()["completed_at"] is None
    assert reopen.json()["garden_award"] is None

    recomp = client.patch(
        f"/api/v1/reading/books/{b1['id']}",
        headers=headers,
        json={"status": "completed"},
    )
    assert recomp.status_code == 200
    assert recomp.json()["garden_award"]["points_awarded"] == 0
    assert recomp.json()["garden_award"]["total_points"] == 50

    # 3. Delete Book One -> GP and achievements remain untouched
    assert client.delete(f"/api/v1/reading/books/{b1['id']}", headers=headers).status_code == 204
    garden = client.get("/api/v1/garden", headers=headers).json()
    assert garden["total_points"] == 50

    # 4. Complete 4 more books (creating directly as completed) -> 5th unique book unlocks avid-reader (+50 GP)
    for idx in range(2, 6):
        res = client.post(
            "/api/v1/reading/books",
            headers=headers,
            json={"title": f"Book {idx}", "status": "completed"},
        )
        assert res.status_code == 201
        if idx == 5:
            assert "avid-reader" in res.json()["garden_award"]["newly_unlocked_achievements"]

    garden_after = client.get("/api/v1/garden", headers=headers).json()
    # 50 + 4*25 + 50 (avid-reader) = 200 GP
    assert garden_after["total_points"] == 200

    # 5. Rollback on reward processing failure
    b6 = client.post(
        "/api/v1/reading/books",
        headers=headers,
        json={"title": "Rollback Book"},
    ).json()

    def boom(*args, **kwargs):
        raise RuntimeError("Simulated reward failure")

    monkeypatch.setattr(garden_service, "award_points", boom)
    SessionLocal = sessionmaker(bind=test_engine, autoflush=False, autocommit=False)
    with SessionLocal() as s:
        u = s.scalar(select(User).where(User.id == user_id))
        try:
            reading_service.update_book(
                s, user=u, book_id=b6["id"], payload=BookUpdate(status="completed")
            )
            assert False, "Expected RuntimeError"
        except RuntimeError:
            pass
    with SessionLocal() as s:
        b6_db = s.scalar(select(Book).where(Book.id == b6["id"]))
        assert b6_db.status == "want_to_read"
        assert b6_db.completed_at is None


def test_reading_quotes_summary_privacy_and_isolation(client, db_session):
    seed_catalogs(db_session)
    headers_a, _ = _auth_headers(client, email="read.quote.a@example.com")
    headers_b, _ = _auth_headers(client, email="read.quote.b@example.com")

    book = client.post(
        "/api/v1/reading/books",
        headers=headers_a,
        json={
            "title": "Quiet Mind",
            "author": "A. Author",
            "status": "currently_reading",
            "total_pages": 120,
            "current_page": 30,
            "personal_notes": "SECRET_PERSONAL_NOTE",
        },
    ).json()
    bid = book["id"]

    # Add valid quote
    q1 = client.post(
        f"/api/v1/reading/books/{bid}/quotes",
        headers=headers_a,
        json={"quote_text": "SECRET_QUOTE_TEXT", "page_number": 25, "note": "Favorite"},
    )
    assert q1.status_code == 201
    qid = q1.json()["id"]

    # Invalid empty quote or page > total_pages -> 422
    assert (
        client.post(
            f"/api/v1/reading/books/{bid}/quotes",
            headers=headers_a,
            json={"quote_text": "   "},
        ).status_code
        == 422
    )
    assert (
        client.post(
            f"/api/v1/reading/books/{bid}/quotes",
            headers=headers_a,
            json={"quote_text": "Too far", "page_number": 121},
        ).status_code
        == 422
    )

    # Cross-user quote isolation
    assert (
        client.post(
            f"/api/v1/reading/books/{bid}/quotes",
            headers=headers_b,
            json={"quote_text": "Hijack"},
        ).status_code
        == 404
    )
    assert (
        client.delete(f"/api/v1/reading/books/{bid}/quotes/{qid}", headers=headers_b).status_code
        == 404
    )

    # Summary excludes private notes, quotes, and log notes; User B sees empty summary
    summary_a = client.get("/api/v1/reading/summary", headers=headers_a).json()
    assert summary_a["currently_reading_count"] == 1
    assert len(summary_a["currently_reading"]) == 1
    assert "SECRET_PERSONAL_NOTE" not in str(summary_a)
    assert "SECRET_QUOTE_TEXT" not in str(summary_a)

    summary_b = client.get("/api/v1/reading/summary", headers=headers_b).json()
    assert summary_b["currently_reading_count"] == 0
    assert summary_b["currently_reading"] == []

    assert client.delete(f"/api/v1/reading/books/{bid}/quotes/{qid}", headers=headers_a).status_code == 204


def test_reading_concurrent_completion_and_monthly_timezone_boundary(
    client, db_session, monkeypatch, test_engine
):
    seed_catalogs(db_session)
    headers, user_id = _auth_headers(client, email="read.conc@example.com", tz="America/New_York")

    book = client.post(
        "/api/v1/reading/books",
        headers=headers,
        json={"title": "Concurrent Book", "total_pages": 150},
    ).json()
    bid = book["id"]
    db_session.commit()

    SessionLocal = sessionmaker(bind=test_engine, autoflush=False, autocommit=False)

    def complete_once(_):
        s = SessionLocal()
        try:
            u = s.scalar(select(User).where(User.id == user_id))
            out = reading_service.update_book(
                s, user=u, book_id=bid, payload=BookUpdate(status="completed")
            )
            return out.garden_award.points_awarded if out.garden_award else 0
        finally:
            s.close()

    with ThreadPoolExecutor(max_workers=2) as pool:
        awarded = list(pool.map(complete_once, range(2)))

    # Exactly one thread awards 50 GP (25 book + 10 first-seed + 15 first-book); the other awards 0
    assert sorted(awarded) == [0, 50]
    with SessionLocal() as s:
        events = s.scalars(
            select(GardenPointEvent).where(
                GardenPointEvent.user_id == user_id,
                GardenPointEvent.event_key == f"reading_complete:{bid}",
            )
        ).all()
        assert len(events) == 1

    # Monthly boundary & prior-month log test in America/New_York:
    # Seed a prior-month log (2026-11-30, +100 pages) and a Dec 1 correction (-12 pages)
    with SessionLocal() as s:
        s.add_all(
            [
                ReadingProgressLog(
                    user_id=user_id,
                    book_id=bid,
                    log_date=date(2026, 11, 30),
                    previous_page=0,
                    new_page=100,
                    pages_read=100,
                ),
                ReadingProgressLog(
                    user_id=user_id,
                    book_id=bid,
                    log_date=date(2026, 12, 1),
                    previous_page=100,
                    new_page=88,
                    pages_read=-12,
                ),
            ]
        )
        s.commit()

    # At 2026-12-01T02:00:00Z, it is still 2026-11-30 21:00 in America/New_York -> November sum = 100
    monkeypatch.setattr(reading_service, "get_user_today", lambda _u: date(2026, 11, 30))
    nov_summary = client.get("/api/v1/reading/summary", headers=headers).json()
    assert nov_summary["pages_read_this_month"] == 100

    # On 2026-12-15 in America/New_York -> December sum = -12 (excludes Nov +100)
    monkeypatch.setattr(reading_service, "get_user_today", lambda _u: date(2026, 12, 15))
    dec_summary = client.get("/api/v1/reading/summary", headers=headers).json()
    assert dec_summary["pages_read_this_month"] == -12
