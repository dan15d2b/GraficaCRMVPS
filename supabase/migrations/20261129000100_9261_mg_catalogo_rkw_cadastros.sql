-- manifest: Schema base da Gráfica (catálogo global de presets, RKW, fórmulas, máquinas, substratos, acabamentos, config financeira e integrações) com RLS multiempresa e colunas fiscais/técnicas em catalog_products, contacts e companies.

-- 1. Catálogo Mestre de Presets (tabela global somente leitura para authenticated)
create table if not exists public.mg_catalogo_presets (
  id uuid primary key default gen_random_uuid(),
  codigo text not null unique,
  entidade text not null check (entidade in ('maquina', 'substrato', 'acabamento', 'produto')),
  categoria text not null,
  nome text not null,
  tags_busca text not null,
  payload_json jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);

create index if not exists idx_mg_catalogo_entidade on public.mg_catalogo_presets(entidade);
create index if not exists idx_mg_catalogo_categoria on public.mg_catalogo_presets(entidade, categoria);
create index if not exists idx_mg_catalogo_nome_lower on public.mg_catalogo_presets(lower(nome));

alter table public.mg_catalogo_presets enable row level security;

drop policy if exists mg_catalogo_presets_read_authenticated on public.mg_catalogo_presets;
create policy mg_catalogo_presets_read_authenticated on public.mg_catalogo_presets
  for select to authenticated
  using (true);

revoke all on table public.mg_catalogo_presets from public, anon;
grant select on table public.mg_catalogo_presets to authenticated;
grant all on table public.mg_catalogo_presets to service_role;

-- 2. Centros de Custo RKW
create table if not exists public.mg_rkw_centros_custo (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  codigo text not null,
  nome text not null,
  tipo_centro text not null default 'produtivo', -- 'produtivo' | 'auxiliar_rateio'
  horas_disponiveis_mes numeric(10,2) not null default 200.00,
  eficiencia_operacional_pct numeric(5,2) not null default 80.00,
  horas_produtivas_mes numeric(10,2) not null default 160.00,
  area_m2 numeric(10,2) not null default 0.00,
  consumo_kwh_instalado numeric(10,2) not null default 0.00,
  numero_funcionarios integer not null default 1,
  peso_rateio_indireto numeric(8,4) not null default 0.0000,
  custo_direto_mensal numeric(12,2) not null default 0.00,
  custo_indireto_rateado numeric(12,2) not null default 0.00,
  custo_hora_rkw_calculado numeric(12,4) not null default 0.0000,
  ativo boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (organization_id, codigo)
);

create index if not exists idx_mg_rkw_cc_org on public.mg_rkw_centros_custo(organization_id, ativo);

alter table public.mg_rkw_centros_custo enable row level security;

drop policy if exists tenant_isolation_mg_rkw_centros_custo_all on public.mg_rkw_centros_custo;
create policy tenant_isolation_mg_rkw_centros_custo_all on public.mg_rkw_centros_custo
  for all to authenticated
  using (organization_id in (select public.fn_user_org_ids()))
  with check (organization_id in (select public.fn_user_org_ids()));

revoke all on table public.mg_rkw_centros_custo from public, anon;
grant select, insert, update, delete on table public.mg_rkw_centros_custo to authenticated;
grant all on table public.mg_rkw_centros_custo to service_role;

