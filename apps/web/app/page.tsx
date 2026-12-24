"use client";
import { useState, useEffect, useRef, type FormEvent } from "react";
import {
  ArrowRight,
  ChevronRight,
  LockKeyhole,
  Search,
  Files,
  SquarePen,
  Folder,
  LoaderCircle,
  RotateCw,
  X,
} from "lucide-react";
import { type Project, type Summary, request, date } from "./model";
import Provider from "./provider";
import Studio from "./studio";
import { Findings } from "./research";

type Launch = {
  count: number;
  behavior: string;
  pricing?: import("./compare").Snapshot["inputs"];
};
async function automatic(
  doc: Project,
  launch: Launch,
  onSaved: (p: Project) => void,
) {
  const research = doc.sources.at(-1)?.research;
  const segments = research?.segments ?? [];
  const offer = doc.facts.offer?.value;
  if (
    !offer ||
    !segments.length ||
    segments.length > launch.count ||
    offer.trim() === doc.question.trim()
  )
    throw new Error(
      "Research could not establish a distinct, sourced baseline and audience. Review the saved draft and add evidence.",
    );
  const groups = segments.map(({ name, brief, weight }) => ({
    name,
    brief,
    weight,
    size: 1,
  }));
  for (
    let remaining = launch.count - groups.length;
    remaining > 0;
    remaining--
  ) {
    const gap = (g: (typeof groups)[number]) =>
      (launch.count * g.weight) / 100 - g.size;
    groups.reduce((best, g) => (gap(g) > gap(best) ? g : best)).size++;
  }
  const root = "/" + doc.id;
  let saved = await request<Project>(root, "PUT", {
    revision: doc.revision,
    question: doc.question,
    objective: doc.objective,
    facts: doc.facts,
    confirm: true,
  });
  onSaved(saved);
  let version = 0;
  if (launch.pricing) {
    saved = await request<Project>(root + "/compare?save=true", "POST", {
      ...launch.pricing,
      revision: saved.revision,
    });
    onSaved(saved);
    version = saved.comparisons?.at(-1)?.version ?? 0;
    if (!version)
      throw new Error("No priced comparison was saved. Review the draft.");
  }
  const preview = await request<{ id: string; revision: number }>(
    root + "/market",
    "POST",
    {
      revision: saved.revision,
      version,
      public_offer: offer,
      proposal: version ? undefined : doc.question,
      groups,
      evidence: ["purchase", "retention"].includes(launch.behavior)
        ? (research?.customer_mix?.evidence ?? null)
        : null,
      repeats: 2,
      constraint: version ? "contribution" : "none",
      automate: true,
      behavior: launch.behavior,
      industry: research?.industry?.sector || null,
      nonce: crypto.randomUUID().replaceAll("-", ""),
    },
  );
  await request(
    root + "/market/" + preview.id + "/approve?revision=" + preview.revision,
    "POST",
    {},
  );
}
function Home({
  list,
  open,
  create,
  busy,
  resume,
  clearResume,
  review,
}: {
  list: Summary[];
  open: (id: string) => void;
  create: (
    q: string,
    o: string,
    company: string,
    web: boolean,
    scope: { country: string; url: string },
    launch?: Launch,
    existing?: Project,
    preview?: (p: Project) => void,
  ) => void;
  busy: boolean;
  resume?: Project | null;
  clearResume: () => void;
  review: (doc: Project) => void;
}) {
  const [company, setCompany] = useState(""),
    [web, ground] = useState(true);
  const [question, setQ] = useState(""),
    [objective, setO] = useState("");
  const [auto, automaticMode] = useState(false),
    [count, number] = useState(100),
    [behavior, goal] = useState("purchase");
  const [country, region] = useState(""),
    [url, link] = useState("");
  const [draft, keep] = useState<Project>();
  const [priced, setPriced] = useState(false);
  const quick = auto && !!company.trim();
  useEffect(() => {
    if (!resume) return;
    keep(resume);
    automaticMode(true);
    setCompany(
      resume.sources.at(-1)?.research?.identity?.title ||
        resume.sources.at(-1)?.name ||
        resume.question.replace(/^Research\s+/i, ""),
    );
  }, [resume]);
  function submit(event: FormEvent, sourced = false) {
    event.preventDefault();
    const runNow = !sourced && quick;
    let pricing: Launch["pricing"];
    if (runNow && priced && behavior === "purchase") {
      const data = new FormData(event.currentTarget as HTMLFormElement);
      const field = (key: string) => String(data.get(key) ?? "").trim();
      pricing = {
        currency: field("currency").toUpperCase(),
        units: Number(field("units")),
        baseline: {
          price: field("currentPrice"),
          cost: field("currentCost"),
          capacity: Number(field("currentCapacity")),
        },
        variants: [
          {
            name: "Proposed change",
            terms: question.trim(),
            price: field("newPrice"),
            cost: field("newCost"),
            capacity: Number(field("newCapacity")),
          },
        ],
      };
    }
    if (question.trim() && (runNow || objective.trim()))
      create(
        question.trim(),
        runNow ? behavior + " intent vs current offer" : objective.trim(),
        company.trim(),
        web,
        { country, url: url.trim() },
        runNow ? { count, behavior, pricing } : undefined,
        sourced ? undefined : draft,
      );
  }
  const [search, setSearch] = useState("");
  const [status, setStatus] = useState("all");
  const needle = search.trim().toLocaleLowerCase();
  const results = list.filter(
    (row) =>
      (status === "all" ||
        Boolean(row.confirmed) === (status === "confirmed")) &&
      [row.question, row.objective].some((text) =>
        text.toLocaleLowerCase().includes(needle),
      ),
  );
  const research = draft?.sources.at(-1)?.research;
  const audienceReady = !!research?.segments.length;
  return (
    <div className="launch">
      <section className="launchHero">
        <small>Foresight</small>
        <h1>Test the market before you launch.</h1>
        <p>
          Enter a company, inspect the public profile, then simulate how a
          target audience would react to your decision. Simulated choices stay
          separate from surveys and real outcomes.
        </p>
        <form
          className="launchCard"
          onSubmit={(event) => {
            if (draft && question.trim()) submit(event);
            else event.preventDefault();
          }}
        >
          {!draft ? (
            <>
              <label>
                Enter your company name
                <input
                  disabled={busy}
                  value={company}
                  maxLength={400}
                  onChange={(e) => setCompany(e.target.value)}
                  placeholder="e.g. Apple, Spotify, a product page name"
                  autoComplete="off"
                />
              </label>
              <label>
                Official product or pricing page · optional
                <input
                  type="url"
                  disabled={busy}
                  value={url}
                  onChange={(e) => link(e.target.value)}
                  placeholder="https://  Use this if the company name is ambiguous"
                />
              </label>
              <details className="researchBox">
                <summary>Market country</summary>
                <label>
                  Two-letter country code · optional
                  <input
                    disabled={busy}
                    value={country}
                    maxLength={2}
                    pattern="[A-Z]{2}"
                    onChange={(e) =>
                      region(
                        e.target.value.toUpperCase().replace(/[^A-Z]/g, ""),
                      )
                    }
                    placeholder="US"
                  />
                </label>
              </details>
              <div className="launchChecks">
                <label>
                  <input
                    type="checkbox"
                    disabled={busy}
                    checked={web}
                    onChange={(e) => ground(e.target.checked)}
                  />
                  Include live web search
                </label>
              </div>
              <div className="launchRow" style={{ marginTop: 16 }}>
                <button
                  type="button"
                  className="primary"
                  disabled={
                    busy ||
                    !company.trim() ||
                    country.length === 1 ||
                    (!!url.trim() && !/^https?:\/\//i.test(url.trim()))
                  }
                  onClick={() =>
                    create(
                      company.trim(),
                      ("Research " + company.trim()).slice(0, 400),
                      company.trim(),
                      web,
                      { country, url: url.trim() },
                      undefined,
                      undefined,
                      (p) => {
                        keep(p);
                        automaticMode(true);
                      },
                    )
                  }
                >
                  Build profile
                </button>
              </div>
              <p className="launchHint">
                Foresight pulls public company context, audience clues and
                cited sources before any simulation starts.
              </p>
            </>
          ) : (
            <>
              <div className="between">
                <div>
                  <b>
                    Profile ready · {research?.identity?.title || company}
                  </b>
                  <p className="launchHint">
                    Review the saved research, then describe the decision.
                  </p>
                </div>
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => {
                    keep(undefined);
                    clearResume();
                    setCompany("");
                    region("");
                    link("");
                    automaticMode(false);
                    ground(true);
                    setQ("");
                  }}
                >
                  Use another company
                </button>
              </div>
              {research && (
                <div className="launchProfile">
                  {research.identity && (
                    <p className="launchHint">{research.identity.excerpt}</p>
                  )}
                  <div className="launchPills">
                    {research.identity?.title && (
                      <span>{research.identity.title}</span>
                    )}
                    {research.industry?.sector && (
                      <span>{research.industry.sector}</span>
                    )}
                    {research.segments.map((segment) => (
                      <span key={segment.name}>
                        {segment.name} · {segment.weight}%
                      </span>
                    ))}
                    {research.benchmarks?.nps != null && (
                      <span>Reported NPS {research.benchmarks.nps}</span>
                    )}
                  </div>
                  <details className="researchBox">
                    <summary>Review company intelligence and audience</summary>
                    <Findings data={research} />
                  </details>
                </div>
              )}
              <label>
                Describe the decision to simulate
                <textarea
                  required
                  maxLength={400}
                  placeholder="e.g. Launch a foldable phone at USD 1899 this September"
                  value={question}
                  onChange={(e) => setQ(e.target.value)}
                />
              </label>
              <div className="launchRow">
                <label>
                  Personas
                  <input
                    type="number"
                    min={2}
                    max={100}
                    required
                    value={count || ""}
                    onChange={(e) => number(Number(e.target.value))}
                  />
                </label>
                <label>
                  Measure
                  <select
                    value={behavior}
                    onChange={(e) => goal(e.target.value)}
                  >
                    {[
                      "purchase",
                      "adoption",
                      "retention",
                      "referral",
                      "reactivation",
                    ].map((x) => (
                      <option key={x}>{x}</option>
                    ))}
                  </select>
                </label>
                <button
                  className="primary"
                  disabled={busy || !question.trim() || !audienceReady}
                >
                  Run simulation
                </button>
              </div>
              {!audienceReady && (
                <>
                  <p className="launchHint">
                    This profile has no sourced audience yet. Review the draft
                    and define the groups, or rebuild it with an official
                    product page.
                  </p>
                  {draft && (
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => review(draft)}
                    >
                      Review saved draft
                    </button>
                  )}
                </>
              )}
              {!!research?.identity?.alternates.length && (
                <p className="launchHint">
                  Other company matches:{" "}
                  {research.identity.alternates.join(", ")}. Confirm the
                  overview before you simulate.
                </p>
              )}
              {behavior === "purchase" && (
                <div className="launchChecks">
                  <label>
                    <input
                      type="checkbox"
                      checked={priced}
                      onChange={(e) => setPriced(e.target.checked)}
                    />
                    Also check price against costs and capacity
                  </label>
                </div>
              )}
              {priced && behavior === "purchase" && (
                <fieldset className="researchBox">
                  <legend>Offer economics</legend>
                  <div className="marketFields">
                    <label>
                      Currency code
                      <input
                        name="currency"
                        required
                        pattern="[a-zA-Z]{3}"
                        maxLength={3}
                      />
                    </label>
                    <label>
                      Current units sold
                      <input
                        name="units"
                        type="number"
                        required
                        min={1}
                        max={100000}
                      />
                    </label>
                  </div>
                  {["current", "new"].map((prefix) => (
                    <div className="marketFields" key={prefix}>
                      <label>
                        {prefix === "current" ? "Current" : "Proposed"} price
                        <input
                          required
                          name={prefix + "Price"}
                          type="number"
                          step="0.01"
                          min="0.01"
                          max="99999999.99"
                        />
                      </label>
                      <label>
                        Unit cost
                        <input
                          required
                          name={prefix + "Cost"}
                          type="number"
                          step="0.01"
                          min="0"
                          max="99999999.99"
                        />
                      </label>
                      <label>
                        Capacity in units
                        <input
                          required
                          name={prefix + "Capacity"}
                          type="number"
                          min={1}
                          max={100000}
                        />
                      </label>
                    </div>
                  ))}
                </fieldset>
              )}
              <p className="launchMeta">
                <span>{count} profiles</span>
                <span>Two matched trials</span>
                <span>{5 * count} simulation steps</span>
                <span>Playbook after the run</span>
              </p>
            </>
          )}
        </form>
      </section>
      <div className="launchBelow">
        <section className="launchProjects">
          <div className="libraryTitle">
            <h2>Saved studies</h2>
            <span className="count">{list.length}</span>
          </div>
          {list.length > 0 ? (
            <>
              <div className="filters">
                <label>
                  <Search aria-hidden />
                  <input
                    type="search"
                    aria-label="Search projects"
                    placeholder="Search questions or objectives"
                    value={search}
                    onChange={(e) => setSearch(e.target.value)}
                  />
                </label>
                <select
                  aria-label="Project status"
                  value={status}
                  onChange={(e) => setStatus(e.target.value)}
                >
                  <option value="all">All statuses</option>
                  <option value="draft">Draft</option>
                  <option value="confirmed">Confirmed</option>
                </select>
              </div>
              <div className="directoryRows">
                {results.map((row) => (
                  <button
                    key={row.id}
                    disabled={busy}
                    className="project"
                    onClick={() => open(row.id)}
                  >
                    <Files aria-hidden />
                    <div>
                      <strong>{row.question}</strong>
                      <span>{row.objective}</span>
                      <time dateTime={row.updated}>{date(row.updated)}</time>
                    </div>
                    <span className={row.confirmed ? "tag ok" : "tag"}>
                      {row.confirmed ? "Confirmed" : "Draft"}
                    </span>
                    <ChevronRight aria-hidden />
                  </button>
                ))}
                {!results.length && (
                  <div className="empty">
                    No matching projects.
                    <button
                      onClick={() => {
                        setSearch("");
                        setStatus("all");
                      }}
                    >
                      Clear filters
                    </button>
                  </div>
                )}
              </div>
            </>
          ) : (
            <p className="hint">
              Completed company studies will appear here in this browser
              workspace.
            </p>
          )}
        </section>
        <details className="launchAdvanced">
          <summary>Start from a brief, URL or file</summary>
          <form className="new" onSubmit={(event) => submit(event, true)} id="new">
            <h2>
              <SquarePen aria-hidden /> Sourced decision
            </h2>
            <label>
              Company or product to research (optional)
              <input
                disabled={busy || !!draft}
                value={company}
                maxLength={400}
                onChange={(e) => setCompany(e.target.value)}
                placeholder="Public company or product name"
              />
            </label>
            <label>
              What are you deciding?
              <input
                required
                maxLength={400}
                placeholder="Describe the choice you’re weighing"
                value={question}
                onChange={(e) => setQ(e.target.value)}
              />
            </label>
            <label>
              What does success look like?
              <input
                required
                maxLength={400}
                placeholder="Describe a measurable outcome"
                value={objective}
                onChange={(e) => setO(e.target.value)}
              />
            </label>
            <div className="createAction">
              <span>Next you’ll review the offer and its sources.</span>
              <button
                className="primary"
                disabled={busy || !question.trim() || !objective.trim()}
              >
                Create project <ArrowRight />
              </button>
            </div>
          </form>
        </details>
      </div>
    </div>
  );
}

