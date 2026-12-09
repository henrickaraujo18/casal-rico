"use client";

import { useState, useTransition } from "react";
import { diaMesCurto } from "@/dominio/datas";
import { formatBRL } from "@/dominio/dinheiro";
import { confirmarValor } from "../planejamento/acoes";

type Pendente = { id: string; descricao: string; valor: number; data: string };

function Linha({ p }: { p: Pendente }) {
  const [valor, setValor] = useState(formatBRL(p.valor).replace("R$", "").trim());
  const [erro, setErro] = useState<string | null>(null);
  const [pendente, iniciar] = useTransition();
  return (
    <form
      className="row"
      aria-label={`Confirmar ${p.descricao}`}
      onSubmit={(e) => {
        e.preventDefault();
        iniciar(async () => {
          const r = await confirmarValor(p.id, valor);
          setErro(r.ok ? null : r.erro);
        });
      }}
    >
      <span className="n">
        {p.descricao} <span className="s">· {diaMesCurto(p.data)}</span>
      </span>
      <span className="botoes">
        <input className="f" inputMode="decimal" value={valor} onChange={(e) => setValor(e.target.value)} aria-label={`Valor de ${p.descricao}`} style={{ maxWidth: 140 }} />
        <button className="btn" disabled={pendente}>
          {pendente ? "…" : "Confirmar"}
        </button>
      </span>
      {erro && (
        <p className="aviso erro" role="alert">
          {erro}
        </p>
      )}
    </form>
  );
}

/** Receitas recorrentes geradas com valor a confirmar, em destaque até alguém tocar em "Confirmar". */
export function ConfirmarReceitas({ pendentes }: { pendentes: Pendente[] }) {
  return (
    <section className="gl secao confirmar" aria-label="Receitas a confirmar">
      <h2>
        Confirme {pendentes.length === 1 ? "a receita" : `${pendentes.length} receitas`} <small>o valor pode ter mudado</small>
      </h2>
      {pendentes.map((p) => (
        <Linha key={p.id} p={p} />
      ))}
    </section>
  );
}
