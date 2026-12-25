"use client";

import { useState } from "react";
import {
  AlertTriangle,
  ChevronRight,
  CircleDollarSign,
  MapPin,
  User,
} from "lucide-react";
import type { Persona, PersonaArchetype } from "./types";
import { formatMoney } from "./format";
import { ArchetypeDonut } from "./charts";
import {
  AvatarInitials,
  LiftCard,
  MiniMeter,
  ShimmerBar,
  StaggerGrid,
  StaggerItem,
  StatusPill,
} from "../motion-ui";

const SEGMENT_COLORS = [
  "#2563eb",
  "#059669",
  "#d97706",
  "#7c3aed",
  "#e11d48",
  "#0284c7",
  "#0d9488",
  "#6366f1",
  "#ea580c",
  "#be185d",
];

export default function Tab3FocusGroup({
  archetypes,
  personas,
}: {
  archetypes: PersonaArchetype[];
  personas: Persona[];
}) {
  const [selectedArchIdx, setSelectedArchIdx] = useState<number | null>(null);
  const [hoveredArchIdx, setHoveredArchIdx] = useState<number | null>(null);
  const [limit, setLimit] = useState(6);

  if (!archetypes.length || !personas.length) {
    return (
      <LiftCard padding="md">
        <div className="fs-stack" style={{ gap: 12 }}>
          <p className="fd-note">Loading focus group…</p>
          <ShimmerBar height={24} />
          <ShimmerBar height={140} />
        </div>
      </LiftCard>
    );
  }

  const activeIdx = hoveredArchIdx ?? selectedArchIdx;
  const selectedName =
    selectedArchIdx !== null
      ? archetypes[selectedArchIdx]?.archetype_name
      : null;
  const visiblePersonas = selectedName
    ? personas.filter((p) => p.archetype_name === selectedName)
    : personas;

  return (
    <div className="fs-stack fFadeIn">
      <div className="fs-split-donut">
        <LiftCard accent="cobalt" padding="md">
          <div className="fs-card-head">
            <div>
              <h3>Market archetypes</h3>
              <p className="fd-note">
                Weighted segments representing the target customer base
              </p>
            </div>
            <StatusPill tone="cobalt">
              {archetypes.length} archetypes
            </StatusPill>
          </div>
          <div
            style={{
              display: "flex",
              justifyContent: "center",
              alignItems: "center",
              flex: 1,
            }}
          >
            <ArchetypeDonut
              archetypes={archetypes}
              totalPersonas={personas.length}
              activeIndex={activeIdx}
              onHoverIndex={setHoveredArchIdx}
              onSelectIndex={(idx) => {
                setSelectedArchIdx((prev) => (prev === idx ? null : idx));
                setLimit(6);
              }}
            />
          </div>
        </LiftCard>

        <LiftCard padding="md">
          <div className="fs-card-head">
            <div>
              <h3>Archetype weights</h3>
              <p className="fd-note">
                Click any archetype to filter participant dossiers below
              </p>
            </div>
            {selectedArchIdx !== null ? (
              <button
                type="button"
                className="fs-btn fs-btn-ghost fs-btn-sm"
                onClick={() => setSelectedArchIdx(null)}
              >
                Show all
              </button>
            ) : (
              <StatusPill tone="neutral">{personas.length} personas</StatusPill>
            )}
          </div>
          <div className="fs-stack" style={{ gap: 12 }}>
            {archetypes.map((arch, idx) => {
              const color = SEGMENT_COLORS[idx % SEGMENT_COLORS.length];
              const isSelected = selectedArchIdx === idx;
              const isActive = activeIdx === idx;
              const count = personas.filter(
                (p) => p.archetype_name === arch.archetype_name,
              ).length;
              return (
                <button
                  key={idx}
                  type="button"
                  onMouseEnter={() => setHoveredArchIdx(idx)}
                  onMouseLeave={() => setHoveredArchIdx(null)}
                  onClick={() => {
                    setSelectedArchIdx((prev) => (prev === idx ? null : idx));
                    setLimit(6);
                  }}
                  className="fs-archetype-row"
                  style={{
                    textAlign: "left",
                    padding: "8px 12px",
                    borderRadius: "var(--radius-sm)",
                    background:
                      isSelected || isActive
                        ? "var(--accent-wash)"
                        : "transparent",
                    border: isSelected
                      ? "1px solid var(--accent-line)"
                      : "1px solid transparent",
                  }}
                >
                  <div className="fs-archetype-head">
                    <span className="fs-row" style={{ gap: 8 }}>
                      <span
                        style={{
                          width: 9,
                          height: 9,
                          borderRadius: "50%",
                          background: color,
                          flexShrink: 0,
                        }}
                      />
                      <strong style={{ color: "var(--ink)" }}>
                        {arch.archetype_name}
                      </strong>
                    </span>
                    <span className="fd-note fs-tabular">
                      <strong>{arch.weight_percentage}%</strong> · {count}{" "}
                      profiles
                    </span>
                  </div>
                  <MiniMeter
                    value={arch.weight_percentage}
                    max={100}
                    color={color}
                    height={8}
                    ariaLabel={`${arch.archetype_name} weight ${arch.weight_percentage}%`}
                  />
                </button>
              );
            })}
          </div>
        </LiftCard>
      </div>

      <LiftCard padding="md">
        <div className="fs-card-head" style={{ flexWrap: "wrap" }}>
          <div>
            <h3>
              AI participant dossiers
              {selectedName ? ` · ${selectedName}` : ""}
            </h3>
            <p className="fd-note">
              Simulated profiles drawn from the weighted archetypes above
            </p>
          </div>
          <StatusPill tone="neutral">
            {visiblePersonas.length} shown
          </StatusPill>
        </div>

        <StaggerGrid cols={3} gap="md">
          {visiblePersonas.slice(0, limit).map((persona, idx) => {
            const archIdx = archetypes.findIndex(
              (a) => a.archetype_name === persona.archetype_name,
            );
            const color =
              SEGMENT_COLORS[Math.max(0, archIdx) % SEGMENT_COLORS.length];
            const friction = persona.core_pain_points?.[0] || "Not specified";
            return (
              <StaggerItem key={persona.persona_id} index={idx}>
                <article
                  className="fs-feedback-card"
                  style={{ borderTop: `3px solid ${color}` }}
                >
                  <div className="fs-feedback-head">
                    <div className="fs-row">
                      <AvatarInitials name={persona.name} size="md" />
                      <div style={{ minWidth: 0 }}>
                        <strong
                          style={{
                            color: "var(--ink)",
                            display: "block",
                            fontSize: 14,
                          }}
                        >
                          {persona.name}
                        </strong>
                        <span className="fd-note fs-tabular" style={{ fontSize: 11.5 }}>
                          ID {String(persona.persona_id || "").split("-")[0]}
                        </span>
                      </div>
                    </div>
                  </div>

                  <div
                    className="fs-row fs-wrap fd-note fs-tabular"
                    style={{ gap: 10, fontSize: 12.5 }}
                  >
                    <span className="fs-row" style={{ gap: 4 }}>
                      <User size={13} style={{ color }} aria-hidden="true" />
                      {persona.age} yrs
                    </span>
                    <span className="fs-row" style={{ gap: 4 }}>
                      <MapPin size={13} style={{ color }} aria-hidden="true" />
                      {persona.location}
                    </span>
                    <span className="fs-row" style={{ gap: 4 }}>
                      <CircleDollarSign
                        size={13}
                        style={{ color }}
                        aria-hidden="true"
                      />
                      {formatMoney(persona.income)}
                    </span>
                  </div>

                  <div className="fs-row fs-wrap" style={{ gap: 6 }}>
                    <StatusPill tone="cobalt">
                      {persona.archetype_name}
                    </StatusPill>
                    <StatusPill tone="neutral">
                      {persona.customer_status}
                    </StatusPill>
                  </div>

                  <div
                    className="fs-card-flat"
                    style={{ marginTop: "auto", padding: "10px 12px" }}
                  >
                    <span
                      className="fs-row"
                      style={{
                        gap: 5,
                        fontSize: 11,
                        fontWeight: 700,
                        textTransform: "uppercase",
                        letterSpacing: "0.05em",
                        color: "var(--amber-ink)",
                        marginBottom: 4,
                      }}
                    >
                      <AlertTriangle size={12} aria-hidden="true" />
                      Core friction
                    </span>
                    <p
                      style={{
                        fontSize: 12.5,
                        lineHeight: 1.45,
                        color: "var(--ink-2)",
                      }}
                      title={friction}
                    >
                      “{friction}”
                    </p>
                  </div>
                </article>
              </StaggerItem>
            );
          })}
        </StaggerGrid>

        {visiblePersonas.length > limit && (
          <div className="fs-card-foot" style={{ justifyContent: "center" }}>
            <button
              type="button"
              className="secondary fs-btn fs-btn-secondary fs-btn-sm"
              onClick={() => setLimit((prev) => prev + 6)}
            >
              Show more personas ({visiblePersonas.length - limit} remaining)
              <ChevronRight size={14} aria-hidden="true" />
            </button>
          </div>
        )}
      </LiftCard>
    </div>
  );
}
