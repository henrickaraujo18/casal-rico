// Gera os ícones do app (gradiente cônico do logo + dois anéis entrelaçados) com o Chromium do Playwright.
// Uso: node scripts/gerar-icones.mjs
import { chromium } from "playwright";

const html = (tam, maskable, raio) => `<!doctype html><html><body style="margin:0;background:transparent">
<div style="width:${tam}px;height:${tam}px;border-radius:${maskable ? 0 : raio}px;background:conic-gradient(from 200deg,#14b8a6,#3b82f6,#ff6b5a,#14b8a6);display:grid;place-items:center;overflow:hidden;position:relative">
  <div style="position:absolute;inset:0;background:radial-gradient(circle at 30% 25%,rgb(255 255 255/.35),transparent 55%)"></div>
  <svg viewBox="0 0 100 100" width="${tam * (maskable ? 0.5 : 0.62)}" height="${tam * (maskable ? 0.5 : 0.62)}" style="position:relative">
    <circle cx="38" cy="50" r="24" fill="none" stroke="#fff" stroke-width="8"/>
    <circle cx="62" cy="50" r="24" fill="none" stroke="#fff" stroke-width="8" opacity=".9"/>
  </svg>
</div></body></html>`;

const navegador = await chromium.launch({ executablePath: process.env.PW_CHROMIUM ?? "/opt/pw-browsers/chromium" });
const pagina = await navegador.newPage();
for (const [arquivo, tam, maskable, raio] of [
  ["public/icone-192.png", 192, false, 44],
  ["public/icone-512.png", 512, false, 116],
  ["public/icone-maskable-512.png", 512, true, 0],
  ["src/app/apple-icon.png", 180, true, 0],
  ["src/app/icon.png", 64, false, 15],
]) {
  await pagina.setViewportSize({ width: tam, height: tam });
  await pagina.setContent(html(tam, maskable, raio));
  await pagina.screenshot({ path: arquivo, omitBackground: true });
}
await navegador.close();
console.log("ícones gerados");
