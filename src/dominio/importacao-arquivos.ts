import type { DataISO } from "./tipos";

export type LinhaFatura = {
  data: DataISO;
  descricao: string;
  valor: number;
  parcela: { atual: number; total: number } | null;
};

export type FaturaLida = {
  linhas: LinhaFatura[];
  fechamento: DataISO | null;
  vencimento: DataISO | null;
  total: number | null;
};

const RE_PARCELA = /[\s\-–]*(?:parc(?:ela)?\.?\s*)?(\d{1,2})\s*\/\s*(\d{1,2})\s*$/i;

/** Separa "3/10", "03/10", "PARC 3/10" ou "Parcela 3/10" do fim da descrição. */
export function extrairParcelaDaDescricao(s: string): {
  descricao: string;
  parcela: { atual: number; total: number } | null;
} {
  const m = s.match(RE_PARCELA);
  if (m) {
    const atual = Number(m[1]);
    const total = Number(m[2]);
    if (atual >= 1 && total >= 2 && atual <= total) {
      return { descricao: s.slice(0, m.index).replace(/[\s\-–]+$/, "").trim(), parcela: { atual, total } };
    }
  }
  return { descricao: s.trim(), parcela: null };
}

/** Valor com sinal em centavos: aceita "87.90", "-12.50", "1.234,56" e "R$ 10". */
function valorComSinal(texto: string): number | null {
  let t = texto.replace(/R\$/gi, "").replace(/\s/g, "");
  let sinal = 1;
  if (t.startsWith("-")) {
    sinal = -1;
    t = t.slice(1);
  } else if (t.startsWith("(") && t.endsWith(")")) {
    sinal = -1;
    t = t.slice(1, -1);
  }
  if (t.includes(",")) t = t.replace(/\./g, "").replace(",", ".");
  else if (!/^\d+\.\d{1,2}$/.test(t)) t = t.replace(/\./g, "");
  if (!/^\d+(\.\d{1,2})?$/.test(t)) return null;
  const [i, f = ""] = t.split(".");
  return sinal * (Number(i) * 100 + Number(f.padEnd(2, "0")));
}

function dataISO(texto: string): DataISO | null {
  const t = texto.trim();
  let m = t.match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (m) return `${m[1]}-${m[2]}-${m[3]}`;
  m = t.match(/^(\d{1,2})\/(\d{1,2})\/(\d{2,4})$/);
  if (m) {
    const ano = m[3].length === 2 ? `20${m[3]}` : m[3];
    return `${ano}-${m[2].padStart(2, "0")}-${m[1].padStart(2, "0")}`;
  }
  m = t.match(/^(\d{4})(\d{2})(\d{2})/);
  if (m) return `${m[1]}-${m[2]}-${m[3]}`;
  return null;
}

function dividirLinhaCSV(linha: string, sep: string): string[] {
  const out: string[] = [];
  let atual = "";
  let aspas = false;
  for (let i = 0; i < linha.length; i++) {
    const ch = linha[i];
    if (aspas) {
      if (ch === '"' && linha[i + 1] === '"') {
        atual += '"';
        i++;
      } else if (ch === '"') aspas = false;
      else atual += ch;
    } else if (ch === '"') aspas = true;
    else if (ch === sep) {
      out.push(atual);
      atual = "";
    } else atual += ch;
  }
  out.push(atual);
  return out.map((c) => c.trim());
}

const semAcento = (s: string) => s.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().trim();
const COLUNAS = {
  data: ["data", "date", "data da compra", "data de compra"],
  descricao: ["descricao", "title", "description", "estabelecimento", "lancamento", "historico"],
  valor: ["valor", "amount", "valor (r$)", "valor em r$"],
};

export function lerCSV(texto: string): FaturaLida {
  const linhas = texto.replace(/^﻿/, "").split(/\r?\n/).filter((l) => l.trim());
  if (!linhas.length) throw new Error("Formato de CSV não reconhecido");
  const cab = linhas[0];
  const sep = (cab.match(/;/g)?.length ?? 0) > (cab.match(/,/g)?.length ?? 0) ? ";" : ",";
  const nomes = dividirLinhaCSV(cab, sep).map(semAcento);
  const iData = nomes.findIndex((n) => COLUNAS.data.includes(n));
  const iDesc = nomes.findIndex((n) => COLUNAS.descricao.includes(n));
  const iValor = nomes.findIndex((n) => COLUNAS.valor.includes(n));
  if (iData < 0 || iDesc < 0 || iValor < 0) throw new Error("Formato de CSV não reconhecido");

  const out: LinhaFatura[] = [];
  for (const l of linhas.slice(1)) {
    const c = dividirLinhaCSV(l, sep);
    const data = dataISO(c[iData] ?? "");
    const valor = valorComSinal(c[iValor] ?? "");
    if (!data || valor === null || valor === 0) continue;
    const { descricao, parcela } = extrairParcelaDaDescricao(c[iDesc] ?? "");
    out.push({ data, descricao, valor, parcela });
  }
  return { linhas: out, fechamento: null, vencimento: null, total: null };
}

export function lerOFX(texto: string): FaturaLida {
  const tag = (bloco: string, nome: string) => bloco.match(new RegExp(`<${nome}>([^<\\r\\n]*)`, "i"))?.[1]?.trim();
  const out: LinhaFatura[] = [];
  for (const m of texto.matchAll(/<STMTTRN>([\s\S]*?)(?:<\/STMTTRN>|(?=<STMTTRN>)|<\/BANKTRANLIST>)/gi)) {
    const b = m[1];
    const data = dataISO(tag(b, "DTPOSTED") ?? "");
    const bruto = valorComSinal(tag(b, "TRNAMT") ?? "");
    if (!data || bruto === null || bruto === 0) continue;
    const { descricao, parcela } = extrairParcelaDaDescricao(tag(b, "MEMO") ?? tag(b, "NAME") ?? "");
    out.push({ data, descricao, valor: -bruto, parcela });
  }
  if (!out.length && !/<STMTTRN>/i.test(texto)) throw new Error("Formato de OFX não reconhecido");
  return { linhas: out, fechamento: null, vencimento: null, total: null };
}
