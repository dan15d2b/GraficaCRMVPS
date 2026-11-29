# MetrikGraf CRM Integrado Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use `superpowers:subagent-driven-development` (recommended) or `superpowers:executing-plans` to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Construir um sistema único unificado em uma pasta nova (`C:\Users\contc\Documents\Daniel files\metrikgraf-crm-integrado`) combinando o `GraficaCRMVPS` (casca, Auth, WhatsApp WAHA, IA, Funis, Contatos, Propostas) e o `metrikgraf-erp` (RKW, Nesting 2D, Cadastros, Orçamentos com cliente digitável na hora, O.S., Estoque/Retalhos, Compras, Financeiro c/ Boleto PDF e Fiscal), rodando localmente no Windows com Docker Desktop + Supabase local, sem tocar na VPS nem nos repositórios originais.

**Architecture:** Aplicação única Next.js 16 + React 19 + Tailwind CSS v4 sobre a base copiada do `GraficaCRMVPS` (`app/app/*` + `app/api/v1/mg/*`), usando Supabase Postgres + RLS multiempresa (`organization_id`) em tabelas `mg_*`. Orçamentos técnicos (`/app/orcamentos`) calculam custos/margens com sigilo por papel (`4a`), alimentam `crm_proposals` (`2b`), travam o avanço do funil para **Acompanhar Proposta** até o envio via WhatsApp e travam **Em Produção** até existir O.S. gerada (`mg_ordens_servico`). O Financeiro do ERP substitui todo o subsistema financeiro antigo do CRM (`1b`), e os recursos de Gráfica são nativos para todas as empresas (`3b`).

**Tech Stack:** Next.js 16.4, React 19, TypeScript 6, Tailwind CSS v4, Supabase (`@supabase/ssr`, `@supabase/supabase-js`, Postgres 15 + RLS), `@tanstack/react-query`, Zod 4, Vitest 4, Playwright, `@phosphor-icons/react`, `lucide-react`, `pdfjs-dist` (`extractPdfText`), PowerShell 5.1, Docker Desktop + Supabase CLI.

