import type { BrowserContext } from "@playwright/test";
import { admin, apagarSessao, entrarComo, type Sessao } from "./ajuda";
import { hojeSP, indiceMes, dataNoMes } from "../../src/dominio/datas";
import { gerarParcelas, type CartaoRegra } from "../../src/dominio/fatura";

/** Casa com 2 membros e 6 meses de dados parecidos com os do protótipo. Mês atual: Mercado estoura o limite. */
export async function semear(context: BrowserContext) {
  const sessao = await entrarComo(context, { nome: "Henrique" });
  const casa = sessao.casaId!;
  const ana = (await admin.from("membros").select("id").eq("casa_id", casa).single()).data!.id;

  const email2 = `e2e-esposa-${crypto.randomUUID().slice(0, 8)}@teste.local`;
  const u2 = (await admin.auth.admin.createUser({ email: email2, password: "senha-de-teste-123", email_confirm: true })).data.user!;
  const esposa = (await admin.from("membros").insert({ casa_id: casa, usuario_id: u2.id, nome: "Esposa" }).select("id").single()).data!.id;

  const cats = Object.fromEntries(((await admin.from("categorias").select("id, nome, tipo").eq("casa_id", casa)).data ?? []).map((c) => [`${c.tipo}:${c.nome}`, c.id]));
  const conta = async (nome: string, dono: string, saldo: number) =>
    (await admin.from("contas").insert({ casa_id: casa, nome, tipo: "corrente", dono_membro_id: dono, saldo_inicial: saldo, principal: true }).select("id").single()).data!.id;
  const contaAna = await conta("Nubank conta", ana, 500000);
  const contaEsposa = await conta("Inter conta", esposa, 300000);
  const cartao = async (nome: string, f: number, v: number, dono: string, cor: string) => {
    const id = (await admin.from("cartoes").insert({ casa_id: casa, nome, dia_fechamento: f, dia_vencimento: v, limite: 1000000, dono_membro_id: dono, cor }).select("id").single()).data!.id;
    return { id, diaFechamento: f, diaVencimento: v } as CartaoRegra;
  };
  const nubank = await cartao("Nubank", 3, 10, ana, "#8a05be");
  await cartao("Inter", 25, 5, esposa, "#ff7a00");
  await admin.from("limites").insert([
    { casa_id: casa, categoria_id: cats["despesa:Mercado"], valor: 120000 },
    { casa_id: casa, categoria_id: cats["despesa:Alimentação fora"], valor: 80000 },
  ]);
  const mae = (await admin.from("terceiros").insert({ casa_id: casa, nome: "Mãe" }).select("id").single()).data!.id;
  await admin.from("objetivos").insert({ casa_id: casa, nome: "Reserva de emergência", valor_alvo: 3000000, aportes: 1500000, prazo: "2027-12-31" });
  await admin.from("dividas").insert({ casa_id: casa, nome: "Financiamento do carro", saldo_devedor: 2000000, parcela: 90000, data_final: "2028-06-30" });

  const hoje = hojeSP();
  const M = indiceMes(hoje);
  const diaHoje = Number(hoje.slice(8, 10));
  const linhas: Record<string, unknown>[] = [];
  const d = (mes: number, dia: number) => dataNoMes(Math.floor(mes / 12), mes % 12, mes === M ? Math.min(dia, diaHoje) : dia);
  const add = (p: Record<string, unknown>) => linhas.push({ casa_id: casa, origem: "manual", descricao: "", ...p });
  const desp = (mes: number, dia: number, valor: number, cat: string, membro: string, forma: string, conta: string | null, descricao: string) =>
    add({ tipo: "despesa", valor, data: d(mes, dia), mes_competencia: mes, forma, categoria_id: cats[`despesa:${cat}`], membro_id: membro, conta_id: conta, descricao });

  for (let mes = M - 5; mes <= M; mes++) {
    add({ tipo: "receita", valor: 700000, data: d(mes, 1), mes_competencia: mes, forma: "pix", categoria_id: cats["receita:Salário"], membro_id: ana, conta_destino_id: contaAna, descricao: "Salário" });
    add({ tipo: "receita", valor: 500000, data: d(mes, 1), mes_competencia: mes, forma: "pix", categoria_id: cats["receita:Salário"], membro_id: esposa, conta_destino_id: contaEsposa, descricao: "Salário" });
    desp(mes, 2, 250000, "Moradia", esposa, "pix", contaEsposa, "Aluguel");
    desp(mes, 3, 9000, "Assinaturas", ana, "debito", contaAna, "Streaming");
    desp(mes, 4, 40000 + (mes % 3) * 5000, "Transporte/Carro", ana, "pix", contaAna, "Combustível");
    if (mes === M) {
      desp(mes, 5, 80000, "Mercado", ana, "pix", contaAna, "Atacadão");
      desp(mes, 6, 50000, "Mercado", esposa, "debito", contaEsposa, "Feira e sacolão");
    } else {
      desp(mes, 5, 95000, "Mercado", ana, "pix", contaAna, "Atacadão");
    }
  }
  // crédito: restaurante e geladeira 3x no mês atual, compra da Mãe
  const credito = async (valor: number, n: number, cat: string, descricao: string, terceiro: string | null) => {
    const data = d(M, 7);
    const ps = gerarParcelas({ valorTotal: valor, parcelas: n, dataCompra: data, cartao: nubank });
    const grupo = n > 1 ? crypto.randomUUID() : null;
    for (const p of ps) {
      const fatura = (await admin.rpc("obter_ou_criar_fatura", { cartao: nubank.id, fechamento: p.fatura!.fechamento, vencimento: p.fatura!.vencimento })).data;
      add({ tipo: "despesa", valor: p.valor, data, mes_competencia: p.mesCompetencia, forma: "credito", categoria_id: cats[`despesa:${cat}`], membro_id: ana, cartao_id: nubank.id, fatura_id: fatura, grupo_parcelas_id: grupo, parcela_numero: n > 1 ? p.numero : null, parcelas_total: n > 1 ? n : null, terceiro_id: terceiro, descricao });
    }
  };
  await credito(50000, 1, "Alimentação fora", "Restaurante", null);
  await credito(300000, 3, "Moradia", "Geladeira", null);
  await credito(13000, 1, "Presentes", "Tênis", mae);

  const r = await admin.from("lancamentos").insert(linhas);
  if (r.error) throw r.error;
  return {
    sessao,
    async limpar() {
      await apagarSessao(sessao as Sessao);
      await admin.auth.admin.deleteUser(u2.id);
    },
  };
}
