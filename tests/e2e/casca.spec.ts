import { expect, test } from "@playwright/test";

test("celular: 5 links e sem rolagem lateral", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/painel");
  await expect(page.locator("nav a")).toHaveCount(5);
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390);
});

test("computador: navegação à esquerda", async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 800 });
  await page.goto("/painel");
  const left = await page.locator("nav").evaluate((n) => n.getBoundingClientRect().left);
  expect(left).toBeLessThan(50);
});
