import { expect, test } from "vitest";
import { dataNoMes, diasNoMes, diferencaDias, hojeSP, indiceMes, rotuloMes, somarMeses } from "@/dominio/datas";

test("hojeSP às 23h30 em São Paulo ainda é o mesmo dia", () => {
  expect(hojeSP(new Date("2026-12-29T02:30:00Z"))).toBe("2026-12-28");
});

test("dataNoMes limita o dia e rola o ano", () => {
  expect(dataNoMes(2027, 1, 31)).toBe("2027-02-28");
  expect(dataNoMes(2026, 12, 3)).toBe("2027-01-03");
  expect(dataNoMes(2027, -1, 5)).toBe("2026-12-05");
});

test("indiceMes e diasNoMes", () => {
  expect(indiceMes("2026-12-05")).toBe(2026 * 12 + 11);
  expect(diasNoMes(indiceMes("2028-02-01"))).toBe(29);
});

test("somarMeses limita o dia", () => {
  expect(somarMeses("2026-01-31", 1)).toBe("2026-02-28");
  expect(somarMeses("2026-11-15", 3)).toBe("2027-02-15");
});

test("diferencaDias atravessa o ano", () => {
  expect(diferencaDias("2026-12-30", "2027-01-02")).toBe(3);
});

test("rotuloMes", () => {
  expect(rotuloMes(indiceMes("2026-12-01"))).toBe("Dezembro 2026");
});
