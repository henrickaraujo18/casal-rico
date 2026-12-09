import { diferencaDias } from "./datas";
import type { LinhaFatura } from "./importacao-arquivos";
import type { Lancamento } from "./tipos";

export type { FaturaLida, LinhaFatura } from "./importacao-arquivos";

export type StatusLinha = "ja_lancada" | "nova" | "parcela_existente" | "parcelamento_em_andamento";

export type LinhaClassificada = { linha: LinhaFatura; status: StatusLinha; lancamentoId: string | null };

/** Minúsculas, sem acentos, sem dígitos nem sufixo "x/y", só letras e espaços simples. */
export function normalizarDescricao(s: string): string {
  return s
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/\d+\s*\/\s*\d+/g, " ")
    .replace(/[^a-z\s]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

export function sugerirCategoria(descricao: string, aprendizado: Record<string, string>): string | null {
  return aprendizado[normalizarDescricao(descricao)] ?? null;
}

/** Sobreposição de palavras normalizadas (0–1). */
function parecenca(a: string, b: string): number {
  const pa = new Set(normalizarDescricao(a).split(" ").filter(Boolean));
  const pb = new Set(normalizarDescricao(b).split(" ").filter(Boolean));
  if (!pa.size || !pb.size) return 0;
  let comum = 0;
  for (const p of pa) if (pb.has(p)) comum++;
  return comum / Math.max(pa.size, pb.size);
}

const distancia = (a: string, b: string) => Math.abs(diferencaDias(a, b));

/**
 * Classifica cada linha de uma fatura contra os lançamentos já existentes do mesmo cartão.
 * Cada lançamento existente casa com no máximo uma linha.
 */
export function classificarLinhas(linhas: LinhaFatura[], existentes: Lancamento[]): LinhaClassificada[] {
  const usados = new Set<string>();
  const melhor = (cands: Lancamento[], linha: LinhaFatura) =>
    cands
      .map((e) => ({ e, p: parecenca(linha.descricao, e.descricao), d: distancia(linha.data, e.data) }))
      .sort((x, y) => y.p - x.p || x.d - y.d)[0]?.e;

  return linhas.map((linha) => {
    if (linha.parcela) {
      const { atual, total } = linha.parcela;
      const doGrupo = existentes.filter(
        (e) =>
          e.parcela &&
          e.parcela.total === total &&
          e.valor === linha.valor &&
          (parecenca(linha.descricao, e.descricao) > 0 || distancia(linha.data, e.data) <= 3),
      );
      const mesma = melhor(
        doGrupo.filter((e) => e.parcela!.numero === atual && !usados.has(e.id)),
        linha,
      );
      if (mesma) {
        usados.add(mesma.id);
        return { linha, status: "ja_lancada", lancamentoId: mesma.id };
      }
      const doMesmoGrupo = melhor(doGrupo, linha);
      if (doMesmoGrupo) return { linha, status: "parcela_existente", lancamentoId: doMesmoGrupo.id };
      return { linha, status: "parcelamento_em_andamento", lancamentoId: null };
    }

    const cand = melhor(
      existentes.filter((e) => !usados.has(e.id) && e.valor === linha.valor && distancia(linha.data, e.data) <= 3),
      linha,
    );
    if (cand) {
      usados.add(cand.id);
      return { linha, status: "ja_lancada", lancamentoId: cand.id };
    }
    return { linha, status: "nova", lancamentoId: null };
  });
}
