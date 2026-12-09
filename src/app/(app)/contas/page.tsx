import Link from "next/link";
import { ContaAnimada } from "@/componentes/ContaAnimada";
import { listarCadastrosCom } from "@/dados/cadastros";
import { saldosDasContasCom } from "@/dados/contas";
import { clienteServidor } from "@/lib/supabase/servidor";
import { ListaContas } from "./ListaContas";

export const metadata = { title: "Contas · Finanças do Casal" };

export default async function Contas() {
  const sb = await clienteServidor();
  const [cad, saldos] = await Promise.all([listarCadastrosCom(sb), saldosDasContasCom(sb)]);
  const nome = (id: string | null) => cad.membros.find((m) => m.id === id)?.nome ?? "Do casal";
  const itens = saldos.map((s) => ({ id: s.conta.id, nome: s.conta.nome, tipo: s.conta.tipo, dono: nome(s.conta.donoMembroId), saldo: s.saldo }));
  const total = itens.reduce((a, c) => a + c.saldo, 0);
  return (
    <>
      <div className="top">
        <h1>Contas</h1>
        <Link className="btn ghost" href="/configuracoes">
          Nova conta
        </Link>
      </div>
      <section className="gl secao">
        <h2>
          Saldo total <small>em todas as contas</small>
        </h2>
        <ContaAnimada centavos={total} className="big" />
        <ListaContas contas={itens} />
      </section>
      <p className="note">
        Confira o saldo de vez em quando com o que o banco mostra. A diferença vira um ajuste e não entra como gasto nem
        receita.
      </p>
    </>
  );
}
