def _register_and_auth(client, email: str, name: str = "Budget Tester"):
    res = client.post(
        "/api/v1/auth/register",
        json={"name": name, "email": email, "password": "Password123!"},
    )
    assert res.status_code == 201
    data = res.json()
    return data["user"], {"Authorization": f"Bearer {data['access_token']}"}


def test_currency_preference_and_default_categories_seeded(client):
    _, headers = _register_and_auth(client, "budget.curr@example.com")

    me_res = client.get("/api/v1/users/me", headers=headers)
    assert me_res.status_code == 200
    assert me_res.json()["preferences"]["preferred_currency"] == "INR"

    # Allowed before any budget records exist
    pref_res = client.patch(
        "/api/v1/users/me/preferences",
        headers=headers,
        json={"preferred_currency": "USD"},
    )
    assert pref_res.status_code == 200
    assert pref_res.json()["preferred_currency"] == "USD"

    cats_res = client.get("/api/v1/budget/categories", headers=headers)
    assert cats_res.status_code == 200
    cats = cats_res.json()
    assert len(cats) == 16
    assert any(c["name"] == "Food & Dining" and c["type"] == "expense" for c in cats)
    assert any(c["name"] == "Salary" and c["type"] == "income" for c in cats)

    # Create a transaction in USD
    food_cat = next(c for c in cats if c["name"] == "Food & Dining")
    tx_res = client.post(
        "/api/v1/budget/transactions",
        headers=headers,
        json={
            "type": "expense",
            "category_id": food_cat["id"],
            "amount": "12.50",
            "transaction_date": "2026-12-10",
            "payment_method": "credit_card",
            "description": "Lunch",
        },
    )
    assert tx_res.status_code == 201
    assert tx_res.json()["currency"] == "USD"

    # Currency change must be rejected now that financial records exist
    blocked_res = client.patch(
        "/api/v1/users/me/preferences",
        headers=headers,
        json={"preferred_currency": "INR"},
    )
    assert blocked_res.status_code == 409

    # Mismatched transaction currency rejected
    mismatch_res = client.post(
        "/api/v1/budget/transactions",
        headers=headers,
        json={
            "type": "expense",
            "category_id": food_cat["id"],
            "amount": "100.00",
            "currency": "INR",
            "transaction_date": "2026-12-11",
        },
    )
    assert mismatch_res.status_code == 422


