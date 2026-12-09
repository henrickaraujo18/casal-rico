import { redirect } from "next/navigation";
import { usuarioLogado } from "@/dados/sessao";
import { FormEntrar } from "./FormEntrar";

export default async function Entrar({ searchParams }: { searchParams: Promise<{ volta?: string; erro?: string }> }) {
  const { volta, erro } = await searchParams;
  const destino = volta?.startsWith("/") && !volta.startsWith("//") ? volta : "/painel";
  if (await usuarioLogado()) redirect(destino);
  return (
    <section className="gl cartao-auth">
      <div className="brand">
        <span className="logo" /> Finanças do Casal
      </div>
      <h1>Entrar</h1>
      <p className="sub">Use e-mail e senha, ou receba um link de acesso no e-mail.</p>
      {erro && (
        <p className="aviso erro" role="alert">
          O link expirou ou é inválido. Peça outro.
        </p>
      )}
      <FormEntrar volta={destino} />
    </section>
  );
}
