"use client";
import { useRef, useState, useEffect, type ReactNode } from "react";
import {
  ArrowUpRight,
  BadgeCheck,
  BookOpen,
  CalendarDays,
  ChartNoAxesCombined,
  ChevronRight,
  CircleHelp,
  FileText,
  FolderClosed,
  History,
  LayoutGrid,
  Menu,
  PanelLeft,
  Search,
  ShieldCheck,
  UsersRound,
  X,
  ScanSearch,
  Waypoints,
} from "lucide-react";
import type { Summary } from "./model";
import type { RunSummary } from "./focus/types";
import Provider from "./provider";

type Library = { projects: Summary[]; runs: RunSummary[]; focus?: boolean };
function entries({ projects, runs }: Library) {
  return [
    ...projects.map((p) => ({
      id: p.id,
      name: p.question,
      detail: p.objective,
      time: p.updated,
      focus: false,
      status: p.confirmed ? "Confirmed" : "Draft",
    })),
    ...runs.map((r) => ({
      id: r.id,
      name: r.company_name,
      detail: r.scenario,
      time: r.updated,
      focus: true,
      status: r.has_actuals ? "Outcome recorded" : "Simulation",
    })),
  ].sort((a, b) => Date.parse(b.time) - Date.parse(a.time));
}
type Entry = ReturnType<typeof entries>[number];
type Tab = "launch" | "saved" | "focus";
const nav = [
  ["launch", "Dashboard", LayoutGrid],
  ["saved", "Saved projects", FolderClosed],
  ["focus", "Focus simulator", UsersRound],
] as const;
export function Suite({
  children,
  projects,
  runs,
  section,
  navigate,
  openProject,
  openRun,
  historyPanel,
  locked,
  dirty,
}: Library & {
  children: ReactNode;
  section: Tab | "studio";
  navigate?: (tab: "launch" | "saved") => void;
  openProject?: (id: string) => void;
  openRun?: (id: string) => void;
  historyPanel?: () => void;
  locked?: boolean;
  dirty?: boolean;
}) {
  const [compact, collapse] = useState<boolean>(),
    [mobile, menu] = useState(false),
    [query, change] = useState("");
  const dialog = useRef<HTMLDialogElement>(null),
    input = useRef<HTMLInputElement>(null);
  const [panel, setPanel] = useState<
    "Search projects" | "Workspace guide" | "Browser workspace"
  >("Search projects");
  const small = compact ?? section === "studio";
  const items = entries({ projects, runs });
  function show(mode: typeof panel) {
    menu(false);
    setPanel(mode);
    change("");
    dialog.current?.showModal();
    if (mode === "Search projects")
      requestAnimationFrame(() => input.current?.focus());
  }
  useEffect(() => {
    function key(e: KeyboardEvent) {
      if (e.key === "Escape") {
        menu(false);
        document.querySelector("details.provider")?.removeAttribute("open");
      }
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        show("Search projects");
      }
    }
    function outside(e: PointerEvent) {
      if (e.target instanceof Element && !e.target.closest(".provider"))
        document.querySelector("details.provider")?.removeAttribute("open");
    }
    window.addEventListener("pointerdown", outside);
    window.addEventListener("keydown", key);
    return () => {
      window.removeEventListener("keydown", key);
      window.removeEventListener("pointerdown", outside);
    };
  }, []);
  function visit(r: Entry) {
    if (locked || (!r.focus && dirty && !confirm("Discard unsaved changes?")))
      return;
    dialog.current?.close();
    menu(false);
    const open = r.focus ? openRun : openProject;
    if (open) open(r.id);
    else
      location.assign(
        (r.focus ? "/focus?run=" : "/?project=") + encodeURIComponent(r.id),
      );
  }
  function go(tab: Tab) {
    menu(false);
    if (tab !== "focus" && navigate) navigate(tab);
    else
      location.assign(
        tab === "focus" ? "/focus" : tab === "saved" ? "/?tab=saved" : "/",
      );
  }
  const results = items.filter((r) =>
    (r.name + " " + r.detail + " " + r.status)
      .toLowerCase()
      .includes(query.trim().toLowerCase()),
  );
  return (
    <div className="suite" data-small={small} data-menu={mobile}>
      {mobile && (
        <button
          className="suite-shade"
          aria-label="Close navigation"
          onClick={() => menu(false)}
        />
      )}
      <aside className="suite-side" id="suite-navigation">
        <button
          className="suite-brand"
          onClick={() => go("launch")}
          aria-label="Foresight home"
          disabled={locked}
        >
          <svg viewBox="0 0 36 36" aria-hidden="true">
            <path
              fill="#7645ed"
              d="M1 18 14 5a6 6 0 0 1 8 0l4 4-9 9 9 9-4 4a6 6 0 0 1-8 0Z"
            />
            <path fill="#a17cfa" d="m21 18 7-7 7 7-7 7Z" />
            <circle cx="12" cy="18" r="3" fill="white" />
          </svg>
          <span>Foresight</span>
        </button>
        <nav aria-label="Primary navigation">
          {nav.map(([id, label, Icon]) => (
            <button
              key={id}
              title={label}
              aria-label={label}
              disabled={locked}
              aria-current={section === id ? "page" : undefined}
              onClick={() => go(id)}
            >
              <Icon />
              <span>{label}</span>
              {id === "saved" && <small>{items.length}</small>}
            </button>
          ))}
          {historyPanel && (
            <button
              disabled={locked}
              onClick={() => {
                menu(false);
                historyPanel();
              }}
              title="Compare runs"
            >
              <History />
              <span>Compare runs</span>
            </button>
          )}
        </nav>
        {!!items.length && (
          <div className="suite-recent">
            <h2>Recent</h2>
            {items.slice(0, 5).map((r) => (
              <button
                aria-label={"Recent · " + r.name}
                disabled={locked}
                key={String(r.focus) + r.id}
                onClick={() => visit(r)}
                title={r.name}
              >
                {r.focus ? <UsersRound /> : <FileText />}
                <span>{r.name}</span>
              </button>
            ))}
          </div>
        )}
        <div className="suite-foot">
          <button
            title="Workspace guide"
            onClick={() => show("Workspace guide")}
          >
            <CircleHelp />
            <span>Workspace guide</span>
          </button>
          <button
            title="Browser workspace"
            onClick={() => show("Browser workspace")}
          >
            <ShieldCheck />
            <span>Browser workspace</span>
          </button>
        </div>
      </aside>
      <div className="suite-paper">
        <div className="suite-bar">
          <button
            className="suite-tool wide-toggle"
            aria-label={small ? "Expand sidebar" : "Collapse sidebar"}
            onClick={() => collapse(!small)}
          >
            <PanelLeft />
          </button>
          <button
            className="suite-tool narrow-toggle"
            aria-label="Open navigation"
            aria-controls="suite-navigation"
            aria-expanded={mobile}
            onClick={() => menu(!mobile)}
          >
            <Menu />
          </button>
          <button
            aria-label="Search workspace"
            className="suite-search"
            onClick={() => show("Search projects")}
          >
            <Search />
            <span>Search projects</span>
            <kbd>Ctrl K</kbd>
          </button>
          <div className="suite-actions">
            <button
              className="suite-tool"
              aria-label="Workspace guide"
              onClick={() => show("Workspace guide")}
            >
              <BookOpen />
            </button>
            <Provider />
          </div>
        </div>
        {children}
      </div>
      <dialog
        className="suite-dialog"
        ref={dialog}
        aria-labelledby="suite-heading"
        onClick={(e) => {
          if (e.target === dialog.current) dialog.current.close();
        }}
      >
        <div>
          <div className="desk-line">
            <h2 id="suite-heading">{panel}</h2>
            <button
              className="suite-tool"
              aria-label="Close"
              onClick={() => dialog.current?.close()}
            >
              <X />
            </button>
          </div>
          {panel === "Browser workspace" ? (
            <>
              <p>
                Projects and extracted text live on the server. This browser’s
                cookie gives you access for 90 days. Clearing it removes access.
                Delete unwanted projects first.
              </p>
              <p>
                Original files are discarded after processing. Only import
                material you have permission to use.
              </p>
            </>
          ) : panel === "Workspace guide" ? (
            <>
              <h3>Dashboard</h3>
              <p>
                Research a company or start from a brief. Review sources, set
                the audience and compare a change with the current offer.
              </p>
              <h3>Focus simulator</h3>
              <p>
                Test a scenario with synthetic customers. Explore reactions,
                business metrics and a strategic playbook. Compare runs to see
                what changed.
              </p>
              <h3>Saved projects</h3>
              <p>
                Reopen drafts and reports in this browser. Check predictions
                against real survey responses or recorded outcomes before
                acting.
              </p>
            </>
          ) : (
            <>
              <input
                ref={input}
                aria-label="Find projects or simulations"
                placeholder="Search by project, company or scenario"
                value={query}
                onChange={(e) => change(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter" && results[0]) visit(results[0]);
                }}
              />
              {!results.length && (
                <p>
                  {items.length
                    ? "No matching projects. Try another name."
                    : "Your saved projects and simulations will appear here."}
                </p>
              )}
              {results.map((r) => (
                <button
                  key={String(r.focus) + r.id}
                  className="suite-hit"
                  onClick={() => visit(r)}
                  disabled={locked}
                >
                  <span>{r.name}</span>
                  <small>{r.status}</small>
                  <ChevronRight />
                </button>
              ))}
            </>
          )}
        </div>
      </dialog>
    </div>
  );
}
export function Overview({ projects, runs, focus }: Library) {
  const [today, setToday] = useState("");
  useEffect(
    () =>
      setToday(
        new Date().toLocaleDateString("en-GB", {
          day: "numeric",
          month: "short",
          year: "numeric",
        }),
      ),
    [],
  );
  const confirmed = projects.filter((p) => p.confirmed).length,
    recorded = runs.filter((r) => r.has_actuals).length,
    people = runs.reduce((a, r) => a + r.persona_count, 0);
  const stats = focus
    ? ([
        ["Simulations", runs.length, "Saved Focus runs", ChartNoAxesCombined],
        ["Synthetic profiles", people, "Across saved runs", UsersRound],
        ["Outcomes recorded", recorded, "Runs with actual results", BadgeCheck],
      ] as const)
    : ([
        [
          "Research projects",
          projects.length,
          confirmed + " confirmed",
          FolderClosed,
        ],
        [
          "Focus simulations",
          runs.length,
          people.toLocaleString() + " synthetic profiles",
          UsersRound,
        ],
        ["Outcomes recorded", recorded, "Focus runs with actuals", BadgeCheck],
      ] as const);
  return (
    <>
      <div className="desk-line">
        <h1>{focus ? "Focus simulator" : "Dashboard"}</h1>
        {today && (
          <span className="desk-date">
            <CalendarDays />
            {today}
          </span>
        )}
      </div>
      <div className="desk-stats">
        {stats.map(([label, value, note, Icon]) => (
          <article key={label}>
            <div className="desk-line">
              {label}
              <Icon />
            </div>
            <div className="desk-value">
              {value.toLocaleString()}
              <small>{note}</small>
            </div>
          </article>
        ))}
      </div>
    </>
  );
}

