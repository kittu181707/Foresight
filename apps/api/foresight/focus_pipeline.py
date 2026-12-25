"""Company research, persona spawning, simulation and voice-cluster extraction."""

import contextlib
import json
import os
import random
import re
import threading
import time
import uuid
from concurrent.futures import ThreadPoolExecutor

import numpy as np
from faker import Faker
from pydantic import ValidationError

from . import focus_prompts as prompts
from . import providers
from .focus_llm import (
    FocusError,
    NotFoundSignal,
    add_usage,
    blank_usage,
    chat_text,
    research_block,
    research_items,
    run_stage,
)
from .focus_math import clustered_representatives, hash_embeddings
from .focus_parse import (
    normalize_archetypes,
    robust_archetype_parse,
    robust_company_profile_parse,
    robust_demographic_map_parse,
    robust_reaction_parse,
)
from .focus_schemas import (
    CompanyProfile,
    DemographicMap,
    Persona,
    PersonaArchetype,
    PersonaReaction,
)
from .focus_text import clean_text

_fake = Faker()
_fake_lock = threading.Lock()


def _env_int(name: str, default: int, low: int, high: int) -> int:
    try:
        value = int(os.getenv(name, str(default)))
    except ValueError:
        value = default
    return max(low, min(high, value))


def _json(payload) -> str:
    if hasattr(payload, "model_dump"):
        payload = payload.model_dump()
    return json.dumps(payload, indent=2, ensure_ascii=False, default=str)


def _research_for(company_name: str) -> str:
    return research_block(research_items(company_name))


# ---------------------------------------------------------------------------
# Company intel
# ---------------------------------------------------------------------------


def fetch_company_profile(company_name: str):
    prompt = prompts.COMPANY_PROFILE_PROMPT.format(
        company_name=company_name,
        guard=prompts.GUARD,
        research_block=_research_for(company_name),
    )

    def produce():
        text, usage = chat_text(
            prompt, role="market", temperature=0.1, max_tokens=1400, json_mode=True
        )
        upper = text.strip().upper()
        if upper == "NOT_FOUND" or upper.startswith("NOT_FOUND\n"):
            raise NotFoundSignal()
        parsed = robust_company_profile_parse(text)
        if not parsed:
            return None, usage
        if parsed.get("company_name") in ("", "Information not available."):
            parsed["company_name"] = company_name
        try:
            profile = CompanyProfile(**parsed)
        except ValidationError:
            return None, usage
        return profile, usage

    return run_stage(
        "Company research",
        produce,
        attempts=3,
        not_found_message=(
            f"Could not find reliable company information for '{company_name}'. Check the "
            "spelling or try a better-known company."
        ),
    )


def fetch_demographic_map(company_name: str):
    prompt = prompts.DEMOGRAPHIC_RESEARCH_PROMPT.format(
        company_name=company_name,
        guard=prompts.GUARD,
        research_block=_research_for(company_name),
    )

    def produce():
        text, usage = chat_text(
            prompt, role="market", temperature=0.1, max_tokens=1200, json_mode=True
        )
        upper = text.strip().upper()
        if upper == "NOT_FOUND" or upper.startswith("NOT_FOUND\n"):
            raise NotFoundSignal()
        parsed = robust_demographic_map_parse(text)
        if not parsed:
            return None, usage
        try:
            demographics = DemographicMap(**parsed)
        except ValidationError:
            return None, usage
        return demographics, usage

    return run_stage(
        "Demographic research",
        produce,
        attempts=3,
        not_found_message=(
            f"Could not research customer demographics for '{company_name}'. Try again or use "
            "a better-known company name."
        ),
    )


def company_intel(company_name: str):
    with ThreadPoolExecutor(max_workers=2) as pool:
        profile_future = pool.submit(fetch_company_profile, company_name)
        demographic_future = pool.submit(fetch_demographic_map, company_name)
        profile, profile_usage = profile_future.result()
        demographics, demographic_usage = demographic_future.result()
    usage = add_usage(blank_usage(), profile_usage)
    add_usage(usage, demographic_usage)
    return profile, demographics, usage


# ---------------------------------------------------------------------------
# Archetypes and persona spawning
# ---------------------------------------------------------------------------


def generate_persona_archetypes(
    company_profile: CompanyProfile,
    demographic_map: DemographicMap,
    scenario: str,
    custom_archetypes: list[PersonaArchetype] | None = None,
):
    if custom_archetypes is not None:
        normalized = normalize_archetypes(custom_archetypes)
        if not normalized:
            raise FocusError(
                "Custom archetypes need at least one segment with a name.", 422, retry=False
            )
        return [PersonaArchetype(**item) for item in normalized], blank_usage()

    prompt = prompts.ARCHETYPE_GENERATION_PROMPT.format(
        guard=prompts.GUARD,
        company_profile_json=_json(company_profile),
        demographic_map_json=_json(demographic_map),
        scenario=scenario,
    )

    def produce():
        text, usage = chat_text(
            prompt, role="market", temperature=0.5, max_tokens=2600, json_mode=True
        )
        parsed = robust_archetype_parse(text)
        if not parsed:
            return None, usage
        try:
            archetypes = [PersonaArchetype(**item) for item in parsed]
        except ValidationError:
            return None, usage
        if not archetypes:
            return None, usage
        return archetypes, usage

    return run_stage("Persona archetype generation", produce, attempts=3)


