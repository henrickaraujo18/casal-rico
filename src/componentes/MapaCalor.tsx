import { diasNoMes, rotuloMes } from "@/dominio/datas";
import { formatBRL } from "@/dominio/dinheiro";
import type { DataISO } from "@/dominio/tipos";

/** Calendário do mês com a intensidade do gasto por dia. */
export function MapaCalor({ porDia, mes, hoje }: { porDia: Record<number, number>; mes: number; hoje: DataISO }) {
  const ano = Math.floor(mes / 12);
  const mes0 = mes - ano * 12;
  // segunda = 0 (aritmética de Zeller para o dia 1)
  const y = mes0 < 2 ? ano - 1 : ano;
  const m = mes0 < 2 ? mes0 + 13 : mes0 + 1;
  const h = (1 + Math.floor((13 * (m + 1)) / 5) + y + Math.floor(y / 4) - Math.floor(y / 100) + Math.floor(y / 400)) % 7; // 0 = sábado
  const inicio = (h + 5) % 7;
  const nd = diasNoMes(mes);
  const max = Math.max(1, ...Object.values(porDia));
  const diaHoje = hoje.slice(0, 7) === `${ano}-${String(mes0 + 1).padStart(2, "0")}` ? Number(hoje.slice(8, 10)) : 0;
  const nomeMes = rotuloMes(mes).split(" ")[0].slice(0, 3).toLowerCase();
  return (
    <div className="cal">
      {["S", "T", "Q", "Q", "S", "S", "D"].map((x, i) => (
        <div key={`h${i}`} className="h">
          {x}
        </div>
      ))}
      {Array.from({ length: inicio }, (_, i) => (
        <div key={`v${i}`} />
      ))}
      {Array.from({ length: nd }, (_, i) => {
        const v = porDia[i + 1] ?? 0;
        const p = v / max;
        const cls = ["d", p > 0.55 ? "hot" : "", i + 1 === diaHoje ? "today" : ""].filter(Boolean).join(" ");
        return (
          <div key={i} className={cls} style={{ ["--p" as string]: p.toFixed(2), ["--i" as string]: i }} title={`${i + 1}/${nomeMes}: ${formatBRL(v)}`}>
            {i + 1}
          </div>
        );
      })}
    </div>
  );
}
