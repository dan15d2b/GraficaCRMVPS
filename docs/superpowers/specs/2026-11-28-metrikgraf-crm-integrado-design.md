# MetrikGraf CRM Integrado — Documento de Design

> Data: 2026-11-28 · Autor: Antigravity com Daniel · Status: **revisado — aguardando aprovação final**
> Quando o repositório novo existir, este arquivo vai para `docs/superpowers/specs/2026-11-28-metrikgraf-crm-integrado-design.md`.

## 1. Intenção (o porquê)

Daniel tem dois sistemas feitos na mesma arquitetura (Next.js 16 + React 19 + Tailwind v4 + Zod):

- **GraficaCRMVPS** (`C:\Users\contc\Documents\Daniel files\GraficaCRMVPS`): CRM multiempresa com Inbox de WhatsApp (WAHA), funis, contatos, agente de IA, agenda, catálogo, produção por etapa do funil e financeiro de vendas. Usa Supabase (Auth, Postgres com RLS, Storage, Realtime). Está em produção na VPS.
- **metrikgraf-erp** (`C:\Users\contc\Documents\Daniel files\metrikgraf-erp`): ERP de gráfica com motor de custo RKW, nesting 2D, cadastros técnicos (máquinas, substratos, acabamentos, fórmulas), orçamentos multi-item e multi-plano, O.S. com Kanban e imposição A4, estoque e retalhos, compras, financeiro com leitor de boleto em PDF, fiscal (NF-e, NFS-e, boleto, Pix em homologação), dashboard, relatórios, RBAC, boas-vindas com importador Zênite. Usa Postgres puro e um modo de simulação com `localStorage`.

Hoje o atendente conversa no CRM, faz o orçamento fora dele e cola o texto de volta ("Ler Orçamento"). O objetivo é **um sistema só**. A conversa vira orçamento técnico, o orçamento vira O.S., a O.S. anda na produção, e o card do funil e o WhatsApp do cliente acompanham sozinhos. Tudo com um login, um menu e um banco.

## 2. Metas

1. Um app Next.js único em uma pasta nova, com o CRM como casca e todos os módulos do ERP dentro dele.
2. Um login (Supabase Auth do CRM), um seletor de empresa, um menu lateral e um tema (o do CRM).
3. Todas as tabelas do ERP no mesmo Postgres do Supabase, separadas por `organization_id`, com RLS como o resto do CRM.
4. Integração ponta a ponta (tudo interligado com travas de etapa):
   - Na conversa (Inbox, aba **Fazer Orçamento**) e no card do funil, o botão **Novo orçamento** abre o editor técnico já preenchido com contato, telefone, negócio e conversa.
   - O **Orçamento técnico** faz todo o cálculo (RKW, Nesting 2D, ACM, Metalon) e gera/atualiza uma **Proposta comercial do CRM** (`/app/proposals`), que continua sendo o documento formal enviado ao cliente (com modelos, envio no WhatsApp e link de aceite), mantendo também o resumo/PDF rápido para balcão avulso. **O card só avança para "Acompanhar Proposta" depois que o orçamento está feito e enviado via WhatsApp** (rascunho não avança, e arrastar manualmente sem envio no WhatsApp é bloqueado).
   - **Um card só entra em "Em Produção" com O.S. gerada** (ao aceitar a Proposta ou aprovar o orçamento e gerar a O.S.). Não existe entrada manual em Produção sem O.S.
   - As etapas da O.S. no Kanban atualizam o card. Na conclusão ou entrega, o card vai para a etapa de ganho.
5. **No editor de orçamento, o cliente pode ser digitado na hora** (nome e, se quiser, telefone e documento), sem cadastro prévio. Escolher um contato existente continua possível.
6. Rodar localmente no Windows do Daniel com **Docker Desktop + Supabase local** (`npx supabase start`).
7. Repositório git novo, sem histórico nem credenciais dos originais.

## 3. Não-metas

- Nenhum deploy, nem na VPS atual nem em servidor novo. A VPS não é tocada.
- Nenhuma alteração em `GraficaCRMVPS` ou `metrikgraf-erp`. Eles só são lidos e copiados.
- Nenhum emissor fiscal ou banco real nesta fase. O fiscal continua em homologação determinística, com os conectores configuráveis que já existem.
- Nenhuma migração de dados de produção do CRM da VPS para o banco novo.
- Não manter o modo de simulação com `localStorage` do ERP. Os dados passam a vir do Supabase.

