-- Finanças do Casal em Cloudflare D1 (SQLite). Valores em centavos (integer); datas 'YYYY-MM-DD' (text).
-- Toda tabela tem casa_id; o app filtra cada consulta pela casa da sessão. Referências entre tabelas
-- usam (casa_id, id): o banco recusa ligar um lançamento a uma conta, cartão etc. de outra casa.
PRAGMA foreign_keys = ON;

CREATE TABLE usuarios (
  id TEXT PRIMARY KEY,
  email TEXT NOT NULL UNIQUE COLLATE NOCASE,
  senha_hash TEXT NOT NULL,
  criado_em TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);

CREATE TABLE sessoes (
  id TEXT PRIMARY KEY, -- sha-256 do token do cookie (o token em si não fica no banco)
  usuario_id TEXT NOT NULL REFERENCES usuarios(id) ON DELETE CASCADE,
  expira_em TEXT NOT NULL,
  criado_em TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);
CREATE INDEX sessoes_usuario ON sessoes (usuario_id);

CREATE TABLE casas (
  id TEXT PRIMARY KEY,
  nome TEXT NOT NULL,
  criado_em TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);

CREATE TABLE membros (
  id TEXT PRIMARY KEY,
  casa_id TEXT NOT NULL REFERENCES casas(id) ON DELETE CASCADE,
  usuario_id TEXT NOT NULL UNIQUE REFERENCES usuarios(id) ON DELETE CASCADE,
  nome TEXT NOT NULL,
  criado_em TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  UNIQUE (casa_id, id)
);

CREATE TABLE convites (
  id TEXT PRIMARY KEY,
  casa_id TEXT NOT NULL REFERENCES casas(id) ON DELETE CASCADE,
  email TEXT NOT NULL COLLATE NOCASE,
  token TEXT NOT NULL UNIQUE,
  usado_em TEXT,
  criado_em TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);

CREATE TABLE contas (
  id TEXT PRIMARY KEY,
  casa_id TEXT NOT NULL REFERENCES casas(id) ON DELETE CASCADE,
  nome TEXT NOT NULL,
  tipo TEXT NOT NULL CHECK (tipo IN ('dinheiro', 'corrente', 'poupanca')),
  dono_membro_id TEXT,
  saldo_inicial INTEGER NOT NULL DEFAULT 0,
  principal INTEGER NOT NULL DEFAULT 0 CHECK (principal IN (0, 1)),
  criado_em TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  UNIQUE (casa_id, id),
  FOREIGN KEY (casa_id, dono_membro_id) REFERENCES membros(casa_id, id)
);

CREATE TABLE cartoes (
  id TEXT PRIMARY KEY,
  casa_id TEXT NOT NULL REFERENCES casas(id) ON DELETE CASCADE,
  nome TEXT NOT NULL,
  dono_membro_id TEXT,
  limite INTEGER NOT NULL DEFAULT 0 CHECK (limite >= 0),
  dia_fechamento INTEGER NOT NULL CHECK (dia_fechamento BETWEEN 1 AND 31),
  dia_vencimento INTEGER NOT NULL CHECK (dia_vencimento BETWEEN 1 AND 31),
  conta_pagadora_id TEXT,
  cor TEXT NOT NULL DEFAULT '#8a05be',
  criado_em TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  UNIQUE (casa_id, id),
  FOREIGN KEY (casa_id, dono_membro_id) REFERENCES membros(casa_id, id),
  FOREIGN KEY (casa_id, conta_pagadora_id) REFERENCES contas(casa_id, id)
);

CREATE TABLE categorias (
  id TEXT PRIMARY KEY,
  casa_id TEXT NOT NULL REFERENCES casas(id) ON DELETE CASCADE,
  nome TEXT NOT NULL,
  tipo TEXT NOT NULL CHECK (tipo IN ('despesa', 'receita')),
  cor TEXT NOT NULL DEFAULT '#64748b',
  criado_em TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  UNIQUE (casa_id, nome, tipo),
  UNIQUE (casa_id, id)
);

CREATE TABLE terceiros (
  id TEXT PRIMARY KEY,
  casa_id TEXT NOT NULL REFERENCES casas(id) ON DELETE CASCADE,
  nome TEXT NOT NULL,
  criado_em TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  UNIQUE (casa_id, nome),
  UNIQUE (casa_id, id)
);

CREATE TABLE faturas (
  id TEXT PRIMARY KEY,
  casa_id TEXT NOT NULL REFERENCES casas(id) ON DELETE CASCADE,
  cartao_id TEXT NOT NULL,
  fechamento TEXT NOT NULL,
  vencimento TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'aberta' CHECK (status IN ('aberta', 'fechada', 'paga')),
  criado_em TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  UNIQUE (cartao_id, fechamento),
  UNIQUE (casa_id, id),
  FOREIGN KEY (casa_id, cartao_id) REFERENCES cartoes(casa_id, id) ON DELETE CASCADE
);

