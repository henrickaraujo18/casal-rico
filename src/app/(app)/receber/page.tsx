import { redirect } from "next/navigation";
import { ContaAnimada } from "@/componentes/ContaAnimada";
import { FormAcao } from "@/componentes/FormAcao";
import { meioDoLancamento, nomeDoLancamento } from "@/componentes/rotulos";
import { listarCadastrosCom } from "@/dados/cadastros";
import { resumoTerceirosCom } from "@/dados/receber";
import { obterSessao } from "@/dados/sessao";
import { contaPadrao } from "@/dominio/contas";
import { diaMesCurto, hojeSP } from "@/dominio/datas";
import { formatBRL } from "@/dominio/dinheiro";
import { clienteServidor } from "@/lib/supabase/servidor";
import { acaoCriarTerceiro } from "../configuracoes/acoes";
import { Receber } from "./Receber";

export const metadata = { title: "A receber · Finanças do Casal" };

export default async function AReceber() {
  const sessao = await obterSessao();
  if (!sessao) redirect("/entrar");
  const sb = await clienteServidor();
  const hoje = hojeSP();
  const [cad, resumos] = await Promise.all([listarCadastrosCom(sb), resumoTerceirosCom(sb, hoje)]);
  const contas = cad.contas.map((c) => ({ id: c.id, nome: c.nome }));
  const padrao = contaPadrao("pix", sessao.membro.id, cad.contas);
  const ordem = [...resumos].sort((a, b) => b.saldo.emAberto + b.saldo.futuro - (a.saldo.emAberto + a.saldo.futuro));

  return (
    <>
      <div className="top">
        <h1>A receber</h1>
        <FormAcao acao={acaoCriarTerceiro} botao="Adicionar" className="seg nova-pessoa">
          <input className="f" name="nome" placeholder="Nova pessoa" aria-label="Nova pessoa" required style={{ width: "12em" }} />
        </FormAcao>
      </div>
      {ordem.length === 0 ? (
        <section className="gl secao">
          <p className="note">
            Ninguém ainda. Quando lançar uma compra para outra pessoa (ex.: Mãe), marque &quot;É de terceiro?&quot; e ela aparece
            aqui com o que deve.
          </p>
        </section>
      ) : (
        <div className="g">
          {ordem.map(({ terceiro: t, saldo, compras }) => {
            const aberto = Math.max(saldo.emAberto, 0);
            const total = saldo.emAberto + saldo.futuro; // adiantamentos abatem das parcelas futuras
            const sugerido = aberto > 0 ? aberto : total;
            return (
              <section key={t.id} className="gl s6" aria-label={`A receber de ${t.nome}`}>
                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 8 }}>
                  <h2 style={{ margin: 0 }}>{t.nome}</h2>
                  <ContaAnimada centavos={aberto} className="big emaberto" style={{ fontSize: 30, margin: 0 }} />
                </div>
                <p className="note" style={{ margin: "4px 0 8px" }}>
                  em aberto até hoje
                  {saldo.futuro > 0 && ` · mais ${formatBRL(saldo.futuro)} em parcelas futuras`}
                  {saldo.recebido > 0 && ` · já recebeu ${formatBRL(saldo.recebido)}`}
                  {saldo.emAberto < 0 && ` · recebeu ${formatBRL(-saldo.emAberto)} a mais (adiantado)`}
                </p>
                {compras.length ? (
                  <details>
                    <summary>Compras ({compras.length})</summary>
                    {compras.map((l) => (
                      <div key={l.id} className="row">
                        <span className="n">{nomeDoLancamento(l)}</span>
                        <span className="s">
                          {diaMesCurto(l.data)} · {meioDoLancamento(l, cad.cartoes)}
                          {l.vencimento ? ` · vence ${diaMesCurto(l.vencimento)}` : ""}
                        </span>
                        <b className="val">{formatBRL(l.valor)}</b>
                      </div>
                    ))}
                  </details>
                ) : (
                  <p className="note">Nenhuma compra marcada para esta pessoa.</p>
                )}
                {total > 0 && contas.length > 0 && (
                  <Receber key={sugerido} terceiroId={t.id} nome={t.nome} emAberto={sugerido} contas={contas} contaPadraoId={padrao} />
                )}
              </section>
            );
          })}
        </div>
      )}
      <p className="note">O que terceiros devolvem não conta como renda do casal, e as compras deles ficam fora dos gastos.</p>
    </>
  );
}
