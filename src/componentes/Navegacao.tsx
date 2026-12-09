"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect } from "react";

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

export function Navegacao({ rotaAtiva }: { rotaAtiva?: string }) {
  const caminho = usePathname();
  const ativa = rotaAtiva ?? caminho ?? "";
  useBrilhoPonteiro();
  return (
    <nav className="gl" aria-label="Seções">
      <div className="brand">
        <span className="logo" />
        Finanças
        <br />
        do Casal
      </div>
      {LINKS.map((l) => {
        const on = ativa === l.href || ativa.startsWith(l.href + "/");
        const classe = [l.mais ? "plus" : "", on ? "on" : ""].filter(Boolean).join(" ") || undefined;
        const svg = <svg viewBox="0 0 24 24">{l.icone}</svg>;
        return (
          <Link key={l.href} href={l.href} className={classe} aria-current={on ? "page" : undefined}>
            {l.mais ? (
              <>
                <span className="b">{svg}</span>
                <span>{l.rotulo}</span>
              </>
            ) : (
              <>
                {svg}
                {l.rotulo}
              </>
            )}
          </Link>
        );
      })}
    </nav>
  );
}
