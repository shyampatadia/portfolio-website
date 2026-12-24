"""Who counts as a visitor: local tests, robots and the owner never do, and nothing is cut off."""
from unittest.mock import MagicMock, patch

import pytest

from app.core import audience as rules

LIVE = {"Origin": "https://shyampatadia.github.io"}
CHROME = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/142.0.0.0 Safari/537.36"
PHONE = "Mozilla/5.0 (iPhone; CPU iPhone OS 18_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.5 Mobile/15E148 Safari/604.1"
HOME, OTHER, CLOUD = "73.1.2.3", "98.10.20.30", "52.95.110.1"  # two homes and an Amazon address


def view(visitor, ip=HOME, path="/portfolio-website/", agent=CHROME, day="2026-12-01", referrer=None):
    return {"visitor_id": visitor, "ip_address": ip, "page_path": path, "user_agent": agent,
            "created_at": f"{day}T10:00:00+00:00", "referrer": referrer}


@pytest.fixture(autouse=True)
def clean():
    rules.forget()
    yield
    rules.forget()


def reasons(rows):
    return [r["left_out"] for r in rules.judge(rows)["left_out"]]


def test_real_people_count_once_however_much_they_look_around():
    crowd = rules.judge([view("a"), view("a", day="2026-12-09"), view("b", OTHER)])
    assert (crowd["total"], len(crowd["real"])) == (2, 3)


@pytest.mark.parametrize("ip", ["127.0.0.1", "192.168.1.20", "10.0.0.4", "::1"])
def test_local_addresses_are_testing(ip):
    assert reasons([view("a", ip)]) == ["testing"]


def test_one_local_visit_marks_the_whole_browser():
    assert reasons([view("a"), view("a", referrer="http://192.168.1.5:5500/index.html")]) == ["testing"] * 2


@pytest.mark.parametrize("agent", ["Googlebot/2.1", "Mozilla/5.0 HeadlessChrome/120", "python-requests/2", "", None])
def test_declared_robots(agent):
    assert reasons([view("a", agent=agent)]) == ["bot"]


def test_ordinary_browsers_are_not_robots():
    for agent in (CHROME, PHONE, "Mozilla/5.0 (Linux; Android 13; CUBOT P80) Chrome/142.0 Mobile Safari/537.36"):
        assert not rules.is_bot_agent(agent)


def test_hosting_networks():
    assert reasons([view("a", CLOUD)]) == ["hosting"]
    assert not rules.is_hosting_ip(HOME) and not rules.is_hosting_ip("not an address") and not rules.is_hosting_ip(None)


def test_owner_is_left_out_past_visits_included():
    crowd = rules.judge([view("me"), view("a", OTHER), view("me", ip=None, path=rules.OWNER_PATH, agent=None)])
    assert crowd["total"] == 1 and [r["left_out"] for r in crowd["left_out"]] == ["you"]


def test_same_browser_with_a_new_id_the_same_day_counts_once():
    assert rules.judge([view("a"), view("b"), view("c")])["total"] == 1
    assert rules.judge([view("a"), view("b", day="2026-12-02")])["total"] == 2
    assert rules.judge([view("a"), view("b", agent=PHONE)])["total"] == 2


def test_matches_are_followed_through():
    rows = [view("a"), view("b", OTHER), view("b"), view("c", OTHER)]
    assert rules.judge(rows)["total"] == 1


def database(rows):
    """Like Supabase: never more than 1000 rows at once."""
    db = MagicMock()
    query = db.table.return_value.select.return_value.order.return_value.order.return_value
    query.range.side_effect = lambda a, b: MagicMock(
        **{"execute.return_value.data": rows[a:min(b + 1, a + 1000)]})
    return db


def test_reads_past_the_first_thousand_rows():
    rows = [view(f"v{i}", f"73.{i // 250}.{i % 250}.9") for i in range(2300)]
    with patch.object(rules, "supabase_admin", database(rows)):
        assert rules.audience()["total"] == 2300


def test_public_count(client):
    with patch.object(rules, "supabase_admin", database([view("a"), view("b", OTHER), view("c", CLOUD)])):
        reply = client.get("/api/analytics/visitors")
    assert reply.status_code == 200
    assert reply.json() == {"visitors": 2, "since": "2026-12-01T10:00:00Z"}
    assert "s-maxage" in reply.headers["cache-control"]


@pytest.mark.parametrize("path,body", [
    ("page", {"page_path": "/", "visitor_id": "v_1", "user_agent": CHROME}),
    ("tab", {"tab_name": "about", "visitor_id": "v_1"}),
    ("resume", {"action_type": "view", "visitor_id": "v_1", "user_agent": CHROME}),
    ("blog", {"blog_post_id": "1", "blog_post_slug": "s", "visitor_id": "v_1", "user_agent": CHROME}),
])
def test_only_the_live_site_can_add_visits(client, path, body):
    with patch("app.api.analytics.supabase_admin") as db, \
            patch("app.api.analytics.get_location_from_ip", return_value={}):
        for origin in ({}, {"Origin": "http://127.0.0.1:4173"}, {"Origin": "http://localhost:4173"}, {"Origin": "null"}):
            assert client.post(f"/api/analytics/track/{path}", json=body, headers=origin).status_code == 201
        assert not db.table.called
        client.post(f"/api/analytics/track/{path}", json=body, headers={**LIVE, "X-Forwarded-For": HOME})
        saved = db.table.return_value.insert.call_args[0][0]
    assert saved["visitor_id"] == "v_1"
    if path == "blog":
        assert "user_agent" not in saved  # the table has no such column


