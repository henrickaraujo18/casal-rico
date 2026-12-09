import { FormAcao } from "@/componentes/FormAcao";
import { listarCadastrosCom } from "@/dados/cadastros";
import { exigirContexto, obterSessao } from "@/dados/sessao";
import { acaoSair } from "@/app/(auth)/entrar/acoes";
import { formatBRL } from "@/dominio/dinheiro";
import type { Cartao, Categoria, Conta, Membro } from "@/dominio/tipos";
import {
  acaoCriarTerceiro,
  acaoGerarConvite,
  salvarCartao,
  salvarCategoria,
  salvarConta,
} from "./acoes";

export const metadata = { title: "Configurações · Finanças do Casal" };

const PALETA = ["#8a05be", "#cc092f", "#ff7a00", "#00a6e2", "#14b8a6", "#22c55e", "#f59e0b", "#334155"];
const TIPOS_CONTA = { dinheiro: "Dinheiro", corrente: "Conta corrente", poupanca: "Poupança" } as const;
const reais = (c: number) => (c ? (c / 100).toFixed(2).replace(".", ",") : "");

function Paleta({ atual }: { atual?: string }) {
  return (
    <fieldset className="paleta" aria-label="Cor">
      {PALETA.map((c, i) => (
        <label key={c} title={c}>
          <input type="radio" name="cor" value={c} defaultChecked={atual ? atual === c : i === 0} />
          <span style={{ background: c }} />
        </label>
      ))}
    </fieldset>
  );
}

function Dono({ membros, atual, rotulo }: { membros: Membro[]; atual?: string | null; rotulo: string }) {
  return (
    <label>
      {rotulo}
      <select className="f" name="donoMembroId" defaultValue={atual ?? ""}>
        <option value="">Conjunta</option>
        {membros.map((m) => (
          <option key={m.id} value={m.id}>
            {m.nome}
          </option>
        ))}
      </select>
    </label>
  );
}

function CamposConta({ c, membros }: { c?: Conta; membros: Membro[] }) {
  return (
    <>
      {c && <input type="hidden" name="id" value={c.id} />}
      <label>
        Nome da conta
        <input className="f" name="nome" defaultValue={c?.nome} required />
      </label>
      <div className="dupla">
        <label>
          Tipo
          <select className="f" name="tipo" defaultValue={c?.tipo ?? "corrente"}>
            {Object.entries(TIPOS_CONTA).map(([v, r]) => (
              <option key={v} value={v}>
                {r}
              </option>
            ))}
          </select>
        </label>
        <label>
          Saldo inicial (R$)
          <input className="f" name="saldoInicial" inputMode="decimal" defaultValue={reais(c?.saldoInicial ?? 0)} placeholder="0,00" />
        </label>
      </div>
      <Dono membros={membros} atual={c?.donoMembroId} rotulo="Dono" />
      <label style={{ display: "flex", alignItems: "center", gap: 8 }}>
        <input type="checkbox" name="principal" defaultChecked={c?.principal} /> Conta principal (padrão do Pix e débito)
      </label>
    </>
  );
}

function CamposCartao({ c, membros, contas }: { c?: Cartao; membros: Membro[]; contas: Conta[] }) {
  return (
    <>
      {c && <input type="hidden" name="id" value={c.id} />}
      <label>
        Nome do cartão
        <input className="f" name="nome" defaultValue={c?.nome} placeholder="Ex.: Nubank Ana" required />
      </label>
      <div className="dupla">
        <label>
          Dia de fechamento
          <input className="f" name="diaFechamento" type="number" inputMode="numeric" min={1} max={31} defaultValue={c?.diaFechamento} required />
        </label>
        <label>
          Dia de vencimento
          <input className="f" name="diaVencimento" type="number" inputMode="numeric" min={1} max={31} defaultValue={c?.diaVencimento} required />
        </label>
      </div>
      <div className="dupla">
        <label>
          Limite (R$)
          <input className="f" name="limite" inputMode="decimal" defaultValue={reais(c?.limite ?? 0)} placeholder="0,00" />
        </label>
        <label>
          Paga pela conta
          <select className="f" name="contaPagadoraId" defaultValue={c?.contaPagadoraId ?? ""}>
            <option value="">—</option>
            {contas.map((x) => (
              <option key={x.id} value={x.id}>
                {x.nome}
              </option>
            ))}
          </select>
        </label>
      </div>
      <Dono membros={membros} atual={c?.donoMembroId} rotulo="Titular" />
      <Paleta atual={c?.cor} />
    </>
  );
}

function CamposCategoria({ c }: { c?: Categoria }) {
  return (
    <>
      {c && <input type="hidden" name="id" value={c.id} />}
      <div className="dupla">
        <label>
          Nome
          <input className="f" name="nome" defaultValue={c?.nome} required />
        </label>
        <label>
          Tipo
          <select className="f" name="tipo" defaultValue={c?.tipo ?? "despesa"}>
            <option value="despesa">Despesa</option>
            <option value="receita">Receita</option>
          </select>
        </label>
      </div>
      <Paleta atual={c?.cor} />
    </>
  );
}

