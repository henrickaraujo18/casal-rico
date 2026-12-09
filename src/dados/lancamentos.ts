import "server-only";
import { todosLancamentosCom } from "./consultas";
import { todos, type Ctx } from "@/lib/db";
import { inserirLancamentos, type ItemLancamento } from "./gravar";
import { diaMesCurto, hojeSP, indiceMes } from "@/dominio/datas";
import { parseValor } from "@/dominio/dinheiro";
import { gerarParcelas } from "@/dominio/fatura";
import type { Conta, DataISO, FormaPagamento } from "@/dominio/tipos";
import type { Cadastros } from "./cadastros";
import { contaPadrao, saldoConta } from "@/dominio/contas";

export { contaPadrao };

export type EntradaLancamento = {
  valorTexto: string;
  forma: FormaPagamento;
  cartaoId?: string;
  contaId?: string;
  categoriaId: string;
  data?: DataISO;
  parcelas?: number;
  descricao?: string;
  terceiroId?: string;
  membroId?: string;
  tipo?: "despesa" | "receita";
};

export type ResultadoLancamento = { ok: true; mensagem: string } | { ok: false; erro: string };

const erro = (e: string): ResultadoLancamento => ({ ok: false, erro: e });

/** Valida e grava um lançamento (todas as parcelas numa transação). */
export async function criarLancamentoCom(
  c: Ctx,
  sessao: { membroId: string },
  e: EntradaLancamento,
  cad: Cadastros,
  hoje: DataISO = hojeSP(),
): Promise<ResultadoLancamento> {
  const tipo = e.tipo ?? "despesa";
  const valor = parseValor(e.valorTexto ?? "");
  if (valor === null) return erro(tipo === "receita" ? "Digite o valor recebido." : "Digite o valor do gasto.");
  if (!["dinheiro", "pix", "debito", "credito"].includes(e.forma)) return erro("Escolha como pagou.");
  const categoria = cad.categorias.find((c) => c.id === e.categoriaId);
  if (!categoria) return erro("Escolha uma categoria.");
  const data = e.data && /^\d{4}-\d{2}-\d{2}$/.test(e.data) ? e.data : hoje;
  const membroId = e.membroId && cad.membros.some((m) => m.id === e.membroId) ? e.membroId : sessao.membroId;
  const terceiro = e.terceiroId ? cad.terceiros.find((t) => t.id === e.terceiroId) : undefined;
  if (e.terceiroId && !terceiro) return erro("Pessoa não encontrada.");
  const descricao = (e.descricao ?? "").trim().slice(0, 200);
  const base = {
    tipo,
    data,
    forma: e.forma,
    categoria_id: categoria.id,
    membro_id: membroId,
    terceiro_id: terceiro?.id ?? null,
    descricao,
    origem: "manual",
  };
  const sufixoTerceiro = terceiro ? ` Fica em "A receber" de ${terceiro.nome}.` : "";

  let itens: ItemLancamento[];
  let mensagem: string;
  if (e.forma === "credito") {
    if (tipo === "receita") return erro("Receita não pode ser no crédito.");
    const cartao = cad.cartoes.find((c) => c.id === e.cartaoId);
    if (!cartao) return erro("Escolha o cartão.");
    const n = Math.min(24, Math.max(1, Math.trunc(e.parcelas ?? 1)));
    if (valor < n) return erro("Valor pequeno demais para tantas parcelas.");
    const ps = gerarParcelas({ valorTotal: valor, parcelas: n, dataCompra: data, cartao });
    const grupo = n > 1 ? crypto.randomUUID() : null;
    itens = ps.map((p) => ({
      ...base,
      valor: p.valor,
      mes_competencia: p.mesCompetencia,
      cartao_id: cartao.id,
      fatura_fechamento: p.fatura!.fechamento,
      fatura_vencimento: p.fatura!.vencimento,
      grupo_parcelas_id: grupo,
      parcela_numero: n > 1 ? p.numero : null,
      parcelas_total: n > 1 ? n : null,
    }));
    const venc = diaMesCurto(ps[0].fatura!.vencimento);
    mensagem =
      n > 1
        ? `Salvo. ${n} parcelas, a primeira na fatura ${cartao.nome} que vence ${venc}.`
        : `Salvo. Na fatura ${cartao.nome} que vence ${venc}.`;
  } else {
    const contaId =
      e.contaId && cad.contas.some((c) => c.id === e.contaId) ? e.contaId : contaPadrao(e.forma, membroId, cad.contas);
    const conta = cad.contas.find((c) => c.id === contaId);
    if (!conta) return erro("Cadastre uma conta em Configurações.");
    itens = [
      {
        ...base,
        valor,
        mes_competencia: indiceMes(data),
        conta_id: tipo === "despesa" ? conta.id : null,
        conta_destino_id: tipo === "receita" ? conta.id : null,
      },
    ];
    mensagem = tipo === "receita" ? `Salvo. Entrou em ${conta.nome}.` : `Salvo. Saiu de ${conta.nome}.`;
  }

  try {
    await inserirLancamentos(c, itens);
  } catch {
    return erro("Não foi possível salvar. Tente de novo.");
  }
  return { ok: true, mensagem: mensagem + sufixoTerceiro };
}

/** Ids das categorias de despesa que o membro mais usa (as mais recentes pesam). */
export async function categoriasMaisUsadasCom(c: Ctx, membroId: string, n = 8): Promise<string[]> {
  const data = await todos<{ categoria_id: string }>(
    c.db,
    "select categoria_id from lancamentos where casa_id = ? and membro_id = ? and tipo = 'despesa' and categoria_id is not null order by criado_em desc, rowid desc limit 500",
    c.casaId, membroId);
  const cont = new Map<string, number>();
  for (const r of data) cont.set(r.categoria_id, (cont.get(r.categoria_id) ?? 0) + 1);
  return [...cont].sort((a, b) => b[1] - a[1]).slice(0, n).map(([id]) => id);
}

/** Saldo atual de cada conta (id → centavos) até hoje. */
/** Saldo de cada conta (id → centavos). Usa a leitura paginada: o PostgREST corta em 1000 linhas. */
export async function saldosDasContasCom(c: Ctx, contas: Conta[], hoje: DataISO = hojeSP()) {
  const l = await todosLancamentosCom(c);
  return Object.fromEntries(contas.map((c) => [c.id, saldoConta(c.id, c.saldoInicial, l, hoje)]));
}
