// Compila la web de la posada: fotos WebP, sitio.js (React de producción) e index.html con el texto ya puesto.
// Uso, dentro de compilar/:  npm ci  (la primera vez)  y luego  npm run compilar
import { build } from "esbuild";
import sharp from "sharp";
import { createHash } from "node:crypto";
import { createRequire } from "node:module";
import { existsSync } from "node:fs";
import { mkdir, readFile, readdir, rm, writeFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import path from "node:path";

const AQUI = path.dirname(fileURLToPath(import.meta.url));
const WEB = path.join(AQUI, "..", "project");
const huella = (datos) => createHash("sha256").update(datos).digest("hex").slice(0, 8);

/* 1. Fotos: cada original de fotos/ sale en varios anchos en fotos/web/. El nombre lleva la huella del
      original, así una foto cambiada nunca se confunde con la que el navegador tenía guardada. */
const ANCHOS = [400, 640, 800, 1080, 1440];
const CALIDAD = 74;
const DESTINO = path.join(WEB, "fotos", "web");
await mkdir(DESTINO, { recursive: true });
const FOTOS = {}, vigentes = new Set();
for (const archivo of (await readdir(path.join(WEB, "fotos"))).filter((f) => f.endsWith(".jpg")).sort()) {
  const nombre = archivo.replace(/\.jpg$/, "");
  const original = await readFile(path.join(WEB, "fotos", archivo));
  const { width: w, height: h } = await sharp(original).metadata();
  const anchos = [...new Set([...ANCHOS.filter((a) => a < w), Math.min(w, ANCHOS.at(-1))])];
  const v = huella(original);
  FOTOS[nombre] = { v, w, h, anchos };
  await Promise.all(anchos.map(async (a) => {
    const salida = `${nombre}-${v}-${a}.webp`;
    vigentes.add(salida);
    if (existsSync(path.join(DESTINO, salida))) return;
    await writeFile(path.join(DESTINO, salida), await sharp(original).resize(a).webp({ quality: CALIDAD, effort: 6 }).toBuffer());
  }));
}
for (const f of await readdir(DESTINO)) if (f.endsWith(".webp") && !vigentes.has(f)) await rm(path.join(DESTINO, f));

/* 2. Código: los archivos se unen en este orden, el mismo en que antes los cargaba la página. */
const FUENTES = ["tweaks-panel.jsx", "icons.jsx", "fotos.jsx", "data.jsx", "sections-hero.jsx", "mapa-datos.js",
                 "mapa.jsx", "sections-rest.jsx", "sections-info.jsx", "app.jsx"];
const codigo = (await Promise.all(FUENTES.map((f) => readFile(path.join(WEB, f), "utf8")))).join("\n");
const compila = async (contenido, opciones) => (await build({
  stdin: { contents: contenido, loader: "jsx", resolveDir: AQUI },
  bundle: true, minify: true, write: false, charset: "utf8", legalComments: "none",
  define: { "process.env.NODE_ENV": '"production"', __FOTOS__: JSON.stringify(FOTOS) },
  ...opciones,
})).outputFiles[0].text;

const js = await compila(`import React from "react"; import * as ReactDOM from "react-dom/client";
${codigo}
ReactDOM.hydrateRoot(document.getElementById("root"), <App />);`, { target: "es2019", format: "iife" });

/* 3. HTML: la misma página, dibujada aquí en vez de en el teléfono del visitante. */
const servidor = await compila(`import React from "react"; import { renderToString } from "react-dom/server";
${codigo}
module.exports = { html: renderToString(<App />), raiz: atributosRaiz(TWEAK_DEFAULTS) };`, { platform: "node", format: "cjs" });
globalThis.window = globalThis;
const modulo = { exports: {} };
new Function("module", "exports", "require", servidor)(modulo, modulo.exports, createRequire(import.meta.url));

// styles.css busca textos como [style*="gap: 64"], con el espacio que pone el navegador. React no lo pone al
// generar HTML: sin esto, las reglas de teléfono no se aplicarían.
const html = modulo.exports.html.replace(/ style="([^"]*)"/g,
  (_, s) => ` style="${s.replace(/(^|;)([\w-]+):/g, (_, sep, prop) => `${sep && "; "}${prop}: `)};"`);
// Las variables van en un <style> y no en <html style="…">: son largas y dejarían el <meta charset> más allá de los
// primeros 1024 bytes, donde algunos navegadores ya no lo buscan (el servidor no manda la codificación).
const { datos, variables } = modulo.exports.raiz;
const raiz = Object.entries(datos).map(([k, x]) => `data-${k}="${x}"`).join(" ");
const enCss = Object.entries(variables).map(([k, x]) => `${k}: ${x};`).join(" ");

const css = await readFile(path.join(WEB, "styles.css"));
const partes = { RAIZ: raiz, VARIABLES: enCss, CSS: `styles.css?v=${huella(css)}`, JS: `sitio.js?v=${huella(js)}`, HTML: html };
const pagina = (await readFile(path.join(AQUI, "plantilla.html"), "utf8")).replace(/{{(\w+)}}/g, (_, k) => partes[k]);

await writeFile(path.join(WEB, "sitio.js"), js);
await writeFile(path.join(WEB, "index.html"), pagina);
console.log(`Listo: index.html ${(pagina.length / 1000).toFixed(0)} KB, sitio.js ${(js.length / 1000).toFixed(0)} KB, ${vigentes.size} fotos WebP`);