def test_decimal_precision_idempotency_and_refund_rules(client):
    _, headers_a = _register_and_auth(client, "budget.prec.a@example.com")
    _, headers_b = _register_and_auth(client, "budget.prec.b@example.com")

    cats_a = client.get("/api/v1/budget/categories", headers=headers_a).json()
    cats_b = client.get("/api/v1/budget/categories", headers=headers_b).json()
    groceries_a = next(c for c in cats_a if c["name"] == "Groceries")
    groceries_b = next(c for c in cats_b if c["name"] == "Groceries")
    salary_a = next(c for c in cats_a if c["name"] == "Salary")

    # Reject >2 decimal places for INR and reject float-style or negative
    bad_scale = client.post(
        "/api/v1/budget/transactions",
        headers=headers_a,
        json={
            "type": "expense",
            "category_id": groceries_a["id"],
            "amount": "10.123",
            "transaction_date": "2026-12-05",
        },
    )
    assert bad_scale.status_code == 422

    # 0.10 + 0.20 == 0.30 exact decimal math + idempotency
    tx1 = client.post(
        "/api/v1/budget/transactions",
        headers=headers_a,
        json={
            "type": "expense",
            "category_id": groceries_a["id"],
            "amount": "0.10",
            "transaction_date": "2026-12-05",
            "description": "Item A",
            "client_request_id": "req-001",
        },
    )
    assert tx1.status_code == 201
    tx1_id = tx1.json()["id"]

    # Same user, same client_request_id, same payload -> returns original
    tx1_dup = client.post(
        "/api/v1/budget/transactions",
        headers=headers_a,
        json={
            "type": "expense",
            "category_id": groceries_a["id"],
            "amount": "0.10",
            "transaction_date": "2026-12-05",
            "description": "Item A",
            "client_request_id": "req-001",
        },
    )
    assert tx1_dup.status_code == 201
    assert tx1_dup.json()["id"] == tx1_id

    # Same user, same client_request_id, different payload -> 409 Conflict
    tx1_conflict = client.post(
        "/api/v1/budget/transactions",
        headers=headers_a,
        json={
            "type": "expense",
            "category_id": groceries_a["id"],
            "amount": "0.99",
            "transaction_date": "2026-12-05",
            "description": "Item A",
            "client_request_id": "req-001",
        },
    )
    assert tx1_conflict.status_code == 409

    # Different user may reuse the same client_request_id independently
    tx_b = client.post(
        "/api/v1/budget/transactions",
        headers=headers_b,
        json={
            "type": "expense",
            "category_id": groceries_b["id"],
            "amount": "50.00",
            "transaction_date": "2026-12-05",
            "client_request_id": "req-001",
        },
    )
    assert tx_b.status_code == 201

    tx2 = client.post(
        "/api/v1/budget/transactions",
        headers=headers_a,
        json={
            "type": "expense",
            "category_id": groceries_a["id"],
            "amount": "0.20",
            "transaction_date": "2026-12-06",
            "description": "Item B",
        },
    )
    assert tx2.status_code == 201
    tx2_id = tx2.json()["id"]

    # Refund linked to tx2 (0.05) -> net expenses = 0.10 + 0.20 - 0.05 = 0.25
    ref_ok = client.post(
        "/api/v1/budget/transactions",
        headers=headers_a,
        json={
            "type": "refund",
            "category_id": groceries_a["id"],
            "related_transaction_id": tx2_id,
            "amount": "0.05",
            "transaction_date": "2026-12-07",
            "description": "Partial refund",
        },
    )
    assert ref_ok.status_code == 201

    # Cumulative refund exceeding parent expense -> 422
    ref_too_big = client.post(
        "/api/v1/budget/transactions",
        headers=headers_a,
        json={
            "type": "refund",
            "category_id": groceries_a["id"],
            "related_transaction_id": tx2_id,
            "amount": "0.16",
            "transaction_date": "2026-12-07",
        },
    )
    assert ref_too_big.status_code == 422

    # Deleting parent expense while refund exists -> 409
    assert client.delete(f"/api/v1/budget/transactions/{tx2_id}", headers=headers_a).status_code == 409

    # Income in Dec
    assert (
        client.post(
            "/api/v1/budget/transactions",
            headers=headers_a,
            json={
                "type": "income",
                "category_id": salary_a["id"],
                "amount": "1.00",
                "transaction_date": "2026-12-01",
            },
        ).status_code
        == 201
    )

    summary = client.get("/api/v1/budget/summary?year=2026&month=12", headers=headers_a).json()
    assert summary["total_income"] == "1.00"
    assert summary["gross_expenses"] == "0.30"
    assert summary["total_refunds"] == "0.05"
    assert summary["total_expenses"] == "0.25"
    assert summary["net_cash_flow"] == "0.75"
    assert summary["surplus_rate"] == "75.0"