**Spec:** [design-metrikgraf-crm-integrado.md](file:///C:/Users/contc/.gemini/antigravity/brain/df85562f-b2fc-45fe-b00c-14e45024fa4a/design-metrikgraf-crm-integrado.md) (será versionada em `docs/superpowers/specs/2026-11-28-metrikgraf-crm-integrado-design.md` na Task 1).

## Global Constraints

- **Isolamento absoluto:** ZERO escrita na VPS, ZERO escrita em `C:\Users\contc\Documents\Daniel files\GraficaCRMVPS` e ZERO escrita em `C:\Users\contc\Documents\Daniel files\metrikgraf-erp`.
- **Segurança do repo novo:** copiar o CRM **sem** `.git`, `node_modules`, `.next`, `tsconfig*.tsbuildinfo`, `.env*` (exceto `.env*.example`) e remover workflows de deploy/imagem da VPS (`.github/workflows/deploy-graficacrm.yml`, `publish-image.yml`, `release.yml`).
- **Ambiente alvo:** Windows com PowerShell 5.1 (`scripts/windows/*.ps1`), Docker Desktop + `npx supabase start` nas portas do CRM (`54321` API, `54322` DB, `54323` Studio, `54324` Inbucket). WAHA e chaves de IA são opcionais localmente.
- **Regras de negócio inegociáveis:**
  - `1b`: Financeiro do ERP substitui `/app/financeiro` antigo, `/app/faturamento`, `/app/comandas`, `/app/honorarios` e `/app/settings/tenant/financeiro` no menu.
  - `2b`: Orçamento Técnico (`/app/orcamentos`) alimenta/gera Propostas do CRM (`crm_proposals` / `/app/proposals`).
  - `3b`: Recursos de Gráfica são nativos (core) para todas as organizações.
  - `4a`: Papel `agent` vê apenas preço final + semáforo de margem; custos RKW, composição em R$ e % de margem são restritos a `manager`, `admin` e `owner` na UI **e** na API.
  - **Cliente digitável na hora:** campo `"Nome do cliente"` editável sem exigir cadastro prévio; `contact_id` opcional.
  - **Trava Acompanhar Proposta:** card só entra após orçamento feito **e enviado via WhatsApp** (`enviado_whatsapp_em IS NOT NULL`).
  - **Trava Em Produção:** card só entra com **O.S. gerada** (`mg_ordens_servico`); `/app/producao` não tem coluna `"Sem O.S."`.
- **Navegação & testes do CRM:** toda rota entra em `lib/navigation/catalogo.ts` respeitando o limite de altura de 900 px no sidebar; os 59 testes do motor/módulos ERP devem continuar passando; falhas pré-existentes herdadas do CRM devem ser inventariadas na Task 1 sem mascaramento.
- **Regra de ouro:** cada fase encerra com validação visual do Daniel antes de avançar se ele desejar acompanhar fase a fase.

## Review Focus

1. **Bypass de trava de funil via API direta ou variação de acentuação/caixa no nome da etapa** (`"Acompanhar Proposta"`, `"Em Produção"`, `"EM PRODUCAO"`): qualquer tentativa via `moveLeadHandler` ou `updateLeadHandler` sem `enviado_whatsapp_em` (para proposta) ou sem `mg_ordens_servico` (para produção) deve retornar HTTP `422` determinístico — testado na **Task 5**.
2. **Vazamento de custos RKW ou % de margem no JSON da API para `agent`**: esconder campos apenas no React deixa o payload visível no DevTools; `sanitizarOrcamentoPorPapel` deve remover os campos no servidor antes de responder — testado na **Task 4**.
3. **Orçamento avulso (só nome digitado) virando Proposta ou Nota Fiscal sem erro 500 de `NOT NULL`**: `crm_proposals` exige `lead_id` e `contact_id` não nulos; clicar em "Gerar Proposta Comercial" deve criar contato + negócio atomicamente, enquanto emitir NF-e/NFS-e/Boleto sem vínculo fiscal deve retornar `422` (`mg_cliente_fiscal_obrigatorio`) guiando o vínculo — testado nas **Tasks 4 e 7**.
4. **Loop infinito ou cancelamento destrutivo na sincronização O.S. ↔ Funil**: mover O.S. atualiza `crm_leads` com marcador `origem_sincronizacao` sem disparar recuo de volta; marcar negócio como perdido muda o orçamento para `recusado` e grava aviso na O.S. ativa sem cancelá-la nem estornar estoque — testado nas **Tasks 5 e 6**.
5. **Vazamento de credencial (`ghp_...`) ou acionamento acidental de deploy na VPS**: auditoria automatizada na **Task 1** garante ausência de `.git` herdado, ausência de tokens no config git e remoção dos workflows de deploy da VPS.

---

### Task 1 (Fase 1): Base isolada, scripts Windows e Supabase local no ar

**Files:**
- Create: `C:\Users\contc\Documents\Daniel files\metrikgraf-crm-integrado\` (cópia limpa de `GraficaCRMVPS`)
- Create: `docs/superpowers/specs/2026-11-28-metrikgraf-crm-integrado-design.md`
- Create: `docs/superpowers/plans/2026-11-28-metrikgraf-crm-integrado.md`
- Create: `scripts/windows/setup.ps1`
- Create: `scripts/windows/dev.ps1`
- Delete (na cópia): `.github/workflows/deploy-graficacrm.yml`, `.github/workflows/publish-image.yml`, `.github/workflows/release.yml`, `.github/workflows/relogio.yml`
- Test: `tests/unit/mg-base-hygiene.test.ts`

**Interfaces:**
- Consumes: repositórios originais somente leitura (`GraficaCRMVPS` @ `00334e5`, `metrikgraf-erp` @ `f6c0c50`).
- Produces: pasta raiz isolada `metrikgraf-crm-integrado` com git novo, `.env.local` apontando para Supabase local (`54321`/`54322`), `scripts/windows/setup.ps1` e `scripts/windows/dev.ps1`.

- [ ] **Step 1: Copiar `GraficaCRMVPS` para a pasta nova sem artefatos sensíveis ou de build**
  - Usar `robocopy` excluindo `.git`, `node_modules`, `.next`, `.env`, `.env.local`, `tsconfig.tsbuildinfo`, `tsconfig.typecheck.tsbuildinfo`.
  - Remover workflows de deploy da VPS na cópia e copiar spec + plan para `docs/superpowers/`.

- [ ] **Step 2: Escrever o teste de higiene do repositório (`tests/unit/mg-base-hygiene.test.ts`)**
  ```ts
  import { describe, expect, it } from "vitest";
  import fs from "node:fs";
  import path from "node:path";

  describe("Higiene da cópia MetrikGraf CRM Integrado", () => {
    it("não contém workflows de deploy na VPS", () => {
      for (const wf of ["deploy-graficacrm.yml", "publish-image.yml", "release.yml"]) {
        expect(fs.existsSync(path.join(process.cwd(), ".github/workflows", wf))).toBe(false);
      }
    });
    it("não contém token ghp_ em .git/config", () => {
      const cfg = fs.readFileSync(path.join(process.cwd(), ".git/config"), "utf-8");
      expect(cfg).not.toMatch(/ghp_|GraficaCRMVPS/i);
    });
  });
  ```

- [ ] **Step 3: Inicializar git limpo e criar `scripts/windows/setup.ps1` e `scripts/windows/dev.ps1`**
  - `git init -b main` na nova pasta.
  - `setup.ps1`: valida `docker info`, `node -v`, `pnpm -v`; executa `pnpm install`; executa `npx supabase start`; lê `npx supabase status -o json` para montar `.env.local` (chaves locais `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY`, `INTERNAL_SECRET`, `NEXT_PUBLIC_APP_URL=http://localhost:3000`); aplica migrations.
  - `dev.ps1`: valida `.env.local` e sobe `npx pnpm dev` em `http://localhost:3000`.

- [ ] **Step 4: Validar higiene, inventariar testes herdados e subir base local**
  - Rodar `npx pnpm vitest run tests/unit/mg-base-hygiene.test.ts` (esperado: PASS).
  - Rodar `scripts/windows/setup.ps1` (requer Docker Desktop ativo) e abrir `http://localhost:3000/login` para confirmar login + Inbox funcionando localmente.
  - Registrar lista curta de falhas pré-existentes do CRM (se houver em `test:unit`) no relatório da Fase 1.

- [ ] **Step 5: Commit da Fase 1**
  - `git add -A && git commit -m "chore(fase-1): base isolada do CRM sem deploy VPS e scripts Windows + Supabase local"`

---

### Task 2 (Fase 2): Schema Supabase da Gráfica (`mg_*`), RLS e Seed de Presets

**Files:**
- Create: `supabase/migrations/20261129000100_9261_mg_catalogo_rkw_cadastros.sql`
- Create: `supabase/migrations/20261129000200_9262_mg_orcamentos_os_producao.sql`
- Create: `supabase/migrations/20261129000300_9263_mg_estoque_compras_financeiro_fiscal.sql`
- Create: `scripts/seed-mg-presets.ts`
- Test: `tests/unit/mg-rls-migrations.test.ts`

**Interfaces:**
- Consumes: `organizations`, `contacts`, `companies`, `conversations`, `crm_leads`, `crm_proposals`, `catalog_products`, função `public.fn_user_org_ids()` do CRM; schemas de `metrikgraf-erp/db/migrations/001..006`.
- Produces: todas as tabelas `mg_*` com `organization_id uuid not null references public.organizations(id) on delete cascade` (exceto `mg_catalogo_presets` global read-only), RLS habilitada (`for all to authenticated using (organization_id in (select public.fn_user_org_ids()))`), colunas fiscais opcionais em `contacts`/`companies` (`cpf_cnpj`, `inscricao_estadual`, `inscricao_municipal`, `endereco_fiscal_json`) e `config_tecnica_grafica jsonb` em `catalog_products`.

- [ ] **Step 1: Escrever teste de contrato das migrations `mg_*` (`tests/unit/mg-rls-migrations.test.ts`)**
  - Verificar que todas as tabelas `mg_*` multi-tenant declaram `organization_id`, `enable row level security`, `tenant_isolation_*`, `revoke all ... from public, anon`, e que `mg_orcamentos` possui `contact_id` (nullable), `lead_id` (nullable), `conversation_id` (nullable), `proposal_id` (`references public.crm_proposals(id)`), `enviado_whatsapp_em`, e snapshot (`cliente_nome`, `cliente_telefone`, `cliente_documento`, `cliente_email`).

- [ ] **Step 2: Rodar teste para confirmar falha (arquivos de migration ainda inexistentes)**
  - Run: `npx pnpm vitest run tests/unit/mg-rls-migrations.test.ts` → Expected: FAIL.

- [ ] **Step 3: Escrever as 3 migrations SQL (`9261`, `9262`, `9263`) com comentário `-- manifest:`**
  - `9261`: `mg_catalogo_presets` (somente leitura para `authenticated`, sem `organization_id`), `mg_rkw_centros_custo`, `mg_rkw_despesas_mensais`, `mg_rkw_historico_versoes`, `mg_formulas`, `mg_maquinas`, `mg_substratos`, `mg_acabamentos`, `mg_config_financeira`, `mg_integracoes` (com `mapa_etapas_os jsonb`, `onboarding_concluido_em`), `alter table catalog_products add column if not exists config_tecnica_grafica jsonb`, e colunas fiscais opcionais em `contacts` e `companies`.
  - `9262`: `mg_orcamentos`, `mg_orcamento_itens`, `mg_orcamento_planos`, `mg_orcamento_overrides`, `mg_ordens_servico` (com `lead_id`, `orcamento_id`, `alerta_negocio_perdido boolean default false`, `estoque_baixado_em`), `mg_os_pagamentos`.
  - `9263`: `mg_fornecedores`, `mg_insumos_estoque`, `mg_retalhos_estoque`, `mg_compras_pedidos`, `mg_compras_itens`, `mg_estoque_movimentacoes`, `mg_financeiro_lancamentos`, `mg_documentos_fiscais`.

- [ ] **Step 4: Criar `scripts/seed-mg-presets.ts` idempotente (banco zerado operacional)**
  - Popular apenas `mg_catalogo_presets` (58 máquinas, 99 substratos, 72 acabamentos, 15 modelos de produtos) a partir dos presets do `metrikgraf-erp`; zero clientes, orçamentos, O.S. ou despesas RKW.

- [ ] **Step 5: Aplicar no Supabase local e verificar testes**
  - Run: `npx supabase migration up` (ou `db reset` no ambiente limpo), `npx tsx scripts/seed-mg-presets.ts`, `npx pnpm vitest run tests/unit/mg-rls-migrations.test.ts`.
  - Commit: `git commit -m "feat(fase-2): migrations mg_* com RLS multiempresa e seed de presets"`

---

### Task 3 (Fase 3): Motor de Cálculo, Cadastros Técnicos, RKW, Boas-Vindas e Importador Zênite

**Files:**
- Create: `lib/metrikgraf/engine/*` (portado de `metrikgraf-erp/src/engine/*` + testes)
- Create: `lib/metrikgraf/importador/zeniteParser.ts` (+ teste)
- Create: `lib/metrikgraf/cadastros/repo.ts`, `lib/metrikgraf/rkw/repo.ts`, `lib/metrikgraf/validators/*`
- Create: `app/api/v1/mg/cadastros/route.ts`, `app/api/v1/mg/rkw/route.ts`, `app/api/v1/mg/onboarding/route.ts`
- Create: `app/app/grafica/page.tsx`, `app/app/cadastros-tecnicos/page.tsx`, `app/app/rkw/page.tsx`, `app/app/boas-vindas-grafica/page.tsx`
- Create: `components/metrikgraf/{cadastros,rkw,importador,onboarding}/*`
- Modify: `app/globals.css` (camada de compatibilidade `--crm-*` -> `--color-*` + `@source` se necessário)
- Modify: `lib/navigation/catalogo.ts` e `lib/navigation/registry.ts` (adicionar grupo `"grafica"` com hub `/app/grafica`, remover `/app/faturamento`, `/app/comandas`, `/app/honorarios`, `/app/settings/tenant/financeiro` conforme `1b`)
- Test: `tests/unit/mg-navigation-core.test.ts` + testes unitários do motor e Zênite portados

**Interfaces:**
- Consumes: tabelas `mg_maquinas`, `mg_substratos`, `mg_acabamentos`, `mg_formulas`, `mg_rkw_*`, `mg_catalogo_presets`, `mg_integracoes` (Task 2); `requireRole`, `ok`, `fail`, `createClient`.
- Produces:
  - `calcularOrcamentoCompleto`, `calcularNesting2D`, `reprocessarRkwOrg(supabase, orgId)`
  - `listarCatalogoCalculoOrg(supabase, orgId): Promise<CatalogoCalculo>`
  - `parseZeniteMachinesCsv`, `parseZeniteSubstratesCsv`
  - Grupo de navegação `"grafica"` nativo (`3b`), sem telas financeiras antigas (`1b`).

- [ ] **Step 1: Portar testes do motor, validadores e parser Zênite + criar `tests/unit/mg-navigation-core.test.ts`**
  - Em `mg-navigation-core.test.ts`: validar que `NAV_CATALOG` inclui `/app/orcamentos`, `/app/producao`, `/app/financeiro`, `/app/estoque`, `/app/compras`, `/app/cadastros-tecnicos`, `/app/rkw`, `/app/settings/fiscal`, `/app/boas-vindas-grafica`, `/app/relatorios-grafica`, nenhum deles tem `modulo:` opcional (`3b`), e nenhum dos antigos `/app/faturamento`, `/app/comandas`, `/app/honorarios`, `/app/settings/tenant/financeiro` aparece no menu (`1b`).

- [ ] **Step 2: Rodar testes novos para confirmar falha**
  - Run: `npx pnpm vitest run tests/unit/mg-navigation-core.test.ts` → Expected: FAIL.

- [ ] **Step 3: Portar motor, validadores, parser Zênite e bridge de tema `--crm-*` no `app/globals.css`**
  - Adaptar imports para `@/lib/metrikgraf/...` e TypeScript 6 (`noUncheckedIndexedAccess`).
  - Mapear `--crm-bg`, `--crm-surface`, `--crm-border`, `--crm-text`, `--crm-accent`, etc. para `--color-*` em `:root` e `[data-theme="dark"]`.

- [ ] **Step 4: Implementar repos Supabase, rotas `/api/v1/mg/{cadastros,rkw,onboarding}` (`requireRole("manager")`) e páginas UI**
  - Atualizar `lib/navigation/catalogo.ts` e `registry.ts` mantendo sidebar dentro do limite de 900 px (`Orçamentos`, `Produção`, `Financeiro` no sidebar; demais telas no hub `Ver tudo em Gráfica`). Criar rotas stub leves para `/app/orcamentos`, `/app/estoque`, `/app/compras`, `/app/settings/fiscal` e `/app/relatorios-grafica` já na Fase 3 (substituídas nas Fases 4–8) para que `tests/unit/navegacao-completude.test.ts` fique verde em todos os commits intermediários.
  - Boas-Vindas (`/app/boas-vindas-grafica`): escolha de presets + importador CSV Zênite + gravação em `mg_integracoes.onboarding_concluido_em`.

- [ ] **Step 5: Rodar suite unitária do motor + navegação + `typecheck` e commitar**
  - Run: `npx pnpm vitest run lib/metrikgraf tests/unit/mg-navigation-core.test.ts && npx pnpm typecheck` → Expected: PASS.
  - Commit: `git commit -m "feat(fase-3): motor RKW/Nesting, cadastros tecnicos, boas-vindas, importador Zenite e menu Grafica"`

---

### Task 4 (Fase 4): Orçamentos Técnicos, Cliente Digitável na Hora, Sigilo `agent` (`4a`) e Ponte com Propostas (`2b`)

**Files:**
- Create: `lib/metrikgraf/orcamentos/visibilidade.ts`
- Create: `lib/metrikgraf/orcamentos/repo.ts`
- Create: `lib/metrikgraf/orcamentos/propostaBridge.ts`
- Create: `app/api/v1/mg/orcamentos/route.ts`
- Create: `app/api/v1/mg/orcamentos/[id]/route.ts`
- Create: `app/api/v1/mg/orcamentos/[id]/gerar-proposta/route.ts`
- Create: `app/app/orcamentos/page.tsx`
- Create: `components/metrikgraf/orcamentos/*` (adaptado de `OrcamentoEditorView.tsx`, `OrcamentosListView.tsx`, `OrcamentoPdfA4Modal.tsx`, `OrcamentoModals.tsx`)
- Modify: `app/app/products/_client.tsx` e `app/api/v1/products/[id]/route.ts` (aba `"Configuração técnica"` persistida em `catalog_products.config_tecnica_grafica`)
- Test: `tests/unit/mg-orcamentos-visibilidade-cliente.test.ts`

**Interfaces:**
- Consumes: `listarCatalogoCalculoOrg`, `calcularOrcamentoCompleto` (Task 3); `crm_proposals`, `crm_proposal_items`, `crm_leads`, `contacts`, `catalog_products`.
- Produces:
  - `podeVerCustosMargem(role: Role): boolean` (`ROLE_RANK[role] >= ROLE_RANK.manager`)
  - `sanitizarOrcamentoPorPapel<T>(orcamento: T, role: Role): T`
  - `gerarOuAtualizarPropostaDoOrcamento(supabase, orgId, userId, orcamentoId): Promise<{ proposalId: string; leadId: string; contactId: string }>`
  - `salvarSnapshotComoContato(supabase, orgId, orcamentoId): Promise<{ contactId: string }>`

- [ ] **Step 1: Escrever testes de sigilo `4a`, cliente avulso digitado e ponte `2b` (`tests/unit/mg-orcamentos-visibilidade-cliente.test.ts`)**
  - Asserções obrigatórias:
    1. `sanitizarOrcamentoPorPapel(payload, "agent")` remove `custoTotal`, `custoHoraRkw`, `margemRealPct`, `lucroLiquido`, `custosDetalhados` e `memoriaCalculo`, mantendo `precoVendaTotal`, `precoUnitario` e `semaforoMargem`.
    2. `sanitizarOrcamentoPorPapel(payload, "manager")` e `"admin"` preservam todos os campos de custo e margem.
    3. Schema de criação de orçamento aceita `cliente_nome: "João da Padaria"` com `contact_id: null`, `cliente_telefone: ""` e `cliente_documento: ""`.
    4. `gerarOuAtualizarPropostaDoOrcamento` em orçamento avulso (`contact_id: null, lead_id: null`) cria `contacts` + `crm_leads` + `crm_proposals` + `crm_proposal_items` com `preco_unitario_cents` em centavos inteiros e vincula `mg_orcamentos.proposal_id`.

- [ ] **Step 2: Rodar teste para confirmar falha**
  - Run: `npx pnpm vitest run tests/unit/mg-orcamentos-visibilidade-cliente.test.ts` → Expected: FAIL.

- [ ] **Step 3: Implementar `visibilidade.ts`, `repo.ts`, `propostaBridge.ts` e rotas `/api/v1/mg/orcamentos/*`**
  - Aplicar `sanitizarOrcamentoPorPapel` no servidor em todas as respostas `GET`/`POST`/`PATCH` de `/api/v1/mg/orcamentos` quando `ROLE_RANK[authz.org.role] < ROLE_RANK.manager`.
  - No `propostaBridge.ts`: quando o orçamento já tem `proposal_id` em `rascunho`, atualiza os itens; quando já foi enviada, gera nova revisão ou nova proposta conforme `decidirVersao`; quando `lead_id` é nulo, cria contato + lead aberto no funil padrão (etapa inicial) antes de inserir `crm_proposals`.

- [ ] **Step 4: Adaptar `OrcamentoEditorView.tsx`, `/app/orcamentos` e aba técnica de `/app/products`**
  - Bloco **Cliente & Solicitante**: input principal **"Nome do cliente"** sempre editável na hora (com autocomplete opcional de `contacts` existentes), campos opcionais de telefone/WhatsApp, CPF/CNPJ e e-mail, e botão discreto **"Salvar como contato"** quando `contact_id` for nulo.
  - Ocultar abas/cards de custo RKW, composição em R$, memória de custo e % de margem na UI quando `!podeVerCustosMargem(role)` — mantendo visíveis preço final, condições e semáforo de margem.
  - Botões no cabeçalho: **Gravar**, **PDF Rápido A4**, **Gerar / Atualizar Proposta Comercial** (abre ou atualiza `/app/proposals/[id]`).
  - Em `/app/products`: adicionar aba **"Configuração técnica"** (substrato/máquina/margem/acabamentos padrão) usada ao selecionar produto no orçamento.

- [ ] **Step 5: Rodar testes + `typecheck` e commitar**
  - Run: `npx pnpm vitest run tests/unit/mg-orcamentos-visibilidade-cliente.test.ts && npx pnpm typecheck` → Expected: PASS.
  - Commit: `git commit -m "feat(fase-4): orcamentos tecnicos com cliente digitavel, sigilo 4a, catalogo tecnico e ponte Propostas 2b"`

---

### Task 5 (Fase 5): Integração Inbox/WhatsApp, Aceite da Proposta e Travas Rígidas do Funil

**Files:**
- Create: `lib/metrikgraf/integracao/travasFunil.ts`
- Create: `lib/metrikgraf/integracao/whatsappOrcamento.ts`
- Create: `app/api/v1/mg/orcamentos/[id]/enviar-whatsapp/route.ts`
- Modify: `app/api/v1/leads/_handler.ts` (chamar `validarTravaEtapaGrafica` dentro de `moveLeadHandler` e `updateLeadHandler` + tratar perda de negócio com aviso na O.S.)
- Modify: `app/api/v1/proposals/[id]/send/route.ts` (permitir `agent` quando vinculada a `mg_orcamentos`, gravar `enviado_whatsapp_em` e avançar card para **Acompanhar Proposta**)
- Modify: `app/api/v1/proposals/[id]/decide/route.ts` (ao `decisao === "aceita"`, aprovar `mg_orcamentos`, gerar O.S. em `mg_ordens_servico` e mover card para **Em Produção**)
- Modify: `components/inbox/ConversaAcoesDoFunil.tsx` e `app/app/kanban/_client.tsx` (botão **Novo orçamento** com `contact_id`, `lead_id`, `conversation_id` + feedback amigável nos erros `422` das travas)
- Test: `tests/unit/mg-travas-funil-sync.test.ts`

**Interfaces:**
- Consumes: `gerarOuAtualizarPropostaDoOrcamento` (Task 4), `sendMessageHandler` (`app/api/v1/messages/_handler.ts`), `moveLeadHandler` (`app/api/v1/leads/_handler.ts`).
- Produces:
  - `classificarTipoEtapaFunil(stageName: string, stageSlug?: string | null): "fazer_orcamento" | "acompanhar_proposta" | "producao" | "outra"`
  - `validarTravaEtapaGrafica(supabase, orgId, leadId, targetStage, opts?: { origemSincronizacao?: "metrikgraf_sync" }): Promise<{ ok: true } | { ok: false; code: "mg_orcamento_nao_enviado_whatsapp" | "mg_os_obrigatoria_producao"; message: string }>`
  - `tratarPerdaNegocioGrafica(supabase, orgId, leadId): Promise<void>`
  - `enviarOrcamentoWhatsAppEAvancar(supabase, ctx, orcamentoId): Promise<{ messageId: string | null; movedStageId: string | null }>`

- [ ] **Step 1: Escrever testes das travas rígidas e anti-loop (`tests/unit/mg-travas-funil-sync.test.ts`)**
  - Asserções obrigatórias:
    1. `classificarTipoEtapaFunil` reconhece `"Acompanhar Proposta"`, `"acompanhar_proposta"`, `"Em Produção"`, `"PRODUCAO"`, `"Fazer Orçamento"` independente de acento/caixa.
    2. `validarTravaEtapaGrafica` bloqueia com `mg_orcamento_nao_enviado_whatsapp` se não há `mg_orcamentos` com `enviado_whatsapp_em != null` (inclusive se existe apenas rascunho salvo).
    3. `validarTravaEtapaGrafica` libera **Acompanhar Proposta** assim que `enviado_whatsapp_em` está preenchido.
    4. `validarTravaEtapaGrafica` bloqueia **Em Produção** com `mg_os_obrigatoria_producao` se não existe registro em `mg_ordens_servico` para o `lead_id`.
    5. `validarTravaEtapaGrafica` libera **Em Produção** assim que a O.S. existe (ou quando chamado via `origemSincronizacao: "metrikgraf_sync"` após criar a O.S.).
    6. `tratarPerdaNegocioGrafica` marca `mg_orcamentos.status = 'recusado'` e marca `mg_ordens_servico.alerta_negocio_perdido = true` **sem** alterar `mg_ordens_servico.status` para cancelado.

- [ ] **Step 2: Rodar teste para confirmar falha**
  - Run: `npx pnpm vitest run tests/unit/mg-travas-funil-sync.test.ts` → Expected: FAIL.

- [ ] **Step 3: Implementar `travasFunil.ts`, `whatsappOrcamento.ts` e injetar nos handlers do CRM**
  - Em `moveLeadHandler` (`app/api/v1/leads/_handler.ts`): chamar `validarTravaEtapaGrafica` antes do UPDATE; se `ok === false`, lançar `ApiError(422, res.code, undefined, ctx.requestId, res.message)`. Se `stage.is_lost`, chamar `tratarPerdaNegocioGrafica`.
  - Em `enviar-whatsapp/route.ts` e `proposals/[id]/send/route.ts`: gerar/atualizar Proposta se necessário, enviar mensagem + PDF pelo `sendMessageHandler` (se WAHA local estiver desligado e `MG_ALLOW_LOCAL_WHATSAPP_SIMULATION=true` em dev, registrar envio simulado explicitamente marcado em log/toast; em prod exige WAHA real), gravar `enviado_whatsapp_em = now()`, atualizar `crm_leads.value_cents` e chamar `moveLeadHandler` para etapa de proposta.
  - Em `proposals/[id]/decide/route.ts`: quando `decisao === "aceita"` e existir `mg_orcamentos` vinculado, criar O.S. em `mg_ordens_servico` (herdando itens, planos, substrato/máquina e `lead_id`) e avançar o lead para etapa de produção.

- [ ] **Step 4: Adicionar botões e toasts orientados na UI do Inbox e Kanban**
  - Botão **Novo orçamento** em `ConversaAcoesDoFunil.tsx` (ao lado de `Ler Orçamento`) e nos cards do Kanban abrindo `/app/orcamentos?leadId=...&contactId=...&conversationId=...`.
  - No Kanban, ao receber `422` de trava, exibir toast com botão de ação direta (**Abrir Orçamento** ou **Gerar O.S.**).

- [ ] **Step 5: Rodar testes + `typecheck` e commitar**
  - Run: `npx pnpm vitest run tests/unit/mg-travas-funil-sync.test.ts && npx pnpm typecheck` → Expected: PASS.
  - Commit: `git commit -m "feat(fase-5): integracao Inbox/WhatsApp, aceite -> OS e travas rigidas de etapa no funil"`

---

### Task 6 (Fase 6): Produção Unificada (Kanban Exclusivo de O.S.), Imposição A4 e Baixa Automática

**Files:**
- Create: `lib/metrikgraf/ordens-servico/repo.ts`
- Create: `lib/metrikgraf/estoque/baixaOs.ts` (+ teste portado)
- Create: `app/api/v1/mg/ordens-servico/route.ts`
- Create: `app/api/v1/mg/ordens-servico/[id]/route.ts`
- Create: `app/api/v1/mg/ordens-servico/[id]/pagamentos/route.ts`
- Create: `components/metrikgraf/ordens-servico/*` (`OsWorkspaceView.tsx`, `OsImpositionSvgA4.tsx`, `OsPdfA4Modal.tsx`, `OsCreateAndPaymentModals.tsx`)
- Modify: `app/app/producao/page.tsx` e `app/app/producao/_client.tsx` (substituir lista de leads por Kanban exclusivamente de O.S.)
- Test: `tests/unit/mg-producao-os-sync.test.ts`

**Interfaces:**
- Consumes: `moveLeadHandler`, `validarTravaEtapaGrafica` (Task 5); tabelas `mg_ordens_servico`, `mg_os_pagamentos`, `mg_insumos_estoque`, `mg_estoque_movimentacoes`, `mg_integracoes`.
- Produces:
  - `criarOsDeOrcamento(supabase, orgId, userId, orcamentoId, opcoes?): Promise<OrdemServicoRecord>`
  - `moverColunaOs(supabase, orgId, userId, osId, novoStatus): Promise<{ os: OrdemServicoRecord; baixaExecutada: boolean; leadStageUpdated: boolean }>`

- [ ] **Step 1: Escrever teste de O.S., baixa idempotente e sync O.S. → Funil (`tests/unit/mg-producao-os-sync.test.ts`)**
  - Asserções:
    1. Transição de O.S. para `impressao_corte` executa `baixa_os` apenas uma vez (`estoque_baixado_em` preenchido; segunda movimentação não debita novamente).
    2. Saldo negativo é permitido com flag de aviso sem abortar produção.
    3. O.S. movida para `entregue` move o `crm_leads` vinculado para etapa `is_won` com `origemSincronizacao: "metrikgraf_sync"`.
    4. `/app/producao` não renderiza nenhuma coluna `"Sem O.S."`.

- [ ] **Step 2: Rodar teste para confirmar falha**
  - Run: `npx pnpm vitest run tests/unit/mg-producao-os-sync.test.ts` → Expected: FAIL.

- [ ] **Step 3: Implementar `ordens-servico/repo.ts`, `baixaOs.ts` e endpoints `/api/v1/mg/ordens-servico/*`**
  - Incluir criação direta de O.S. a partir de orçamento aprovado, registro de pagamentos (gerando lançamento em `mg_financeiro_lancamentos`) e aviso visual quando `alerta_negocio_perdido = true`.

- [ ] **Step 4: Substituir `/app/producao` pela tela de Kanban de O.S. com imposição A4 (folha de estoque + folha de máquina)**
  - Manter botões de emissão direta de **NF-e / NFS-e / Boleto** dentro do card/modal de fechamento da O.S. (conectados na Task 7).

- [ ] **Step 5: Rodar testes + `typecheck` e commitar**
  - Run: `npx pnpm vitest run tests/unit/mg-producao-os-sync.test.ts && npx pnpm typecheck` → Expected: PASS.
  - Commit: `git commit -m "feat(fase-6): Producao unificada com Kanban de OS, imposicao A4 e baixa automatica de estoque"`

---

### Task 7 (Fase 7): Estoque/Retalhos, Compras, Financeiro Único (`1b`) e Fiscal/Boleto

**Files:**
- Create: `lib/metrikgraf/estoque/repo.ts`, `lib/metrikgraf/financeiro/{repo.ts,boletoParser.ts}`, `lib/metrikgraf/fiscal/engine.ts`
- Create: `app/api/v1/mg/estoque/route.ts`, `app/api/v1/mg/compras/route.ts`, `app/api/v1/mg/financeiro/route.ts`, `app/api/v1/mg/financeiro/parse-boleto/route.ts`, `app/api/v1/mg/fiscal/emitir/route.ts`, `app/api/v1/mg/configuracoes/route.ts`
- Create: `app/app/estoque/page.tsx`, `app/app/compras/page.tsx`, `app/app/settings/fiscal/page.tsx`
- Create: `components/metrikgraf/{estoque,compras,financeiro,fiscal,configuracoes}/*`
- Modify: `app/app/financeiro/page.tsx` e `app/app/financeiro/_client.tsx` (substituir financeiro antigo pelo Financeiro Único do ERP + aba `"Vendas"` reaproveitando `calcularMetricasFinanceiras`)
- Test: `tests/unit/mg-financeiro-fiscal-guard.test.ts` (+ testes portados de `boletoParser`, `estoqueCompras` e `fiscalCobranca`)

**Interfaces:**
- Consumes: `extractPdfText` (`lib/ai/rag/extractors/pdf.ts`), tabelas `mg_insumos_estoque`, `mg_retalhos_estoque`, `mg_compras_*`, `mg_financeiro_lancamentos`, `mg_documentos_fiscais`, `mg_integracoes`, `contacts`, `companies`.
- Produces:
  - `validarClienteParaEmissaoFiscal(supabase, orgId, opts: { contactId: string | null; companyId?: string | null }): Promise<{ ok: true; documento: string } | { ok: false; code: "mg_cliente_fiscal_obrigatorio"; message: string }>`
  - `emitirDocumentoFiscalOuBoleto(supabase, orgId, input)` (Homologação determinística NF-e 44 dígitos + XML v4.00 + DANFE, NFS-e, Boleto FEBRABAN + Pix; `sefaz_a1_direto` como padrão local com alerta ao usar para NFS-e).

- [ ] **Step 1: Portar testes de boleto/estoque/fiscal + escrever `tests/unit/mg-financeiro-fiscal-guard.test.ts`**
  - Asserções:
    1. `validarClienteParaEmissaoFiscal` retorna `mg_cliente_fiscal_obrigatorio` (`422`) quando orçamento/O.S. tem apenas nome digitado (`contactId: null`).
    2. Quando `contactId` aponta para PF (ou `companyId` para PJ) com CPF/CNPJ válido, autoriza emissão e gera chave NF-e de 44 dígitos / linha digitável FEBRABAN de 47 dígitos.
    3. Leitor de boleto PDF extrai valor, vencimento (incluindo fator pós-22/02/2025) e classifica status por data local do calendário.

- [ ] **Step 2: Rodar testes para confirmar falha**
  - Run: `npx pnpm vitest run tests/unit/mg-financeiro-fiscal-guard.test.ts` → Expected: FAIL.

- [ ] **Step 3: Implementar repos, APIs `/api/v1/mg/{estoque,compras,financeiro,fiscal,configuracoes}` e leitor PDF**
  - Reaproveitar `extractPdfText` do CRM (`pdfjs-dist`, já traçado em `next.config.ts`) no `parse-boleto/route.ts`, evitando dependência duplicada de `unpdf`.
  - Proteger `/api/v1/mg/financeiro`, `/api/v1/mg/fiscal/emitir` e `/api/v1/mg/configuracoes` com `requireRole("manager")`.

- [ ] **Step 4: Construir telas `/app/estoque`, `/app/compras`, `/app/financeiro` (único + aba Vendas) e `/app/settings/fiscal`**
  - Em `/app/financeiro`: abas `Contas a Pagar` (com upload PDF de boleto + alerta de vencimento), `Contas a Receber`, `Fluxo de Caixa`, `Documentos Fiscais & Boletos` e `Vendas` (métricas comerciais do CRM).
  - Em `/app/producao` e `/app/financeiro`: se o botão Emitir NF-e/NFS-e/Boleto receber `mg_cliente_fiscal_obrigatorio`, abrir modal de vínculo/cadastro fiscal pré-preenchido com o snapshot do cliente e retomar emissão ao salvar.

- [ ] **Step 5: Rodar testes + `typecheck` e commitar**
  - Run: `npx pnpm vitest run tests/unit/mg-financeiro-fiscal-guard.test.ts lib/metrikgraf && npx pnpm typecheck` → Expected: PASS.
  - Commit: `git commit -m "feat(fase-7): estoque/retalhos, compras, financeiro unico 1b com leitor PDF boleto e fiscal/cobranca"`

---

### Task 8 (Fase 8): Painel Integrado, Relatórios da Gráfica, Build e QA Visual 1440×900

**Files:**
- Create: `app/app/relatorios-grafica/page.tsx`
- Create: `components/metrikgraf/dashboard/PainelGraficaCards.tsx`
- Create: `components/metrikgraf/relatorios/RelatoriosGraficaView.tsx`
- Modify: `app/app/painel/_components/PainelDeAtendimento.tsx` (incluir `PainelGraficaCards`)
- Test: verificação end-to-end no navegador (`1440×900`) + `typecheck`, `lint`, `test:unit`, `build`

**Interfaces:**
- Consumes: APIs `/api/v1/mg/{orcamentos,ordens-servico,estoque,financeiro,rkw}` (Tasks 3–7).
- Produces: cards executivos da gráfica no `/app/painel`, tela `/app/relatorios-grafica` no hub Análise e build de produção validado.

- [ ] **Step 1: Implementar `PainelGraficaCards.tsx` (ocupação de máquinas por horas alocadas, O.S. ativas, boletos a vencer) e integrar em `/app/painel`**
- [ ] **Step 2: Implementar `/app/relatorios-grafica` (margem por produto/vendedor, consumo de substratos, eficiência RKW, fluxo de caixa)**
- [ ] **Step 3: Executar bateria completa de verificações automatizadas**
  - Run: `npx pnpm typecheck && npx pnpm lint && npx pnpm vitest run lib/metrikgraf tests/unit/mg-*.test.ts && npx pnpm build` → Expected: exit code `0`.
  - Confirmar que `GraficaCRMVPS` e `metrikgraf-erp` continuam com `git status` inalterado.
- [ ] **Step 4: QA visual completo no navegador (`1440×900`) contra o Supabase local**
  - Validar: login → `/app/boas-vindas-grafica` (importador CSV + presets) → `/app/inbox` (botão **Novo orçamento** → enviar WhatsApp → avanço para **Acompanhar Proposta**) → tentativa de arraste manual bloqueada sem WhatsApp / sem O.S. → `/app/orcamentos` (cliente digitado na hora + troca de papel `agent` vs `manager` conferindo sigilo `4a` + **Gerar Proposta**) → aceite → `/app/producao` (Kanban só de O.S. + imposição A4 + emissão NF-e/Boleto) → `/app/estoque` → `/app/compras` → `/app/financeiro` (upload boleto PDF + aba Vendas) → `/app/painel` e `/app/relatorios-grafica`, verificando 0 erros de console/hidratação.
- [ ] **Step 5: Commit final da Fase 8 e instruções de push para repositório novo no GitHub**
  - `git commit -m "feat(fase-8): painel integrado, relatorios da grafica e QA final"`
  - Entregar comando/URL pronta para apontar o `origin` para o repositório novo no GitHub que Daniel criar.
