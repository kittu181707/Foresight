"use client";
import { Discovery, Findings } from "./research";
import Market from "./market";
import Compare from "./compare";
import SimulationsModal from "./simulations-modal";
import { useEffect, useRef, useState } from "react";
import {
  ArrowLeft,
  ArrowRight,
  ArrowUpRight,
  Check,
  CheckCircle2,
  ClipboardCheck,
  Columns2,
  FileText,
  History,
  Link2,
  Pencil,
  Plus,
  Quote,
  Save,
  SlidersHorizontal,
  Telescope,
  Trash2,
  Upload,
  Users,
} from "lucide-react";
import {
  date,
  fieldNames,
  fields,
  request,
  type Fact,
  type Field,
  type Project,
  type Source,
} from "./model";
import { MiniMeter, StatusPill } from "./motion-ui";

type Props = {
  project: Project;
  update: (p: Project) => void;
  dirty: boolean;
  flag: (d: boolean) => void;
  busy: boolean;
  run: (s: string, f: () => Promise<void>) => Promise<void>;
  deleted: () => Promise<void>;
  onBack?: () => void;
};

type MarketBrief = {
  id: string;
  state: string;
  created: string;
};

const modes = [
  ["Brief", FileText],
  ["URL", Link2],
  ["File", Upload],
] as const;

type NavItem = readonly [string, string, typeof FileText];
type NavGroup = { readonly label: string; readonly items: readonly NavItem[] };

const navGroups: readonly NavGroup[] = [
  {
    label: "Simulate",
    items: [["market", "Market", Users]],
  },
  {
    label: "Understand",
    items: [["comparison", "Compare", Columns2]],
  },
  {
    label: "Validate",
    items: [
      ["research", "Research", Telescope],
      ["validation", "Validation", ClipboardCheck],
      ["evidence", "Evidence", FileText],
    ],
  },
];

const sections: readonly NavItem[] = navGroups.flatMap((g) => g.items);

function ProjectRail({
  project,
  onOpenHistory,
}: {
  project: Project;
  onOpenHistory: () => void;
}) {
  const [active, setActive] = useState<string>("market");
  const [latestRun, setLatestRun] = useState<MarketBrief | null>(null);
  const [runCount, setRunCount] = useState(0);

  useEffect(() => {
    let alive = true;
    request<MarketBrief[]>("/" + project.id + "/market")
      .then((rows) => {
        if (!alive) return;
        const sorted = [...rows].sort((a, b) =>
          b.created.localeCompare(a.created),
        );
        setRunCount(sorted.length);
        setLatestRun(sorted[0] ?? null);
      })
      .catch(() => {
        if (alive) {
          setRunCount(0);
          setLatestRun(null);
        }
      });
    return () => {
      alive = false;
    };
  }, [project.id, project.revision]);

  useEffect(() => {
    const locate = () => {
      let current: string = document.querySelector("#market + #comparison")
        ? "market"
        : "comparison";
      let nearest = -Infinity;
      const bottom =
        window.innerHeight + window.scrollY >=
        document.documentElement.scrollHeight - 2;
      for (const [id] of sections) {
        const el = document.getElementById(id);
        if (el) {
          const top = el.getBoundingClientRect().top;
          if ((bottom || top <= 104) && top >= nearest) {
            nearest = top;
            current = id;
          }
        }
      }
      setActive(current);
    };
    const observer = new ResizeObserver(locate);
    observer.observe(document.body);
    window.addEventListener("scroll", locate, { passive: true });
    locate();
    return () => {
      observer.disconnect();
      window.removeEventListener("scroll", locate);
    };
  }, []);

  return (
    <aside className="rail">
      <nav className="studioNav" aria-label="Decision sections">
        {navGroups.map((group) => (
          <div key={group.label} className="fs-sidebar-group">
            <span className="fs-sidebar-label">{group.label}</span>
            {group.items.map(([id, title, Icon]) => (
              <a
                key={id}
                href={"#" + id}
                aria-current={active === id ? "location" : undefined}
                onClick={(event) => {
                  if (!["research", "validation", "evidence"].includes(id))
                    return;
                  event.preventDefault();
                  const drawer = document.querySelector<HTMLDetailsElement>(
                    ".evidenceDrawer",
                  );
                  if (drawer) drawer.open = true;
                  if (id === "validation") {
                    const lab = document.getElementById(
                      "validation",
                    ) as HTMLDetailsElement | null;
                    if (lab) lab.open = true;
                  }
                  const target = document.getElementById(id);
                  if (target) {
                    target.scrollIntoView({
                      behavior: "smooth",
                      block: "start",
                    });
                  }
                }}
              >
                <Icon aria-hidden />
                {title}
              </a>
            ))}
          </div>
        ))}
      </nav>

      <div className="reference">
        <h3>Current run</h3>
        <dl>
          <dt>Run</dt>
          <dd>{latestRun ? "#" + latestRun.id.slice(0, 8) : "—"}</dd>
          <dt>Status</dt>
          <dd>{latestRun ? latestRun.state : "None yet"}</dd>
          <dt>Saved runs</dt>
          <dd>{runCount}</dd>
        </dl>
        <div className="fs-sidebar-meta">
          <button
            type="button"
            className="fs-btn fs-btn-ghost fs-btn-sm"
            onClick={onOpenHistory}
          >
            View saved runs <ArrowRight aria-hidden />
          </button>
        </div>
      </div>

      <div className="reference">
        <h3>Saved baseline</h3>
        <dl>
          <dt>Unit price</dt>
          <dd>
            {project.facts.price?.value
              ? [project.facts.currency?.value, project.facts.price.value]
                  .filter(Boolean)
                  .join(" ")
              : "Unknown"}
          </dd>
          <dt>Capacity</dt>
          <dd>{project.facts.capacity?.value || "Unknown"}</dd>
          <dt>Sources</dt>
          <dd>{project.sources.length}</dd>
          <dt>Comparisons</dt>
          <dd>{project.comparisons?.length ?? 0}</dd>
        </dl>
      </div>
    </aside>
  );
}

