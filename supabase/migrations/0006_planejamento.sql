-- Gera os lançamentos de uma recorrência só se ninguém gerou antes (trava otimista em
-- ultimo_mes_gerado): duas abas abertas ao mesmo tempo não duplicam lançamentos.
create function public.gerar_recorrencia(rec uuid, esperado int, novo int, itens jsonb) returns int
language plpgsql security invoker set search_path = '' as $$
begin
  update public.recorrencias set ultimo_mes_gerado = novo
   where id = rec and casa_id = public.minha_casa() and ultimo_mes_gerado is not distinct from esperado;
  if not found then
    return 0;
  end if;
  return public.inserir_lancamentos(itens);
end $$;
revoke execute on function public.gerar_recorrencia(uuid, int, int, jsonb) from public, anon;
grant execute on function public.gerar_recorrencia(uuid, int, int, jsonb) to authenticated;

-- Paga uma parcela da dívida: despesa na categoria "Dívidas" saindo da conta e saldo devedor
-- reduzido, na mesma transação. Paga no máximo o que ainda se deve.
create function public.pagar_parcela_divida(divida uuid, conta uuid, membro uuid, dia date) returns bigint
language plpgsql security invoker set search_path = '' as $$
declare
  d record;
  cat uuid;
  v bigint;
begin
  select id, nome, parcela, saldo_devedor into d from public.dividas
   where id = divida and casa_id = public.minha_casa() for update;
  if not found then
    raise exception 'Dívida não encontrada';
  end if;
  v := least(d.parcela, d.saldo_devedor);
  if v <= 0 then
    raise exception 'Nada a pagar';
  end if;
  select id into cat from public.categorias
   where casa_id = public.minha_casa() and nome = 'Dívidas' and tipo = 'despesa' limit 1;
  insert into public.lancamentos (casa_id, tipo, valor, data, mes_competencia, forma, categoria_id, membro_id, conta_id, descricao, divida_id)
  values (public.minha_casa(), 'despesa', v, dia,
          (extract(year from dia)::int * 12 + extract(month from dia)::int - 1),
          'pix', cat, membro, conta, 'Parcela ' || d.nome, d.id);
  update public.dividas set saldo_devedor = saldo_devedor - v where id = d.id;
  return v;
end $$;
revoke execute on function public.pagar_parcela_divida(uuid, uuid, uuid, date) from public, anon;
grant execute on function public.pagar_parcela_divida(uuid, uuid, uuid, date) to authenticated;
