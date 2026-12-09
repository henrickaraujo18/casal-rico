-- Esquema do Finanças do Casal. Valores em centavos (bigint); datas sem hora (date).
-- Referências entre tabelas usam (casa_id, id) para impedir ligar dados de casas diferentes.

create table public.casas (
  id uuid primary key default gen_random_uuid(),
  nome text not null,
  criado_em timestamptz not null default now()
);

create table public.membros (
  id uuid primary key default gen_random_uuid(),
  casa_id uuid not null references public.casas(id) on delete cascade,
  usuario_id uuid not null unique references auth.users(id) on delete cascade,
  nome text not null,
  criado_em timestamptz not null default now(),
  unique (casa_id, id)
);

create table public.convites (
  id uuid primary key default gen_random_uuid(),
  casa_id uuid not null references public.casas(id) on delete cascade,
  email text not null,
  token text not null unique default encode(gen_random_bytes(18), 'hex'),
  usado_em timestamptz,
  criado_em timestamptz not null default now()
);

create table public.contas (
  id uuid primary key default gen_random_uuid(),
  casa_id uuid not null references public.casas(id) on delete cascade,
  nome text not null,
  tipo text not null check (tipo in ('dinheiro', 'corrente', 'poupanca')),
  dono_membro_id uuid,
  saldo_inicial bigint not null default 0,
  principal boolean not null default false,
  criado_em timestamptz not null default now(),
  unique (casa_id, id),
  foreign key (casa_id, dono_membro_id) references public.membros(casa_id, id) on delete set null (dono_membro_id)
);

create table public.cartoes (
  id uuid primary key default gen_random_uuid(),
  casa_id uuid not null references public.casas(id) on delete cascade,
  nome text not null,
  dono_membro_id uuid,
  limite bigint not null default 0 check (limite >= 0),
  dia_fechamento int not null check (dia_fechamento between 1 and 31),
  dia_vencimento int not null check (dia_vencimento between 1 and 31),
  conta_pagadora_id uuid,
  cor text not null default '#8a05be',
  criado_em timestamptz not null default now(),
  unique (casa_id, id),
  foreign key (casa_id, dono_membro_id) references public.membros(casa_id, id) on delete set null (dono_membro_id),
  foreign key (casa_id, conta_pagadora_id) references public.contas(casa_id, id) on delete set null (conta_pagadora_id)
);

create table public.categorias (
  id uuid primary key default gen_random_uuid(),
  casa_id uuid not null references public.casas(id) on delete cascade,
  nome text not null,
  tipo text not null check (tipo in ('despesa', 'receita')),
  cor text not null default '#64748b',
  criado_em timestamptz not null default now(),
  unique (casa_id, nome, tipo),
  unique (casa_id, id)
);

create table public.terceiros (
  id uuid primary key default gen_random_uuid(),
  casa_id uuid not null references public.casas(id) on delete cascade,
  nome text not null,
  criado_em timestamptz not null default now(),
  unique (casa_id, nome),
  unique (casa_id, id)
);

create table public.faturas (
  id uuid primary key default gen_random_uuid(),
  casa_id uuid not null references public.casas(id) on delete cascade,
  cartao_id uuid not null,
  fechamento date not null,
  vencimento date not null,
  status text not null default 'aberta' check (status in ('aberta', 'fechada', 'paga')),
  criado_em timestamptz not null default now(),
  unique (cartao_id, fechamento),
  unique (casa_id, id),
  foreign key (casa_id, cartao_id) references public.cartoes(casa_id, id) on delete cascade
);

create table public.recorrencias (
  id uuid primary key default gen_random_uuid(),
  casa_id uuid not null references public.casas(id) on delete cascade,
  modelo jsonb not null,
  dia int not null check (dia between 1 and 31),
  ativa boolean not null default true,
  ultimo_mes_gerado int,
  criado_em timestamptz not null default now(),
  unique (casa_id, id)
);

