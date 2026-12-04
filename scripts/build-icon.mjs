import { readFile, writeFile } from "node:fs/promises";
import { Resvg } from "@resvg/resvg-js";

const source = await readFile(new URL("../assets/logo.svg", import.meta.url), "utf8");
// The original SVG uses an alpha mask, but resvg rasterizes it as luminance.
// White preserves the same shape while making the mask portable between renderers.
const compatible = source.replace(
  /(<mask id="mask0_16_7375"[\s\S]*?<path[^>]*?)fill="url\(#paint2_linear_16_7375\)"/,
  '$1fill="white"',
);
// Rasterize before padding: changing the SVG root viewBox changes mask/filter
// resolution in resvg and can hide the gradient even with a normalized mask.
const artwork = new Resvg(compatible, { fitTo: { mode: "height", value: 400 } }).render();
const square = `<svg width="512" height="512" xmlns="http://www.w3.org/2000/svg">
<image x="${(512 - artwork.width) / 2}" y="56" width="${artwork.width}" height="400"
href="data:image/png;base64,${artwork.asPng().toString("base64")}"/>
</svg>`;
await writeFile(new URL("../assets/icon.png", import.meta.url), new Resvg(square).render().asPng());
console.log("Generated the color Cysuo icon from the packaged SVG.");
