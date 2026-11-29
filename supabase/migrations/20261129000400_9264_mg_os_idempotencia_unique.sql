-- manifest: Índice único parcial de idempotência concorrente para Ordem de Serviço ativa por orçamento (mg_ordens_servico).

create unique index if not exists idx_mg_os_org_orcamento_ativo
  on public.mg_ordens_servico(organization_id, orcamento_id)
  where orcamento_id is not null and ativo = true;