## 4. Anti-metas (o que tornaria isto um fracasso mesmo funcionando)

- Dois menus, dois logins, dois temas ou duas telas para a mesma coisa: duas Produções, dois Financeiros, dois cadastros de cliente.
- Obrigar o atendente a cadastrar o cliente antes de orçar.
- Qualquer escrita na VPS, no repositório original do CRM ou no do ERP.
- Copiar a pasta `.git` do CRM. O remote dela contém um token do GitHub.
- Perder precisão no motor de cálculo. Os 59 testes do ERP e os testes do CRM têm que continuar passando no projeto novo.

## 5. Restrições

- Windows, PowerShell 5.1. Os scripts do CRM (`scripts/local-stack.sh`, `local-supabase.sh`) são bash, então o projeto novo ganha equivalentes em PowerShell (`scripts/windows/*.ps1`).
- O Docker Desktop precisa estar instalado pelo Daniel. A Supabase CLI roda via `npx supabase` (versão 3.4.0 já disponível).
- Supabase local nas portas do `supabase/config.toml` do CRM: API 54321, DB 54322, Studio 54323, Inbucket 54324.
- Versões do CRM prevalecem: TypeScript 6, Vitest 4, ESLint 10, `@phosphor-icons/react`, Radix UI, React Query. O código do ERP se adapta.
- Path alias `@/*` aponta para a raiz no CRM (`./*`) e para `src/*` no ERP. O código do ERP é reposicionado (ver §7.2).
- O CRM tem 663 migrations e um `baseline.sql` de cerca de 4 MB. As tabelas do ERP entram como migrations novas, com timestamp posterior à última.
- O CRM tem testes de navegação. Por exemplo, o menu precisa caber em 900 px sem scroll (`tests/e2e/navegacao.spec.ts`), e toda rota precisa estar no `NAV_CATALOG` (`tests/unit/navegacao-completude.test.ts`). Os módulos novos obedecem a essas regras.
- Regra de ouro do Daniel: cada fase só fecha depois da validação visual dele.

## 6. Abordagens consideradas

| Abordagem | Resumo | Por que sim ou não |
|---|---|---|
| **A. Sistema único dentro da casca do CRM** ✅ escolhida | Copia o CRM como base e traz motor, rotas e telas do ERP para dentro dele. | Um login, um menu, um banco e integração direta em código, sem chamadas HTTP entre sistemas. O custo é adaptar rotas, tema, banco e permissões do ERP. **Escolhida pelo Daniel.** |
| B. Dois apps lado a lado (monorepo) com API e webhook | `apps/crm` e `apps/erp` quase intactos, ligados por token `dsk_...`. | Menos risco de colisão, mas mantém dois logins e duas portas, e duplica Financeiro, Produção e Catálogo. Contraria a anti-meta. |
| C. ERP como casca e CRM dentro dele | Inverte a base. | Descartada. O CRM é muito maior (Inbox, WAHA, IA, multiempresa, RLS, 662 migrations). Transplantá-lo seria muito mais caro e arriscado. |

Banco para testes (decidido pelo Daniel): **Docker Desktop + Supabase local**. Alternativas descartadas: projeto Supabase na nuvem e começar sem banco.

## 7. Decisões de como construir

### 7.1 Pasta, cópia e repositório
- Pasta nova: `C:\Users\contc\Documents\Daniel files\metrikgraf-crm-integrado`.
- Copiar o CRM **sem** `.git`, `node_modules`, `.next`, `tsconfig*.tsbuildinfo` e `.env*` (exceto os `.example`).
- Rodar `git init` com um commit inicial "base: cópia do GraficaCRMVPS em <commit 00334e5>" e depois um commit por fase.
- Remote no GitHub: um repositório novo (sugestão: `dan15d2b/metrikgraf-crm-integrado`), criado pelo Daniel quando for a hora do primeiro push. Nada é enviado ao repositório do CRM.
- Workflows de deploy herdados (`.github/workflows/deploy-graficacrm.yml` e afins) são **desativados ou removidos** na cópia, para que um push nunca dispare build nem atualize a VPS.

