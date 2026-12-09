"use client";

import Link from "next/link";
import { useRef, useState } from "react";
import type { Analise } from "@/dados/importacao";
import { Revisao, type Opcao } from "./Revisao";

type Props = { cartoes: Opcao[]; cartaoInicial: string; categorias: Opcao[]; membros: Opcao[]; terceiros: Opcao[] };

/** Envia com XMLHttpRequest para mostrar o progresso real do envio; depois a etapa de conferência. */
function enviar(form: FormData, progresso: (p: number, fase: string) => void): Promise<Analise> {
  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open("POST", "/api/importar");
    xhr.upload.onprogress = (e) => e.lengthComputable && progresso((e.loaded / e.total) * 60, "Lendo a fatura…");
    xhr.upload.onload = () => progresso(70, "Separando parcelas e conferindo o que já foi lançado…");
    xhr.onerror = () => reject(new Error("Sem conexão. Tente de novo."));
    xhr.onload = () => {
      let corpo: { erro?: string } & Partial<Analise> = {};
      try {
        corpo = JSON.parse(xhr.responseText);
      } catch {
        return reject(new Error(xhr.status === 401 || xhr.responseURL.includes("/entrar") ? "Entre de novo para importar." : "Não foi possível ler a fatura."));
      }
      if (xhr.status >= 400 || corpo.erro) return reject(new Error(corpo.erro ?? "Não foi possível ler a fatura."));
      resolve(corpo as Analise);
    };
    xhr.send(form);
  });
}

export function Importar(p: Props) {
  const [cartao, setCartao] = useState(p.cartaoInicial);
  const [analise, setAnalise] = useState<Analise | null>(null);
  const [prog, setProg] = useState<{ p: number; fase: string } | null>(null);
  const [erro, setErro] = useState<string | null>(null);
  const entrada = useRef<HTMLInputElement>(null);
  const [arrastando, setArrastando] = useState(false);

  async function ler(arquivo: File | undefined) {
    if (!arquivo) return;
    setErro(null);
    setProg({ p: 5, fase: "Lendo a fatura…" });
    const form = new FormData();
    form.set("cartaoId", cartao);
    form.set("arquivo", arquivo);
    try {
      const a = await enviar(form, (pp, fase) => setProg({ p: pp, fase }));
      setProg({ p: 100, fase: "Pronto." });
      setAnalise(a);
    } catch (e) {
      setProg(null);
      setErro(e instanceof Error ? e.message : "Não foi possível ler a fatura.");
      if (entrada.current) entrada.current.value = "";
    }
  }

  if (analise)
    return (
      <Revisao
        analise={analise}
        cartao={p.cartoes.find((c) => c.id === cartao)!}
        categorias={p.categorias}
        membros={p.membros}
        terceiros={p.terceiros}
        cancelar={() => {
          setAnalise(null);
          setProg(null);
        }}
      />
    );

  return (
    <>
      <div className="top">
        <h1>Importar fatura</h1>
        <Link href="/faturas" className="chip">
          Voltar
        </Link>
      </div>
      <section className="gl secao" style={{ maxWidth: 640 }}>
        <label>
          Cartão
          <select className="f" value={cartao} onChange={(e) => setCartao(e.target.value)}>
            {p.cartoes.map((c) => (
              <option key={c.id} value={c.id}>
                {c.nome}
              </option>
            ))}
          </select>
        </label>
        <div
          className={`drop ${arrastando ? "on" : ""}`}
          style={{ marginTop: 14 }}
          onDragOver={(e) => {
            e.preventDefault();
            setArrastando(true);
          }}
          onDragLeave={() => setArrastando(false)}
          onDrop={(e) => {
            e.preventDefault();
            setArrastando(false);
            ler(e.dataTransfer.files[0]);
          }}
        >
          <p style={{ margin: "0 0 10px" }}>
            <b>Solte aqui a fatura em CSV ou OFX</b>
          </p>
          <input ref={entrada} type="file" accept=".csv,.ofx,.pdf" aria-label="Arquivo da fatura" onChange={(e) => ler(e.target.files?.[0])} disabled={!!prog} />
          <p className="note">Baixe no app do banco (Nubank, Inter, Mercado Pago e Bradesco exportam CSV ou OFX). O arquivo não fica guardado.</p>
          {prog && (
            <>
              <div className="prog" role="progressbar" aria-valuenow={Math.round(prog.p)} aria-valuemin={0} aria-valuemax={100} aria-label="Progresso da leitura">
                <i style={{ width: `${prog.p}%` }} />
              </div>
              <p className="note" aria-live="polite">
                {prog.fase}
              </p>
            </>
          )}
          {erro && (
            <p className="aviso erro" role="alert">
              {erro}
            </p>
          )}
        </div>
      </section>
    </>
  );
}
