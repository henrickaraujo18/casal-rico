import { describe, expect, test } from "vitest";
import { lanc } from "./ajuda";
import { indiceMes } from "@/dominio/datas";
import {
  CATEGORIAS_FIXAS,
  comprometimento,
  gastosDoMes,
  maioresGastos,
  mapaCalor,
  paraOndeFoiRenda,
  porCategoria,
  porMembro,
  receitasDoMes,
  rendaBase,
  reservaEmMeses,
  saude,
  serieMensal,
  variacaoCategoria,
} from "@/dominio/indicadores";

const DEZ = indiceMes("2026-12-01");
const renda = lanc({ tipo: "receita", valor: 1_000_000, categoria: "Salário", forma: null });
const parcela = (valor: number) =>
  lanc({ valor, forma: "credito", categoria: "Eletrônicos", parcela: { numero: 1, total: 3, grupoId: "g" } });

function nivel(l: ReturnType<typeof lanc>[], extra: Partial<Parameters<typeof saude>[0]> = {}) {
  return saude({ l, mes: DEZ, limites: {}, rendaBase: 1_000_000, saldoFaturasParciais: 0, ...extra });
}

describe("saude", () => {
  test("verde: sobra 15%, comprometimento 13%", () => {
    const s = nivel([renda, parcela(130_000), lanc({ valor: 720_000 })]);
    expect(s.nivel).toBe("verde");
    expect(s.motivos).toEqual([]);
    expect(s.taxaPoupanca).toBeCloseTo(0.15);
    expect(s.comprometimento).toBeCloseTo(0.13);
  });

  test("amarelo: sobra menor que 10%", () => {
    const s = nivel([renda, lanc({ valor: 950_000 })]);
    expect(s.nivel).toBe("amarelo");
    expect(s.motivos).toContain("Sobrou menos de 10% da renda");
  });

  test("vermelho: gastou mais do que entrou", () => {
    const s = nivel([renda, lanc({ valor: 1_050_000 })]);
    expect(s.nivel).toBe("vermelho");
    expect(s.motivos).toContain("Gastaram mais do que entrou");
  });

  test("vermelho: comprometimento 55%", () => {
    const s = nivel([renda, parcela(550_000)]);
    expect(s.nivel).toBe("vermelho");
    expect(s.motivos).toContain("Mais de 50% da renda comprometida");
  });

  test("amarelo: categoria passou do limite", () => {
    const s = nivel([renda, lanc({ valor: 130_000 }), lanc({ valor: 670_000, categoria: "Lazer" })], {
      limites: { Mercado: 120_000 },
    });
    expect(s.taxaPoupanca).toBeCloseTo(0.2);
    expect(s.nivel).toBe("amarelo");
    expect(s.motivos).toEqual(["Mercado passou do limite"]);
  });

  test("amarelo: comprometimento 35%", () => {
    const s = nivel([renda, parcela(350_000)]);
    expect(s.nivel).toBe("amarelo");
    expect(s.motivos).toEqual(["Comprometimento acima de 30%"]);
  });

  test("saldo de fatura parcial entra no comprometimento", () => {
    const s = nivel([renda], { saldoFaturasParciais: 400_000 });
    expect(s.comprometimento).toBeCloseTo(0.4);
  });

  test("mês sem receitas: taxa nula e vermelho se houver gasto (foco 5)", () => {
    const s = nivel([lanc({ valor: 10_000 })], { rendaBase: 0 });
    expect(s.taxaPoupanca).toBeNull();
    expect(s.nivel).toBe("vermelho");
    expect(Number.isFinite(s.comprometimento)).toBe(true);
  });
});

describe("o que fica fora", () => {
  test("despesa de terceiro fica fora de tudo", () => {
    const l = [renda, lanc({ valor: 500_000, terceiroId: "t1" }), lanc({ valor: 100 })];
    expect(gastosDoMes(l, DEZ)).toHaveLength(1);
    expect(porCategoria(l, DEZ)).toEqual([{ categoria: "Mercado", valor: 100 }]);
    expect(nivel(l).saiu).toBe(100);
  });

  test("transferência, ajuste e recebimento de terceiro não contam", () => {
    const l = [
      lanc({ tipo: "transferencia", valor: 5000 }),
      lanc({ tipo: "ajuste", valor: 6000 }),
      lanc({ tipo: "recebimento_terceiro", valor: 7000 }),
    ];
    const s = nivel(l);
    expect(s.entrou).toBe(0);
    expect(s.saiu).toBe(0);
    expect(receitasDoMes(l, DEZ)).toEqual([]);
  });
});

test("parcela 2 de dezembro conta em janeiro", () => {
  const p2 = lanc({ data: "2026-12-05", mesCompetencia: DEZ + 1, parcela: { numero: 2, total: 3, grupoId: "g" } });
  expect(gastosDoMes([p2], DEZ)).toEqual([]);
  expect(gastosDoMes([p2], DEZ + 1)).toEqual([p2]);
});

