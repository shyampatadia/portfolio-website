"""
Who counts as a visitor. Every visitor number, in the admin and on the site, comes from here.

Rows are never deleted: each saved page view is judged when it is read, so a better rule also
corrects the past. A page view is left out when it is
  you      from a browser marked as the owner's (see OWNER_PATH)
  testing  from this computer or home network, or from a copy of the site running there
  bot      from a browser that says it is one
  hosting  from a hosting company's network, where robots run and people don't browse from
What is left is counted per browser, and browsers with the same address and the same user agent
on the same day count once (private windows, cleared storage, a script making up ids).
"""
import bisect
import ipaddress
import re
import time
from collections import defaultdict
from concurrent.futures import ThreadPoolExecutor
from datetime import datetime, timedelta
from typing import Dict, List, Optional
from urllib.parse import parse_qs, urlsplit

from app.core.cloud_networks import RANGES
from app.core.supabase import supabase_admin

# A saved view of this path says "this browser is mine". It lives in page_views because that needs no
# new table, and no page sends it: only the signed-in admin can.
OWNER_PATH = "/admin/owner"
REASONS = ("you", "testing", "bot", "hosting")

_EXCLUDED = re.compile(r"(^|/)(api|admin)(/|$)", re.IGNORECASE)
_BOT = re.compile(
    r"(?<!cu)bot\b|crawl|spider|slurp|headless|lighthouse|pagespeed|preview|facebookexternalhit|python|curl|wget"
    r"|axios|go-http|okhttp|java/|libwww|scrapy|phantom|puppeteer|playwright|selenium|monitor|uptime",
    re.IGNORECASE,
)
PAGE = 1000  # Supabase never returns more rows than this at once
KEEP = 60  # seconds a reading is reused
_spans: Dict[int, list] = {4: [], 6: []}
for _net in map(ipaddress.ip_network, RANGES):
    _spans[_net.version].append((int(_net[0]), int(_net[-1])))
for _list in _spans.values():
    _list.sort()
_reading: dict = {"at": 0.0, "value": None}


def _address(value: Optional[str]):
    try:
        return ipaddress.ip_address((value or "").strip())
    except ValueError:
        return None


def is_internal_ip(value: Optional[str]) -> bool:
    ip = _address(value)
    return bool(ip and (ip.is_private or ip.is_loopback or ip.is_link_local or ip.is_reserved or ip.is_multicast))


def is_hosting_ip(value: Optional[str]) -> bool:
    ip = _address(value)
    if not ip:
        return False
    spans = _spans[ip.version]
    at = bisect.bisect_right(spans, (int(ip), float("inf"))) - 1
    return at >= 0 and spans[at][1] >= int(ip)


def is_bot_agent(user_agent: Optional[str]) -> bool:
    return not (user_agent or "").strip() or bool(_BOT.search(user_agent))


def is_excluded_page_path(page_path: Optional[str]) -> bool:
    """The admin and API paths, wherever the site is mounted. Same rule as isAdminPath() in src/utils/paths.js."""
    return bool(_EXCLUDED.search((page_path or "").split("?", 1)[0].split("#", 1)[0].strip()))


def is_local_url(url: Optional[str]) -> bool:
    try:
        host = urlsplit(url or "").hostname or ""
    except ValueError:
        return False
    return host == "localhost" or host.endswith(".local") or is_internal_ip(host)


def read_all(table: str, columns: str) -> List[dict]:
    """Every row, oldest first, a page at a time."""
    rows: List[dict] = []
    while True:
        batch = supabase_admin.table(table).select(columns).order("created_at").order("id")\
            .range(len(rows), len(rows) + PAGE - 1).execute().data or []
        rows += batch
        if len(batch) < PAGE:
            return rows


def judge(rows: List[dict]) -> dict:
    """Sorts page views into real ones and the reason each other one is left out."""
    owners = {r["visitor_id"] for r in rows if r.get("page_path") == OWNER_PATH}
    views = [r for r in rows if (r.get("visitor_id") or "").strip() and (r.get("page_path") or "").strip()
             and not is_excluded_page_path(r["page_path"])]
    testers = {r["visitor_id"] for r in views if is_internal_ip(r.get("ip_address")) or is_local_url(r.get("referrer"))}

    def reason(r) -> Optional[str]:
        if r["visitor_id"] in owners:
            return "you"
        if r["visitor_id"] in testers:
            return "testing"
        if is_bot_agent(r.get("user_agent")):
            return "bot"
        return "hosting" if is_hosting_ip(r.get("ip_address")) else None

    real, left_out = [], []
    for r in views:
        why = reason(r)
        (left_out if why else real).append({**r, "left_out": why})

    # Join browsers that are clearly the same one, following chains of matches.
    parent: Dict[str, str] = {}

    def person(vid: str) -> str:
        parent.setdefault(vid, vid)
        while parent[vid] != vid:
            parent[vid] = parent[parent[vid]]
            vid = parent[vid]
        return vid

    seen: Dict[tuple, str] = {}
    for r in real:
        me = person(r["visitor_id"])
        if r.get("ip_address"):
            key = (r["ip_address"], r.get("user_agent"), str(r.get("created_at"))[:10])
            first = person(seen.setdefault(key, me))
            parent[me] = first
    for r in real:
        r["person"] = person(r["visitor_id"])
    return {
        "real": real,
        "left_out": left_out,
        "owners": owners,
        "people": {r["visitor_id"]: r["person"] for r in real},
        "total": len({r["person"] for r in real}),
    }


def audience(fresh: bool = False) -> dict:
    now = time.monotonic()
    if fresh or _reading["value"] is None or now - _reading["at"] > KEEP:
        _reading["value"] = judge(read_all(
            "page_views",
            "page_path, page_title, visitor_id, ip_address, user_agent, device_type, os, browser, country, city, referrer, created_at",
        ))
        _reading["at"] = now
    return _reading["value"]