def spawn_personas(archetypes: list[PersonaArchetype], persona_count: int) -> list[Persona]:
    counts = [int((arch.weight_percentage / 100.0) * persona_count) for arch in archetypes]
    if not counts:
        return []
    while sum(counts) < persona_count:
        counts[counts.index(max(counts))] += 1
    while sum(counts) > persona_count:
        counts[counts.index(max(counts))] -= 1
    personas: list[Persona] = []
    for index, archetype in enumerate(archetypes):
        for _ in range(counts[index]):
            with _fake_lock:
                name = _fake.name()
                location = _fake.city()
            age = random.randint(archetype.min_age, archetype.max_age)
            income = random.randint(archetype.min_income, archetype.max_income)
            personas.append(
                Persona(
                    persona_id=str(uuid.uuid4()),
                    name=name,
                    age=age,
                    income=income,
                    location=location,
                    archetype_name=archetype.archetype_name,
                    category_familiarity=archetype.category_familiarity,
                    price_sensitivity=archetype.price_sensitivity,
                    customer_status=archetype.customer_status,
                    core_pain_points=list(archetype.core_pain_points),
                )
            )
    random.shuffle(personas)
    return personas


def generate_personas(
    company_profile: CompanyProfile,
    demographic_map: DemographicMap,
    scenario: str,
    persona_count: int,
    custom_archetypes: list[PersonaArchetype] | None = None,
):
    archetypes, usage = generate_persona_archetypes(
        company_profile, demographic_map, scenario, custom_archetypes
    )
    personas = spawn_personas(archetypes, persona_count)
    return archetypes, personas, usage


# ---------------------------------------------------------------------------
# Persona simulation
# ---------------------------------------------------------------------------


def simulate_single_persona(persona: Persona, company_profile: CompanyProfile, scenario: str):
    prompt = prompts.SIMULATION_ENGINE_PROMPT.format(
        guard=prompts.GUARD,
        persona_json=_json(persona),
        company_profile_json=_json(company_profile),
        scenario=scenario,
    )
    max_tokens = _env_int("FORESIGHT_FOCUS_REACTION_TOKENS", 520, 200, 2000)
    text, usage = chat_text(
        prompt, role="market", temperature=0.7, max_tokens=max_tokens, json_mode=True
    )
    parsed = robust_reaction_parse(text)
    if not parsed:
        return None, usage
    try:
        reaction = PersonaReaction(**parsed)
    except ValidationError:
        return None, usage
    reaction = reaction.model_copy(update={"persona_name": persona.name})
    return reaction, usage


def _simulation_workers(count: int) -> int:
    override = os.getenv("FORESIGHT_FOCUS_CONCURRENCY", "").strip()
    if override:
        try:
            workers = int(override)
        except ValueError:
            workers = 1
    elif providers.provider() == "ollama":
        workers = 1
    else:
        workers = min(10, providers.parallelism())
    return max(1, min(count, workers))


def simulate_personas(
    personas: list[Persona], company_profile: CompanyProfile, scenario: str
) -> dict:
    start = time.perf_counter()
    workers = _simulation_workers(len(personas))
    lock = threading.Lock()
    stop = threading.Event()
    usage = blank_usage()
    fatal_errors: list[FocusError] = []
    other_errors: list[FocusError] = []

    def run_one(persona: Persona):
        if stop.is_set():
            return None, None
        try:
            reaction, persona_usage = run_stage(
                "Persona simulation",
                lambda: simulate_single_persona(persona, company_profile, scenario),
                attempts=3,
            )
        except FocusError as exc:
            with lock:
                if exc.usage:
                    add_usage(usage, exc.usage)
                if exc.fatal:
                    fatal_errors.append(exc)
                    stop.set()
                else:
                    other_errors.append(exc)
            return None, None
        with lock:
            add_usage(usage, persona_usage)
        return persona, reaction

    with ThreadPoolExecutor(max_workers=workers) as pool:
        results = list(pool.map(run_one, personas))

    reactions = []
    for persona, reaction in results:
        if persona is None or reaction is None:
            continue
        reactions.append({"persona": persona.model_dump(), "reaction": reaction.model_dump()})

    failed = len(personas) - len(reactions)
    if not reactions:
        if fatal_errors:
            raise fatal_errors[0]
        if other_errors:
            raise FocusError(f"All persona simulations failed. {other_errors[0]}", 502)
        raise FocusError(
            "All persona simulations failed because the model returned unusable reactions. "
            "Retry or choose a stronger model with FORESIGHT_FOCUS_MODEL.",
            502,
        )
    warnings = []
    if failed:
        warnings.append(
            f"{failed} of {len(personas)} persona simulations failed after 3 attempts and were "
            "excluded from the analysis."
        )
    elapsed = round(time.perf_counter() - start, 2)
    return {
        "reactions": reactions,
        "meta": {
            "time_taken_sec": elapsed,
            "input_tokens": int(usage.get("input_tokens", 0)),
            "output_tokens": int(usage.get("output_tokens", 0)),
        },
        "failed_personas": failed,
        "warnings": warnings,
    }


