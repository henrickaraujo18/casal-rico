"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";
import { createPortal } from "react-dom";

const LINKS = [
  { href: "/painel", rotulo: "Painel", icone: <path d="M4 20V11M10 20V5M16 20v-6M22 20H2" /> },
  { href: "/extrato", rotulo: "Extrato", icone: <path d="M5 6h14M5 12h14M5 18h9" /> },
  { href: "/lancar", rotulo: "Lançar", icone: <path d="M12 5v14M5 12h14" />, mais: true },
  {
    href: "/faturas",
    rotulo: "Faturas",
    icone: (
      <>
        <rect x="3" y="6" width="18" height="12" rx="2.5" />
        <path d="M3 10h18" />
      </>
    ),
  },
  {
    href: "/receber",
    rotulo: "A receber",
    icone: (
      <>
        <circle cx="9" cy="8" r="3.5" />
        <path d="M3 20c0-3.5 2.7-6 6-6s6 2.5 6 6M17 8h5M19.5 5.5v5" />
      </>
    ),
  },
];

/** No computador ficam no menu lateral; no celular, dentro de "Mais". */
const EXTRAS = [
  {
    href: "/contas",
    rotulo: "Contas",
    icone: (
      <>
        <path d="M3 10l9-6 9 6M5 10v8M19 10v8M9 10v8M15 10v8M3 20h18" />
      </>
    ),
  },
  { href: "/planejamento", rotulo: "Planejamento", icone: <path d="M12 3a9 9 0 1 0 9 9h-9z M14 3.3A9 9 0 0 1 20.7 10H14z" /> },
  {
    href: "/configuracoes",
    rotulo: "Configurações",
    icone: (
      <>
        <circle cx="12" cy="12" r="3" />
        <path d="M12 2v3M12 19v3M2 12h3M19 12h3M4.9 4.9l2.1 2.1M17 17l2.1 2.1M4.9 19.1L7 17M17 7l2.1-2.1" />
      </>
    ),
  },
];

/** Brilho que segue o ponteiro sobre qualquer painel de vidro (.gl). */
function useBrilhoPonteiro() {
  useEffect(() => {
    const mover = (e: PointerEvent) => {
      const alvo = e.target as Element | null;
      const g = alvo?.closest?.(".gl") as HTMLElement | null;
      if (!g) return;
      const r = g.getBoundingClientRect();
      g.style.setProperty("--mx", `${e.clientX - r.left}px`);
      g.style.setProperty("--my", `${e.clientY - r.top}px`);
    };
    document.addEventListener("pointermove", mover);
    return () => document.removeEventListener("pointermove", mover);
  }, []);
}

/**
 * No celular, a barra de baixo encolhe para uma pílula no centro (só ícones) quando a tela rola
 * para baixo, e volta inteira quando rola para cima ou chega ao topo. No computador não muda.
 */
function useBarraMinima(): boolean {
  const [mini, setMini] = useState(false);
  useEffect(() => {
    const celular = matchMedia("(max-width: 899px)");
    let ultimo = scrollY;
    let quadro = 0;
    const verificar = () => {
      quadro = 0;
      const y = scrollY;
      const delta = y - ultimo;
      if (!celular.matches || y < 60) setMini(false);
      else if (delta > 6) setMini(true);
      else if (delta < -6) setMini(false);
      if (Math.abs(delta) > 6 || y < 60) ultimo = y;
    };
    const aoRolar = () => {
      if (!quadro) quadro = requestAnimationFrame(verificar);
    };
    addEventListener("scroll", aoRolar, { passive: true });
    celular.addEventListener("change", verificar);
    return () => {
      removeEventListener("scroll", aoRolar);
      celular.removeEventListener("change", verificar);
      cancelAnimationFrame(quadro);
    };
  }, []);
  return mini;
}

export function Navegacao({ rotaAtiva }: { rotaAtiva?: string }) {
  const caminho = usePathname();
  const ativa = rotaAtiva ?? caminho ?? "";
  useBrilhoPonteiro();
  const mini = useBarraMinima();
  const [maisAberto, setMaisAberto] = useState(false);
  const estaEm = (href: string) => ativa === href || ativa.startsWith(href + "/");
  const extraAtivo = EXTRAS.some((e) => estaEm(e.href));
  return (
    <nav className="gl" aria-label="Seções" data-mini={mini}>
      <div className="brand">
        <span className="logo" />
        Finanças
        <br />
        do Casal
      </div>
      {LINKS.map((l) => {
        const on = estaEm(l.href);
        const classe = [l.mais ? "plus" : "", on ? "on" : ""].filter(Boolean).join(" ") || undefined;
        const svg = <svg viewBox="0 0 24 24">{l.icone}</svg>;
        return (
          <Link key={l.href} href={l.href} className={classe} aria-current={on ? "page" : undefined}>
            {l.mais ? (
              <>
                <span className="b">{svg}</span>
                <span className="t">{l.rotulo}</span>
              </>
            ) : (
              <>
                {svg}
                <span className="t">{l.rotulo}</span>
              </>
            )}
          </Link>
        );
      })}
      {EXTRAS.map((l) => (
        <Link key={l.href} href={l.href} className={`extra ${estaEm(l.href) ? "on" : ""}`} aria-current={estaEm(l.href) ? "page" : undefined}>
          <svg viewBox="0 0 24 24">{l.icone}</svg>
          {l.rotulo}
        </Link>
      ))}
      <button
        type="button"
        className={`mais-btn ${extraAtivo || maisAberto ? "on" : ""}`}
        aria-expanded={maisAberto}
        aria-controls="menu-mais"
        onClick={() => setMaisAberto((v) => !v)}
      >
        <svg viewBox="0 0 24 24">
          <circle cx="5" cy="12" r="1.5" />
          <circle cx="12" cy="12" r="1.5" />
          <circle cx="19" cy="12" r="1.5" />
        </svg>
        <span className="t">Mais</span>
      </button>
      {maisAberto &&
        createPortal(
          <div className="mais-fundo" onClick={() => setMaisAberto(false)}>
            <div id="menu-mais" className="mais-menu gl" role="menu" aria-label="Mais seções" onClick={(e) => e.stopPropagation()}>
              {EXTRAS.map((l) => (
                <Link key={l.href} href={l.href} role="menuitem" className={estaEm(l.href) ? "on" : undefined} onClick={() => setMaisAberto(false)}>
                  <svg viewBox="0 0 24 24">{l.icone}</svg>
                  {l.rotulo}
                </Link>
              ))}
            </div>
          </div>,
          document.body,
        )}
    </nav>
  );
}
