"use client";
import { useState, useEffect, useRef, type FormEvent } from "react";
import {
  ArrowRight,
  ChevronRight,
  Fingerprint,
  Folder,
  LoaderCircle,
  RotateCw,
  X,
} from "lucide-react";
import { type Project, type Summary, request, date } from "./model";
import Studio from "./studio";

function Waves() {
  return (
    <svg
      viewBox="0 0 530 270"
      preserveAspectRatio="xMidYMid slice"
      className="waves"
      aria-hidden
    >
      <defs>
        <linearGradient id="line">
          <stop stopColor="#cdeeff" stopOpacity="0" />
          <stop offset=".55" stopColor="#98f1c0" />
          <stop offset="1" stopColor="#ecfb7d" />
        </linearGradient>
      </defs>
      {Array.from({ length: 55 }, (_, i) => (
        <path
          key={i}
          fill="none"
          stroke="url(#line)"
          opacity={0.42 + i * 0.008}
          strokeWidth={1.4}
          d={
            "M -40 " +
            (240 - i * 1.9) +
            " C 202 " +
            (302 - i * 6.9) +
            " 218 " +
            (-240 + i * 12.5) +
            " 555 " +
            (55 + i * 3.5)
          }
        />
      ))}
    </svg>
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
  create: (q: string, o: string) => void;
  busy: boolean;
}) {
  const [question, setQ] = useState(""),
    [objective, setO] = useState("");
  function submit(event: FormEvent) {
    event.preventDefault();
    if (question.trim() && objective.trim())
      create(question.trim(), objective.trim());
  }
  return (
    <>
      <div className="hero">
        <Waves />
        <div className="heroContent">
          <div className="cap">
            <span className="signal" /> Decision studio
          </div>
          <h1>Start with a decision.</h1>
          <p>Organize the evidence behind your next launch.</p>
        </div>
      </div>
      <form className="new card" onSubmit={submit} id="new">
        <div className="formTop">
          <h2>New project</h2>
          <span>Step 1 of 2</span>
        </div>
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
            placeholder="Define your objective or the outcome you want to measure"
            value={objective}
            onChange={(e) => setO(e.target.value)}
          />
        </label>
        <div className="between action">
          <span>Next, add sources and confirm the facts.</span>
          <button
            className="primary"
            disabled={busy || !question.trim() || !objective.trim()}
          >
            Create project <ArrowRight />
          </button>
        </div>
      </form>
      <section className="recent">
        <div className="formTop">
          <h2>
            Your projects <span className="count">{list.length}</span>
          </h2>
          <span>Saved in this workspace</span>
        </div>
        {list.length ? (
          list.map((row) => (
            <button
              key={row.id}
              disabled={busy}
              className="project card"
              onClick={() => open(row.id)}
            >
              <Folder />
              <div>
                <strong>{row.question}</strong>
                <span>{date(row.updated)}</span>
              </div>
              <span className={row.confirmed ? "tag ok" : "tag"}>
                {row.confirmed ? "Confirmed" : "Draft"}
              </span>
              <ChevronRight />
            </button>
          ))
        ) : (
          <div className="empty">
            <Folder />
            Your saved projects will appear here.
          </div>
        )}
      </section>
    </>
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
              <rect width="38" height="38" rx="12" fill="#113f35" />
              <path
                d="M9 10h22l-4 5H9zm0 8h16l-4 5H9zm0 8h10l-4 5H9z"
                fill="#dbfba2"
              />
            </svg>
            Foresight
          </button>
          <div className="headActions">
            {project && (
              <button onClick={home} disabled={!!busy}>
                <Folder /> All projects
              </button>
            )}
            <button
              className="workspace"
              onClick={() => setPrivacy(!privacy)}
              aria-expanded={privacy}
            >
              <Fingerprint /> Browser workspace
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
              create={(question, objective) =>
                run("Creating project", async () =>
                  show(
                    await request<Project>("", "POST", { question, objective }),
                  ),
                )
              }
            />
          ))}
      </main>
    </>
  );
}
