import "server-only";
import { todos, type Ctx } from "@/lib/db";
import { listarCadastrosCom } from "./cadastros";
import { todosLancamentosCom } from "./consultas";
import { saldoConta } from "@/dominio/contas";
import { diferencaDias, hojeSP, indiceMes, rotuloMes } from "@/dominio/datas";
import { obterContexto } from "./sessao";
import { faturaDaCompra, saldoFaturasParciais as saldoFaturasParciaisDominio, totaisPorFatura } from "@/dominio/fatura";
import {
  comprometimento,
  gastosDoMes,
  mapaCalor,
  maioresGastos,
  paraOndeFoiRenda,
  porCategoria,
  porMembro,
  rendaBase,
  reservaEmMeses,
  saude,
  serieMensal,
  variacaoCategoria,
  type Filtro,
  type NivelSaude,
} from "@/dominio/indicadores";
import { saldoTerceiro } from "@/dominio/terceiros";
import type { DataISO } from "@/dominio/tipos";
import { meioDoLancamento, nomeDoLancamento } from "@/componentes/rotulos";

export type Kpi = {
  rotulo: string;
  valor: string;
  /** valores dos últimos 6 meses (o último é o mês escolhido); null quando não há série */
  serie: number[] | null;
  variacao: number | null;
  /** true quando subir é bom */
  bom: boolean;
  cor: string;
  nota?: string;
  medidor?: { fracao: number; alerta: boolean };
};

export type DadosPainel = {
  mes: number;
  hoje: DataISO;
  nivel: NivelSaude;
  motivos: string[];
  taxaPoupanca: number | null;
  entrou: number;
  saiu: number;
  renda: { fixos: number; diaADia: number; sobra: number; total: number };
  comparacao: { mesAnterior: string; diferenca: number; percentual: number; categoria: string | null } | null;
  maiores: { id: string; nome: string; meta: string; valor: number }[];
  totalLancamentosMes: number;
  kpis: Kpi[];
  grafico: { rotulo: string; entrou: number; saiu: number }[];
  rosca: { rotulo: string; valor: number; cor: string; variacao: number | null }[];
  limites: { categoria: string; gasto: number; limite: number }[];
  calor: Record<number, number>;
  pico: { dia: number; valor: number } | null;
  quemGastou: { id: string; nome: string; valor: number }[];
  aReceber: number;
  objetivos: { nome: string; aportes: number; alvo: number; porMes: number | null; prazo: DataISO | null }[];
  dividas: { nome: string; saldo: number; parcela: number; dataFinal: DataISO | null }[];
  parcelasAVencer: number;
  proximasFaturas: { cartao: string; cor: string; fechamento: DataISO; vencimento: DataISO; total: number }[];
  contas: { nome: string; saldo: number }[];
  totalContas: number;
};

const pct = (x: number | null) => (x === null || !Number.isFinite(x) ? "—" : `${Math.round(x * 100)}%`);
const fmtBRL = (c: number) => new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" }).format(c / 100);
const fmtCurto = (c: number) =>
  Math.abs(c) >= 1_000_000 ? `R$ ${Math.round(c / 100_000)} mil` : fmtBRL(c);
const variacao = (atual: number, anterior: number) => (anterior ? (atual - anterior) / Math.abs(anterior) : null);
const NOMES_CURTOS = ["jan", "fev", "mar", "abr", "mai", "jun", "jul", "ago", "set", "out", "nov", "dez"];

