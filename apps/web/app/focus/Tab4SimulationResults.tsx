"use client";

import { useEffect, useMemo, useState, type CSSProperties } from "react";
import { ChevronLeft, ChevronRight } from "lucide-react";
import type { PersonaArchetype, SimulatedReaction } from "./types";
import {
  archetypeColor,
  behaviorLabel,
  buildBehavioralStats,
  buildSentimentStats,
  filterReactions,
  normalizeSentiment,
} from "./format";

const SENTIMENT_KEYS = ["positive", "mixed", "neutral", "negative"] as const;
const SENTIMENT_LABELS: Record<string, string> = {
  positive: "Positive",
  mixed: "Mixed",
  neutral: "Neutral",
  negative: "Negative",
};

export default function Tab4SimulationResults({
  reactions,
  archetypes,
}: {
  reactions: SimulatedReaction[];
  archetypes: PersonaArchetype[];
}) {
  const [activeFilter, setActiveFilter] = useState<string>("all");
  const [currentIndex, setCurrentIndex] = useState(0);

  const sentimentStats = useMemo(() => buildSentimentStats(reactions), [reactions]);
  const behavioralStats = useMemo(() => buildBehavioralStats(reactions), [reactions]);
  const filteredReactions = useMemo(
    () => filterReactions(reactions, activeFilter),
    [reactions, activeFilter],
  );

  useEffect(() => {
    setCurrentIndex(0);
  }, [activeFilter]);

  useEffect(() => {
    if (currentIndex > Math.max(0, filteredReactions.length - 1)) setCurrentIndex(0);
  }, [filteredReactions.length, currentIndex]);

  if (!reactions || reactions.length === 0) {
    return <div className="fTabEmpty">Loading simulation results...</div>;
  }

  const handleNext = () => {
    if (currentIndex < filteredReactions.length - 1) setCurrentIndex((idx) => idx + 1);
  };
  const handlePrev = () => {
    if (currentIndex > 0) setCurrentIndex((idx) => idx - 1);
  };

  const cardPosition = (index: number): CSSProperties => {
    if (index === currentIndex) {
      return {
        left: "50%",
        transform: "translateX(-50%) scale(1)",
        opacity: 1,
        zIndex: 30,
        pointerEvents: "auto",
        filter: "none",
      };
    }
    if (index === currentIndex - 1) {
      return {
        left: "15%",
        transform: "translateX(-50%) scale(0.9)",
        opacity: 0.4,
        zIndex: 20,
        pointerEvents: "auto",
        filter: "blur(1px)",
        cursor: "pointer",
      };
    }
    if (index === currentIndex + 1) {
      return {
        left: "85%",
        transform: "translateX(-50%) scale(0.9)",
        opacity: 0.4,
        zIndex: 20,
        pointerEvents: "auto",
        filter: "blur(1px)",
        cursor: "pointer",
      };
    }
    if (index < currentIndex - 1) {
      return {
        left: "-20%",
        transform: "translateX(-50%) scale(0.75)",
        opacity: 0,
        zIndex: 0,
        pointerEvents: "none",
        filter: "none",
      };
    }
    return {
      left: "120%",
      transform: "translateX(-50%) scale(0.75)",
      opacity: 0,
      zIndex: 0,
      pointerEvents: "none",
      filter: "none",
    };
  };

  return (
    <div className="fTab fTabWide fResultsTab fFadeIn">
      {/* Zone 1: The Macro Pulse */}
      <div className="fCard fPulseCard">
        <div className="fPulseHead">
          <div>
            <h2 className="fSectionTitle">Market Pulse</h2>
            <p className="fSectionText fMt1">High-level emotional response to your proposed scenario.</p>
          </div>
        </div>

        <div className="fPulseBar" role="img" aria-label="Sentiment distribution across simulated personas">
          {SENTIMENT_KEYS.map((key) => {
            const stat = sentimentStats[key];
            if (stat.pct <= 0) return null;
            return (
              <div
                key={key}
                className={`fPulseSeg fPulse-${key}`}
                style={{ width: `${stat.pct}%` }}
                title={`${stat.count} ${SENTIMENT_LABELS[key]}`}
              >
                <span className="fPulseSegHover" />
              </div>
            );
          })}
        </div>

        <div className="fPulseLegend">
          {SENTIMENT_KEYS.map((key) => (
            <div key={key} className="fPulseLegendItem">
              <span className={`fDot fDotLg fPulseDot-${key}`} />
              <span>
                {SENTIMENT_LABELS[key]} ({sentimentStats[key].pct.toFixed(0)}%)
              </span>
            </div>
          ))}
        </div>
      </div>

      {/* Zone 2: The Behavioral Shift */}
      <div className="fBehaviorGrid">
        <div className="fCard fTintEmerald fBehaviorCard">
          <div className="fCardBlob fCardBlobEmerald" aria-hidden="true" />
          <h3 className="fEyebrow fEyebrowEmerald fBehaviorLabel">Predicted Growth</h3>
          <div className="fBehaviorCount">
            <span className="fBehaviorNumber fBehaviorNumberEmerald">{behavioralStats.growth}</span>
            <span className="fBehaviorUnit fBehaviorUnitEmerald">Personas</span>
          </div>
          <p className="fBehaviorText fBehaviorTextEmerald">
            Will adopt the product or significantly increase engagement.
          </p>
        </div>

        <div className="fCard fTintBlue fBehaviorCard">
          <div className="fCardBlob fCardBlobBlue" aria-hidden="true" />
          <h3 className="fEyebrow fEyebrowBlue fBehaviorLabel">Status Quo</h3>
          <div className="fBehaviorCount">
            <span className="fBehaviorNumber fBehaviorNumberBlue">{behavioralStats.stable}</span>
            <span className="fBehaviorUnit fBehaviorUnitBlue">Personas</span>
          </div>
          <p className="fBehaviorText fBehaviorTextBlue">
            Will maintain their current usage levels despite the change.
          </p>
        </div>

        <div className="fCard fTintRose fBehaviorCard">
          <div className="fCardBlob fCardBlobRose" aria-hidden="true" />
          <h3 className="fEyebrow fEyebrowRose fBehaviorLabel">Flight Risk</h3>
          <div className="fBehaviorCount">
            <span className="fBehaviorNumber fBehaviorNumberRose">{behavioralStats.flight}</span>
            <span className="fBehaviorUnit fBehaviorUnitRose">Personas</span>
          </div>
          <p className="fBehaviorText fBehaviorTextRose">
            Highly likely to cancel or severely decrease engagement.
          </p>
        </div>
      </div>

      <hr className="fRule" />

      {/* Zone 3: Voice of the Market */}
      <div>
        <div className="fFeedbackHead">
          <h2 className="fSectionTitle">Direct Feedback Log</h2>

          <div className="fFilterBar" role="tablist" aria-label="Filter reactions by sentiment">
            {[{ key: "all", label: "All" }, ...SENTIMENT_KEYS.map((key) => ({ key, label: SENTIMENT_LABELS[key] }))].map(
              (item) => (
                <button
                  key={item.key}
                  type="button"
                  role="tab"
                  aria-selected={activeFilter === item.key}
                  onClick={() => setActiveFilter(item.key)}
                  className={`fFilterBtn ${activeFilter === item.key ? `fFilterActive fFilterActive-${item.key}` : ""}`}
                >
                  {item.label}
                </button>
              ),
            )}
          </div>
        </div>

        <div className="fCoverflow">
          {filteredReactions.length === 0 ? (
            <div className="fCoverflowEmpty">No reactions match the selected filter.</div>
          ) : (
            filteredReactions.map((item, index) => {
              const sentimentKey = normalizeSentiment(item.reaction.sentiment);
              const dotClass = `fPulseDot-${sentimentKey in SENTIMENT_LABELS ? sentimentKey : "neutral"}`;
              const color = archetypeColor(archetypes, item.persona.archetype_name);
              const isActive = index === currentIndex;
              const score = Number(item.reaction.sentiment_score ?? 0);
              const wtp = item.reaction.willingness_to_pay;
              return (
                <div
                  key={`${item.persona.persona_id}-${index}`}
                  className={`fReactionCard fReactionBorder-${sentimentKey in SENTIMENT_LABELS ? sentimentKey : "neutral"} ${
                    isActive ? "fReactionActive" : ""
                  }`}
                  style={cardPosition(index)}
                  aria-hidden={!isActive && Math.abs(index - currentIndex) > 1}
                  onClick={() => {
                    if (index === currentIndex - 1) handlePrev();
                    if (index === currentIndex + 1) handleNext();
                  }}
                >
                  <div className="fReactionTop">
                    <div>
                      <h4 className="fReactionName">{item.persona.name}</h4>
                      <div className="fReactionArchetype">
                        <span
                          className="fDot fDotXs"
                          style={{ background: color, boxShadow: `0 0 6px ${color}` }}
                        />
                        <span>{item.persona.archetype_name}</span>
                      </div>
                    </div>
                    <span
                      className={`fDot fDotLg fReactionDot ${dotClass}`}
                      title={`Sentiment: ${item.reaction.sentiment}`}
                    />
                  </div>

                  <div className="fReactionChips">
                    <div className="fMetricChip">
                      <span className="fMetricChipLabel">Sentiment Score</span>
                      <span
                        className={`fMetricChipVal fMono ${
                          score > 0 ? "fTextEmerald" : score < 0 ? "fTextRose" : "fTextAmber"
                        }`}
                      >
                        {score > 0 ? "+" : ""}
                        {item.reaction.sentiment_score}
                      </span>
                    </div>
                    <div className="fMetricChip">
                      <span className="fMetricChipLabel">Action</span>
                      <span className="fMetricChipVal fCapitalize">
                        {behaviorLabel(item.reaction.behavioral_prediction)}
                      </span>
                    </div>
                    <div className="fMetricChip">
                      <span className="fMetricChipLabel">Willing To Pay</span>
                      <span className="fMetricChipVal fMono">
                        {wtp === null || wtp === undefined ? "N/A" : `$${wtp}`}
                      </span>
                    </div>
                    <div className="fMetricChip">
                      <span className="fMetricChipLabel">NPS</span>
                      <span className="fMetricChipVal fMono">
                        {item.reaction.likelihood_to_recommend}/10
                      </span>
                    </div>
                  </div>

                  <div className="fQuoteBox fReactionQuote fHideScroll">
                    <span className="fQuoteMark" aria-hidden="true">
                      &quot;
                    </span>
                    <p className="fQuoteText">{item.reaction.reasoning}</p>
                  </div>

                  <div className="fConcernBox">
                    <p className="fConcernLabel">Key Concern</p>
                    <p className="fConcernText fClamp2">{item.reaction.key_concern}</p>
                  </div>
                </div>
              );
            })
          )}

          <button
            type="button"
            onClick={handlePrev}
            disabled={currentIndex === 0 || filteredReactions.length === 0}
            aria-label="Previous reaction"
            className={`fCoverflowArrow fCoverflowPrev ${
              currentIndex === 0 || filteredReactions.length === 0 ? "fArrowHidden" : ""
            }`}
          >
            <ChevronLeft size={20} aria-hidden="true" />
          </button>
          <button
            type="button"
            onClick={handleNext}
            disabled={
              currentIndex === filteredReactions.length - 1 || filteredReactions.length === 0
            }
            aria-label="Next reaction"
            className={`fCoverflowArrow fCoverflowNext ${
              currentIndex === filteredReactions.length - 1 || filteredReactions.length === 0
                ? "fArrowHidden"
                : ""
            }`}
          >
            <ChevronRight size={20} aria-hidden="true" />
          </button>
        </div>

        {filteredReactions.length > 0 && (
          <div className="fDotsRow fDotWrap" role="tablist" aria-label="Select reaction">
            {filteredReactions.map((_, idx) => (
              <button
                key={idx}
                type="button"
                aria-label={`Reaction ${idx + 1}`}
                aria-current={idx === currentIndex}
                onClick={() => setCurrentIndex(idx)}
                className={`fPageDot ${idx === currentIndex ? "fPageDotActive" : ""}`}
              />
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