### 7.2 Onde o código do ERP mora
- Motor puro: `src/engine/*` → `lib/metrikgraf/engine/*`, com seus testes.
- Lógica e validadores: `src/lib/{orcamentos,ordens-servico,estoque,financeiro,fiscal,importador,catalog,cadastros,rkw,comercial}` → `lib/metrikgraf/<módulo>/*`.
- Componentes: `src/components/*` → `components/metrikgraf/<módulo>/*`.
- Telas: rotas dentro de `app/app/` (área autenticada do CRM). Ver §7.4.
- APIs: `src/app/api/v1/*` → `app/api/v1/mg/*`, usando os wrappers do CRM (`ok`/`fail`, `requireRole`, `createClient`/`createAdminClient`) em vez de `lib/db.ts` com `pg` direto.
- Camadas `localSync.ts` e `serverRepo.ts` do ERP são substituídas por repositórios Supabase (`lib/metrikgraf/<módulo>/repo.ts`) e hooks React Query (`hooks/metrikgraf/*`).

### 7.3 Banco
- Cada tabela do ERP (lista em `metrikgraf-erp/db/migrations/001–006`) vira uma migration Supabase com prefixo `mg_`: `mg_maquinas`, `mg_substratos`, `mg_acabamentos`, `mg_formulas`, `mg_rkw_*`, `mg_tipos_orcamento`, `mg_config_financeira`, `mg_orcamentos`, `mg_orcamento_itens`, `mg_orcamento_planos`, `mg_ordens_servico`, `mg_os_pagamentos`, `mg_fornecedores`, `mg_insumos_estoque`, `mg_retalhos_estoque`, `mg_compras_*`, `mg_estoque_movimentacoes`, `mg_financeiro_lancamentos`, `mg_integracoes`, `mg_documentos_fiscais`, `mg_catalogo_presets`.
- `tenant_id` passa a ser `organization_id uuid references organizations(id)`, com RLS no mesmo padrão das tabelas do CRM.
- As tabelas `tenants`, `usuarios`, `audit_logs` e `clientes` do ERP **não** são criadas. Os equivalentes do CRM são usados: organizations, user_organizations, audit log e contacts/companies.
- Os presets do catálogo mestre (58 máquinas, 99 substratos, 72 acabamentos, 15 produtos) ficam numa tabela global somente leitura, sem `organization_id`, carregada por seed.
- Instalação limpa: nenhuma empresa nasce com dados operacionais. A empresa escolhe os presets na tela de boas-vindas.

### 7.4 Menu, escopo nativo e telas (sem duplicar)
- **Recursos nativos (decisão 3b):** a suíte de Gráfica é **nativa para todas as organizações** desta edição unificada (sem flag opcional em `/admin/modulos`), simplificando migrations, rotas e navegação.
- **Financeiro único do ERP (decisão 1b):** o Financeiro do ERP (`/app/financeiro`, com Contas a Pagar/Receber, Leitor de Boleto PDF, Fluxo de Caixa, Baixa de O.S., Emissão Fiscal/Boleto e aba "Vendas") **substitui todo o financeiro antigo do CRM** — saem do menu/catálogo de navegação as telas antigas de `/app/faturamento`, `/app/comandas`, `/app/honorarios` e `/app/settings/tenant/financeiro`, eliminando qualquer duplicidade de caixas ou lançamentos.
- **Orçamento Técnico → Proposta Comercial (decisão 2b):** `/app/orcamentos` faz a engenharia/cálculo técnico e alimenta `/app/proposals`, que permanece como documento formal enviado ao cliente.
- Um grupo novo no `NAV_CATALOG`, chamado **"Gráfica"**, com hub "Ver tudo em Gráfica". No sidebar ficam só os itens de uso diário, para respeitar o limite de 900 px:

