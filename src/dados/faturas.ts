import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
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

/** Status exibido: paga se quitada; fechada se já fechou; senão aberta. */
function statusDe(f: { fechamento: string; status: StatusFatura }, total: number, pago: number, hoje: DataISO): StatusFatura {
  if (f.status === "paga" || (total > 0 && pago >= total)) return "paga";
  if (f.fechamento <= hoje) return total > 0 ? "fechada" : "paga";
  return "aberta";
}

export async function resumoCartoesCom(sb: SupabaseClient, hoje: DataISO = hojeSP()): Promise<ResumoCartao[]> {
  const [cad, l, fat] = await Promise.all([
    listarCadastrosCom(sb),
    todosLancamentosCom(sb),
    sb.from("faturas").select("id, cartao_id, fechamento, vencimento, status").order("fechamento"),
  ]);
  const faturas = (fat.data ?? []) as LinhaFatura[];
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
        status: statusDe({ fechamento: ref.fechamento, status: f?.status ?? "aberta" }, t.total, t.pago, hoje),
      };
    };
    const aberta = resumo(faturaDaCompra(c, hoje));
    const anteriores = doCartao.filter((f) => f.fechamento < aberta.fechamento).map((f) => resumo(f));
    const fechadaAPagar = anteriores.filter((r) => r.status === "fechada").sort((a, b) => a.vencimento.localeCompare(b.vencimento))[0] ?? null;
    const ultimaFechada = anteriores.filter((r) => r.total > 0).at(-1) ?? null;
    const proximas = [0, 1, 2, 3].map((k) => resumo(faturaDaCompra(c, hoje, k)));
    const limiteUsado = doCartao.reduce((s, f) => {
      const t = totais.get(f.id);
      return s + (t && f.status !== "paga" ? Math.max(0, t.total - t.pago) : 0);
    }, 0);
    const compras = aberta.id
      ? l.filter((x) => x.faturaId === aberta.id && x.tipo !== "transferencia").sort((a, b) => b.data.localeCompare(a.data))
      : [];
    return { cartao: c, aberta, fechadaAPagar, ultimaFechada, proximas, limiteUsado, compras };
  });
}

/** Paga (no todo ou em parte) uma fatura: transferência da conta para o cartão. */
export async function pagarFaturaCom(
  sb: SupabaseClient,
  p: { faturaId: string; valor: number; contaId: string; membroId: string },
  hoje: DataISO = hojeSP(),
): Promise<{ status: StatusFatura; restante: number }> {
  if (!Number.isSafeInteger(p.valor) || p.valor <= 0) throw new Error("Valor inválido");
  const { data: f, error } = await sb.from("faturas").select("id, cartao_id, fechamento, status, cartao:cartoes(nome)").eq("id", p.faturaId).single();
  if (error || !f) throw new Error("Fatura não encontrada");
  const ins = await sb.rpc("inserir_lancamentos", {
    itens: [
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
        descricao: `Pagamento fatura ${(f.cartao as unknown as { nome: string } | null)?.nome ?? ""}`.trim(),
      },
    ],
  });
  if (ins.error) throw new Error("Não foi possível registrar o pagamento");
  const { data: ls } = await sb.from("lancamentos").select("tipo, valor").eq("fatura_id", f.id);
  let total = 0;
  let pago = 0;
  for (const x of ls ?? []) {
    if (x.tipo === "transferencia") pago += Number(x.valor);
    else if (x.tipo === "despesa" || x.tipo === "ajuste") total += Number(x.valor);
  }
  const status: StatusFatura = pago >= total ? "paga" : "fechada";
  const up = await sb.from("faturas").update({ status }).eq("id", f.id);
  if (up.error) throw new Error("Não foi possível atualizar a fatura");
  return { status, restante: Math.max(0, total - pago) };
}

/** Move um lançamento do crédito para a fatura anterior ou seguinte do mesmo cartão. */
export async function moverParaFaturaCom(sb: SupabaseClient, lancamentoId: string, deslocamento: -1 | 1): Promise<void> {
  const { data: x, error } = await sb
    .from("lancamentos")
    .select("id, cartao_id, fatura:faturas(fechamento), cartao:cartoes(id, dia_fechamento, dia_vencimento)")
    .eq("id", lancamentoId)
    .single();
  const fatura = x?.fatura as unknown as { fechamento: string } | null;
  const cartao = x?.cartao as unknown as { id: string; dia_fechamento: number; dia_vencimento: number } | null;
  if (error || !x || !fatura || !cartao) throw new Error("Só compras no crédito podem mudar de fatura");
  const ref = faturaPorFechamento(
    { id: cartao.id, diaFechamento: cartao.dia_fechamento, diaVencimento: cartao.dia_vencimento },
    indiceMes(fatura.fechamento) + deslocamento,
  );
  const nova = await sb.rpc("obter_ou_criar_fatura", { cartao: cartao.id, fechamento: ref.fechamento, vencimento: ref.vencimento });
  if (nova.error) throw new Error("Não foi possível achar a fatura");
  const up = await sb.from("lancamentos").update({ fatura_id: nova.data }).eq("id", lancamentoId);
  if (up.error) throw new Error("Não foi possível mover");
}

export async function saldoFaturasParciaisCom(sb: SupabaseClient, mes: number): Promise<number> {
  const [l, fat] = await Promise.all([
    todosLancamentosCom(sb),
    sb.from("faturas").select("id, vencimento, status").neq("status", "paga"),
  ]);
  return saldoFaturasParciais((fat.data ?? []) as { id: string; vencimento: string; status: string }[], totaisPorFatura(l), mes);
}