export default function Studio({
  project: p,
  update,
  dirty,
  flag,
  busy,
  run,
  deleted,
  onBack,
}: Props) {
  const path = "/" + p.id;
  const [q, question] = useState(p.question),
    [o, objective] = useState(p.objective);
  const [editing, setEditing] = useState(false);
  const [advanced, setAdvanced] = useState(false);
  const guided = p.sources.some((source) => source.research);
  const [facts, set] = useState(p.facts);
  const [mode, tab] = useState(0),
    [brief, write] = useState(""),
    [url, address] = useState("");
  const [file, pick] = useState<File | null>(null);
  const [selected, select] = useState(p.sources.at(-1)?.id);
  const [highlight, focus] = useState<Fact | null>(null);
  const [snippet, clip] = useState<Fact | null>(null);
  const [assign, field] = useState<Field>("offer");
  const [revision, reset] = useState(0);
  const [simOpen, setSimOpen] = useState(false);
  const excerpt = useRef<HTMLElement>(null);
  const scrollBox = useRef<HTMLDivElement>(null);
  const source = p.sources.find((s) => s.id === selected);
  const sourcedCount = fieldNames.filter((k) => Boolean(facts[k]?.source)).length;
  const assumedCount = fieldNames.filter(
    (k) => !facts[k]?.source && Boolean(facts[k]?.value.trim()),
  ).length;
  const pendingCount = fieldNames.length - sourcedCount - assumedCount;
  const count = sourcedCount + assumedCount;
  const locked = !!p.confirmed && !editing;
  const complete = q.trim() && o.trim() && facts.offer?.value.trim();
  const pending = !!(brief.trim() || url.trim() || file);
  const hasInput = mode === 0 ? brief.trim() : mode === 1 ? url.trim() : file;

  useEffect(() => {
    const openModal = () => setSimOpen(true);
    window.addEventListener("foresight-open-simulations", openModal);
    return () =>
      window.removeEventListener("foresight-open-simulations", openModal);
  }, []);

  function edit(k: Field, v: Fact) {
    set((old) => ({ ...old, [k]: v }));
    flag(true);
  }
  function sync(doc: Project) {
    update(doc);
    set(doc.facts);
    question(doc.question);
    objective(doc.objective);
  }
  async function save(confirm = false) {
    const clean = Object.fromEntries(
      Object.entries(facts)
        .filter(([, f]) => f.value.trim())
        .map(([k, f]) => [k, { ...f, value: f.value.trim() }]),
    );
    const doc = await request<Project>(path, "PUT", {
      question: q.trim(),
      objective: o.trim(),
      revision: p.revision,
      facts: clean,
      confirm,
    });
    sync(doc);
    return doc;
  }
  function changeSource(id?: string, f: Fact | null = null) {
    select(id);
    focus(f);
    clip(null);
  }
  function inspect(f: Fact) {
    changeSource(f.source, { ...f });
  }
  useEffect(() => {
    if (!highlight || !excerpt.current || !scrollBox.current) return;
    const container = scrollBox.current;
    const target = excerpt.current;
    const cRect = container.getBoundingClientRect();
    const tRect = target.getBoundingClientRect();
    const top =
      tRect.top -
      cRect.top +
      container.scrollTop -
      container.clientHeight / 2 +
      tRect.height / 2;
    container.scrollTo({ top: Math.max(0, top), behavior: "smooth" });
  }, [highlight]);
  function readSelection(
    s: Source,
    i: number,
    e: React.SyntheticEvent<HTMLElement>,
  ) {
    const sel = window.getSelection();
    const value = sel?.toString().trim();
    if (
      value &&
      sel?.anchorNode &&
      sel.focusNode &&
      e.currentTarget.contains(sel.anchorNode) &&
      e.currentTarget.contains(sel.focusNode) &&
      s.parts[i].text.includes(value)
    ) {
      clip({ source: s.id, part: i, value });
    }
  }
  function ingest() {
    void run(
      mode === 2 ? "Reading file and extracting text" : "Reading evidence",
      async () => {
        const doc = dirty ? await save() : p;
        const data = new FormData();
        data.append("revision", String(doc.revision));
        if (mode === 2 && file) data.append("file", file);
        else data.append(mode === 0 ? "text" : "url", mode === 0 ? brief : url);
        const next = await request<Project>(path + "/sources", "POST", data);
        sync(next);
        changeSource(next.sources.at(-1)?.id);
        if (mode === 0) write("");
        else if (mode === 1) address("");
        else {
          pick(null);
          reset((v) => v + 1);
        }
      },
    );
  }
  function remove(s: Source) {
    if (!confirm("Remove this source and any facts linked to it?")) return;
    void run("Removing source", async () => {
      const doc = dirty ? await save() : p;
      const next = await request<Project>(
        path + "/sources/" + s.id + "?revision=" + doc.revision,
        "DELETE",
      );
      sync(next);
      changeSource(next.sources.at(-1)?.id);
    });
  }

  return (
    <>
      <div className="fs-run-header">
        <div className="fs-between fs-wrap">
          <div className="fs-row fs-wrap">
            {onBack && (
              <button
                type="button"
                className="fs-btn fs-btn-ghost fs-btn-sm"
                onClick={onBack}
                disabled={busy}
              >
                <ArrowLeft aria-hidden /> All projects
              </button>
            )}
            <span className="cap">
              {locked ? "Decision workspace" : "Review baseline"}
            </span>
          </div>
          <div className="fs-row fs-wrap">
            {locked && (
              <button
                type="button"
                className="secondary fs-btn-sm"
                onClick={() =>
                  window.dispatchEvent(
                    new CustomEvent("foresight-open-simulations"),
                  )
                }
              >
                <History aria-hidden /> History
              </button>
            )}
          </div>
        </div>
        <div className="fs-run-header-top">
          <div>
            <div className="fs-row fs-wrap">
              <h1 className="fs-page-title">{q || "Untitled decision"}</h1>
              <StatusPill
                tone={locked ? "positive" : dirty ? "amber" : "neutral"}
                dot
                icon={locked ? <CheckCircle2 aria-hidden /> : undefined}
              >
                {locked ? "Confirmed" : dirty ? "Unsaved changes" : "Draft"}
              </StatusPill>
              <StatusPill tone="neutral" className="fs-tabular">
                Rev {p.revision}
              </StatusPill>
            </div>
            {o && <p className="fs-page-sub">{o}</p>}
            <p className="meta">
              Updated {date(p.updated)} · {p.sources.length} source
              {p.sources.length === 1 ? "" : "s"}
              {p.comparisons?.length
                ? ` · ${p.comparisons.length} saved comparison${p.comparisons.length === 1 ? "" : "s"}`
                : ""}
            </p>
          </div>
        </div>
      </div>

      {locked && guided && (
        <div className="between reportBar">
          <StatusPill tone={advanced ? "violet" : "cobalt"} dot>
            {advanced ? "Advanced workspace" : "Simulation report"}
          </StatusPill>
          <button
            type="button"
            className="secondary fs-btn-sm"
            onClick={() => setAdvanced((value) => !value)}
          >
            <SlidersHorizontal aria-hidden />
            {advanced ? "Back to report" : "Open advanced workspace"}
          </button>
        </div>
      )}

      <div
        className={
          locked && (!guided || advanced) ? "studioLayout" : "draftLayout"
        }
      >
        {locked && (!guided || advanced) && (
          <ProjectRail project={p} onOpenHistory={() => setSimOpen(true)} />
        )}
        <fieldset disabled={busy}>
          {locked && (
            <Market
              key={p.id}
              project={p}
              guided={guided}
              advanced={!guided || advanced}
            />
          )}
          {locked && (!guided || advanced) && (
            <Compare
              project={p}
              update={update}
              run={run}
              flag={flag}
              dirty={dirty}
            />
          )}
          {!locked && (
            <details className="editTitle card fs-card-flat">
              <summary>
                <Pencil aria-hidden /> Edit question and objective
              </summary>
              <div className="two">
                <label>
                  Decision
                  <input
                    maxLength={400}
                    value={q}
                    onChange={(e) => {
                      question(e.target.value);
                      flag(true);
                    }}
                  />
                </label>
                <label>
                  Objective
                  <input
                    maxLength={400}
                    value={o}
                    onChange={(e) => {
                      objective(e.target.value);
                      flag(true);
                    }}
                  />
                </label>
              </div>
            </details>
          )}
          <details
            className="evidenceDrawer"
            open={!guided || advanced || !locked}
            hidden={locked && guided && !advanced}
          >
            <summary>Evidence and baseline</summary>
            {locked && (
              <h2 id="research" className="railTarget">
                Company research
              </h2>
            )}
            <div className="columns">
              <section
                id="evidence"
                className="card fs-card-accent panel"
                data-accent="sky"
              >
                <div className="formTop">
                  <h2>
                    Evidence <span className="count">{p.sources.length}</span>
                  </h2>
                  <StatusPill tone="sky">Source library</StatusPill>
                </div>
                {!locked && (
                  <div className="import">
                    <Discovery
                      compact={p.sources.length > 0}
                      start={(body) =>
                        void run("Researching public sources", async () => {
                          const doc = dirty ? await save() : p;
                          const next = await request<Project>(
                            path + "/discover",
                            "POST",
                            { ...body, revision: doc.revision },
                          );
                          sync(next);
                          changeSource(next.sources.at(-1)?.id);
                        })
                      }
                    />
                    <div className="tabs">
                      {modes.map(([name, Icon], i) => (
                        <button
                          key={name}
                          aria-pressed={mode === i}
                          onClick={() => tab(i)}
                        >
                          <Icon aria-hidden />
                          {name}
                        </button>
                      ))}
                    </div>
                    {mode === 0 ? (
                      <textarea
                        aria-label="Brief"
                        rows={4}
                        maxLength={40000}
                        placeholder="Paste the offer, pricing, audience or constraints…"
                        value={brief}
                        onChange={(e) => write(e.target.value)}
                      />
                    ) : mode === 1 ? (
                      <input
                        aria-label="Public URL"
                        type="url"
                        placeholder="https://"
                        value={url}
                        onChange={(e) => address(e.target.value)}
                      />
                    ) : (
                      <input
                        key={revision}
                        type="file"
                        aria-label="Source file"
                        accept=".txt,.csv,.md,.pdf,.png,.jpg,.jpeg,.webp"
                        onChange={(e) => pick(e.target.files?.[0] || null)}
                      />
                    )}
                    <div className="hint">
                      {
                        [
                          "Label details like price or audience to get suggestions. You can also select any excerpt.",
                          "Public HTML and text pages only. Pages that require sign-in or scripts may have missing text.",
                          "Up to 16 MiB. Text PDFs (25 pages), TXT, MD, CSV, PNG, JPEG or WebP images.",
                        ][mode]
                      }
                    </div>
                    {pending && (
                      <button
                        type="button"
                        className="clear"
                        onClick={() => {
                          write("");
                          address("");
                          pick(null);
                          reset((v) => v + 1);
                        }}
                      >
                        Clear pending inputs
                      </button>
                    )}
                    <button
                      className="secondary"
                      disabled={!hasInput || !q.trim() || !o.trim()}
                      onClick={ingest}
                    >
                      <Plus aria-hidden /> Add source
                    </button>
                  </div>
                )}
                {source ? (
                  <div className="source">
                    {source.research && <h3>Company research</h3>}
                    {source.research && <Findings data={source.research} />}
                    <div className="between">
                      <label className="sourceName">
                        Review source
                        <select
                          value={source.id}
                          onChange={(e) => changeSource(e.target.value)}
                        >
                          {p.sources.map((s, i) => (
                            <option key={s.id} value={s.id}>
                              {i + 1}. {s.name}
                            </option>
                          ))}
                        </select>
                      </label>
                      {!locked && (
                        <button
                          className="icon"
                          onClick={() => remove(source)}
                          aria-label="Remove source"
                        >
                          <Trash2 aria-hidden />
                        </button>
                      )}
                    </div>
                    <div className="meta">
                      {date(source.created)}{" "}
                      {source.kind === "url" &&
                        /^https?:\/\//.test(source.name) && (
                          <a
                            rel="noopener noreferrer"
                            target="_blank"
                            href={source.name}
                          >
                            Open page <ArrowUpRight aria-hidden />
                          </a>
                        )}
                    </div>
                    <div className="scroll" ref={scrollBox}>
                      {source.parts.map((part, i) => {
                        const value =
                            highlight?.part === i ? highlight.value : "",
                          start = value ? part.text.indexOf(value) : -1;
                        return (
                          <div key={i}>
                            <small>{part.location}</small>
                            <p
                              tabIndex={0}
                              onMouseUp={(e) => readSelection(source, i, e)}
                              onTouchEnd={(e) => readSelection(source, i, e)}
                              onKeyUp={(e) => readSelection(source, i, e)}
                            >
                              {start < 0 ? (
                                part.text
                              ) : (
                                <>
                                  {part.text.slice(0, start)}
                                  <mark ref={excerpt}>{value}</mark>
                                  {part.text.slice(start + value.length)}
                                </>
                              )}
                            </p>
                          </div>
                        );
                      })}
                    </div>
                    {snippet &&
                      !locked &&
                      (snippet.value.length <= 400 ? (
                        <div className="attach">
                          <p>“{snippet.value}”</p>
                          <div className="between">
                            <select
                              aria-label="Field for selected text"
                              value={assign}
                              onChange={(e) => field(e.target.value as Field)}
                            >
                              {fieldNames.map((k) => (
                                <option key={k} value={k}>
                                  {fields[k]}
                                </option>
                              ))}
                            </select>
                            <button
                              className="primary"
                              onClick={() => {
                                edit(assign, snippet);
                                inspect(snippet);
                              }}
                            >
                              Use excerpt
                            </button>
                          </div>
                        </div>
                      ) : (
                        <p>Select at most 400 characters.</p>
                      ))}
                  </div>
                ) : (
                  <div className="empty">
                    <Quote aria-hidden /> No supporting sources yet.
                  </div>
                )}
              </section>
              <section
                className="card fs-card-accent panel"
                data-accent={locked ? "emerald" : "cobalt"}
              >
                <div className="formTop">
                  <h2>{locked ? "Confirmed baseline" : "Review the facts"}</h2>
                  <StatusPill
                    tone={locked ? "positive" : "cobalt"}
                    className="fs-tabular"
                  >
                    {count} of {fieldNames.length} known
                  </StatusPill>
                </div>
                <p className="hint">
                  {locked
                    ? "Open any citation to inspect its source."
                    : "Choose exact excerpts or enter your own assumptions. Leave missing values unknown."}
                </p>
                <div className="fs-card-flat fs-stack" style={{ gap: 10 }}>
                  <div className="fs-between fs-wrap">
                    <div className="fs-row fs-wrap" style={{ gap: 6 }}>
                      <StatusPill tone="positive" dot className="fs-tabular">
                        {sourcedCount} Sourced
                      </StatusPill>
                      <StatusPill tone="amber" dot className="fs-tabular">
                        {assumedCount} Assumed
                      </StatusPill>
                      <StatusPill tone="neutral" dot className="fs-tabular">
                        {pendingCount} Pending
                      </StatusPill>
                    </div>
                    <span className="meta fs-tabular">
                      {Math.round((count / fieldNames.length) * 100)}% covered
                    </span>
                  </div>
                  <MiniMeter
                    value={count}
                    max={fieldNames.length}
                    tone={locked ? "positive" : "cobalt"}
                    height={8}
                  />
                </div>
                <div className="facts">
                  {fieldNames.map((k) => {
                    const f = facts[k];
                    const matches = p.sources.flatMap((s, n) =>
                      s.suggestions
                        .filter((a) => a.field === k)
                        .map((a) => ({
                          n: n + 1,
                          fact: { source: s.id, part: a.part, value: a.value },
                        })),
                    );
                    const conflict =
                      new Set(matches.map((m) => m.fact.value.toLowerCase()))
                        .size > 1;
                    const idx = p.sources.findIndex((s) => s.id === f?.source);
                    const factState = f?.source
                      ? "fact-sourced"
                      : f?.value.trim()
                        ? "fact-assumed"
                        : "fact-unknown";
                    return (
                      <div className={`fact ${factState}`} key={k}>
                        <div className="between">
                          <label htmlFor={k}>
                            {fields[k]}
                            {k === "offer" && !locked ? " *" : ""}
                          </label>
                          {f?.source ? (
                            <button
                              className="cite"
                              onClick={() => inspect(f)}
                            >
                              <Quote aria-hidden />
                              Source {idx + 1}
                            </button>
                          ) : (
                            <StatusPill
                              tone={f?.value.trim() ? "amber" : "neutral"}
                            >
                              {f?.value.trim() ? "Assumption" : "Unknown"}
                            </StatusPill>
                          )}
                        </div>
                        {locked ? (
                          <div className="read">{f?.value || "—"}</div>
                        ) : (
                          <>
                            <input
                              id={k}
                              maxLength={400}
                              aria-label={fields[k]}
                              placeholder={
                                k === "offer"
                                  ? "Describe what you’re offering"
                                  : "Optional"
                              }
                              value={f?.value || ""}
                              onChange={(e) =>
                                edit(k, { value: e.target.value })
                              }
                            />
                            {conflict && (
                              <small className="warning">
                                Different excerpts found. Verify the value
                                before confirming.
                              </small>
                            )}
                            {!!matches.length && (
                              <div className="choices">
                                {matches.map(({ n, fact }, i) => (
                                  <button
                                    className="choice"
                                    key={i}
                                    title={fact.value}
                                    aria-pressed={
                                      f?.source === fact.source &&
                                      f?.value === fact.value
                                    }
                                    onClick={() => {
                                      edit(k, fact);
                                      inspect(fact);
                                    }}
                                  >
                                    <b>S{n}</b>
                                    <span>{fact.value}</span>
                                  </button>
                                ))}
                              </div>
                            )}
                          </>
                        )}
                      </div>
                    );
                  })}
                </div>
                <div className="between controls">
                  {locked ? (
                    <>
                      <span className="meta">Saved {date(p.confirmed!)}</span>
                      <button
                        className="secondary"
                        onClick={() => {
                          if (!dirty || confirm("Discard comparison edits?")) {
                            flag(false);
                            setEditing(true);
                            window.scrollTo(0, 0);
                          }
                        }}
                      >
                        <Pencil aria-hidden /> Edit baseline
                      </button>
                    </>
                  ) : (
                    <>
                      <button
                        className="secondary"
                        disabled={!dirty || !q.trim() || !o.trim()}
                        onClick={() =>
                          run("Saving draft", async () => {
                            await save();
                          })
                        }
                      >
                        <Save aria-hidden />
                        Save draft
                      </button>
                      <button
                        className="primary"
                        disabled={!complete || pending}
                        onClick={() =>
                          run("Confirming baseline", async () => {
                            await save(true);
                            setEditing(false);
                            window.scrollTo(0, 0);
                          })
                        }
                      >
                        <Check aria-hidden /> Confirm baseline
                      </button>
                    </>
                  )}
                </div>
                {!locked && (
                  <p className="hint">
                    {pending
                      ? "Add or clear pending sources before confirming."
                      : "* An offer is required. Confirming saves your reviewed fields."}
                  </p>
                )}
              </section>
            </div>
          </details>
          <div className="between bottom">
            <span>Updated {date(p.updated)}</span>
            <button
              className="delete"
              onClick={() => {
                if (confirm("Permanently delete this project and its sources?"))
                  void run("Deleting project", async () => {
                    await request(path + "?revision=" + p.revision, "DELETE");
                    await deleted();
                  });
              }}
            >
              <Trash2 aria-hidden />
              Delete project
            </button>
          </div>
        </fieldset>
      </div>
      <SimulationsModal
        projectId={p.id}
        open={simOpen}
        onClose={() => setSimOpen(false)}
      />
    </>
  );
}
