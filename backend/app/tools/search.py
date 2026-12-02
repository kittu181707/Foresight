"""Web search and pasted-context chunk retrieval tools."""

from __future__ import annotations

import asyncio
import logging
import re
from typing import Any

from duckduckgo_search import DDGS

from app.schemas import Citation

logger = logging.getLogger(__name__)


def _web_search_sync(query: str, max_results: int = 5) -> list[Citation]:
    citations: list[Citation] = []
    try:
        with DDGS() as ddgs:
            results = ddgs.text(query, max_results=max_results)
            for item in results:
                citations.append(
                    Citation(
                        title=str(item.get("title") or "Web result"),
                        url=str(item.get("href") or ""),
                        snippet=str(item.get("body") or "")[:350],
                        source_type="web_search",
                    )
                )
        if not citations:
            logger.warning("DuckDuckGo search returned 0 results for query: %s", query)
    except Exception as exc:
        logger.warning("DuckDuckGo web_search failed (may be rate-limited/blocked on host): %s", exc)
        return []
    return citations


async def web_search(query: str, max_results: int = 5) -> list[Citation]:
    """Search public web sources for company intel and citations."""
    return await asyncio.to_thread(_web_search_sync, query, max_results)


def retrieve_context_chunks(pasted_context: str, query: str, top_k: int = 4) -> list[dict[str, Any]]:
    """Split user-pasted text (reviews, earnings notes, pricing page) and rank relevant chunks."""
    text = (pasted_context or "").strip()
    if not text:
        return []

    paragraphs = [p.strip() for p in re.split(r"\n{2,}", text) if p.strip()]
    windows: list[str] = []
    for para in paragraphs:
        if len(para) <= 450:
            windows.append(para)
            continue
        sentences = [s.strip() for s in re.split(r"(?<=[.!?])\s+(?=[A-Z])", para) if s.strip()]
        buf = ""
        for sent in sentences:
            if len(buf) + len(sent) + 1 <= 450:
                buf = f"{buf} {sent}".strip()
            else:
                if buf:
                    windows.append(buf)
                buf = sent
        if buf:
            windows.append(buf)

    q_terms = {w.lower() for w in re.findall(r"[a-zA-Z0-9_]+", query) if len(w) > 2}
    scored: list[tuple[int, int, str]] = []
    for idx, win in enumerate(windows):
        w_terms = {w.lower() for w in re.findall(r"[a-zA-Z0-9_]+", win)}
        overlap = len(q_terms & w_terms)
        scored.append((overlap, -idx, win))

    scored.sort(reverse=True)
    return [
        {"chunk_id": f"ctx-{i+1}", "relevance_overlap": score, "text": win}
        for i, (score, _, win) in enumerate(scored[:top_k])
    ]
