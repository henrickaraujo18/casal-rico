import { describe, expect, test } from "vitest";
import { dividirParcelas, formatBRL, formatBRLCurto, parseValor } from "@/dominio/dinheiro";

describe("parseValor", () => {
  test.each([
    ["1.234,56", 123456],
    ["87,5", 8750],
    ["R$ 10", 1000],
    ["87.50", 8750],
    ["0", null],
    ["abc", null],
    ["", null],
  ])("%s → %s", (texto, esperado) => {
    expect(parseValor(texto)).toBe(esperado);
  });
});

test("formatBRL usa vírgula decimal e ponto de milhar", () => {
  expect(formatBRL(123456)).toContain("1.234,56");
});

test("formatBRLCurto abrevia a partir de R$ 10 mil", () => {
  expect(formatBRLCurto(1900000)).toBe("R$ 19 mil");
  expect(formatBRLCurto(950000)).toContain("9.500");
});

test("dividirParcelas põe a sobra de centavos na 1ª parcela", () => {
  expect(dividirParcelas(10000, 3)).toEqual([3334, 3333, 3333]);
  expect(dividirParcelas(1500, 1)).toEqual([1500]);
});
