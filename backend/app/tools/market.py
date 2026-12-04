"""Real market-data tools powered by yfinance with cutoff-date and short-history support."""

from __future__ import annotations

import asyncio
import logging
import re
from datetime import datetime, timedelta
from typing import Any

import httpx
import pandas as pd
import yfinance as yf

from app.schemas import Citation, FinancialBaseline, PeerMultiple

logger = logging.getLogger(__name__)

SUPPORTED_EXCHANGES = ("NASDAQ", "NYSE", "NSE", "BSE")
_INDIAN_SUFFIXES = {"NSE": ".NS", "BSE": ".BO"}
_EXCHANGE_NAMES = {"NMS": "NASDAQ", "NGM": "NASDAQ", "NCM": "NASDAQ", "NYQ": "NYSE", "NSI": "NSE", "BSE": "BSE"}


def _split_market_symbol(value: str) -> tuple[str | None, str]:
    clean = " ".join(value.upper().split())
    prefix, separator, symbol = clean.partition(":")
    if separator and prefix.strip() in SUPPORTED_EXCHANGES:
        return prefix.strip(), symbol.strip()
    for exchange, suffix in _INDIAN_SUFFIXES.items():
        if clean.endswith(suffix):
            return exchange, clean.removesuffix(suffix)
    return None, clean

# Default sector peers for instant fallback if yfinance sector lookup is sparse
DEFAULT_SECTOR_PEERS: dict[str, list[str]] = {
    "Communication Services": ["NFLX", "DIS", "SPOT", "META", "GOOGL"],
    "Technology": ["MSFT", "AAPL", "ADBE", "CRM", "NOW"],
    "Consumer Cyclical": ["AMZN", "TSLA", "NKE", "SBUX", "BKNG"],
    "Financial Services": ["JPM", "V", "MA", "PYPL", "SQ"],
    "Healthcare": ["UNH", "JNJ", "LLY", "PFE", "CVS"],
}


def compute_history_returns(hist: pd.DataFrame) -> dict[str, Any]:
    """Compute bounded price returns and flag short-history tickers (e.g., recent IPOs like ANT)."""
    if hist is None or hist.empty or "Close" not in hist.columns:
        return {
            "current_price": None,
            "return_7d_pct": None,
            "return_30d_pct": None,
            "return_90d_pct": None,
            "return_1y_pct": None,
            "history_days": 0,
            "is_short_history": True,
            "short_history_note": "No trading price history returned for this symbol.",
        }

    closes = hist["Close"].dropna()
    n_days = len(closes)
    if n_days == 0:
        return {
            "current_price": None,
            "return_7d_pct": None,
            "return_30d_pct": None,
            "return_90d_pct": None,
            "return_1y_pct": None,
            "history_days": 0,
            "is_short_history": True,
            "short_history_note": "No valid closing prices available.",
        }

    latest = float(closes.iloc[-1])

    def _pct_ago(trading_days: int) -> float | None:
        if n_days <= trading_days:
            return None
        base = float(closes.iloc[-(trading_days + 1)])
        if base <= 0:
            return None
        return round(((latest - base) / base) * 100.0, 2)

    is_short = n_days < 30
    note = (
        f"Short trading history ({n_days} trading days available). Long-window returns omitted safely."
        if is_short
        else None
    )

    return {
        "current_price": round(latest, 2),
        "return_7d_pct": _pct_ago(5),
        "return_30d_pct": _pct_ago(21),
        "return_90d_pct": _pct_ago(63),
        "return_1y_pct": _pct_ago(250),
        "history_days": n_days,
        "is_short_history": is_short,
        "short_history_note": note,
    }


def _safe_float(val: Any) -> float | None:
    try:
        if val is None or pd.isna(val):
            return None
        return float(val)
    except Exception:
        return None


