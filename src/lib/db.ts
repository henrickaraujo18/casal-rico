// Acesso ao Cloudflare D1. Toda função de dados recebe um Ctx e filtra pela casa dele:
// é isso que isola uma casa da outra (o papel que a RLS tinha no Postgres).
export type Ctx = { db: D1Database; casaId: string };

type Valor = string | number | null | undefined | boolean;
const limpar = (p: Valor[]) => p.map((v) => (v === undefined ? null : typeof v === "boolean" ? (v ? 1 : 0) : v));

export const novoId = () => crypto.randomUUID();

export function sql(db: D1Database, consulta: string, ...p: Valor[]): D1PreparedStatement {
  return db.prepare(consulta).bind(...limpar(p));
}

export async function todos<T>(db: D1Database, consulta: string, ...p: Valor[]): Promise<T[]> {
  return (await sql(db, consulta, ...p).all<T>()).results;
}

export async function um<T>(db: D1Database, consulta: string, ...p: Valor[]): Promise<T | null> {
  return (await sql(db, consulta, ...p).first<T>()) ?? null;
}

/** Executa e devolve quantas linhas mudaram. */
export async function executar(db: D1Database, consulta: string, ...p: Valor[]): Promise<number> {
  return (await sql(db, consulta, ...p).run()).meta.changes ?? 0;
}

export const violouUnico = (e: unknown) => e instanceof Error && /UNIQUE constraint failed/i.test(e.message);
