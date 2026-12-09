import Link from "next/link";
import { redirect } from "next/navigation";
import { listarCadastrosCom } from "@/dados/cadastros";
import { obterSessao } from "@/dados/sessao";
import { clienteServidor } from "@/lib/supabase/servidor";
import { Importar } from "./Importar";

export const metadata = { title: "Importar fatura · Finanças do Casal" };

export default async function ImportarFatura({ searchParams }: { searchParams: Promise<{ cartao?: string }> }) {
  const sessao = await obterSessao();
  if (!sessao) redirect("/entrar");
  const cad = await listarCadastrosCom(await clienteServidor());
  const { cartao } = await searchParams;
  if (!cad.cartoes.length)
    return (
      <>
        <div className="top">
          <h1>Importar fatura</h1>
        </div>
        <section className="gl secao">
          <p className="note">
            Cadastre um cartão antes: <Link href="/configuracoes">Configurações</Link>.
          </p>
        </section>
      </>
    );
  return (
    <Importar
      cartoes={cad.cartoes.map((c) => ({ id: c.id, nome: c.nome }))}
      cartaoInicial={cad.cartoes.some((c) => c.id === cartao) ? cartao! : cad.cartoes[0].id}
      categorias={cad.categorias.filter((c) => c.tipo === "despesa").map((c) => ({ id: c.id, nome: c.nome }))}
      membros={cad.membros.map((m) => ({ id: m.id, nome: m.id === sessao.membro.id ? "Você" : m.nome }))}
      terceiros={cad.terceiros.map((t) => ({ id: t.id, nome: t.nome }))}
    />
  );
}
