"use client";

import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { rotuloMes } from "@/dominio/datas";

/** Mês de competência na URL (?mes=ano*12+mês0). */
export function SeletorMes({ mes }: { mes: number }) {
  const router = useRouter();
  const caminho = usePathname();
  const params = useSearchParams();
  const ir = (delta: number) => {
    const p = new URLSearchParams(params);
    p.set("mes", String(mes + delta));
    router.push(`${caminho}?${p}`);
  };
  return (
    <div className="mon">
      <button type="button" aria-label="Mês anterior" onClick={() => ir(-1)}>
        ‹
      </button>
      <span>{rotuloMes(mes)}</span>
      <button type="button" aria-label="Próximo mês" onClick={() => ir(1)}>
        ›
      </button>
    </div>
  );
}
