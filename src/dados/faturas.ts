import "server-only";
import { executar, sql, todos, um, type Ctx } from "@/lib/db";
import { criarFaturaSeFalta, inserirLancamentos } from "./gravar";
import { listarCadastrosCom } from "./cadastros";
import { todosLancamentosCom } from "./consultas";
import { hojeSP, indiceMes } from "@/dominio/datas";
import { faturaDaCompra, faturaPorFechamento, saldoFaturasParciais, totaisPorFatura } from "@/dominio/fatura";
import type { Cartao, DataISO, Lancamento } from "@/dominio/tipos";

export type StatusFatura = "aberta" | "fechada" | "paga";
export type ResumoFatura = {
  id: string | null;
  fechamento: DataISO;
  vencimento: DataISO;
  total: number;
  pago: number;
  status: StatusFatura;
};
export type ResumoCartao = {
  cartao: Cartao;
  aberta: ResumoFatura;
  fechadaAPagar: ResumoFatura | null;
  /** A fatura fechada mais recente (paga ou não), para mostrar "paga" depois do pagamento. */
  ultimaFechada: ResumoFatura | null;
  proximas: ResumoFatura[];
  limiteUsado: number;
  compras: Lancamento[];
};

type LinhaFatura = { id: string; cartao_id: string; fechamento: string; vencimento: string; status: StatusFatura };

/**
 * Status exibido, sempre pelos totais (o status gravado pode ficar velho se um pagamento é
 * excluído ou uma compra entra depois): paga se quitada; fechada se já fechou; senão aberta.
 */
function statusDe(f: { fechamento: string }, total: number, pago: number, hoje: DataISO): StatusFatura {
  if (total > 0 && pago >= total) return "paga";
  if (f.fechamento <= hoje) return total > 0 ? "fechada" : "paga";
  return "aberta";
}

export async function resumoCartoesCom(c: Ctx, hoje: DataISO = hojeSP()): Promise<ResumoCartao[]> {
  const [cad, l, fat] = await Promise.all([
    listarCadastrosCom(c),
    todosLancamentosCom(c),
    todos<LinhaFatura>(c.db, "select id, cartao_id, fechamento, vencimento, status from faturas where casa_id = ? order by fechamento", c.casaId),
  ]);
  const faturas = fat;
  const totais = totaisPorFatura(l);

  return cad.cartoes.map((c) => {
    const doCartao = faturas.filter((f) => f.cartao_id === c.id);
    const resumo = (ref: { fechamento: string; vencimento: string }): ResumoFatura => {
      const f = doCartao.find((x) => x.fechamento === ref.fechamento);
      const t = (f && totais.get(f.id)) || { total: 0, pago: 0 };
      return {
        id: f?.id ?? null,
        fechamento: ref.fechamento,
        vencimento: f?.vencimento ?? ref.vencimento,
        total: t.total,
        pago: t.pago,
        status: statusDe({ fechamento: ref.fechamento }, t.total, t.pago, hoje),
      };
    };
    const aberta = resumo(faturaDaCompra(c, hoje));
    const anteriores = doCartao.filter((f) => f.fechamento < aberta.fechamento).map((f) => resumo(f));
    const fechadaAPagar = anteriores.filter((r) => r.status === "fechada").sort((a, b) => a.vencimento.localeCompare(b.vencimento))[0] ?? null;
    const ultimaFechada = anteriores.filter((r) => r.total > 0).at(-1) ?? null;
    const proximas = [0, 1, 2, 3].map((k) => resumo(faturaDaCompra(c, hoje, k)));
    const limiteUsado = doCartao.reduce((s, f) => {
      const t = totais.get(f.id);
      return s + (t ? Math.max(0, t.total - t.pago) : 0);
    }, 0);
    const compras = aberta.id
      ? l.filter((x) => x.faturaId === aberta.id && x.tipo !== "transferencia").sort((a, b) => b.data.localeCompare(a.data))
      : [];
    return { cartao: c, aberta, fechadaAPagar, ultimaFechada, proximas, limiteUsado, compras };
  });
}

