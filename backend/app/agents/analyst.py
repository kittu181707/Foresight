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
            nps_style_score=0.0,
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
        nps_style_score=nps_score,
        churn_or_sell_risk_pct=churn_or_sell_pct,
        adopt_or_buy_pct=adopt_or_buy_pct,
        indifferent_pct=indifferent_pct,
        avg_sentiment=avg_sentiment,
        weighted_sentiment=weighted_sentiment,
        polarization_index=polarization_index,
        avg_wtp_delta_pct=avg_wtp_delta,
        segment_breakdown=segment_breakdown,
    )


def _raw_panel_score(metrics: PanelMetrics | None) -> float | None:
    if not metrics or metrics.sample_size <= 0:
        return None
    return round(
        (metrics.weighted_sentiment * 70.0)
        + ((metrics.adopt_or_buy_pct - metrics.churn_or_sell_risk_pct) * 0.3),
        2,
    )


def _bootstrap_alignment_spread(
    reactions: list[PersonaReaction] | None,
    personas: list[Persona] | None,
    has_customer: bool,
    has_investor: bool,
    n_boot: int = 80,
) -> tuple[float, float, float]:
    """Deterministically estimate sampling spread (std, CI low, CI high) via seeded bootstrap."""
    if not reactions or not personas:
        return 0.0, 0.0, 0.0

    cust_rx = [r for r in reactions if r.panel_type == "customer"]
    inv_rx = [r for r in reactions if r.panel_type == "investor"]
    rng = np.random.default_rng(seed=42)
    samples: list[float] = []

    for _ in range(n_boot):
        c_score = None
        i_score = None
        if has_customer and cust_rx:
            idx = rng.integers(0, len(cust_rx), size=len(cust_rx))
            c_m = compute_panel_metrics([cust_rx[i] for i in idx], personas, "customer")
            c_score = _raw_panel_score(c_m)
        if has_investor and inv_rx:
            idx = rng.integers(0, len(inv_rx), size=len(inv_rx))
            i_m = compute_panel_metrics([inv_rx[i] for i in idx], personas, "investor")
            i_score = _raw_panel_score(i_m)

        if c_score is not None and i_score is not None:
            samples.append(((c_score + i_score) / 2.0) - (0.20 * abs(c_score - i_score)))
        elif c_score is not None:
            samples.append(c_score)
        elif i_score is not None:
            samples.append(i_score)

    if not samples:
        return 0.0, 0.0, 0.0
    arr = np.array(samples, dtype=float)
    return (
        round(float(np.std(arr)), 2),
        round(float(np.percentile(arr, 2.5)), 2),
        round(float(np.percentile(arr, 97.5)), 2),
    )


def compute_alignment_score(
    customer_metrics: PanelMetrics | None,
    investor_metrics: PanelMetrics | None,
    reactions: list[PersonaReaction] | None = None,
    personas: list[Persona] | None = None,
) -> AlignmentScore:
    """Compute Main Street vs. Wall Street Alignment Score (-100 to +100) and quadrant."""
    cust_score = _raw_panel_score(customer_metrics)
    inv_score = _raw_panel_score(investor_metrics)

    if cust_score is not None and inv_score is not None:
        divergence = abs(cust_score - inv_score)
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
        quadrant = "Customer Favorable" if cust_score >= 5.0 else "Customer At Risk"
        verdict = "Proceed" if cust_score >= 20.0 else ("Pivot" if cust_score >= -15.0 else "Abandon")
        summary = f"Customer-only simulation score: {cust_score:+.1f} ({quadrant})."
    elif inv_score is not None:
        combined = inv_score
        quadrant = "Investor Favorable" if inv_score >= 5.0 else "Investor Skeptical"
        verdict = "Proceed" if inv_score >= 20.0 else ("Pivot" if inv_score >= -15.0 else "Abandon")
        summary = f"Investor-only simulation score: {inv_score:+.1f} ({quadrant})."
    else:
        combined = 0.0
        quadrant = "Lose-Lose"
        verdict = "Abandon"
        summary = "No valid panel reactions were available."

    spread_std, ci_low, ci_high = _bootstrap_alignment_spread(
        reactions,
        personas,
        has_customer=cust_score is not None,
        has_investor=inv_score is not None,
    )
    if spread_std == 0.0 and ci_low == 0.0 and ci_high == 0.0:
        ci_low = combined
        ci_high = combined

    return AlignmentScore(
        customer_score=cust_score,
        investor_score=inv_score,
        combined_alignment_score=combined,
        score_spread_std=spread_std,
        ci_95_low=ci_low,
        ci_95_high=ci_high,
        quadrant=quadrant,
        verdict=verdict,
        summary=summary,
    )


