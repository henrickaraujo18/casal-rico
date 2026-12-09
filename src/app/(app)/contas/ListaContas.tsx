"use client";

import { useState, useTransition } from "react";
import { createPortal } from "react-dom";
import { ContaAnimada } from "@/componentes/ContaAnimada";
import { formatBRL, parseValor } from "@/dominio/dinheiro";
import { conferirSaldo, transferir, type Resultado } from "./acoes";

type Item = { id: string; nome: string; tipo: string; dono: string; saldo: number };

const TIPO: Record<string, string> = { dinheiro: "Dinheiro", corrente: "Conta corrente", poupanca: "Poupança" };

/** Aceita "-50,00" para saldo negativo (cheque especial). */
function lerSaldo(texto: string): number | null {
  const t = texto.trim();
  const v = parseValor(t.replace(/^-/, ""));
  return v === null ? null : t.startsWith("-") ? -v : v;
}

function Aviso({ r }: { r: Resultado | null }) {
  if (!r) return null;
  return (
    <p className={`aviso ${r.ok ? "ok" : "erro"}`} role={r.ok ? "status" : "alert"}>
      {r.ok ? r.mensagem : r.erro}
    </p>
  );
}

function Folha({ titulo, fechar, children }: { titulo: string; fechar: () => void; children: React.ReactNode }) {
  return createPortal(
    <div className="folha-fundo" onClick={fechar}>
      <div className="folha gl" role="dialog" aria-modal="true" aria-label={titulo} onClick={(e) => e.stopPropagation()}>
        <div className="topo-pagina">
          <h2 style={{ margin: 0 }}>{titulo}</h2>
          <button type="button" className="chip" onClick={fechar} aria-label="Fechar">
            ✕
          </button>
        </div>
        {children}
      </div>
    </div>,
    document.body,
  );
}

function Conferir({ c, fechar }: { c: Item; fechar: () => void }) {
  const [texto, setTexto] = useState("");
  const [r, setR] = useState<Resultado | null>(null);
  const [pendente, iniciar] = useTransition();
  const real = lerSaldo(texto);
  const dif = real === null ? null : real - c.saldo;
  return (
    <Folha titulo={`Conferir saldo · ${c.nome}`} fechar={fechar}>
      <p className="note">
        Saldo no app: <b>{formatBRL(c.saldo)}</b>. Digite o saldo que aparece no banco.
      </p>
      <form
        className="form-inline"
        onSubmit={(e) => {
          e.preventDefault();
          iniciar(async () => {
            const res = await conferirSaldo(c.id, texto);
            setR(res);
            if (res.ok) setTimeout(fechar, 900);
          });
        }}
      >
        <label>
          Saldo real (R$)
          <input className="f" inputMode="decimal" autoFocus value={texto} onChange={(e) => setTexto(e.target.value)} />
        </label>
        {dif !== null && (
          <p className="hint" data-testid="diferenca">
            {dif === 0 ? "Bate com o app. Nada a ajustar." : <>Diferença: <b>{dif > 0 ? "+" : "−"}{formatBRL(Math.abs(dif))}</b>. Vira um ajuste, fora dos gastos e receitas.</>}
          </p>
        )}
        <button className="btn full" disabled={pendente || real === null}>
          {pendente ? "Salvando…" : "Confirmar saldo"}
        </button>
        <Aviso r={r} />
      </form>
    </Folha>
  );
}

function Transferir({ contas, origem, fechar }: { contas: Item[]; origem: Item; fechar: () => void }) {
  const [de, setDe] = useState(origem.id);
  const [para, setPara] = useState(contas.find((c) => c.id !== origem.id)?.id ?? "");
  const [valor, setValor] = useState("");
  const [r, setR] = useState<Resultado | null>(null);
  const [pendente, iniciar] = useTransition();
  return (
    <Folha titulo="Transferir entre contas" fechar={fechar}>
      <form
        className="form-inline"
        onSubmit={(e) => {
          e.preventDefault();
          iniciar(async () => {
            const res = await transferir(de, para, valor);
            setR(res);
            if (res.ok) setTimeout(fechar, 900);
          });
        }}
      >
        <label>
          De
          <select className="f" value={de} onChange={(e) => setDe(e.target.value)}>
            {contas.map((c) => (
              <option key={c.id} value={c.id}>
                {c.nome}
              </option>
            ))}
          </select>
        </label>
        <label>
          Para
          <select className="f" value={para} onChange={(e) => setPara(e.target.value)}>
            {contas.map((c) => (
              <option key={c.id} value={c.id}>
                {c.nome}
              </option>
            ))}
          </select>
        </label>
        <label>
          Valor (R$)
          <input className="f" inputMode="decimal" value={valor} onChange={(e) => setValor(e.target.value)} />
        </label>
        <button className="btn full" disabled={pendente}>
          {pendente ? "Transferindo…" : "Transferir"}
        </button>
        <Aviso r={r} />
      </form>
    </Folha>
  );
}

export function ListaContas({ contas }: { contas: Item[] }) {
  const [aberta, setAberta] = useState<{ modo: "conferir" | "transferir"; conta: Item } | null>(null);
  return (
    <>
      <div className="lista">
        {contas.map((c) => (
          <div key={c.id} className="row" aria-label={`Conta ${c.nome}`} role="group">
            <span className="n">{c.nome}</span>
            <span className="s">
              {TIPO[c.tipo] ?? c.tipo} · {c.dono}
            </span>
            <ContaAnimada centavos={c.saldo} className={`val ${c.saldo < 0 ? "neg" : ""}`} />
            <span className="botoes">
              <button type="button" className="chip" onClick={() => setAberta({ modo: "conferir", conta: c })}>
                Conferir saldo
              </button>
              {contas.length > 1 && (
                <button type="button" className="chip" onClick={() => setAberta({ modo: "transferir", conta: c })}>
                  Transferir
                </button>
              )}
            </span>
          </div>
        ))}
      </div>
      {aberta?.modo === "conferir" && <Conferir c={aberta.conta} fechar={() => setAberta(null)} />}
      {aberta?.modo === "transferir" && <Transferir contas={contas} origem={aberta.conta} fechar={() => setAberta(null)} />}
    </>
  );
}
