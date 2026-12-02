"""Deterministic Analyst agent: math indicators, K-Means clustering, and Alignment Score (Zero LLM)."""

from __future__ import annotations

import math
import re
from collections import Counter
from typing import Iterable

import numpy as np
import pandas as pd
from sklearn.cluster import KMeans
from sklearn.feature_extraction.text import TfidfVectorizer

from app.schemas import (
    AlignmentScore,
    PanelMetrics,
    PanelType,
    Persona,
    PersonaReaction,
    ThemeCluster,
)

_STOPWORDS = {
    "the", "and", "for", "that", "this", "with", "from", "would", "could", "have",
    "they", "their", "about", "into", "more", "than", "will", "what", "when",
    "company", "product", "price", "pricing", "customers", "investors", "stock",
    "because", "likely", "still", "some", "very", "just", "over", "only",
}


def compute_panel_metrics(
    reactions: list[PersonaReaction],
    personas: list[Persona],
    panel_type: PanelType,
) -> PanelMetrics:
    """Compute deterministic market/investor indicators from panel reactions."""
    panel_reactions = [r for r in reactions if r.panel_type == panel_type]
    if not panel_reactions:
        return PanelMetrics(
            panel_type=panel_type,
            sample_size=0,
            nps_score=0.0,
            churn_or_sell_risk_pct=0.0,
            adopt_or_buy_pct=0.0,
            indifferent_pct=0.0,
            avg_sentiment=0.0,
            weighted_sentiment=0.0,
            polarization_index=0.0,
            avg_wtp_delta_pct=0.0,
            segment_breakdown={},
        )

    persona_map = {p.id: p for p in personas}
    rows = []
    for r in panel_reactions:
        p = persona_map.get(r.persona_id)
        rows.append(
            {
                "persona_id": r.persona_id,
                "sentiment": float(r.sentiment_score),
                "label": r.sentiment_label,
                "intent": r.action_intent,
                "wtp_delta": float(r.willingness_to_pay_delta_pct),
                "weight": float(p.revenue_weight if p else 1.0),
                "archetype": p.archetype_name if p else "General",
            }
        )

    df = pd.DataFrame(rows)
    n = len(df)

    promoters = int((df["sentiment"] >= 0.35).sum())
    detractors = int((df["sentiment"] <= -0.35).sum())
    nps_score = round(((promoters - detractors) / n) * 100.0, 2)

    churn_or_sell_pct = round(float((df["intent"] == "churn_or_sell").mean() * 100.0), 2)
    adopt_or_buy_pct = round(float((df["intent"] == "adopt_or_buy").mean() * 100.0), 2)
    indifferent_pct = round(float((df["intent"] == "hold_or_indifferent").mean() * 100.0), 2)

    avg_sentiment = round(float(df["sentiment"].mean()), 3)
    weight_sum = float(df["weight"].sum())
    weighted_sentiment = round(
        float((df["sentiment"] * df["weight"]).sum() / weight_sum) if weight_sum > 0 else avg_sentiment,
        3,
    )

    # Polarization index combines dispersion (std dev) and extreme-opinion share (0..1 scale)
    std_dev = float(df["sentiment"].std(ddof=0)) if n > 1 else 0.0
    extreme_share = float((df["sentiment"].abs() >= 0.6).mean())
    polarization_index = round(min(1.0, (std_dev * 0.65) + (extreme_share * 0.35)), 3)

    avg_wtp_delta = round(float(df["wtp_delta"].mean()), 2)

    segment_breakdown: dict[str, dict[str, float]] = {}
    for arch, grp in df.groupby("archetype"):
        segment_breakdown[str(arch)] = {
            "count": float(len(grp)),
            "avg_sentiment": round(float(grp["sentiment"].mean()), 3),
            "churn_or_sell_pct": round(float((grp["intent"] == "churn_or_sell").mean() * 100.0), 1),
            "adopt_or_buy_pct": round(float((grp["intent"] == "adopt_or_buy").mean() * 100.0), 1),
        }

    return PanelMetrics(
        panel_type=panel_type,
        sample_size=n,
        nps_score=nps_score,
        churn_or_sell_risk_pct=churn_or_sell_pct,
        adopt_or_buy_pct=adopt_or_buy_pct,
        indifferent_pct=indifferent_pct,
        avg_sentiment=avg_sentiment,
        weighted_sentiment=weighted_sentiment,
        polarization_index=polarization_index,
        avg_wtp_delta_pct=avg_wtp_delta,
        segment_breakdown=segment_breakdown,
    )