export default async function Configuracoes() {
  const [sessao, cad] = await Promise.all([obterSessao(), exigirContexto().then(listarCadastrosCom)]);
  const nomeMembro = (id: string | null) => cad.membros.find((m) => m.id === id)?.nome ?? "Conjunta";
  return (
    <>
      <div className="topo-pagina">
        <h1>Configurações</h1>
        <form action={acaoSair}>
          <button className="btn sec">Sair</button>
        </form>
      </div>

      <section className="gl secao" aria-labelledby="s-membros">
        <h2 id="s-membros">Membros e convite</h2>
        <ul className="lista">
          {cad.membros.map((m) => (
            <li key={m.id}>
              {m.nome}
              {m.id === sessao?.membro.id && <span className="dir">você</span>}
            </li>
          ))}
        </ul>
        {cad.membros.length < 2 && (
          <FormAcao acao={acaoGerarConvite} botao="Gerar convite">
            <label>
              E-mail do cônjuge
              <input className="f" name="email" type="email" required />
            </label>
          </FormAcao>
        )}
      </section>

      <section className="gl secao" aria-labelledby="s-contas">
        <h2 id="s-contas">Contas</h2>
        <ul className="lista">
          {cad.contas.map((c) => (
            <li key={c.id} style={{ flexWrap: "wrap" }}>
              <strong>{c.nome}</strong>
              <span className="dir">
                {TIPOS_CONTA[c.tipo]} · {nomeMembro(c.donoMembroId)} · inicial {formatBRL(c.saldoInicial)}
                {c.principal && " · principal"}
              </span>
              <details className="editar" style={{ width: "100%" }}>
                <summary>Editar</summary>
                <FormAcao acao={salvarConta} botao="Salvar conta">
                  <CamposConta c={c} membros={cad.membros} />
                </FormAcao>
              </details>
            </li>
          ))}
        </ul>
        <details className="editar">
          <summary>+ Nova conta</summary>
          <FormAcao acao={salvarConta} botao="Adicionar conta">
            <CamposConta membros={cad.membros} />
          </FormAcao>
        </details>
      </section>

      <section className="gl secao" aria-labelledby="s-cartoes">
        <h2 id="s-cartoes">Cartões</h2>
        <ul className="lista">
          {cad.cartoes.map((c) => (
            <li key={c.id} style={{ flexWrap: "wrap" }}>
              <span className="bolinha" style={{ background: c.cor }} />
              <strong>{c.nome}</strong>
              <span className="dir">
                fecha dia {c.diaFechamento} · vence dia {c.diaVencimento}
                {c.limite > 0 && ` · limite ${formatBRL(c.limite)}`}
              </span>
              <details className="editar" style={{ width: "100%" }}>
                <summary>Editar</summary>
                <FormAcao acao={salvarCartao} botao="Salvar cartão">
                  <CamposCartao c={c} membros={cad.membros} contas={cad.contas} />
                </FormAcao>
              </details>
            </li>
          ))}
        </ul>
        <details className="editar" open={cad.cartoes.length === 0}>
          <summary>+ Novo cartão</summary>
          <FormAcao acao={salvarCartao} botao="Adicionar cartão">
            <CamposCartao membros={cad.membros} contas={cad.contas} />
          </FormAcao>
        </details>
      </section>

      <section className="gl secao" aria-labelledby="s-categorias">
        <h2 id="s-categorias">Categorias</h2>
        <ul className="lista">
          {cad.categorias.map((c) => (
            <li key={c.id} style={{ flexWrap: "wrap" }}>
              <span className="bolinha" style={{ background: c.cor }} />
              {c.nome}
              <span className="dir">{c.tipo === "despesa" ? "Despesa" : "Receita"}</span>
              <details className="editar" style={{ width: "100%" }}>
                <summary>Editar</summary>
                <FormAcao acao={salvarCategoria} botao="Salvar categoria">
                  <CamposCategoria c={c} />
                </FormAcao>
              </details>
            </li>
          ))}
        </ul>
        <details className="editar">
          <summary>+ Nova categoria</summary>
          <FormAcao acao={salvarCategoria} botao="Adicionar categoria">
            <CamposCategoria />
          </FormAcao>
        </details>
      </section>

      <section className="gl secao" aria-labelledby="s-terceiros">
        <h2 id="s-terceiros">Terceiros</h2>
        <p className="sub" style={{ color: "var(--mut)", margin: "0 0 8px" }}>
          Pessoas para quem vocês compram no cartão (ficam fora dos indicadores do casal).
        </p>
        <ul className="lista">
          {cad.terceiros.map((t) => (
            <li key={t.id}>{t.nome}</li>
          ))}
        </ul>
        <FormAcao acao={acaoCriarTerceiro} botao="Adicionar terceiro">
          <label>
            Nome do terceiro
            <input className="f" name="nome" required />
          </label>
        </FormAcao>
      </section>
    </>
  );
}
