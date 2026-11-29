-- manifest: Módulo de Orçamentos Técnicos, Itens, Planos, Overrides, Ordens de Serviço e Pagamentos de O.S. da Gráfica (mg_orcamentos, mg_ordens_servico e filhas) com vínculo opcional ao CRM e RLS multiempresa.

-- 1. Orçamentos Técnicos
create table if not exists public.mg_orcamentos (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  numero_sequencial integer not null,
  revisao integer not null default 1,
  codigo_exibicao text not null,
  contact_id uuid references public.contacts(id) on delete set null,
  lead_id uuid references public.crm_leads(id) on delete set null,
  conversation_id uuid references public.conversations(id) on delete set null,
  proposal_id uuid references public.crm_proposals(id) on delete set null,
  cliente_nome text not null,
  cliente_telefone text,
  cliente_documento text,
  cliente_email text,
  cliente_snapshot_json jsonb not null default '{}'::jsonb,
  created_by_user_id uuid references auth.users(id) on delete set null,
  vendedor_nome text not null default 'Atendimento Comercial',
  status text not null default 'rascunho', -- 'rascunho' | 'enviado' | 'aprovado' | 'recusado' | 'convertido_os'
  validade_dias integer not null default 30,
  forma_pagamento text not null default 'Pix', -- 'Dinheiro' | 'Pix' | 'CartaoDebito' | 'CartaoCredito' | 'BoletoPJ'
  parcelas_credito integer not null default 1,
  condicao_pagamento_texto text not null default 'PIX (50% sinal + 50% na entrega)',
  impostos_pct numeric(6,2) not null default 14.70,
  margem_lucro_pct numeric(6,2) not null default 35.00,
  taxa_pagamento_pct numeric(6,2) not null default 0.00,
  total_manual_override numeric(12,2),
  custo_total numeric(12,2) not null default 0.00,
  valor_total numeric(12,2) not null default 0.00,
  lucro_liquido numeric(12,2) not null default 0.00,
  enviado_whatsapp_em timestamptz,
  observacoes_comerciais text,
  instrucoes_tecnicas_internas text,
  payload_json jsonb not null default '{}'::jsonb,
  ativo boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (organization_id, numero_sequencial, revisao)
);

create index if not exists idx_mg_orcamentos_org_status on public.mg_orcamentos(organization_id, status, ativo, updated_at desc);
create index if not exists idx_mg_orcamentos_contact on public.mg_orcamentos(organization_id, contact_id);
create index if not exists idx_mg_orcamentos_lead on public.mg_orcamentos(organization_id, lead_id);
create index if not exists idx_mg_orcamentos_proposal on public.mg_orcamentos(organization_id, proposal_id);

alter table public.mg_orcamentos enable row level security;

drop policy if exists tenant_isolation_mg_orcamentos_all on public.mg_orcamentos;
create policy tenant_isolation_mg_orcamentos_all on public.mg_orcamentos
  for all to authenticated
  using (organization_id in (select public.fn_user_org_ids()))
  with check (organization_id in (select public.fn_user_org_ids()));

revoke all on table public.mg_orcamentos from public, anon;
grant select, insert, update, delete on table public.mg_orcamentos to authenticated;
grant all on table public.mg_orcamentos to service_role;

-- 2. Itens do Orçamento
create table if not exists public.mg_orcamento_itens (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  orcamento_id uuid not null references public.mg_orcamentos(id) on delete cascade,
  ordem integer not null default 1,
  catalog_product_id uuid references public.catalog_products(id) on delete set null,
  titulo_servico text not null,
  quantidade numeric(12,3) not null default 1,
  unidade_comercial text not null default 'Un',
  prazo_dias_uteis integer not null default 4,
  sangria_mm numeric(6,2) not null default 3.00,
  trava_fibra boolean not null default false,
  custo_total numeric(12,2) not null default 0.00,
  valor_total numeric(12,2) not null default 0.00,
  dados_json jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);

