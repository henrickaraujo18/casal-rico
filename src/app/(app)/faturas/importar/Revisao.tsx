"use client";

import Link from "next/link";
import { useState, useTransition } from "react";
import type { Analise } from "@/dados/importacao";
import { diaMesCurto } from "@/dominio/datas";
import { formatBRL } from "@/dominio/dinheiro";
import { confirmarImportacao } from "./acoes";

export type Opcao = { id: string; nome: string };

const ROTULO = { ja_lancada: "Já lançada", parcela_existente: "Já lançada", nova: "Nova", parcelamento_em_andamento: "Parcelada" } as const;
const CLASSE = { ja_lancada: "ja", parcela_existente: "ja", nova: "nv", parcelamento_em_andamento: "pc" } as const;

export function Revisao(p: {
  analise: Analise;
  cartao: Opcao;
  categorias: Opcao[];
  membros: Opcao[];
  terceiros: Opcao[];
  cancelar: () => void;
}) {
  const { fatura } = p.analise;
  const [linhas, setLinhas] = useState(() =>
    p.analise.linhas.map((x) => ({
      ...x,
      incluir: x.incluirSugerido,
      categoriaId: x.categoriaSugerida ?? "",
      membroId: x.membroSugerido ?? p.membros[0]?.id ?? "",
      terceiroId: "",
    })),
  );
  const [r, setR] = useState<{ ok: true; n: number } | { ok: false; erro: string } | null>(null);
  const [pendente, iniciar] = useTransition();
  const mudar = (i: number, m: Partial<(typeof linhas)[number]>) => setLinhas((ls) => ls.map((l, k) => (k === i ? { ...l, ...m } : l)));
  const bloqueada = (s: string) => s === "ja_lancada" || s === "parcela_existente";

  const soma = linhas.reduce((a, x) => a + x.linha.valor, 0);
  const jaLancadas = linhas.filter((x) => bloqueada(x.status)).length;
  const marcadas = linhas.filter((x) => x.incluir && !bloqueada(x.status));
  const nLanc = marcadas.reduce((a, x) => a + (x.status === "parcelamento_em_andamento" && x.linha.parcela ? x.linha.parcela.total - x.linha.parcela.atual + 1 : 1), 0);
  const semCategoria = marcadas.some((x) => !x.categoriaId && x.linha.valor > 0);

  if (r?.ok)
    return (
      <>
        <div className="top">
          <h1>Fatura importada</h1>
        </div>
        <section className="gl secao">
          <p className="aviso ok" role="status">
            {r.n} lançamento{r.n === 1 ? "" : "s"} salvo{r.n === 1 ? "" : "s"} no {p.cartao.nome}.
          </p>
          <p style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
            <Link className="btn" href="/faturas">
              Ver faturas
            </Link>
            <button type="button" className="btn ghost" onClick={p.cancelar}>
              Importar outra
            </button>
          </p>
        </section>
      </>
    );

  return (
    <>
      <div className="top">
        <h1>Revise antes de salvar</h1>
        <button type="button" className="chip" onClick={p.cancelar}>
          Cancelar
        </button>
      </div>
      <section className="gl secao">
        <h2>
          {p.cartao.nome}
          {fatura.fechamento && fatura.vencimento && (
            <small>
              {" "}
              fecha {diaMesCurto(fatura.fechamento)} e vence {diaMesCurto(fatura.vencimento)}
            </small>
          )}
        </h2>
        <div className="hint" data-testid="conferencia">
          {fatura.total !== null ? (
            <>
              Total da fatura <b>{formatBRL(fatura.total)}</b> · soma das linhas <b>{formatBRL(soma)}</b>{" "}
              {fatura.total === soma ? "✓" : <span className="dif">diferença de {formatBRL(Math.abs(fatura.total - soma))}</span>}
            </>
          ) : (
            <>
              Soma das linhas <b>{formatBRL(soma)}</b>
            </>
          )}{" "}
          · {jaLancadas} já lançada{jaLancadas === 1 ? "" : "s"} · {linhas.length - jaLancadas} nova{linhas.length - jaLancadas === 1 ? "" : "s"}
        </div>
        {linhas.map((x, i) => {
          const b = bloqueada(x.status);
          const pc = x.linha.parcela;
          const nota = b
            ? "igual a um lançamento seu, não será duplicado"
            : x.status === "parcelamento_em_andamento" && pc
              ? `parcelamento em andamento · cria as parcelas ${pc.atual} a ${pc.total}`
              : x.linha.valor < 0
                ? /pagamento|pgto/i.test(x.linha.descricao)
                  ? "pagamento de fatura · já registrado ao pagar"
                  : "estorno · abate do total"
                : "compra nova";
          return (
            <div key={i} className="imp" style={{ animationDelay: `${Math.min(i * 50, 600)}ms` }} role="group" aria-label={x.linha.descricao}>
              <input type="checkbox" checked={x.incluir && !b} disabled={b} onChange={(e) => mudar(i, { incluir: e.target.checked })} aria-label={`Incluir ${x.linha.descricao}`} />
              <div>
                <div className="n">
                  {x.linha.descricao}
                  {pc ? ` ${pc.atual}/${pc.total}` : ""}
                </div>
                <div className="note">
                  {diaMesCurto(x.linha.data)} · {nota}
                </div>
              </div>
              <div style={{ textAlign: "right" }}>
                <b className="val">{formatBRL(x.linha.valor)}</b>
                <br />
                <span className={`st ${CLASSE[x.status]}`}>{ROTULO[x.status]}</span>
              </div>
              {!b && x.incluir && (
                <div className="ctl">
                  <select className="f" value={x.categoriaId} onChange={(e) => mudar(i, { categoriaId: e.target.value })} aria-label={`Categoria de ${x.linha.descricao}`}>
                    <option value="">Categoria…</option>
                    {p.categorias.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.nome}
                      </option>
                    ))}
                  </select>
                  <select className="f" value={x.membroId} onChange={(e) => mudar(i, { membroId: e.target.value })} aria-label={`Quem comprou ${x.linha.descricao}`}>
                    {p.membros.map((m) => (
                      <option key={m.id} value={m.id}>
                        {m.nome}
                      </option>
                    ))}
                  </select>
                  <select className="f" value={x.terceiroId} onChange={(e) => mudar(i, { terceiroId: e.target.value })} aria-label={`Terceiro de ${x.linha.descricao}`}>
                    <option value="">Nosso</option>
                    {p.terceiros.map((t) => (
                      <option key={t.id} value={t.id}>
                        de {t.nome}
                      </option>
                    ))}
                  </select>
                </div>
              )}
            </div>
          );
        })}
        {semCategoria && <p className="note">Escolha a categoria das compras marcadas. O app aprende e sugere da próxima vez.</p>}
        {r && !r.ok && (
          <p className="aviso erro" role="alert">
            {r.erro}
          </p>
        )}
        <button
          type="button"
          className="btn full"
          style={{ marginTop: 14 }}
          disabled={pendente || nLanc === 0 || semCategoria}
          onClick={() =>
            iniciar(async () =>
              setR(
                await confirmarImportacao(
                  p.cartao.id,
                  { fechamento: fatura.fechamento, vencimento: fatura.vencimento },
                  linhas.map((x) => ({
                    linha: x.linha,
                    status: x.status,
                    incluir: x.incluir,
                    categoriaId: x.categoriaId || null,
                    membroId: x.membroId,
                    terceiroId: x.terceiroId || null,
                  })),
                ),
              ),
            )
          }
        >
          {pendente ? "Salvando…" : `Salvar ${nLanc} lançamento${nLanc === 1 ? "" : "s"}`}
        </button>
      </section>
    </>
  );
}
