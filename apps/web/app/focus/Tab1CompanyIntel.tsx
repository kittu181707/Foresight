import type { CompanyProfile } from "./types";

export default function Tab1CompanyIntel({ companyProfile }: { companyProfile: CompanyProfile | null }) {
  if (!companyProfile) return null;

  return (
    <div className="fTab fFadeIn">
      <div className="fHeroCard">
        <div className="fHeroGlow" aria-hidden="true" />
        <div className="fRelative">
          <h2 className="fHeroTitle">Context &amp; Intelligence</h2>
          <p className="fHeroText">{companyProfile.product_description}</p>
        </div>
      </div>

      <div className="fIntelGrid">
        <div className="fCard fTintIndigo fIntelCard">
          <h3 className="fEyebrow fEyebrowIndigo">Target Audience</h3>
          <p className="fIntelText">{companyProfile.target_audience}</p>
        </div>

        <div className="fCard fTintEmerald fIntelCard">
          <h3 className="fEyebrow fEyebrowEmerald">Pricing Model</h3>
          <p className="fIntelText">{companyProfile.pricing_model}</p>
        </div>

        <div className="fCard fTintCyan fCollapseSpan fPainCard">
          <h3 className="fEyebrow fEyebrowCyan">Core Pain Points Solved</h3>
          <ul className="fPainList">
            {companyProfile.core_pain_points_solved.map((point, idx) => (
              <li key={idx} className="fPainItem">
                <svg className="fPainIcon" fill="none" viewBox="0 0 24 24" stroke="currentColor" aria-hidden="true">
                  <path
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    strokeWidth={2}
                    d="M8 12a4 4 0 108 0 4 4 0 00-8 0zm4 8c-4.418 0-8-3.582-8-8s3.582-8 8-8 8 3.582 8 8-3.582 8-8 8z"
                  />
                </svg>
                <span>{point}</span>
              </li>
            ))}
          </ul>
        </div>

        <div className="fCard fPlainCard">
          <h3 className="fEyebrow fEyebrowDim">Products &amp; Services</h3>
          <div className="fChipWrap">
            {companyProfile.list_of_products.map((product, idx) => (
              <span key={idx} className="fChip fChipBlue">
                {product}
              </span>
            ))}
          </div>
        </div>

        <div className="fCard fPlainCard">
          <h3 className="fEyebrow fEyebrowDim">Key Competitors</h3>
          <div className="fChipWrap">
            {companyProfile.key_competitors.map((competitor, idx) => (
              <span key={idx} className="fChip fChipRose">
                {competitor}
              </span>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
