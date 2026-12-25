import { useState } from "react";
import type { Content, TDocumentDefinitions } from "pdfmake/interfaces";
import { FileDown } from "lucide-react";

type Report = {
  id: string;
  title: string;
  summary: string;
  sections: [string, string[]][];
  table?: string[][];
};

const PALETTE = {
  ink: "#0F172A",
  cobalt: "#2563EB",
  violet: "#6D28D9",
  emerald: "#059669",
  amber: "#D97706",
  rose: "#E11D48",
  muted: "#475569",
  surface: "#F1F5FB",
  border: "#DCE4F0",
  white: "#FFFFFF",
} as const;

function lineColor(text: string): string | undefined {
  if (/^Risk\s*·/i.test(text)) return PALETTE.rose;
  if (/^Opportunity\s*·/i.test(text)) return PALETTE.emerald;
  if (/^Constraint\s*·/i.test(text)) return PALETTE.amber;
  return undefined;
}

function headingColor(heading: string): string {
  if (/playbook|proposal|strategy/i.test(heading)) return PALETTE.violet;
  if (/diagnostic|risk/i.test(heading)) return PALETTE.amber;
  if (/evidence|benchmark/i.test(heading)) return PALETTE.emerald;
  return PALETTE.cobalt;
}

export default function Executive({
  id,
  title,
  summary,
  sections,
  table,
}: Report) {
  const [busy, set] = useState(false),
    [error, warn] = useState(false);

  async function download() {
    set(true);
    warn(false);
    try {
      const [pdf, fonts] = await Promise.all([
        import("pdfmake/build/pdfmake"),
        import("pdfmake/build/vfs_fonts"),
      ]);
      const content: Content[] = [
        {
          canvas: [
            {
              type: "rect",
              x: 0,
              y: 0,
              w: 320,
              h: 3,
              color: PALETTE.cobalt,
            },
            {
              type: "rect",
              x: 320,
              y: 0,
              w: 191,
              h: 3,
              color: PALETTE.violet,
            },
          ],
          margin: [0, 0, 0, 14],
        },
        {
          text: "FORESIGHT    ·    DECISION RESEARCH",
          color: PALETTE.cobalt,
          characterSpacing: 1.5,
          fontSize: 8.5,
          bold: true,
        },
        {
          text: title,
          margin: [0, 10, 0, 10],
          fontSize: 22,
          bold: true,
          color: PALETTE.ink,
          lineHeight: 1.16,
        },
        {
          table: {
            widths: ["*"],
            body: [
              [
                {
                  text: summary,
                  fontSize: 11.5,
                  color: PALETTE.ink,
                  fillColor: PALETTE.surface,
                  margin: [12, 9, 12, 9] as [number, number, number, number],
                },
              ],
            ],
          },
          layout: {
            hLineWidth: () => 0,
            vLineWidth: (i: number) => (i === 0 ? 3 : 0),
            vLineColor: () => PALETTE.cobalt,
            paddingLeft: () => 0,
            paddingRight: () => 0,
            paddingTop: () => 0,
            paddingBottom: () => 0,
          },
          margin: [0, 0, 0, 16],
        },
      ];

      if (table && table.length > 0 && table[0].length > 0) {
        content.push({
          table: {
            headerRows: 1,
            keepWithHeaderRows: 1,
            widths: table[0].map((_, i) => (i === 0 ? "*" : 68)),
            body: table.map((row, i) =>
              row.map((text, colIdx) => ({
                text,
                bold: i === 0 || colIdx === 0,
                color: i ? PALETTE.ink : PALETTE.white,
                fillColor: i
                  ? i % 2
                    ? PALETTE.surface
                    : PALETTE.white
                  : PALETTE.ink,
                alignment:
                  colIdx === 0 ? ("left" as const) : ("right" as const),
                margin: [6, 6, 6, 6] as [number, number, number, number],
                fontSize: i === 0 ? 8.5 : 9,
              })),
            ),
          },
          layout: {
            hLineWidth: (i: number) => (i === 0 || i === 1 ? 0 : 0.6),
            vLineWidth: () => 0,
            hLineColor: () => PALETTE.border,
          },
          margin: [0, 0, 0, 8],
        });
      }

      for (const [heading, lines] of sections) {
        if (!lines.length) continue;
        content.push({
          text: heading.toUpperCase(),
          margin: [0, 16, 0, 6],
          bold: true,
          color: headingColor(heading),
          characterSpacing: 0.7,
          fontSize: 9.5,
        });
        content.push({
          canvas: [
            {
              type: "line",
              x1: 0,
              y1: 0,
              x2: 511,
              y2: 0,
              lineWidth: 0.7,
              lineColor: PALETTE.border,
            },
          ],
          margin: [0, 0, 0, 6],
        });
        for (const text of lines.flatMap((line) => line.split("\n"))) {
          if (!text) continue;
          const isLink = /^https?:\/\/\S+$/.test(text);
          const accent = lineColor(text);
          content.push({
            text,
            margin: [0, 0, 0, 4.5],
            ...(isLink
              ? { link: text, color: PALETTE.cobalt }
              : accent
                ? { color: accent }
                : { color: PALETTE.ink }),
          });
        }
      }

      const doc: TDocumentDefinitions = {
        info: { title },
        pageSize: "A4",
        pageMargins: [42, 46, 42, 54],
        defaultStyle: {
          fontSize: 9.8,
          color: PALETTE.ink,
          lineHeight: 1.32,
        },
        content,
        footer: (page, total) => ({
          stack: [
            {
              canvas: [
                {
                  type: "line",
                  x1: 42,
                  y1: 0,
                  x2: 553,
                  y2: 0,
                  lineWidth: 0.6,
                  lineColor: PALETTE.border,
                },
              ],
              margin: [0, 0, 0, 8],
            },
            {
              columns: [
                {
                  text: "Foresight  ·  " + id,
                  fontSize: 8,
                  color: PALETTE.muted,
                  margin: [42, 0, 0, 0],
                },
                {
                  text: `Page ${page} of ${total}`,
                  alignment: "right",
                  fontSize: 8,
                  color: PALETTE.cobalt,
                  bold: true,
                  margin: [0, 0, 42, 0],
                },
              ],
            },
          ],
        }),
      };

      pdf.default
        .createPdf(doc, undefined, undefined, fonts.default)
        .download("foresight-" + id + ".pdf", () => set(false));
    } catch {
      warn(true);
      set(false);
    }
  }

  return (
    <>
      <button
        type="button"
        className="secondary fs-btn fs-btn-secondary fs-btn-sm"
        disabled={busy}
        onClick={download}
      >
        <FileDown size={15} aria-hidden="true" />
        {busy ? "Preparing…" : "Executive PDF"}
      </button>
      {error && <span role="alert">PDF unavailable. Use Print.</span>}
    </>
  );
}
