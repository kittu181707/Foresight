import { useEffect, useState } from "react";
type Config = {
  provider: string;
  market: string;
  analysis: string;
  embedding: string;
  configured: boolean;
  access: boolean;
  parallel: number;
};
export default function Provider() {
  const [config, set] = useState<Config>(),
    [error, fail] = useState(false),
    [code, change] = useState(""),
    [saved, save] = useState(false);
  useEffect(() => {
    fetch("/api/inference", { cache: "no-store" })
      .then((r) => {
        if (!r.ok) throw Error();
        return r.json();
      })
      .then(set)
      .catch(() => fail(true));
    save(!!sessionStorage.getItem("foresight-access"));
  }, []);
  return (
    <details className="provider">
      <summary>AI settings</summary>
      <div className="card">
        {error ? (
          "API unavailable"
        ) : !config ? (
          "Reading settings…"
        ) : (
          <>
            <h3>
              {config.provider} ·{" "}
              {config.configured ? "Configured" : "Setup needed"}
            </h3>
            <p>
              Simulation · {config.market || "Unset"}
              <br />
              Analysis · {config.analysis || "Unset"}
              <br />
              Embeddings · {config.embedding || "Unset"}
              <br />
              Concurrent calls · {config.parallel}
            </p>
            {config.provider !== "ollama" && (
              <p>
                Cloud calls use server credits. Only send information you can
                share with your AI provider.
              </p>
            )}
            {!config.configured && (
              <p>Check the provider configuration on the API server.</p>
            )}
            {config.access && (
              <>
                <label>
                  Server access code
                  <input
                    type="password"
                    value={code}
                    autoComplete="off"
                    onChange={(e) => change(e.target.value)}
                  />
                </label>
                <button
                  className="secondary"
                  disabled={!code}
                  onClick={() => {
                    sessionStorage.setItem("foresight-access", code);
                    save(true);
                    change("");
                  }}
                >
                  Save for this tab
                </button>
                {saved && (
                  <button
                    onClick={() => {
                      sessionStorage.removeItem("foresight-access");
                      save(false);
                    }}
                  >
                    Forget saved code
                  </button>
                )}
              </>
            )}
          </>
        )}
      </div>
    </details>
  );
}
