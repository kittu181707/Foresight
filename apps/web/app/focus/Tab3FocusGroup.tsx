import { AlertTriangle, CircleDollarSign, MapPin, User } from "lucide-react";
import type { Persona, PersonaArchetype } from "./types";
import { ARCHETYPE_COLORS, archetypeColor, formatMoney } from "./format";
import { ArchetypeDonut } from "./charts";

export default function Tab3FocusGroup({
  archetypes,
  personas,
}: {
  archetypes: PersonaArchetype[];
  personas: Persona[];
}) {
  if (!archetypes.length || !personas.length) {
    return <div className="fTabEmpty">Loading focus group...</div>;
  }

  return (
    <div className="fTab fTabWide fFadeIn">
      <div className="fCard fArchetypeCard">
        <div className="fSectionIntro">
          <h2 className="fSectionTitle">Market Archetypes Explained</h2>
          <p className="fSectionText">
            Instead of testing your idea on random users, we mathematically grouped your target
            market into specific <strong>Archetypes</strong> based on real-world demographics. The
            percentages below represent exactly how much of your total user base each group makes
            up, ensuring our simulation remains statistically accurate to reality.
          </p>
        </div>

        <div className="fArchetypeLayout">
          <div className="fDonutColumn">
            <ArchetypeDonut archetypes={archetypes} totalPersonas={personas.length} />
          </div>

          <div className="fLegendGrid">
            {archetypes.map((arch, idx) => {
              const color = ARCHETYPE_COLORS[idx % ARCHETYPE_COLORS.length];
              return (
                <div key={idx} className="fLegendItem">
                  <div className="fLegendName">
                    <span
                      className="fDot"
                      style={{ background: color, boxShadow: `0 0 8px ${color}` }}
                    />
                    <span>{arch.archetype_name}</span>
                  </div>
                  <span className="fLegendWeight">{arch.weight_percentage}%</span>
                </div>
              );
            })}
          </div>
        </div>
      </div>

      <div>
        <div className="fDossierHead">
          <h3 className="fSectionTitle">
            <span className="fEmoji" aria-hidden="true">
              🪪
            </span>{" "}
            AI Participant Dossiers
          </h3>
          <p className="fSectionText">
            These are the individually simulated volunteers drawn from the archetypes above. They
            are the exact agents who will provide direct, unbiased feedback on the changes you
            proposed.
          </p>
        </div>

        <div className="fDossierGrid">
          {personas.slice(0, 6).map((persona) => {
            const cardColor = archetypeColor(archetypes, persona.archetype_name);
            const friction = persona.core_pain_points?.[0] || "Not specified";
            return (
              <div
                key={persona.persona_id}
                className="fDossier"
                style={{
                  backgroundColor: `${cardColor}15`,
                  borderColor: `${cardColor}40`,
                  borderWidth: "1px",
                  borderStyle: "solid",
                  boxShadow: `inset 0 0 20px ${cardColor}10, 0 4px 15px rgba(0,0,0,0.2)`,
                }}
              >
                <div className="fDossierBody">
                  <div className="fDossierTop">
                    <div>
                      <h4 className="fDossierName">{persona.name}</h4>
                      <span className="fDossierId">
                        ID: {String(persona.persona_id || "").split("-")[0]}
                      </span>
                    </div>
                  </div>

                  <div className="fDossierMeta">
                    <span className="fDossierMetaItem">
                      <User size={14} style={{ color: cardColor }} aria-hidden="true" />
                      {persona.age} yrs
                    </span>
                    <span className="fDossierMetaItem">
                      <MapPin size={14} style={{ color: cardColor }} aria-hidden="true" />
                      {persona.location}
                    </span>
                    <span className="fDossierMetaItem">
                      <CircleDollarSign size={14} style={{ color: cardColor }} aria-hidden="true" />
                      {formatMoney(persona.income)}
                    </span>
                  </div>

                  <div className="fDossierTags">
                    <div className="fDossierTagRow">
                      <span className="fDossierTagLabel">Profile</span>
                      <span className="fTagPill">{persona.archetype_name}</span>
                    </div>
                    <div className="fDossierTagRow">
                      <span className="fDossierTagLabel">Status</span>
                      <span className="fTagPill">{persona.customer_status}</span>
                    </div>
                  </div>

                  <div className="fDossierFriction">
                    <p className="fFrictionLabel">
                      <AlertTriangle size={12} aria-hidden="true" />
                      Core Friction
                    </p>
                    <p className="fFrictionText" title={friction}>
                      &quot;{friction}&quot;
                    </p>
                  </div>
                </div>
              </div>
            );
          })}
        </div>

        {personas.length > 6 && (
          <div className="fMorePersonas">
            <span className="fMorePill">
              + {personas.length - 6} additional personas actively simulated in the background.
            </span>
          </div>
        )}
      </div>
    </div>
  );
}