| Tela | Rota | No sidebar? | Relação com o CRM |
|---|---|---|---|
| Orçamentos (Cálculo Técnico) | `/app/orcamentos` | sim | Alimenta/gera Propostas (`/app/proposals`); "Ler Orçamento" fica como atalho legado |
| Propostas (Documento Comercial) | `/app/proposals` | hub CRM / ⌘K | Mantida como documento enviado e link de aceite alimentado pelo Orçamento |
| Produção (O.S. Kanban) | `/app/producao` | sim (já está) | **Substitui a Produção atual do CRM** |
| Financeiro | `/app/financeiro` | sim (já está) | **Substitui todo o Financeiro/Comandas/Faturamento do CRM** (+ aba "Vendas") |
| Estoque e Retalhos | `/app/estoque` | hub | — |
| Compras | `/app/compras` | hub | — |
| Cadastros técnicos (máquinas, substratos, acabamentos, fórmulas) | `/app/cadastros-tecnicos` | hub | — |
| Custos RKW | `/app/rkw` | hub | — |
| Produtos e serviços de orçamento | `/app/products` (Catálogo existente) | já está | ver §7.6 |
| Relatórios da gráfica | `/app/relatorios-grafica` | hub do grupo Análise | — |
| Configuração fiscal e cobrança | `/app/settings/fiscal` | hub de Configurações | — |
| Boas-vindas da gráfica (presets e importador Zênite) | `/app/boas-vindas-grafica` | aparece até ser concluída | — |

O Dashboard do ERP vira cards no painel inicial do CRM (`/app/painel`), sem tela própria.

### 7.5 Cliente no orçamento (pedido explícito)
- O bloco "Cliente e Solicitante" do editor ganha um campo **"Nome do cliente"** digitável, aceito sem cadastro. Telefone/WhatsApp, documento e e-mail são opcionais.
- O orçamento guarda um **snapshot** do cliente (`cliente_nome`, `cliente_telefone`, `cliente_documento`, `cliente_email`) e um `contact_id` **opcional**.
- Com `contact_id` vazio, o orçamento é calculado, salvo, impresso em PDF A4 de balcão e aprovado normalmente sem exigir cadastro prévio. Um botão discreto **"Salvar como contato"** cria o contato no CRM e vincula o orçamento.
- Ao clicar em **"Gerar Proposta Comercial"** quando o orçamento tem apenas o nome digitado (sem `lead_id`), o sistema cria automaticamente o contato e o negócio aberto a partir do snapshot em um clique, porque a tabela `proposals` do CRM exige `lead_id` — sem obrigar o atendente a ir em outra tela cadastrar antes.
- Ao aprovar ou gerar O.S. direta sem contato vinculado, o sistema **pergunta** se quer criar o contato, mas não obriga.
- Vindo de uma conversa ou de um negócio, contato, negócio e conversa já entram vinculados.
- O cadastro de clientes do ERP deixa de existir. CNPJ, IE e endereço do cliente para nota fiscal são guardados na empresa ou no contato do CRM.

### 7.6 Catálogo e produtos
- Os modelos de produto e serviço do orçamento (os 15 presets e os que a gráfica criar) moram no Catálogo do CRM (`catalog_products`), com campos técnicos extras para o orçamento (modelo de planos, margem padrão, acabamentos padrão). Assim o agente de IA continua lendo o mesmo catálogo, já com foto e descrição.
- A tela `/app/products` ganha a aba **"Configuração técnica"** em cada produto.

### 7.7 Ligações entre orçamento, proposta, O.S. e funil (travas rígidas)
- `mg_orcamentos` tem colunas opcionais `contact_id`, `lead_id`, `conversation_id`, `proposal_id` (`references proposals(id)`) e `enviado_whatsapp_em` (`timestamptz`).
- **Orçamento → Proposta → WhatsApp → Acompanhar Proposta (`2b`):** o botão **"Gerar / Atualizar Proposta"** no editor técnico cria ou atualiza a Proposta em `proposals` + `proposal_items` com os itens calculados (`descricao` técnica comercial, `quantidade`, `preco_unitario_cents`, `condicoes` de pagamento/prazo e `valid_until`) e sincroniza `crm_leads.value_cents`. **O card só muda para "Acompanhar Proposta" quando o orçamento/proposta é efetivamente enviado pelo WhatsApp** (`enviado_whatsapp_em` preenchido via `sendMessageHandler` + mídia PDF/mensagem). Tentar mover manualmente o card para "Acompanhar Proposta" sem orçamento feito e enviado pelo WhatsApp é bloqueado na API e na UI (com atalho direto para abrir/enviar o orçamento).
- **Aprovação → O.S. → Em Produção:** quando o cliente aceita a Proposta (`/api/v1/proposals/[id]/decide`) ou o orçamento é aprovado manualmente e a O.S. é criada, `mg_orcamentos.status` vira `convertido_os` e o card entra automaticamente em **Em Produção**. **Tentar mover manualmente qualquer card para "Em Produção" sem O.S. vinculada é bloqueado** na API e na UI (com botão para gerar a O.S. primeiro).
- **Andamento da O.S. → Funil:** o Kanban de `/app/producao` exibe **exclusivamente Ordens de Serviço válidas**. Cada mudança de coluna no Kanban de O.S. move o card conforme o mapa etapa da O.S. → etapa do funil (configurável em `/app/settings/fiscal` com padrão automático por nome). O.S. entregue leva o card para a etapa `is_won`.
- O botão **Novo orçamento** aparece em `ConversaAcoesDoFunil.tsx` (ao lado de "Ler Orçamento"), no card do negócio e na aba Fazer Orçamento.

