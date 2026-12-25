"use client";

import { useEffect, useState, type FocusEvent } from "react";
import { Plus, Trash2, Wand2 } from "lucide-react";
import type { PersonaArchetype } from "./types";
import {
  CUSTOMER_STATUSES,
  FAMILIARITY_LEVELS,
  PRICE_SENSITIVITIES,
  archetypeWeightTotal,
  blankArchetype,
  normalizeWeights,
} from "./format";
import { StatusPill } from "../motion-ui";

const MAX_ARCHETYPES = 12;

function clampInt(raw: string, min: number, max: number): number | null {
  if (raw.trim() === "") return null;
  const value = Number.parseInt(raw, 10);
  if (!Number.isFinite(value)) return null;
  return Math.min(max, Math.max(min, value));
}

function selectAll(event: FocusEvent<HTMLInputElement>) {
  event.currentTarget.select();
}

function PainPointsInput({
  value,
  onChange,
}: {
  value: string[];
  onChange: (next: string[]) => void;
}) {
  const [text, setText] = useState(() => value.join(", "));
  const externalKey = value.join("\u0001");

  useEffect(() => {
    setText((prev) => {
      const prevKey = prev
        .split(",")
        .map((item) => item.trim())
        .filter(Boolean)
        .join("\u0001");
      return prevKey === externalKey ? prev : value.join(", ");
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [externalKey]);

  return (
    <input
      type="text"
      className="fInput fArchInput"
      value={text}
      placeholder="e.g. Price and perceived value, Limited time"
      onChange={(event) => {
        const raw = event.target.value;
        setText(raw);
        onChange(
          raw
            .split(",")
            .map((item) => item.trim())
            .filter(Boolean),
        );
      }}
    />
  );
}

export default function ArchetypeEditor({
  value,
  onChange,
  painHints,
}: {
  value: PersonaArchetype[];
  onChange: (next: PersonaArchetype[]) => void;
  painHints: string[];
}) {
  const total = archetypeWeightTotal(value);
  const namedCount = value.filter((item) => item.archetype_name.trim()).length;

  function replace(index: number, patch: Partial<PersonaArchetype>) {
    onChange(
      value.map((item, idx) => (idx === index ? { ...item, ...patch } : item)),
    );
  }

  function updateNumber(
    index: number,
    field:
      | "weight_percentage"
      | "min_age"
      | "max_age"
      | "min_income"
      | "max_income",
    raw: string,
  ) {
    const item = { ...value[index] };
    if (field === "weight_percentage") {
      const parsed = clampInt(raw, 1, 1000);
      if (parsed === null) return;
      item.weight_percentage = parsed;
    } else if (field === "min_age" || field === "max_age") {
      const parsed = clampInt(raw, 0, 120);
      if (parsed === null) return;
      item[field] = parsed;
      if (item.min_age > item.max_age) {
        const lo = item.min_age;
        item.min_age = item.max_age;
        item.max_age = lo;
      }
    } else {
      const parsed = clampInt(raw, 0, 10_000_000);
      if (parsed === null) return;
      item[field] = parsed;
      if (item.min_income > item.max_income) {
        const lo = item.min_income;
        item.min_income = item.max_income;
        item.max_income = lo;
      }
    }
    replace(index, item);
  }

  function addArchetype() {
    if (value.length >= MAX_ARCHETYPES) return;
    onChange([...value, blankArchetype(value.length)]);
  }

  function removeArchetype(index: number) {
    if (value.length <= 1) return;
    onChange(value.filter((_, idx) => idx !== index));
  }

  return (
    <div className="fCustomEditor fs-stack">
      <div className="fWeightRow">
        <div className="fWeightInfo">
          <StatusPill
            tone={total === 100 ? "positive" : "amber"}
            dot
            className="fs-tabular"
          >
            Weights total {total}%
          </StatusPill>
          <span className="fWeightHint fs-tabular">
            {namedCount} of {value.length} named · max {MAX_ARCHETYPES}
          </span>
        </div>
        {total !== 100 && value.length > 0 && (
          <button
            type="button"
            className="secondary fs-btn-sm"
            onClick={() => onChange(normalizeWeights(value))}
          >
            <Wand2 size={14} aria-hidden="true" />
            Normalize to 100%
          </button>
        )}
      </div>

      <div className="fCustomArchList">
        {value.map((arch, index) => (
          <div key={index} className="fArchEditCard">
            <div className="fArchEditHead">
              <span className="fArchIndex fs-tabular" aria-hidden="true">
                {String(index + 1).padStart(2, "0")}
              </span>
              <input
                type="text"
                className="fInput fArchInput fArchNameInput"
                aria-label={`Archetype ${index + 1} name`}
                placeholder="Archetype name (e.g. Loyal Advocates)"
                value={arch.archetype_name}
                maxLength={80}
                onChange={(event) =>
                  replace(index, { archetype_name: event.target.value })
                }
              />
              <button
                type="button"
                className="fIconBtn fIconBtnDanger"
                onClick={() => removeArchetype(index)}
                disabled={value.length <= 1}
                aria-label={`Remove archetype ${index + 1}`}
                title={
                  value.length <= 1
                    ? "Keep at least one custom archetype"
                    : "Remove archetype"
                }
              >
                <Trash2 size={15} aria-hidden="true" />
              </button>
            </div>

            <div className="fArchGrid fArchGrid4">
              <label className="fField">
                <span className="fFieldLabel">Weight %</span>
                <input
                  type="number"
                  className="fInput fArchInput"
                  min={1}
                  max={1000}
                  value={arch.weight_percentage}
                  onFocus={selectAll}
                  onChange={(event) =>
                    updateNumber(index, "weight_percentage", event.target.value)
                  }
                />
              </label>
              <label className="fField">
                <span className="fFieldLabel">Min age</span>
                <input
                  type="number"
                  className="fInput fArchInput"
                  min={0}
                  max={120}
                  value={arch.min_age}
                  onFocus={selectAll}
                  onChange={(event) =>
                    updateNumber(index, "min_age", event.target.value)
                  }
                />
              </label>
              <label className="fField">
                <span className="fFieldLabel">Max age</span>
                <input
                  type="number"
                  className="fInput fArchInput"
                  min={0}
                  max={120}
                  value={arch.max_age}
                  onFocus={selectAll}
                  onChange={(event) =>
                    updateNumber(index, "max_age", event.target.value)
                  }
                />
              </label>
              <label className="fField">
                <span className="fFieldLabel">Category familiarity</span>
                <select
                  className="fInput fArchInput fSelect"
                  value={arch.category_familiarity}
                  onChange={(event) =>
                    replace(index, { category_familiarity: event.target.value })
                  }
                >
                  {FAMILIARITY_LEVELS.map((level) => (
                    <option key={level} value={level}>
                      {level}
                    </option>
                  ))}
                </select>
              </label>
            </div>

            <div className="fArchGrid fArchGrid4">
              <label className="fField">
                <span className="fFieldLabel">Min income ($)</span>
                <input
                  type="number"
                  className="fInput fArchInput"
                  min={0}
                  step={1000}
                  value={arch.min_income}
                  onFocus={selectAll}
                  onChange={(event) =>
                    updateNumber(index, "min_income", event.target.value)
                  }
                />
              </label>
              <label className="fField">
                <span className="fFieldLabel">Max income ($)</span>
                <input
                  type="number"
                  className="fInput fArchInput"
                  min={0}
                  step={1000}
                  value={arch.max_income}
                  onFocus={selectAll}
                  onChange={(event) =>
                    updateNumber(index, "max_income", event.target.value)
                  }
                />
              </label>
              <label className="fField">
                <span className="fFieldLabel">Price sensitivity</span>
                <select
                  className="fInput fArchInput fSelect"
                  value={arch.price_sensitivity}
                  onChange={(event) =>
                    replace(index, { price_sensitivity: event.target.value })
                  }
                >
                  {PRICE_SENSITIVITIES.map((level) => (
                    <option key={level} value={level}>
                      {level}
                    </option>
                  ))}
                </select>
              </label>
              <label className="fField">
                <span className="fFieldLabel">Customer status</span>
                <select
                  className="fInput fArchInput fSelect"
                  value={arch.customer_status}
                  onChange={(event) =>
                    replace(index, { customer_status: event.target.value })
                  }
                >
                  {CUSTOMER_STATUSES.map((status) => (
                    <option key={status} value={status}>
                      {status}
                    </option>
                  ))}
                </select>
              </label>
            </div>

            <label className="fField">
              <span className="fFieldLabel">
                Core pain points (comma separated)
              </span>
              <PainPointsInput
                value={arch.core_pain_points}
                onChange={(next) => replace(index, { core_pain_points: next })}
              />
            </label>
          </div>
        ))}
      </div>

      <div className="fCustomFoot">
        <button
          type="button"
          className="secondary fs-btn-sm"
          onClick={addArchetype}
          disabled={value.length >= MAX_ARCHETYPES}
        >
          <Plus size={14} aria-hidden="true" />
          Add archetype
        </button>
        {painHints.length > 0 && (
          <span className="fWeightHint">
            Tip: reuse pain points from the company profile —{" "}
            {painHints.slice(0, 2).join("; ")}.
          </span>
        )}
      </div>
      {namedCount === 0 && (
        <p className="fInlineError" role="alert">
          Name at least one archetype, or switch back to auto-generated
          archetypes.
        </p>
      )}
      <p className="fCustomNote">
        Unnamed archetypes are ignored. Ages are clamped to 0–120, incomes must
        be $0 or more, inverted ranges are swapped, and weights are rescaled to
        exactly 100% (whole numbers).
      </p>
    </div>
  );
}
