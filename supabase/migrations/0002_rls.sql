-- Casa do usuário logado. security definer para poder ler membros sem recursão de RLS.
create function public.minha_casa() returns uuid
language sql stable security definer set search_path = '' as $$
  select casa_id from public.membros where usuario_id = auth.uid()
$$;
revoke execute on function public.minha_casa() from public, anon;
grant execute on function public.minha_casa() to authenticated;

alter table public.casas enable row level security;
create policy casa_do_membro on public.casas for all to authenticated
  using (id = public.minha_casa()) with check (id = public.minha_casa());

do $$
declare t text;
begin
  foreach t in array array['membros','convites','contas','cartoes','categorias','terceiros','faturas',
    'recorrencias','dividas','lancamentos','limites','objetivos','aprendizado_categoria'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format(
      'create policy da_minha_casa on public.%I for all to authenticated
         using (casa_id = public.minha_casa()) with check (casa_id = public.minha_casa())', t);
  end loop;
end $$;

-- Acesso explícito: só usuários autenticados, nunca anônimos.
revoke all on all tables in schema public from anon;
grant select, insert, update, delete on all tables in schema public to authenticated;
