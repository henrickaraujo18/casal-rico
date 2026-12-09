import { expect, test } from "vitest";
import { linhaParaLancamento } from "@/dados/mapear";

test("linhaParaLancamento converte a linha do banco no tipo do domínio", () => {
  const l = linhaParaLancamento({
    id: "1",
    casa_id: "c",
    tipo: "despesa",
    valor: 25000,
    data: "2026-10-20",
    mes_competencia: 24322,
    forma: "credito",
    categoria_id: "cat",
    categoria_nome: "Casa",
    membro_id: "m",
    terceiro_id: null,
    conta_id: null,
    conta_destino_id: null,
    cartao_id: "nu",
    fatura_id: "f",
    fatura_vencimento: "2027-01-10",
    grupo_parcelas_id: "g",
    parcela_numero: 3,
    parcelas_total: 10,
    descricao: "Geladeira",
    recorrencia_id: null,
    divida_id: null,
  });
  expect(l).toEqual({
    id: "1",
    tipo: "despesa",
    valor: 25000,
    data: "2026-10-20",
    mesCompetencia: 24322,
    forma: "credito",
    categoria: "Casa",
    membroId: "m",
    terceiroId: null,
    contaId: null,
    contaDestinoId: null,
    cartaoId: "nu",
    faturaId: "f",
    vencimento: "2027-01-10",
    parcela: { numero: 3, total: 10, grupoId: "g" },
    descricao: "Geladeira",
    dividaId: null,
    recorrenciaId: null,
  });
});

test("sem parcela, sem fatura e sem categoria", () => {
  const l = linhaParaLancamento({
    id: "2", tipo: "transferencia", valor: "300", data: "2026-12-01", mes_competencia: 1, forma: null,
    categoria_id: null, categoria_nome: null, membro_id: "m", terceiro_id: null, conta_id: "c", conta_destino_id: null,
    cartao_id: null, fatura_id: null, fatura_vencimento: null, grupo_parcelas_id: null, parcela_numero: null,
    parcelas_total: null, descricao: null, recorrencia_id: null, divida_id: null,
  });
  expect(l.valor).toBe(300);
  expect(l.parcela).toBeNull();
  expect(l.vencimento).toBeNull();
  expect(l.categoria).toBeNull();
  expect(l.descricao).toBe("");
});
