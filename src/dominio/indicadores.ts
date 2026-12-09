import { diasNoMes, indiceMes } from "./datas";
import type { DataISO, Lancamento } from "./tipos";

export type Filtro = { membroId?: string };

export const CATEGORIAS_FIXAS = ["Moradia", "Dívidas", "Assinaturas", "Educação"];

const doFiltro = (x: Lancamento, f?: Filtro) => !f?.membroId || x.membroId === f.membroId;
const soma = (l: Lancamento[]) => l.reduce((s, x) => s + x.valor, 0);
const ehParcelado = (x: Lancamento) => (x.parcela?.total ?? 1) > 1;
const ehFixo = (x: Lancamento) => ehParcelado(x) || CATEGORIAS_FIXAS.includes(x.categoria ?? "");

/** Despesas do casal (sem terceiros) com competência no mês. */
export function gastosDoMes(l: Lancamento[], mes: number, f?: Filtro): Lancamento[] {
  return l.filter((x) => x.tipo === "despesa" && !x.terceiroId && x.mesCompetencia === mes && doFiltro(x, f));
}

export function receitasDoMes(l: Lancamento[], mes: number, f?: Filtro): Lancamento[] {
  return l.filter((x) => x.tipo === "receita" && !x.terceiroId && x.mesCompetencia === mes && doFiltro(x, f));
}

export function porCategoria(l: Lancamento[], mes: number, f?: Filtro): { categoria: string; valor: number }[] {
  const m = new Map<string, number>();
  for (const x of gastosDoMes(l, mes, f)) {
    const c = x.categoria ?? "Outros";
    m.set(c, (m.get(c) ?? 0) + x.valor);
  }
  return [...m].map(([categoria, valor]) => ({ categoria, valor })).sort((a, b) => b.valor - a.valor);
}

export function maioresGastos(l: Lancamento[], mes: number, n: number, f?: Filtro): Lancamento[] {
  return [...gastosDoMes(l, mes, f)].sort((a, b) => b.valor - a.valor).slice(0, n);
}

export function paraOndeFoiRenda(l: Lancamento[], mes: number, f?: Filtro) {
  const g = gastosDoMes(l, mes, f);
  const fixos = soma(g.filter(ehFixo));
  const diaADia = soma(g) - fixos;
  const base = soma(receitasDoMes(l, mes, f));
  return { fixos, diaADia, sobra: base - fixos - diaADia, base };
}

function mediaAnterior(valorDoMes: (m: number) => number, mes: number): number {
  return (valorDoMes(mes - 1) + valorDoMes(mes - 2) + valorDoMes(mes - 3)) / 3;
}

/** Receitas recorrentes; sem elas, média das receitas dos 3 meses anteriores. */
export function rendaBase(receitasRecorrentes: number, l: Lancamento[], mes: number, f?: Filtro): number {
  if (receitasRecorrentes > 0) return receitasRecorrentes;
  return Math.round(mediaAnterior((m) => soma(receitasDoMes(l, m, f)), mes));
}

/** (parcelas do mês + despesas em Dívidas + saldo de faturas parciais) ÷ renda base. */
export function comprometimento(
  l: Lancamento[],
  mes: number,
  base: number,
  saldoFaturasParciais: number,
  f?: Filtro,
): number {
  if (base <= 0) return 0;
  const g = gastosDoMes(l, mes, f).filter((x) => ehParcelado(x) || x.categoria === "Dívidas");
  return (soma(g) + saldoFaturasParciais) / base;
}

export type NivelSaude = "verde" | "amarelo" | "vermelho";

