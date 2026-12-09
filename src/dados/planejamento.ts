import "server-only";
import { executar, novoId, sql, todos, type Ctx } from "@/lib/db";
import { listarCadastrosCom } from "./cadastros";
import { todosLancamentosCom } from "./consultas";
import { listarRecorrenciasCom, type Recorrencia } from "./recorrencias";
import { hojeSP, indiceMes } from "@/dominio/datas";
import { parseValor } from "@/dominio/dinheiro";
import { gastosDoMes } from "@/dominio/indicadores";
import { guardarPorMes } from "@/dominio/recorrencias";
import type { DataISO } from "@/dominio/tipos";

const valorOuErro = (t: string, msg = "Valor inválido") => {
  const v = parseValor(t);
  if (v === null || v <= 0) throw new Error(msg);
  return v;
};

/** Valor vazio ou zero remove o limite. */
export async function salvarLimiteCom(c: Ctx, categoriaId: string, valorTexto: string) {
  const t = valorTexto.trim();
  if (!t || parseValor(t) === 0) {
    await executar(c.db, "delete from limites where categoria_id = ? and casa_id = ?", categoriaId, c.casaId);
    return;
  }
  const valor = valorOuErro(t);
  try {
    await executar(c.db, "insert into limites (id, casa_id, categoria_id, valor) values (?, ?, ?, ?) on conflict (categoria_id) do update set valor = excluded.valor where limites.casa_id = excluded.casa_id",
      novoId(), c.casaId, categoriaId, valor);
  } catch {
    throw new Error("Não foi possível salvar o limite");
  }
}

export async function salvarObjetivoCom(c: Ctx, e: { nome: string; alvoTexto: string; prazo: DataISO | null; contaId?: string | null }) {
  if (!e.nome.trim()) throw new Error("Dê um nome ao objetivo");
  const valor_alvo = valorOuErro(e.alvoTexto, "Valor do objetivo inválido");
  const id = novoId();
  try {
    await executar(c.db, "insert into objetivos (id, casa_id, nome, valor_alvo, prazo, conta_id) values (?, ?, ?, ?, ?, ?)", id, c.casaId, e.nome.trim(), valor_alvo, e.prazo || null, e.contaId ?? null);
  } catch {
    throw new Error("Não foi possível salvar o objetivo");
  }
  return { id };
}

/** Soma no próprio banco: os dois guardando ao mesmo tempo não perdem um aporte. */
export async function aportarObjetivoCom(c: Ctx, id: string, valorTexto: string) {
  const v = valorOuErro(valorTexto);
  if (!(await executar(c.db, "update objetivos set aportes = aportes + ? where id = ? and casa_id = ?", v, id, c.casaId)))
    throw new Error("Objetivo não encontrado");
}

export async function salvarDividaCom(c: Ctx, e: { nome: string; saldoTexto: string; parcelaTexto: string; dataFinal: DataISO | null }) {
  if (!e.nome.trim()) throw new Error("Dê um nome à dívida");
  const saldo_devedor = valorOuErro(e.saldoTexto, "Saldo devedor inválido");
  const parcela = valorOuErro(e.parcelaTexto, "Parcela inválida");
  const id = novoId();
  try {
    await executar(c.db, "insert into dividas (id, casa_id, nome, saldo_devedor, parcela, data_final) values (?, ?, ?, ?, ?, ?)", id, c.casaId, e.nome.trim(), saldo_devedor, parcela, e.dataFinal || null);
  } catch {
    throw new Error("Não foi possível salvar a dívida");
  }
  return { id };
}

/**
 * Paga uma parcela: despesa em "Dívidas" saindo da conta e saldo devedor reduzido, numa transação.
 * O valor é calculado no banco (no máximo o que ainda se deve), então dois pagamentos juntos não passam do saldo.
 */
