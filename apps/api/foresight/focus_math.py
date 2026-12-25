"""Deterministic market metrics and numpy-only clustering for the focus-group pipeline."""

import hashlib
import itertools
import math
import re
from collections import Counter

import numpy as np

EXISTING_STATUSES = ("Loyal Customer", "Casual Buyer", "Lapsed/Churned")
PROSPECT_STATUSES = ("Prospect", "First-Time Buyer")
RISK_BEHAVIORS = ("abandon", "decrease_engagement")
GROWTH_BEHAVIORS = ("adopt", "increase_engagement")


def _mapping(item):
    return item.model_dump() if hasattr(item, "model_dump") else item


def normalize_sentiment_score(value) -> float:
    """Squish hallucinated 1-10 sentiment scores into -1.0..1.0 (Oracus normalization)."""
    try:
        score = float(value)
    except (TypeError, ValueError):
        return 0.0
    if not math.isfinite(score):
        return 0.0
    if score > 1.0:
        score = (score - 5.5) / 4.5
    elif score < -1.0:
        score = -1.0
    return float(max(-1.0, min(1.0, score)))


def classify_segment_risk(churn_rate: float, avg_sentiment: float) -> str:
    """Deterministically classify segment risk from hard metrics."""
    if churn_rate >= 0.50 or avg_sentiment <= -0.5:
        return "critical_risk"
    if churn_rate >= 0.20 or avg_sentiment < -0.2:
        return "at_risk"
    if churn_rate < 0.05 and avg_sentiment > 0.5:
        return "strong_positive"
    if churn_rate < 0.20 and avg_sentiment > 0.2:
        return "positive"
    return "neutral"


def _std(values, sample=True) -> float:
    if len(values) < 2:
        return 0.0
    result = float(np.std(values, ddof=1 if sample else 0))
    return result if math.isfinite(result) else 0.0


def _mean(values) -> float:
    if not values:
        return 0.0
    result = float(np.mean(values))
    return result if math.isfinite(result) else 0.0


def _rounded(value: float, digits: int = 2) -> float:
    if not math.isfinite(value):
        return 0.0
    rounded = round(float(value), digits)
    return 0.0 if rounded == 0 else rounded


def _share_map(values) -> dict[str, float]:
    counts = Counter(values)
    total = len(values)
    if not total:
        return {}
    return {key: count / total for key, count in counts.most_common()}


def calculate_market_metrics(reactions_list: list) -> dict:
    """Calculate the 14 deterministic market metrics and per-segment breakdown."""
    rows = []
    for item in reactions_list:
        item = _mapping(item)
        if not isinstance(item, dict) or not item.get("reaction"):
            continue
        persona = _mapping(item.get("persona")) or {}
        reaction = _mapping(item.get("reaction")) or {}
        rows.append({**persona, **reaction})
    if not rows:
        return {}

    for row in rows:
        row["sentiment"] = str(row.get("sentiment") or "neutral").strip().lower()
        row["behavioral_prediction"] = (
            str(row.get("behavioral_prediction") or "maintain").strip().lower()
        )
        row["sentiment_score"] = normalize_sentiment_score(row.get("sentiment_score", 0.0))

    scores = [row["sentiment_score"] for row in rows]
    count = len(rows)

    sentiment_dist = _share_map([row["sentiment"] for row in rows])
    polarization = _std(scores, sample=True)

    promoters = sum(1 for row in rows if _int(row.get("likelihood_to_recommend"), 5) >= 9)
    detractors = sum(1 for row in rows if _int(row.get("likelihood_to_recommend"), 5) <= 6)
    nps = ((promoters - detractors) / count) * 100
    is_bimodal = polarization > 0.6

    behavior_dist = _share_map([row["behavioral_prediction"] for row in rows])

    existing = [row for row in rows if row.get("customer_status") in EXISTING_STATUSES]
    churn_risk = sum(1 for row in existing if row["behavioral_prediction"] in RISK_BEHAVIORS) / max(
        len(existing), 1
    )

    prospects = [row for row in rows if row.get("customer_status") in PROSPECT_STATUSES]
    acquisition = sum(
        1 for row in prospects if row["behavioral_prediction"] in GROWTH_BEHAVIORS
    ) / max(len(prospects), 1)

    lapsed = [row for row in rows if row.get("customer_status") == "Lapsed/Churned"]
    win_back = sum(1 for row in lapsed if row["sentiment"] == "positive") / max(len(lapsed), 1)

    incomes = [max(0.0, float(row.get("income") or 0)) for row in rows]
    total_income = sum(incomes)
    if total_income > 0:
        revenue_weighted = sum(
            score * (income / total_income) for score, income in zip(scores, incomes)
        )
    else:
        revenue_weighted = _mean(scores)

    loyal = [row for row in rows if row.get("customer_status") == "Loyal Customer"]
    loyalty_paradox = sum(1 for row in loyal if row["sentiment"] == "negative") / max(len(loyal), 1)

    if len(incomes) > 1 and _std(incomes) > 0 and _std(scores) > 0:
        correlation = float(np.corrcoef(np.asarray(incomes), np.asarray(scores))[0, 1])
        if not math.isfinite(correlation):
            correlation = 0.0
    else:
        correlation = 0.0

    grouped: dict[str, list[dict]] = {}
    for row in rows:
        grouped.setdefault(str(row.get("archetype_name") or "Uncategorized"), []).append(row)

    segment_metrics: dict[str, dict] = {}
    for segment in sorted(grouped):
        group = grouped[segment]
        group_scores = [row["sentiment_score"] for row in group]
        churn_rate = sum(
            1 for row in group if row["behavioral_prediction"] in RISK_BEHAVIORS
        ) / len(group)
        avg_sentiment = _mean(group_scores)
        wtp_values = []
        for row in group:
            value = row.get("willingness_to_pay")
            if isinstance(value, bool) or not isinstance(value, (int, float)):
                continue
            value = float(value)
            if math.isfinite(value):
                wtp_values.append(value)
        median_wtp = float(np.median(wtp_values)) if wtp_values else "Will Not Pay"
        segment_metrics[segment] = {
            "size_percentage": len(group) / count,
            "avg_sentiment": avg_sentiment,
            "churn_rate": churn_rate,
            "median_willingness_to_pay": median_wtp,
            "pre_calculated_status": classify_segment_risk(churn_rate, avg_sentiment),
        }

    return {
        "global_metrics": {
            "net_promoter_score": _rounded(nps),
            "polarization_index_std_dev": _rounded(polarization),
            "is_highly_polarized_bimodal": bool(is_bimodal),
            "churn_risk_rate": _rounded(churn_risk),
            "acquisition_potential": _rounded(acquisition),
            "win_back_rate": _rounded(win_back),
            "revenue_weighted_sentiment": _rounded(revenue_weighted),
            "loyalty_paradox_rate": _rounded(loyalty_paradox),
            "income_sentiment_correlation": _rounded(correlation),
            "sentiment_distribution": sentiment_dist,
            "behavioral_distribution": behavior_dist,
        },
        "segment_metrics": segment_metrics,
    }


