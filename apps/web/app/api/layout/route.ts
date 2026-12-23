import { NextRequest, NextResponse } from "next/server";
import { z } from "zod/v4";
import { layoutRequest, plan } from "../../catalog";
import type { Project } from "../../model";

const fail = (detail: string, status: number) =>
  NextResponse.json({ detail }, { status });
const active = new Set<string>();
export async function POST(req: NextRequest) {
  const cookie = req.cookies.get("foresight_workspace")?.value;
  if (
    req.headers.get("x-foresight") !== "workspace" ||
    !cookie ||
    !/^[a-f0-9]{64}$/.test(cookie)
  )
    return fail("Open your workspace first.", 403);
  if (Number(req.headers.get("content-length")) > 8192)
    return fail("Question too long.", 413);
  const parsed = layoutRequest.safeParse(await req.json().catch(() => null));
  if (!parsed.success)
    return fail("Check your question and reload the comparison.", 422);
  const { project, revision, version, ...context } = parsed.data;
  const read = async () => {
    const api = process.env.FORESIGHT_API || "http://127.0.0.1:8173";
    const res = await fetch(api + "/api/projects/" + project, {
      headers: { cookie: "foresight_workspace=" + cookie },
      cache: "no-store",
      signal: AbortSignal.timeout(5000),
    });
    if (!res.ok) return false;
    const doc: Project = await res.json();
    return (
      doc.revision === revision &&
      !!doc.confirmed &&
      (!version || doc.comparisons?.some((s) => s.version === version))
    );
  };
  if (active.has(cookie) || active.size >= 2)
    return fail("The model is busy. Try again shortly.", 429);
  active.add(cookie);
  try {
    if (!(await read()))
      return fail("Reopen the current comparison before asking.", 409);
    const signal = AbortSignal.any([req.signal, AbortSignal.timeout(90000)]);
    const api = process.env.FORESIGHT_API || "http://127.0.0.1:8173";
    const response = await fetch(
      api + "/api/projects/" + project + "/comparison-layout",
      {
        method: "POST",
        signal,
        cache: "no-store",
        redirect: "error",
        headers: {
          "Content-Type": "application/json",
          "X-Foresight": "workspace",
          "X-Foresight-Access": req.headers.get("X-Foresight-Access") || "",
          cookie: "foresight_workspace=" + cookie,
        },
        body: JSON.stringify({ revision, ...context }),
      },
    );
    if (!response.ok)
      return fail(
        "Check AI settings or choose a panel manually.",
        response.status,
      );
    const data = await response.json();
    const content = z.string().max(1500).safeParse(data.message?.content);
    const result =
      content.success &&
      data.done === true &&
      data.done_reason !== "length" &&
      plan.safeParse(
        (() => {
          try {
            return JSON.parse(content.data);
          } catch {
            return null;
          }
        })(),
      );
    if (result && result.success) {
      if (!(await read()))
        return fail("The project changed. Reopen it to refresh.", 409);
      return NextResponse.json(result.data, {
        headers: { "Cache-Control": "private, no-store" },
      });
    }
    return fail("The model returned an invalid layout.", 502);
  } catch {
    return fail("Could not reach the API or model provider.", 503);
  } finally {
    active.delete(cookie);
  }
}
