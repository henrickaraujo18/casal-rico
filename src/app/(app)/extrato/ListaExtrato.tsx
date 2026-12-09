"use client";

import { useState, useTransition } from "react";
import { createPortal } from "react-dom";
import { useRouter } from "next/navigation";
import type { Cadastros } from "@/dados/cadastros";
import { formatBRL } from "@/dominio/dinheiro";
import type { Lancamento } from "@/dominio/tipos";
import { metaDoLancamento, nomeDoLancamento, nomeTerceiro, sinal } from "@/componentes/rotulos";
import { editarLancamento, excluirLancamento } from "./acoes";

export function ListaExtrato({ lancamentos, cad }: { lancamentos: Lancamento[]; cad: Cadastros }) {
  const [aberto, setAberto] = useState<Lancamento | null>(null);
  const cor = (l: Lancamento) =>
    l.tipo === "receita" ? "var(--tl)" : cad.categorias.find((c) => c.nome === l.categoria)?.cor ?? "#94a3b8";
  return (
    <>
      {lancamentos.map((l) => {
        const terceiro = nomeTerceiro(l, cad.terceiros);
        const s = sinal(l);
        return (
          <button key={l.id} type="button" className="row linha-botao" onClick={() => setAberto(l)}>
            <span className="n">
              <span className="dot" style={{ background: cor(l) }} />
              {nomeDoLancamento(l)}
              {terceiro && <span className="tag t3">de {terceiro}</span>}
              {l.parcela && <span className="tag">parcela</span>}
            </span>
            <span className="s">{metaDoLancamento(l, cad.cartoes, cad.membros)}</span>
            <b className={`val ${s === "+" ? "in" : ""}`}>
              {s} {formatBRL(Math.abs(l.valor))}
            </b>
          </button>
        );
      })}
      {aberto && createPortal(<FolhaEdicao l={aberto} cad={cad} fechar={() => setAberto(null)} />, document.body)}
    </>
  );
}

function FolhaEdicao({ l, cad, fechar }: { l: Lancamento; cad: Cadastros; fechar: () => void }) {
  const router = useRouter();
  const [pendente, iniciar] = useTransition();
  const [erro, setErro] = useState("");
  const [categoriaId, setCategoriaId] = useState(cad.categorias.find((c) => c.nome === l.categoria)?.id ?? "");
  const [descricao, setDescricao] = useState(l.descricao);
  const [valor, setValor] = useState((l.valor / 100).toFixed(2).replace(".", ","));
  const [data, setData] = useState(l.data);
  const [terceiroId, setTerceiroId] = useState(l.terceiroId ?? "");
  const parcelado = !!l.parcela;
  const editavel = l.tipo === "despesa" || l.tipo === "receita";
  const tipoCategoria = l.tipo === "receita" ? "receita" : "despesa";

  function executar(fn: () => Promise<{ ok: boolean; erro?: string }>) {
    setErro("");
    iniciar(async () => {
      const r = await fn();
      if (!r.ok) setErro(r.erro ?? "Algo deu errado");
      else {
        fechar();
        router.refresh();
      }
    });
  }

  const salvar = (escopo: "esta" | "todas") =>
    executar(() =>
      editarLancamento(
        l.id,
        {
          categoriaId: categoriaId || undefined,
          descricao,
          terceiroId: l.tipo === "despesa" ? terceiroId || null : undefined,
          ...(escopo === "esta" ? { valorTexto: valor, data: l.forma === "credito" ? undefined : data } : {}),
        },
        escopo,
      ),
    );
  const excluir = (escopo: "esta" | "todas") => {
    const texto = escopo === "todas" ? "Excluir todas as parcelas desta compra?" : "Excluir este lançamento?";
    if (confirm(texto)) executar(() => excluirLancamento(l.id, escopo));
  };

  return (
    <div className="folha-fundo" onClick={fechar}>
      <div className="folha gl" role="dialog" aria-modal="true" aria-label="Editar lançamento" onClick={(e) => e.stopPropagation()}>
        <div className="topo-pagina">
          <h2 style={{ margin: 0 }}>{nomeDoLancamento(l)}</h2>
          <button type="button" className="chip" onClick={fechar} aria-label="Fechar">
            ✕
          </button>
        </div>
        {editavel ? (
          <div className="form-inline">
            <label>
              Valor{parcelado ? " desta parcela" : ""} (R$)
              <input className="f" inputMode="decimal" value={valor} onChange={(e) => setValor(e.target.value)} />
            </label>
            <label>
              Categoria
              <select className="f" value={categoriaId} onChange={(e) => setCategoriaId(e.target.value)}>
                {cad.categorias
                  .filter((c) => c.tipo === tipoCategoria)
                  .map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.nome}
                    </option>
                  ))}
              </select>
            </label>
            <label>
              Descrição
              <input className="f" value={descricao} onChange={(e) => setDescricao(e.target.value)} />
            </label>
            {l.forma !== "credito" && (
              <label>
                Data
                <input className="f" type="date" value={data} onChange={(e) => setData(e.target.value)} />
              </label>
            )}
            {l.tipo === "despesa" && (
              <label>
                É de terceiro?
                <select className="f" value={terceiroId} onChange={(e) => setTerceiroId(e.target.value)}>
                  <option value="">Não, é nosso</option>
                  {cad.terceiros.map((t) => (
                    <option key={t.id} value={t.id}>
                      {t.nome}
                    </option>
                  ))}
                </select>
              </label>
            )}
          </div>
        ) : (
          <p className="note">Transferências e ajustes só podem ser excluídos.</p>
        )}
        {erro && (
          <p className="aviso erro" role="alert">
            {erro}
          </p>
        )}
        <div className="linha-botoes" style={{ marginTop: 14 }}>
          {editavel && (
            <button type="button" className="btn" disabled={pendente} onClick={() => salvar("esta")}>
              {parcelado ? "Só esta parcela" : "Salvar"}
            </button>
          )}
          {editavel && parcelado && (
            <button type="button" className="btn" disabled={pendente} onClick={() => salvar("todas")}>
              Todas as parcelas
            </button>
          )}
        </div>
        <div className="linha-botoes" style={{ marginTop: 10 }}>
          <button type="button" className="btn sec perigo" disabled={pendente} onClick={() => excluir("esta")}>
            {parcelado ? "Excluir esta parcela" : "Excluir"}
          </button>
          {parcelado && (
            <button type="button" className="btn sec perigo" disabled={pendente} onClick={() => excluir("todas")}>
              Excluir todas
            </button>
          )}
        </div>
        {parcelado && (
          <p className="note">“Todas as parcelas” muda categoria, descrição e terceiro; o valor e a data mudam só nesta.</p>
        )}
      </div>
    </div>
  );
}
