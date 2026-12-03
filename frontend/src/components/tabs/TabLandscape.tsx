import { Building2, Compass, Shield, Users } from "lucide-react";
import { useMarketMirrorStore } from "../../store/useMarketMirrorStore";

export function TabLandscape() {
  const archetypes = useMarketMirrorStore((s) => s.archetypes);
  const personas = useMarketMirrorStore((s) => s.personas);
  const profile = useMarketMirrorStore((s) => s.companyProfile);

  const customerArchetypes = archetypes.filter((a) => a.panel_type === "customer");
  const investorArchetypes = archetypes.filter((a) => a.panel_type === "investor");

  return (
    <div className="space-y-6">
      <div className="finova-card flex flex-wrap items-center justify-between gap-3 rounded-2xl px-5 py-4 text-xs text-zinc-300">
        <div className="flex items-center gap-2">
          <Compass className="h-4 w-4 text-zinc-200" />
          <span>
            <strong className="text-white">Blind Persona Landscape:</strong> Archetypes generated independently before seeing the proposed decision to reduce confirmation bias.
          </span>
        </div>
        <span className="font-mono text-[11px] text-zinc-400">
          {archetypes.length} archetypes · {personas.length} personas
        </span>
      </div>

      {/* Archetype Split Grid */}
      {archetypes.length === 0 ? (
        <div className="finova-card rounded-2xl p-8 text-center text-xs text-zinc-500">
          Market landscape archetypes will appear once PersonaArchitect completes.
        </div>
      ) : (
        <div className="grid gap-4 lg:grid-cols-2">
          {[
            { title: "Main Street — Customer Archetypes", icon: Users, items: customerArchetypes },
            { title: "Wall Street — Investor Archetypes", icon: Building2, items: investorArchetypes },
          ].map(({ title, icon: Icon, items }) => (
            <div key={title} className="finova-card space-y-3 rounded-2xl p-5">
              <div className="flex items-center justify-between border-b border-white/10 pb-3">
                <div className="flex items-center gap-2 text-sm font-semibold text-white">
                  <Icon className="h-4 w-4 text-zinc-300" />
                  {title}
                </div>
                <span className="font-mono text-[11px] text-zinc-500">{items.length} segments</span>
              </div>

              {items.length === 0 ? (
                <p className="text-xs text-zinc-500">Not active in current simulation lens.</p>
              ) : (
                <div className="space-y-3">
                  {items.map((a) => (
                    <div key={`${a.panel_type}-${a.archetype_name}`} className="rounded-xl border border-white/10 bg-black p-4">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-sm font-semibold text-white">{a.archetype_name}</span>
                        <span className="font-mono text-xs font-semibold text-zinc-200">{a.share_pct}%</span>
                      </div>
                      <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-zinc-900">
                        <div
                          className="h-full rounded-full bg-white"
                          style={{ width: `${Math.min(100, Math.max(4, a.share_pct))}%` }}
                        />
                      </div>
                      <p className="mt-2 text-xs leading-relaxed text-zinc-400">{a.description}</p>
                      <div className="mt-2.5 flex flex-wrap gap-1.5 text-[10px]">
                        <span className="rounded-full border border-white/15 px-2 py-0.5 font-mono text-zinc-300">
                          price_sens: {a.price_sensitivity}
                        </span>
                        <span className="rounded-full border border-white/15 px-2 py-0.5 font-mono text-zinc-300">
                          risk: {a.risk_tolerance}
                        </span>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          ))}
        </div>
      )}

      {/* Target Segments & Competitive Positioning */}
      {profile && (profile.target_segments.length > 0 || profile.competitors.length > 0) && (
        <div className="grid gap-4 md:grid-cols-2">
          <div className="finova-card rounded-2xl p-5">
            <div className="mb-3 flex items-center gap-2 text-xs font-semibold tracking-wider text-zinc-400 uppercase">
              <Users className="h-3.5 w-3.5" />
              Core Target Segments
            </div>
            <div className="flex flex-wrap gap-2">
              {profile.target_segments.map((seg) => (
                <span key={seg} className="rounded-full border border-white/15 bg-black px-3 py-1 text-xs text-zinc-200">
                  {seg}
                </span>
              ))}
            </div>
          </div>

          <div className="finova-card rounded-2xl p-5">
            <div className="mb-3 flex items-center gap-2 text-xs font-semibold tracking-wider text-zinc-400 uppercase">
              <Shield className="h-3.5 w-3.5" />
              Competitive Alternatives Considered
            </div>
            <div className="flex flex-wrap gap-2">
              {profile.competitors.map((comp) => (
                <span key={comp} className="rounded-full border border-white/15 bg-black px-3 py-1 text-xs text-zinc-200">
                  {comp}
                </span>
              ))}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