### 7.8 Permissões e sigilo de custos (decisão 4a)
- O RBAC próprio do ERP (`admin`, `orcamentista`, `producao`, `financeiro`) e a tela `/login` do ERP são substituídos pelos papéis e pelo login do CRM.
- Cada tela da Gráfica declara `minRole` no `NAV_CATALOG`, e a rota cobra com `requireRole`:
  - Orçamentos e Produção: `agent`
  - Estoque e Compras: `agent`
  - Financeiro e Fiscal: `manager`
  - Cadastros técnicos e RKW: `manager`
- **Visibilidade de custos e margens no Orçamento (`4a`):** usuários com papel `agent` veem apenas o **preço final de venda** (unitário e total) e o **semáforo de margem** (Saudável, Atenção, Crítica). Custo hora RKW, detalhamento de custos de substrato/acabamento/insumos em R$, memória de cálculo de custos e percentual exato de margem/lucro só são exibidos e retornados pela API para papéis `manager`, `admin` e `owner`.

### 7.9 Tema
- O tema do CRM prevalece (tokens `--color-*`, claro e escuro por `data-theme`, cor do sidebar por empresa).
- As variáveis `--crm-*` dos componentes do ERP são mapeadas para os tokens do CRM em uma camada de compatibilidade no `globals.css`, para não reescrever 2.590 linhas do editor de uma vez. Os ícones `lucide-react` do ERP podem ficar (o CRM já depende de `lucide-react`).

### 7.10 Rodar localmente no Windows
- `scripts/windows/setup.ps1`: confere Docker e Node, roda `pnpm install`, `npx supabase start`, aplica migrations e seed, e gera `.env.local` a partir do `supabase status`.
- `scripts/windows/dev.ps1`: sobe `pnpm dev` na porta 3000.
- WAHA (WhatsApp) é **opcional** localmente. Sem ele, tudo funciona exceto o envio real no WhatsApp, que mostra aviso claro. Com ele, `docker compose -f docker-compose.local.yml up waha`.
- O agente de IA precisa de chave de provedor no `.env.local`. Sem chave, as telas de IA mostram o estado "não configurado" que o CRM já tem.

### 7.11 Decisões complementares (regras de interligação e revisão)
- **Travas rígidas de entrada nas etapas do funil (definidas pelo Daniel):**
  - **Acompanhar Proposta:** bloqueada na API (`PATCH /api/v1/leads/[id]` / movimentação de funil) e na UI se o negócio não tiver um orçamento técnico feito **e enviado via WhatsApp** (`enviado_whatsapp_em IS NOT NULL`). Em ambiente local sem WAHA configurado, o envio simulado/local só pode ser usado se explicitamente habilitado em modo dev, nunca deixando pular o orçamento.
  - **Em Produção:** bloqueada na API e na UI se o negócio não tiver uma **O.S. gerada** (`mg_ordens_servico`). Não existe coluna `"Sem O.S."` na tela de Produção — só entram em `/app/producao` Ordens de Serviço reais.