export async function pagarParcelaDividaCom(c: Ctx, p: { dividaId: string; contaId: string; membroId: string }, hoje: DataISO = hojeSP()) {
  const lid = novoId();
  let r: D1Result[];
  try {
    r = await c.db.batch([
      sql(c.db,
        `insert into lancamentos (id, casa_id, tipo, valor, data, mes_competencia, forma, categoria_id, membro_id, conta_id, descricao, divida_id)
         select ?, d.casa_id, 'despesa', min(d.parcela, d.saldo_devedor), ?, ?, 'pix',
                (select id from categorias where casa_id = d.casa_id and nome = 'Dívidas' and tipo = 'despesa'), ?, ?, 'Parcela ' || d.nome, d.id
         from dividas d where d.id = ? and d.casa_id = ? and min(d.parcela, d.saldo_devedor) > 0`,
        lid, hoje, indiceMes(hoje), p.membroId, p.contaId, p.dividaId, c.casaId),
      sql(c.db, `update dividas set saldo_devedor = saldo_devedor - (select valor from lancamentos where id = ?) where id = ? and casa_id = ? and exists (select 1 from lancamentos where id = ?)`,
        lid, p.dividaId, c.casaId, lid),
      sql(c.db, "select valor from lancamentos where id = ?", lid),
    ]);
  } catch {
    throw new Error("Não foi possível pagar a parcela");
  }
  const pago = (r[2].results[0] as { valor: number } | undefined)?.valor;
  if (!pago) throw new Error("Essa dívida já está quitada");
  return pago;
}

export type DadosPlanejamento = {
  limites: { categoriaId: string; categoria: string; cor: string; limite: number; gasto: number }[];
  objetivos: { id: string; nome: string; alvo: number; aportes: number; prazo: DataISO | null; guardarPorMes: number | null }[];
  dividas: { id: string; nome: string; saldo: number; parcela: number; dataFinal: DataISO | null }[];
  recorrencias: Recorrencia[];
};

export async function dadosPlanejamentoCom(c: Ctx, hoje: DataISO = hojeSP()): Promise<DadosPlanejamento> {
  const mes = indiceMes(hoje);
  const [cad, l, lim, obj, div, recorrencias] = await Promise.all([
    listarCadastrosCom(c),
    todosLancamentosCom(c, mes),
    todos(c.db, "select categoria_id, valor from limites where casa_id = ? order by rowid", c.casaId),
    todos(c.db, "select id, nome, valor_alvo, aportes, prazo from objetivos where casa_id = ? order by criado_em, rowid", c.casaId),
    todos(c.db, "select id, nome, saldo_devedor, parcela, data_final from dividas where casa_id = ? order by criado_em, rowid", c.casaId),
    listarRecorrenciasCom(c),
  ]);
  const gastos = gastosDoMes(l, mes);
  const limites = (lim as { categoria_id: string; valor: number }[]).map((x) => {
    const c = cad.categorias.find((k) => k.id === x.categoria_id);
    return {
      categoriaId: x.categoria_id,
      categoria: c?.nome ?? "Categoria",
      cor: c?.cor ?? "#94a3b8",
      limite: Number(x.valor),
      gasto: gastos.filter((g) => c && g.categoria === c.nome).reduce((s, g) => s + g.valor, 0),
    };
  });
  const objetivos = (obj as { id: string; nome: string; valor_alvo: number; aportes: number; prazo: string | null }[]).map((o) => ({
    id: o.id,
    nome: o.nome,
    alvo: Number(o.valor_alvo),
    aportes: Number(o.aportes),
    prazo: o.prazo,
    guardarPorMes: guardarPorMes({ alvo: Number(o.valor_alvo), aportes: Number(o.aportes), prazo: o.prazo }, hoje),
  }));
  const dividas = (div as { id: string; nome: string; saldo_devedor: number; parcela: number; data_final: string | null }[]).map((d) => ({
    id: d.id,
    nome: d.nome,
    saldo: Number(d.saldo_devedor),
    parcela: Number(d.parcela),
    dataFinal: d.data_final,
  }));
  return { limites, objetivos, dividas, recorrencias };
}
