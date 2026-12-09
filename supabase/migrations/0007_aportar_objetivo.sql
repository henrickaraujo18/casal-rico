-- Aporte num objetivo somado no banco: dois cônjuges guardando ao mesmo tempo não perdem um aporte.
create function public.aportar_objetivo(objetivo uuid, valor bigint) returns bigint
language plpgsql security invoker set search_path = '' as $$
declare
  novo bigint;
begin
  if valor is null or valor <= 0 then
    raise exception 'Valor inválido';
  end if;
  update public.objetivos set aportes = aportes + valor
   where id = objetivo and casa_id = public.minha_casa()
  returning aportes into novo;
  if not found then
    raise exception 'Objetivo não encontrado';
  end if;
  return novo;
end $$;
revoke execute on function public.aportar_objetivo(uuid, bigint) from public, anon;
grant execute on function public.aportar_objetivo(uuid, bigint) to authenticated;