def forget() -> None:
    _reading["value"] = None
    _events["value"] = None


# ----- People and their visits, for the admin -----

GAP = timedelta(minutes=30)  # quiet for this long means the next thing they do is a new visit
_events: dict = {"at": 0.0, "value": None}
# Sections that were renamed or merged since tracking began
SECTIONS = {"summary": "about", "certifications": "credentials", "research": "projects",
            "blog": "writing", "bookshelf": "reading"}
_SOURCES = (("linkedin", "LinkedIn"), ("github", "GitHub"), ("t.co", "X"), ("x.com", "X"), ("twitter", "X"),
            ("google", "Google"), ("bing", "Bing"), ("duckduckgo", "DuckDuckGo"), ("instagram", "Instagram"),
            ("facebook", "Facebook"), ("reddit", "Reddit"), ("ycombinator", "Hacker News"))


def _host_name(host: str) -> Optional[str]:
    host = host.lower().removeprefix("www.")
    if not host or host == "shyampatadia.github.io":
        return None
    for part, name in _SOURCES:
        if host == part or (len(part) > 5 and part in host) or host.endswith("." + part) or host.startswith(part + "."):
            return name
    return host


def source_of(referrer: Optional[str], page_path: Optional[str]) -> Optional[str]:
    """Where a visit came from, in a word. None when the browser didn't say."""
    try:
        found = _host_name(urlsplit(referrer or "").hostname or "")
        if found:
            return found
        query = parse_qs(urlsplit(page_path or "").query)
    except ValueError:
        return None
    tag = next((query[key][0] for key in ("utm_source", "ref") if query.get(key)), "")
    return _host_name(urlsplit(tag).hostname or tag) if tag else None


def _slug(page_path: str, key: str) -> Optional[str]:
    return (parse_qs(urlsplit(page_path).query).get(key) or [None])[0]


def _read_events(fresh: bool) -> tuple:
    now = time.monotonic()
    if fresh or _events["value"] is None or now - _events["at"] > KEEP:
        with ThreadPoolExecutor(2) as pool:
            tabs = pool.submit(read_all, "tab_views", "tab_name, visitor_id, created_at")
            resume = pool.submit(read_all, "resume_views", "visitor_id, action_type, ip_address, user_agent, created_at")
            _events["value"] = (tabs.result(), resume.result())
        _events["at"] = now
    return _events["value"]


def gather(crowd: dict, tabs: List[dict], resume: List[dict]) -> dict:
    """Every real person with their visits, most recently seen first, and every real resume open."""
    who = crowd["people"]
    happened = defaultdict(list)
    for view in crowd["real"]:
        happened[view["person"]].append((view["created_at"], "view", view))
    for tab in tabs:
        if tab["visitor_id"] in who:
            happened[who[tab["visitor_id"]]].append((tab["created_at"], "tab", tab))
    opens = []
    for row in resume:
        known = who.get(row["visitor_id"])
        if known:
            happened[known].append((row["created_at"], "resume", row))
        elif (row["visitor_id"] in crowd["owners"] or is_internal_ip(row.get("ip_address"))
              or is_bot_agent(row.get("user_agent")) or is_hosting_ip(row.get("ip_address"))):
            continue
        opens.append({"at": row["created_at"], "action": row["action_type"], "person": known or row["visitor_id"]})

    people = []
    for person, events in happened.items():
        events = sorted(((datetime.fromisoformat(at.replace("Z", "+00:00")), kind, row) for at, kind, row in events),
                        key=lambda e: e[0])
        visits: List[dict] = []
        last = None
        for at, kind, row in events:
            if last is None or at - last > GAP:
                visits.append({"at": at, "source": None, "sections": [], "posts": [], "projects": [], "resume": None})
            last, visit = at, visits[-1]

            def add(key: str, value: Optional[str]) -> None:
                if value and value not in visit[key]:
                    visit[key].append(value)

            if kind == "tab":
                add("sections", SECTIONS.get(row["tab_name"], row["tab_name"]))
            elif kind == "resume":
                visit["resume"] = "download" if "download" in (row["action_type"], visit["resume"]) else "view"
            else:
                visit["source"] = visit["source"] or source_of(row.get("referrer"), row["page_path"])
                add("projects", _slug(row["page_path"], "project"))
                if "/blog/" in row["page_path"]:
                    add("posts", _slug(row["page_path"], "slug"))
                if "/resume" in row["page_path"]:
                    visit["resume"] = visit["resume"] or "view"
        views = [row for _, kind, row in events if kind == "view"]
        placed = next((v for v in reversed(views) if v.get("country")), {})
        people.append({
            "id": person,
            "ids": sorted({v["visitor_id"] for v in views}),
            "country": placed.get("country"),
            "city": placed.get("city"),
            **{key: next((v[key] for v in reversed(views) if v.get(key)), None) for key in ("device_type", "os", "browser")},
            "visits": visits,
        })
    people.sort(key=lambda p: p["visits"][-1]["at"], reverse=True)
    return {"people": people, "resume": opens}


def visitors(fresh: bool = False) -> dict:
    with ThreadPoolExecutor(2) as pool:
        crowd = pool.submit(audience, fresh)
        events = pool.submit(_read_events, fresh)
        crowd, events = crowd.result(), events.result()
    return {**gather(crowd, *events), "left_out": count_left_out(crowd)}


def count_left_out(crowd: dict) -> dict:
    return {
        why: {
            "views": sum(v["left_out"] == why for v in crowd["left_out"]),
            "visitors": len({v["visitor_id"] for v in crowd["left_out"] if v["left_out"] == why}),
        }
        for why in REASONS
    }
