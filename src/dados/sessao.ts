import "server-only";
import { cache } from "react";
import { clienteServidor } from "@/lib/supabase/servidor";

export type Sessao = {
  usuarioId: string;
  membro: { id: string; nome: string };
  casaId: string;
  membros: { id: string; nome: string }[];
};

/** Usuário logado (id) ou null. */
export const usuarioLogado = cache(async (): Promise<string | null> => {
  const sb = await clienteServidor();
  const { data } = await sb.auth.getClaims();
  return (data?.claims?.sub as string | undefined) ?? null;
});

/** Sessão completa: usuário, seu membro, a casa e os membros da casa. null se não logado ou sem casa. */
export const obterSessao = cache(async (): Promise<Sessao | null> => {
  const usuarioId = await usuarioLogado();
  if (!usuarioId) return null;
  const sb = await clienteServidor();
  const { data } = await sb.from("membros").select("id, nome, casa_id, usuario_id").order("criado_em");
  const eu = data?.find((m) => m.usuario_id === usuarioId);
  if (!eu) return null;
  return {
    usuarioId,
    membro: { id: eu.id, nome: eu.nome },
    casaId: eu.casa_id,
    membros: data!.map((m) => ({ id: m.id, nome: m.nome })),
  };
});
