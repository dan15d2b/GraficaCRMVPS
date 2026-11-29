-- manifest: Módulo de Fornecedores, Estoque de Insumos e Retalhos, Compras, Movimentações, Financeiro Único e Documentos Fiscais/Cobranças da Gráfica com RLS multiempresa.

-- 1. Fornecedores
create table if not exists public.mg_fornecedores (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  tipo_pessoa text not null default 'PJ',
  nome_razao text not null,
  nome_fantasia text,
  cpf_cnpj text,
  inscricao_estadual text,
  categoria_principal text not null default 'papel',
  contato_nome text,
  telefone_whatsapp text not null default '',
  email text,
  endereco_completo text,
  prazo_pagamento_padrao text default '30 dias',
  observacoes text,
  ativo boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_mg_fornecedores_org on public.mg_fornecedores(organization_id, ativo, nome_razao);

alter table public.mg_fornecedores enable row level security;

drop policy if exists tenant_isolation_mg_fornecedores_all on public.mg_fornecedores;
create policy tenant_isolation_mg_fornecedores_all on public.mg_fornecedores
  for all to authenticated
  using (organization_id in (select public.fn_user_org_ids()))
  with check (organization_id in (select public.fn_user_org_ids()));

revoke all on table public.mg_fornecedores from public, anon;
grant select, insert, update, delete on table public.mg_fornecedores to authenticated;
grant all on table public.mg_fornecedores to service_role;

-- 2. Insumos de Estoque
create table if not exists public.mg_insumos_estoque (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  codigo text not null,
  nome text not null,
  categoria text not null default 'insumo_geral',
  unidade text not null default 'un',
  estoque_atual numeric(12,3) not null default 0,
  estoque_minimo numeric(12,3) not null default 0,
  custo_unitario numeric(12,4) not null default 0,
  fornecedor_padrao_id uuid references public.mg_fornecedores(id) on delete set null,
  origem_importacao text,
  ativo boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_mg_insumos_estoque_org on public.mg_insumos_estoque(organization_id, ativo, nome);

alter table public.mg_insumos_estoque enable row level security;

drop policy if exists tenant_isolation_mg_insumos_estoque_all on public.mg_insumos_estoque;
create policy tenant_isolation_mg_insumos_estoque_all on public.mg_insumos_estoque
  for all to authenticated
  using (organization_id in (select public.fn_user_org_ids()))
  with check (organization_id in (select public.fn_user_org_ids()));

revoke all on table public.mg_insumos_estoque from public, anon;
grant select, insert, update, delete on table public.mg_insumos_estoque to authenticated;
grant all on table public.mg_insumos_estoque to service_role;

-- 3. Retalhos de Estoque
create table if not exists public.mg_retalhos_estoque (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  substrato_id uuid references public.mg_substratos(id) on delete set null,
  os_origem_id uuid references public.mg_ordens_servico(id) on delete set null,
  codigo_etiqueta text not null,
  nome_material text not null,
  formato_tipo text not null default 'chapa', -- 'folha' | 'chapa' | 'bobina' | 'barra'
  largura_cm numeric(10,2) not null default 0,
  altura_cm numeric(10,2) not null default 0,
  comprimento_cm numeric(10,2) not null default 0,
  area_m2 numeric(12,4) not null default 0,
  quantidade integer not null default 1,
  localizacao_fisica text,
  status text not null default 'disponivel', -- 'disponivel' | 'reservado' | 'consumido' | 'descartado'
  observacao text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_mg_retalhos_org_status on public.mg_retalhos_estoque(organization_id, status, formato_tipo);

alter table public.mg_retalhos_estoque enable row level security;

drop policy if exists tenant_isolation_mg_retalhos_estoque_all on public.mg_retalhos_estoque;
create policy tenant_isolation_mg_retalhos_estoque_all on public.mg_retalhos_estoque
  for all to authenticated
  using (organization_id in (select public.fn_user_org_ids()))
  with check (organization_id in (select public.fn_user_org_ids()));

revoke all on table public.mg_retalhos_estoque from public, anon;
grant select, insert, update, delete on table public.mg_retalhos_estoque to authenticated;
grant all on table public.mg_retalhos_estoque to service_role;

-- 4. Pedidos de Compra
create table if not exists public.mg_compras_pedidos (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  numero_pedido text not null,
  fornecedor_id uuid references public.mg_fornecedores(id) on delete set null,
  fornecedor_nome text not null,
  numero_nf text,
  data_emissao date not null default current_date,
  data_entrada date,
  valor_total numeric(12,2) not null default 0.00,
  status text not null default 'recebido', -- 'rascunho' | 'recebido' | 'cancelado'
  atualizou_custo_substrato boolean not null default false,
  gerou_conta_pagar boolean not null default false,
  observacoes text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_mg_compras_pedidos_org on public.mg_compras_pedidos(organization_id, status, data_emissao desc);

alter table public.mg_compras_pedidos enable row level security;

drop policy if exists tenant_isolation_mg_compras_pedidos_all on public.mg_compras_pedidos;
create policy tenant_isolation_mg_compras_pedidos_all on public.mg_compras_pedidos
  for all to authenticated
  using (organization_id in (select public.fn_user_org_ids()))
  with check (organization_id in (select public.fn_user_org_ids()));

revoke all on table public.mg_compras_pedidos from public, anon;
grant select, insert, update, delete on table public.mg_compras_pedidos to authenticated;
grant all on table public.mg_compras_pedidos to service_role;

-- 5. Itens do Pedido de Compra
create table if not exists public.mg_compras_itens (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  compra_id uuid not null references public.mg_compras_pedidos(id) on delete cascade,
  entidade_tipo text not null default 'substrato', -- 'substrato' | 'insumo'
  entidade_id uuid,
  variation_id text,
  descricao text not null,
  unidade text not null default 'un',
  quantidade numeric(12,3) not null default 1,
  custo_unitario numeric(12,4) not null default 0,
  subtotal numeric(12,2) not null default 0
);

create index if not exists idx_mg_compras_itens_compra on public.mg_compras_itens(compra_id);
create index if not exists idx_mg_compras_itens_org on public.mg_compras_itens(organization_id);

alter table public.mg_compras_itens enable row level security;

drop policy if exists tenant_isolation_mg_compras_itens_all on public.mg_compras_itens;
create policy tenant_isolation_mg_compras_itens_all on public.mg_compras_itens
  for all to authenticated
  using (organization_id in (select public.fn_user_org_ids()))
  with check (organization_id in (select public.fn_user_org_ids()));

revoke all on table public.mg_compras_itens from public, anon;
grant select, insert, update, delete on table public.mg_compras_itens to authenticated;
grant all on table public.mg_compras_itens to service_role;

-- 6. Movimentações de Estoque
create table if not exists public.mg_estoque_movimentacoes (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  entidade_tipo text not null, -- 'substrato' | 'insumo' | 'retalho'
  entidade_id uuid not null,
  variation_id text,
  item_nome text not null,
  tipo text not null, -- 'entrada_compra' | 'baixa_os' | 'ajuste_manual' | 'geracao_retalho' | 'uso_retalho'
  quantidade numeric(12,3) not null,
  custo_unitario numeric(12,4) not null default 0,
  os_id uuid references public.mg_ordens_servico(id) on delete set null,
  compra_id uuid references public.mg_compras_pedidos(id) on delete set null,
  observacao text,
  usuario_nome text default 'Sistema',
  created_at timestamptz not null default now()
);

create index if not exists idx_mg_estoque_mov_org on public.mg_estoque_movimentacoes(organization_id, created_at desc);

alter table public.mg_estoque_movimentacoes enable row level security;

drop policy if exists tenant_isolation_mg_estoque_movimentacoes_all on public.mg_estoque_movimentacoes;
create policy tenant_isolation_mg_estoque_movimentacoes_all on public.mg_estoque_movimentacoes
  for all to authenticated
  using (organization_id in (select public.fn_user_org_ids()))
  with check (organization_id in (select public.fn_user_org_ids()));

revoke all on table public.mg_estoque_movimentacoes from public, anon;
grant select, insert, update, delete on table public.mg_estoque_movimentacoes to authenticated;
grant all on table public.mg_estoque_movimentacoes to service_role;

-- 7. Financeiro Único da Gráfica
create table if not exists public.mg_financeiro_lancamentos (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  tipo text not null, -- 'receber' | 'pagar'
  origem text not null default 'manual', -- 'os_pagamento' | 'compra' | 'rkw_despesa' | 'boleto_pdf' | 'manual'
  os_id uuid references public.mg_ordens_servico(id) on delete set null,
  os_pagamento_id uuid references public.mg_os_pagamentos(id) on delete set null,
  compra_id uuid references public.mg_compras_pedidos(id) on delete set null,
  rkw_despesa_id uuid references public.mg_rkw_despesas_mensais(id) on delete set null,
  competencia_mes text,
  fornecedor_id uuid references public.mg_fornecedores(id) on delete set null,
  contact_id uuid references public.contacts(id) on delete set null,
  company_id uuid references public.companies(id) on delete set null,
  entidade_nome text,
  entidade_cnpj text,
  descricao text not null,
  categoria text not null default 'Operacional',
  forma_pagamento text not null default 'Boleto',
  valor_bruto numeric(12,2) not null default 0.00,
  taxa_pct numeric(6,2) not null default 0.00,
  valor_liquido numeric(12,2) not null default 0.00,
  data_emissao date not null default current_date,
  data_vencimento date not null default current_date,
  pago_em timestamptz,
  status text not null default 'pendente', -- 'pendente' | 'pago' | 'cancelado'
  linha_digitavel text,
  codigo_barras text,
  banco_nome text,
  pdf_nome_arquivo text,
  pdf_base64 text,
  observacoes text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_mg_fin_lanc_org on public.mg_financeiro_lancamentos(organization_id, tipo, status, data_vencimento);

alter table public.mg_financeiro_lancamentos enable row level security;

drop policy if exists tenant_isolation_mg_financeiro_lancamentos_all on public.mg_financeiro_lancamentos;
create policy tenant_isolation_mg_financeiro_lancamentos_all on public.mg_financeiro_lancamentos
  for all to authenticated
  using (organization_id in (select public.fn_user_org_ids()))
  with check (organization_id in (select public.fn_user_org_ids()));

revoke all on table public.mg_financeiro_lancamentos from public, anon;
grant select, insert, update, delete on table public.mg_financeiro_lancamentos to authenticated;
grant all on table public.mg_financeiro_lancamentos to service_role;

-- 8. Documentos Fiscais e Cobranças (NF-e / NFS-e / Boleto / Pix)
create table if not exists public.mg_documentos_fiscais (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  tipo_documento text not null, -- 'nfe' | 'nfse' | 'boleto'
  os_id uuid references public.mg_ordens_servico(id) on delete set null,
  os_codigo text,
  financeiro_lancamento_id uuid references public.mg_financeiro_lancamentos(id) on delete set null,
  contact_id uuid references public.contacts(id) on delete set null,
  company_id uuid references public.companies(id) on delete set null,
  cliente_nome text not null,
  cliente_documento text,
  provedor text not null,
  ambiente text not null default 'homologacao',
  numero integer not null default 1,
  serie text not null default '1',
  chave_acesso text,
  protocolo text,
  linha_digitavel text,
  codigo_barras text,
  pix_copia_cola text,
  valor_total numeric(12,2) not null default 0.00,
  data_vencimento date,
  ncm text,
  cfop text,
  codigo_servico text,
  descricao_itens text,
  status text not null default 'homologacao_emitida', -- 'homologacao_emitida' | 'autorizada' | 'processando' | 'rejeitada' | 'cancelada'
  xml_conteudo text,
  mensagem_retorno text,
  emitido_por text default 'Sistema',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_mg_doc_fiscal_os on public.mg_documentos_fiscais(organization_id, os_id, tipo_documento);
create index if not exists idx_mg_doc_fiscal_fin on public.mg_documentos_fiscais(organization_id, financeiro_lancamento_id);

alter table public.mg_documentos_fiscais enable row level security;

drop policy if exists tenant_isolation_mg_documentos_fiscais_all on public.mg_documentos_fiscais;
create policy tenant_isolation_mg_documentos_fiscais_all on public.mg_documentos_fiscais
  for all to authenticated
  using (organization_id in (select public.fn_user_org_ids()))
  with check (organization_id in (select public.fn_user_org_ids()));

revoke all on table public.mg_documentos_fiscais from public, anon;
grant select, insert, update, delete on table public.mg_documentos_fiscais to authenticated;
grant all on table public.mg_documentos_fiscais to service_role;

notify pgrst, 'reload schema';
