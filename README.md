# pdf-template-fill

Fill a PDF template with data, and make the text actually fit.

Most "fill a PDF" tools only work on PDFs with form fields, and they break the moment an answer is longer than the box. `pdf-template-fill` handles both kinds of template:

- **Fillable PDFs:** fills text fields, checkboxes, dropdowns, radio groups and lists by field name.
- **Flat, designed PDFs:** draws each answer into a box you define, wrapping lines and shrinking the font until it fits. If it still doesn't fit at the smallest size you allow, it cuts the text with an ellipsis and tells you which fields were cut.

It runs anywhere Node.js does (servers, serverless functions, scripts), is built on [pdf-lib](https://github.com/Hopding/pdf-lib), and has no native dependencies.

## Install

```sh
npm install github:moisescenteno21/pdf-template-fill
```

## Quick start (command line)

```sh
# See which fields a fillable PDF has
npx pdf-template-fill fields form.pdf

# Fill it
npx pdf-template-fill fill form.pdf answers.json --out filled.pdf

# Fill a flat, designed PDF using a layout file
npx pdf-template-fill fill teaser.pdf answers.json --layout layout.json --out filled.pdf
```

After filling, the command reports what happened, for example:

```
Saved filled.pdf
Filled 18 field(s).
Shrunk to fit: highlights
No value for: valuation
Unknown keys in data: ceo_name
```

## Quick start (code)

```js
import { readFile, writeFile } from "node:fs/promises";
import { fillPdf } from "pdf-template-fill";

const template = await readFile("teaser.pdf");
const layout = JSON.parse(await readFile("layout.json", "utf8"));

const report = await fillPdf(template, {
  company: "Northwind Modular Homes",
  overview: "Northwind designs and builds modular homes in a factory...",
  revenue: "$6.2M",
}, { layout });

await writeFile("filled.pdf", report.pdf);
console.log(report.shrunk, report.truncated, report.missing);
```

## Layout files

A layout maps each data key to a box on the page. Units are PDF points (72 per inch; a US Letter page is 612 × 792). `x` and `y` are the box's **top-left corner, measured from the top-left of the page**, the same way you'd measure in a design tool.

```json
{
  "company":  { "x": 40, "y": 34, "width": 380, "height": 34, "fontSize": 26, "minFontSize": 14, "font": "Helvetica-Bold", "multiline": false },
  "overview": { "x": 40, "y": 160, "width": 532, "height": 62, "fontSize": 11, "minFontSize": 7 },
  "revenue":  { "x": 432, "y": 268, "width": 140, "fontSize": 10, "align": "right" }
}
```

| Option | Default | What it does |
| --- | --- | --- |
| `page` | `0` | Zero-based page number |
| `x`, `y` | required | Top-left corner of the box, in points from the page's top-left |
| `width` | required | Box width |
| `height` | none | Box height. With a height, text wraps onto several lines |
| `fontSize` | `11` | Largest size to try |
| `minFontSize` | `6` | Smallest size before text is cut with "..." |
| `lineHeight` | `1.2` | Line spacing as a multiple of the font size |
| `align` | `left` | `left`, `center` or `right` |
| `multiline` | `true` if `height` is set | Set `false` to keep one line and shrink instead of wrapping |
| `font` | `Helvetica` | `Helvetica`, `Helvetica-Bold`, `Helvetica-Oblique`, `Times-Roman`, `Times-Bold`, `Courier`, `Courier-Bold` |
| `color` | black | `[r, g, b]`, each from 0 to 1 |

Line breaks in your data (`\n`) are kept, so bullet lists work: start each line with `• `.

## Values

- Strings and numbers are drawn as text. Arrays are joined with `, `. `true`/`false` become `Yes`/`No` in text boxes.
- Checkboxes are checked by `true`, `"yes"`, `"x"`, `"1"` or `"on"`.
- Empty strings, `null` and missing keys are reported in `missing` and left blank.
- The standard PDF fonts cover English and Western European languages (including Spanish accents and curly quotes). Characters they can't draw are replaced with `?` instead of crashing.

## API

### `fillPdf(template, data, options?)`

- `template`: the PDF as a `Uint8Array` or `ArrayBuffer`
- `data`: an object of field name to value
- `options.layout`: boxes for flat PDFs (see above)
- `options.flatten`: bake form fields into the page so they can't be edited (default `true`)

Returns `{ pdf, filled, missing, unused, shrunk, truncated }`.

### `listFields(template)`

Returns the form fields in a PDF: `{ name, type, options? }[]`.

### `fitText(text, font, box)`

The fitting logic on its own, if you draw with pdf-lib yourself. Returns `{ lines, size, shrunk, truncated }`.

## Example

`examples/` has a one-page investor teaser: a flat template, a layout file and sample data for a fictional company.

```sh
npm install
npm run build
node examples/make-template.mjs
node dist/cli.js fill examples/teaser-template.pdf examples/teaser-data.json \
  --layout examples/teaser-layout.json --out examples/teaser-filled.pdf
```

## Roadmap

- Custom TTF/OTF fonts (for non-Latin scripts)
- Images and signatures in boxes
- A visual tool to draw layout boxes on a PDF instead of measuring them

Ideas and pull requests are welcome. Please open an issue first for anything large.

## Development

```sh
npm install
npm test
```

## License

MIT © Moises Centeno