-- 3. Despesas Mensais RKW
create table if not exists public.mg_rkw_despesas_mensais (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  centro_custo_id uuid references public.mg_rkw_centros_custo(id) on delete set null,
  categoria text not null,
  descricao text not null,
  valor_mensal numeric(12,2) not null default 0.00,
  criterio_rateio text not null default 'peso_produtivo', -- 'direto_cc' | 'peso_produtivo' | 'area_m2' | 'horas_produtivas' | 'kwh' | 'funcionarios'
  ratear_entre_produtivos boolean not null default true,
  ativo boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_mg_rkw_desp_org on public.mg_rkw_despesas_mensais(organization_id, ativo);

alter table public.mg_rkw_despesas_mensais enable row level security;

drop policy if exists tenant_isolation_mg_rkw_despesas_mensais_all on public.mg_rkw_despesas_mensais;
create policy tenant_isolation_mg_rkw_despesas_mensais_all on public.mg_rkw_despesas_mensais
  for all to authenticated
  using (organization_id in (select public.fn_user_org_ids()))
  with check (organization_id in (select public.fn_user_org_ids()));

revoke all on table public.mg_rkw_despesas_mensais from public, anon;
grant select, insert, update, delete on table public.mg_rkw_despesas_mensais to authenticated;
grant all on table public.mg_rkw_despesas_mensais to service_role;

-- 4. Histórico de Versões RKW
create table if not exists public.mg_rkw_historico_versoes (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  versao_numero integer not null,
  usuario_id uuid references auth.users(id) on delete set null,
  observacao text,
  total_despesas_mensais numeric(12,2) not null,
  total_horas_efetivas numeric(10,2) not null,
  custo_hora_medio_parque numeric(12,4) not null,
  snapshot_json jsonb not null,
  created_at timestamptz not null default now(),
  unique (organization_id, versao_numero)
);

create index if not exists idx_mg_rkw_hist_org on public.mg_rkw_historico_versoes(organization_id, versao_numero desc);

alter table public.mg_rkw_historico_versoes enable row level security;

drop policy if exists tenant_isolation_mg_rkw_historico_versoes_all on public.mg_rkw_historico_versoes;
create policy tenant_isolation_mg_rkw_historico_versoes_all on public.mg_rkw_historico_versoes
  for all to authenticated
  using (organization_id in (select public.fn_user_org_ids()))
  with check (organization_id in (select public.fn_user_org_ids()));

revoke all on table public.mg_rkw_historico_versoes from public, anon;
grant select, insert, update, delete on table public.mg_rkw_historico_versoes to authenticated;
grant all on table public.mg_rkw_historico_versoes to service_role;

-- 5. Fórmulas Configuráveis
create table if not exists public.mg_formulas (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  codigo text not null,
  nome text not null,
  escopo text not null, -- 'substrato' | 'maquina' | 'acabamento' | 'preco'
  expressao text not null,
  variaveis_aceitas_json jsonb not null default '[]'::jsonb,
  versao integer not null default 1,
  descricao text,
  ativo boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (organization_id, codigo)
);

create index if not exists idx_mg_formulas_org on public.mg_formulas(organization_id, escopo, ativo);

alter table public.mg_formulas enable row level security;

drop policy if exists tenant_isolation_mg_formulas_all on public.mg_formulas;
create policy tenant_isolation_mg_formulas_all on public.mg_formulas
  for all to authenticated
  using (organization_id in (select public.fn_user_org_ids()))
  with check (organization_id in (select public.fn_user_org_ids()));

revoke all on table public.mg_formulas from public, anon;
grant select, insert, update, delete on table public.mg_formulas to authenticated;
grant all on table public.mg_formulas to service_role;

-- 6. Máquinas
create table if not exists public.mg_maquinas (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  preset_origem_codigo text,
  rkw_centro_custo_id uuid references public.mg_rkw_centros_custo(id) on delete set null,
  nome text not null,
  fabricante text,
  modelo text,
  categoria text not null,
  tipo_alimentacao text not null, -- 'folha_plana' | 'bobina_rolo' | 'mesa_rigida' | 'corte_cnc'
  formato_max_w_mm numeric(10,2) not null,
  formato_max_h_mm numeric(10,2) not null,
  formato_min_w_mm numeric(10,2) not null default 0,
  formato_min_h_mm numeric(10,2) not null default 0,
  pinca_mm numeric(8,2) not null default 0,
  contrapinca_mm numeric(8,2) not null default 0,
  margem_lateral_mm numeric(8,2) not null default 0,
  kerf_mm numeric(8,2) not null default 0,
  cores_suportadas_json jsonb not null default '[]'::jsonb,
  modos_impressao_json jsonb not null default '[]'::jsonb,
  tempo_acerto_min numeric(8,2) not null default 0,
  perda_acerto_fixa numeric(10,3) not null default 0,
  perda_variavel_pct numeric(6,2) not null default 0,
  velocidade_nominal numeric(12,3) not null,
  unidade_velocidade text not null,
  fator_eficiencia numeric(5,3) not null default 0.850,
  consumo_kwh numeric(8,2) not null default 0,
  valor_equipamento numeric(12,2) not null default 0,
  valor_residual numeric(12,2) not null default 0,
  vida_util_meses integer not null default 60,
  horas_mes_referencia numeric(10,2) not null default 160,
  depreciacao_hora numeric(12,4) not null default 0,
  custo_hora_rkw_manual numeric(12,4),
  custo_hora_rkw_efetivo numeric(12,4) not null default 0,
  custo_insumo_json jsonb not null default '{}'::jsonb,
  parametros_especificos_json jsonb not null default '{}'::jsonb,
  ativo boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_mg_maquinas_org on public.mg_maquinas(organization_id, ativo, categoria);

alter table public.mg_maquinas enable row level security;

drop policy if exists tenant_isolation_mg_maquinas_all on public.mg_maquinas;
create policy tenant_isolation_mg_maquinas_all on public.mg_maquinas
  for all to authenticated
  using (organization_id in (select public.fn_user_org_ids()))
  with check (organization_id in (select public.fn_user_org_ids()));

revoke all on table public.mg_maquinas from public, anon;
grant select, insert, update, delete on table public.mg_maquinas to authenticated;
grant all on table public.mg_maquinas to service_role;

-- 7. Substratos
create table if not exists public.mg_substratos (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  preset_origem_codigo text,
  nome text not null,
  categoria text not null,
  origem text not null default 'Nacional',
  formato_tipo text not null, -- 'folha' | 'chapa' | 'bobina'
  largura_mm numeric(10,2) not null,
  altura_mm numeric(10,2) not null default 0,
  gramatura_g numeric(8,2) not null default 0,
  espessura_mm numeric(8,3) not null default 0,
  peso_kg numeric(10,3) not null default 0,
  sentido_fibra text not null default 'livre', -- 'longa' | 'curta' | 'livre'
  unidade_compra text not null, -- 'folha' | 'chapa' | 'm2' | 'rolo' | 'barra' | 'unidade'
  unidade_consumo text not null default 'folha',
  fator_conversao numeric(12,4) not null default 1.0000,
  custo_unitario numeric(12,4) not null,
  perda_tecnica_pct numeric(6,2) not null default 0,
  estoque_atual numeric(12,3) not null default 0,
  estoque_minimo numeric(12,3) not null default 0,
  aceita_retalho_util boolean not null default true,
  retalho_min_w_mm numeric(10,2) not null default 150,
  retalho_min_h_mm numeric(10,2) not null default 210,
  regras_calculo_json jsonb not null default '{}'::jsonb,
  ativo boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_mg_substratos_org on public.mg_substratos(organization_id, ativo, categoria);

alter table public.mg_substratos enable row level security;

drop policy if exists tenant_isolation_mg_substratos_all on public.mg_substratos;
create policy tenant_isolation_mg_substratos_all on public.mg_substratos
  for all to authenticated
  using (organization_id in (select public.fn_user_org_ids()))
  with check (organization_id in (select public.fn_user_org_ids()));

revoke all on table public.mg_substratos from public, anon;
grant select, insert, update, delete on table public.mg_substratos to authenticated;
grant all on table public.mg_substratos to service_role;

-- 8. Acabamentos
create table if not exists public.mg_acabamentos (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  preset_origem_codigo text,
  maquina_id uuid references public.mg_maquinas(id) on delete set null,
  formula_id uuid references public.mg_formulas(id) on delete set null,
  nome text not null,
  categoria text not null,
  tipo_aplicacao text not null default 'grafico',
  escala_tiragem text not null default 'ambas',
  unidade_calculo text not null,
  custo_insumo_unitario numeric(12,4) not null default 0,
  tempo_setup_min numeric(8,2) not null default 0,
  velocidade_hora numeric(10,2) not null default 0,
  custo_hora_rkw numeric(12,4) not null default 0,
  quebra_variavel_pct numeric(6,2) not null default 0,
  parametros_json jsonb not null default '{}'::jsonb,
  ativo boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_mg_acabamentos_org on public.mg_acabamentos(organization_id, ativo, categoria);

alter table public.mg_acabamentos enable row level security;

drop policy if exists tenant_isolation_mg_acabamentos_all on public.mg_acabamentos;
create policy tenant_isolation_mg_acabamentos_all on public.mg_acabamentos
  for all to authenticated
  using (organization_id in (select public.fn_user_org_ids()))
  with check (organization_id in (select public.fn_user_org_ids()));

revoke all on table public.mg_acabamentos from public, anon;
grant select, insert, update, delete on table public.mg_acabamentos to authenticated;
grant all on table public.mg_acabamentos to service_role;

-- 9. Configuração Financeira da Gráfica (1:1 com organizations)
create table if not exists public.mg_config_financeira (
  organization_id uuid primary key references public.organizations(id) on delete cascade,
  margem_lucro_padrao_pct numeric(6,2) not null default 35.00,
  margem_minima_alerta_pct numeric(6,2) not null default 20.00,
  impostos_padrao_pct numeric(6,2) not null default 14.70,
  taxa_pix_pct numeric(6,2) not null default 0.00,
  taxa_dinheiro_pct numeric(6,2) not null default 0.00,
  taxa_debito_pct numeric(6,2) not null default 1.49,
  taxas_credito_parcelas_json jsonb not null default '{"1":3.19,"2":4.59,"3":5.99,"4":7.39,"5":8.79,"6":10.19,"7":11.20,"8":12.10,"9":13.00,"10":13.80,"11":14.35,"12":14.90}'::jsonb,
  alerta_vencimento_dias integer not null default 3,
  updated_at timestamptz not null default now()
);

alter table public.mg_config_financeira enable row level security;

drop policy if exists tenant_isolation_mg_config_financeira_all on public.mg_config_financeira;
create policy tenant_isolation_mg_config_financeira_all on public.mg_config_financeira
  for all to authenticated
  using (organization_id in (select public.fn_user_org_ids()))
  with check (organization_id in (select public.fn_user_org_ids()));

revoke all on table public.mg_config_financeira from public, anon;
grant select, insert, update, delete on table public.mg_config_financeira to authenticated;
grant all on table public.mg_config_financeira to service_role;

-- 10. Integrações Fiscais, Bancárias, Onboarding e Mapa de Etapas O.S. -> Funil
create table if not exists public.mg_integracoes (
  organization_id uuid primary key references public.organizations(id) on delete cascade,
  onboarding_concluido_em timestamptz,
  mapa_etapas_os jsonb not null default '{}'::jsonb,
  regime_tributario text not null default 'simples_nacional',
  cnae text,
  inscricao_municipal text,
  cep text,
  cidade text,
  uf text default 'DF',
  email_comercial text,
  fiscal_provedor text not null default 'sefaz_a1_direto', -- 'sefaz_a1_direto' | 'focus_nfe' | 'plugnotas'
  fiscal_ambiente text not null default 'homologacao', -- 'homologacao' | 'producao'
  fiscal_api_token text,
  sefaz_uf text not null default 'DF',
  sefaz_serie_nfe integer not null default 1,
  sefaz_proximo_numero_nfe integer not null default 1,
  nfse_serie text not null default 'RPS',
  nfse_proximo_numero integer not null default 1,
  nfse_codigo_servico_padrao text default '13.05',
  nfse_aliquota_iss_pct numeric(5,2) not null default 2.00,
  certificado_a1_nome text,
  certificado_a1_validade date,
  certificado_a1_base64 text,
  certificado_a1_senha_enc text,
  boleto_provedor text not null default 'boleto_homologacao_local', -- 'boleto_homologacao_local' | 'asaas' | 'cora' | 'banco_inter' | 'efi'
  boleto_ambiente text not null default 'homologacao',
  boleto_api_token text,
  boleto_client_id text,
  boleto_client_secret_enc text,
  boleto_mtls_cert_b64 text,
  boleto_mtls_key_b64 text,
  boleto_chave_pix text,
  boleto_multa_pct numeric(5,2) not null default 2.00,
  boleto_juros_mes_pct numeric(5,2) not null default 1.00,
  updated_at timestamptz not null default now()
);

alter table public.mg_integracoes enable row level security;

drop policy if exists tenant_isolation_mg_integracoes_all on public.mg_integracoes;
create policy tenant_isolation_mg_integracoes_all on public.mg_integracoes
  for all to authenticated
  using (organization_id in (select public.fn_user_org_ids()))
  with check (organization_id in (select public.fn_user_org_ids()));

revoke all on table public.mg_integracoes from public, anon;
grant select, insert, update, delete on table public.mg_integracoes to authenticated;
grant all on table public.mg_integracoes to service_role;

-- 11. Extensões idempotentes nas tabelas canônicas do CRM
alter table public.catalog_products
  add column if not exists config_tecnica_grafica jsonb;

alter table public.contacts
  add column if not exists cpf_cnpj text,
  add column if not exists inscricao_estadual text,
  add column if not exists inscricao_municipal text,
  add column if not exists endereco_fiscal_json jsonb;

alter table public.companies
  add column if not exists cpf_cnpj text,
  add column if not exists inscricao_estadual text,
  add column if not exists inscricao_municipal text,
  add column if not exists endereco_fiscal_json jsonb;

notify pgrst, 'reload schema';
