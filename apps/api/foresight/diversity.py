"""Screen fictional behaviors before spending calls on offer decisions."""

import re
import time

import numpy as np

from . import market, providers

# Conservative similarity heuristics, not estimates of real audience diversity.
COSINE = 0.96
OVERLAP = 0.85


def description(profile):
    return " | ".join(
        str(profile.get(k) or "").casefold().strip()
        for k in (
            "goal",
            "constraint",
            "alternative",
            "habits",
            "pain_point",
            "familiarity",
            "price_sensitivity",
        )
    )


def duplicates(profiles, model=None, replacements=()):
    ids = sorted(profiles, key=lambda k: (k in replacements, k))
    texts = [description(profiles[key]) for key in ids]
    tokens = [set(re.findall(r"\w+", t)) for t in texts]
    cosine = None
    if model and len(ids) > 1:
        try:
            vectors = np.asarray(providers.embed(model, [t[:1400] for t in texts]), dtype=float)
            if vectors.ndim == 2 and len(vectors) == len(ids) and np.isfinite(vectors).all():
                norms = np.linalg.norm(vectors, axis=1, keepdims=True)
                if (norms > 0).all():
                    unit = vectors / norms
                    cosine = unit @ unit.T
        except (OSError, ValueError, KeyError, IndexError, TypeError, AttributeError):
            pass
    flagged = {}
    for i, key in enumerate(ids):
        for j in range(i):
            if ids[j] in flagged:
                continue
            union = tokens[i] | tokens[j]
            overlap = len(tokens[i] & tokens[j]) / max(1, len(union))
            if (
                texts[i] == texts[j]
                or overlap >= OVERLAP
                or (cosine is not None and cosine[i, j] >= COSINE)
            ):
                flagged[key] = ids[j]
                break
    return flagged, cosine is not None


def batches(data, phase):
    if phase == 1:
        size = data.get("batch_size", market.PROFILE_BATCH)
        for g, group in enumerate(data["design"]["groups"]):
            keys = [f"{g}.{i}" for i in range(group["size"])]
            for i in range(0, len(keys), size):
                chunk = tuple(
                    k
                    for k in keys[i : i + size]
                    if k not in data["records"] and not data["tries"].get(k)
                )
                if chunk:
                    yield chunk
    else:
        size = 1 if data.get("batch_size", 1) == 1 else market.PROFILE_BATCH
        pending = [
            key
            for key in market.schedule(data)
            if (
                key.count(".") == 3
                and key not in data["records"]
                and not data["tries"].get(key)
                and key.rsplit(".", 2)[0] in data["records"]
            )
        ]
        for start in range(0, len(pending), size):
            yield tuple(pending[start : start + size])


def screen(data, checkpoint, record):
    """Reserve each provider request before dispatch. Never repeat a paid screen on recovery."""
    if data.get("previous") or data.get("diversity"):
        return True
    profiles = {k: v for k, v in data["records"].items() if k.count(".") == 1}
    if len(profiles) < 2:
        return True
    count = sum(g["size"] for g in data["design"]["groups"])
    prior = set(data.get("recovery", {}).get("preserved", []))
    outstanding = data["steps"] - count - sum(k.count(".") == 3 for k in data["records"])
    budget = data["limit"] - outstanding
    model = data.get("diversity_model")

    def reserve():
        data["attempts"] += 1
        data["stage"] = "diversity"
        return checkpoint("running")

    def scan(label, replacements=()):
        use = None
        if model and label not in data.setdefault("screened", []) and data["attempts"] < budget:
            data["screened"].append(label)
            if not reserve():
                return None
            use = model
        start = time.monotonic()
        with providers.measure() as meter:
            result = duplicates(profiles, use, set(profiles) - prior if prior else replacements)
        record(data, "diversity", meter, time.monotonic() - start)
        return result

    # Store flagged IDs before any additional request, so a crash cannot
    # silently admit a semantic duplicate whose replacement never arrived.
    result = scan("initial")
    if result is None:
        return False
    flagged, semantic = result
    flagged = {k: v for k, v in flagged.items() if k not in prior}
    saved = data.get("screen_flags")
    if saved:
        flagged.update(saved["matches"])
        semantic = saved["semantic"]
    data["screen_flags"] = {"matches": dict(flagged), "semantic": semantic}
    initial = len(flagged)
    # Only spend the headroom saved by generating small panels. Keep one
    # request in reserve for re-screening when embeddings were available.
    replaced = set()
    for key, match in flagged.items():
        if data["attempts"] + int(semantic) >= budget:
            break
        if data["tries"].get(key, 0) > 1:
            continue
        data["tries"][key] = 2
        if not reserve():
            return False
        start = time.monotonic()
        with providers.measure() as meter:
            try:
                new = market.infer(
                    data, key, [description(profiles[match]), description(profiles[key])]
                )
                new.pop("_usd", None)
                profiles[key] = new
                replaced.add(key)
            except (OSError, ValueError, KeyError, IndexError, TypeError, AttributeError):
                pass
        record(data, "diversity", meter, time.monotonic() - start)
    if replaced:
        result = scan("recheck", replaced)
        if result is None:
            return False
        flagged, checked = result
        flagged = {k: v for k, v in flagged.items() if k not in prior}
        if semantic and not checked:
            flagged.update(dict.fromkeys(replaced))
        semantic = checked
    for key in flagged:
        data["records"].pop(key, None)
        data["errors"][key] = "Profile excluded by diversity screening"
    for key in replaced - set(flagged):
        data["records"][key] = profiles[key]
    data["diversity"] = {
        "evaluated": len(profiles),
        "flagged": initial,
        "excluded": len(flagged),
        "replaced": len(replaced - set(flagged)),
        "semantic": semantic,
        "model": model if semantic else None,
    }
    data.pop("stage", None)
    data.pop("screen_flags", None)
    return checkpoint("running")
