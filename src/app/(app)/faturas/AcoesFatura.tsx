"use client";

import { useState, useTransition } from "react";
import { formatBRL } from "@/dominio/dinheiro";
import { moverParaFatura, pagarFatura, type Resultado } from "./acoes";

function Aviso({ r }: { r: Resultado | null }) {
  if (!r) return null;
  return (
    <p className={`aviso ${r.ok ? "ok" : "erro"}`} role={r.ok ? "status" : "alert"}>
      {r.ok ? r.mensagem : r.erro}
    </p>
  );
}

export function PagarFatura(p: { faturaId: string; restante: number; contas: { id: string; nome: string }[]; contaPadraoId: string }) {
  const texto = (v: number) => formatBRL(v).replace("R$", "").trim();
  const [valor, setValor] = useState(texto(p.restante));
  const [conta, setConta] = useState(p.contaPadraoId);
  const [r, setR] = useState<Resultado | null>(null);
  const [pendente, iniciar] = useTransition();
  const nomeConta = p.contas.find((c) => c.id === conta)?.nome ?? "conta";
  return (
    <form
      className="form-inline"
      onSubmit={(e) => {
        e.preventDefault();
        iniciar(async () => {
          const res = await pagarFatura(p.faturaId, valor, conta);
          setR(res);
          if (res.ok && res.restante) setValor(texto(res.restante));
        });
      }}
    >
      <label>
        Valor
        <input className="f" inputMode="decimal" value={valor} onChange={(e) => setValor(e.target.value)} aria-label="Valor do pagamento" />
      </label>
      <label>
        Conta
        <select className="f" value={conta} onChange={(e) => setConta(e.target.value)} aria-label="Conta do pagamento">
          {p.contas.map((c) => (
            <option key={c.id} value={c.id}>
              {c.nome}
            </option>
          ))}
        </select>
      </label>
      <button className="btn" disabled={pendente}>
        {pendente ? "Pagando…" : `Pagar com ${nomeConta}`}
      </button>
      <Aviso r={r} />
    </form>
  );
}

export function MoverCompra({ id }: { id: string }) {
  const [r, setR] = useState<Resultado | null>(null);
  const [pendente, iniciar] = useTransition();
  const mover = (d: -1 | 1) => iniciar(async () => setR(await moverParaFatura(id, d)));
  return (
    <span className="linha-botao">
      <button type="button" className="chip" disabled={pendente} onClick={() => mover(-1)}>
        Mover para a anterior
      </button>
      <button type="button" className="chip" disabled={pendente} onClick={() => mover(1)}>
        Mover para a próxima
      </button>
      <Aviso r={r} />
    </span>
  );
}
