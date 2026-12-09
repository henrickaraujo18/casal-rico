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
