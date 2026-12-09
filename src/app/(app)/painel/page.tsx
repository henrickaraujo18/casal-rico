import Link from "next/link";
import { redirect } from "next/navigation";
import { Anel } from "@/componentes/Anel";
import { Barra } from "@/componentes/Barra";
import { ContaAnimada } from "@/componentes/ContaAnimada";
import { FiltroPessoa } from "@/componentes/FiltroPessoa";
import { GraficoEntradasSaidas } from "@/componentes/GraficoEntradasSaidas";
import { MapaCalor } from "@/componentes/MapaCalor";
import { Rosca } from "@/componentes/Rosca";
import { COR_NIVEL, Semaforo, TITULO_NIVEL } from "@/componentes/Semaforo";
import { gerarRecorrenciasPendentes, pendentesConfirmacaoCom } from "@/dados/recorrencias";
import { clienteServidor } from "@/lib/supabase/servidor";
import { ConfirmarReceitas } from "./ConfirmarReceitas";
import { SeletorMes } from "@/componentes/SeletorMes";
import { Sparkline } from "@/componentes/Sparkline";
import { Vidro } from "@/componentes/Vidro";
import { dadosDoPainel, type Kpi } from "@/dados/painel";
import { obterSessao } from "@/dados/sessao";
import { diaMesCurto, hojeSP, indiceMes } from "@/dominio/datas";
import { formatBRL, formatBRLCurto } from "@/dominio/dinheiro";

export const metadata = { title: "Painel · Finanças do Casal" };

const pct = (x: number) => `${Math.round((Number.isFinite(x) ? x : 0) * 100)}%`;

function CartaoKpi({ k }: { k: Kpi }) {
  const estavel = k.variacao === null || Math.abs(k.variacao) < 0.02;
  const cls = estavel ? "nt" : k.variacao! > 0 ? "up" : "dn";
  return (
    <div className="kpi gl">
      <span>{k.rotulo}</span>
      <b>{k.valor}</b>
      {k.medidor ? (
        <>
          <em className="nt">{k.nota}</em>
          <Barra fracao={k.medidor.fracao} tom={k.medidor.alerta ? "alerta" : "normal"} />
        </>
      ) : (
        <>
          <em className={`${cls} ${k.bom ? "good" : ""}`}>
            {estavel ? "estável" : `${k.variacao! > 0 ? "▲" : "▼"} ${Math.round(Math.abs(k.variacao!) * 100)}% vs mês anterior`}
          </em>
          {k.serie && <Sparkline valores={k.serie} cor={k.cor} />}
        </>
      )}
    </div>
  );
}

