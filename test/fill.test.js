import { test } from "node:test";
import assert from "node:assert/strict";
import { PDFDocument, StandardFonts } from "pdf-lib";
import { fillPdf, listFields, fitText, toText, sanitize } from "../dist/index.js";

async function formTemplate() {
  const doc = await PDFDocument.create();
  const page = doc.addPage([612, 792]);
  const form = doc.getForm();
  form.createTextField("company").addToPage(page, { x: 50, y: 700, width: 200, height: 20 });
  form.createCheckBox("accredited").addToPage(page, { x: 50, y: 650, width: 15, height: 15 });
  const dd = form.createDropdown("stage");
  dd.addOptions(["Seed", "Series A"]);
  dd.addToPage(page, { x: 50, y: 600, width: 120, height: 20 });
  return doc.save();
}

async function flatTemplate() {
  const doc = await PDFDocument.create();
  doc.addPage([612, 792]);
  return doc.save();
}

async function font() {
  const doc = await PDFDocument.create();
  return doc.embedFont(StandardFonts.Helvetica);
}

test("toText handles common value types", () => {
  assert.equal(toText("a"), "a");
  assert.equal(toText(12), "12");
  assert.equal(toText(true), "Yes");
  assert.equal(toText(["x", "y"]), "x, y");
  assert.equal(toText("  "), null);
  assert.equal(toText(undefined), null);
});

test("listFields reports names, types and options", async () => {
  const fields = await listFields(await formTemplate());
  assert.deepEqual(fields.map((f) => [f.name, f.type]), [
    ["company", "text"],
    ["accredited", "checkbox"],
    ["stage", "dropdown"],
  ]);
  assert.deepEqual(fields[2].options, ["Seed", "Series A"]);
});

test("fills form fields and reports missing and unused keys", async () => {
  const r = await fillPdf(await formTemplate(), { company: "Acme", accredited: true, extra: "x" }, { flatten: false });
  assert.deepEqual(r.filled.sort(), ["accredited", "company"]);
  assert.deepEqual(r.missing, ["stage"]);
  assert.deepEqual(r.unused, ["extra"]);
  const out = await PDFDocument.load(r.pdf);
  const form = out.getForm();
  assert.equal(form.getTextField("company").getText(), "Acme");
  assert.equal(form.getCheckBox("accredited").isChecked(), true);
});

test("flatten removes the form fields", async () => {
  const r = await fillPdf(await formTemplate(), { company: "Acme", stage: "Seed" });
  const out = await PDFDocument.load(r.pdf);
  assert.equal(out.getForm().getFields().length, 0);
});

test("draws layout boxes on a flat PDF", async () => {
  const r = await fillPdf(await flatTemplate(), { title: "Hello" }, {
    layout: { title: { x: 50, y: 50, width: 300, fontSize: 20 }, subtitle: { x: 50, y: 90, width: 300 } },
  });
  assert.deepEqual(r.filled, ["title"]);
  assert.deepEqual(r.missing, ["subtitle"]);
  assert.ok(r.pdf.length > 500);
});

test("fitText keeps the size when the text fits", async () => {
  const f = await font();
  const fit = fitText("Short", f, { x: 0, y: 0, width: 200, fontSize: 12 });
  assert.equal(fit.size, 12);
  assert.equal(fit.shrunk, false);
  assert.deepEqual(fit.lines, ["Short"]);
});

test("fitText shrinks a single line to fit", async () => {
  const f = await font();
  const text = "A fairly long company name, Incorporated";
  const fit = fitText(text, f, { x: 0, y: 0, width: 150, fontSize: 14, minFontSize: 5 });
  assert.ok(fit.shrunk && !fit.truncated);
  assert.ok(f.widthOfTextAtSize(fit.lines[0], fit.size) <= 150);
});

test("fitText wraps and shrinks paragraphs into a box", async () => {
  const f = await font();
  const text = "We help mid-size builders cut closing delays by syncing schedules, purchase orders and crews in one place. ".repeat(3);
  const box = { x: 0, y: 0, width: 200, height: 80, fontSize: 12, minFontSize: 6 };
  const fit = fitText(text, f, box);
  assert.ok(fit.lines.length > 1);
  assert.ok(fit.lines.length * fit.size * 1.2 <= 80.01);
  for (const line of fit.lines) assert.ok(f.widthOfTextAtSize(line, fit.size) <= 200);
});

test("fitText cuts with an ellipsis when nothing fits", async () => {
  const f = await font();
  const fit = fitText("word ".repeat(200), f, { x: 0, y: 0, width: 100, height: 20, fontSize: 10, minFontSize: 8 });
  assert.equal(fit.truncated, true);
  assert.ok(fit.lines.at(-1).endsWith("..."));
});

test("sanitize replaces characters the font can't draw", async () => {
  const f = await font();
  assert.equal(sanitize("Año “Uno” – ✓ 漢", f), "Año “Uno” – ? ?");
});

test("errors clearly when a box points to a missing page", async () => {
  await assert.rejects(
    fillPdf(await flatTemplate(), { a: "x" }, { layout: { a: { page: 3, x: 0, y: 0, width: 10 } } }),
    /page 3/,
  );
});
