import { useEffect, useState } from "react";
const guidance = {
  OpenRouter:
    "Server API key for cloud inference. Choose models for each task.",
  SEC: "Contact email sent with US company filing requests.",
  GA4: "Numeric property ID and current read-only OAuth token. Register the experiment dimensions before collecting events.",
  PostHog:
    "Numeric project ID and personal API key with query access. Select the us or eu region.",
};
type Config = {
  missing?: Partial<Record<keyof typeof guidance, string[]>>;
  requiresAccess?: boolean;
  privateDemo?: boolean;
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
  const [revision, refresh] = useState(0);
  useEffect(() => {
    const controller = new AbortController();
    fetch("/api/inference", { cache: "no-store", signal: controller.signal })
      .then((r) => {
        if (!r.ok) throw Error();
        return r.json();
      })
      .then((data) => {
        if (!controller.signal.aborted) set(data);
      })
      .catch(() => {
        if (!controller.signal.aborted) fail(true);
      });
    save(!!sessionStorage.getItem("foresight-access"));
    return () => controller.abort();
  }, [revision]);
  return (
    <details className="provider">
      <summary>
        {config?.privateDemo && !saved ? "Enter demo code" : "AI settings"}
      </summary>
      <div
        className="card"
        style={{ maxHeight: "calc(100dvh - 90px)", overflowY: "auto" }}
      >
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
            {config.requiresAccess && (
              <p className="caution">
                Set FORESIGHT_ACCESS_CODE on the API server before using hosted
                analytics or cloud inference.
              </p>
            )}
            {config.access && (
              <>
                {config.privateDemo && (
                  <p>
                    Enter your invitation code to create or change a project.
                    Keep this tab open while you work.
                  </p>
                )}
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
            {config.missing && (
              <section aria-label="Integration settings">
                <h3>Server integrations</h3>
                <p>
                  Configuration only. Credentials and connectivity have not been
                  verified.
                </p>
                {(Object.keys(guidance) as (keyof typeof guidance)[]).map(
                  (name) => {
                    const fields = config.missing?.[name];
                    return (
                      fields && (
                        <details key={name} style={{ paddingBlock: 5 }}>
                          <summary>
                            {name} ·{" "}
                            {fields.length ? "Setup needed" : "Configured"}
                          </summary>
                          <p>{guidance[name]}</p>
                          {fields.length > 0 && (
                            <p>
                              Set or correct {fields.join(", ")} on the API
                              server, then restart it.
                            </p>
                          )}
                        </details>
                      )
                    );
                  },
                )}
                <p>
                  GA4 and PostHog are optional. You can also import aggregate
                  counts by CSV.
                </p>
              </section>
            )}
          </>
        )}
        {(config || error) && (
          <button
            type="button"
            className="secondary"
            onClick={() => {
              set(undefined);
              fail(false);
              refresh((n) => n + 1);
            }}
          >
            Refresh settings
          </button>
        )}
      </div>
    </details>
  );
}
