import "server-only";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { cache } from "react";
import { todos, type Ctx } from "@/lib/db";
import { bancoDoServidor } from "@/lib/db-servidor";
import { casaDoUsuarioCom } from "./casa";
import { DIAS_SESSAO, usuarioDaSessaoCom, type Usuario } from "./usuarios";

export const COOKIE_SESSAO = "sessao";

export type Sessao = {
  usuarioId: string;
  membro: { id: string; nome: string };
  casaId: string;
  membros: { id: string; nome: string }[];
};

/** Usuário logado (pelo cookie de sessão) ou null. */
export const usuarioLogado = cache(async (): Promise<Usuario | null> => {
  const token = (await cookies()).get(COOKIE_SESSAO)?.value;
  return usuarioDaSessaoCom(await bancoDoServidor(), token);
});

/** Sessão completa: usuário, seu membro, a casa e os membros da casa. null se não logado ou sem casa. */
export const obterSessao = cache(async (): Promise<Sessao | null> => {
  const u = await usuarioLogado();
  if (!u) return null;
  const db = await bancoDoServidor();
  const casa = await casaDoUsuarioCom(db, u.id);
  if (!casa) return null;
  const membros = await todos<{ id: string; nome: string }>(db, "select id, nome from membros where casa_id = ? order by criado_em, rowid", casa.casaId);
  return {
    usuarioId: u.id,
    membro: membros.find((m) => m.id === casa.membroId)!,
    casaId: casa.casaId,
    membros,
  };
});

/** Banco + casa da sessão para as funções de dados; null se não logado ou sem casa. */
export const obterContexto = cache(async (): Promise<Ctx | null> => {
  const s = await obterSessao();
  return s ? { db: await bancoDoServidor(), casaId: s.casaId } : null;
});

/** Grava (ou apaga, com token null) o cookie de sessão. Só em Server Actions e Route Handlers. */
export async function gravarCookieSessao(token: string | null): Promise<void> {
  const jar = await cookies();
  if (!token) {
    jar.delete(COOKIE_SESSAO);
    return;
  }
  jar.set(COOKIE_SESSAO, token, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
    maxAge: DIAS_SESSAO * 86_400,
  });
}

/** Como obterContexto, mas manda para /entrar quando não há sessão (páginas e Server Actions). */
export async function exigirContexto(): Promise<Ctx> {
  const c = await obterContexto();
  if (!c) redirect("/entrar");
  return c;
}
