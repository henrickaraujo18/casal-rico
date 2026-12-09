import { describe, expect, test } from "vitest";
import { faturaDaCompra, gerarParcelas, type CartaoRegra } from "@/dominio/fatura";
import { indiceMes } from "@/dominio/datas";

const nubank: CartaoRegra = { id: "nu", diaFechamento: 3, diaVencimento: 10 };
const inter: CartaoRegra = { id: "inter", diaFechamento: 25, diaVencimento: 5 };

describe("faturaDaCompra", () => {
  test.each([
    [nubank, "2026-12-02", "2026-12-03", "2026-12-10"],
    [nubank, "2026-12-03", "2027-01-03", "2027-01-10"],
    [inter, "2026-12-10", "2026-12-25", "2027-01-05"],
    [inter, "2026-12-28", "2027-01-25", "2027-02-05"],
    [{ id: "x", diaFechamento: 31, diaVencimento: 8 }, "2027-02-10", "2027-02-28", "2027-03-08"],
    [{ id: "y", diaFechamento: 15, diaVencimento: 22 }, "2026-12-14", "2026-12-15", "2026-12-22"],
  ])("%o compra %s → fecha %s vence %s", (c, compra, fecha, vence) => {
    const f = faturaDaCompra(c, compra);
    expect(f.fechamento).toBe(fecha);
    expect(f.vencimento).toBe(vence);
    expect(f.chave).toBe(`${c.id}:${fecha.slice(0, 7)}`);
  });

  test("deslocamento pula faturas", () => {
    expect(faturaDaCompra(nubank, "2026-12-12", 2).fechamento).toBe("2027-03-03");
  });
});

describe("gerarParcelas", () => {
  test("3x no Nubank", () => {
    const ps = gerarParcelas({ valorTotal: 10000, parcelas: 3, dataCompra: "2026-12-12", cartao: nubank });
    expect(ps.map((p) => p.valor)).toEqual([3334, 3333, 3333]);
    expect(ps.map((p) => p.mesCompetencia)).toEqual([
      indiceMes("2026-12-01"),
      indiceMes("2027-01-01"),
      indiceMes("2027-02-01"),
    ]);
    expect(ps.map((p) => p.fatura?.vencimento)).toEqual(["2027-01-10", "2027-02-10", "2027-03-10"]);
    expect(ps.map((p) => [p.numero, p.total])).toEqual([[1, 3], [2, 3], [3, 3]]);
  });

  test("compra já parcelada começando na 3ª", () => {
    const ps = gerarParcelas({
      valorTotal: 189 * 10 * 100,
      parcelas: 10,
      primeiraParcela: 3,
      dataCompra: "2026-10-20",
      cartao: nubank,
    });
    expect(ps).toHaveLength(8);
    expect(ps.map((p) => p.numero)).toEqual([3, 4, 5, 6, 7, 8, 9, 10]);
    expect(ps[0].fatura?.fechamento).toBe("2027-01-03");
    expect(ps[0].valor).toBe(18900);
  });

  test("Pix sem cartão: 1 parcela sem fatura", () => {
    const ps = gerarParcelas({ valorTotal: 5000, parcelas: 1, dataCompra: "2026-12-12", cartao: null });
    expect(ps).toEqual([
      { numero: 1, total: 1, valor: 5000, mesCompetencia: indiceMes("2026-12-12"), fatura: null },
    ]);
  });
});

import { faturaPorFechamento, saldoFaturasParciais, totaisPorFatura } from "@/dominio/fatura";
import { lanc } from "./ajuda";

describe("ajudas de fatura", () => {
  test("faturaPorFechamento", () => {
    expect(faturaPorFechamento(inter, indiceMes("2027-02-01"))).toEqual({ fechamento: "2027-02-25", vencimento: "2027-03-05", chave: "inter:2027-02" });
  });
  test("totais e saldo parcial", () => {
    const l = [
      lanc({ faturaId: "f1", valor: 50000, forma: "credito" }),
      lanc({ faturaId: "f1", tipo: "ajuste", valor: -1000 }),
      lanc({ faturaId: "f1", tipo: "transferencia", valor: 30000 }),
      lanc({ faturaId: "f2", valor: 7000 }),
    ];
    const t = totaisPorFatura(l);
    expect(t.get("f1")).toEqual({ total: 49000, pago: 30000 });
    const fs = [
      { id: "f1", vencimento: "2026-12-10", status: "fechada" },
      { id: "f2", vencimento: "2026-12-10", status: "fechada" },
      { id: "f3", vencimento: "2027-01-10", status: "fechada" },
    ];
    expect(saldoFaturasParciais(fs, t, indiceMes("2026-12-01"))).toBe(19000);
    expect(saldoFaturasParciais(fs, t, indiceMes("2026-11-01"))).toBe(0);
  });
});

test("saldoFaturasParciais calcula pelos totais, não pelo status gravado", () => {
  const totais = new Map([["f1", { total: 50000, pago: 20000 }]]);
  expect(saldoFaturasParciais([{ id: "f1", vencimento: "2026-12-10", status: "paga" }], totais, indiceMes("2026-12-01"))).toBe(30000);
});
