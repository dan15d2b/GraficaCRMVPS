-- manifest: Revoga acesso direto de authenticated em mg_integracoes (segredos fiscais e bancários); leitura e escrita exclusivamente server-side via service_role atrás de requireRole.

drop policy if exists tenant_isolation_mg_integracoes_all on public.mg_integracoes;
revoke all on table public.mg_integracoes from public, anon;
revoke all on table public.mg_integracoes from authenticated;
grant all on table public.mg_integracoes to service_role;

notify pgrst, 'reload schema';