def test_category_integrity_reassignment_and_budgets(client):
    _, headers = _register_and_auth(client, "budget.cat@example.com")

    custom_a = client.post(
        "/api/v1/budget/categories",
        headers=headers,
        json={"name": "Coffee", "type": "expense", "icon": "coffee", "color": "#8B5E3C"},
    ).json()
    custom_b = client.post(
        "/api/v1/budget/categories",
        headers=headers,
        json={"name": "Dining Out", "type": "expense", "icon": "utensils", "color": "#C97A63"},
    ).json()

    # Log expense & budget allocation on custom_a and custom_b
    assert (
        client.post(
            "/api/v1/budget/transactions",
            headers=headers,
            json={
                "type": "expense",
                "category_id": custom_a["id"],
                "amount": "450.00",
                "transaction_date": "2026-12-12",
            },
        ).status_code
        == 201
    )

    budget_res = client.put(
        "/api/v1/budget/monthly/2026/12",
        headers=headers,
        json={
            "overall_limit": "1000.00",
            "category_allocations": [
                {"category_id": custom_a["id"], "allocated_amount": "300.00"},
                {"category_id": custom_b["id"], "allocated_amount": "200.00"},
            ],
        },
    )
    assert budget_res.status_code == 200
    b_data = budget_res.json()
    assert b_data["total_spent"] == "450.00"
    assert b_data["utilization_percent"] == "45.0"
    coffee_row = next(c for c in b_data["category_budgets"] if c["category_id"] == custom_a["id"])
    assert coffee_row["is_over_budget"] is True
    assert coffee_row["utilization_percent"] == "150.0"

    # Changing type while referenced -> 409
    assert (
        client.patch(
            f"/api/v1/budget/categories/{custom_a['id']}",
            headers=headers,
            json={"type": "income"},
        ).status_code
        == 409
    )

    # Deleting without reassignment -> 409
    assert client.delete(f"/api/v1/budget/categories/{custom_a['id']}", headers=headers).status_code == 409

    # Deleting with atomic reassignment to custom_b merges allocations (300 + 200 = 500)
    assert (
        client.delete(
            f"/api/v1/budget/categories/{custom_a['id']}?reassign_to_category_id={custom_b['id']}",
            headers=headers,
        ).status_code
        == 204
    )

    after_budget = client.get("/api/v1/budget/monthly?year=2026&month=12", headers=headers).json()
    assert len(after_budget["category_budgets"]) == 1
    merged_row = after_budget["category_budgets"][0]
    assert merged_row["category_id"] == custom_b["id"]
    assert merged_row["allocated_amount"] == "500.00"
    assert merged_row["spent_amount"] == "450.00"
    assert merged_row["is_over_budget"] is False


def test_savings_goals_separation_and_cross_user_isolation(client):
    _, headers_a = _register_and_auth(client, "budget.sav.a@example.com")
    _, headers_b = _register_and_auth(client, "budget.sav.b@example.com")

    cats_a = client.get("/api/v1/budget/categories", headers=headers_a).json()
    salary_a = next(c for c in cats_a if c["name"] == "Salary")
    food_a = next(c for c in cats_a if c["name"] == "Food & Dining")

    assert (
        client.post(
            "/api/v1/budget/transactions",
            headers=headers_a,
            json={
                "type": "income",
                "category_id": salary_a["id"],
                "amount": "10000.00",
                "transaction_date": "2026-12-01",
            },
        ).status_code
        == 201
    )
    assert (
        client.post(
            "/api/v1/budget/transactions",
            headers=headers_a,
            json={
                "type": "expense",
                "category_id": food_a["id"],
                "amount": "3000.00",
                "transaction_date": "2026-12-02",
            },
        ).status_code
        == 201
    )

    goal = client.post(
        "/api/v1/budget/savings-goals",
        headers=headers_a,
        json={"name": "Emergency Fund", "target_amount": "5000.00", "target_date": "2027-06-01"},
    ).json()
    goal_id = goal["id"]

    # Contribute 5000.00 -> auto-completes goal
    c1 = client.post(
        f"/api/v1/budget/savings-goals/{goal_id}/contributions",
        headers=headers_a,
        json={"amount": "5000.00", "contribution_date": "2026-12-05", "note": "Initial deposit"},
    )
    assert c1.status_code == 201
    contrib_id = c1.json()["id"]

    goals_list = client.get("/api/v1/budget/savings-goals", headers=headers_a).json()
    assert goals_list[0]["status"] == "completed"
    assert goals_list[0]["saved_amount"] == "5000.00"
    assert goals_list[0]["progress_percent"] == "100.0"

    # Additional contribution to completed goal is blocked (409)
    assert (
        client.post(
            f"/api/v1/budget/savings-goals/{goal_id}/contributions",
            headers=headers_a,
            json={"amount": "100.00", "contribution_date": "2026-12-06"},
        ).status_code
        == 409
    )

    # Summary: contributions do NOT inflate total_expenses
    summary = client.get("/api/v1/budget/summary?year=2026&month=12", headers=headers_a).json()
    assert summary["total_income"] == "10000.00"
    assert summary["total_expenses"] == "3000.00"
    assert summary["net_cash_flow"] == "7000.00"
    assert summary["monthly_savings_contributed"] == "5000.00"
    assert summary["available_after_expenses_and_savings"] == "2000.00"
    assert summary["surplus_rate"] == "70.0"
    assert summary["goal_contribution_rate"] == "50.0"

    # Analytics endpoint
    analytics = client.get("/api/v1/budget/analytics?year=2026&month=12&months=3", headers=headers_a).json()
    assert len(analytics["series"]) == 3
    assert analytics["series"][-1]["savings_contributed"] == "5000.00"

    # Editing contribution down recalculates goal status back to active
    assert (
        client.patch(
            f"/api/v1/budget/savings-goals/{goal_id}/contributions/{contrib_id}",
            headers=headers_a,
            json={"amount": "2500.00"},
        ).status_code
        == 200
    )
    goals_after = client.get("/api/v1/budget/savings-goals", headers=headers_a).json()
    assert goals_after[0]["status"] == "active"
    assert goals_after[0]["saved_amount"] == "2500.00"

    # Cross-user isolation
    assert client.get(f"/api/v1/budget/savings-goals/{goal_id}/contributions", headers=headers_b).status_code == 404
    assert client.delete(f"/api/v1/budget/savings-goals/{goal_id}", headers=headers_b).status_code == 404

    # Dashboard summary must NOT expose any budget data
    dash = client.get("/api/v1/dashboard/summary", headers=headers_a).json()
    assert "total_income" not in dash
    assert "budget" not in dash