create index if not exists idx_mg_orcamento_itens_orcamento on public.mg_orcamento_itens(orcamento_id, ordem);
create index if not exists idx_mg_orcamento_itens_org on public.mg_orcamento_itens(organization_id);

alter table public.mg_orcamento_itens enable row level security;

drop policy if exists tenant_isolation_mg_orcamento_itens_all on public.mg_orcamento_itens;
create policy tenant_isolation_mg_orcamento_itens_all on public.mg_orcamento_itens
  for all to authenticated
  using (organization_id in (select public.fn_user_org_ids()))
  with check (organization_id in (select public.fn_user_org_ids()));

revoke all on table public.mg_orcamento_itens from public, anon;
grant select, insert, update, delete on table public.mg_orcamento_itens to authenticated;
grant all on table public.mg_orcamento_itens to service_role;

-- 3. Planos Técnicos por Item
create table if not exists public.mg_orcamento_planos (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  orcamento_item_id uuid not null references public.mg_orcamento_itens(id) on delete cascade,
  ordem integer not null default 1,
  nome text not null,
  substrato_id uuid references public.mg_substratos(id) on delete set null,
  maquina_id uuid references public.mg_maquinas(id) on delete set null,
  largura_cm numeric(10,2) not null default 21.00,
  altura_cm numeric(10,2) not null default 29.70,
  paginas_ou_vias integer not null default 1,
  cores text not null default '4x4',
  densidade text not null default 'Media',
  nesting_modo text not null default 'auto',
  dados_json jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);

create index if not exists idx_mg_orcamento_planos_item on public.mg_orcamento_planos(orcamento_item_id, ordem);
create index if not exists idx_mg_orcamento_planos_org on public.mg_orcamento_planos(organization_id);

alter table public.mg_orcamento_planos enable row level security;

drop policy if exists tenant_isolation_mg_orcamento_planos_all on public.mg_orcamento_planos;
create policy tenant_isolation_mg_orcamento_planos_all on public.mg_orcamento_planos
  for all to authenticated
  using (organization_id in (select public.fn_user_org_ids()))
  with check (organization_id in (select public.fn_user_org_ids()));

revoke all on table public.mg_orcamento_planos from public, anon;
grant select, insert, update, delete on table public.mg_orcamento_planos to authenticated;
grant all on table public.mg_orcamento_planos to service_role;

-- 4. Overrides Manuais do Orçamento
create table if not exists public.mg_orcamento_overrides (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  orcamento_id uuid not null references public.mg_orcamentos(id) on delete cascade,
  escopo text not null,
  campo text not null,
  valor_automatico text not null,
  valor_manual text not null,
  created_at timestamptz not null default now()
);

create index if not exists idx_mg_orcamento_overrides_orcamento on public.mg_orcamento_overrides(orcamento_id);
create index if not exists idx_mg_orcamento_overrides_org on public.mg_orcamento_overrides(organization_id);

alter table public.mg_orcamento_overrides enable row level security;

drop policy if exists tenant_isolation_mg_orcamento_overrides_all on public.mg_orcamento_overrides;
create policy tenant_isolation_mg_orcamento_overrides_all on public.mg_orcamento_overrides
  for all to authenticated
  using (organization_id in (select public.fn_user_org_ids()))
  with check (organization_id in (select public.fn_user_org_ids()));

revoke all on table public.mg_orcamento_overrides from public, anon;
grant select, insert, update, delete on table public.mg_orcamento_overrides to authenticated;
grant all on table public.mg_orcamento_overrides to service_role;

