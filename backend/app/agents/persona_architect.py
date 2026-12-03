"""Persona Architect agent: creates unbiased customer & investor panels (blind to scenario by default)."""

from __future__ import annotations

import hashlib
import random
import uuid

from app.db import Database
from app.providers.llm import LLMRouter
from app.schemas import CompanyProfile, Persona, PersonaArchetype, PersonaArchetypeList, SimulationMode

_FIRST_NAMES = [
    "Aarav", "Maya", "Liam", "Priya", "Noah", "Elena", "Marcus", "Sofia",
    "Ethan", "Zara", "Lucas", "Nadia", "Caleb", "Hana", "Devon", "Chloe",
    "Rohan", "Tessa", "Owen", "Nora", "Julian", "Kira", "Victor", "Sana",
]
_LAST_NAMES = [
    "Patel", "Chen", "Miller", "Garcia", "Kim", "Brooks", "Nair", "Silva",
    "Wright", "Hassan", "Foster", "Reed", "okafor", "Shah", "Turner", "Ross",
]


async def run_persona_architect(
    *,
    company_profile: CompanyProfile,
    mode: SimulationMode,
    population_size: int,
    blind_personas: bool,
    scenario_text: str,
    llm: LLMRouter,
    db: Database,
) -> tuple[list[PersonaArchetype], list[Persona]]:
    """Generate customer and/or investor archetypes and expand into concrete personas."""
    panels_needed = ["customer", "investor"] if mode == "dual" else [mode]
    cache_key = (
        f"personas:{company_profile.company_name.lower()}:{mode}:{population_size}:blind={blind_personas}"
        if blind_personas
        else ""
    )

    if cache_key:
        cached = await db.get_cache(cache_key)
        if cached:
            archetypes = [PersonaArchetype.model_validate(a) for a in cached["archetypes"]]
            personas = [Persona.model_validate(p) for p in cached["personas"]]
            # Re-assign fresh unique IDs per run so SQLite rows never collide
            for p in personas:
                p.id = str(uuid.uuid4())
            return archetypes, personas

    scenario_block = (
        f"\nScenario to consider (non-blind ablation mode): {scenario_text}"
        if not blind_personas
        else "\nNOTE: You are intentionally BLIND to the proposed decision so the population remains unbiased."
    )

    compact_profile = company_profile.model_copy(update={"citations": []})
    llm_res = await llm.generate_structured(
        system_prompt=(
            "You are a Population Architect. Design realistic, balanced demographic archetypes "
            f"for the requested panel(s): {panels_needed}. "
            "Include loyalists, casual/price-sensitive users, power users, and skeptical/indifferent cohorts. "
            "For investor panels, include Retail Value, Growth Fund, Institutional Long-Only, and Short/Skeptic archetypes."
        ),
        user_prompt=(
            f"Company Profile:\n{compact_profile.model_dump_json()}\n"
            f"Panels needed: {panels_needed}{scenario_block}\n"
            "Generate 4 archetypes per requested panel whose share_pct sums to ~100 per panel."
        ),
        response_model=PersonaArchetypeList,
        preferred_provider=None,
        task_tier="fast",
        temperature=0.5,
    )
    archetypes: list[PersonaArchetype] = [
        a for a in llm_res.data.archetypes if a.panel_type in panels_needed
    ]
    if not archetypes:
        archetypes = _fallback_archetypes(panels_needed)

    personas = expand_archetypes(archetypes, panels_needed, population_size, company_profile.company_name)

    if cache_key:
        await db.set_cache(
            cache_key,
            {
                "archetypes": [a.model_dump() for a in archetypes],
                "personas": [p.model_dump() for p in personas],
            },
        )
    return archetypes, personas