def _fetch_fundamentals_sync(ticker: str, as_of_date: str | None = None) -> FinancialBaseline:
    exchange, symbol = _split_market_symbol(ticker)
    suffix = _INDIAN_SUFFIXES.get(exchange or "")
    clean_ticker = f"{symbol}{suffix}" if suffix else ticker.split(":")[-1].strip().upper()
    yf_obj = yf.Ticker(clean_ticker)

    info: dict[str, Any] = {}
    info_warning: str | None = None
    try:
        info = yf_obj.info or {}
        if not info:
            info_warning = f"yfinance returned empty .info for {clean_ticker}"
            logger.warning(info_warning)
    except Exception as exc:
        info = {}
        info_warning = f"yfinance .info lookup failed for {clean_ticker}: {exc}"
        logger.warning(info_warning)

    if as_of_date:
        end_dt = datetime.fromisoformat(as_of_date) + timedelta(days=1)
        start_dt = end_dt - timedelta(days=400)
        try:
            hist = yf_obj.history(start=start_dt.strftime("%Y-%m-%d"), end=end_dt.strftime("%Y-%m-%d"))
        except Exception as exc:
            logger.warning("yfinance history failed for %s: %s", clean_ticker, exc)
            hist = pd.DataFrame()
    else:
        try:
            hist = yf_obj.history(period="1y")
        except Exception as exc:
            logger.warning("yfinance 1y history failed for %s: %s", clean_ticker, exc)
            hist = pd.DataFrame()

    ret_stats = compute_history_returns(hist)
    current_price = ret_stats["current_price"] or _safe_float(info.get("currentPrice"))
    closes = hist["Close"].dropna() if hist is not None and "Close" in hist else pd.Series(dtype=float)
    quote_date = closes.index[-1].date().isoformat() if len(closes) and isinstance(closes.index, pd.DatetimeIndex) else None
    previous_close = _safe_float(closes.iloc[-2]) if len(closes) >= 2 else None
    day_change = round(float(closes.iloc[-1]) - previous_close, 2) if previous_close and previous_close > 0 else None
    day_change_pct = round(day_change / previous_close * 100, 2) if day_change is not None else None
    if not exchange and not as_of_date:
        metadata = getattr(yf_obj, "history_metadata", {}) if hist is not None and not hist.empty else {}
        exchange_code = info.get("exchange") or (metadata or {}).get("exchangeName")
        exchange = _EXCHANGE_NAMES.get(exchange_code) or info.get("fullExchangeName")
    short_note = ret_stats["short_history_note"]
    if info_warning:
        short_note = f"{short_note} | {info_warning}" if short_note else info_warning

    # Note: when as_of_date is supplied for historical backtesting, avoid leaking post-event valuation snapshots
    is_backtest = bool(as_of_date)
    citations = [
        Citation(
            title=f"Yahoo Finance Market Data ({clean_ticker})",
            url=f"https://finance.yahoo.com/quote/{clean_ticker}",
            snippet=(
                f"Historical prices up to {as_of_date}"
                if is_backtest
                else f"Price={current_price}, MarketCap={info.get('marketCap')}, P/E={info.get('trailingPE')}"
            ),
            source_type="yfinance",
        )
    ]

    return FinancialBaseline(
        ticker=f"{exchange}:{symbol}" if suffix else clean_ticker,
        as_of_date=as_of_date,
        currency=str(info.get("currency") or ("INR" if suffix else "USD")),
        current_price=current_price,
        exchange=exchange,
        quote_date=quote_date,
        prior_close_change=day_change,
        prior_close_change_pct=day_change_pct,
        market_cap=None if is_backtest else _safe_float(info.get("marketCap")),
        pe_ratio=None if is_backtest else _safe_float(info.get("trailingPE")),
        forward_pe=None if is_backtest else _safe_float(info.get("forwardPE")),
        price_to_sales=None if is_backtest else _safe_float(info.get("priceToSalesTrailing12Months")),
        gross_margin=None if is_backtest else _safe_float(info.get("grossMargins")),
        operating_margin=None if is_backtest else _safe_float(info.get("operatingMargins")),
        revenue_growth=None if is_backtest else _safe_float(info.get("revenueGrowth")),
        return_7d_pct=ret_stats["return_7d_pct"],
        return_30d_pct=ret_stats["return_30d_pct"],
        return_90d_pct=ret_stats["return_90d_pct"],
        return_1y_pct=ret_stats["return_1y_pct"],
        history_days=ret_stats["history_days"],
        is_short_history=ret_stats["is_short_history"],
        short_history_note=short_note,
        data_citations=citations,
    )


async def fetch_fundamentals(ticker: str, as_of_date: str | None = None) -> FinancialBaseline:
    """Async wrapper for yfinance fundamentals & price history."""
    return await asyncio.to_thread(_fetch_fundamentals_sync, ticker, as_of_date)


def _fetch_peer_multiples_sync(ticker: str, sector: str = "", limit: int = 3) -> list[PeerMultiple]:
    exchange, _ = _split_market_symbol(ticker)
    if exchange in _INDIAN_SUFFIXES:
        return []  # The default sector lists are US-only.
    clean_ticker = ticker.split(":")[-1].strip().upper()
    candidates = [t for t in DEFAULT_SECTOR_PEERS.get(sector, ["MSFT", "AAPL", "GOOGL", "NFLX"]) if t != clean_ticker]
    peers: list[PeerMultiple] = []
    for sym in candidates[:limit]:
        try:
            info = yf.Ticker(sym).info or {}
            peers.append(
                PeerMultiple(
                    ticker=sym,
                    name=str(info.get("shortName") or sym),
                    market_cap=_safe_float(info.get("marketCap")),
                    pe_ratio=_safe_float(info.get("trailingPE")),
                    price_to_sales=_safe_float(info.get("priceToSalesTrailing12Months")),
                    revenue_growth=_safe_float(info.get("revenueGrowth")),
                )
            )
        except Exception:
            continue
    return peers


