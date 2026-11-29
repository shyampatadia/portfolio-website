"""All portfolio reads are admin-only; only the brokers' login callbacks are public."""
import asyncio
import secrets
from datetime import date, datetime
from typing import Literal, Optional

from fastapi import APIRouter, Depends, File, Form, Header, HTTPException, Query, UploadFile
from fastapi.responses import RedirectResponse
from pydantic import BaseModel
from starlette.concurrency import run_in_threadpool

from app.core import trading, trading_dhan, trading_history, trading_imports, trading_insights
from app.core.config import settings
from app.core.security import get_current_user
from app.schemas.trading import HistoryDashboard, InsightsDashboard, TradePage, TradingDashboard

router = APIRouter(prefix="/trading", tags=["Private trading"])

Broker = Literal["zerodha", "dhan"]
View = Literal["all", "zerodha", "dhan"]


def admin_owner(user=Depends(get_current_user)):
    if user.get("email") != settings.ADMIN_EMAIL:
        raise HTTPException(403, "This dashboard is restricted to the portfolio owner.")
    return user["email"]


class LoginLink(BaseModel):
    url: str


def current_year():
    return datetime.now(trading.IST).year


def syncer(broker):
    # Looked up at call time so a broker module can be replaced in tests.
    return trading.sync if broker == "zerodha" else trading_dhan.sync


async def sync_brokers(owner, brokers, connected_only=True):
    """Refresh each broker on its own. One expired session must not block the other."""
    rows = trading.connections(owner) if connected_only else {}
    targets = [b for b in brokers if trading.broker_configured(b) and (
        not connected_only or trading.broker_status(b, rows.get(b)).connected)]
    results = await asyncio.gather(*(syncer(b)(owner) for b in targets), return_exceptions=True)
    errors = {}
    for broker, outcome in zip(targets, results):
        if isinstance(outcome, HTTPException):
            errors[broker] = str(outcome.detail)
        elif isinstance(outcome, Exception):
            raise outcome
    return targets, errors


@router.get("/dashboard", response_model=TradingDashboard)
def get_dashboard(year: Optional[int] = Query(None, ge=2000, le=2100), broker: View = "all",
                  owner=Depends(admin_owner)):
    # The unconfigured screen must work before the migrations/credentials exist.
    if not any(trading.broker_configured(b) for b in trading.BROKERS):
        return TradingDashboard(configured=False, broker=broker, brokers=trading.unconfigured_statuses())
    return trading.dashboard(owner, year or current_year(), broker)


@router.get("/history", response_model=HistoryDashboard)
def get_history(year: int = Query(..., ge=2000, le=2100), broker: View = "all", owner=Depends(admin_owner)):
    return trading_history.history(owner, year, broker)


@router.get("/insights", response_model=InsightsDashboard)
def get_insights(year: int = Query(..., ge=2000, le=2100), broker: View = "all", owner=Depends(admin_owner)):
    return trading_insights.insights(owner, year, broker)


@router.get("/trades", response_model=TradePage)
def get_trades(year: int = Query(..., ge=2000, le=2100),
               page: int = Query(1, ge=1), page_size: int = Query(25, ge=1, le=100),
               day: Optional[date] = None, symbol: Optional[str] = Query(None, max_length=150),
               side: Optional[Literal["BUY", "SELL"]] = None, broker: View = "all",
               owner=Depends(admin_owner)):
    return trading_history.trade_page(owner, year, page, page_size,
                                      day.isoformat() if day else None, symbol, side, broker)


async def read_report(file):
    raw = await file.read(trading_imports.MAX_UPLOAD_BYTES + 1)
    try:
        return trading_imports.parse_report(raw)
    except (ValueError, OverflowError) as exc:
        raise HTTPException(422, str(exc))
    finally:
        await file.close()


@router.post("/imports/preview")
async def preview_import(file: UploadFile = File(...), owner=Depends(admin_owner)):
    return trading_imports.preview(await read_report(file))


@router.post("/imports")
async def commit_import(file: UploadFile = File(...), expected_hash: str = Form(..., max_length=64),
                        owner=Depends(admin_owner)):
    report = await read_report(file)
    if not secrets.compare_digest(expected_hash, report["file_hash"]):
        raise HTTPException(409, "The file changed since preview. Preview it again before importing.")
    return await run_in_threadpool(trading_imports.import_report, owner, report)


@router.post("/connect", response_model=LoginLink)
async def connect(broker: Broker = "zerodha", owner=Depends(admin_owner)):
    if broker == "dhan":
        return LoginLink(url=await trading_dhan.begin_login(owner))
    return LoginLink(url=await run_in_threadpool(trading.begin_login, owner))


@router.get("/callback", include_in_schema=False)
async def callback(request_token: str = Query(..., min_length=1, max_length=512),
                   state: str = Query(..., min_length=1, max_length=2048)):
    await trading.finish_login(request_token, state)
    return RedirectResponse(settings.TRADING_ADMIN_URL + "#/trading", status_code=303)


@router.get("/dhan/callback", include_in_schema=False)
async def dhan_callback(token_id: str = Query(..., alias="tokenId", min_length=1, max_length=1024)):
    await trading_dhan.finish_login(token_id)
    return RedirectResponse(settings.TRADING_ADMIN_URL + "#/trading", status_code=303)


@router.post("/sync", response_model=TradingDashboard)
async def sync(year: Optional[int] = Query(None, ge=2000, le=2100), broker: View = "all",
               owner=Depends(admin_owner)):
    _, errors = await sync_brokers(owner, trading.view_brokers(broker))
    result = trading.dashboard(owner, year or current_year(), broker)
    result.sync_errors = errors
    return result


@router.delete("/connection", status_code=204)
def disconnect(broker: Broker = "zerodha", owner=Depends(admin_owner)):
    trading.update_connection(owner, {"access_token_encrypted": None, "token_expires_at": None,
                                      "login_nonce_hash": None, "login_expires_at": None,
                                      "needs_reconnect": False}, broker)


@router.post("/scheduled-sync", include_in_schema=False)
async def scheduled_sync(authorization: Optional[str] = Header(None)):
    secret = settings.TRADING_CRON_SECRET
    if not secret or not secrets.compare_digest(authorization or "", f"Bearer {secret}"):
        raise HTTPException(401, "Unauthorized")
    targets, errors = await sync_brokers(settings.ADMIN_EMAIL, list(trading.BROKERS), connected_only=False)
    return {"synced": [b for b in targets if b not in errors], "errors": errors}
