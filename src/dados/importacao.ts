import "server-only";
import { novoId, sql, todos, type Ctx } from "@/lib/db";
import { statementsDoLancamento, type ItemLancamento } from "./gravar";
import { listarCadastrosCom } from "./cadastros";
import { todosLancamentosCom } from "./consultas";
import { indiceMes } from "@/dominio/datas";
import { faturaDaCompra, gerarParcelas } from "@/dominio/fatura";
import { classificarLinhas, normalizarDescricao, sugerirCategoria, type StatusLinha } from "@/dominio/importacao";
import { lerCSV, lerOFX, type FaturaLida, type LinhaFatura } from "@/dominio/importacao-arquivos";

export const PDF_DESATIVADO = "Leitura de PDF ainda não ativada; use CSV ou OFX.";

export type LinhaAnalisada = {
  linha: LinhaFatura;
  status: StatusLinha;
  lancamentoId: string | null;
  categoriaSugerida: string | null;
  membroSugerido: string | null;
  /** Já lançada e pagamentos de fatura começam desmarcados. */
  incluirSugerido: boolean;
};
export type Analise = { fatura: FaturaLida; linhas: LinhaAnalisada[] };

const BLOQUEADAS: StatusLinha[] = ["ja_lancada", "parcela_existente"];
const ehPagamentoDeFatura = (l: LinhaFatura) => l.valor < 0 && /pagamento|pgto/i.test(l.descricao);

/** Lê o arquivo pela extensão e classifica cada linha contra o que já existe no cartão. Não grava nada. */
export async function analisarFaturaCom(c: Ctx, p: { cartaoId: string; nomeArquivo: string; conteudo: string }): Promise<Analise> {
  const ext = p.nomeArquivo.toLowerCase().split(".").pop();
  let fatura: FaturaLida;
  if (ext === "pdf") throw new Error(PDF_DESATIVADO);
  else if (ext === "csv") fatura = lerCSV(p.conteudo);
  else if (ext === "ofx") fatura = lerOFX(p.conteudo);
  else throw new Error("Envie um arquivo CSV ou OFX.");
  if (!fatura.linhas.length) throw new Error("Nenhuma compra encontrada no arquivo.");

  const [cad, l, apr] = await Promise.all([
    listarCadastrosCom(c),
    todosLancamentosCom(c),
    todos<{ descricao_normalizada: string; categoria_id: string }>(c.db, "select descricao_normalizada, categoria_id from aprendizado_categoria where casa_id = ?", c.casaId),
  ]);
  const cartao = cad.cartoes.find((k) => k.id === p.cartaoId);
  if (!cartao) throw new Error("Cartão não encontrado");
  const aprendizado = Object.fromEntries(
    apr.map((a) => [a.descricao_normalizada, a.categoria_id]),
  );
  const existentes = l.filter((x) => x.cartaoId === cartao.id && (x.tipo === "despesa" || x.tipo === "ajuste"));
  const linhas = classificarLinhas(fatura.linhas, existentes).map((c) => ({
    ...c,
    categoriaSugerida: sugerirCategoria(c.linha.descricao, aprendizado),
    membroSugerido: cartao.donoMembroId ?? cad.membros[0]?.id ?? null,
    incluirSugerido: !BLOQUEADAS.includes(c.status) && !ehPagamentoDeFatura(c.linha),
  }));
  return { fatura, linhas };
}

export type LinhaConfirmada = {
  linha: LinhaFatura;
  status: StatusLinha;
  incluir: boolean;
  categoriaId: string | null;
  membroId: string;
  terceiroId: string | null;
};

/**
 * Grava as linhas marcadas num único lote (uma transação). Nova → 1 lançamento na fatura do
 * arquivo (ou pela data). Parcelamento em andamento → parcelas da atual até a última.
 * Valor negativo (estorno) → ajuste negativo na fatura. Aprende a categoria escolhida.
 */
export async function confirmarImportacaoCom(
  c: Ctx,
  p: { cartaoId: string; fatura: Pick<FaturaLida, "fechamento" | "vencimento"> & Partial<FaturaLida>; linhas: LinhaConfirmada[] },
): Promise<number> {
  const marcadas = p.linhas.filter((x) => x.incluir && !BLOQUEADAS.includes(x.status));
  if (!marcadas.length) throw new Error("Nada para salvar");
  const cad = await listarCadastrosCom(c);
  const cartao = cad.cartoes.find((k) => k.id === p.cartaoId);
  if (!cartao) throw new Error("Cartão não encontrado");
  const lote = crypto.randomUUID();
  const doArquivo = p.fatura.fechamento && p.fatura.vencimento ? { fechamento: p.fatura.fechamento, vencimento: p.fatura.vencimento } : null;

  const itens: ItemLancamento[] = [];
  for (const x of marcadas) {
    const base = {
      data: x.linha.data,
      categoria_id: x.categoriaId,
      membro_id: x.membroId,
      terceiro_id: x.terceiroId,
      cartao_id: cartao.id,
      descricao: x.linha.descricao,
      origem: "importacao",
      lote_importacao_id: lote,
    };
    if (x.status === "parcelamento_em_andamento" && x.linha.parcela && x.linha.valor > 0) {
      const grupo = crypto.randomUUID();
      for (const pg of gerarParcelas({
        valorTotal: x.linha.valor * x.linha.parcela.total,
        parcelas: x.linha.parcela.total,
        dataCompra: x.linha.data,
        cartao,
        primeiraParcela: x.linha.parcela.atual,
      })) {
        itens.push({
          ...base,
          tipo: "despesa",
          forma: "credito",
          valor: pg.valor,
          mes_competencia: pg.mesCompetencia,
          fatura_fechamento: pg.fatura!.fechamento,
          fatura_vencimento: pg.fatura!.vencimento,
          grupo_parcelas_id: grupo,
          parcela_numero: pg.numero,
          parcelas_total: pg.total,
        });
      }
      continue;
    }
    const f = doArquivo ?? faturaDaCompra(cartao, x.linha.data);
    itens.push({
      ...base,
      tipo: x.linha.valor < 0 ? "ajuste" : "despesa",
      forma: x.linha.valor < 0 ? null : "credito",
      valor: x.linha.valor,
      mes_competencia: indiceMes(x.linha.data),
      fatura_fechamento: f.fechamento,
      fatura_vencimento: f.vencimento,
    });
  }

  const aprender = new Map<string, string>();
  for (const x of marcadas) if (x.categoriaId && x.linha.valor > 0) aprender.set(normalizarDescricao(x.linha.descricao), x.categoriaId);
  // lançamentos e aprendizado numa transação só
  const sts = itens.flatMap((it) => statementsDoLancamento(c, it));
  for (const [desc, cat] of aprender)
    sts.push(sql(c.db, "insert into aprendizado_categoria (id, casa_id, descricao_normalizada, categoria_id) values (?, ?, ?, ?) on conflict (casa_id, descricao_normalizada) do update set categoria_id = excluded.categoria_id",
      novoId(), c.casaId, desc, cat));
  try {
    await c.db.batch(sts);
  } catch {
    throw new Error("Não foi possível salvar a importação");
  }
  return itens.length;
}
