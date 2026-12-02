"""Researcher agent: gathers company intel, yfinance financials, peer multiples, and citations."""

from __future__ import annotations

import json
from typing import Any, Awaitable, Callable

from app.db import Database
from app.providers.llm import LLMRouter
from app.schemas import AgentStepRecord, Citation, CompanyProfile, FinancialBaseline
from app.tools.registry import ToolRegistry


async def run_researcher(
    *,
    run_id: str,
    company_name: str,
    ticker: str | None,
    pasted_context: str,
    as_of_date: str | None,
    llm: LLMRouter,
    tools: ToolRegistry,
    db: Database,
    emit_event: Callable[[str, dict[str, Any]], Awaitable[None]],
    persist_step: Callable[[AgentStepRecord], Awaitable[None]],
) -> tuple[CompanyProfile, FinancialBaseline]:
    """Research company profile and financial baseline with TTL caching and citations."""
    cache_key = f"research:{company_name.strip().lower()}:{(ticker or '').strip().upper()}:{as_of_date or 'live'}"
    if not pasted_context.strip():
        cached = await db.get_cache(cache_key)
        if cached:
            profile = CompanyProfile.model_validate(cached["profile"])
            baseline = FinancialBaseline.model_validate(cached["baseline"])
            await emit_event(
                "tool_result",
                {
                    "agent": "Researcher",
                    "tool": "research_cache",
                    "round": 0,
                    "latency_ms": 1.0,
                    "output": f"Cache hit for {company_name}",
                },
            )
            return profile, baseline

    web_citations = await tools.call(
        run_id=run_id,
        round_num=0,
        agent_name="Researcher",
        tool_name="web_search",
        kwargs={"query": f"{company_name} pricing model customers competitors revenue", "max_results": 5},
        emit_event=emit_event,
        persist_step=persist_step,
    )
    if not web_citations:
        await emit_event(
            "warning",
            {
                "agent": "Researcher",
                "tool": "web_search",
                "message": "DuckDuckGo web search returned no snippets (rate-limited or blocked); falling back to Gemini Search grounding if available.",
            },
        )

    context_chunks = []
    if pasted_context.strip():
        context_chunks = await tools.call(
            run_id=run_id,
            round_num=0,
            agent_name="Researcher",
            tool_name="retrieve_context_chunks",
            kwargs={"pasted_context": pasted_context, "query": f"{company_name} pricing customers margin", "top_k": 4},
            emit_event=emit_event,
            persist_step=persist_step,
        )

    baseline = FinancialBaseline(ticker=ticker.upper() if ticker else None, as_of_date=as_of_date)
    if ticker:
        baseline = await tools.call(
            run_id=run_id,
            round_num=0,
            agent_name="Researcher",
            tool_name="fetch_fundamentals",
            kwargs={"ticker": ticker, "as_of_date": as_of_date},
            emit_event=emit_event,
            persist_step=persist_step,
        )
        if baseline.short_history_note:
            await emit_event(
                "warning",
                {
                    "agent": "Researcher",
                    "tool": "fetch_fundamentals",
                    "message": baseline.short_history_note,
                },
            )

    citations_block = "\n".join(f"- {c.title} ({c.url}): {c.snippet}" for c in web_citations)
    context_block = "\n".join(f"- [{c['chunk_id']}] {c['text']}" for c in context_chunks)
    backtest_guard = (
        f"IMPORTANT: Historical cutoff date is {as_of_date}. Do NOT include events or metrics after {as_of_date}."
        if as_of_date
        else ""
    )

    llm_res = await llm.generate_structured(
        system_prompt=(
            "You are a Market Researcher. Synthesize an accurate, citation-backed CompanyProfile. "
            "Do not invent financial metrics; rely on provided search snippets and context."
        ),
        user_prompt=(
            f"Company: {company_name}\nTicker: {ticker or 'Private/Unknown'}\n{backtest_guard}\n\n"
            f"Web Search Snippets:\n{citations_block or 'None'}\n\n"
            f"User Pasted Context Chunks:\n{context_block or 'None'}\n\n"
            f"Baseline Financial Snapshot:\n{baseline.model_dump_json()}"
        ),
        response_model=CompanyProfile,
        preferred_provider="gemini",
        task_tier="standard",
        use_google_search=(not as_of_date and len(web_citations) == 0),
        temperature=0.2,
    )
    profile: CompanyProfile = llm_res.data
    profile.is_public = bool(ticker or profile.ticker)
    if ticker and not profile.ticker:
        profile.ticker = ticker.split(":")[-1].strip().upper()

    combined_citations: list[Citation] = list(web_citations)
    for ch in context_chunks:
        combined_citations.append(
            Citation(title=f"Pasted Context ({ch['chunk_id']})", snippet=ch["text"][:200], source_type="pasted_context")
        )
    if not profile.citations:
        profile.citations = combined_citations

    # Fetch peer multiples if public and not already populated
    resolved_ticker = profile.ticker or ticker
    if resolved_ticker and not as_of_date:
        peers = await tools.call(
            run_id=run_id,
            round_num=0,
            agent_name="Researcher",
            tool_name="fetch_peer_multiples",
            kwargs={"ticker": resolved_ticker, "sector": profile.sector, "limit": 3},
            emit_event=emit_event,
            persist_step=persist_step,
        )
        baseline.peers = peers
        if not baseline.ticker:
            baseline.ticker = resolved_ticker

    if not pasted_context.strip():
        await db.set_cache(
            cache_key,
            {"profile": json.loads(profile.model_dump_json()), "baseline": json.loads(baseline.model_dump_json())},
        )

    return profile, baseline