/** Paga (no todo ou em parte) uma fatura: transferência da conta para o cartão. */
export async function pagarFaturaCom(
  c: Ctx,
  p: { faturaId: string; valor: number; contaId: string; membroId: string },
  hoje: DataISO = hojeSP(),
): Promise<{ status: StatusFatura; restante: number }> {
  if (!Number.isSafeInteger(p.valor) || p.valor <= 0) throw new Error("Valor inválido");
  const f = await um<{ id: string; cartao_id: string; cartao_nome: string }>(
    c.db, "select f.id, f.cartao_id, k.nome as cartao_nome from faturas f join cartoes k on k.id = f.cartao_id where f.id = ? and f.casa_id = ?", p.faturaId, c.casaId);
  if (!f) throw new Error("Fatura não encontrada");
  const ins = await inserirLancamentos(c, [
      {
        tipo: "transferencia",
        valor: p.valor,
        data: hoje,
        mes_competencia: indiceMes(hoje),
        forma: null,
        membro_id: p.membroId,
        conta_id: p.contaId,
        cartao_id: f.cartao_id,
        fatura_id: f.id,
        descricao: `Pagamento fatura ${f.cartao_nome}`.trim(),
      },
  ]).catch(() => 0);
  if (!ins) throw new Error("Não foi possível registrar o pagamento");
  const ls = await todos<{ tipo: string; valor: number }>(c.db, "select tipo, valor from lancamentos where fatura_id = ? and casa_id = ?", f.id, c.casaId);
  let total = 0;
  let pago = 0;
  for (const x of ls) {
    if (x.tipo === "transferencia") pago += Number(x.valor);
    else if (x.tipo === "despesa" || x.tipo === "ajuste") total += Number(x.valor);
  }
  const status: StatusFatura = pago >= total ? "paga" : "fechada";
  await executar(c.db, "update faturas set status = ? where id = ? and casa_id = ?", status, f.id, c.casaId);
  return { status, restante: Math.max(0, total - pago) };
}

/** Move um lançamento do crédito para a fatura anterior ou seguinte do mesmo cartão. */
export async function moverParaFaturaCom(c: Ctx, lancamentoId: string, deslocamento: -1 | 1): Promise<void> {
  const x = await um<{ fechamento: string; cartao_id: string; dia_fechamento: number; dia_vencimento: number }>(
    c.db,
    `select f.fechamento, k.id as cartao_id, k.dia_fechamento, k.dia_vencimento
     from lancamentos l join faturas f on f.id = l.fatura_id join cartoes k on k.id = l.cartao_id
     where l.id = ? and l.casa_id = ?`,
    lancamentoId, c.casaId);
  if (!x) throw new Error("Só compras no crédito podem mudar de fatura");
  const ref = faturaPorFechamento(
    { id: x.cartao_id, diaFechamento: x.dia_fechamento, diaVencimento: x.dia_vencimento },
    indiceMes(x.fechamento) + deslocamento,
  );
  try {
    await c.db.batch([
      criarFaturaSeFalta(c, x.cartao_id, ref.fechamento, ref.vencimento),
      sql(c.db, "update lancamentos set fatura_id = (select id from faturas where casa_id = ? and cartao_id = ? and fechamento = ?) where id = ? and casa_id = ?",
        c.casaId, x.cartao_id, ref.fechamento, lancamentoId, c.casaId),
    ]);
  } catch {
    throw new Error("Não foi possível mover");
  }
}

export async function saldoFaturasParciaisCom(c: Ctx, mes: number): Promise<number> {
  const [l, fat] = await Promise.all([
    todosLancamentosCom(c),
    todos<{ id: string; vencimento: string; status: string }>(c.db, "select id, vencimento, status from faturas where casa_id = ?", c.casaId),
  ]);
  return saldoFaturasParciais(fat, totaisPorFatura(l), mes);
}
