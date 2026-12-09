"use client";

import { useState, useTransition } from "react";
import { formatBRL, parseValor } from "@/dominio/dinheiro";
import { registrarRecebimento, type Resultado } from "./acoes";

export function Receber(p: { terceiroId: string; nome: string; emAberto: number; contas: { id: string; nome: string }[]; contaPadraoId: string }) {
  const [valor, setValor] = useState(formatBRL(p.emAberto).replace("R$", "").trim());
  const [conta, setConta] = useState(p.contaPadraoId);
  const [r, setR] = useState<Resultado | null>(null);
  const [pendente, iniciar] = useTransition();
  const v = parseValor(valor);
  return (
    <form
      className="form-inline"
      style={{ marginTop: 12 }}
      onSubmit={(e) => {
        e.preventDefault();
        iniciar(async () => setR(await registrarRecebimento(p.terceiroId, valor, conta)));
      }}
    >
      <label>
        Valor recebido (R$)
        <input className="f" inputMode="decimal" value={valor} onChange={(e) => setValor(e.target.value)} aria-label={`Valor recebido de ${p.nome}`} />
      </label>
      <label>
        Entrou na conta
        <select className="f" value={conta} onChange={(e) => setConta(e.target.value)} aria-label={`Conta que recebeu de ${p.nome}`}>
          {p.contas.map((c) => (
            <option key={c.id} value={c.id}>
              {c.nome}
            </option>
          ))}
        </select>
      </label>
      <button className="btn" disabled={pendente || v === null || v <= 0}>
        {pendente ? "Salvando…" : `Recebi ${v ? formatBRL(v) : ""}`.trim()}
      </button>
      {r && (
        <p className={`aviso ${r.ok ? "ok" : "erro"}`} role={r.ok ? "status" : "alert"}>
          {r.ok ? r.mensagem : r.erro}
        </p>
      )}
    </form>
  );
}
