import { useState } from "react";
import { KeyRound, Shield, X } from "lucide-react";
import { useMarketMirrorStore } from "../store/useMarketMirrorStore";

interface BYOKModalProps {
  open: boolean;
  onClose: () => void;
}

export function BYOKModal({ open, onClose }: BYOKModalProps) {
  const geminiKey = useMarketMirrorStore((s) => s.geminiKey);
  const groqKey = useMarketMirrorStore((s) => s.groqKey);
  const compatKey = useMarketMirrorStore((s) => s.compatKey);
  const setBYOKKeys = useMarketMirrorStore((s) => s.setBYOKKeys);

  const [gKey, setGKey] = useState(geminiKey);
  const [qKey, setQKey] = useState(groqKey);
  const [cKey, setCKey] = useState(compatKey);

  if (!open) return null;

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    setBYOKKeys(gKey, qKey, cKey);
    onClose();
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4 backdrop-blur-sm">
      <form
        onSubmit={handleSave}
        className="finova-card w-full max-w-md space-y-4 rounded-2xl p-6 shadow-2xl"
      >
        <div className="flex items-center justify-between border-b border-white/10 pb-3">
          <div className="flex items-center gap-2 text-sm font-semibold text-white">
            <KeyRound className="h-4 w-4 text-zinc-300" />
            Bring Your Own Keys (Session Memory)
          </div>
          <button type="button" onClick={onClose} className="rounded-full p-1 text-zinc-400 hover:bg-white/10 hover:text-white">
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="flex items-start gap-2.5 rounded-xl border border-emerald-500/30 bg-emerald-500/10 p-3 text-[11px] text-emerald-200">
          <Shield className="mt-0.5 h-4 w-4 shrink-0 text-emerald-400" />
          <span>
            Keys stay in React memory only (never saved to localStorage, SQLite, or logs) and are sent per request over HTTPS headers. Provide both keys to unlock the higher BYOK rate-limit tier.
          </span>
        </div>

        <div>
          <label className="mb-1.5 block text-xs font-medium text-zinc-300">Gemini API Key (Research &amp; Strategy)</label>
          <input
            type="password"
            value={gKey}
            onChange={(e) => setGKey(e.target.value)}
            placeholder="AIza..."
            className="w-full rounded-xl border border-white/15 bg-black px-3.5 py-2 font-mono text-xs text-white placeholder:text-zinc-600 focus:border-white/40 focus:outline-none"
          />
        </div>

        <div>
          <label className="mb-1.5 block text-xs font-medium text-zinc-300">Groq API Key (Fast Panel Batches)</label>
          <input
            type="password"
            value={qKey}
            onChange={(e) => setQKey(e.target.value)}
            placeholder="gsk_..."
            className="w-full rounded-xl border border-white/15 bg-black px-3.5 py-2 font-mono text-xs text-white placeholder:text-zinc-600 focus:border-white/40 focus:outline-none"
          />
        </div>

        <div>
          <label className="mb-1.5 block text-xs font-medium text-zinc-300">OpenAI-Compatible API Key (Optional 3rd Failover)</label>
          <input
            type="password"
            value={cKey}
            onChange={(e) => setCKey(e.target.value)}
            placeholder="sk-..."
            className="w-full rounded-xl border border-white/15 bg-black px-3.5 py-2 font-mono text-xs text-white placeholder:text-zinc-600 focus:border-white/40 focus:outline-none"
          />
        </div>

        <div className="flex justify-end gap-2 pt-2">
          <button
            type="button"
            onClick={() => {
              setGKey("");
              setQKey("");
              setCKey("");
              setBYOKKeys("", "", "");
              onClose();
            }}
            className="rounded-full border border-white/15 px-4 py-1.5 text-xs text-zinc-300 hover:border-white/40"
          >
            Clear
          </button>
          <button
            type="submit"
            className="rounded-full bg-white px-5 py-1.5 text-xs font-semibold text-black hover:bg-zinc-200"
          >
            Save to Memory
          </button>
        </div>
      </form>
    </div>
  );
}
