import { describe, expect, test } from "vitest";
import { lancamentosDevidos, guardarPorMes } from "@/dominio/recorrencias";
import { indiceMes } from "@/dominio/datas";

describe("lancamentosDevidos", () => {
  test("dia 31 criada em 15/01, hoje 05/03 → fim de jan e fim de fev", () => {
    expect(lancamentosDevidos({ dia: 31, ultimoMesGerado: null, criadaEm: "2027-01-15" }, "2027-03-05")).toEqual(["2027-01-31", "2027-02-28"]);
  });
  test("não gera de novo meses já gerados", () => {
    expect(lancamentosDevidos({ dia: 31, ultimoMesGerado: indiceMes("2027-02-01"), criadaEm: "2027-01-15" }, "2027-03-05")).toEqual([]);
  });
  test("dia anterior à criação não gera no primeiro mês", () => {
    expect(lancamentosDevidos({ dia: 5, ultimoMesGerado: null, criadaEm: "2027-01-15" }, "2027-03-05")).toEqual(["2027-02-05", "2027-03-05"]);
  });
  test("hoje antes do dia: nada", () => {
    expect(lancamentosDevidos({ dia: 20, ultimoMesGerado: null, criadaEm: "2027-01-15" }, "2027-01-19")).toEqual([]);
  });
});

describe("guardarPorMes", () => {
  test("falta ÷ meses restantes, arredondado para cima", () => {
    expect(guardarPorMes({ alvo: 1000000, aportes: 400000, prazo: "2027-06-30" }, "2027-01-10")).toBe(100000);
  });
  test("sem prazo ou já atingido: null", () => {
    expect(guardarPorMes({ alvo: 1000, aportes: 0, prazo: null }, "2027-01-10")).toBeNull();
    expect(guardarPorMes({ alvo: 1000, aportes: 1000, prazo: "2027-06-30" }, "2027-01-10")).toBeNull();
  });
  test("prazo vencido: tudo que falta", () => {
    expect(guardarPorMes({ alvo: 1000, aportes: 200, prazo: "2026-12-31" }, "2027-01-10")).toBe(800);
  });
});
