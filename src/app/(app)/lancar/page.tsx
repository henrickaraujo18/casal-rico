import { exigirContexto, obterSessao } from "@/dados/sessao";
import { redirect } from "next/navigation";
import { listarCadastrosCom } from "@/dados/cadastros";
import { categoriasMaisUsadasCom, saldosDasContasCom } from "@/dados/lancamentos";
import { FormularioLancamento } from "./FormularioLancamento";

export const metadata = { title: "Lançar · Finanças do Casal" };

export default async function Lancar() {
  const sessao = await obterSessao();
  if (!sessao) redirect("/entrar");
  const sb = await exigirContexto();
  const cad = await listarCadastrosCom(sb);
  const [maisUsadas, saldos] = await Promise.all([
    categoriasMaisUsadasCom(sb, sessao.membro.id),
    saldosDasContasCom(sb, cad.contas),
  ]);
  return <FormularioLancamento cadastros={cad} membroId={sessao.membro.id} maisUsadas={maisUsadas} saldos={saldos} />;
}
