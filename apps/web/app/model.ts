export function printReport(mode: "printBrief" | "printMarket") {
  document.body.classList.remove("printBrief", "printMarket");
  document.body.classList.add(mode);
  window.addEventListener(
    "afterprint",
    () => document.body.classList.remove(mode),
    { once: true },
  );
  window.print();
}
export const fields = {
  offer: "Product or offer",
  audience: "Audience",
  price: "Price",
  currency: "Currency",
  cost: "Cost per unit",
  capacity: "Capacity",
  eligibility: "Eligibility",
  alternatives: "Alternatives",
};
export type Field = keyof typeof fields;
export type Fact = { value: string; source?: string; part?: number };
export type Suggestion = { field: Field; value: string; part: number };
export type Source = {
  id: string;
  kind: "text" | "file" | "url" | "research";
  research?: import("./research").Research;
  name: string;
  created: string;
  parts: { location: string; text: string }[];
  suggestions: Suggestion[];
};
export type Summary = {
  id: string;
  updated: string;
  objective: string;
  question: string;
  confirmed: string | null;
};
export type Project = Summary & {
  revision: number;
  facts: Partial<Record<Field, Fact>>;
  sources: Source[];
  comparisons?: import("./compare").Snapshot[];
};
export async function request<T>(
  path: string,
  method = "GET",
  body?: unknown,
): Promise<T> {
  const form = body instanceof FormData;
  const res = await fetch("/api/projects" + path, {
    method,
    cache: "no-store",
    headers: {
      "X-Foresight": "workspace",
      "X-Foresight-Access": sessionStorage.getItem("foresight-access") || "",
      ...(!form && body ? { "Content-Type": "application/json" } : {}),
    },
    body: form ? body : JSON.stringify(body),
  });
  const result = await res.json().catch(() => null);
  if (!res.ok || !result)
    throw new Error(
      result?.detail || "The evidence service is unavailable. Please retry.",
    );
  return result;
}
export const date = (value: string) =>
  new Date(value).toLocaleString(undefined, {
    day: "numeric",
    month: "short",
    year: "numeric",
    hour: "numeric",
    minute: "2-digit",
  });
export const fieldNames = Object.keys(fields) as Field[];
