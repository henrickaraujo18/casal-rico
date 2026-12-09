"use server";

import { redirect } from "next/navigation";
import { clienteServidor } from "@/lib/supabase/servidor";

export async function acaoCriarCasa(_: { erro?: string }, form: FormData): Promise<{ erro?: string }> {
  const nomeCasa = String(form.get("nomeCasa") ?? "").trim();
  const nomeMembro = String(form.get("nomeMembro") ?? "").trim();
  if (!nomeCasa || !nomeMembro) return { erro: "Preencha o nome da casa e o seu nome." };
  const sb = await clienteServidor();
  const { error } = await sb.rpc("criar_casa", { nome_casa: nomeCasa, nome_membro: nomeMembro });
  if (error && !/já faz parte/.test(error.message)) return { erro: "Não foi possível criar a casa. Tente de novo." };
  redirect("/painel");
}

export async function acaoAceitarConvite(
  _: { erro?: string },
  form: FormData,
): Promise<{ erro?: string }> {
  const token = String(form.get("token") ?? "");
  const nome = String(form.get("nomeMembro") ?? "").trim();
  if (!nome) return { erro: "Informe o seu nome." };
  const sb = await clienteServidor();
  const { error } = await sb.rpc("aceitar_convite", { token, nome_membro: nome });
  if (error) {
    if (/outro e-mail/.test(error.message)) return { erro: "Este convite foi feito para outro e-mail." };
    if (/já faz parte/.test(error.message)) return { erro: "Você já faz parte de uma casa." };
    return { erro: "Convite inválido ou já usado." };
  }
  redirect("/painel");
}