create table public.dividas (
  id uuid primary key default gen_random_uuid(),
  casa_id uuid not null references public.casas(id) on delete cascade,
  nome text not null,
  saldo_devedor bigint not null default 0,
  parcela bigint not null default 0,
  data_final date,
  criado_em timestamptz not null default now(),
  unique (casa_id, id)
);

create table public.lancamentos (
  id uuid primary key default gen_random_uuid(),
  casa_id uuid not null references public.casas(id) on delete cascade,
  tipo text not null check (tipo in ('despesa', 'receita', 'transferencia', 'ajuste', 'recebimento_terceiro')),
  valor bigint not null,
  data date not null,
  mes_competencia int not null,
  forma text check (forma in ('dinheiro', 'pix', 'debito', 'credito')),
  categoria_id uuid,
  membro_id uuid not null,
  terceiro_id uuid,
  conta_id uuid,
  conta_destino_id uuid,
  cartao_id uuid,
  fatura_id uuid,
  grupo_parcelas_id uuid,
  parcela_numero int,
  parcelas_total int,
  descricao text not null default '',
  recorrencia_id uuid,
  divida_id uuid,
  origem text not null default 'manual' check (origem in ('manual', 'importacao', 'recorrencia')),
  lote_importacao_id uuid,
  criado_em timestamptz not null default now(),
  check ((tipo = 'ajuste' and valor <> 0) or valor > 0),
  check (parcela_numero is null or (parcela_numero between 1 and parcelas_total)),
  foreign key (casa_id, categoria_id) references public.categorias(casa_id, id) on delete set null (categoria_id),
  foreign key (casa_id, membro_id) references public.membros(casa_id, id),
  foreign key (casa_id, terceiro_id) references public.terceiros(casa_id, id) on delete set null (terceiro_id),
  foreign key (casa_id, conta_id) references public.contas(casa_id, id) on delete set null (conta_id),
  foreign key (casa_id, conta_destino_id) references public.contas(casa_id, id) on delete set null (conta_destino_id),
  foreign key (casa_id, cartao_id) references public.cartoes(casa_id, id) on delete set null (cartao_id),
  foreign key (casa_id, fatura_id) references public.faturas(casa_id, id) on delete set null (fatura_id),
  foreign key (casa_id, recorrencia_id) references public.recorrencias(casa_id, id) on delete set null (recorrencia_id),
  foreign key (casa_id, divida_id) references public.dividas(casa_id, id) on delete set null (divida_id)
);
create index lancamentos_casa_mes on public.lancamentos (casa_id, mes_competencia);
create index lancamentos_casa_data on public.lancamentos (casa_id, data);
create index lancamentos_grupo on public.lancamentos (grupo_parcelas_id);
create index lancamentos_fatura on public.lancamentos (fatura_id);

create table public.limites (
  id uuid primary key default gen_random_uuid(),
  casa_id uuid not null references public.casas(id) on delete cascade,
  categoria_id uuid not null unique,
  valor bigint not null check (valor > 0),
  criado_em timestamptz not null default now(),
  foreign key (casa_id, categoria_id) references public.categorias(casa_id, id) on delete cascade
);

create table public.objetivos (
  id uuid primary key default gen_random_uuid(),
  casa_id uuid not null references public.casas(id) on delete cascade,
  nome text not null,
  valor_alvo bigint not null check (valor_alvo > 0),
  prazo date,
  conta_id uuid,
  aportes bigint not null default 0,
  criado_em timestamptz not null default now(),
  foreign key (casa_id, conta_id) references public.contas(casa_id, id) on delete set null (conta_id)
);

create table public.aprendizado_categoria (
  id uuid primary key default gen_random_uuid(),
  casa_id uuid not null references public.casas(id) on delete cascade,
  descricao_normalizada text not null,
  categoria_id uuid not null,
  criado_em timestamptz not null default now(),
  unique (casa_id, descricao_normalizada),
  foreign key (casa_id, categoria_id) references public.categorias(casa_id, id) on delete cascade
);