export function saude(args: {
  l: Lancamento[];
  mes: number;
  limites: Record<string, number>;
  rendaBase: number;
  saldoFaturasParciais: number;
  f?: Filtro;
}): {
  nivel: NivelSaude;
  motivos: string[];
  taxaPoupanca: number | null;
  comprometimento: number;
  entrou: number;
  saiu: number;
} {
  const { l, mes, limites, f } = args;
  const entrou = soma(receitasDoMes(l, mes, f));
  const saiu = soma(gastosDoMes(l, mes, f));
  const taxaPoupanca = entrou > 0 ? (entrou - saiu) / entrou : null;
  const comp = comprometimento(l, mes, args.rendaBase, args.saldoFaturasParciais, f);

  const vermelhos: string[] = [];
  const amarelos: string[] = [];
  if (saiu > entrou) vermelhos.push("Gastaram mais do que entrou");
  if (comp > 0.5) vermelhos.push("Mais de 50% da renda comprometida");
  if (saiu <= entrou) {
    if (taxaPoupanca === null) amarelos.push("Nenhuma receita lançada no mês");
    else if (taxaPoupanca < 0.1) amarelos.push("Sobrou menos de 10% da renda");
  }
  for (const c of porCategoria(l, mes, f)) {
    const lim = limites[c.categoria];
    if (lim !== undefined && lim > 0 && c.valor > lim) amarelos.push(`${c.categoria} passou do limite`);
  }
  if (comp > 0.3 && comp <= 0.5) amarelos.push("Comprometimento acima de 30%");

  const nivel: NivelSaude = vermelhos.length ? "vermelho" : amarelos.length ? "amarelo" : "verde";
  return { nivel, motivos: [...vermelhos, ...amarelos], taxaPoupanca, comprometimento: comp, entrou, saiu };
}

export type PontoSerie = {
  mes: number;
  entrou: number;
  saiu: number;
  taxaPoupanca: number | null;
  gastoPorDia: number;
  projecao: number;
  parteCredito: number;
  custoFixo: number;
};

export function serieMensal(l: Lancamento[], mesFinal: number, meses: number, hoje: DataISO, f?: Filtro): PontoSerie[] {
  const mesHoje = indiceMes(hoje);
  const out: PontoSerie[] = [];
  for (let mes = mesFinal - meses + 1; mes <= mesFinal; mes++) {
    const g = gastosDoMes(l, mes, f);
    const entrou = soma(receitasDoMes(l, mes, f));
    const saiu = soma(g);
    const atual = mes === mesHoje;
    const dias = atual ? Number(hoje.slice(8, 10)) : diasNoMes(mes);
    const gastoPorDia = Math.round(saiu / dias);
    out.push({
      mes,
      entrou,
      saiu,
      taxaPoupanca: entrou > 0 ? (entrou - saiu) / entrou : null,
      gastoPorDia,
      projecao: atual ? gastoPorDia * diasNoMes(mes) : saiu,
      parteCredito: soma(g.filter((x) => x.forma === "credito")),
      custoFixo: soma(g.filter(ehFixo)),
    });
  }
  return out;
}

/** Quantos meses a reserva cobre pela média de gastos dos 3 meses anteriores (0 sem histórico). */
export function reservaEmMeses(valorReserva: number, l: Lancamento[], mes: number, f?: Filtro): number {
  const media = mediaAnterior((m) => soma(gastosDoMes(l, m, f)), mes);
  return media > 0 ? valorReserva / media : 0;
}

/** Dia do mês → soma das despesas feitas nesse dia (só a 1ª parcela de compras parceladas). */
export function mapaCalor(l: Lancamento[], mes: number, f?: Filtro): Record<number, number> {
  const out: Record<number, number> = {};
  for (const x of l) {
    if (x.tipo !== "despesa" || x.terceiroId || !doFiltro(x, f)) continue;
    if (indiceMes(x.data) !== mes) continue;
    if (x.parcela && x.parcela.numero !== 1) continue;
    const dia = Number(x.data.slice(8, 10));
    out[dia] = (out[dia] ?? 0) + x.valor;
  }
  return out;
}

/** (mês − média dos 3 anteriores) ÷ média; null sem histórico. */
export function variacaoCategoria(l: Lancamento[], mes: number, categoria: string, f?: Filtro): number | null {
  const doMes = (m: number) => soma(gastosDoMes(l, m, f).filter((x) => x.categoria === categoria));
  const media = mediaAnterior(doMes, mes);
  return media > 0 ? (doMes(mes) - media) / media : null;
}

export function porMembro(l: Lancamento[], mes: number): Record<string, number> {
  const out: Record<string, number> = {};
  for (const x of gastosDoMes(l, mes)) out[x.membroId] = (out[x.membroId] ?? 0) + x.valor;
  return out;
}