def compute_alignment_score(
    customer_metrics: PanelMetrics | None,
    investor_metrics: PanelMetrics | None,
) -> AlignmentScore:
    """Compute Main Street vs. Wall Street Alignment Score (-100 to +100) and quadrant."""
    cust_score = None
    inv_score = None

    if customer_metrics and customer_metrics.sample_size > 0:
        # Scale weighted sentiment (-1..1) and low churn bonus into -100..100
        cust_score = round(
            (customer_metrics.weighted_sentiment * 70.0)
            + ((customer_metrics.adopt_or_buy_pct - customer_metrics.churn_or_sell_risk_pct) * 0.3),
            2,
        )

    if investor_metrics and investor_metrics.sample_size > 0:
        inv_score = round(
            (investor_metrics.weighted_sentiment * 70.0)
            + ((investor_metrics.adopt_or_buy_pct - investor_metrics.churn_or_sell_risk_pct) * 0.3),
            2,
        )

    if cust_score is not None and inv_score is not None:
        divergence = abs(cust_score - inv_score)
        # Penalize severe disconnect between Main Street and Wall Street
        combined = round(((cust_score + inv_score) / 2.0) - (0.20 * divergence), 2)
        if cust_score >= 5.0 and inv_score >= 5.0:
            quadrant = "Win-Win"
            verdict = "Proceed" if combined >= 20.0 else "Best Trade-Off"
        elif inv_score >= 5.0 and cust_score < 5.0:
            quadrant = "Wall Street Friendly / Customer Risky"
            verdict = "Pivot"
        elif cust_score >= 5.0 and inv_score < 5.0:
            quadrant = "Customer Friendly / Margin Risky"
            verdict = "Pivot"
        else:
            quadrant = "Lose-Lose"
            verdict = "Abandon" if combined <= -20.0 else "Pivot"
        summary = (
            f"Customer score {cust_score:+.1f} vs. Investor score {inv_score:+.1f} "
            f"(divergence {divergence:.1f}) -> {quadrant}."
        )
    elif cust_score is not None:
        combined = cust_score
        quadrant = "Win-Win" if cust_score >= 5.0 else "Wall Street Friendly / Customer Risky"
        verdict = "Proceed" if cust_score >= 20.0 else ("Pivot" if cust_score >= -15.0 else "Abandon")
        summary = f"Customer-only simulation score: {cust_score:+.1f}."
    elif inv_score is not None:
        combined = inv_score
        quadrant = "Win-Win" if inv_score >= 5.0 else "Customer Friendly / Margin Risky"
        verdict = "Proceed" if inv_score >= 20.0 else ("Pivot" if inv_score >= -15.0 else "Abandon")
        summary = f"Investor-only simulation score: {inv_score:+.1f}."
    else:
        combined = 0.0
        quadrant = "Lose-Lose"
        verdict = "Abandon"
        summary = "No valid panel reactions were available."

    return AlignmentScore(
        customer_score=cust_score,
        investor_score=inv_score,
        combined_alignment_score=combined,
        quadrant=quadrant,
        verdict=verdict,
        summary=summary,
    )


def cluster_themes(
    reactions: list[PersonaReaction],
    panel_type: PanelType,
    embeddings: list[list[float]] | None = None,
    max_clusters: int = 3,
) -> list[ThemeCluster]:
    """Deterministically cluster reaction reasoning via K-Means on embeddings or TF-IDF."""
    indexed = [(i, r) for i, r in enumerate(reactions) if r.panel_type == panel_type and r.reasoning.strip()]
    if not indexed:
        return []

    texts = [r.reasoning for _, r in indexed]
    n_samples = len(texts)
    k = min(max_clusters, n_samples)

    if embeddings is not None and len(embeddings) == len(reactions):
        matrix = np.array([embeddings[i] for i, _ in indexed], dtype=float)
    else:
        vectorizer = TfidfVectorizer(stop_words="english", max_features=200)
        matrix = vectorizer.fit_transform(texts).toarray()

    unique_rows = len(np.unique(np.round(matrix, 6), axis=0))
    k = min(k, unique_rows)

    if k <= 1 or matrix.shape[0] <= 1:
        keywords = _top_keywords(texts, limit=3)
        avg_sent = round(sum(r.sentiment_score for _, r in indexed) / n_samples, 3)
        return [
            ThemeCluster(
                cluster_id=0,
                panel_type=panel_type,
                label=" / ".join(keywords).title() if keywords else "Core Reaction",
                share_pct=100.0,
                avg_sentiment=avg_sent,
                representative_quote=texts[0],
                keywords=keywords,
            )
        ]

    kmeans = KMeans(n_clusters=k, random_state=42, n_init="auto")
    labels = kmeans.fit_predict(matrix)
    centers = kmeans.cluster_centers_

    clusters: list[ThemeCluster] = []
    for cid in range(k):
        member_indices = [idx for idx, lbl in enumerate(labels) if lbl == cid]
        if not member_indices:
            continue
        member_texts = [texts[m] for m in member_indices]
        member_reacts = [indexed[m][1] for m in member_indices]

        # Pick member closest to centroid as representative voice
        centroid = centers[cid]
        best_m = min(
            member_indices,
            key=lambda m: float(np.linalg.norm(matrix[m] - centroid)),
        )
        keywords = _top_keywords(member_texts, limit=3)
        avg_sent = round(sum(r.sentiment_score for r in member_reacts) / len(member_reacts), 3)
        label = " / ".join(keywords).title() if keywords else f"Theme {cid + 1}"
        if math.isnan(avg_sent):
            avg_sent = 0.0

        clusters.append(
            ThemeCluster(
                cluster_id=cid,
                panel_type=panel_type,
                label=label,
                share_pct=round((len(member_indices) / n_samples) * 100.0, 1),
                avg_sentiment=avg_sent,
                representative_quote=texts[best_m],
                keywords=keywords,
            )
        )

    clusters.sort(key=lambda c: c.share_pct, reverse=True)
    return clusters


def _top_keywords(texts: Iterable[str], limit: int = 3) -> list[str]:
    counts: Counter[str] = Counter()
    for text in texts:
        for tok in re.findall(r"[a-zA-Z]{4,}", text.lower()):
            if tok not in _STOPWORDS:
                counts[tok] += 1
    return [word for word, _ in counts.most_common(limit)]
