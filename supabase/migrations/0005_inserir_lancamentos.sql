-- Insere vários lançamentos (ex.: todas as parcelas de uma compra) numa única transação.
-- Itens com fatura_fechamento/fatura_vencimento recebem a fatura do cartão (criada se preciso).
-- casa_id vem sempre de minha_casa(); a RLS do usuário continua valendo.
create function public.inserir_lancamentos(itens jsonb) returns int
language plpgsql security invoker set search_path = '' as $$
declare
  it jsonb;
  fat uuid;
  n int := 0;
begin
  for it in select value from jsonb_array_elements(itens) loop
    fat := (it ->> 'fatura_id')::uuid;
    if fat is null and it ? 'fatura_fechamento' then
      fat := public.obter_ou_criar_fatura(
        (it ->> 'cartao_id')::uuid, (it ->> 'fatura_fechamento')::date, (it ->> 'fatura_vencimento')::date);
    end if;
    insert into public.lancamentos (
      casa_id, tipo, valor, data, mes_competencia, forma, categoria_id, membro_id, terceiro_id,
      conta_id, conta_destino_id, cartao_id, fatura_id, grupo_parcelas_id, parcela_numero, parcelas_total,
      descricao, recorrencia_id, divida_id, origem, lote_importacao_id)
    values (
      public.minha_casa(), it ->> 'tipo', (it ->> 'valor')::bigint, (it ->> 'data')::date,
      (it ->> 'mes_competencia')::int, it ->> 'forma', (it ->> 'categoria_id')::uuid, (it ->> 'membro_id')::uuid,
      (it ->> 'terceiro_id')::uuid, (it ->> 'conta_id')::uuid, (it ->> 'conta_destino_id')::uuid,
      (it ->> 'cartao_id')::uuid, fat, (it ->> 'grupo_parcelas_id')::uuid, (it ->> 'parcela_numero')::int,
      (it ->> 'parcelas_total')::int, coalesce(it ->> 'descricao', ''), (it ->> 'recorrencia_id')::uuid,
      (it ->> 'divida_id')::uuid, coalesce(it ->> 'origem', 'manual'), (it ->> 'lote_importacao_id')::uuid);
    n := n + 1;
  end loop;
  return n;
end $$;
revoke execute on function public.inserir_lancamentos(jsonb) from public, anon;
grant execute on function public.inserir_lancamentos(jsonb) to authenticated;