- **Sincronização no sentido funil → ERP:**
  - Negócio marcado como perdido → o orçamento vinculado vira `recusado`. A O.S., se existir, **não** é cancelada sozinha: ganha um aviso "negócio perdido no funil" para alguém decidir.
  - Card arrastado para trás → nada muda no orçamento nem na O.S.
  - Negócio apagado → `lead_id` fica nulo, e orçamento e O.S. continuam existindo.
  - Toda mudança feita pela sincronização leva um marcador de origem, para não disparar a sincronização de volta (evita laço).
- **Dados fiscais do cliente:** CNPJ, IE, IM e endereço estruturado ficam na **empresa** (`companies`) quando o cliente é pessoa jurídica. CPF e endereço ficam no **contato** quando é pessoa física. Os campos que faltarem entram por migration. Emitir NF-e, NFS-e ou boleto **exige** cliente vinculado. Se o orçamento só tem o nome digitado, o botão de emissão abre o "Salvar como contato" já preenchido e segue. Orçar, aprovar e produzir continuam livres.
- **Agente de IA:** nesta entrega ele não cria nem envia orçamentos técnicos. Continua lendo o catálogo como hoje.

## 8. Fases de entrega (cada uma termina com a validação visual do Daniel)

1. **Base:** cópia sem `.git`, deploys desligados, scripts Windows, Supabase local no ar, CRM abrindo em `localhost:3000` com login.
2. **Banco da Gráfica:** migrations `mg_*`, RLS, seed de presets e testes de RLS.
3. **Motor e cadastros:** engine com testes, Cadastros técnicos, RKW, boas-vindas com presets e importador Zênite.
4. **Orçamentos e ponte com Propostas:** editor técnico completo (com sigilo de custos para `agent`), cliente digitado na hora, geração/atualização de Proposta comercial do CRM (`/app/proposals`), PDF A4 rápido e configuração técnica no Catálogo.
5. **Integração com conversa, aceite e travas do funil:** botão Novo orçamento no Inbox/Funil, envio da Proposta pelo WhatsApp (único gatilho que libera **Acompanhar Proposta**), geração de O.S. no aceite (único gatilho que libera **Em Produção**) e travas na API/UI do funil.
6. **Produção:** Kanban exclusivamente de O.S. substituindo a Produção do CRM, imposição A4, mapa de etapas para o funil e baixa automática de estoque.
7. **Estoque, Compras, Financeiro Único e Fiscal:** Financeiro do ERP substituindo todo o financeiro antigo do CRM, leitor de boleto PDF, NF-e, NFS-e, boleto e Pix em homologação, e aba Vendas.
8. **Painel, relatórios e acabamento:** cards no painel, relatórios, QA visual em 1440×900 e push no repositório novo.

## 9. Deixado para quem constrói
- Nomes exatos de arquivos, hooks e componentes, e a divisão interna de cada migration.
- Usar `unpdf` (ERP) ou o `extractPdfText` com `pdfjs-dist` (CRM) no leitor de boleto. Preferir reaproveitar o do CRM se ele atender.
- Até onde levar a camada de compatibilidade de tema versus reescrever classes.
- A estratégia de testes de RLS, seguindo o padrão já existente no CRM (`vitest.db.config.ts`, `scripts/test-db.sh`).
- Como tratar testes herdados do CRM que já falhavam antes da cópia. Devem ser listados no primeiro relatório, não "consertados" às cegas.

## 10. Escolhas feitas pelo Antigravity (para o Daniel conferir)
- Prefixo `mg_` nas tabelas e grupo de menu chamado "Gráfica".
- Quando o atendente clica em "Gerar Proposta Comercial" num orçamento que só tem o nome do cliente digitado (sem negócio ainda), o sistema cria automaticamente o contato + negócio em um clique (já que `proposals` exige `lead_id`), mantendo o PDF/resumo rápido direto do orçamento livre sem criar negócio.
- Se um negócio com O.S. já ativa for marcado como perdido no funil, a O.S. mostra um alerta visual em vez de se cancelar sozinha.
- Dados fiscais PJ em `companies` e PF em `contacts`, exigindo vínculo apenas na hora de emitir NF-e/NFS-e/Boleto.
- Produtos do orçamento moram no Catálogo do CRM (`catalog_products`).
- WAHA e agente de IA opcionais no ambiente local; workflows de deploy removidos/desligados na cópia.
