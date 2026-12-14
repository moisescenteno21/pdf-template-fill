#!/usr/bin/env node
import { readFile, writeFile } from "node:fs/promises";
import { parseArgs } from "node:util";
import { fillPdf, listFields, type Layout, type Value } from "./index.js";

const HELP = `pdf-template-fill: fill a PDF template with data

Usage:
  pdf-template-fill fill <template.pdf> <data.json> [--layout layout.json] [--out filled.pdf] [--no-flatten]
  pdf-template-fill fields <template.pdf>

Commands:
  fill     Fill form fields and layout boxes, then save the result.
  fields   List the fillable form fields in a PDF.

Options:
  -l, --layout <file>   JSON boxes for drawing text onto a flat PDF.
  -o, --out <file>      Output path. Default: <template>-filled.pdf
      --no-flatten      Keep form fields editable.
  -h, --help            Show this help.
`;

async function readJson<T>(path: string): Promise<T> {
  try {
    return JSON.parse(await readFile(path, "utf8")) as T;
  } catch (e) {
    throw new Error(`Couldn't read JSON from ${path}: ${(e as Error).message}`);
  }
}

async function main(argv: string[]): Promise<number> {
  const { values, positionals } = parseArgs({
    args: argv,
    allowPositionals: true,
    options: {
      layout: { type: "string", short: "l" },
      out: { type: "string", short: "o" },
      "no-flatten": { type: "boolean" },
      help: { type: "boolean", short: "h" },
    },
  });

  const [cmd, template, dataPath] = positionals;
  if (values.help || !cmd) {
    process.stdout.write(HELP);
    return values.help ? 0 : 1;
  }

  if (cmd === "fields") {
    if (!template) throw new Error("Missing <template.pdf>.");
    const fields = await listFields(await readFile(template));
    if (!fields.length) {
      console.log("No fillable fields. Use a layout file to draw text onto this PDF.");
      return 0;
    }
    for (const f of fields) {
      console.log(`${f.name}\t${f.type}${f.options ? "\t" + f.options.join(" | ") : ""}`);
    }
    return 0;
  }

  if (cmd === "fill") {
    if (!template || !dataPath) throw new Error("Usage: fill <template.pdf> <data.json>");
    const data = await readJson<Record<string, Value>>(dataPath);
    const layout = values.layout ? await readJson<Layout>(values.layout) : undefined;
    const report = await fillPdf(await readFile(template), data, {
      layout,
      flatten: !values["no-flatten"],
    });
    const out = values.out ?? template.replace(/\.pdf$/i, "") + "-filled.pdf";
    await writeFile(out, report.pdf);
    console.log(`Saved ${out}`);
    console.log(`Filled ${report.filled.length} field(s).`);
    if (report.shrunk.length) console.log(`Shrunk to fit: ${report.shrunk.join(", ")}`);
    if (report.truncated.length) console.warn(`Cut short (didn't fit): ${report.truncated.join(", ")}`);
    if (report.missing.length) console.warn(`No value for: ${report.missing.join(", ")}`);
    if (report.unused.length) console.warn(`Unknown keys in data: ${report.unused.join(", ")}`);
    return 0;
  }

  throw new Error(`Unknown command "${cmd}". Run with --help.`);
}

main(process.argv.slice(2)).then(
  (code) => process.exit(code),
  (err) => {
    console.error(`Error: ${(err as Error).message}`);
    process.exit(1);
  },
);
