import { verConviteCom } from "@/dados/casa";
import { obterSessao, usuarioLogado } from "@/dados/sessao";
import { bancoDoServidor } from "@/lib/db-servidor";
import { redirect } from "next/navigation";
import { FormAceitarConvite } from "../../criar-casa/Formularios";

export default async function Convite({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  if (!(await usuarioLogado())) redirect(`/entrar?volta=${encodeURIComponent(`/convite/${token}`)}`);
  if (await obterSessao()) redirect("/painel");
  const convite = await verConviteCom(await bancoDoServidor(), token);
  return (
    <section className="gl cartao-auth">
      <h1>Convite</h1>
      {convite ? (
        <>
          <p className="sub">
            Você foi convidado(a) para a casa <strong>{convite.casaNome}</strong>.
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
