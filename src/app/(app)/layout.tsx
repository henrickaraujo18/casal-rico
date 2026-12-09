import { redirect } from "next/navigation";
import { FundoLuzes } from "@/componentes/FundoLuzes";
import { Navegacao } from "@/componentes/Navegacao";
import { gerarRecorrenciasPendentes } from "@/dados/recorrencias";
import { obterSessao, usuarioLogado } from "@/dados/sessao";

export default async function LayoutApp({ children }: { children: React.ReactNode }) {
  if (!(await obterSessao())) redirect((await usuarioLogado()) ? "/criar-casa" : "/entrar");
  await gerarRecorrenciasPendentes();
  return (
    <>
      <FundoLuzes />
      <div className="app">
        <Navegacao />
        <main id="v">{children}</main>
      </div>
    </>
  );
}