def test_cross_month_refund_accounting_and_zero_income_rates(client):
    _, headers = _register_and_auth(client, "budget.crossmonth@example.com")
    cats = client.get("/api/v1/budget/categories", headers=headers).json()
    shopping = next(c for c in cats if c["name"] == "Shopping")

    # Expense in November 2026
    exp = client.post(
        "/api/v1/budget/transactions",
        headers=headers,
        json={
            "type": "expense",
            "category_id": shopping["id"],
            "amount": "100.00",
            "transaction_date": "2026-11-28",
            "description": "Jacket",
        },
    )
    assert exp.status_code == 201
    exp_id = exp.json()["id"]

    # Budget set in December 2026
    assert (
        client.put(
            "/api/v1/budget/monthly/2026/12",
            headers=headers,
            json={
                "overall_limit": "500.00",
                "category_allocations": [
                    {"category_id": shopping["id"], "allocated_amount": "200.00"}
                ],
            },
        ).status_code
        == 200
    )

    # Partial refund arrives in December 2026 with zero December income
    ref = client.post(
        "/api/v1/budget/transactions",
        headers=headers,
        json={
            "type": "refund",
            "category_id": shopping["id"],
            "related_transaction_id": exp_id,
            "amount": "40.00",
            "transaction_date": "2026-12-03",
            "description": "Partial jacket refund",
        },
    )
    assert ref.status_code == 201

    nov = client.get("/api/v1/budget/summary?year=2026&month=11", headers=headers).json()
    assert nov["gross_expenses"] == "100.00"
    assert nov["total_refunds"] == "0.00"
    assert nov["total_expenses"] == "100.00"

    dec = client.get("/api/v1/budget/summary?year=2026&month=12", headers=headers).json()
    assert dec["total_income"] == "0.00"
    assert dec["gross_expenses"] == "0.00"
    assert dec["total_refunds"] == "40.00"
    assert dec["total_expenses"] == "-40.00"
    assert dec["net_cash_flow"] == "40.00"
    assert dec["surplus_rate"] is None
    assert dec["goal_contribution_rate"] is None
    assert dec["budget_utilization_percent"] == "0.0"
    assert dec["category_breakdown"] == []


