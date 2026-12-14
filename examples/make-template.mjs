// Builds examples/teaser-template.pdf (a flat, designed one-page investor teaser)
// and examples/teaser-layout.json (where each answer goes on it).
// Run: node examples/make-template.mjs
import { writeFile } from "node:fs/promises";
import { PDFDocument, StandardFonts, rgb } from "pdf-lib";

const W = 612, H = 792;
const navy = rgb(0.06, 0.1, 0.24);
const panel = rgb(0.95, 0.96, 0.98);
const accent = rgb(0.23, 0.31, 0.85);
const grey = rgb(0.4, 0.43, 0.5);

const layout = {
  company:      { x: 40,  y: 34,  width: 380, height: 34, fontSize: 26, minFontSize: 14, font: "Helvetica-Bold", color: [1, 1, 1], multiline: false },
  tagline:      { x: 40,  y: 74,  width: 380, fontSize: 12, minFontSize: 8, color: [0.82, 0.86, 1] },
  overview:     { x: 40,  y: 160, width: 532, height: 62, fontSize: 11, minFontSize: 7 },
  founded:      { x: 140, y: 268, width: 140, fontSize: 10 },
  location:     { x: 140, y: 290, width: 140, fontSize: 10 },
  industry:     { x: 140, y: 312, width: 140, fontSize: 10 },
  employees:    { x: 140, y: 334, width: 140, fontSize: 10 },
  stage:        { x: 140, y: 356, width: 140, fontSize: 10 },
  revenue:      { x: 432, y: 268, width: 140, fontSize: 10, align: "right" },
  ebitda:       { x: 432, y: 290, width: 140, fontSize: 10, align: "right" },
  growth:       { x: 432, y: 312, width: 140, fontSize: 10, align: "right" },
  raise:        { x: 432, y: 334, width: 140, fontSize: 10, align: "right", font: "Helvetica-Bold" },
  valuation:    { x: 432, y: 356, width: 140, fontSize: 10, align: "right" },
  highlights:   { x: 40,  y: 422, width: 532, height: 150, fontSize: 11, minFontSize: 7 },
  useOfFunds:   { x: 40,  y: 616, width: 532, height: 56, fontSize: 11, minFontSize: 7 },
  contactName:  { x: 40,  y: 728, width: 180, fontSize: 10, font: "Helvetica-Bold" },
  contactEmail: { x: 230, y: 728, width: 200, fontSize: 10 },
  contactPhone: { x: 440, y: 728, width: 132, fontSize: 10, align: "right" },
};

const doc = await PDFDocument.create();
const page = doc.addPage([W, H]);
const reg = await doc.embedFont(StandardFonts.Helvetica);
const bold = await doc.embedFont(StandardFonts.HelveticaBold);
// Helpers take top-left coordinates, like the layout file.
const rect = (x, y, w, h, color) => page.drawRectangle({ x, y: H - y - h, width: w, height: h, color });
const label = (t, x, y, opts = {}) =>
  page.drawText(t, { x, y: H - y - 9, size: opts.size ?? 9, font: opts.font ?? bold, color: opts.color ?? grey });

rect(0, 0, W, 112, navy);
label("Confidential investment teaser", 420, 40, { color: rgb(0.7, 0.75, 0.95), size: 9 });
rect(0, 112, W, 4, accent);

label("Overview", 40, 140, { color: accent, size: 11 });
label("Company facts", 40, 244, { color: accent, size: 11 });
label("Financials", 332, 244, { color: accent, size: 11 });
rect(30, 260, 260, 116, panel);
rect(322, 260, 260, 116, panel);
for (const [t, y] of [["Founded", 268], ["Location", 290], ["Industry", 312], ["Employees", 334], ["Stage", 356]]) label(t, 40, y - 1.5);
for (const [t, y] of [["Revenue (TTM)", 268], ["EBITDA", 290], ["YoY growth", 312], ["Raising", 334], ["Pre-money valuation", 356]]) label(t, 332, y - 1.5);
label("Investment highlights", 40, 400, { color: accent, size: 11 });
label("Use of funds", 40, 594, { color: accent, size: 11 });
rect(0, 700, W, 1, rgb(0.85, 0.87, 0.92));
label("Contact", 40, 710, { color: accent, size: 9 });
page.drawText("This summary is for discussion only and is not an offer to sell securities.", {
  x: 40, y: 22, size: 8, font: reg, color: grey,
});

await writeFile(new URL("./teaser-template.pdf", import.meta.url), await doc.save());
await writeFile(new URL("./teaser-layout.json", import.meta.url), "{\n" + Object.entries(layout).map(([k, v]) => `  "${k}": ${JSON.stringify(v)}`).join(",\n") + "\n}\n");
console.log("Wrote examples/teaser-template.pdf and examples/teaser-layout.json");