export default async function Painel({ searchParams }: { searchParams: Promise<{ mes?: string; quem?: string }> }) {
  const sessao = await obterSessao();
  if (!sessao) redirect("/entrar");
  const p = await searchParams;
  const mes = p.mes && Number.isInteger(Number(p.mes)) ? Number(p.mes) : indiceMes(hojeSP());
  const quem = sessao.membros.some((m) => m.id === p.quem) ? p.quem : undefined;
  await gerarRecorrenciasPendentes();
  const [d, pendentes] = await Promise.all([dadosDoPainel(mes, quem), pendentesConfirmacaoCom(await clienteServidor())]);
  const cor = COR_NIVEL[d.nivel];
  const sobra = d.entrou - d.saiu;
  const nomeDe = (id: string) => (id === sessao.membro.id ? "Você" : sessao.membros.find((m) => m.id === id)?.nome ?? "");
  const totalQuem = d.quemGastou.reduce((a, x) => a + x.valor, 0) || 1;
  const coresQuem = ["var(--tl)", "var(--co)", "var(--bl)"];

  return (
    <div className="in">
      <div className="top">
        <h1>{TITULO_NIVEL[d.nivel]}</h1>
        <div className="seg" style={{ alignItems: "center" }}>
          <SeletorMes mes={mes} />
          <Link href="/configuracoes" className="chip" aria-label="Configurações">
            ⚙
          </Link>
        </div>
      </div>
      <div className="top">
        <FiltroPessoa membros={sessao.membros} atual={quem} euId={sessao.membro.id} />
      </div>
      {pendentes.length > 0 && <ConfirmarReceitas pendentes={pendentes} />}

      <div className="g">
        <section className="gl s7" style={{ ["--c" as string]: cor }}>
          <div className="hero">
            <div className="ring">
              <Anel fracao={d.taxaPoupanca ?? 0} cor={cor} />
              <div className="c">
                <b>{d.taxaPoupanca === null ? "—" : pct(Math.max(d.taxaPoupanca, 0))}</b>
                <span>
                  da renda
                  <br />
                  guardada
                </span>
              </div>
            </div>
            <div>
              <Semaforo nivel={d.nivel} />
              <div className="note" style={{ marginTop: 10 }}>
                Sobrou no mês
              </div>
              <div className="big" data-testid="sobra">
                <ContaAnimada centavos={sobra} style={{ color: sobra < 0 ? "var(--bad)" : "var(--ink)" }} />
              </div>
              <ul className="why">
                {(d.motivos.length ? d.motivos : ["Sobra acima de 10%, limites respeitados e dívidas sob controle"]).map((m) => (
                  <li key={m}>{m}</li>
                ))}
              </ul>
            </div>
          </div>
          <div className="note" style={{ marginTop: 16 }}>
            Para onde foi a renda
          </div>
          <div className="split">
            <i style={{ width: `${d.renda.fixos * 100}%`, background: "var(--bl)" }} />
            <i style={{ width: `${d.renda.diaADia * 100}%`, background: "var(--co)", animationDelay: ".15s" }} />
            <i style={{ width: `${d.renda.sobra * 100}%`, background: "var(--tl)", animationDelay: ".3s" }} />
          </div>
          <div className="sl2">
            <span>
              <span className="dot" style={{ background: "var(--bl)" }} />
              Fixos e parcelas <b>{pct(d.renda.fixos)}</b>
            </span>
            <span>
              <span className="dot" style={{ background: "var(--co)" }} />
              Do dia a dia <b>{pct(d.renda.diaADia)}</b>
            </span>
            <span>
              <span className="dot" style={{ background: "var(--tl)" }} />
              Sobrou <b>{pct(d.renda.sobra)}</b>
            </span>
          </div>
          <div className="flow">
            <div>
              <span>Entrou</span>
              <b className="val in" style={{ textAlign: "left" }}>
                <ContaAnimada centavos={d.entrou} />
              </b>
            </div>
            <div data-testid="saiu">
              <span>Saiu</span>
              <b>
                <ContaAnimada centavos={d.saiu} />
              </b>
            </div>
          </div>
          {d.comparacao && (
            <p className="note" style={{ margin: "12px 0 0" }}>
              Comparado a {d.comparacao.mesAnterior}, vocês gastaram{" "}
              <b style={{ color: d.comparacao.diferenca > 0 ? "var(--bad)" : "var(--ok)" }}>
                {d.comparacao.diferenca > 0 ? "+" : "−"}
                {formatBRL(Math.abs(d.comparacao.diferenca))} ({d.comparacao.diferenca > 0 ? "+" : "−"}
                {Math.round(Math.abs(d.comparacao.percentual) * 100)}%)
              </b>
              .{d.comparacao.categoria && ` O que mais pesou: ${d.comparacao.categoria}.`}
            </p>
          )}
        </section>

        <Vidro span={5} titulo="Maiores gastos" sub={`${d.totalLancamentosMes} lançamentos`}>
          {d.maiores.length ? (
            d.maiores.map((t, i) => (
              <div className="rank" key={t.id}>
                <em>{i + 1}</em>
                <div>
                  <div className="n">{t.nome}</div>
                  <div className="note">{t.meta}</div>
                  <div className="bar" style={{ width: `${(t.valor / d.maiores[0].valor) * 100}%`, animationDelay: `${i * 90}ms` }} />
                </div>
                <b className="val">{formatBRL(t.valor)}</b>
              </div>
            ))
          ) : (
            <p className="note">Nenhum gasto neste mês.</p>
          )}
        </Vidro>

        <section className="s12" style={{ gridColumn: "1/-1" }}>
          <div className="kpis">
            {d.kpis.map((k) => (
              <CartaoKpi key={k.rotulo} k={k} />
            ))}
          </div>
        </section>

        <Vidro span={7} titulo="Entrou × saiu" sub="últimos 6 meses">
          <GraficoEntradasSaidas serie={d.grafico} />
          <div className="legx">
            <span>
              <i style={{ background: "var(--tl)" }} />
              Entrou
            </span>
            <span>
              <i style={{ background: "var(--co)" }} />
              Saiu
            </span>
            <span>área = sobra do mês</span>
          </div>
        </Vidro>

        <Vidro span={5} titulo="Onde o dinheiro foi" sub="por categoria">
          {d.rosca.length ? (
            <div className="donut">
              <Rosca fatias={d.rosca} centro={`R$ ${Math.round(d.saiu / 100).toLocaleString("pt-BR")}`} />
              <div className="leg">
                {d.rosca.map((f) => (
                  <div className="r" key={f.rotulo}>
                    <i style={{ background: f.cor }} />
                    <span>
                      {f.rotulo}
                      {f.variacao !== null && Math.abs(f.variacao) >= 0.08 && (
                        <small className={f.variacao > 0 ? "up" : "dn"}>
                          {f.variacao > 0 ? "▲" : "▼"}
                          {Math.round(Math.abs(f.variacao) * 100)}%
                        </small>
                      )}
                    </span>
                    <b>{pct(f.valor / (d.saiu || 1))}</b>
                  </div>
                ))}
              </div>
            </div>
          ) : (
            <p className="note">Nenhum gasto neste mês.</p>
          )}
        </Vidro>

        <Vidro span={4} titulo="Limites do mês">
          {d.limites.length ? (
            d.limites.map((x, i) => {
              const f = x.gasto / x.limite;
              return (
                <div className="lim" key={x.categoria}>
                  <div className="t">
                    <span>
                      {x.categoria}
                      {f >= 1 ? <span className="pill x">estourou</span> : f >= 0.8 ? <span className="pill w">80%+</span> : null}
                    </span>
                    <span className="note">
                      {formatBRL(x.gasto)} / {formatBRL(x.limite)}
                    </span>
                  </div>
                  <Barra fracao={f} tom={f >= 1 ? "estourou" : f >= 0.8 ? "alerta" : "normal"} atraso={i * 100} />
                </div>
              );
            })
          ) : (
            <p className="note">
              Nenhum limite definido. <Link href="/planejamento" style={{ color: "var(--tl)" }}>Definir limites</Link>
            </p>
          )}
        </Vidro>

        <Vidro span={4} titulo="Dias de gasto" sub={d.pico ? `pico dia ${d.pico.dia}: ${formatBRL(d.pico.valor)}` : undefined}>
          <MapaCalor porDia={d.calor} mes={mes} hoje={d.hoje} />
        </Vidro>

        <Vidro span={4} titulo="Quem gastou">
          {d.quemGastou.length > 1 && (
            <>
              <div style={{ display: "flex", justifyContent: "space-between", fontSize: 13.5 }}>
                {d.quemGastou.map((q, i) => (
                  <span key={q.id}>
                    <span className="dot" style={{ background: coresQuem[i % 3] }} />
                    {nomeDe(q.id)} <b>{pct(q.valor / totalQuem)}</b>
                  </span>
                ))}
              </div>
              <div className="duo">
                {d.quemGastou.map((q, i) => (
                  <i key={q.id} style={{ width: `${(q.valor / totalQuem) * 100}%`, background: coresQuem[i % 3], animationDelay: `${i * 0.2}s` }} />
                ))}
              </div>
            </>
          )}
          {d.quemGastou.map((q) => (
            <div className="row" key={q.id}>
              <span className="n">{nomeDe(q.id)}</span>
              <span className="s">gastos do casal no mês</span>
              <b className="val">{formatBRL(q.valor)}</b>
            </div>
          ))}
          <div className="row">
            <span className="n">A receber de terceiros</span>
            <span className="s">
              <Link href="/receber" style={{ color: "var(--tl)" }}>
                ver quem deve
              </Link>
            </span>
            <b className="val">{formatBRL(d.aReceber)}</b>
          </div>
        </Vidro>

        <Vidro span={6} titulo="Objetivos e dívidas">
          {d.objetivos.map((o) => {
            const f = o.alvo ? o.aportes / o.alvo : 0;
            return (
              <div className="goal" key={o.nome}>
                <Anel fracao={f} cor="var(--tl)" tamanho={58} raio={22} espessura={7} />
                <div>
                  <div className="n">
                    {o.nome} <span className="note">{pct(f)}</span>
                  </div>
                  <div className="note">
                    {formatBRL(o.aportes)} de {formatBRL(o.alvo)}
                    {o.porMes !== null && o.prazo && ` · guardar ${formatBRL(o.porMes)}/mês até ${diaMesCurto(o.prazo)}/${o.prazo.slice(0, 4)}`}
                  </div>
                </div>
              </div>
            );
          })}
          {d.dividas.map((x) => (
            <div className="row" key={x.nome}>
              <span className="n">{x.nome}</span>
              <span className="s">
                {formatBRL(x.parcela)}/mês{x.dataFinal && ` até ${diaMesCurto(x.dataFinal)}/${x.dataFinal.slice(0, 4)}`}
              </span>
              <b className="val" style={{ color: "var(--co)" }}>
                {formatBRL(x.saldo)}
              </b>
            </div>
          ))}
          <div className="row">
            <span className="n">Parcelas no cartão a vencer</span>
            <span className="s">compras parceladas do casal</span>
            <b className="val" style={{ color: "var(--co)" }}>
              {formatBRL(d.parcelasAVencer)}
            </b>
          </div>
          {!d.objetivos.length && !d.dividas.length && (
            <p className="note">
              Nenhum objetivo ou dívida cadastrado. <Link href="/planejamento" style={{ color: "var(--tl)" }}>Planejamento</Link>
            </p>
          )}
        </Vidro>

        <Vidro span={6} titulo="Próximas faturas" sub="a pagar">
          {d.proximasFaturas.length ? (
            d.proximasFaturas.map((x) => (
              <div className="row" key={x.cartao}>
                <span className="n">
                  <span className="dot" style={{ background: x.cor }} />
                  {x.cartao}
                </span>
                <span className="s">
                  fecha {diaMesCurto(x.fechamento)} · vence {diaMesCurto(x.vencimento)}
                </span>
                <b className="val">{formatBRL(x.total)}</b>
              </div>
            ))
          ) : (
            <p className="note">Nenhum cartão cadastrado.</p>
          )}
          <div className="row">
            <span className="n">Saldo nas contas</span>
            <span className="s">{d.contas.map((c) => `${c.nome} ${formatBRLCurto(c.saldo)}`).join(" · ")}</span>
            <b className="val in">{formatBRL(d.totalContas)}</b>
          </div>
        </Vidro>
      </div>
    </div>
  );
}