def test_concurrent_refunds_and_currency_change_against_mysql_innodb(client, test_engine):
    from concurrent.futures import ThreadPoolExecutor
    from datetime import date
    from decimal import Decimal
    from sqlalchemy import select
    from sqlalchemy.orm import sessionmaker

    from app.core.exceptions import AppException, ConflictError
    from app.models.budget import BudgetCategory, BudgetTransaction
    from app.models.user import User
    from app.schemas.budget import BudgetTransactionCreate
    from app.schemas.user import UserPreferencesUpdate
    from app.services import budget_service, user_service

    user_data, headers = _register_and_auth(client, "budget.concurrent@example.com")
    user_id = user_data["id"]

    cats = client.get("/api/v1/budget/categories", headers=headers).json()
    groceries = next(c for c in cats if c["name"] == "Groceries")

    exp = client.post(
        "/api/v1/budget/transactions",
        headers=headers,
        json={
            "type": "expense",
            "category_id": groceries["id"],
            "amount": "100.00",
            "transaction_date": "2026-12-15",
            "description": "Bulk order",
        },
    )
    assert exp.status_code == 201
    exp_id = exp.json()["id"]

    SessionLocal = sessionmaker(bind=test_engine, autoflush=False, autocommit=False)

    def attempt_refund():
        session = SessionLocal()
        try:
            u = session.scalar(select(User).where(User.id == user_id))
            budget_service.create_transaction(
                session,
                user=u,
                payload=BudgetTransactionCreate(
                    type="refund",
                    category_id=groceries["id"],
                    related_transaction_id=exp_id,
                    amount=Decimal("60.00"),
                    transaction_date=date(2026, 12, 16),
                ),
            )
            return "ok"
        except AppException as exc:
            session.rollback()
            return exc.code
        finally:
            session.close()

    with ThreadPoolExecutor(max_workers=2) as pool:
        results = list(pool.map(lambda _: attempt_refund(), range(2)))

    assert sorted(results) == ["REFUND_EXCEEDS_EXPENSE", "ok"]

    # Second user with no records yet: race currency change vs INR transaction creation
    user2_data, _ = _register_and_auth(client, "budget.curr.race@example.com")
    user2_id = user2_data["id"]

    # Ensure categories exist for user2 first
    with SessionLocal() as s:
        u2 = s.scalar(select(User).where(User.id == user2_id))
        cat2_id = s.scalar(
            select(BudgetCategory.id).where(
                BudgetCategory.user_id == user2_id,
                BudgetCategory.type == "expense",
            )
        )
        assert u2 is not None and cat2_id is not None

    def race_currency_change():
        session = SessionLocal()
        try:
            u = session.scalar(select(User).where(User.id == user2_id))
            user_service.update_user_preferences(
                session,
                user=u,
                payload=UserPreferencesUpdate(preferred_currency="USD"),
            )
            return "changed"
        except ConflictError:
            session.rollback()
            return "blocked"
        finally:
            session.close()

    def race_inr_tx():
        session = SessionLocal()
        try:
            u = session.scalar(select(User).where(User.id == user2_id))
            budget_service.create_transaction(
                session,
                user=u,
                payload=BudgetTransactionCreate(
                    type="expense",
                    category_id=cat2_id,
                    amount=Decimal("25.00"),
                    currency="INR",
                    transaction_date=date(2026, 12, 16),
                ),
            )
            return "created"
        except AppException as exc:
            session.rollback()
            return exc.code
        finally:
            session.close()

    with ThreadPoolExecutor(max_workers=2) as pool:
        f1 = pool.submit(race_currency_change)
        f2 = pool.submit(race_inr_tx)
        r_curr, r_tx = f1.result(), f2.result()

    # Invariant: either currency changed and INR tx was rejected, OR INR tx succeeded and currency change was blocked
    assert (r_curr == "changed" and r_tx == "CURRENCY_MISMATCH") or (
        r_curr == "blocked" and r_tx == "created"
    )


