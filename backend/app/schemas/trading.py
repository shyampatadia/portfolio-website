"""Public response contracts for the authenticated trading dashboard."""
from typing import Literal, Optional
from pydantic import BaseModel, Field


class Holding(BaseModel):
    broker: str = "zerodha"
    symbol: str
    exchange: str
    quantity: int
    average_price: float
    last_price: float
    invested: float
    value: float
    pnl: float


class Position(BaseModel):
    broker: str = "zerodha"
    symbol: str
    exchange: str
    product: str
    quantity: int
    pnl: float


class Trade(BaseModel):
    trade_id: str
    order_id: str
    symbol: str
    exchange: str
    side: Literal["BUY", "SELL"]
    quantity: int
    price: float
    traded_at: str
    segment: str = "UNKNOWN"
    source: str = "kite"
    broker: str = "zerodha"
    # Itemized by Dhan's trade history; Kite and Console fills leave these empty.
    charges: Optional[float] = None
    charges_detail: Optional[dict[str, float]] = None


class Totals(BaseModel):
    invested: float
    holdings_value: float
    unrealized_pnl: float
    return_percent: Optional[float] = None
    available_margin: float
    cash: float
    used_margin: float
    positions_pnl: float


class TradingDay(BaseModel):
    date: str
    trade_count: int
    buy_value: float
    sell_value: float
    holdings_value: Optional[float] = None
    invested: Optional[float] = None
    captured_at: Optional[str] = None


class BrokerStatus(BaseModel):
    broker: str
    label: str
    configured: bool
    connected: bool = False
    needs_reconnect: bool = False
    synced_at: Optional[str] = None
    session_expires_at: Optional[str] = None
    history_synced_at: Optional[str] = None


class TradingDashboard(BaseModel):
    configured: bool
    broker: str = "all"
    brokers: list[BrokerStatus] = Field(default_factory=list)
    sync_errors: dict[str, str] = Field(default_factory=dict)
    connected: bool = False
    needs_reconnect: bool = False
    synced_at: Optional[str] = None
    totals: Optional[Totals] = None
    holdings: list[Holding] = Field(default_factory=list)
    positions: list[Position] = Field(default_factory=list)
    trades: list[Trade] = Field(default_factory=list)
    activity: list[TradingDay] = Field(default_factory=list)
    currency: str = "INR"
    timezone: str = "Asia/Kolkata"


class TradePage(BaseModel):
    rows: list[Trade]
    total: int
    page: int
    page_size: int


class LedgerEntry(BaseModel):
    broker: str = "zerodha"
    entry_id: str
    posting_date: str
    particulars: str
    category: str
    debit: float
    credit: float
    balance: float


class PerformanceDay(BaseModel):
    date: str
    fills: int = 0
    buy_value: float = 0
    sell_value: float = 0
    gross_pnl: Optional[float] = None
    net_settlement: Optional[float] = None
    costs_and_adjustments: Optional[float] = None
    charges: Optional[float] = None
    cumulative_gross: Optional[float] = None
    cumulative_net: Optional[float] = None
    ledger_balance: Optional[float] = None


class BrokerSummary(BaseModel):
    broker: str
    label: str
    fills: int = 0
    gross_pnl: Optional[float] = None
    net_settlements: Optional[float] = None
    costs_and_adjustments: Optional[float] = None
    charges_paid: Optional[float] = None
    deposits: Optional[float] = None
    withdrawals: Optional[float] = None
    net_funding: Optional[float] = None
    closing_balance: Optional[float] = None
    ledger_as_of: Optional[str] = None


class RoundTrip(BaseModel):
    """One flat-to-flat cycle in a single contract on a single day."""
    broker: str
    exchange: str
    symbol: str
    day: str
    opened_at: str  # IST, ISO 8601
    closed_at: str
    hold_seconds: int
    direction: Literal["long", "short"]
    quantity: int  # bought, which equals sold
    max_position: int
    entry_price: float
    exit_price: float
    fills: int
    orders: int
    gross: float
    # Dhan itemizes charges per fill. Zerodha's are its daily statement gap, shared
    # across that day's orders, so they are an estimate.
    charges: Optional[float] = None
    charges_estimated: bool = False
    net: Optional[float] = None


class InsightsDashboard(BaseModel):
    year: int
    broker: str = "all"
    trips: list[RoundTrip] = Field(default_factory=list)
    unclosed: int = 0  # contract-days that did not end flat, left out of the trips


class HistoryDashboard(BaseModel):
    year: int
    broker: str = "all"
    available_years: list[int]
    date_from: Optional[str] = None
    date_to: Optional[str] = None
    fill_count: int = 0
    active_days: int = 0
    gross_pnl: Optional[float] = None
    incomplete_days: int = 0
    net_settlements: Optional[float] = None
    costs_and_adjustments: Optional[float] = None
    # Itemized charges, summed over fills that carry them (Dhan only).
    charges_paid: Optional[float] = None
    charges_breakdown: dict[str, float] = Field(default_factory=dict)
    charged_fills: int = 0
    deposits: Optional[float] = None
    withdrawals: Optional[float] = None
    net_funding: Optional[float] = None
    opening_balance: Optional[float] = None
    closing_balance: Optional[float] = None
    ledger_as_of: Optional[str] = None
    other_ledger_change: float = 0
    winning_days: int = 0
    losing_days: int = 0
    flat_days: int = 0
    max_drawdown: Optional[float] = None
    daily: list[PerformanceDay] = Field(default_factory=list)
    monthly: list[dict] = Field(default_factory=list)
    instruments: list[dict] = Field(default_factory=list)
    ledger: list[LedgerEntry] = Field(default_factory=list)
    imports: list[dict] = Field(default_factory=list)
    by_broker: list[BrokerSummary] = Field(default_factory=list)
