import "server-only";
import { novoId, sql, um } from "@/lib/db";

const CATEGORIAS: [string, "despesa" | "receita", string][] = [
  ["Moradia", "despesa", "#6366f1"],
  ["Mercado", "despesa", "#14b8a6"],
  ["Alimentação fora", "despesa", "#f97316"],
  ["Transporte/Carro", "despesa", "#3b82f6"],
  ["Saúde", "despesa", "#ef4444"],
  ["Educação", "despesa", "#8b5cf6"],
  ["Lazer", "despesa", "#ec4899"],
  ["Assinaturas", "despesa", "#06b6d4"],
  ["Vestuário", "despesa", "#a855f7"],
  ["Pets", "despesa", "#84cc16"],
  ["Presentes", "despesa", "#f43f5e"],
  ["Dívidas", "despesa", "#b91c1c"],
  ["Juros e tarifas", "despesa", "#78716c"],
  ["Outros", "despesa", "#64748b"],
  ["Salário", "receita", "#22c55e"],
  ["Extra", "receita", "#10b981"],
  ["Rendimentos", "receita", "#0ea5e9"],
  ["Outros", "receita", "#64748b"],
];

const nomeOu = (n: string, padrao: string) => n.trim() || padrao;

export async function casaDoUsuarioCom(db: D1Database, usuarioId: string): Promise<{ casaId: string; membroId: string } | null> {
  const m = await um<{ casa_id: string; id: string }>(db, "select casa_id, id from membros where usuario_id = ?", usuarioId);
  return m ? { casaId: m.casa_id, membroId: m.id } : null;
}

const carteira = (db: D1Database, casaId: string, membroId: string) =>
  sql(db, "insert into contas (id, casa_id, nome, tipo, dono_membro_id, saldo_inicial, principal) values (?, ?, 'Carteira', 'dinheiro', ?, 0, 0)", novoId(), casaId, membroId);

/** Cria a casa do usuário, o membro, a Carteira e as categorias padrão (spec, seção 7), numa transação. */
export async function criarCasaCom(db: D1Database, usuarioId: string, nomeCasa: string, nomeMembro: string): Promise<string> {
  if (await casaDoUsuarioCom(db, usuarioId)) throw new Error("Você já faz parte de uma casa");
  const casaId = novoId();
  const membroId = novoId();
  try {
    await db.batch([
      sql(db, "insert into casas (id, nome) values (?, ?)", casaId, nomeOu(nomeCasa, "Nossa casa")),
      sql(db, "insert into membros (id, casa_id, usuario_id, nome) values (?, ?, ?, ?)", membroId, casaId, usuarioId, nomeOu(nomeMembro, "Eu")),
      carteira(db, casaId, membroId),
      ...CATEGORIAS.map(([nome, tipo, cor]) => sql(db, "insert into categorias (id, casa_id, nome, tipo, cor) values (?, ?, ?, ?, ?)", novoId(), casaId, nome, tipo, cor)),
    ]);
  } catch {
    if (await casaDoUsuarioCom(db, usuarioId)) throw new Error("Você já faz parte de uma casa");
    throw new Error("Não foi possível criar a casa");
  }
  return casaId;
}

/** Nome da casa e e-mail de um convite ainda não usado (quem abre o link ainda não é membro). */
export async function verConviteCom(db: D1Database, token: string): Promise<{ casaNome: string; email: string } | null> {
  return um(db, "select c.nome as casaNome, v.email from convites v join casas c on c.id = v.casa_id where v.token = ? and v.usado_em is null", token);
}

/** Entra na casa do convite. O e-mail do convite precisa ser o do usuário; o convite vale uma vez. */
export async function aceitarConviteCom(db: D1Database, usuario: { id: string; email: string }, token: string, nomeMembro: string): Promise<string> {
  if (await casaDoUsuarioCom(db, usuario.id)) throw new Error("Você já faz parte de uma casa");
  const c = await um<{ id: string; casa_id: string; email: string }>(db, "select id, casa_id, email from convites where token = ? and usado_em is null", token);
  if (!c) throw new Error("Convite inválido ou já usado");
  if (c.email.toLowerCase() !== usuario.email.toLowerCase()) throw new Error("Este convite é para outro e-mail");
  const membroId = novoId();
  // marca o convite como usado só se ainda não foi (duas abas); o insert do membro depende disso
  const [marcado] = await db.batch([
    sql(db, "update convites set usado_em = ? where id = ? and usado_em is null", new Date().toISOString(), c.id),
    sql(db, "insert into membros (id, casa_id, usuario_id, nome) select ?, ?, ?, ? where changes() = 1", membroId, c.casa_id, usuario.id, nomeOu(nomeMembro, "Eu")),
    sql(db, "insert into contas (id, casa_id, nome, tipo, dono_membro_id, saldo_inicial, principal) select ?, ?, 'Carteira', 'dinheiro', ?, 0, 0 where exists (select 1 from membros where id = ?)", novoId(), c.casa_id, membroId, membroId),
  ]);
  if (!marcado.meta.changes) throw new Error("Convite inválido ou já usado");
  return c.casa_id;
}

