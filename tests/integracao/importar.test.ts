import { beforeAll, expect, test } from "vitest";
import { casaDeTeste } from "./ajuda";
import { todos, um } from "@/lib/db";
import { listarCadastrosCom, salvarCartaoCom, salvarContaCom } from "@/dados/cadastros";
import { analisarFaturaCom, confirmarImportacaoCom } from "@/dados/importacao";
import { todosLancamentosCom } from "@/dados/consultas";

let u: Awaited<ReturnType<typeof casaDeTeste>>;
let membroId: string;
let cartao: string;
let transporte: string;
let casaCat: string;

const CSV = `date,title,amount
2026-10-20,Loja de Moveis 03/10,189.00
2026-12-15,Aplicativo de transporte,25.90
2026-12-18,Estorno Padaria,-12.50
`;

beforeAll(async () => {
  u = await casaDeTeste("importar");
  membroId = u.membroId;
  const conta = (await salvarContaCom(u.ctx, { nome: "Inter", tipo: "corrente", saldoInicial: 0, donoMembroId: membroId, principal: true })).id;
  cartao = (await salvarCartaoCom(u.ctx, { nome: "Nubank", diaFechamento: 3, diaVencimento: 10, limite: 500000, cor: "#8a05be", donoMembroId: membroId, contaPagadoraId: conta })).id;
  const cad = await listarCadastrosCom(u.ctx);
  transporte = cad.categorias.find((c) => c.nome === "Transporte/Carro")!.id;
  casaCat = cad.categorias.find((c) => c.nome === "Moradia")!.id;
});

test("PDF ainda não é lido", async () => {
  await expect(analisarFaturaCom(u.ctx, { cartaoId: cartao, nomeArquivo: "fatura.pdf", conteudo: "" })).rejects.toThrow(
    "Leitura de PDF ainda não ativada; use CSV ou OFX",
  );
});

test("importa parcelamento em andamento, nova e estorno; reimportar não duplica; aprende a categoria", async () => {
  const a = await analisarFaturaCom(u.ctx, { cartaoId: cartao, nomeArquivo: "nubank.csv", conteudo: CSV });
  expect(a.linhas.map((x) => x.status)).toEqual(["parcelamento_em_andamento", "nova", "nova"]);
  expect(a.linhas[1]).toMatchObject({ categoriaSugerida: null, membroSugerido: membroId });

  const n = await confirmarImportacaoCom(u.ctx, {
    cartaoId: cartao,
    fatura: a.fatura,
    linhas: a.linhas.map((x, i) => ({
      linha: x.linha,
      status: x.status,
      incluir: true,
      categoriaId: i === 1 ? transporte : casaCat,
      membroId,
      terceiroId: null,
    })),
  });
  expect(n).toBe(10); // 8 parcelas + 1 nova + 1 estorno

  const l = await todosLancamentosCom(u.ctx);
  const moveis = l.filter((x) => x.parcela?.total === 10);
  expect(moveis).toHaveLength(8);
  expect(new Set(moveis.map((x) => x.parcela!.grupoId)).size).toBe(1);
  const p3 = moveis.find((x) => x.parcela!.numero === 3)!;
  const f3 = await um<{ fechamento: string }>(u.db, "select fechamento from faturas where id = ?", p3.faturaId!);
  expect(f3!.fechamento).toBe("2027-01-03");
  expect(p3.valor).toBe(18900);
  const origens = await todos<{ origem: string; lote_importacao_id: string }>(u.db, "select origem, lote_importacao_id from lancamentos where casa_id = ?", u.casaId);
  expect(new Set(origens.map((o) => o.origem))).toEqual(new Set(["importacao"]));
  expect(new Set(origens.map((o) => o.lote_importacao_id)).size).toBe(1);
  const estorno = l.find((x) => x.valor < 0)!;
  expect(estorno).toMatchObject({ tipo: "ajuste", valor: -1250, cartaoId: cartao });

  const b = await analisarFaturaCom(u.ctx, { cartaoId: cartao, nomeArquivo: "nubank.csv", conteudo: CSV });
  expect(b.linhas.map((x) => x.status)).toEqual(["ja_lancada", "ja_lancada", "ja_lancada"]);
  expect(b.linhas[1].categoriaSugerida).toBe(transporte);
});

test("confirmar sem nenhuma linha incluída não salva nada", async () => {
  await expect(confirmarImportacaoCom(u.ctx, { cartaoId: cartao, fatura: { linhas: [], fechamento: null, vencimento: null, total: null }, linhas: [] })).rejects.toThrow(
    "Nada para salvar",
  );
});