# ---------------------------------------------------------------------------
# Embeddings + clustered representative voices
# ---------------------------------------------------------------------------


def _provider_embeddings(texts: list[str]) -> np.ndarray:
    name = providers.model("embed")
    if not name:
        raise ValueError("No embedding model is configured.")
    vectors = []
    for offset in range(0, len(texts), 32):
        batch = texts[offset : offset + 32]
        with providers.measure():
            rows = providers.embed(name, batch)
        if not isinstance(rows, list) or len(rows) != len(batch):
            raise ValueError("Incomplete embeddings.")
        for row in rows:
            array = np.asarray(row, dtype=float)
            if array.ndim != 1 or array.size == 0 or not np.all(np.isfinite(array)):
                raise ValueError("Invalid embedding row.")
            vectors.append(array)
    dimensions = {vector.size for vector in vectors}
    if len(dimensions) != 1:
        raise ValueError("Inconsistent embedding sizes.")
    matrix = np.vstack(vectors)
    if not np.any(np.linalg.norm(matrix, axis=1) > 0):
        raise ValueError("Empty embeddings.")
    return matrix


def embed_texts(texts: list[str]) -> np.ndarray:
    """Try provider embeddings in batches of 32; fall back to deterministic hash vectors."""
    if providers.provider() in ("openrouter", "compatible") and texts:
        with contextlib.suppress(
            ValueError, TypeError, KeyError, IndexError, OSError, AttributeError
        ):
            return _provider_embeddings(texts)
    return hash_embeddings([str(text or "") for text in texts])


def _cluster_theme(quote: str, fallback: str) -> str:
    prompt = prompts.CLUSTER_LABELING_PROMPT.format(quote=" ".join(str(quote).split())[:800])
    try:
        text, _ = chat_text(prompt, role="market", temperature=0.2, max_tokens=24, json_mode=False)
    except FocusError:
        return fallback
    label = clean_text(text).splitlines()[0].strip().strip("`*\"' .:;") if text.strip() else ""
    label = re.sub(r"^(theme|label)\s*:\s*", "", label, flags=re.IGNORECASE).strip()
    words = label.split()
    if not label or len(label) > 48 or len(words) > 6:
        return fallback
    if label.islower():
        label = label.title()
    return label


def extract_representative_voices(
    reactions_list: list, target_key: str = "reasoning", n_clusters: int = 4
) -> dict[str, str]:
    if not reactions_list:
        return {"Insufficient Data": []}
    texts = []
    for item in reactions_list:
        if hasattr(item, "model_dump"):
            item = item.model_dump()
        if not isinstance(item, dict):
            continue
        reaction = item.get("reaction") or {}
        if hasattr(reaction, "model_dump"):
            reaction = reaction.model_dump()
        if not isinstance(reaction, dict):
            continue
        text = str(reaction.get(target_key) or "").strip()
        if text:
            texts.append(text)
    if len(texts) < n_clusters:
        return {"Insufficient Data": texts}

    embeddings = embed_texts(texts)
    try:
        representatives = clustered_representatives(texts, embeddings, n_clusters)
    except Exception:  # noqa: BLE001 - clustering must never fail the analysis
        representatives = []
    if not representatives:
        return {"Insufficient Data": texts}

    def label_quote(pair):
        cluster_index, quote = pair
        return _cluster_theme(quote, f"Theme {cluster_index + 1}")

    many_workers = providers.provider() != "ollama" and len(representatives) > 1
    if many_workers:
        with ThreadPoolExecutor(max_workers=min(4, len(representatives))) as pool:
            labels = list(pool.map(label_quote, representatives))
    else:
        labels = [label_quote(pair) for pair in representatives]

    voices: dict[str, str] = {}
    for (_, quote), theme in zip(representatives, labels):
        key = theme
        suffix = 2
        while key in voices:
            key = f"{theme} ({suffix})"
            suffix += 1
        voices[key] = quote
    return voices