def _combined_from_reactions(
    reactions: list[PersonaReaction],
    personas: list[Persona],
) -> float:
    has_cust = any(r.panel_type == "customer" for r in reactions)
    has_inv = any(r.panel_type == "investor" for r in reactions)
    c_m = compute_panel_metrics(reactions, personas, "customer") if has_cust else None
    i_m = compute_panel_metrics(reactions, personas, "investor") if has_inv else None
    c_score = _raw_panel_score(c_m)
    i_score = _raw_panel_score(i_m)
    if c_score is not None and i_score is not None:
        return round(((c_score + i_score) / 2.0) - (0.20 * abs(c_score - i_score)), 2)
    if c_score is not None:
        return c_score
    if i_score is not None:
        return i_score
    return 0.0


def compute_paired_delta(
    round0_reactions: list[PersonaReaction],
    variant_reactions: list[PersonaReaction],
    personas: list[Persona],
    n_boot: int = 200,
) -> dict[str, float | int]:
    """Compare Round 0 and a variant on the INTERSECTION of covered persona IDs with a seeded persona-level CI."""
    r0_by_id = {r.persona_id: r for r in round0_reactions}
    var_by_id = {r.persona_id: r for r in variant_reactions}
    shared_ids = sorted(set(r0_by_id.keys()) & set(var_by_id.keys()))
    paired_n = len(shared_ids)

    if paired_n == 0:
        return {
            "paired_n": 0,
            "paired_delta": 0.0,
            "paired_ci_low": 0.0,
            "paired_ci_high": 0.0,
            "customer_sentiment_delta": 0.0,
            "investor_sentiment_delta": 0.0,
        }

    r0_shared = [r0_by_id[pid] for pid in shared_ids]
    var_shared = [var_by_id[pid] for pid in shared_ids]

    r0_score = _combined_from_reactions(r0_shared, personas)
    var_score = _combined_from_reactions(var_shared, personas)
    paired_delta = round(var_score - r0_score, 2)

    cust_shared = [pid for pid in shared_ids if r0_by_id[pid].panel_type == "customer" and var_by_id[pid].panel_type == "customer"]
    inv_shared = [pid for pid in shared_ids if r0_by_id[pid].panel_type == "investor" and var_by_id[pid].panel_type == "investor"]

    cust_delta = (
        round(
            sum(var_by_id[p].sentiment_score - r0_by_id[p].sentiment_score for p in cust_shared) / len(cust_shared),
            3,
        )
        if cust_shared
        else 0.0
    )
    inv_delta = (
        round(
            sum(var_by_id[p].sentiment_score - r0_by_id[p].sentiment_score for p in inv_shared) / len(inv_shared),
            3,
        )
        if inv_shared
        else 0.0
    )

    # Seeded bootstrap over shared PERSONAS (stratified by panel so both lenses remain balanced)
    rng = np.random.default_rng(seed=42)
    boot_deltas: list[float] = []
    for _ in range(n_boot):
        sampled_ids: list[str] = []
        if cust_shared:
            c_idx = rng.integers(0, len(cust_shared), size=len(cust_shared))
            sampled_ids.extend(cust_shared[i] for i in c_idx)
        if inv_shared:
            i_idx = rng.integers(0, len(inv_shared), size=len(inv_shared))
            sampled_ids.extend(inv_shared[i] for i in i_idx)
        if not sampled_ids:
            idx = rng.integers(0, paired_n, size=paired_n)
            sampled_ids = [shared_ids[i] for i in idx]

        b_r0 = [r0_by_id[pid] for pid in sampled_ids]
        b_var = [var_by_id[pid] for pid in sampled_ids]
        boot_deltas.append(_combined_from_reactions(b_var, personas) - _combined_from_reactions(b_r0, personas))

    arr = np.array(boot_deltas, dtype=float)
    ci_low = round(float(np.percentile(arr, 2.5)), 2)
    ci_high = round(float(np.percentile(arr, 97.5)), 2)

    return {
        "paired_n": paired_n,
        "paired_delta": paired_delta,
        "paired_ci_low": ci_low,
        "paired_ci_high": ci_high,
        "customer_sentiment_delta": cust_delta,
        "investor_sentiment_delta": inv_delta,
    }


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
        try:
            matrix = vectorizer.fit_transform(texts).toarray()
        except ValueError:
            matrix = np.zeros((n_samples, 1), dtype=float)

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
