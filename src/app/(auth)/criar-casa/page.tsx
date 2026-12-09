import { redirect } from "next/navigation";
import { obterSessao, usuarioLogado } from "@/dados/sessao";
import { FormCriarCasa } from "./Formularios";

export default async function CriarCasa() {
  if (!(await usuarioLogado())) redirect("/entrar");
  if (await obterSessao()) redirect("/painel");
  return (
    <section className="gl cartao-auth">
      <h1>Criar a casa</h1>
      <p className="sub">A casa reúne as contas, os cartões e os lançamentos de vocês dois.</p>
      <FormCriarCasa />
      <p className="sub">Recebeu um convite? Abra o link que seu cônjuge enviou.</p>
    </section>
  );
}