-- 5. Ordens de Serviço (Produção / Kanban PCP)
create table if not exists public.mg_ordens_servico (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  numero_sequencial integer not null,
  codigo_exibicao text not null,
  orcamento_id uuid references public.mg_orcamentos(id) on delete set null,
  orcamento_codigo text,
  orcamento_item_id text,
  lead_id uuid references public.crm_leads(id) on delete set null,
  contact_id uuid references public.contacts(id) on delete set null,
  cliente_snapshot_json jsonb not null default '{}'::jsonb,
  vendedor_nome text not null default 'Atendimento Comercial',
  titulo_servico text not null,
  tipo_orcamento_nome text not null default 'Produção Gráfica',
  quantidade numeric(12,3) not null default 1,
  unidade_comercial text not null default 'Un',
  prazo_entrega timestamptz not null default (now() + interval '4 days'),
  modalidade_entrega text not null default 'Retirada no Balcão',
  local_entrega text,
  etapa_kanban text not null default 'aguardando_arte',
  status_arte text not null default 'pendente',
  bloquear_producao_sem_sinal boolean not null default false,
  alerta_negocio_perdido boolean not null default false,
  estoque_baixado_em timestamptz,
  condicao_pagamento text not null default 'sinal_50_50',
  condicao_pagamento_texto text not null default 'PIX (50% sinal + 50% entrega)',
  forma_pagamento_prevista text not null default 'Pix',
  valor_total numeric(12,2) not null default 0.00,
  valor_entrada_previsto numeric(12,2) not null default 0.00,
  instrucoes_tecnicas text,
  checklist_json jsonb not null default '[]'::jsonb,
  snapshot_producao_json jsonb not null default '{}'::jsonb,
  ordem_coluna integer not null default 0,
  ativo boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (organization_id, numero_sequencial)
);

create index if not exists idx_mg_ordens_servico_kanban on public.mg_ordens_servico(organization_id, etapa_kanban, ativo, prazo_entrega);
create index if not exists idx_mg_ordens_servico_orcamento on public.mg_ordens_servico(organization_id, orcamento_id);
create index if not exists idx_mg_ordens_servico_lead on public.mg_ordens_servico(organization_id, lead_id);

alter table public.mg_ordens_servico enable row level security;

drop policy if exists tenant_isolation_mg_ordens_servico_all on public.mg_ordens_servico;
create policy tenant_isolation_mg_ordens_servico_all on public.mg_ordens_servico
  for all to authenticated
  using (organization_id in (select public.fn_user_org_ids()))
  with check (organization_id in (select public.fn_user_org_ids()));

revoke all on table public.mg_ordens_servico from public, anon;
grant select, insert, update, delete on table public.mg_ordens_servico to authenticated;
grant all on table public.mg_ordens_servico to service_role;

-- 6. Pagamentos da Ordem de Serviço
create table if not exists public.mg_os_pagamentos (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  os_id uuid not null references public.mg_ordens_servico(id) on delete cascade,
  ordem integer not null default 1,
  descricao text not null,
  forma_pagamento text not null default 'Pix',
  parcelas integer not null default 1,
  valor_bruto numeric(12,2) not null default 0.00,
  taxa_pct numeric(6,2) not null default 0.00,
  taxa_repassada boolean not null default false,
  valor_liquido numeric(12,2) not null default 0.00,
  status text not null default 'pendente',
  data_vencimento date,
  pago_em timestamptz,
  observacao text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_mg_os_pagamentos_os on public.mg_os_pagamentos(os_id, ordem);
create index if not exists idx_mg_os_pagamentos_org on public.mg_os_pagamentos(organization_id);

alter table public.mg_os_pagamentos enable row level security;

drop policy if exists tenant_isolation_mg_os_pagamentos_all on public.mg_os_pagamentos;
create policy tenant_isolation_mg_os_pagamentos_all on public.mg_os_pagamentos
  for all to authenticated
  using (organization_id in (select public.fn_user_org_ids()))
  with check (organization_id in (select public.fn_user_org_ids()));

revoke all on table public.mg_os_pagamentos from public, anon;
grant select, insert, update, delete on table public.mg_os_pagamentos to authenticated;
grant all on table public.mg_os_pagamentos to service_role;

notify pgrst, 'reload schema';
