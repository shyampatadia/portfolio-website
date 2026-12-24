"""Books: the finish date has to reach Supabase as plain JSON, and be clearable."""
import json
from unittest.mock import MagicMock, patch

BOOK = {"title": "Infinity", "author": "Ian Stewart", "status": "read", "category": "Mathematics"}
ROW = {**BOOK, "id": "1", "created_at": "2026-01-01", "updated_at": "2026-01-01"}


def admin_db(row):
    db = MagicMock()
    table = db.table.return_value
    table.insert.return_value.execute.return_value.data = [row]
    table.update.return_value.eq.return_value.execute.return_value.data = [row]
    return db, table


def test_create_saves_finish_date(client, auth_headers):
    db, table = admin_db({**ROW, "date_finished": "2026-12-20"})
    with patch("app.api.books.supabase_admin", db):
        response = client.post("/api/books", json={**BOOK, "date_finished": "2026-12-20"}, headers=auth_headers)
    assert response.status_code == 201
    assert response.json()["date_finished"] == "2026-12-20"
    sent = table.insert.call_args[0][0]
    assert json.loads(json.dumps(sent))["date_finished"] == "2026-12-20"


def test_create_works_without_finish_date(client, auth_headers):
    db, table = admin_db(ROW)
    with patch("app.api.books.supabase_admin", db):
        response = client.post("/api/books", json=BOOK, headers=auth_headers)
    assert response.status_code == 201
    assert table.insert.call_args[0][0]["date_finished"] is None


def test_update_can_set_and_clear_finish_date(client, auth_headers):
    db, table = admin_db(ROW)
    with patch("app.api.books.supabase_admin", db):
        assert client.put("/api/books/1", json={"date_finished": "2026-12-20"}, headers=auth_headers).status_code == 200
        assert table.update.call_args[0][0] == {"date_finished": "2026-12-20"}
        assert client.put("/api/books/1", json={"date_finished": None}, headers=auth_headers).status_code == 200
        assert table.update.call_args[0][0] == {"date_finished": None}


def test_other_edits_leave_the_date_alone(client, auth_headers):
    db, table = admin_db(ROW)
    with patch("app.api.books.supabase_admin", db):
        client.put("/api/books/1", json={"visible": False}, headers=auth_headers)
    assert table.update.call_args[0][0] == {"visible": False}


def test_bad_finish_date_is_refused(client, auth_headers):
    assert client.post("/api/books", json={**BOOK, "date_finished": "soon"}, headers=auth_headers).status_code == 422