def test_marking_a_browser_needs_the_admin(client, auth_headers):
    assert client.post("/api/analytics/owner", json={"visitor_id": "v_1"}).status_code in (401, 403)
    assert client.delete("/api/analytics/owner/v_1").status_code in (401, 403)
    db = database([view("v_1")])
    with patch.object(rules, "supabase_admin", db), patch("app.api.analytics.supabase_admin", db):
        assert client.post("/api/analytics/owner", json={"visitor_id": "v_1"}, headers=auth_headers).status_code == 201
    assert db.table.return_value.insert.call_args[0][0]["page_path"] == rules.OWNER_PATH


def test_admin_totals(client, auth_headers):
    db = database([view("a"), view("b", OTHER), view("t", "127.0.0.1"), view("h", CLOUD)])
    with patch.object(rules, "supabase_admin", db), patch("app.api.analytics.supabase_admin", db), \
            patch("app.api.analytics.read_all", return_value=[]):
        stats = client.get("/api/analytics/stats/overall", headers=auth_headers).json()
        recent = client.get("/api/analytics/activity/recent", headers=auth_headers).json()
        left = client.get("/api/analytics/activity/recent?left_out=true", headers=auth_headers).json()
    assert (stats["unique_visitors_total"], stats["total_page_views"]) == (2, 2)
    assert stats["left_out"]["testing"] == {"views": 1, "visitors": 1}
    assert [r["visitor_id"] for r in recent] == ["b", "a"]
    assert {r["left_out"] for r in left} == {"testing", "hosting"}


@pytest.mark.parametrize("referrer,path,name", [
    ("https://www.linkedin.com/feed", "/", "LinkedIn"), ("android-app://com.linkedin.android/", "/", "LinkedIn"),
    ("https://t.co/abc", "/", "X"), ("https://www.google.co.in/", "/", "Google"), ("https://github.com/x", "/", "GitHub"),
    ("https://reddit.com/r/x", "/", "Reddit"), ("https://content.com/", "/", "content.com"), (None, "/", None), (None, None, None),
    ("https://shyampatadia.github.io/", "/", None), (None, "/?utm_source=hihello.com", "hihello.com"),
    (None, "/?ref=https://coder.social", "coder.social"), ("http://[broken", "/", None),
])
def test_sources(referrer, path, name):
    assert rules.source_of(referrer, path) == name


def at(row, clock):
    return {**row, "created_at": f"2026-12-01T{clock}:00+00:00"}


def test_people_and_their_visits():
    blog = "/portfolio-website/blog/post.html?slug=dsa"
    crowd = rules.judge([
        at(view("a", referrer="https://github.com/"), "10:00"), at(view("a", path=blog), "10:20"),
        at(view("a"), "18:00"), at(view("b", OTHER), "09:00"), at(view("t", "127.0.0.1"), "11:00"),
    ])
    tabs = [{"visitor_id": v, "tab_name": n, "created_at": f"2026-12-01T{t}:00+00:00"} for v, n, t in
            [("a", "research", "10:05"), ("a", "projects", "10:06"), ("a", "skills", "18:01"), ("t", "about", "11:00")]]
    resume = [{"visitor_id": v, "action_type": a, "ip_address": ip, "user_agent": CHROME, "created_at": "2026-12-01T18:02:00+00:00"}
              for v, a, ip in [("a", "view", HOME), ("a", "download", HOME), ("only", "view", "98.1.1.1"), ("bot", "view", CLOUD)]]
    found = rules.gather(crowd, tabs, resume)
    assert [p["id"] for p in found["people"]] == ["a", "b"]
    first, second = found["people"][0]["visits"]
    assert (first["source"], first["sections"], first["posts"], first["resume"]) == ("GitHub", ["projects"], ["dsa"], None)
    assert (second["source"], second["sections"], second["resume"]) == (None, ["skills"], "download")
    assert [r["person"] for r in found["resume"]] == ["a", "a", "only"]


def test_people_endpoint(client, auth_headers):
    assert client.get("/api/analytics/people").status_code in (401, 403)
    tables = {"page_views": [view("a"), view("t", "127.0.0.1")], "tab_views": [], "resume_views": []}
    with patch.object(rules, "read_all", side_effect=lambda table, columns: tables[table]):
        body = client.get("/api/analytics/people", headers=auth_headers).json()
    assert [p["id"] for p in body["people"]] == ["a"] and "ip_address" not in body["people"][0]
    assert body["left_out"]["testing"] == {"views": 1, "visitors": 1}
