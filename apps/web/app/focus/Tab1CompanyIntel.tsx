import { Target } from "lucide-react";
import type { CompanyProfile } from "./types";
import {
  LiftCard,
  StaggerGrid,
  StaggerItem,
  StatusPill,
} from "../motion-ui";

export default function Tab1CompanyIntel({
  companyProfile,
}: {
  companyProfile: CompanyProfile | null;
}) {
  if (!companyProfile) return null;

  return (
    <div className="fs-stack fFadeIn">
      <LiftCard accent="cobalt" padding="md">
        <div className="fs-card-head">
          <div>
            <span className="fs-kicker">Context & intelligence</span>
            <h2 style={{ fontSize: 20, marginTop: 2 }}>
              {companyProfile.company_name}
            </h2>
          </div>
          {companyProfile.market_position && (
            <StatusPill tone="cobalt">Positioned</StatusPill>
          )}
        </div>
        <p style={{ fontSize: 14, lineHeight: 1.6, color: "var(--ink-2)" }}>
          {companyProfile.product_description}
        </p>
        {(companyProfile.unique_value_proposition ||
          companyProfile.market_position) && (
          <div className="fs-grid fs-grid-2" data-gap="sm" style={{ marginTop: 14 }}>
            {companyProfile.unique_value_proposition && (
              <div className="fs-card-flat">
                <span className="fs-kpi-label">Unique value proposition</span>
                <p style={{ marginTop: 6, fontSize: 13.5, color: "var(--ink)" }}>
                  {companyProfile.unique_value_proposition}
                </p>
              </div>
            )}
            {companyProfile.market_position && (
              <div className="fs-card-flat">
                <span className="fs-kpi-label">Market position</span>
                <p style={{ marginTop: 6, fontSize: 13.5, color: "var(--ink)" }}>
                  {companyProfile.market_position}
                </p>
              </div>
            )}
          </div>
        )}
      </LiftCard>

      <div className="fs-grid fs-grid-2">
        <LiftCard accent="violet" padding="md">
          <span className="fs-kicker" style={{ color: "var(--violet-ink)" }}>
            Target audience
          </span>
          <p
            style={{
              marginTop: 8,
              fontSize: 14,
              lineHeight: 1.6,
              color: "var(--ink-2)",
            }}
          >
            {companyProfile.target_audience}
          </p>
        </LiftCard>

        <LiftCard accent="emerald" padding="md">
          <span className="fs-kicker" style={{ color: "var(--emerald-ink)" }}>
            Pricing model
          </span>
          <p
            style={{
              marginTop: 8,
              fontSize: 14,
              lineHeight: 1.6,
              color: "var(--ink-2)",
            }}
          >
            {companyProfile.pricing_model}
          </p>
        </LiftCard>
      </div>

      {companyProfile.core_pain_points_solved?.length > 0 && (
        <LiftCard accent="sky" padding="md">
          <div className="fs-card-head">
            <div>
              <span className="fs-kicker" style={{ color: "var(--sky-ink)" }}>
                Core pain points solved
              </span>
              <h3 style={{ marginTop: 2 }}>Customer problems addressed</h3>
            </div>
            <StatusPill tone="sky">
              {companyProfile.core_pain_points_solved.length} drivers
            </StatusPill>
          </div>
          <StaggerGrid
            cols={companyProfile.core_pain_points_solved.length >= 3 ? 2 : "auto"}
            gap="sm"
          >
            {companyProfile.core_pain_points_solved.map((point, idx) => (
              <StaggerItem key={idx} index={idx}>
                <div
                  className="fs-card-flat fs-row"
                  style={{ alignItems: "flex-start", gap: 10, height: "100%" }}
                >
                  <Target
                    size={16}
                    aria-hidden="true"
                    style={{
                      color: "var(--sky)",
                      flexShrink: 0,
                      marginTop: 2,
                    }}
                  />
                  <span style={{ fontSize: 13.5, lineHeight: 1.5, color: "var(--ink-2)" }}>
                    {point}
                  </span>
                </div>
              </StaggerItem>
            ))}
          </StaggerGrid>
        </LiftCard>
      )}

      <div className="fs-grid fs-grid-2">
        <LiftCard padding="md">
          <div className="fs-card-head">
            <h3>Products &amp; services</h3>
            <StatusPill tone="cobalt">
              {companyProfile.list_of_products.length}
            </StatusPill>
          </div>
          <div className="fs-row fs-wrap" style={{ gap: 8 }}>
            {companyProfile.list_of_products.map((product, idx) => (
              <StatusPill key={idx} tone="cobalt">
                {product}
              </StatusPill>
            ))}
          </div>
        </LiftCard>

        <LiftCard padding="md">
          <div className="fs-card-head">
            <h3>Key competitors</h3>
            <StatusPill tone="rose">
              {companyProfile.key_competitors.length}
            </StatusPill>
          </div>
          <div className="fs-row fs-wrap" style={{ gap: 8 }}>
            {companyProfile.key_competitors.map((competitor, idx) => (
              <StatusPill key={idx} tone="rose">
                {competitor}
              </StatusPill>
            ))}
          </div>
        </LiftCard>
      </div>
    </div>
  );
}
