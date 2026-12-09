import Link from "next/link";
import type { CSSProperties } from "react";
import { CartaoVisual } from "@/componentes/CartaoVisual";
import { nomeDoLancamento, nomeTerceiro } from "@/componentes/rotulos";
import { listarCadastrosCom } from "@/dados/cadastros";
import { resumoCartoesCom } from "@/dados/faturas";
import { contaPadrao } from "@/dominio/contas";
import { diaMesCurto, hojeSP, rotuloMes, indiceMes } from "@/dominio/datas";
import { formatBRL, formatBRLCurto } from "@/dominio/dinheiro";
import { clienteServidor } from "@/lib/supabase/servidor";
import { MoverCompra, PagarFatura } from "./AcoesFatura";

export const metadata = { title: "Faturas · Finanças do Casal" };

const pct = (x: number) => `${Math.round(x * 100)}%`;

export default async function Faturas() {
  const sb = await clienteServidor();
  const hoje = hojeSP();
  const [cad, resumos] = await Promise.all([listarCadastrosCom(sb), resumoCartoesCom(sb, hoje)]);
  const nomeMembro = (id: string | null) => cad.membros.find((m) => m.id === id)?.nome ?? "do casal";
  const contas = cad.contas.filter((c) => c.tipo !== "dinheiro").map((c) => ({ id: c.id, nome: c.nome }));

  return (
    <>
      <div className="top">
        <h1>Cartões e faturas</h1>
        <Link className="btn" href="/faturas/importar">
          Importar fatura
        </Link>
      </div>
      {resumos.length === 0 ? (
        <section className="gl secao">
          <p className="note">
            Nenhum cartão ainda. <Link href="/configuracoes">Cadastre um cartão</Link> com dia de fechamento e vencimento.
          </p>
        </section>
      ) : (
        <div className="g">
          {resumos.map((r, ci) => {
            const c = r.cartao;
            const fp = r.fechadaAPagar;
            const max = Math.max(...r.proximas.map((f) => f.total), 1);
            const uso = c.limite ? r.limiteUsado / c.limite : 0;
            const padrao =
              c.contaPagadoraId ?? (contas.length ? contaPadrao("pix", c.donoMembroId ?? cad.membros[0]?.id ?? "", cad.contas) : "");
            return (
              <section key={c.id} className="gl s6" style={{ "--k": c.cor } as CSSProperties} aria-label={`Cartão ${c.nome}`}>
                <CartaoVisual
                  nome={c.nome}
                  cor={c.cor}
                  dono={nomeMembro(c.donoMembroId)}
                  valor={r.aberta.total}
                  fechamento={r.aberta.fechamento}
                  vencimento={r.aberta.vencimento}
                />
                {fp && fp.id && (
                  <div className="hint">
                    Fatura fechada em {diaMesCurto(fp.fechamento)}: <b>{formatBRL(fp.total)}</b>, vence {diaMesCurto(fp.vencimento)}.
                    {fp.pago > 0 && <> Já pago {formatBRL(fp.pago)}.</>}
                    <PagarFatura faturaId={fp.id} restante={fp.total - fp.pago} contas={contas} contaPadraoId={padrao} />
                  </div>
                )}
                {!fp && r.ultimaFechada?.status === "paga" && r.ultimaFechada.vencimento >= hoje && (
                  <p className="aviso ok" role="status">
                    Fatura que vence {diaMesCurto(r.ultimaFechada.vencimento)} paga ({formatBRL(r.ultimaFechada.total)}).
                  </p>
                )}
                {c.limite > 0 && (
                  <>
                    <div style={{ display: "flex", justifyContent: "space-between", fontSize: 13.5, marginTop: 14 }}>
                      <span>Limite usado {pct(uso)}</span>
                      <span className="note">
                        {formatBRL(r.limiteUsado)} de {formatBRL(c.limite)}
                      </span>
                    </div>
                    <div className="meter">
                      <i className={uso > 0.9 ? "x" : uso > 0.6 ? "w" : ""} style={{ width: `${Math.min(uso * 100, 100)}%` }} />
                    </div>
                  </>
                )}
                <div className="inv" aria-label="Próximas 4 faturas">
                  {r.proximas.map((f, i) => (
                    <div key={f.fechamento}>
                      <span>{formatBRLCurto(f.total)}</span>
                      <i style={{ height: Math.max((f.total / max) * 55, 3), animationDelay: `${ci * 80 + i * 70}ms` }} />
                      {rotuloMes(indiceMes(f.vencimento)).split(" ")[0]}
                    </div>
                  ))}
                </div>
                <details>
                  <summary>Compras da fatura aberta ({r.compras.length})</summary>
                  {r.compras.length ? (
                    r.compras.map((l) => (
                      <div key={l.id} className="row">
                        <span className="n">
                          {nomeDoLancamento(l)}
                          {l.terceiroId && <span className="tag t3">de {nomeTerceiro(l, cad.terceiros)}</span>}
                        </span>
                        <span className="s">
                          {diaMesCurto(l.data)} · {nomeMembro(l.membroId)}
                          {l.parcela ? ` · ${l.parcela.numero}/${l.parcela.total}` : ""}
                        </span>
                        <b className="val">{formatBRL(l.valor)}</b>
                        <MoverCompra id={l.id} />
                      </div>
                    ))
                  ) : (
                    <p className="note">Nenhuma compra ainda.</p>
                  )}
                </details>
              </section>
            );
          })}
        </div>
      )}
      <p className="note">
        As barras mostram as próximas 4 faturas, já com as parcelas futuras. Pagar a fatura é uma transferência da conta para o
        cartão e não conta como gasto de novo.
      </p>
    </>
  );
}
