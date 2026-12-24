import { useEffect, useState } from "react";
const guidance = {
  Bedrock:
    "AWS credentials for Amazon Nova and Titan. OpenRouter stays available as the backup provider.",
  OpenRouter:
    "Server API key for cloud inference. Choose models for each task.",
  Compatible:
    "OpenAI-compatible chat endpoint and key. Embeddings can use a separate URL.",
  Ollama: "Local Ollama models. No cloud key is required.",
  SEC: "Contact email sent with US company filing requests.",
  GA4: "Numeric property ID and current read-only OAuth token. Register the experiment dimensions before collecting events.",
  PostHog:
    "Numeric project ID and personal API key with query access. Select the us or eu region.",
};
type Config = {
  missing?: Partial<Record<keyof typeof guidance, string[]>>;
  provider: string;
  market: string;
  analysis: string;
  embedding: string;
  configured: boolean;
  parallel: number;
};
export default function Provider() {
  const [config, set] = useState<Config>(),
    [error, fail] = useState(false);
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
    return () => controller.abort();
  }, [revision]);
  return (
    <details className="provider">
      <summary>AI settings</summary>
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
                Only send information you can share with your AI provider.
              </p>
            )}
            {!config.configured && (
              <p>Check the provider configuration on the API server.</p>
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
