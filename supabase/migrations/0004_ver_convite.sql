-- Mostra o nome da casa de um convite ainda não usado (quem abre o link ainda não é membro).
create function public.ver_convite(token text) returns table (casa_nome text, email text)
language sql stable security definer set search_path = '' as $$
  select c.nome, v.email from public.convites v join public.casas c on c.id = v.casa_id
  where v.token = ver_convite.token and v.usado_em is null
$$;
revoke execute on function public.ver_convite(text) from public, anon;
grant execute on function public.ver_convite(text) to authenticated;