async def fetch_peer_multiples(ticker: str, sector: str = "", limit: int = 3) -> list[PeerMultiple]:
    """Fetch valuation multiples for comparable public peers."""
    return await asyncio.to_thread(_fetch_peer_multiples_sync, ticker, sector, limit)


async def _search_tradingview_symbols(client: httpx.AsyncClient, q: str, limit: int) -> list[dict[str, str]]:
    """Return US and Indian equities from TradingView with exchange and logo."""
    exchange, text = _split_market_symbol(q)
    exchanges = (exchange,) if exchange else SUPPORTED_EXCHANGES
    if not text:
        return []
    resp = await client.get(
        "https://symbol-search.tradingview.com/symbol_search/v3/",
        params={
            "text": text,
            "hl": "1",
            "exchange": ",".join(exchanges),
            "lang": "en",
            "search_type": "stocks",
            "domain": "production",
        },
        headers={
            "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36",
            "Origin": "https://www.tradingview.com",
            "Referer": "https://www.tradingview.com/",
        },
    )
    if resp.status_code != 200:
        return []
    raw_items = resp.json()
    symbols_list = raw_items.get("symbols") if isinstance(raw_items, dict) else raw_items
    if not isinstance(symbols_list, list):
        return []

    equities: list[dict[str, str]] = []
    seen: set[tuple[str, str]] = set()
    for item in symbols_list:
        if not isinstance(item, dict):
            continue
        sym = re.sub(r"<[^>]+>", "", str(item.get("symbol") or "")).strip().upper()
        name = re.sub(r"<[^>]+>", "", str(item.get("description") or "")).strip()
        raw_type = str(item.get("type") or "").strip().lower()
        exch = str(item.get("exchange") or "").strip().upper()
        key = (exch, sym)
        if not sym or not name or raw_type != "stock" or exch not in exchanges or key in seen:
            continue
        seen.add(key)
        logo_obj = item.get("logo") if isinstance(item.get("logo"), dict) else {}
        logoid = str(item.get("logoid") or logo_obj.get("logoid") or "").strip()
        logo_url = f"https://s3-symbol-logo.tradingview.com/{logoid}--big.svg" if logoid else ""
        equities.append(
            {
                "symbol": sym,
                "name": name,
                "exchange": exch,
                "type": "EQUITY",
                "logo_url": logo_url,
            }
        )
    return equities[:limit]


async def _search_yahoo_symbols(client: httpx.AsyncClient, q: str, limit: int) -> list[dict[str, str]]:
    """Fallback search for US and Indian listings via Yahoo Finance."""
    exchange, text = _split_market_symbol(q)
    exchanges = (exchange,) if exchange else SUPPORTED_EXCHANGES
    if not text:
        return []
    resp = await client.get(
        "https://query2.finance.yahoo.com/v1/finance/search",
        params={"q": text, "quotesCount": max(limit * 3, 15), "newsCount": 0},
        headers={"User-Agent": "Mozilla/5.0"},
    )
    if resp.status_code != 200:
        return []
    quotes = (resp.json() or {}).get("quotes") or []
    equities: list[dict[str, str]] = []
    seen: set[tuple[str, str]] = set()
    exch_map = {"NMS": "NASDAQ", "NGM": "NASDAQ", "NCM": "NASDAQ", "NYQ": "NYSE", "NSI": "NSE", "BOM": "BSE"}
    for item in quotes:
        suffix_exchange, sym = _split_market_symbol(str(item.get("symbol") or ""))
        name = str(item.get("shortname") or item.get("longname") or "").strip()
        qtype = str(item.get("quoteType") or "").strip().upper()
        raw_exch = str(item.get("exchange") or item.get("exchDisp") or "").strip().upper()
        exch = suffix_exchange or exch_map.get(raw_exch, raw_exch)
        key = (exch, sym)
        if not sym or not name or key in seen or qtype != "EQUITY" or exch not in exchanges:
            continue
        seen.add(key)
        equities.append({"symbol": sym, "name": name, "exchange": exch, "type": "EQUITY", "logo_url": ""})
    return equities[:limit]


async def search_market_symbols(query: str, limit: int = 6) -> list[dict[str, str]]:
    """Query NASDAQ, NYSE, NSE and BSE listings from TradingView or Yahoo."""
    q = query.strip()
    if len(q) < 1:
        return []
    async with httpx.AsyncClient(timeout=2.0) as client:
        try:
            matches = await _search_tradingview_symbols(client, q, limit)
            if matches:
                return matches
        except (httpx.HTTPError, ValueError) as exc:
            logger.debug("TradingView symbol search failed: %s", exc)
        try:
            return await _search_yahoo_symbols(client, q, limit)
        except (httpx.HTTPError, ValueError) as exc:
            logger.debug("Yahoo symbol search failed: %s", exc)
            return []