export default function Page() {
  const [list, setList] = useState<Summary[]>([]),
    [project, setProject] = useState<Project | null>(null),
    [resume, setResume] = useState<Project | null>(null);
  const [busy, setBusy] = useState("Opening workspace"),
    [error, setError] = useState(""),
    [privacy, setPrivacy] = useState(false);
  const init = useRef(false);
  const [loaded, setLoaded] = useState(false),
    [dirty, setDirty] = useState(false);
  async function run(label: string, fn: () => Promise<void>) {
    setBusy(label);
    setError("");
    try {
      await fn();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Please try again.");
    } finally {
      setBusy("");
    }
  }
  function show(p: Project | null) {
    setProject(p);
    setDirty(false);
    setLoaded(true);
    history.replaceState(null, "", p ? "?project=" + p.id : "/");
    window.scrollTo(0, 0);
  }
  function home() {
    if (busy && loaded) return;
    if (dirty && !confirm("Discard unsaved changes?")) return;
    void run("Opening projects", async () => {
      setList(await request<Summary[]>(""));
      setResume(null);
      show(null);
    });
  }
  function open(id: string) {
    void run("Loading evidence", async () => {
      const doc = await request<Project>("/" + encodeURIComponent(id));
      if (
        !doc.confirmed &&
        (doc.objective.startsWith("Research ") ||
          doc.question.startsWith("Research ")) &&
        doc.sources.some((source) => source.research)
      ) {
        setResume(doc);
        setProject(null);
        setList(await request<Summary[]>(""));
        setLoaded(true);
        history.replaceState(null, "", "?project=" + doc.id);
        window.scrollTo(0, 0);
        return;
      }
      setResume(null);
      show(doc);
    });
  }
  useEffect(() => {
    if (init.current) return;
    init.current = true;
    const id = new URLSearchParams(location.search).get("project");
    if (id) open(id);
    else home();
  }, []);
  useEffect(() => {
    if (!dirty) return;
    const warn = (e: BeforeUnloadEvent) => {
      e.preventDefault();
      e.returnValue = true;
    };
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [dirty]);
  return (
    <>
      <header>
        <div className="head">
          <button className="brand" onClick={home} aria-label="Foresight home">
            <svg
              width="37"
              height="37"
              viewBox="0 0 38 38"
              fill="none"
              aria-hidden
            >
              <path
                fill="#3059dc"
                d="M2 32V20L20 2h12L2 32Zm9 3 24-24v12L23 35H11Z"
              />
            </svg>
            Foresight
          </button>
          <div className="headActions">
            <Provider />
            {project && (
              <button onClick={home} disabled={!!busy}>
                <Folder /> All projects
              </button>
            )}
            <button
              className="workspace"
              aria-label="Browser workspace"
              onClick={() => setPrivacy(!privacy)}
              aria-expanded={privacy}
            >
              <LockKeyhole /> Browser workspace
            </button>
          </div>
          {privacy && (
            <aside className="privacy card">
              <button aria-label="Close" onClick={() => setPrivacy(false)}>
                <X />
              </button>
              <h3>Your workspace</h3>
              <p>
                Projects and extracted text live on this app’s server. This
                browser’s cookie unlocks them for 90 days. Clearing it loses
                access. Delete unwanted projects before clearing cookies.
              </p>
              <p>
                Original file uploads are discarded after processing. Only
                import material you have permission to use.
              </p>
            </aside>
          )}
        </div>
      </header>
      <main>
        {error && (
          <div role="alert" className="alert">
            {error}
            <button onClick={() => setError("")} aria-label="Dismiss error">
              <X />
            </button>
          </div>
        )}
        {busy && (
          <div role="status" className="loading">
            <LoaderCircle className="spin" />
            {busy}…
          </div>
        )}
        {!loaded && !busy && (
          <button onClick={home} className="secondary">
            <RotateCw /> Open projects
          </button>
        )}
        {loaded &&
          (project ? (
            <Studio
              key={project.id}
              project={project}
              update={(p) => {
                setProject(p);
                setDirty(false);
              }}
              dirty={dirty}
              flag={setDirty}
              run={run}
              busy={!!busy}
              deleted={async () => {
                setList(await request<Summary[]>(""));
                show(null);
              }}
            />
          ) : (
            <Home
              list={list}
              busy={!!busy}
              resume={resume}
              clearResume={() => setResume(null)}
              review={(doc) => {
                setResume(null);
                show(doc);
              }}
              open={open}
              create={(
                question,
                objective,
                company,
                web,
                scope,
                launch,
                existing,
                preview,
              ) =>
                run(
                  existing
                    ? "Preparing study"
                    : company
                      ? "Researching company"
                      : "Creating project",
                  async () => {
                    let doc = existing
                      ? await request<Project>("/" + existing.id, "PUT", {
                          revision: existing.revision,
                          question,
                          objective,
                          facts: existing.facts,
                          confirm: false,
                        })
                      : await request<Project>("", "POST", {
                          question,
                          objective,
                        });
                    if (company) {
                      try {
                        if (!existing)
                          doc = await request<Project>(
                            "/" + doc.id + "/discover",
                            "POST",
                            {
                              query: company,
                              company: true,
                              url: scope.url,
                              country: scope.country,
                              revision: doc.revision,
                              news: true,
                              web,
                              store: false,
                              brave: false,
                              demographics: !!scope.country,
                            },
                          );
                        if (preview) {
                          preview(doc);
                          setList((old) => [
                            doc,
                            ...old.filter((x) => x.id !== doc.id),
                          ]);
                          return;
                        }
                        if (launch) {
                          setBusy("Preparing matched trials");
                          await automatic(doc, launch, (p) => {
                            doc = p;
                          });
                        }
                      } catch (error) {
                        show(doc);
                        throw error;
                      }
                    }
                    show(doc);
                  },
                )
              }
            />
          ))}
      </main>
    </>
  );
}
