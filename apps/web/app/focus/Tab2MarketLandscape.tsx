import { Zap } from "lucide-react";
import type { BaselineContext, DemographicMap } from "./types";
import { extractNumber } from "./format";
import { BaselineRing } from "./charts";

export default function Tab2MarketLandscape({
  demographicMap,
  baseline,
}: {
  demographicMap: DemographicMap | null;
  baseline: BaselineContext | null;
}) {
  if (!demographicMap || !baseline) {
    return <div className="fTabEmpty">Loading market data...</div>;
  }

  const churnNum = extractNumber(baseline.current_estimated_churn, 5);
  const npsNum = extractNumber(baseline.current_estimated_nps, 40);
  const npsRingPct = npsNum > 0 ? npsNum : 50;

  return (
    <div className="fTab fFadeIn">
      <div className="fMarketTop">
        <div className="fCard fTintRose fMarketMetric">
          <div className="fMarketBlob fMarketBlobRose" aria-hidden="true" />
          <div className="fMarketMetricRow">
            <BaselineRing
              pct={churnNum}
              color="#F43F5E"
              track="#2D1215"
              label={`${churnNum}%`}
              textColor="#FFF1F2"
            />
            <div>
              <h3 className="fEyebrow fEyebrowRose fGlowRose">Estimated Annual Churn</h3>
              <p className="fMarketValueRose">{baseline.current_estimated_churn}</p>
            </div>
          </div>
          <div className="fMeaning fMeaningRose">
            <p>
              <strong>What this means:</strong> Churn represents the percentage of your customer
              base expected to cancel or leave over the next year. A lower number is better.
            </p>
          </div>
        </div>

        <div className="fCard fTintEmerald fMarketMetric">
          <div className="fMarketBlob fMarketBlobEmerald" aria-hidden="true" />
          <div className="fMarketMetricRow">
            <BaselineRing
              pct={npsRingPct}
              color="#34D399"
              track="#022C22"
              label={`+${npsNum}`}
              textColor="#ECFDF5"
            />
            <div>
              <h3 className="fEyebrow fEyebrowEmerald fGlowEmerald">Estimated Current NPS</h3>
              <p className="fMarketValueEmerald">{baseline.current_estimated_nps}</p>
            </div>
          </div>
          <div className="fMeaning fMeaningEmerald">
            <p>
              <strong>What this means:</strong> Net Promoter Score (NPS) measures overall customer
              satisfaction and loyalty. Scores range from -100 to +100. Higher scores mean
              customers actively recommend your product.
            </p>
          </div>
        </div>
      </div>

      <div className="fCard fTintAmber fTicker">
        <div className="fTickerIcon">
          <Zap size={20} aria-hidden="true" />
        </div>
        <div>
          <h3 className="fEyebrow fEyebrowAmber">Recent Market Moves</h3>
          <p className="fTickerText">{baseline.recent_market_moves}</p>
        </div>
      </div>

      <div className="fMarketBottom">
        <div className="fCard fTintViolet fMarketDeepCard">
          <h3 className="fEyebrow fEyebrowViolet fGlowViolet">Behavioral Segments</h3>
          <ul className="fSegList">
            {demographicMap.behavioral_segments.map((segment, idx) => (
              <li key={idx} className="fSegItem">
                <span className="fSegBullet" aria-hidden="true" />
                <span>{segment}</span>
              </li>
            ))}
          </ul>
        </div>

        <div className="fMarketColumn">
          <div className="fCard fTintCyan fMarketDeepCard fGrowCard">
            <h3 className="fEyebrow fEyebrowCyan fGlowCyan">Price Sensitivity</h3>
            <p className="fSoftText">{demographicMap.price_sensitivity}</p>
          </div>

          <div className="fCard fPlainCard fMarketDeepCard fGrowCard">
            <h3 className="fEyebrow fEyebrowMuted">Geographic Trends</h3>
            <p className="fBodyText">{demographicMap.geographic_trends}</p>
          </div>
        </div>
      </div>
    </div>
  );
}
