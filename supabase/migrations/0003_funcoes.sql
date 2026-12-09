-- Cria a Carteira (conta em dinheiro) de um membro.
create function public._criar_carteira(casa uuid, membro uuid) returns void
language sql security definer set search_path = '' as $$
  insert into public.contas (casa_id, nome, tipo, dono_membro_id, saldo_inicial, principal)
  values (casa, 'Carteira', 'dinheiro', membro, 0, false)
$$;
revoke execute on function public._criar_carteira(uuid, uuid) from public, anon, authenticated;

-- Cria a casa do usuário logado, o membro, a Carteira e as categorias padrão (spec, seção 7).
create function public.criar_casa(nome_casa text, nome_membro text) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  casa uuid;
  membro uuid;
begin
  if auth.uid() is null then raise exception 'Faça login para criar a casa'; end if;
  if exists (select 1 from public.membros where usuario_id = auth.uid()) then
    raise exception 'Você já faz parte de uma casa';
  end if;
  insert into public.casas (nome) values (coalesce(nullif(trim(nome_casa), ''), 'Nossa casa')) returning id into casa;
  insert into public.membros (casa_id, usuario_id, nome)
    values (casa, auth.uid(), coalesce(nullif(trim(nome_membro), ''), 'Eu')) returning id into membro;
  perform public._criar_carteira(casa, membro);
  insert into public.categorias (casa_id, nome, tipo, cor)
  select casa, c.nome, c.tipo, c.cor from (values
    ('Moradia', 'despesa', '#6366f1'),
    ('Mercado', 'despesa', '#14b8a6'),
    ('Alimentação fora', 'despesa', '#f97316'),
    ('Transporte/Carro', 'despesa', '#3b82f6'),
    ('Saúde', 'despesa', '#ef4444'),
    ('Educação', 'despesa', '#8b5cf6'),
    ('Lazer', 'despesa', '#ec4899'),
    ('Assinaturas', 'despesa', '#06b6d4'),
    ('Vestuário', 'despesa', '#a855f7'),
    ('Pets', 'despesa', '#84cc16'),
    ('Presentes', 'despesa', '#f43f5e'),
    ('Dívidas', 'despesa', '#b91c1c'),
    ('Juros e tarifas', 'despesa', '#78716c'),
    ('Outros', 'despesa', '#64748b'),
    ('Salário', 'receita', '#22c55e'),
    ('Extra', 'receita', '#10b981'),
    ('Rendimentos', 'receita', '#0ea5e9'),
    ('Outros', 'receita', '#64748b')
  ) as c(nome, tipo, cor);
  return casa;
end $$;
revoke execute on function public.criar_casa(text, text) from public, anon;
grant execute on function public.criar_casa(text, text) to authenticated;

-- Entra na casa de um convite (o e-mail do convite precisa ser o do usuário logado).
create function public.aceitar_convite(token text, nome_membro text) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  c public.convites;
  membro uuid;
begin
  if auth.uid() is null then raise exception 'Faça login para aceitar o convite'; end if;
  if exists (select 1 from public.membros where usuario_id = auth.uid()) then
    raise exception 'Você já faz parte de uma casa';
  end if;
  select * into c from public.convites v where v.token = aceitar_convite.token and v.usado_em is null for update;
  if not found then raise exception 'Convite inválido ou já usado'; end if;
  if lower(c.email) <> lower(coalesce(auth.jwt() ->> 'email', '')) then
    raise exception 'Este convite é para outro e-mail';
  end if;
  update public.convites set usado_em = now() where id = c.id;
  insert into public.membros (casa_id, usuario_id, nome)
    values (c.casa_id, auth.uid(), coalesce(nullif(trim(nome_membro), ''), 'Eu')) returning id into membro;
  perform public._criar_carteira(c.casa_id, membro);
  return c.casa_id;
end $$;
revoke execute on function public.aceitar_convite(text, text) from public, anon;
grant execute on function public.aceitar_convite(text, text) to authenticated;

-- Fatura do cartão que fecha na data dada; cria se ainda não existir. Roda com a RLS do usuário.
create function public.obter_ou_criar_fatura(cartao uuid, fechamento date, vencimento date) returns uuid
language plpgsql security invoker set search_path = '' as $$
#variable_conflict use_column
declare
  casa uuid;
  fatura uuid;
begin
  select casa_id into casa from public.cartoes where id = cartao;
  if casa is null then raise exception 'Cartão não encontrado'; end if;
  insert into public.faturas (casa_id, cartao_id, fechamento, vencimento)
    values (casa, cartao, obter_ou_criar_fatura.fechamento, obter_ou_criar_fatura.vencimento)
    on conflict (cartao_id, fechamento) do nothing;
  select id into fatura from public.faturas f
    where f.cartao_id = cartao and f.fechamento = obter_ou_criar_fatura.fechamento;
  return fatura;
end $$;
revoke execute on function public.obter_ou_criar_fatura(uuid, date, date) from public, anon;
grant execute on function public.obter_ou_criar_fatura(uuid, date, date) to authenticated;
