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
      const ink = "#102C42",
        blue = "#116966";
      const content: Content[] = [
        {
          text: "FORESIGHT    /    DECISION RESEARCH",
          color: blue,
          characterSpacing: 1.5,
          fontSize: 9,
          bold: true,
        },
        { text: title, margin: [0, 12, 0, 8], fontSize: 23, bold: true },
        { text: summary, fontSize: 13, color: blue, margin: [0, 0, 0, 16] },
      ];
      if (table)
        content.push({
          table: {
            headerRows: 1,
            keepWithHeaderRows: 1,
            widths: table[0].map((_, i) => (i === 0 ? "*" : 65)),
            body: table.map((row, i) =>
              row.map((text) => ({
                text,
                bold: i === 0,
                color: i ? ink : "#ffffff",
                fillColor: i ? (i % 2 ? "#EDF4F6" : "#ffffff") : ink,
                margin: [3, 5, 3, 5] as [number, number, number, number],
                fontSize: 9,
              })),
            ),
          },
          layout: "noBorders",
        });
      for (const [heading, lines] of sections) {
        if (!lines.length) continue;
        content.push({
          text: heading,
          margin: [0, 16, 0, 6],
          bold: true,
          color: blue,
          fontSize: 12,
        });
        for (const text of lines.flatMap((line) => line.split("\n")))
          if (text)
            content.push({
              text,
              margin: [0, 0, 0, 5],
              ...(/^https:\/\/\S+$/.test(text)
                ? { link: text, color: blue }
                : {}),
            });
      }
      const doc: TDocumentDefinitions = {
        info: { title },
        pageSize: "A4",
        pageMargins: [42, 48, 42, 52],
        defaultStyle: { fontSize: 10, color: ink, lineHeight: 1.26 },
        content,
        footer: (page, total) => ({
          text:
            "Foresight    /    " + id + "      ·      " + page + " of " + total,
          alignment: "right",
          margin: [0, 12, 42, 0],
          fontSize: 8,
          color: blue,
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
      <button disabled={busy} onClick={download}>
        <FileDown />
        {busy ? "Preparing…" : "Executive PDF"}
      </button>
      {error && <span role="alert">PDF unavailable. Use Print.</span>}
    </>
  );
}
