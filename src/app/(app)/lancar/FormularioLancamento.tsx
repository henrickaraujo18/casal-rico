"use client";

import Link from "next/link";
import { useEffect, useMemo, useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { criarTerceiro } from "@/app/(app)/configuracoes/acoes";
import type { Cadastros } from "@/dados/cadastros";
import { contaPadrao } from "@/dominio/contas";
import { diaMesCurto, hojeSP } from "@/dominio/datas";
import { dividirParcelas, formatBRL, parseValor } from "@/dominio/dinheiro";
import { faturaDaCompra } from "@/dominio/fatura";
import type { FormaPagamento, Terceiro } from "@/dominio/tipos";
import { criarLancamento } from "./acoes";

// ordem padrão do spec (seção 7) quando ainda não há histórico
const ORDEM_PADRAO = [
  "Mercado", "Alimentação fora", "Transporte/Carro", "Moradia", "Saúde", "Lazer", "Assinaturas", "Educação",
  "Vestuário", "Pets", "Presentes", "Dívidas", "Juros e tarifas", "Salário", "Extra", "Rendimentos", "Outros",
];

const FORMAS: [FormaPagamento, string][] = [
  ["dinheiro", "Dinheiro"],
  ["pix", "Pix"],
  ["debito", "Débito"],
];

export function FormularioLancamento({
  cadastros: cad,
  membroId: eu,
  maisUsadas,
  saldos,
}: {
  cadastros: Cadastros;
  membroId: string;
  maisUsadas: string[];
  saldos: Record<string, number>;
}) {
  const router = useRouter();
  const [tipo, setTipo] = useState<"despesa" | "receita">("despesa");
  const [valor, setValor] = useState("");
  const [forma, setForma] = useState<string>("pix"); // forma ou id do cartão
  const [categoriaId, setCategoriaId] = useState("");
  const [todas, setTodas] = useState(false);
  const [data, setData] = useState(() => hojeSP());
  const [descricao, setDescricao] = useState("");
  const [parcelas, setParcelas] = useState(1);
  const [terceiros, setTerceiros] = useState<Terceiro[]>(cad.terceiros);
  const [terceiroId, setTerceiroId] = useState("");
  const [novaPessoa, setNovaPessoa] = useState<string | null>(null);
  const [membroId, setMembroId] = useState(eu);
  const [contaId, setContaId] = useState("");
  const [erro, setErro] = useState("");
  const [toast, setToast] = useState("");
  const [salvo, setSalvo] = useState(false);
  const [pendente, iniciar] = useTransition();
  const campoValor = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => setToast(""), 3500);
    return () => clearTimeout(t);
  }, [toast]);

  const cartao = tipo === "despesa" ? cad.cartoes.find((c) => c.id === forma) : undefined;
  const formaReal: FormaPagamento = cartao ? "credito" : (forma as FormaPagamento);
  const centavos = parseValor(valor) ?? 0;

  const categorias = useMemo(() => {
    const doTipo = cad.categorias.filter((c) => c.tipo === tipo);
    const ordem = (c: { id: string; nome: string }) => {
      const i = maisUsadas.indexOf(c.id);
      if (i >= 0) return i;
      const p = ORDEM_PADRAO.indexOf(c.nome);
      return 100 + (p < 0 ? 50 : p);
    };
    return [...doTipo].sort((a, b) => ordem(a) - ordem(b) || a.nome.localeCompare(b.nome));
  }, [cad.categorias, maisUsadas, tipo]);
  const visiveis = todas ? categorias : categorias.slice(0, 8);
  const selecionadaEscondida = categoriaId && !visiveis.some((c) => c.id === categoriaId);

  const contaUsada = contaId || contaPadrao(formaReal, membroId, cad.contas);
  const nomeConta = cad.contas.find((c) => c.id === contaUsada)?.nome ?? "—";

  let aviso: React.ReactNode;
  if (cartao) {
    const f = faturaDaCompra(cartao, data);
    const ultima = faturaDaCompra(cartao, data, parcelas - 1);
    const valorParcela = centavos ? dividirParcelas(centavos, parcelas)[0] : 0;
    aviso = (
      <>
        Cai na fatura <b>{cartao.nome}</b> que fecha <b>{diaMesCurto(f.fechamento)}</b> e vence{" "}
        <b>{diaMesCurto(f.vencimento)}</b>.
        {parcelas > 1 && (
          <>
            {" "}
            {parcelas}x de <b>{formatBRL(valorParcela)}</b> · última vence {diaMesCurto(ultima.vencimento)}/
            {ultima.vencimento.slice(0, 4)}.
          </>
        )}
        {f.fechamento.slice(0, 7) !== data.slice(0, 7) && (
          <span className="note"> Comprou no dia do fechamento ou depois, então vai para a próxima fatura.</span>
        )}
        <div className="tl">
          <div style={{ ["--c" as string]: "var(--co)" }}>
            compra
            <br />
            {diaMesCurto(data)}
          </div>
          <div style={{ ["--c" as string]: "var(--wa)" }}>
            fecha
            <br />
            {diaMesCurto(f.fechamento)}
          </div>
          <div style={{ ["--c" as string]: "var(--tl)" }}>
            vence
            <br />
            {diaMesCurto(f.vencimento)}
          </div>
        </div>
      </>
    );
  } else if (tipo === "receita") {
    aviso = (
      <>
        Entra em <b>{nomeConta}</b>. Saldo depois: <b>{formatBRL((saldos[contaUsada] ?? 0) + centavos)}</b>.
      </>
    );
  } else {
    aviso = (
      <>
        Sai agora de <b>{nomeConta}</b>. Saldo depois: <b>{formatBRL((saldos[contaUsada] ?? 0) - centavos)}</b>.
      </>
    );
  }

  function escolherForma(f: string) {
    setForma(f);
    setContaId("");
    if (!cad.cartoes.some((c) => c.id === f)) setParcelas(1);
  }

  function trocarTipo(t: "despesa" | "receita") {
    setTipo(t);
    setCategoriaId("");
    if (t === "receita" && cad.cartoes.some((c) => c.id === forma)) setForma("pix");
  }

  /** Cria a pessoa digitada e a escolhe; devolve o id (null se nada digitado ou falhou). */
  async function adicionarPessoa(): Promise<string | null> {
    const nome = (novaPessoa ?? "").trim();
    if (!nome) return null;
    try {
      const t = await criarTerceiro(nome);
      setTerceiros((l) => (l.some((x) => x.id === t.id) ? l : [...l, t].sort((a, b) => a.nome.localeCompare(b.nome))));
      setTerceiroId(t.id);
      setNovaPessoa(null);
      return t.id;
    } catch {
      setErro("Não foi possível adicionar a pessoa.");
      return null;
    }
  }

  function salvar() {
    setErro("");
    iniciar(async () => {
      // nome digitado em "nova pessoa" sem tocar em Adicionar: cria antes de salvar
      let terceiro = terceiroId;
      if (novaPessoa?.trim()) {
        const id = await adicionarPessoa();
        if (!id) return;
        terceiro = id;
      }
      const r = await criarLancamento({
        tipo,
        valorTexto: valor,
        forma: formaReal,
        cartaoId: cartao?.id,
        contaId: contaId || undefined,
        categoriaId,
        data,
        parcelas: cartao ? parcelas : 1,
        descricao,
        terceiroId: terceiro || undefined,
        membroId,
      });
      if (!r.ok) {
        setErro(r.erro);
        return;
      }
      setToast(r.mensagem);
      setSalvo(true);
      setTimeout(() => setSalvo(false), 2000);
      setValor("");
      setDescricao("");
      setParcelas(1);
      setTerceiroId("");
      router.refresh();
      campoValor.current?.focus();
    });
  }

  return (
    <>
      <div className="top">
        <h1>{tipo === "despesa" ? "Novo gasto" : "Nova entrada"}</h1>
        <div className="seg">
          {cad.membros.length > 1 &&
            cad.membros.map((m) => (
              <button key={m.id} type="button" className={`chip ${membroId === m.id ? "on" : ""}`} onClick={() => setMembroId(m.id)}>
                Lançando como {m.nome}
              </button>
            ))}
        </div>
      </div>
      <div className="g">
        <section className="gl s7">
          <div className="seg" style={{ marginBottom: 8 }}>
            <button type="button" className={`chip ${tipo === "despesa" ? "on" : ""}`} onClick={() => trocarTipo("despesa")}>
              Gasto
            </button>
            <button type="button" className={`chip ${tipo === "receita" ? "on" : ""}`} onClick={() => trocarTipo("receita")}>
              Entrada
            </button>
          </div>
          <label className="amt">
            <span>R$</span>
            <input
              ref={campoValor}
              inputMode="decimal"
              placeholder="0,00"
              value={valor}
              onChange={(e) => setValor(e.target.value)}
              aria-label="Valor"
              autoFocus
            />
          </label>

          <div className="lbl">{tipo === "despesa" ? "Como pagou" : "Como recebeu"}</div>
          <div className="seg" role="group" aria-label="Forma de pagamento">
            {FORMAS.map(([k, t]) => (
              <button key={k} type="button" className={`chip ${forma === k ? "on" : ""}`} aria-pressed={forma === k} onClick={() => escolherForma(k)}>
                {t}
              </button>
            ))}
            {tipo === "despesa" &&
              cad.cartoes.map((c) => (
                <button key={c.id} type="button" className={`chip ${forma === c.id ? "on" : ""}`} aria-pressed={forma === c.id} onClick={() => escolherForma(c.id)}>
                  <span className="dot" style={{ background: c.cor }} />
                  {c.nome}
                </button>
              ))}
            {tipo === "despesa" && cad.cartoes.length === 0 && (
              <Link className="chip" href="/configuracoes#s-cartoes">
                + Cartão de crédito
              </Link>
            )}
          </div>

          <div className="lbl">Categoria</div>
          <div className="cats" role="group" aria-label="Categoria">
            {visiveis.map((c) => (
              <button key={c.id} type="button" className={categoriaId === c.id ? "on" : ""} aria-pressed={categoriaId === c.id} onClick={() => setCategoriaId(c.id)}>
                <i style={{ background: c.cor }} />
                {c.nome}
              </button>
            ))}
          </div>
          {categorias.length > 8 && (
            <button type="button" className="chip" style={{ marginTop: 10 }} onClick={() => setTodas(!todas)}>
              {todas ? "Menos categorias" : "Mais categorias"}
            </button>
          )}
          {selecionadaEscondida && <p className="note">Categoria: {categorias.find((c) => c.id === categoriaId)?.nome}</p>}

          <div className="hint" aria-live="polite">
            {aviso}
          </div>
          {erro && (
            <p className="aviso erro" role="alert">
              {erro}
            </p>
          )}
          <button type="button" className="btn full" onClick={salvar} disabled={pendente}>
            {salvo ? "✓ Salvo" : pendente ? "Salvando…" : tipo === "despesa" ? "Salvar gasto" : "Salvar entrada"}
          </button>
        </section>

        <section className="gl s5">
          <h2>Opcional</h2>
          <div className="opt">
            <label>
              Data
              <input className="f" type="date" value={data} onChange={(e) => setData(e.target.value || hojeSP())} />
            </label>
            <label>
              Descrição
              <input className="f" placeholder="Ex.: Padaria" value={descricao} onChange={(e) => setDescricao(e.target.value)} />
            </label>
            {cartao && (
              <div className="opt-campo">
                <span className="lbl" style={{ margin: 0 }}>
                  Parcelas
                </span>
                <div className="step">
                  <button type="button" aria-label="Menos parcelas" onClick={() => setParcelas((n) => Math.max(1, n - 1))}>
                    −
                  </button>
                  <b>{parcelas}x</b>
                  <button type="button" aria-label="Mais parcelas" onClick={() => setParcelas((n) => Math.min(24, n + 1))}>
                    +
                  </button>
                </div>
              </div>
            )}
            {!cartao && (
              <label>
                {tipo === "despesa" ? "Sai de" : "Entra em"}
                <select className="f" value={contaUsada} onChange={(e) => setContaId(e.target.value)}>
                  {cad.contas.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.nome}
                    </option>
                  ))}
                </select>
              </label>
            )}
            {tipo === "despesa" && (
              <label>
                É de terceiro?
                <select
                  className="f"
                  value={novaPessoa !== null ? "+" : terceiroId}
                  onChange={(e) => {
                    if (e.target.value === "+") setNovaPessoa("");
                    else {
                      setNovaPessoa(null);
                      setTerceiroId(e.target.value);
                    }
                  }}
                >
                  <option value="">Não, é nosso</option>
                  {terceiros.map((t) => (
                    <option key={t.id} value={t.id}>
                      {t.nome}
                    </option>
                  ))}
                  <option value="+">+ nova pessoa…</option>
                </select>
              </label>
            )}
            {novaPessoa !== null && (
              <div className="copiar">
                <input
                  className="f"
                  placeholder="Nome da pessoa"
                  aria-label="Nome da nova pessoa"
                  value={novaPessoa}
                  onChange={(e) => setNovaPessoa(e.target.value)}
                  autoFocus
                />
                <button type="button" className="btn sec" onClick={adicionarPessoa}>
                  Adicionar
                </button>
              </div>
            )}
          </div>
          <p className="note" style={{ marginTop: 14 }}>
            Só valor, forma e categoria são obrigatórios. Pix e débito saem da conta principal, e dinheiro sai da
            carteira.
          </p>
        </section>
      </div>
      <div className={`toast gl ${toast ? "on" : ""}`} role="status" aria-live="polite">
        {toast}
      </div>
    </>
  );
}
