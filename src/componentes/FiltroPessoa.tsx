"use client";

import { usePathname, useRouter, useSearchParams } from "next/navigation";
import type { Membro } from "@/dominio/tipos";

/** Casal ou um dos membros, guardado na URL (?quem=<membroId>). */
export function FiltroPessoa({ membros, atual, euId }: { membros: Membro[]; atual?: string; euId?: string }) {
  const router = useRouter();
  const caminho = usePathname();
  const params = useSearchParams();
  if (membros.length < 2) return null;
  const escolher = (id?: string) => {
    const p = new URLSearchParams(params);
    if (id) p.set("quem", id);
    else p.delete("quem");
    router.push(`${caminho}?${p}`);
  };
  return (
    <div className="seg" role="group" aria-label="Pessoa">
      <button type="button" className={`chip ${!atual ? "on" : ""}`} aria-pressed={!atual} onClick={() => escolher()}>
        Casal
      </button>
      {membros.map((m) => (
        <button key={m.id} type="button" className={`chip ${atual === m.id ? "on" : ""}`} aria-pressed={atual === m.id} onClick={() => escolher(m.id)}>
          {m.id === euId ? "Você" : m.nome}
        </button>
      ))}
    </div>
  );
}
