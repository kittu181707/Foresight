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
  const setBYOKKeys = useMarketMirrorStore((s) => s.setBYOKKeys);

  const [gKey, setGKey] = useState(geminiKey);
  const [qKey, setQKey] = useState(groqKey);

  if (!open) return null;

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    setBYOKKeys(gKey, qKey);
    onClose();
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4 backdrop-blur-xs">
      <form
        onSubmit={handleSave}
        className="w-full max-w-md space-y-4 rounded-2xl border border-slate-800 bg-slate-950 p-6"
      >
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2 text-sm font-semibold text-white">
            <KeyRound className="h-4 w-4 text-indigo-400" />
            Bring Your Own Keys (Session Memory Only)
          </div>
          <button type="button" onClick={onClose} className="rounded p-1 text-slate-400 hover:bg-slate-800">
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="flex items-start gap-2 rounded-lg border border-emerald-500/30 bg-emerald-500/10 p-3 text-[11px] text-emerald-200">
          <Shield className="mt-0.5 h-4 w-4 shrink-0 text-emerald-400" />
          <span>
            Keys are kept in React memory only (never saved to localStorage, SQLite, or logs) and sent per request over HTTPS headers. Provide both keys to unlock the higher BYOK rate-limit tier.
          </span>
        </div>

        <div>
          <label className="mb-1 block text-xs font-medium text-slate-300">Gemini API Key (Research & Strategy)</label>
          <input
            type="password"
            value={gKey}
            onChange={(e) => setGKey(e.target.value)}
            placeholder="AIza..."
            className="w-full rounded-lg border border-slate-700 bg-slate-900 px-3 py-2 text-xs text-white"
          />
        </div>

        <div>
          <label className="mb-1 block text-xs font-medium text-slate-300">Groq API Key (Fast Panel Batches)</label>
          <input
            type="password"
            value={qKey}
            onChange={(e) => setQKey(e.target.value)}
            placeholder="gsk_..."
            className="w-full rounded-lg border border-slate-700 bg-slate-900 px-3 py-2 text-xs text-white"
          />
        </div>

        <div className="flex justify-end gap-2 pt-2">
          <button
            type="button"
            onClick={() => {
              setGKey("");
              setQKey("");
              setBYOKKeys("", "");
              onClose();
            }}
            className="rounded-lg border border-slate-700 px-3 py-1.5 text-xs text-slate-300 hover:bg-slate-900"
          >
            Clear
          </button>
          <button
            type="submit"
            className="rounded-lg bg-indigo-600 px-4 py-1.5 text-xs font-semibold text-white hover:bg-indigo-500"
          >
            Save to Memory
          </button>
        </div>
      </form>
    </div>
  );
}
