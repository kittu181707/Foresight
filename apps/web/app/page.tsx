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
}) {
  const [company, setCompany] = useState(""),
    [web, ground] = useState(false);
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
  function submit(event: FormEvent) {
    event.preventDefault();
    let pricing: Launch["pricing"];
    if (quick && priced && behavior === "purchase") {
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
    if (question.trim() && (quick || objective.trim()))
      create(
        question.trim(),
        quick ? behavior + " intent vs current offer" : objective.trim(),
        company.trim(),
        web,
        { country, url: url.trim() },
        quick ? { count, behavior, pricing } : undefined,
        draft,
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
  return (
    <div className="library">
      <section className="directory">
        <div className="libraryTitle">
          <h1>Your projects</h1>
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
          <div className="firstProject">
            <svg viewBox="0 0 220 126" fill="none" aria-hidden>
              <path
                d="M12 101h194M30 112h160M30 30h160M12 42h194"
                stroke="#dfe5ef"
                strokeDasharray="2 4"
              />
              <g stroke="#8295b9" strokeLinejoin="round">
                <path fill="#edf2fb" d="M41 94V27h50l8 9h77v58z" />
                <path fill="white" d="M58 84l-7-61L146 12l8 61z" />
                <path fill="white" d="M70 86l7-66 91 9-7 66z" />
                <path d="M88 34l41 4m-42 4 63 6m-64 2 47 5" />
              </g>
              <path
                d="M41 99l12-40h51l10-8h77l-13 48z"
                fill="#dce8ff"
                stroke="#305ad7"
                strokeLinejoin="round"
              />
              <path
                d="M63 86l14-14 9 8 16-16m-9 0h9v9"
                stroke="#305ad7"
                strokeWidth="2"
              />
            </svg>
            <h2>Your saved projects will appear here.</h2>
            <p>
              Start a project to compare offers, check your assumptions and
              collect customer feedback.
            </p>
          </div>
        )}
      </section>
      <form className="new card" onSubmit={submit} id="new">
        <h2>
          <SquarePen aria-hidden /> New project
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
        {company.trim() && (
          <>
            <p className="hint">
              Creating the project sends this name to Google News, Wikipedia and
              eligible SEC lookups and public excerpts to the configured AI
              provider for company and audience analysis. Charges may apply.
            </p>
            <details className="researchBox">
              <summary>Market and evidence sources</summary>
              <label>
                Market country · optional
                <input
                  disabled={busy || !!draft}
                  value={country}
                  maxLength={2}
                  pattern="[A-Z]{2}"
                  onChange={(e) =>
                    region(e.target.value.toUpperCase().replace(/[^A-Z]/g, ""))
                  }
                  placeholder="Two-letter country code"
                />
              </label>
              <label>
                Official product or pricing page · optional
                <input
                  type="url"
                  disabled={busy || !!draft}
                  value={url}
                  onChange={(e) => link(e.target.value)}
                  placeholder="https://"
                />
              </label>
              <p className="hint">
                The public page is read for evidence. Selecting a country adds
                World Bank context. Country statistics describe the market
                population.
              </p>
            </details>
            <p className="hint">
              {draft
                ? "The saved profile will be reused."
                : "Build a profile to inspect sources before choosing a scenario."}
            </p>
            <div className="sourceChecks">
              <label>
                <input
                  type="checkbox"
                  disabled={busy || !!draft}
                  checked={web}
                  onChange={(e) => ground(e.target.checked)}
                />{" "}
                Include paid OpenRouter web search
              </label>
            </div>
            {draft ? (
              <>
                <div className="between">
                  <b>Profile saved</b>
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => {
                      keep(undefined);
                      setCompany("");
                      region("");
                      link("");
                      automaticMode(false);
                      ground(false);
                    }}
                  >
                    Use another company
                  </button>
                </div>
                <details className="researchBox">
                  <summary>Review company intelligence and audience</summary>
                  {draft.sources.at(-1)?.research && (
                    <Findings data={draft.sources.at(-1)!.research!} />
                  )}
                </details>
              </>
            ) : (
              <button
                type="button"
                className="secondary"
                disabled={
                  busy ||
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
                Build company profile first
              </button>
            )}
          </>
        )}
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
        {company.trim() && (
          <div className="sourceChecks">
            <label>
              <input
                type="checkbox"
                checked={auto}
                onChange={(e) => automaticMode(e.target.checked)}
              />{" "}
              Run through to a decision playbook
            </label>
          </div>
        )}
        {quick ? (
          <>
            <div className="marketFields">
              <label>
                Customers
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
                <select value={behavior} onChange={(e) => goal(e.target.value)}>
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
            </div>
            {behavior === "purchase" && (
              <>
                <div className="sourceChecks">
                  <label>
                    <input
                      type="checkbox"
                      checked={priced}
                      onChange={(e) => setPriced(e.target.checked)}
                    />{" "}
                    Optimize price against costs and capacity
                  </label>
                </div>
                {priced && (
                  <fieldset className="researchBox">
                    <legend>Offer economics</legend>
                    <p className="hint">
                      Use the same period for both offers. Enter prices here and
                      keep the decision text free of prices. Costs and capacity
                      stay out of customer prompts.
                    </p>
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
              </>
            )}
            <p className="hint">
              Use the sourced product description as the baseline and the
              proposed audience weights as assumptions. Purchase and retention
              studies sample available company customer shares independently of
              those groups. Review the saved evidence before acting. The model
              receives the scenario, public evidence and simulated responses.
              Two matched trials · {5 * count} simulation steps. The provider
              may batch profiles and check simulated behavior descriptions for
              duplicates. Additional research, embedding, diagnosis and advisor
              calls. Charges may apply.
            </p>
          </>
        ) : (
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
        )}
        <div className="createAction">
          <span>
            {quick
              ? "Stops if evidence is missing."
              : "Next you’ll review the offer and its sources."}
          </span>
          <button
            className="primary"
            disabled={busy || !question.trim() || (!quick && !objective.trim())}
          >
            {quick
              ? draft
                ? "Run simulation"
                : "Research and run"
              : "Create project"}{" "}
            <ArrowRight />
          </button>
        </div>
      </form>
    </div>
  );
}

export default function Page() {
  const [list, setList] = useState<Summary[]>([]),
    [project, setProject] = useState<Project | null>(null);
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
      show(null);
    });
  }
  function open(id: string) {
    void run("Loading evidence", async () =>
      show(await request<Project>("/" + encodeURIComponent(id))),
    );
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
