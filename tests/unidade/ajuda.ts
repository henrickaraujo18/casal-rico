import { indiceMes } from "@/dominio/datas";
import type { Lancamento } from "@/dominio/tipos";

let seq = 0;
/** Monta um lançamento de teste; mesCompetencia vem da data se não for dado. */
export function lanc(p: Partial<Lancamento>): Lancamento {
  const data = p.data ?? "2026-12-10";
  return {
    id: `l${++seq}`,
    tipo: "despesa",
    valor: 1000,
    data,
    mesCompetencia: indiceMes(data),
    forma: "pix",
    categoria: "Mercado",
    membroId: "ana",
    terceiroId: null,
    contaId: null,
    contaDestinoId: null,
    cartaoId: null,
    faturaId: null,
    vencimento: null,
    parcela: null,
    descricao: "",
    dividaId: null,
    recorrenciaId: null,
    ...p,
  };
}
