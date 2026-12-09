import type { Ctx } from "@/lib/db";
import { criarCasaCom } from "@/dados/casa";
import { criarUsuarioCom } from "@/dados/usuarios";
import { banco } from "./banco";

/** Usuário novo com a própria casa; devolve o contexto para as funções de dados. */
export async function casaDeTeste(prefixo: string, nomeMembro = "Ana") {
  const db = await banco();
  const u = await criarUsuarioCom(db, `${prefixo}-${crypto.randomUUID().slice(0, 8)}@teste.local`, "senha-de-teste-123");
  const casaId = await criarCasaCom(db, u.id, `Casa ${prefixo}`, nomeMembro);
  const membroId = (await db.prepare("select id from membros where casa_id = ?").bind(casaId).first<{ id: string }>())!.id;
  const ctx: Ctx = { db, casaId };
  return { db, ctx, casaId, membroId, usuarioId: u.id };
}