def expand_archetypes(
    archetypes: list[PersonaArchetype],
    panels_needed: list[str],
    population_size: int,
    seed_label: str,
) -> list[Persona]:
    """Deterministically expand archetypes into individual synthetic personas."""
    seed_int = int(hashlib.sha256(seed_label.encode()).hexdigest()[:8], 16)
    rng = random.Random(seed_int)
    per_panel = max(6, population_size // len(panels_needed))
    personas: list[Persona] = []

    for panel in panels_needed:
        panel_archs = [a for a in archetypes if a.panel_type == panel]
        if not panel_archs:
            panel_archs = _fallback_archetypes([panel])

        total_share = sum(max(a.share_pct, 1.0) for a in panel_archs)
        counts: list[int] = []
        allocated = 0
        for idx, arch in enumerate(panel_archs):
            if idx == len(panel_archs) - 1:
                c = max(1, per_panel - allocated)
            else:
                c = max(1, round(per_panel * (max(arch.share_pct, 1.0) / total_share)))
                allocated += c
            counts.append(c)

        for arch, count in zip(panel_archs, counts):
            for _ in range(count):
                first = rng.choice(_FIRST_NAMES)
                last = rng.choice(_LAST_NAMES).capitalize()
                if panel == "customer":
                    age_or_aum = f"Age {rng.randint(21, 62)}"
                    income_or_horizon = rng.choice(["$45k/yr", "$78k/yr", "$125k/yr", "$210k/yr", "SMB Budget"])
                    weight = 2.0 if arch.price_sensitivity == "low" else (1.3 if arch.price_sensitivity == "medium" else 0.8)
                else:
                    age_or_aum = rng.choice(["$25k Retail", "$250k HNW", "$45M Fund", "$1.2B Institutional"])
                    income_or_horizon = rng.choice(["Short-term (1-3m)", "Swing (6-12m)", "Long-only (3-5y)"])
                    weight = 3.0 if "Institutional" in age_or_aum or "Fund" in age_or_aum else 1.0

                personas.append(
                    Persona(
                        id=str(uuid.uuid4()),
                        panel_type=panel,  # type: ignore[arg-type]
                        archetype_name=arch.archetype_name,
                        name=f"{first} {last}",
                        role_or_segment=arch.description[:90],
                        age_or_aum=age_or_aum,
                        income_or_horizon=income_or_horizon,
                        price_sensitivity=arch.price_sensitivity,
                        risk_tolerance=arch.risk_tolerance,
                        revenue_weight=weight,
                    )
                )

    return personas


def _fallback_archetypes(panels: list[str]) -> list[PersonaArchetype]:
    out: list[PersonaArchetype] = []
    if "customer" in panels:
        out.extend(
            [
                PersonaArchetype(
                    archetype_name="Price-Sensitive Casual Users",
                    panel_type="customer",
                    share_pct=35,
                    description="Uses basic features occasionally and shops alternatives on price hikes.",
                    price_sensitivity="high",
                    risk_tolerance="conservative",
                ),
                PersonaArchetype(
                    archetype_name="Loyal Power Users",
                    panel_type="customer",
                    share_pct=30,
                    description="Relies on the core product daily; high switching cost.",
                    price_sensitivity="low",
                    risk_tolerance="moderate",
                ),
                PersonaArchetype(
                    archetype_name="Team / B2B Buyers",
                    panel_type="customer",
                    share_pct=20,
                    description="Evaluates ROI, seats, and predictability over raw sticker price.",
                    price_sensitivity="medium",
                    risk_tolerance="moderate",
                ),
                PersonaArchetype(
                    archetype_name="Passive / Indifferent Cohort",
                    panel_type="customer",
                    share_pct=15,
                    description="Rarely notices minor updates unless billing changes abruptly.",
                    price_sensitivity="medium",
                    risk_tolerance="conservative",
                ),
            ]
        )
    if "investor" in panels:
        out.extend(
            [
                PersonaArchetype(
                    archetype_name="Institutional Growth Fund",
                    panel_type="investor",
                    share_pct=35,
                    description="Focuses on NRR, revenue growth, and TAM expansion.",
                    price_sensitivity="low",
                    risk_tolerance="aggressive",
                ),
                PersonaArchetype(
                    archetype_name="Value / Margin Analyst",
                    panel_type="investor",
                    share_pct=30,
                    description="Prioritizes operating margin, FCF, and reasonable P/E multiples.",
                    price_sensitivity="medium",
                    risk_tolerance="conservative",
                ),
                PersonaArchetype(
                    archetype_name="Retail Momentum Trader",
                    panel_type="investor",
                    share_pct=20,
                    description="Reacts quickly to headlines, 30d returns, and user sentiment.",
                    price_sensitivity="high",
                    risk_tolerance="aggressive",
                ),
                PersonaArchetype(
                    archetype_name="Skeptical Short / Bear",
                    panel_type="investor",
                    share_pct=15,
                    description="Looks for churn risk, multiple compression, and execution flaws.",
                    price_sensitivity="high",
                    risk_tolerance="conservative",
                ),
            ]
        )
    return out
