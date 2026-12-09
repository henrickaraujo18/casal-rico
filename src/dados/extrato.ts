import "server-only";
import { indiceMes } from "@/dominio/datas";
import { parseValor } from "@/dominio/dinheiro";
import type { DataISO, Lancamento } from "@/dominio/tipos";
import { SELECT_LANCAMENTO, linhaParaLancamento, type LinhaLancamento } from "./mapear";
import { executar, todos, um, type Ctx } from "@/lib/db";

export type FiltroExtrato = { mes: number; membroId?: string; forma?: string; busca?: string };

const semAcento = (s: string) => s.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();

/** Lançamentos do mês de competência, do mais recente para o mais antigo. */
export async function listarLancamentosCom(c: Ctx, f: FiltroExtrato): Promise<Lancamento[]> {
  const linhas = await todos<LinhaLancamento>(
    c.db,
    `${SELECT_LANCAMENTO} where l.casa_id = ? and l.mes_competencia = ? and (? is null or l.membro_id = ?) and (? is null or l.forma = ?)
     order by l.data desc, l.criado_em desc, l.rowid desc`,
    c.casaId, f.mes, f.membroId ?? null, f.membroId ?? null, f.forma ?? null, f.forma ?? null,
  );
  let l = linhas.map(linhaParaLancamento);
  const busca = semAcento(f.busca?.trim() ?? "");
  if (busca) l = l.filter((x) => semAcento(`${x.descricao} ${x.categoria ?? ""}`).includes(busca));
  return l;
}

export type MudancasLancamento = {
  categoriaId?: string;
  descricao?: string;
  terceiroId?: string | null;
  membroId?: string;
  valorTexto?: string;
  data?: DataISO;
};

async function alvo(c: Ctx, id: string) {
  const l = await um<{ id: string; grupo_parcelas_id: string | null; forma: string | null }>(
    c.db, "select id, grupo_parcelas_id, forma from lancamentos where id = ? and casa_id = ?", id, c.casaId);
  if (!l) throw new Error("Lançamento não encontrado");
  return l;
}

/** UPDATE lancamentos SET … WHERE <onde> AND casa_id = ? (colunas vêm de listas fixas, nunca do usuário). */
async function atualizar(c: Ctx, campos: Record<string, unknown>, onde: string, valor: string) {
  const ks = Object.keys(campos);
  if (!ks.length) return;
  try {
    await executar(c.db, `update lancamentos set ${ks.map((k) => `${k} = ?`).join(", ")} where ${onde} = ? and casa_id = ?`,
      ...(ks.map((k) => campos[k]) as (string | number | null)[]), valor, c.casaId);
  } catch {
    throw new Error("Não foi possível salvar");
  }
}

/** Edita um lançamento; com escopo 'todas', aplica categoria/descrição/pessoa a todas as parcelas do grupo. */
export async function editarLancamentoCom(
  c: Ctx,
  id: string,
  m: MudancasLancamento,
  escopo: "esta" | "todas",
): Promise<void> {
  const l = await alvo(c, id);
  const comum: Record<string, unknown> = {};
  if (m.categoriaId !== undefined) comum.categoria_id = m.categoriaId;
  if (m.descricao !== undefined) comum.descricao = m.descricao.trim().slice(0, 200);
  if (m.terceiroId !== undefined) comum.terceiro_id = m.terceiroId || null;
  if (m.membroId !== undefined) comum.membro_id = m.membroId;

  const soEsta: Record<string, unknown> = {};
  if (m.valorTexto !== undefined) {
    const v = parseValor(m.valorTexto);
    if (v === null) throw new Error("Valor inválido");
    soEsta.valor = v;
  }
  if (m.data !== undefined && l.forma !== "credito") {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(m.data)) throw new Error("Data inválida");
    soEsta.data = m.data;
    soEsta.mes_competencia = indiceMes(m.data);
  }

  if (escopo === "todas" && l.grupo_parcelas_id) {
    await atualizar(c, comum, "grupo_parcelas_id", l.grupo_parcelas_id);
    await atualizar(c, soEsta, "id", id);
    return;
  }
  await atualizar(c, { ...comum, ...soEsta }, "id", id);
}

/** Exclui o lançamento; com escopo 'todas', exclui todas as parcelas do grupo. */
export async function excluirLancamentoCom(c: Ctx, id: string, escopo: "esta" | "todas"): Promise<void> {
  const l = await alvo(c, id);
  const [col, valor] = escopo === "todas" && l.grupo_parcelas_id ? ["grupo_parcelas_id", l.grupo_parcelas_id] : ["id", id];
  try {
    await executar(c.db, `delete from lancamentos where ${col} = ? and casa_id = ?`, valor, c.casaId);
  } catch {
    throw new Error("Não foi possível excluir");
  }
}