export async function dadosDoPainelCom(
  c: Ctx,
  mes: number,
  membroId?: string,
  hoje: DataISO = hojeSP(),
): Promise<DadosPainel> {
  const [cad, l, lim, obj, div, rec, fat] = await Promise.all([
    listarCadastrosCom(c),
    todosLancamentosCom(c),
    todos<{ valor: number; categoria_nome: string | null }>(c.db, "select li.valor, cat.nome as categoria_nome from limites li join categorias cat on cat.id = li.categoria_id where li.casa_id = ?", c.casaId),
    todos(c.db, "select nome, valor_alvo, prazo, aportes from objetivos where casa_id = ? order by criado_em, rowid", c.casaId),
    todos(c.db, "select nome, saldo_devedor, parcela, data_final from dividas where casa_id = ? order by criado_em, rowid", c.casaId),
    todos<{ modelo: string }>(c.db, "select modelo from recorrencias where casa_id = ? and ativa = 1", c.casaId),
    todos(c.db, "select id, cartao_id, fechamento, vencimento, status from faturas where casa_id = ?", c.casaId),
  ]);
  const f: Filtro = membroId ? { membroId } : {};

  const limites: Record<string, number> = {};
  for (const r of lim) if (r.categoria_nome) limites[r.categoria_nome] = Number(r.valor);

  const receitasRecorrentes = rec
    .map((r) => ({ modelo: JSON.parse(r.modelo) as Record<string, unknown> }))
    .filter((r) => r.modelo?.tipo === "receita" && (!membroId || r.modelo?.membroId === membroId))
    .reduce((s, r) => s + Number(r.modelo.valor ?? 0), 0);

  // uso do limite (total − pago, pelos totais e não pelo status gravado) e saldo de faturas pagas em parte
  const faturasAbertas = fat as { id: string; cartao_id: string; fechamento: string; vencimento: string; status: string }[];
  const totais = totaisPorFatura(l);
  const totalFatura = new Map<string, number>();
  for (const x of faturasAbertas) {
    const t = totais.get(x.id);
    if (t) totalFatura.set(x.id, Math.max(0, t.total - t.pago));
  }
  const saldoFaturasParciais = saldoFaturasParciaisDominio(faturasAbertas, totais, mes);

  const base = rendaBase(receitasRecorrentes, l, mes, f);
  const s = saude({ l, mes, limites, rendaBase: base, saldoFaturasParciais, f });
  const renda = paraOndeFoiRenda(l, mes, f);
  const totalRenda = Math.max(s.entrou, s.saiu) || 1;

  // comparação com o mês anterior
  const gastoAnterior = gastosDoMes(l, mes - 1, f).reduce((a, x) => a + x.valor, 0);
  let comparacao: DadosPainel["comparacao"] = null;
  if (gastoAnterior > 0) {
    const atual = new Map(porCategoria(l, mes, f).map((c) => [c.categoria, c.valor]));
    const antes = new Map(porCategoria(l, mes - 1, f).map((c) => [c.categoria, c.valor]));
    const pesou = [...atual].map(([c, v]) => [c, v - (antes.get(c) ?? 0)] as const).sort((a, b) => b[1] - a[1])[0];
    comparacao = {
      mesAnterior: rotuloMes(mes - 1).split(" ")[0].toLowerCase(),
      diferenca: s.saiu - gastoAnterior,
      percentual: (s.saiu - gastoAnterior) / gastoAnterior,
      categoria: pesou && pesou[1] > 0 ? pesou[0] : null,
    };
  }

  const nomeMembro = (id: string) => cad.membros.find((m) => m.id === id)?.nome ?? "";
  const maiores = maioresGastos(l, mes, 6, f).map((x) => ({
    id: x.id,
    nome: nomeDoLancamento(x),
    meta: [x.categoria, meioDoLancamento(x, cad.cartoes), nomeMembro(x.membroId)].filter(Boolean).join(" · "),
    valor: x.valor,
  }));

  // séries de 6 meses para os indicadores
  const serie = serieMensal(l, mes, 6, hoje, f);
  const compSerie = serie.map((p) => comprometimento(l, p.mes, rendaBase(receitasRecorrentes, l, p.mes, f), 0, f));
  const fracao = (a: number, b: number) => (b ? a / b : 0);
  const atual = serie[5];
  const ant = serie[4];
  const ehMesAtual = mes === indiceMes(hoje);

  const saldos = cad.contas.map((c) => ({ nome: c.nome, tipo: c.tipo, saldo: saldoConta(c.id, c.saldoInicial, l, hoje) }));
  const totalContas = saldos.reduce((a, c) => a + c.saldo, 0);
  const objetivos = (obj as { nome: string; valor_alvo: number; prazo: string | null; aportes: number }[]).map((o) => {
    const faltam = Math.max(0, Number(o.valor_alvo) - Number(o.aportes));
    const meses = o.prazo ? Math.max(1, Math.ceil(diferencaDias(hoje, o.prazo) / 30.44)) : null;
    return { nome: o.nome, aportes: Number(o.aportes), alvo: Number(o.valor_alvo), prazo: o.prazo, porMes: meses ? Math.ceil(faltam / meses) : null };
  });
  const dividas = (div as { nome: string; saldo_devedor: number; parcela: number; data_final: string | null }[]).map((d) => ({
    nome: d.nome, saldo: Number(d.saldo_devedor), parcela: Number(d.parcela), dataFinal: d.data_final,
  }));

  const reservaObj = objetivos.filter((o) => /reserva/i.test(o.nome)).reduce((a, o) => a + o.aportes, 0);
  const reservaValor = reservaObj || saldos.filter((c) => c.tipo === "poupanca").reduce((a, c) => a + c.saldo, 0);
  const reserva = reservaEmMeses(reservaValor, l, mes, f);
  const emUso = [...totalFatura.values()].reduce((a, v) => a + v, 0);
  const limiteTotal = cad.cartoes.reduce((a, c) => a + c.limite, 0);
  const patrimonio = totalContas + objetivos.reduce((a, o) => a + o.aportes, 0) - dividas.reduce((a, d) => a + d.saldo, 0) - emUso;

  const kpis: Kpi[] = [
    { rotulo: "Taxa de poupança", valor: pct(atual.taxaPoupanca), serie: serie.map((p) => p.taxaPoupanca ?? 0), variacao: variacao(atual.taxaPoupanca ?? 0, ant.taxaPoupanca ?? 0), bom: true, cor: "var(--tl)" },
    { rotulo: "Gasto médio por dia", valor: fmtBRL(atual.gastoPorDia), serie: serie.map((p) => p.gastoPorDia), variacao: variacao(atual.gastoPorDia, ant.gastoPorDia), bom: false, cor: "var(--co)" },
    { rotulo: ehMesAtual ? "Projeção do mês" : "Total gasto", valor: fmtCurto(atual.projecao), serie: serie.map((p) => p.projecao), variacao: variacao(atual.projecao, ant.projecao), bom: false, cor: "var(--co)" },
    { rotulo: "Renda comprometida", valor: pct(compSerie[5]), serie: compSerie, variacao: variacao(compSerie[5], compSerie[4]), bom: false, cor: "var(--wa)" },
    { rotulo: "Gasto no crédito", valor: pct(fracao(atual.parteCredito, atual.saiu)), serie: serie.map((p) => fracao(p.parteCredito, p.saiu)), variacao: variacao(fracao(atual.parteCredito, atual.saiu), fracao(ant.parteCredito, ant.saiu)), bom: false, cor: "var(--bl)" },
    { rotulo: "Custo fixo", valor: pct(fracao(atual.custoFixo, atual.saiu)), serie: serie.map((p) => fracao(p.custoFixo, p.saiu)), variacao: variacao(fracao(atual.custoFixo, atual.saiu), fracao(ant.custoFixo, ant.saiu)), bom: false, cor: "var(--bl)" },
    {
      rotulo: "Reserva de emergência",
      valor: `${reserva.toLocaleString("pt-BR", { maximumFractionDigits: 1 })} meses`,
      serie: null, variacao: null, bom: true, cor: "var(--tl)",
      nota: reserva >= 6 ? "meta de 6 meses atingida" : "meta: 6 meses de gastos",
      medidor: { fracao: Math.min(reserva / 6, 1), alerta: false },
    },
    {
      rotulo: "Limite dos cartões em uso",
      valor: limiteTotal ? pct(emUso / limiteTotal) : "—",
      serie: null, variacao: null, bom: false, cor: "var(--bl)",
      nota: limiteTotal ? `${fmtCurto(emUso)} de ${fmtCurto(limiteTotal)}` : "cadastre o limite dos cartões",
      medidor: { fracao: limiteTotal ? emUso / limiteTotal : 0, alerta: limiteTotal ? emUso / limiteTotal > 0.5 : false },
    },
    {
      rotulo: "Patrimônio líquido",
      valor: fmtCurto(patrimonio),
      serie: null, variacao: null, bom: true, cor: "var(--tl)",
      nota: "contas + objetivos − dívidas e faturas",
      medidor: { fracao: totalContas > 0 ? Math.min(totalContas / (totalContas + dividas.reduce((a, d) => a + d.saldo, 0)), 1) : 0, alerta: false },
    },
  ];

  // rosca: 7 maiores + Demais
  const cats = porCategoria(l, mes, f);
  const corDe = (nome: string) => cad.categorias.find((c) => c.nome === nome && c.tipo === "despesa")?.cor ?? "#94a3b8";
  const rosca = cats.slice(0, 7).map((c) => ({ rotulo: c.categoria, valor: c.valor, cor: corDe(c.categoria), variacao: variacaoCategoria(l, mes, c.categoria, f) }));
  const demais = cats.slice(7).reduce((a, c) => a + c.valor, 0);
  if (demais) rosca.push({ rotulo: "Demais", valor: demais, cor: "#94a3b8", variacao: null });

  const gastoCat = new Map(cats.map((c) => [c.categoria, c.valor]));
  const calor = mapaCalor(l, mes, f);
  const picoE = Object.entries(calor).sort((a, b) => b[1] - a[1])[0];
  const pm = porMembro(l, mes);

  const aReceber = cad.terceiros.reduce((a, t) => {
    const x = saldoTerceiro(t.id, l, hoje);
    return a + Math.max(0, x.emAberto + x.futuro);
  }, 0);
  const parcelasAVencer = l
    .filter((x) => x.tipo === "despesa" && x.forma === "credito" && x.parcela && x.vencimento && x.vencimento >= hoje && !x.terceiroId)
    .reduce((a, x) => a + x.valor, 0);

  const proximasFaturas = cad.cartoes.map((c) => {
    const doCartao = faturasAbertas
      .filter((x) => x.cartao_id === c.id && x.vencimento >= hoje && ((totalFatura.get(x.id) ?? 0) > 0 || x.fechamento > hoje))
      .sort((a, b) => a.vencimento.localeCompare(b.vencimento))[0];
    if (doCartao) return { cartao: c.nome, cor: c.cor, fechamento: doCartao.fechamento, vencimento: doCartao.vencimento, total: totalFatura.get(doCartao.id) ?? 0 };
    const prev = faturaDaCompra(c, hoje);
    return { cartao: c.nome, cor: c.cor, fechamento: prev.fechamento, vencimento: prev.vencimento, total: 0 };
  });

  return {
    mes,
    hoje,
    nivel: s.nivel,
    motivos: s.motivos,
    taxaPoupanca: s.taxaPoupanca,
    entrou: s.entrou,
    saiu: s.saiu,
    renda: {
      fixos: renda.fixos / totalRenda,
      diaADia: renda.diaADia / totalRenda,
      sobra: Math.max(s.entrou - s.saiu, 0) / totalRenda,
      total: totalRenda,
    },
    comparacao,
    maiores,
    totalLancamentosMes: gastosDoMes(l, mes, f).length,
    kpis,
    grafico: serie.map((p) => ({ rotulo: NOMES_CURTOS[p.mes % 12], entrou: p.entrou, saiu: p.saiu })),
    rosca,
    limites: Object.entries(limites).map(([categoria, limite]) => ({ categoria, limite, gasto: gastoCat.get(categoria) ?? 0 })),
    calor,
    pico: picoE ? { dia: Number(picoE[0]), valor: picoE[1] } : null,
    quemGastou: cad.membros.map((m) => ({ id: m.id, nome: m.nome, valor: pm[m.id] ?? 0 })),
    aReceber,
    objetivos,
    dividas,
    parcelasAVencer,
    proximasFaturas,
    contas: saldos.map(({ nome, saldo }) => ({ nome, saldo })),
    totalContas,
  };
}

export async function dadosDoPainel(mes: number, membroId?: string): Promise<DadosPainel> {
  const c = await obterContexto();
  if (!c) throw new Error("Sessão expirada");
  return dadosDoPainelCom(c, mes, membroId);
}
