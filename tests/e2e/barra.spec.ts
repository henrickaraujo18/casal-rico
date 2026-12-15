import { expect, test, type Page } from "@playwright/test";
import { semear } from "./semente";

let limpar: (() => Promise<void>) | undefined;
test.afterEach(async () => limpar?.());

const caixa = (p: Page, sel: string) => p.locator(sel).first().evaluate((e) => e.getBoundingClientRect().toJSON() as DOMRect);

for (const largura of [360, 390]) {
  test(`barra inferior em ${largura}px: Lançar inteiro e nada encavalado`, async ({ page, context }) => {
    ({ limpar } = await semear(context));
    await page.setViewportSize({ width: largura, height: 780 });
    await page.goto("/painel");
    const nav = page.getByRole("navigation", { name: "Seções" });
    // o botão Lançar aparece inteiro: o ponto no topo do botão é o próprio botão
    const b = await caixa(page, "nav a.plus .b");
    const noTopo = await page.evaluate(([x, y]) => document.elementFromPoint(x, y)?.closest("a.plus") !== null, [b.x + b.width / 2, b.y + 3]);
    expect(noTopo).toBe(true);
    expect(b.y).toBeGreaterThanOrEqual(0);
    // itens visíveis não se sobrepõem e o texto cabe em cada um
    const itens = await nav.locator("a:visible, button.mais-btn:visible").evaluateAll((els) =>
      els.map((e) => ({ r: e.getBoundingClientRect().toJSON() as DOMRect, cabe: e.scrollWidth <= e.clientWidth + 1 })),
    );
    expect(itens).toHaveLength(6);
    for (const [i, it] of itens.entries()) {
      expect(it.cabe, `item ${i} cabe`).toBe(true);
      if (i) expect(it.r.x, `item ${i} depois do anterior`).toBeGreaterThanOrEqual(itens[i - 1].r.x + itens[i - 1].r.width - 0.5);
    }
  });
}

test("barra minimiza ao centro rolando para baixo e volta rolando para cima", async ({ page, context }) => {
  ({ limpar } = await semear(context));
  await page.setViewportSize({ width: 390, height: 780 });
  await page.goto("/painel");
  const nav = page.getByRole("navigation", { name: "Seções" });
  await expect(nav).toHaveAttribute("data-mini", "false");
  await page.waitForLoadState("networkidle"); // a página já é interativa (o ouvinte de rolagem está ligado)
  await page.mouse.move(195, 300);
  await page.mouse.wheel(0, 900);
  await expect.poll(() => page.evaluate(() => scrollY), { message: "a página rolou" }).toBeGreaterThan(100);
  await expect(nav).toHaveAttribute("data-mini", "true");
  await page.waitForTimeout(500);
  const r = await caixa(page, "nav");
  expect(r.width).toBeLessThan(390 * 0.75);
  expect(Math.abs(r.x + r.width / 2 - 195)).toBeLessThan(3);
  await expect(nav.locator("a.plus")).toBeVisible();
  await page.mouse.wheel(0, -300);
  await expect.poll(() => page.evaluate(() => scrollY)).toBeLessThan(800);
  await expect(nav).toHaveAttribute("data-mini", "false");
  await page.waitForTimeout(500);
  expect((await caixa(page, "nav")).width).toBeGreaterThan(390 * 0.9);
});

test("computador: menu lateral não minimiza", async ({ page, context }) => {
  ({ limpar } = await semear(context));
  await page.setViewportSize({ width: 1280, height: 800 });
  await page.goto("/painel");
  await page.mouse.wheel(0, 900);
  await page.waitForTimeout(400);
  await expect(page.getByRole("navigation", { name: "Seções" })).toHaveAttribute("data-mini", "false");
});
