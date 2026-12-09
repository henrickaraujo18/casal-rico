import { redirect } from "next/navigation";
import { obterSessao, usuarioLogado } from "@/dados/sessao";
import { clienteServidor } from "@/lib/supabase/servidor";
import { FormAceitarConvite } from "../../criar-casa/Formularios";

export default async function Convite({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  if (!(await usuarioLogado())) redirect(`/entrar?volta=${encodeURIComponent(`/convite/${token}`)}`);
  if (await obterSessao()) redirect("/painel");
  const sb = await clienteServidor();
  const { data } = await sb.rpc("ver_convite", { token });
  const convite = (data as { casa_nome: string; email: string }[] | null)?.[0];
  return (
    <section className="gl cartao-auth">
      <h1>Convite</h1>
      {convite ? (
        <>
          <p className="sub">
            Você foi convidado(a) para a casa <strong>{convite.casa_nome}</strong>.
          </p>
          <FormAceitarConvite token={token} />
        </>
      ) : (
        <p className="aviso erro" role="alert">
          Este convite é inválido ou já foi usado.
        </p>
      )}
    </section>
  );
}
