import Link from "next/link";
import { FiltroPessoa } from "@/componentes/FiltroPessoa";
import { SeletorMes } from "@/componentes/SeletorMes";
import { listarCadastrosCom } from "@/dados/cadastros";
import { listarLancamentosCom } from "@/dados/extrato";
import { hojeSP, indiceMes } from "@/dominio/datas";
import { formatBRL } from "@/dominio/dinheiro";
import { clienteServidor } from "@/lib/supabase/servidor";
import { ListaExtrato } from "./ListaExtrato";

export const metadata = { title: "Extrato · Finanças do Casal" };

const FORMAS = [
  ["", "Todas"],
  ["dinheiro", "Dinheiro"],
  ["pix", "Pix"],
  ["debito", "Débito"],
  ["credito", "Crédito"],
];

export default async function Extrato({
  searchParams,
}: {
  searchParams: Promise<{ mes?: string; quem?: string; forma?: string; q?: string }>;
}) {
  const p = await searchParams;
  const mes = Number.isInteger(Number(p.mes)) && p.mes ? Number(p.mes) : indiceMes(hojeSP());
  const sb = await clienteServidor();
  const [cad, lancamentos] = await Promise.all([
    listarCadastrosCom(sb),
    listarLancamentosCom(sb, { mes, membroId: p.quem || undefined, forma: p.forma || undefined, busca: p.q }),
  ]);
  const entradas = lancamentos.filter((l) => l.tipo === "receita").reduce((s, l) => s + l.valor, 0);
  const saidas = lancamentos.filter((l) => l.tipo === "despesa").reduce((s, l) => s + l.valor, 0);
  const link = (mudar: Record<string, string>) => {
    const q = new URLSearchParams({ mes: String(mes), ...(p.quem ? { quem: p.quem } : {}), ...(p.forma ? { forma: p.forma } : {}), ...(p.q ? { q: p.q } : {}), ...mudar });
    for (const [k, v] of [...q]) if (!v) q.delete(k);
    return `/extrato?${q}`;
  };

  return (
    <>
      <div className="top">
        <h1>Extrato</h1>
        <SeletorMes mes={mes} />
      </div>
      <div className="top">
        <FiltroPessoa membros={cad.membros} atual={p.quem} />
        <div className="seg">
          {FORMAS.map(([v, t]) => (
            <Link key={v} href={link({ forma: v })} className={`chip ${(p.forma ?? "") === v ? "on" : ""}`} scroll={false}>
              {t}
            </Link>
          ))}
        </div>
        <form action="/extrato" className="search busca">
          <input type="hidden" name="mes" value={mes} />
          {p.quem && <input type="hidden" name="quem" value={p.quem} />}
          {p.forma && <input type="hidden" name="forma" value={p.forma} />}
          <input className="f" type="search" name="q" defaultValue={p.q} placeholder="Buscar descrição ou categoria" aria-label="Buscar" />
        </form>
      </div>
      <section className="gl">
        <h2>
          {lancamentos.length} lançamento{lancamentos.length === 1 ? "" : "s"}{" "}
          <small>
            entradas {formatBRL(entradas)} · saídas {formatBRL(saidas)}
          </small>
        </h2>
        {lancamentos.length ? (
          <ListaExtrato lancamentos={lancamentos} cad={cad} />
        ) : (
          <p className="note">Nada encontrado com esses filtros.</p>
        )}
      </section>
      <p className="note">Compras de terceiros aparecem aqui e na fatura, mas ficam fora do painel do casal.</p>
    </>
  );
}