def test_transaction_sorting_pagination_and_refund_after_reassignment(client):
    _, headers = _register_and_auth(client, "budget.sortpage@example.com")

    cat_a = client.post(
        "/api/v1/budget/categories",
        headers=headers,
        json={"name": "Tech Gear", "type": "expense", "icon": "laptop", "color": "#5C8374"},
    ).json()
    cat_b = client.post(
        "/api/v1/budget/categories",
        headers=headers,
        json={"name": "Electronics", "type": "expense", "icon": "cpu", "color": "#7A9BB8"},
    ).json()

    exp1 = client.post(
        "/api/v1/budget/transactions",
        headers=headers,
        json={
            "type": "expense",
            "category_id": cat_a["id"],
            "amount": "200.00",
            "transaction_date": "2026-12-01",
            "description": "Keyboard",
        },
    ).json()
    client.post(
        "/api/v1/budget/transactions",
        headers=headers,
        json={
            "type": "expense",
            "category_id": cat_a["id"],
            "amount": "50.00",
            "transaction_date": "2026-12-10",
            "description": "Mouse",
        },
    )
    ref1 = client.post(
        "/api/v1/budget/transactions",
        headers=headers,
        json={
            "type": "refund",
            "category_id": cat_a["id"],
            "related_transaction_id": exp1["id"],
            "amount": "75.00",
            "transaction_date": "2026-12-12",
            "description": "Keyboard partial refund",
        },
    ).json()

    # Sort by highest_amount with pagination (limit=2)
    p1 = client.get(
        "/api/v1/budget/transactions?sort=highest_amount&limit=2&offset=0",
        headers=headers,
    ).json()
    assert p1["total_count"] == 3
    assert [t["amount"] for t in p1["items"]] == ["200.00", "75.00"]

    p2 = client.get(
        "/api/v1/budget/transactions?sort=highest_amount&limit=2&offset=2",
        headers=headers,
    ).json()
    assert [t["amount"] for t in p2["items"]] == ["50.00"]

    # Reassign cat_a -> cat_b and verify refund link & category remain intact
    assert (
        client.delete(
            f"/api/v1/budget/categories/{cat_a['id']}?reassign_to_category_id={cat_b['id']}",
            headers=headers,
        ).status_code
        == 204
    )
    after = client.get("/api/v1/budget/transactions?sort=oldest", headers=headers).json()
    assert after["total_count"] == 3
    reassigned_ref = next(t for t in after["items"] if t["id"] == ref1["id"])
    assert reassigned_ref["category_id"] == cat_b["id"]
    assert reassigned_ref["related_transaction_id"] == exp1["id"]


def test_monthly_budget_configured_state_and_archived_allocation_preservation(client):
    _, headers = _register_and_auth(client, "budget.monthly.cfg@example.com")
    cats = client.get("/api/v1/budget/categories", headers=headers).json()
    food = next(c for c in cats if c["name"] == "Food & Dining")

    # Unset budget has is_configured == False
    unset = client.get("/api/v1/budget/monthly?year=2026&month=12", headers=headers).json()
    assert unset["is_configured"] is False
    assert unset["overall_limit"] == "0.00"
    assert unset["created_at"] is None

    # Explicitly saved 0.00 budget has is_configured == True
    saved_zero = client.put(
        "/api/v1/budget/monthly/2026/12",
        headers=headers,
        json={
            "overall_limit": "0.00",
            "category_allocations": [{"category_id": food["id"], "allocated_amount": "250.00"}],
        },
    ).json()
    assert saved_zero["is_configured"] is True
    assert saved_zero["overall_limit"] == "0.00"
    assert saved_zero["created_at"] is not None

    # Archive Food & Dining, then update overall_limit while preserving existing Food allocation
    assert (
        client.patch(
            f"/api/v1/budget/categories/{food['id']}",
            headers=headers,
            json={"is_archived": True},
        ).status_code
        == 200
    )
    updated = client.put(
        "/api/v1/budget/monthly/2026/12",
        headers=headers,
        json={
            "overall_limit": "1000.00",
            "category_allocations": [{"category_id": food["id"], "allocated_amount": "300.00"}],
        },
    )
    assert updated.status_code == 200
    assert updated.json()["category_budgets"][0]["allocated_amount"] == "300.00"
    assert updated.json()["category_budgets"][0]["is_archived"] is True
