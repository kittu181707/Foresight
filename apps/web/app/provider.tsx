"use client";
import { useEffect, useState } from "react";
import {
  AlertCircle,
  CheckCircle2,
  Cpu,
  RefreshCw,
  SlidersHorizontal,
} from "lucide-react";
import { StatusPill } from "./motion-ui";

const guidance = {
  Bedrock:
    "AWS credentials for Amazon Nova and Titan. OpenRouter stays available as the backup provider.",
  OpenRouter:
    "Server API key for cloud inference. Choose models for each task.",
  Compatible:
    "OpenAI-compatible chat endpoint and key. Adaption uses this path. If no embedding model is set, reaction grouping uses wording overlap.",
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
      <summary>
        <SlidersHorizontal aria-hidden />
        <span>AI settings</span>
      </summary>
      <div className="card fs-stack">
        {error ? (
          <div className="fs-callout" data-tone="rose" role="status">
            <AlertCircle size={16} aria-hidden />
            <span>API unavailable. Check the inference server connection.</span>
          </div>
        ) : !config ? (
          <div className="fs-row">
            <Cpu size={16} aria-hidden />
            <span className="hint">Reading settings…</span>
          </div>
        ) : (
          <>
            <div className="fs-between fs-wrap">
              <div className="fs-row">
                <Cpu size={16} aria-hidden />
                <h3>{config.provider}</h3>
              </div>
              <StatusPill
                tone={config.configured ? "positive" : "amber"}
                dot
                icon={
                  config.configured ? (
                    <CheckCircle2 aria-hidden />
                  ) : (
                    <AlertCircle aria-hidden />
                  )
                }
              >
                {config.configured ? "Configured" : "Setup needed"}
              </StatusPill>
            </div>
            <div className="fs-card-flat fs-stack">
              <div className="fs-between">
                <span className="meta">Simulation</span>
                <strong className="fs-truncate">
                  {config.market || "Unset"}
                </strong>
              </div>
              <div className="fs-between">
                <span className="meta">Analysis</span>
                <strong className="fs-truncate">
                  {config.analysis || "Unset"}
                </strong>
              </div>
              <div className="fs-between">
                <span className="meta">Embeddings</span>
                <strong className="fs-truncate">
                  {config.embedding || "wording"}
                </strong>
              </div>
              <div className="fs-between">
                <span className="meta">Concurrent calls</span>
                <strong className="fs-tabular">{config.parallel}</strong>
              </div>
            </div>
            <p className="hint">
              Only send information you can share with your AI provider.
            </p>
            {!config.configured && (
              <div className="fs-callout" data-tone="amber">
                <AlertCircle size={16} aria-hidden />
                <span>Check the provider configuration on the API server.</span>
              </div>
            )}
            {config.missing && (
              <section aria-label="Integration settings" className="fs-stack">
                <div className="fs-between">
                  <h3>Server integrations</h3>
                  <StatusPill tone="sky">Config only</StatusPill>
                </div>
                <p className="hint">
                  Configuration only. Credentials and connectivity have not been
                  verified.
                </p>
                {(Object.keys(guidance) as (keyof typeof guidance)[]).map(
                  (name) => {
                    const fields = config.missing?.[name];
                    return (
                      fields && (
                        <details key={name} className="fs-card-flat">
                          <summary className="fs-between">
                            <span>{name}</span>
                            <StatusPill
                              tone={fields.length ? "amber" : "positive"}
                              dot
                            >
                              {fields.length ? "Setup needed" : "Configured"}
                            </StatusPill>
                          </summary>
                          <p>{guidance[name]}</p>
                          {fields.length > 0 && (
                            <p className="hint">
                              Set or correct {fields.join(", ")} on the API
                              server, then restart it.
                            </p>
                          )}
                        </details>
                      )
                    );
                  },
                )}
                <p className="hint">
                  GA4 and PostHog are optional. You can also import aggregate
                  counts by CSV.
                </p>
              </section>
            )}
          </>
        )}
        {(config || error) && (
          <div className="fs-row">
            <button
              type="button"
              className="secondary fs-btn-sm"
              onClick={() => {
                set(undefined);
                fail(false);
                refresh((n) => n + 1);
              }}
            >
              <RefreshCw aria-hidden />
              Refresh settings
            </button>
          </div>
        )}
      </div>
    </details>
  );
}
