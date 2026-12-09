import { readFileSync } from "node:fs";
import path from "node:path";
import { expect, test } from "vitest";
import { extrairParcelaDaDescricao, lerCSV, lerOFX } from "@/dominio/importacao-arquivos";

const fixture = (n: string) => readFileSync(path.join(__dirname, "..", "fixtures", n), "utf8");

test("extrairParcelaDaDescricao", () => {
  expect(extrairParcelaDaDescricao("LOJA DE MOVEIS 03/10")).toEqual({
    descricao: "LOJA DE MOVEIS",
    parcela: { atual: 3, total: 10 },
  });
  expect(extrairParcelaDaDescricao("Geladeira PARC 3/10")).toEqual({
    descricao: "Geladeira",
    parcela: { atual: 3, total: 10 },
  });
  expect(extrairParcelaDaDescricao("Mercado")).toEqual({ descricao: "Mercado", parcela: null });
});

test("lerCSV no formato do Nubank", () => {
  const f = lerCSV(fixture("fatura-exemplo.csv"));
  expect(f.linhas).toEqual([
    { data: "2026-12-15", descricao: "Padaria Pão Quente", valor: 8790, parcela: null },
    { data: "2026-12-16", descricao: "Posto Shell, Centro", valor: 21000, parcela: null },
    { data: "2026-10-20", descricao: "Loja de Moveis", valor: 25000, parcela: { atual: 3, total: 10 } },
    { data: "2026-12-18", descricao: "Estorno Padaria", valor: -1250, parcela: null },
  ]);
});

test("lerCSV com ponto e vírgula e valores brasileiros", () => {
  const f = lerCSV("Data;Descrição;Valor\n15/12/2026;Mercado;1.234,56\n");
  expect(f.linhas).toEqual([{ data: "2026-12-15", descricao: "Mercado", valor: 123456, parcela: null }]);
});

test("lerCSV sem colunas reconhecidas", () => {
  expect(() => lerCSV("a,b,c\n1,2,3")).toThrow("Formato de CSV não reconhecido");
});

test("lerOFX inverte o sinal das compras", () => {
  const f = lerOFX(fixture("fatura-exemplo.ofx"));
  expect(f.linhas).toEqual([
    { data: "2026-12-15", descricao: "Padaria Pão Quente", valor: 8790, parcela: null },
    { data: "2026-10-20", descricao: "Loja de Moveis", valor: 25000, parcela: { atual: 3, total: 10 } },
    { data: "2026-12-18", descricao: "Estorno Padaria", valor: -1250, parcela: null },
  ]);
});
