import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import type { ReactNode } from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";

const uiHoisted = vi.hoisted(() => ({
  toastSuccess: vi.fn(),
  toastError: vi.fn(),
  toastInfo: vi.fn(),
  showApiError: vi.fn(),
}));

vi.mock("sonner", () => ({
  toast: {
    success: uiHoisted.toastSuccess,
    error: uiHoisted.toastError,
    info: uiHoisted.toastInfo,
  },
}));
vi.mock("@/components/feedback/ApiErrorToast", () => ({
  showApiError: uiHoisted.showApiError,
}));
vi.mock("@/lib/api/client", () => ({
  apiClient: {
    get: vi.fn(),
    post: vi.fn(),
    patch: vi.fn(),
    delete: vi.fn(),
  },
}));
vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: vi.fn(), refresh: vi.fn() }),
}));
vi.mock("next/link", () => ({
  default: ({
    href,
    children,
    ...rest
  }: {
    href: string;
    children: ReactNode;
    [k: string]: unknown;
  }) => (
    <a href={href} {...rest}>
      {children}
    </a>
  ),
}));
vi.mock("@/hooks/i18n/useT", () => ({ useT: () => (s: string) => s }));
vi.mock("@/hooks/i18n/useLocaleDeData", () => ({ useTagDeIdioma: () => "pt-BR" }));
vi.mock("@/hooks/auth/AuthProvider", () => ({
  useUser: () => ({ id: "user-1", is_platform_admin: false, support: false }),
  useActiveOrg: () => ({ role: "agent" }),
  usePermission: () => true,
  useMoedaDaOrgAtiva: () => "BRL",
}));
vi.mock("@/hooks/inbox/useProvas", () => ({
  useProvasDaConversa: () => ({ data: [] }),
}));
vi.mock("@/components/inbox/ModalEnviarProva", () => ({
  ModalEnviarProva: () => null,
}));
vi.mock("@/components/inbox/ModalImportarOrcamento", () => ({
  ModalImportarOrcamento: () => null,
}));
vi.mock("@/components/inbox/ModalAgendarInstalacao", () => ({
  ModalAgendarInstalacao: () => null,
}));
vi.mock("@/hooks/inbox/useAssignableMembers", () => ({
  useAssignableMembers: () => ({ data: [] }),
}));
vi.mock("@/hooks/kanban/useAssignableAgents", () => ({
  useAssignableAgents: () => ({ data: [] }),
}));
vi.mock("@/hooks/leads/useAtRiskLeads", () => ({
  useAtRiskLeads: () => ({ data: null }),
}));
vi.mock("@/hooks/leads/useReactivations", () => ({
  useReactivations: () => ({ data: [] }),
}));
vi.mock("@/hooks/leads/useLeadTimeline", () => ({
  useLeadTimeline: () => ({
    itens: [],
    chegouAoVivo: new Set<string>(),
    isLoading: false,
    isError: false,
    realtimeStatus: "connected",
    seguranca: { divergencias: 0 },
  }),
}));
vi.mock("@/components/kanban/ContatoDoNegocio", () => ({ ContatoDoNegocio: () => null }));
vi.mock("@/components/kanban/LeadFieldsForm", () => ({ LeadFieldsForm: () => null }));
vi.mock("@/components/kanban/TarefasDoNegocio", () => ({ TarefasDoNegocio: () => null }));
vi.mock("@/components/kanban/PropostasDoNegocio", () => ({ PropostasDoNegocio: () => null }));
vi.mock("@/components/kanban/ConversaNoDossie", () => ({ ConversaNoDossie: () => null }));
vi.mock("@/components/kanban/LeadTimeline", () => ({ LeadTimeline: () => null }));
vi.mock("@hello-pangea/dnd", () => ({
  DragDropContext: ({ children }: { children: ReactNode }) => <div>{children}</div>,
  Droppable: ({ children }: { children: (p: unknown, s: unknown) => ReactNode }) =>
    children(
      { innerRef: () => {}, droppableProps: {}, placeholder: null },
      { isDraggingOver: false },
    ),
  Draggable: ({ children }: { children: (p: unknown, s: unknown) => ReactNode }) =>
    children(
      { innerRef: () => {}, draggableProps: {}, dragHandleProps: {} },
      { isDragging: false },
    ),
}));
vi.mock("@/components/kanban/EditLeadDialog", () => ({ EditLeadDialog: () => null }));
vi.mock("@/components/kanban/MoveToOtherPipelineDialog", () => ({
  MoveToOtherPipelineDialog: () => null,
}));
vi.mock("@/components/kanban/StageColumn", () => ({
  StageColumn: ({
    leads,
    etapas,
    onMoverPara,
  }: {
    leads: Array<Record<string, unknown>>;
    etapas: Array<{ id: string; name: string }>;
    onMoverPara?: (lead: never, stageId: string) => void;
  }) => (
    <div>
      {leads.map((l) =>
        etapas.map((s) => (
          <button
            key={`${String(l.id)}-${s.id}`}
            type="button"
            onClick={() => onMoverPara?.(l as never, s.id)}
          >
            {`mover-${s.id}`}
          </button>
        )),
      )}
    </div>
  ),
}));