test("mapaCalor soma por dia e ignora parcelas 2+", () => {
  const l = [
    lanc({ data: "2026-12-05", valor: 100 }),
    lanc({ data: "2026-12-05", valor: 50 }),
    lanc({ data: "2026-12-07", valor: 30, parcela: { numero: 1, total: 2, grupoId: "a" } }),
    lanc({ data: "2026-12-07", valor: 999, mesCompetencia: DEZ, parcela: { numero: 2, total: 2, grupoId: "b" } }),
  ];
  expect(mapaCalor(l, DEZ)).toEqual({ 5: 150, 7: 30 });
});

test("filtro por membro restringe as funções", () => {
  const l = [
    renda,
    lanc({ valor: 100, membroId: "ana" }),
    lanc({ valor: 200, membroId: "beto" }),
    lanc({ tipo: "receita", valor: 300, membroId: "beto", categoria: "Extra" }),
  ];
  const f = { membroId: "beto" };
  expect(gastosDoMes(l, DEZ, f).map((x) => x.valor)).toEqual([200]);
  expect(receitasDoMes(l, DEZ, f).map((x) => x.valor)).toEqual([300]);
  expect(porCategoria(l, DEZ, f)).toEqual([{ categoria: "Mercado", valor: 200 }]);
  expect(maioresGastos(l, DEZ, 5, f)).toHaveLength(1);
  expect(mapaCalor(l, DEZ, f)).toEqual({ 10: 200 });
  expect(saude({ l, mes: DEZ, limites: {}, rendaBase: 300, saldoFaturasParciais: 0, f }).saiu).toBe(200);
  expect(porMembro(l, DEZ)).toEqual({ ana: 100, beto: 200 });
});

test("porCategoria e maioresGastos em ordem decrescente", () => {
  const l = [lanc({ valor: 100 }), lanc({ valor: 500, categoria: "Lazer" }), lanc({ valor: 50 })];
  expect(porCategoria(l, DEZ)).toEqual([
    { categoria: "Lazer", valor: 500 },
    { categoria: "Mercado", valor: 150 },
  ]);
  expect(maioresGastos(l, DEZ, 2).map((x) => x.valor)).toEqual([500, 100]);
});

test("paraOndeFoiRenda separa fixos (categorias fixas + parcelas)", () => {
  expect(CATEGORIAS_FIXAS).toEqual(["Moradia", "Dívidas", "Assinaturas", "Educação"]);
  const l = [renda, lanc({ valor: 200_000, categoria: "Moradia" }), parcela(50_000), lanc({ valor: 300_000 })];
  expect(paraOndeFoiRenda(l, DEZ)).toEqual({ fixos: 250_000, diaADia: 300_000, sobra: 450_000, base: 1_000_000 });
});

test("rendaBase usa recorrentes ou média dos 3 meses anteriores", () => {
  expect(rendaBase(500_000, [], DEZ)).toBe(500_000);
  const l = [
    lanc({ tipo: "receita", data: "2026-09-05", valor: 300 }),
    lanc({ tipo: "receita", data: "2026-10-05", valor: 600 }),
    lanc({ tipo: "receita", data: "2026-11-05", valor: 900 }),
    lanc({ tipo: "receita", data: "2026-12-05", valor: 99_999 }),
  ];
  expect(rendaBase(0, l, DEZ)).toBe(600);
});

test("comprometimento soma parcelas, dívidas e fatura parcial; 0 sem base", () => {
  const l = [parcela(100), lanc({ valor: 200, categoria: "Dívidas" }), lanc({ valor: 999 })];
  expect(comprometimento(l, DEZ, 1000, 300)).toBeCloseTo(0.6);
  expect(comprometimento(l, DEZ, 0, 300)).toBe(0);
});

test("serieMensal sem NaN nem Infinity e com projeção no mês atual", () => {
  const l = [
    lanc({ data: "2026-12-05", valor: 9000, forma: "credito" }),
    lanc({ data: "2026-11-05", valor: 3000 }),
  ];
  const s = serieMensal(l, DEZ, 3, "2026-12-10");
  expect(s.map((x) => x.mes)).toEqual([DEZ - 2, DEZ - 1, DEZ]);
  for (const x of s) {
    for (const v of [x.entrou, x.saiu, x.gastoPorDia, x.projecao, x.parteCredito, x.custoFixo]) {
      expect(Number.isFinite(v)).toBe(true);
    }
    expect(x.taxaPoupanca).toBeNull();
  }
  expect(s[2].gastoPorDia).toBe(900);
  expect(s[2].projecao).toBe(900 * 31);
  expect(s[2].parteCredito).toBe(9000);
  expect(s[1].gastoPorDia).toBe(100);
  expect(s[1].projecao).toBe(3000);
});

test("reservaEmMeses e variacaoCategoria", () => {
  const l = [
    lanc({ data: "2026-09-05", valor: 1000 }),
    lanc({ data: "2026-10-05", valor: 2000 }),
    lanc({ data: "2026-11-05", valor: 3000 }),
    lanc({ data: "2026-12-05", valor: 3000 }),
  ];
  expect(reservaEmMeses(6000, l, DEZ)).toBe(3);
  expect(reservaEmMeses(6000, [], DEZ)).toBe(0);
  expect(variacaoCategoria(l, DEZ, "Mercado")).toBeCloseTo(0.5);
  expect(variacaoCategoria(l, DEZ, "Lazer")).toBeNull();
});