CREATE TABLE recorrencias (
  id TEXT PRIMARY KEY,
  casa_id TEXT NOT NULL REFERENCES casas(id) ON DELETE CASCADE,
  modelo TEXT NOT NULL CHECK (json_valid(modelo)),
  dia INTEGER NOT NULL CHECK (dia BETWEEN 1 AND 31),
  ativa INTEGER NOT NULL DEFAULT 1 CHECK (ativa IN (0, 1)),
  ultimo_mes_gerado INTEGER,
  criado_em TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  UNIQUE (casa_id, id)
);

CREATE TABLE dividas (
  id TEXT PRIMARY KEY,
  casa_id TEXT NOT NULL REFERENCES casas(id) ON DELETE CASCADE,
  nome TEXT NOT NULL,
  saldo_devedor INTEGER NOT NULL DEFAULT 0 CHECK (saldo_devedor >= 0),
  parcela INTEGER NOT NULL DEFAULT 0,
  data_final TEXT,
  criado_em TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  UNIQUE (casa_id, id)
);

CREATE TABLE lancamentos (
  id TEXT PRIMARY KEY,
  casa_id TEXT NOT NULL REFERENCES casas(id) ON DELETE CASCADE,
  tipo TEXT NOT NULL CHECK (tipo IN ('despesa', 'receita', 'transferencia', 'ajuste', 'recebimento_terceiro')),
  valor INTEGER NOT NULL,
  data TEXT NOT NULL,
  mes_competencia INTEGER NOT NULL,
  forma TEXT CHECK (forma IN ('dinheiro', 'pix', 'debito', 'credito')),
  categoria_id TEXT,
  membro_id TEXT NOT NULL,
  terceiro_id TEXT,
  conta_id TEXT,
  conta_destino_id TEXT,
  cartao_id TEXT,
  fatura_id TEXT,
  grupo_parcelas_id TEXT,
  parcela_numero INTEGER,
  parcelas_total INTEGER,
  descricao TEXT NOT NULL DEFAULT '',
  recorrencia_id TEXT REFERENCES recorrencias(id) ON DELETE SET NULL,
  divida_id TEXT,
  origem TEXT NOT NULL DEFAULT 'manual' CHECK (origem IN ('manual', 'importacao', 'recorrencia')),
  lote_importacao_id TEXT,
  criado_em TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  CHECK ((tipo = 'ajuste' AND valor <> 0) OR valor > 0),
  CHECK (parcela_numero IS NULL OR (parcela_numero BETWEEN 1 AND parcelas_total)),
  FOREIGN KEY (casa_id, categoria_id) REFERENCES categorias(casa_id, id),
  FOREIGN KEY (casa_id, membro_id) REFERENCES membros(casa_id, id),
  FOREIGN KEY (casa_id, terceiro_id) REFERENCES terceiros(casa_id, id),
  FOREIGN KEY (casa_id, conta_id) REFERENCES contas(casa_id, id),
  FOREIGN KEY (casa_id, conta_destino_id) REFERENCES contas(casa_id, id),
  FOREIGN KEY (casa_id, cartao_id) REFERENCES cartoes(casa_id, id),
  FOREIGN KEY (casa_id, fatura_id) REFERENCES faturas(casa_id, id),
  FOREIGN KEY (casa_id, divida_id) REFERENCES dividas(casa_id, id)
);
CREATE INDEX lancamentos_casa_mes ON lancamentos (casa_id, mes_competencia);
CREATE INDEX lancamentos_casa_data ON lancamentos (casa_id, data);
CREATE INDEX lancamentos_grupo ON lancamentos (grupo_parcelas_id);
CREATE INDEX lancamentos_fatura ON lancamentos (fatura_id);
-- Uma recorrência gera no máximo um lançamento por data: gerar duas vezes (duas abas) não duplica.
CREATE UNIQUE INDEX lancamentos_recorrencia_data ON lancamentos (recorrencia_id, data) WHERE recorrencia_id IS NOT NULL;

CREATE TABLE limites (
  id TEXT PRIMARY KEY,
  casa_id TEXT NOT NULL REFERENCES casas(id) ON DELETE CASCADE,
  categoria_id TEXT NOT NULL UNIQUE,
  valor INTEGER NOT NULL CHECK (valor > 0),
  criado_em TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  FOREIGN KEY (casa_id, categoria_id) REFERENCES categorias(casa_id, id) ON DELETE CASCADE
);

CREATE TABLE objetivos (
  id TEXT PRIMARY KEY,
  casa_id TEXT NOT NULL REFERENCES casas(id) ON DELETE CASCADE,
  nome TEXT NOT NULL,
  valor_alvo INTEGER NOT NULL CHECK (valor_alvo > 0),
  prazo TEXT,
  conta_id TEXT,
  aportes INTEGER NOT NULL DEFAULT 0,
  criado_em TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  FOREIGN KEY (casa_id, conta_id) REFERENCES contas(casa_id, id)
);

CREATE TABLE aprendizado_categoria (
  id TEXT PRIMARY KEY,
  casa_id TEXT NOT NULL REFERENCES casas(id) ON DELETE CASCADE,
  descricao_normalizada TEXT NOT NULL,
  categoria_id TEXT NOT NULL,
  criado_em TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  UNIQUE (casa_id, descricao_normalizada),
  FOREIGN KEY (casa_id, categoria_id) REFERENCES categorias(casa_id, id) ON DELETE CASCADE
);