import { apiClient } from "@/lib/api/client";
import { ApiError } from "@/lib/api/types";
import {
  DEFAULT_CONFIG_FINANCEIRA_COMPLETA,
  DEFAULT_TENANT_EMPRESA,
  createBlankOrcamento,
} from "@/lib/metrikgraf/orcamentos/defaults";
import { calcularOrcamentoCompleto } from "@/lib/metrikgraf/orcamentos/calculator";
import { OrcamentosWorkspaceView } from "@/components/metrikgraf/orcamentos/OrcamentosWorkspaceView";
import { ConversaAcoesDoFunil } from "@/components/inbox/ConversaAcoesDoFunil";
import { LeadDossier } from "@/components/kanban/LeadDossier";
import { KanbanBoard } from "@/components/kanban/KanbanBoard";
import type { Stage } from "@/lib/kanban/types";
import type { Lead } from "@/lib/types/leads";

const EMPTY_CATALOG = { machines: [], substrates: [], finishes: [] };
const LEAD_ID = "55555555-5555-4555-8555-555555555555";
const CONTACT_ID = "66666666-6666-4666-8666-666666666666";
const CONVERSATION_ID = "77777777-7777-4777-8777-777777777777";
const ORC_ID = "99999999-9999-4999-8999-999999999999";

function makeSampleOrc() {
  const blank = createBlankOrcamento({
    nextNumeroSeq: 1005,
    cliente: null,
    produto: null,
    catalog: EMPTY_CATALOG,
  });
  return {
    ...blank,
    id: ORC_ID,
    isNew: false,
    leadId: LEAD_ID,
    contactId: CONTACT_ID,
    conversationId: CONVERSATION_ID,
    valorTotalCalculado: 480,
    cliente: {
      ...blank.cliente,
      clienteId: CONTACT_ID,
      nomeRazao: "Padaria Central",
      telefoneSolicitante: "(11) 98888-7777",
    },
  };
}

function makeQueryClient() {
  return new QueryClient({
    defaultOptions: {
      queries: { retry: false },
      mutations: { retry: false },
    },
  });
}

beforeEach(() => {
  vi.clearAllMocks();
});

