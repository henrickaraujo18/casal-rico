// Publicação sem o envio de arquivos estáticos da Cloudflare: copia .open-next/assets para dentro
// do próprio Worker (módulos binários) e gera um Worker que os serve antes de chamar o do OpenNext.
// Uso: npx opennextjs-cloudflare build && node scripts/embutir-arquivos.mjs && npx wrangler deploy -c wrangler.embutido.jsonc
import { copyFileSync, mkdirSync, readdirSync, rmSync, statSync, writeFileSync } from "node:fs";
import { extname, join, relative } from "node:path";

const RAIZ = ".open-next/assets";
const DESTINO = ".open-next/embutir";
const TIPOS = {
  ".js": "text/javascript; charset=utf-8", ".css": "text/css; charset=utf-8", ".png": "image/png", ".svg": "image/svg+xml",
  ".ico": "image/x-icon", ".json": "application/json", ".txt": "text/plain; charset=utf-8", ".woff2": "font/woff2",
  ".webmanifest": "application/manifest+json", ".html": "text/html; charset=utf-8", ".map": "application/json",
};

const arquivos = [];
(function andar(dir) {
  for (const n of readdirSync(dir)) {
    const p = join(dir, n);
    if (statSync(p).isDirectory()) andar(p);
    else arquivos.push(p);
  }
})(RAIZ);

rmSync(DESTINO, { recursive: true, force: true });
mkdirSync(DESTINO, { recursive: true });
const imports = [];
const entradas = [];
arquivos.forEach((p, i) => {
  copyFileSync(p, join(DESTINO, `${i}.bin`));
  imports.push(`import a${i} from "./embutir/${i}.bin";`);
  const rota = "/" + relative(RAIZ, p).split("\\").join("/");
  entradas.push(`  ${JSON.stringify(rota)}: [a${i}, ${JSON.stringify(TIPOS[extname(p)] ?? "application/octet-stream")}],`);
});

writeFileSync(
  ".open-next/embutido.mjs",
  `// gerado por scripts/embutir-arquivos.mjs
import worker from "./worker.js";
${imports.join("\n")}

const ARQUIVOS = {
${entradas.join("\n")}
};

function servir(request) {
  const url = new URL(request.url);
  const a = ARQUIVOS[url.pathname];
  if (!a) return new Response("Not found", { status: 404 });
  const imutavel = url.pathname.startsWith("/_next/static/");
  return new Response(request.method === "HEAD" ? null : a[0], {
    headers: { "content-type": a[1], "cache-control": imutavel ? "public, max-age=31536000, immutable" : "public, max-age=3600" },
  });
}
const ASSETS = { fetch: (r) => servir(r instanceof Request ? r : new Request(r)) };

export default {
  async fetch(request, env, ctx) {
    const url = new URL(request.url);
    if ((request.method === "GET" || request.method === "HEAD") && ARQUIVOS[url.pathname]) return servir(request);
    return worker.fetch(request, { ...env, ASSETS }, ctx);
  },
};
`,
);
console.log(`${arquivos.length} arquivos embutidos`);