export function Activity({ projects, runs, focus }: Library) {
  const [step, select] = useState(0),
    [period, setPeriod] = useState(7);
  const rows = entries({ projects, runs });
  const guide = focus
    ? [
        [
          "Research",
          "Build a company profile",
          "Check products, pricing and competitors against the sources.",
        ],
        [
          "Audience",
          "Shape your focus group",
          "Adjust the audience mix and describe one change to test.",
        ],
        [
          "Results",
          "Inspect the results",
          "Compare reactions by segment and record the real outcome.",
        ],
      ]
    : [
        [
          "Research",
          "Build a company profile",
          "Start with a company name or bring a brief, URL or file.",
        ],
        [
          "Simulate",
          "Compare two offers",
          "See how the same audience reacts to both options.",
        ],
        [
          "Validate",
          "Check the prediction",
          "Collect blind survey responses or compare with an observed result.",
        ],
      ];
  const days = Array.from({ length: period }, (_, i) => {
    const d = new Date();
    d.setDate(d.getDate() - period + i + 1);
    return d;
  });
  const bins = new Map(days.map((d) => [d.toDateString(), [0, 0]]));
  for (const r of rows) {
    const bin = bins.get(new Date(r.time).toDateString());
    if (bin) bin[+r.focus]++;
  }
  const max = Math.max(1, ...Array.from(bins.values(), ([a, b]) => a + b));
  return (
    <section className="desk-box desk-activity">
      {rows.length ? (
        <>
          <div className="desk-line">
            <h2>Recent activity</h2>
            <select
              aria-label="Activity range"
              value={period}
              onChange={(e) => setPeriod(Number(e.target.value))}
            >
              {[7, 14, 30].map((n) => (
                <option value={n} key={n}>
                  {n} days
                </option>
              ))}
            </select>
          </div>
          <div className="desk-legend">
            {!focus && <span>Projects</span>}
            <span>Focus runs</span>
          </div>
          <div className="desk-chart">
            {days.map((d, i) => {
              const [a, b] = bins.get(d.toDateString())!;
              const label = d.toLocaleDateString(undefined, {
                month: "short",
                day: "numeric",
              });
              const title = label + " · " + a + " projects, " + b + " runs";
              return (
                <div key={label} title={title} aria-label={title} role="img">
                  {a + b > 0 && period === 7 && <b>{a + b}</b>}
                  <i style={{ height: (b / max) * 100 + "%" }} />
                  <i style={{ height: (a / max) * 100 + "%" }} />
                  {i % Math.ceil(period / 7) === 0 && (
                    <small>{d.getDate()}</small>
                  )}
                </div>
              );
            })}
          </div>
          <p>
            Items by last update ·{" "}
            {
              rows.filter((r) => bins.has(new Date(r.time).toDateString()))
                .length
            }{" "}
            in this period
          </p>
        </>
      ) : (
        <>
          <div className="desk-line">
            <h2>{focus ? "How Focus works" : "Research workflow"}</h2>
            <span className="desk-index">0{step + 1} / 03</span>
          </div>
          <div className="desk-art" aria-hidden="true">
            <svg viewBox="0 0 320 108">
              <defs>
                <pattern
                  id="dots"
                  width="12"
                  height="12"
                  patternUnits="userSpaceOnUse"
                >
                  <circle cx="6" cy="6" r="1" fill="#d6caef" />
                </pattern>
              </defs>
              <rect width="320" height="108" fill="url(#dots)" />
              {[128, 97, 65].map((rx) => (
                <ellipse
                  key={rx}
                  cx="160"
                  cy="54"
                  rx={rx}
                  ry={rx * 0.34}
                  fill="none"
                  stroke="#cab8f6"
                  transform="rotate(-10 160 54)"
                />
              ))}
              <circle cx="160" cy="54" r="39" fill="#ede6ff" stroke="#c0a3ff" />
              <circle cx="160" cy="54" r="29" fill="#794de6" />
              <circle cx="61" cy="42" r="6" fill="#f4b442" />
              <circle cx="255" cy="68" r="7" fill="#b29afa" />
              <circle cx="226" cy="18" r="4" fill="#7650dc" />
              <circle cx="92" cy="91" r="4" fill="#8859f6" />
            </svg>
            {step === 0 ? (
              <ScanSearch />
            ) : step === 1 ? (
              <Waypoints />
            ) : (
              <BadgeCheck />
            )}
          </div>
          <div className="desk-steps">
            {guide.map(([label], i) => (
              <button
                key={label}
                aria-pressed={i === step}
                onClick={() => select(i)}
              >
                {label}
              </button>
            ))}
          </div>
          <div aria-live="polite">
            <h3>{guide[step][1]}</h3>
            <p>{guide[step][2]}</p>
          </div>
        </>
      )}
    </section>
  );
}
export function Recent({
  projects,
  runs,
  view,
  open,
  focus,
}: Library & { view: () => void; open: (id: string) => void }) {
  const rows = entries({ projects, runs }).slice(0, 4);
  return (
    <section className="desk-box desk-list">
      <div className="desk-line">
        <h2>{focus ? "Recent simulations" : "Recent projects"}</h2>
        <button onClick={view}>
          {focus ? "Compare runs" : "View all"}
          <ArrowUpRight />
        </button>
      </div>
      {rows.length ? (
        rows.map((r) => (
          <button
            key={String(r.focus) + r.id}
            className="suite-hit"
            onClick={() =>
              r.focus && !focus
                ? location.assign("/focus?run=" + encodeURIComponent(r.id))
                : open(r.id)
            }
          >
            {r.focus ? <UsersRound /> : <FileText />}
            <span>{r.name}</span>
            <small>{r.status}</small>
            <small>{new Date(r.time).toLocaleDateString()}</small>
            <ChevronRight />
          </button>
        ))
      ) : (
        <div className="desk-empty">
          <FolderClosed />
          <span>
            {focus
              ? "Completed simulations will appear here."
              : "Build a profile to save your first project here."}
          </span>
        </div>
      )}
    </section>
  );
}
