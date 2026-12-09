import { redirect } from "next/navigation";
import { Anel } from "@/componentes/Anel";
import { Barra } from "@/componentes/Barra";
import { FormAcao } from "@/componentes/FormAcao";
import { listarCadastrosCom } from "@/dados/cadastros";
import { dadosPlanejamentoCom } from "@/dados/planejamento";
import { obterSessao } from "@/dados/sessao";
import { contaPadrao } from "@/dominio/contas";
import { diaMesCurto, hojeSP } from "@/dominio/datas";
import { formatBRL } from "@/dominio/dinheiro";
import { clienteServidor } from "@/lib/supabase/servidor";
import {
  aportarObjetivo,
  pagarParcelaDivida,
  salvarDivida,
  salvarLimite,
  salvarObjetivo,
  salvarRecorrencia,
} from "./acoes";
import { BotoesRecorrencia } from "./BotoesRecorrencia";

export const metadata = { title: "Planejamento · Finanças do Casal" };

const FORMAS = [
  ["pix", "Pix"],
  ["debito", "Débito"],
  ["dinheiro", "Dinheiro"],
  ["credito", "Crédito"],
];
const dataCurta = (d: string) => `${diaMesCurto(d)}/${d.slice(2, 4)}`;

export default async function Planejamento() {
  const sessao = await obterSessao();
  if (!sessao) redirect("/entrar");
  const sb = await clienteServidor();
  const hoje = hojeSP();
  const [cad, d] = await Promise.all([listarCadastrosCom(sb), dadosPlanejamentoCom(sb, hoje)]);
  const despesas = cad.categorias.filter((c) => c.tipo === "despesa");
  const contasBanco = cad.contas.filter((c) => c.tipo !== "dinheiro");
  const contaMinha = contaPadrao("pix", sessao.membro.id, cad.contas);
  const nomeCat = (id: string | null) => cad.categorias.find((c) => c.id === id)?.nome ?? "";
  const nomeMembro = (id: string) => (id === sessao.membro.id ? "Você" : cad.membros.find((m) => m.id === id)?.nome ?? "");
  const rendaBase = d.recorrencias.filter((r) => r.ativa && r.modelo.tipo === "receita").reduce((a, r) => a + r.modelo.valor, 0);

  return (
    <div className="in">
      <div className="top">
        <h1>Planejamento</h1>
      </div>
      <div className="g">
        <section className="gl secao s6" aria-labelledby="p-limites">
          <h2 id="p-limites">
            Limites por categoria <small>neste mês</small>
          </h2>
          {d.limites.length ? (
            d.limites.map((l, i) => {
              const f = l.gasto / l.limite;
              return (
                <div key={l.categoriaId} className="lim">
                  <div className="lim-t">
                    <span>
                      <i className="dot" style={{ background: l.cor }} /> {l.categoria}
                    </span>
                    <span className="note">
                      {formatBRL(l.gasto)} de {formatBRL(l.limite)}
                    </span>
                  </div>
                  <Barra fracao={f} tom={f > 1 ? "estourou" : f >= 0.8 ? "alerta" : "normal"} atraso={i * 70} />
                </div>
              );
            })
          ) : (
            <p className="note">Nenhum limite ainda. Comece pelas categorias que mais pesam, como Mercado.</p>
          )}
          <details>
            <summary>Definir ou mudar um limite</summary>
            <FormAcao acao={salvarLimite} botao="Salvar limite">
              <label>
                Categoria
                <select className="f" name="categoriaId" required>
                  {despesas.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.nome}
                    </option>
                  ))}
                </select>
              </label>
              <label>
                Limite por mês (R$)
                <input className="f" name="valor" inputMode="decimal" placeholder="vazio remove" />
              </label>
            </FormAcao>
          </details>
        </section>

        <section className="gl secao s6" aria-labelledby="p-objetivos">
          <h2 id="p-objetivos">Objetivos</h2>
          {d.objetivos.length ? (
            d.objetivos.map((o) => (
              <div key={o.id} className="obj" aria-label={`Objetivo ${o.nome}`} role="group">
                <div className="ring mini">
                  <Anel fracao={o.aportes / o.alvo} cor="var(--tl)" />
                  <div className="c">
                    <b>{Math.min(100, Math.round((o.aportes / o.alvo) * 100))}%</b>
                  </div>
                </div>
                <div className="obj-t">
                  <strong>{o.nome}</strong>
                  <span className="note">
                    {formatBRL(o.aportes)} de {formatBRL(o.alvo)}
                  </span>
                  {o.guardarPorMes !== null && o.prazo && (
                    <span className="note">
                      guardar <b>{formatBRL(o.guardarPorMes)}/mês</b> até {dataCurta(o.prazo)}
                    </span>
                  )}
                  {o.aportes >= o.alvo && <span className="note">Objetivo atingido 🎉</span>}
                  <details>
                    <summary>Guardar dinheiro</summary>
                    <FormAcao acao={aportarObjetivo} botao="Guardar">
                      <input type="hidden" name="id" value={o.id} />
                      <label>
                        Quanto (R$)
                        <input className="f" name="valor" inputMode="decimal" required />
                      </label>
                    </FormAcao>
                  </details>
                </div>
              </div>
            ))
          ) : (
            <p className="note">Nenhum objetivo ainda. Um bom primeiro: &quot;Reserva de emergência&quot;, de 6 meses de gastos.</p>
          )}
          <details>
            <summary>Novo objetivo</summary>
            <FormAcao acao={salvarObjetivo} botao="Criar objetivo">
              <label>
                Nome
                <input className="f" name="nome" required placeholder="Reserva de emergência" />
              </label>
              <label>
                Valor (R$)
                <input className="f" name="alvo" inputMode="decimal" required />
              </label>
              <label>
                Prazo
                <input className="f" name="prazo" type="date" />
              </label>
            </FormAcao>
          </details>
        </section>

        <section className="gl secao s6" aria-labelledby="p-dividas">
          <h2 id="p-dividas">Dívidas</h2>
          {d.dividas.length ? (
            d.dividas.map((x) => (
              <div key={x.id} className="row" role="group" aria-label={`Dívida ${x.nome}`}>
                <span className="n">{x.nome}</span>
                <span className="s">
                  parcela {formatBRL(x.parcela)}
                  {x.dataFinal ? ` · termina ${dataCurta(x.dataFinal)}` : ""}
                </span>
                <b className="val">{formatBRL(x.saldo)}</b>
                {x.saldo > 0 && contasBanco.length > 0 && (
                  <details className="botoes">
                    <summary>Pagar parcela</summary>
                    <FormAcao acao={pagarParcelaDivida} botao={`Pagar ${formatBRL(Math.min(x.parcela, x.saldo))}`}>
                      <input type="hidden" name="id" value={x.id} />
                      <label>
                        Sai da conta
                        <select className="f" name="contaId" defaultValue={contaMinha}>
                          {contasBanco.map((c) => (
                            <option key={c.id} value={c.id}>
                              {c.nome}
                            </option>
                          ))}
                        </select>
                      </label>
                    </FormAcao>
                  </details>
                )}
              </div>
            ))
          ) : (
            <p className="note">Nenhuma dívida cadastrada.</p>
          )}
          <details>
            <summary>Nova dívida</summary>
            <FormAcao acao={salvarDivida} botao="Cadastrar dívida">
              <label>
                Nome
                <input className="f" name="nome" required placeholder="Financiamento do carro" />
              </label>
              <label>
                Quanto falta pagar (R$)
                <input className="f" name="saldo" inputMode="decimal" required />
              </label>
              <label>
                Parcela (R$)
                <input className="f" name="parcela" inputMode="decimal" required />
              </label>
              <label>
                Última parcela
                <input className="f" name="dataFinal" type="date" />
              </label>
            </FormAcao>
          </details>
        </section>

        <section className="gl secao s6" aria-labelledby="p-recorrencias">
          <h2 id="p-recorrencias">
            Recorrências <small>renda base {formatBRL(rendaBase)}</small>
          </h2>
          {d.recorrencias.length ? (
            d.recorrencias.map((r) => (
              <div key={r.id} className={`row ${r.ativa ? "" : "pausada"}`} role="group" aria-label={`Recorrência ${r.modelo.descricao}`}>
                <span className="n">
                  {r.modelo.descricao}
                  {r.modelo.tipo === "receita" && <span className="tag">receita</span>}
                  {!r.ativa && <span className="tag t3">pausada</span>}
                </span>
                <span className="s">
                  todo dia {r.dia} · {nomeCat(r.modelo.categoriaId) || "sem categoria"} · {nomeMembro(r.modelo.membroId)}
                </span>
                <b className="val">{formatBRL(r.modelo.valor)}</b>
                <BotoesRecorrencia id={r.id} ativa={r.ativa} nome={r.modelo.descricao} />
              </div>
            ))
          ) : (
            <p className="note">Cadastre salário, aluguel, internet e assinaturas. Eles entram sozinhos todo mês.</p>
          )}
          <details>
            <summary>Nova recorrência</summary>
            <FormAcao acao={salvarRecorrencia} botao="Criar recorrência">
              <label>
                Tipo
                <select className="f" name="tipo" defaultValue="despesa">
                  <option value="despesa">Gasto</option>
                  <option value="receita">Entrada (salário)</option>
                </select>
              </label>
              <label>
                Nome
                <input className="f" name="descricao" required placeholder="Internet, Salário…" />
              </label>
              <label>
                Valor (R$)
                <input className="f" name="valor" inputMode="decimal" required />
              </label>
              <label>
                Todo dia
                <input className="f" name="dia" type="number" min={1} max={31} required defaultValue={5} />
              </label>
              <label>
                Categoria
                <select className="f" name="categoriaId">
                  {cad.categorias.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.nome} ({c.tipo === "receita" ? "entrada" : "gasto"})
                    </option>
                  ))}
                </select>
              </label>
              <label>
                De quem
                <select className="f" name="membroId" defaultValue={sessao.membro.id}>
                  {cad.membros.map((m) => (
                    <option key={m.id} value={m.id}>
                      {nomeMembro(m.id)}
                    </option>
                  ))}
                </select>
              </label>
              <label>
                Forma
                <select className="f" name="forma" defaultValue="pix">
                  {FORMAS.map(([v, t]) => (
                    <option key={v} value={v}>
                      {t}
                    </option>
                  ))}
                </select>
              </label>
              <label>
                Conta (Pix, débito, dinheiro)
                <select className="f" name="contaId" defaultValue={contaMinha}>
                  {cad.contas.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.nome}
                    </option>
                  ))}
                </select>
              </label>
              {cad.cartoes.length > 0 && (
                <label>
                  Cartão (crédito)
                  <select className="f" name="cartaoId">
                    {cad.cartoes.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.nome}
                      </option>
                    ))}
                  </select>
                </label>
              )}
            </FormAcao>
          </details>
        </section>
      </div>
      <p className="note">
        Entradas recorrentes chegam como &quot;confirmar valor&quot; e aparecem no painel até alguém confirmar. A soma delas é a
        renda base dos indicadores.
      </p>
    </div>
  );
}