def _int(value, default: int) -> int:
    try:
        return round(float(value))
    except (TypeError, ValueError):
        return default


# ---------------------------------------------------------------------------
# Embedding fallback and K-Means (k-means++ init, deterministic random_state 42)
# ---------------------------------------------------------------------------


def hash_embedding(text: str, dims: int = 384) -> np.ndarray:
    """Deterministic lexical fallback embedding so clustering works without an embed key."""
    vector = np.zeros(dims, dtype=float)
    tokens = re.findall(r"[a-z0-9']+", str(text or "").lower())
    features = tokens + [f"{a}_{b}" for a, b in itertools.pairwise(tokens)]
    for feature in features:
        digest = hashlib.blake2b(feature.encode("utf-8"), digest_size=8).digest()
        index = int.from_bytes(digest[:4], "little") % dims
        sign = 1.0 if digest[4] & 1 else -1.0
        vector[index] += sign
    norm = float(np.linalg.norm(vector))
    if norm > 0:
        vector /= norm
    return vector


def hash_embeddings(texts: list[str], dims: int = 384) -> np.ndarray:
    return np.asarray([hash_embedding(text, dims) for text in texts], dtype=float)


def _squared_distances(points: np.ndarray, centers: np.ndarray) -> np.ndarray:
    diff = points[:, None, :] - centers[None, :, :]
    return np.einsum("ijk,ijk->ij", diff, diff)


def _init_centers(points: np.ndarray, k: int, seed: int = 42) -> np.ndarray:
    n, dims = points.shape
    rng = np.random.RandomState(seed)
    centers = np.empty((k, dims), dtype=float)
    first = int(rng.randint(0, n))
    centers[0] = points[first]
    closest = np.sum((points - centers[0]) ** 2, axis=1)
    for i in range(1, k):
        total = float(closest.sum())
        if total <= 0 or not math.isfinite(total):
            index = int(rng.randint(0, n))
        else:
            index = int(rng.choice(n, p=closest / total))
        centers[i] = points[index]
        closest = np.minimum(closest, np.sum((points - centers[i]) ** 2, axis=1))
    return centers


def kmeans(points: np.ndarray, k: int, seed: int = 42, max_iter: int = 300):
    """Lloyd K-Means with k-means++ seeding and deterministic empty-cluster repair."""
    points = np.asarray(points, dtype=float)
    n = points.shape[0]
    k = max(1, min(int(k), n))
    centers = _init_centers(points, k, seed=seed)
    labels = np.full(n, -1, dtype=int)
    for _ in range(max_iter):
        distances = _squared_distances(points, centers)
        nearest = np.argmin(distances, axis=1)
        counts = np.bincount(nearest, minlength=k)
        if np.any(counts == 0):
            order = np.argsort(-distances[np.arange(n), nearest], kind="stable")
            for cluster in np.where(counts == 0)[0]:
                for index in order:
                    if counts[nearest[index]] > 1:
                        counts[nearest[index]] -= 1
                        nearest[index] = cluster
                        counts[cluster] += 1
                        break
        if np.array_equal(nearest, labels):
            labels = nearest
            break
        labels = nearest
        centers = np.asarray([points[labels == j].mean(axis=0) for j in range(k)], dtype=float)
    else:
        labels = nearest if "nearest" in locals() else labels
    return labels, centers


def clustered_representatives(texts: list[str], embeddings: np.ndarray, n_clusters: int = 4):
    """Return (cluster_index, representative_quote) pairs sorted by cluster index."""
    points = np.asarray(embeddings, dtype=float)
    labels, centers = kmeans(points, n_clusters, seed=42)
    representatives = []
    for cluster in range(len(centers)):
        indices = np.where(labels == cluster)[0]
        if not len(indices):
            continue
        distances = np.linalg.norm(points[indices] - centers[cluster], axis=1)
        closest = indices[int(np.argmin(distances))]
        representatives.append((cluster, texts[int(closest)]))
    return representatives