describe("Task 5 UI — Enviar via WhatsApp, atalho Novo orçamento e toast Abrir Orçamento", () => {
  it("OrcamentosWorkspaceView chama POST /api/v1/mg/orcamentos/:id/enviar-whatsapp, desempacota { data } e exibe badges", async () => {
    const sample = makeSampleOrc();
    const calculatedSample = calcularOrcamentoCompleto(
      sample,
      EMPTY_CATALOG,
      DEFAULT_CONFIG_FINANCEIRA_COMPLETA,
    );
    const enviadoEm = "2026-11-29T12:15:00.000Z";

    vi.mocked(apiClient.get).mockResolvedValue({
      data: {
        orcamentos: [sample],
        tenantEmpresa: DEFAULT_TENANT_EMPRESA,
        configFinanceira: DEFAULT_CONFIG_FINANCEIRA_COMPLETA,
        clientes: [],
        tiposOrcamento: [],
        machines: [],
        substrates: [],
        finishes: [],
        podeVerCustos: true,
      },
    });
    vi.mocked(apiClient.patch).mockResolvedValue({
      data: { record: sample, calculated: calculatedSample },
    });
    vi.mocked(apiClient.post).mockImplementation(async (url: string) => {
      if (url.endsWith("/enviar-whatsapp")) {
        return {
          data: {
            orcamentoId: ORC_ID,
            codigoExibicao: sample.codigoExibicao,
            proposalId: "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa",
            contactId: CONTACT_ID,
            leadId: LEAD_ID,
            conversationId: CONVERSATION_ID,
            messageId: "msg-wa-1",
            enviadoEm,
            simulado: true,
            avancouEtapa: true,
            etapaNome: "Acompanhar Proposta",
            record: {
              ...sample,
              status: "enviado",
              enviadoWhatsappEm: enviadoEm,
              proposalId: "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa",
            },
          },
        };
      }
      return { data: { calculated: calculatedSample } };
    });

    render(<OrcamentosWorkspaceView podeVerCustos={true} />);

    await screen.findByText("Padaria Central");
    fireEvent.click(screen.getByText(sample.codigoExibicao));
    const btn = await screen.findByTestId("enviar-whatsapp-btn");
    fireEvent.click(btn);

    await waitFor(() =>
      expect(apiClient.post).toHaveBeenCalledWith(
        `/api/v1/mg/orcamentos/${ORC_ID}/enviar-whatsapp`,
        {},
      ),
    );

    await screen.findByTestId("whatsapp-enviado-badge");
    await screen.findByTestId("whatsapp-simulado-badge");
    await screen.findByTestId("whatsapp-etapa-badge");
    expect(screen.getByTestId("whatsapp-etapa-badge").textContent).toContain(
      "Card avançou para Acompanhar Proposta",
    );
    expect(uiHoisted.toastInfo).toHaveBeenCalledWith(
      "Envio WhatsApp registrado em modo simulado local.",
    );
  });

  it("OrcamentosWorkspaceView trata erro do /enviar-whatsapp via try/catch com extractMgApiError", async () => {
    const sample = makeSampleOrc();
    const calculatedSample = calcularOrcamentoCompleto(
      sample,
      EMPTY_CATALOG,
      DEFAULT_CONFIG_FINANCEIRA_COMPLETA,
    );

    vi.mocked(apiClient.get).mockResolvedValue({
      data: {
        orcamentos: [sample],
        tenantEmpresa: DEFAULT_TENANT_EMPRESA,
        configFinanceira: DEFAULT_CONFIG_FINANCEIRA_COMPLETA,
        clientes: [],
        tiposOrcamento: [],
        machines: [],
        substrates: [],
        finishes: [],
        podeVerCustos: true,
      },
    });
    vi.mocked(apiClient.patch).mockResolvedValue({
      data: { record: sample, calculated: calculatedSample },
    });
    vi.mocked(apiClient.post).mockImplementation(async (url: string) => {
      if (url.endsWith("/enviar-whatsapp")) {
        throw new ApiError(422, "validation_failed", undefined, "req-1", "WhatsApp desconectado.");
      }
      return { data: { calculated: calculatedSample } };
    });

    render(<OrcamentosWorkspaceView podeVerCustos={true} />);

    await screen.findByText("Padaria Central");
    fireEvent.click(screen.getByText(sample.codigoExibicao));
    const btn = await screen.findByTestId("enviar-whatsapp-btn");
    fireEvent.click(btn);

    await waitFor(() =>
      expect(uiHoisted.toastError).toHaveBeenCalledWith("WhatsApp desconectado."),
    );
    expect(btn).not.toBeDisabled();
  });

  it("ConversaAcoesDoFunil exibe botão Novo orçamento e toast com Abrir Orçamento quando 422 trava o funil", async () => {
    const qc = makeQueryClient();
    const assignSpy = vi.fn();
    Object.defineProperty(window, "location", {
      writable: true,
      value: { assign: assignSpy },
    });

    vi.mocked(apiClient.get).mockResolvedValue({
      data: {
        leads: [
          {
            id: LEAD_ID,
            title: "Folders Couché",
            status: "open",
            stage_id: "stage-orc",
            etapa_nome: "Fazer Orçamento",
            pipeline_id: "pipe-1",
            etapas_do_funil: [
              { id: "stage-orc", name: "Fazer Orçamento" },
              { id: "stage-acomp", name: "Acompanhar Proposta" },
            ],
          },
        ],
      },
    });
    vi.mocked(apiClient.post).mockRejectedValue(
      new ApiError(
        422,
        "mg_orcamento_nao_enviado_whatsapp",
        undefined,
        "req-2",
        "Para mover para Acompanhar Proposta, faça o orçamento e envie pelo WhatsApp primeiro.",
      ),
    );

    render(
      <QueryClientProvider client={qc}>
        <ConversaAcoesDoFunil contactId={CONTACT_ID} conversationId={CONVERSATION_ID} />
      </QueryClientProvider>,
    );

    const novoOrcLink = await screen.findByTestId("inbox-novo-orcamento-btn");
    expect(novoOrcLink).toHaveAttribute(
      "href",
      `/app/orcamentos?leadId=${LEAD_ID}&contactId=${CONTACT_ID}&conversationId=${CONVERSATION_ID}`,
    );

    fireEvent.click(screen.getByRole("button", { name: "Acompanhar Proposta" }));

    await waitFor(() => expect(uiHoisted.toastError).toHaveBeenCalledTimes(1));
    const [errMsg, opts] = uiHoisted.toastError.mock.calls[0] as [
      string,
      { action?: { label: string; onClick: () => void } },
    ];
    expect(errMsg).toContain("WhatsApp");
    expect(opts.action?.label).toBe("Abrir Orçamento");
    opts.action?.onClick();
    expect(assignSpy).toHaveBeenCalledWith(
      `/app/orcamentos?leadId=${LEAD_ID}&contactId=${CONTACT_ID}&conversationId=${CONVERSATION_ID}`,
    );
  });

  it("LeadDossier renderiza atalho Novo orçamento com leadId e contactId", () => {
    const qc = makeQueryClient();
    const lead = {
      id: LEAD_ID,
      title: "Cartões de Visita",
      contact_id: CONTACT_ID,
      contact_phone: "+5561999998888",
      value_cents: 50000,
      currency: "BRL",
      stage_id: "stage-orc",
      updated_at: "2026-11-29T10:00:00.000Z",
      conversa: { id: CONVERSATION_ID, preview: "Oi", last_message_at: "2026-11-29T10:00:00.000Z", unread: 0 },
    } as unknown as Lead;

    render(
      <QueryClientProvider client={qc}>
        <LeadDossier
          open
          onOpenChange={vi.fn()}
          lead={lead}
          pipelineId="pipe-1"
          stageName="Fazer Orçamento"
        />
      </QueryClientProvider>,
    );

    const link = screen.getByTestId("dossie-novo-orcamento-link");
    expect(link).toHaveAttribute(
      "href",
      `/app/orcamentos?leadId=${LEAD_ID}&contactId=${CONTACT_ID}&conversationId=${CONVERSATION_ID}`,
    );
  });

  it("KanbanBoard exibe toast acionável Abrir Orçamento quando move retorna 422 mg_os_obrigatoria_producao", async () => {
    const qc = makeQueryClient();
    const assignSpy = vi.fn();
    Object.defineProperty(window, "location", {
      writable: true,
      value: { assign: assignSpy },
    });

    vi.mocked(apiClient.post).mockRejectedValue(
      new ApiError(
        422,
        "mg_os_obrigatoria_producao",
        undefined,
        "req-3",
        "Um negócio só pode entrar Em Produção após a Ordem de Serviço (O.S.) ser gerada.",
      ),
    );

    const stages: Stage[] = [
      { id: "s1", name: "Fazer Orçamento", position: 1, is_won: false, is_lost: false } as Stage,
      { id: "s2", name: "Em Produção", position: 2, is_won: false, is_lost: false } as Stage,
    ];
    const leads = [
      {
        id: LEAD_ID,
        title: "Banner 1x1",
        stage_id: "s1",
        contact_id: CONTACT_ID,
        position_in_stage: 1000,
        updated_at: "2026-11-29T10:00:00.000Z",
      } as unknown as Lead,
    ];

    render(
      <QueryClientProvider client={qc}>
        <KanbanBoard pipelineId="pipe-1" stages={stages} leads={leads} />
      </QueryClientProvider>,
    );

    fireEvent.click(screen.getAllByRole("button", { name: "mover-s2" })[0]!);

    await waitFor(() => expect(uiHoisted.toastError).toHaveBeenCalledTimes(1));
    expect(uiHoisted.showApiError).not.toHaveBeenCalled();
    const [errMsg, opts] = uiHoisted.toastError.mock.calls[0] as [
      string,
      { action?: { label: string; onClick: () => void } },
    ];
    expect(errMsg).toContain("Ordem de Serviço");
    expect(opts.action?.label).toBe("Abrir Orçamento");
    opts.action?.onClick();
    expect(assignSpy).toHaveBeenCalledWith(
      `/app/orcamentos?leadId=${LEAD_ID}&contactId=${CONTACT_ID}`,
    );
  });
});
