import { describe, expect, test } from "vitest";
import { lanc } from "./ajuda";
import { classificarLinhas, normalizarDescricao, sugerirCategoria, type LinhaFatura } from "@/dominio/importacao";
import type { Lancamento } from "@/dominio/tipos";

const linha = (p: Partial<LinhaFatura>): LinhaFatura => ({
  data: "2026-12-15",
  descricao: "PADARIA PAO QUENTE",
  valor: 8790,
  parcela: null,
  ...p,
});
const existente = (p: Partial<Lancamento>) =>
  lanc({ cartaoId: "nu", forma: "credito", valor: 8790, data: "2026-12-17", descricao: "Padaria", ...p });

test("normalizarDescricao", () => {
  expect(normalizarDescricao("  Pão  QUENTE 03/10 ")).toBe("pao quente");
  expect(normalizarDescricao("Uber *Trip 1234")).toBe("uber trip");
});

test("sugerirCategoria usa o aprendizado normalizado", () => {
  expect(sugerirCategoria("PADARIA PÃO QUENTE", { "padaria pao quente": "Alimentação fora" })).toBe(
    "Alimentação fora",
  );
  expect(sugerirCategoria("Outra", {})).toBeNull();
});

describe("classificarLinhas", () => {
  test("casa por valor e data ±3 dias", () => {
    const e = existente({});
    expect(classificarLinhas([linha({})], [e])[0]).toMatchObject({ status: "ja_lancada", lancamentoId: e.id });
    expect(classificarLinhas([linha({ data: "2026-12-22" })], [e])[0]).toMatchObject({
      status: "nova",
      lancamentoId: null,
    });
  });

  test("entre dois candidatos vence a descrição mais parecida", () => {
    const a = existente({ descricao: "Farmácia" });
    const b = existente({ descricao: "Padaria Pão Quente" });
    expect(classificarLinhas([linha({})], [a, b])[0].lancamentoId).toBe(b.id);
  });

  test("um existente casa com no máximo uma linha", () => {
    const e = existente({});
    const r = classificarLinhas([linha({}), linha({ data: "2026-12-16" })], [e]);
    expect(r.map((x) => x.status)).toEqual(["ja_lancada", "nova"]);
  });

  test("parcela com grupo existente e sem grupo", () => {
    const grupo = (n: number) =>
      existente({
        descricao: "Loja de Moveis",
        valor: 25000,
        data: "2026-10-20",
        parcela: { numero: n, total: 10, grupoId: "g1" },
      });
    const l = linha({ descricao: "LOJA DE MOVEIS", valor: 25000, data: "2026-10-20", parcela: { atual: 3, total: 10 } });
    expect(classificarLinhas([l], [grupo(1), grupo(2)])[0]).toMatchObject({ status: "parcela_existente" });
    expect(classificarLinhas([l], [])[0]).toMatchObject({
      status: "parcelamento_em_andamento",
      lancamentoId: null,
    });
    const g3 = grupo(3);
    expect(classificarLinhas([l], [grupo(2), g3])[0]).toMatchObject({ status: "ja_lancada", lancamentoId: g3.id });
  });

  test("importar a mesma fatura duas vezes não cria nada (foco 4)", () => {
    const linhas = [
      linha({}),
      linha({ descricao: "POSTO SHELL", valor: 21000, data: "2026-12-16" }),
      linha({ descricao: "POSTO SHELL", valor: 21000, data: "2026-12-16" }),
      linha({ descricao: "LOJA DE MOVEIS", valor: 25000, data: "2026-10-20", parcela: { atual: 3, total: 10 } }),
      linha({ descricao: "ESTORNO", valor: -1250, data: "2026-12-18" }),
    ];
    // o que a primeira importação gravou
    const gravados: Lancamento[] = linhas.flatMap((x, i) => {
      if (!x.parcela) return [existente({ id: `i${i}`, descricao: x.descricao, valor: x.valor, data: x.data })];
      return [3, 4, 5, 6, 7, 8, 9, 10].map((n) =>
        existente({
          id: `p${n}`,
          descricao: x.descricao,
          valor: x.valor,
          data: x.data,
          parcela: { numero: n, total: 10, grupoId: "g" },
        }),
      );
    });
    const r = classificarLinhas(linhas, gravados);
    expect(r.some((x) => x.status === "nova" || x.status === "parcelamento_em_andamento")).toBe(false);
    expect(new Set(r.map((x) => x.lancamentoId)).size).toBe(linhas.length);
  });
});
