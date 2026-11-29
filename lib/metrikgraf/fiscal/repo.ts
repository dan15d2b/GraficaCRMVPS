import { randomUUID } from "node:crypto";
import type { SupabaseClient } from "@supabase/supabase-js";
import { z } from "zod";
import { ApiError } from "@/lib/api/types";
import { audit } from "@/lib/audit";
import { encontrarContatoPorTelefone } from "@/lib/channels/contato-por-telefone";
import { normalizePhoneBR } from "@/lib/channels/phone-variants";
import { encontrarContatoPorCpfHash, encontrarContatoPorEmail } from "@/lib/contacts/conflito-unico";
import { camposCpfParaGravar, hashCpf } from "@/lib/contacts/cpf";
import { formatCnpj, normalizeCnpj } from "@/lib/crm-b2b/normalize";
import { assertOrgRecordExists, isUuid, RepoError } from "@/lib/metrikgraf/cadastros/repo";
import { buildIntegracoesFromRow } from "@/lib/metrikgraf/configuracoes/repo";
import {
  mapDocumentoFiscalRow,
} from "@/lib/metrikgraf/financeiro/repo";
import { emitirDocumentoFiscalOuCobranca } from "@/lib/metrikgraf/fiscal/engine";
import { DEFAULT_TENANT_EMPRESA } from "@/lib/metrikgraf/orcamentos/defaults";
import {
  formatCpfCnpj,
  isValidCnpjDigits,
  isValidCpfDigits,
  onlyDigits,
} from "@/lib/metrikgraf/validators/comercial";
import type {
  DocumentoFiscalCobrancaRecord,
  TenantEmpresaConfig,
} from "@/lib/metrikgraf/validators/erpSuite";

export const CODE_CLIENTE_FISCAL_OBRIGATORIO = "mg_cliente_fiscal_obrigatorio" as const;

export type ValidacaoClienteFiscalResult =
  | {
      ok: true;
      tipoPessoa: "PF" | "PJ";
      documento: string;
      razaoSocial: string;
      contactId: string | null;
      companyId: string | null;
      endereco: Record<string, unknown> | null;
      enderecoCompleto: string | null;
      ie: string | null;
      im: string | null;
    }
  | {
      ok: false;
      code: typeof CODE_CLIENTE_FISCAL_OBRIGATORIO;
      message: string;
      missingContact: boolean;
      missingDocument: boolean;
    };

function throwPgError(error: { code?: string; message?: string }, context: string): never {
  if (error.code === "23505") {
    throw new RepoError("conflict", "Já existe um cadastro com este CPF/CNPJ ou número.", 409);
  }
  if (error.code === "23503") {
    throw new RepoError("conflict", "Referência vinculada não encontrada na organização.", 409);
  }
  throw new RepoError("internal_error", `${context}: ${error.message ?? "erro desconhecido"}`, 500);
}

function formatEnderecoParts(row: Record<string, unknown>): string | null {
  const endJson =
    row.endereco_fiscal_json && typeof row.endereco_fiscal_json === "object"
      ? (row.endereco_fiscal_json as Record<string, unknown>)
      : null;

  const street = String(row.street ?? endJson?.logradouro ?? "").trim();
  const num = String(row.number ?? endJson?.numero ?? "").trim();
  const comp = String(row.complement ?? endJson?.complemento ?? "").trim();
  const dist = String(row.district ?? endJson?.bairro ?? "").trim();
  const city = String(row.city ?? endJson?.cidade ?? "").trim();
  const state = String(row.state ?? endJson?.uf ?? "").trim();
  const zip = String(row.zip_code ?? endJson?.cep ?? "").trim();

  const line1 = [street, num].filter(Boolean).join(", ");
  const cityUf = city && state ? `${city}/${state}` : city || state;
  const full = [line1, comp, dist, cityUf, zip ? `CEP ${zip}` : ""].filter(Boolean).join(" — ");
  return full || null;
}

function isValidFiscalDoc(raw: unknown): {
  valid: boolean;
  formatted: string | null;
  tipo: "PF" | "PJ" | null;
} {
  if (typeof raw !== "string" && typeof raw !== "number") {
    return { valid: false, formatted: null, tipo: null };
  }
  const str = String(raw).trim();
  if (!str) return { valid: false, formatted: null, tipo: null };
  const digits = onlyDigits(str);
  if (digits.length === 11 && isValidCpfDigits(digits)) {
    return { valid: true, formatted: formatCpfCnpj(digits), tipo: "PF" };
  }
  const normCnpj = normalizeCnpj(str);
  if (normCnpj) {
    return { valid: true, formatted: formatCnpj(normCnpj), tipo: "PJ" };
  }
  if (digits.length === 14 && isValidCnpjDigits(digits)) {
    return { valid: true, formatted: formatCpfCnpj(digits), tipo: "PJ" };
  }
  return { valid: false, formatted: null, tipo: null };
}

/**
 * Trava Fiscal para Cliente Avulso:
 * NF-e, NFS-e e Boleto exigem cliente vinculado (`contacts` PF ou `companies` PJ)
 * com CPF ou CNPJ válido persistido no banco.
 */
export async function validarClienteParaEmissaoFiscal(
  supabase: SupabaseClient,
  orgId: string,
  opts: { contactId: string | null; companyId?: string | null },
): Promise<ValidacaoClienteFiscalResult> {
  if (opts.companyId && isUuid(opts.companyId)) {
    const { data: compRow, error: compErr } = await supabase
      .from("companies")
      .select(
        "id, legal_name, trade_name, cnpj, normalized_cnpj, cpf_cnpj, inscricao_estadual, inscricao_municipal, endereco_fiscal_json, street, number, complement, district, city, state, zip_code",
      )
      .eq("organization_id", orgId)
      .eq("id", opts.companyId)
      .maybeSingle();

    if (compErr) throwPgError(compErr, "validar empresa para emissão fiscal");
    if (compRow) {
      const c = compRow as Record<string, unknown>;
      const checkDoc = isValidFiscalDoc(c.cpf_cnpj || c.cnpj || c.normalized_cnpj);
      if (!checkDoc.valid || !checkDoc.formatted) {
        return {
          ok: false,
          code: CODE_CLIENTE_FISCAL_OBRIGATORIO,
          message:
            "Empresa vinculada não possui CNPJ válido cadastrado para emissão fiscal/boleto.",
          missingContact: false,
          missingDocument: true,
        };
      }
      return {
        ok: true,
        tipoPessoa: "PJ",
        documento: checkDoc.formatted,
        razaoSocial: String(c.legal_name || c.trade_name || "Empresa Cliente"),
        contactId: opts.contactId ?? null,
        companyId: String(c.id),
        endereco:
          c.endereco_fiscal_json && typeof c.endereco_fiscal_json === "object"
            ? (c.endereco_fiscal_json as Record<string, unknown>)
            : null,
        enderecoCompleto: formatEnderecoParts(c),
        ie: c.inscricao_estadual ? String(c.inscricao_estadual) : null,
        im: c.inscricao_municipal ? String(c.inscricao_municipal) : null,
      };
    }
  }

  if (!opts.contactId || !isUuid(opts.contactId)) {
    return {
      ok: false,
      code: CODE_CLIENTE_FISCAL_OBRIGATORIO,
      message:
        "Cliente avulso sem cadastro vinculado no CRM. Complete os dados fiscais (PF em Contatos ou PJ em Empresas) para emitir NF-e, NFS-e ou Boleto.",
      missingContact: true,
      missingDocument: true,
    };
  }

  const { data: contactRow, error: contactErr } = await supabase
    .from("contacts")
    .select(
      "id, person_id, name, display_name, cpf_cnpj, inscricao_estadual, inscricao_municipal, endereco_fiscal_json, street, number, complement, district, city, state, zip_code, is_merged_into",
    )
    .eq("organization_id", orgId)
    .eq("id", opts.contactId)
    .is("is_merged_into", null)
    .maybeSingle();

  if (contactErr) throwPgError(contactErr, "validar contato para emissão fiscal");
  if (!contactRow) {
    return {
      ok: false,
      code: CODE_CLIENTE_FISCAL_OBRIGATORIO,
      message:
        "Contato não encontrado na organização. Vincule um cliente PF ou PJ completo para emitir o documento.",
      missingContact: true,
      missingDocument: true,
    };
  }

  const ct = contactRow as Record<string, unknown>;
  const contactDocCheck = isValidFiscalDoc(ct.cpf_cnpj);

  if (!contactDocCheck.valid && ct.person_id && isUuid(ct.person_id)) {
    const { data: cpRow, error: cpErr } = await supabase
      .from("company_people")
      .select("company_id")
      .eq("organization_id", orgId)
      .eq("person_id", String(ct.person_id))
      .order("is_primary", { ascending: false })
      .limit(1)
      .maybeSingle();

    if (cpErr) throwPgError(cpErr, "consultar vínculo empresa-pessoa");
    const linkedCompanyId = (cpRow as { company_id?: string } | null)?.company_id;
    if (linkedCompanyId) {
      return validarClienteParaEmissaoFiscal(supabase, orgId, {
        contactId: String(ct.id),
        companyId: linkedCompanyId,
      });
    }
  }

  if (!contactDocCheck.valid || !contactDocCheck.formatted || !contactDocCheck.tipo) {
    return {
      ok: false,
      code: CODE_CLIENTE_FISCAL_OBRIGATORIO,
      message:
        "O contato vinculado não possui CPF ou CNPJ válido cadastrado. Complete o documento fiscal para continuar.",
      missingContact: false,
      missingDocument: true,
    };
  }

  return {
    ok: true,
    tipoPessoa: contactDocCheck.tipo,
    documento: contactDocCheck.formatted,
    razaoSocial: String(ct.display_name || ct.name || "Cliente"),
    contactId: String(ct.id),
    companyId: null,
    endereco:
      ct.endereco_fiscal_json && typeof ct.endereco_fiscal_json === "object"
        ? (ct.endereco_fiscal_json as Record<string, unknown>)
        : null,
    enderecoCompleto: formatEnderecoParts(ct),
    ie: ct.inscricao_estadual ? String(ct.inscricao_estadual) : null,
    im: ct.inscricao_municipal ? String(ct.inscricao_municipal) : null,
  };
}

const VincularClienteFiscalSchema = z.object({
  tipoPessoa: z.enum(["PF", "PJ"]).default("PJ"),
  osId: z.string().uuid().nullable().optional().default(null),
  orcamentoId: z.string().uuid().nullable().optional().default(null),
  financeiroLancamentoId: z.string().uuid().nullable().optional().default(null),
  contactId: z.string().uuid().nullable().optional().default(null),
  companyId: z.string().uuid().nullable().optional().default(null),
  nomeRazao: z.string().trim().min(2, "Informe o Nome completo ou Razão Social.").max(200),
  nomeFantasia: z.string().trim().max(180).nullable().optional().default(null),
  cpfCnpj: z.string().trim().min(11, "Informe CPF (11 dígitos) ou CNPJ (14 dígitos) válido."),
  inscricaoEstadual: z.string().trim().max(40).nullable().optional().default(null),
  inscricaoMunicipal: z.string().trim().max(40).nullable().optional().default(null),
  email: z.string().trim().max(200).nullable().optional().default(null),
  telefone: z.string().trim().max(40).nullable().optional().default(null),
  cep: z.string().trim().max(16).nullable().optional().default(null),
  logradouro: z.string().trim().max(200).nullable().optional().default(null),
  numero: z.string().trim().max(40).nullable().optional().default(null),
  complemento: z.string().trim().max(120).nullable().optional().default(null),
  bairro: z.string().trim().max(120).nullable().optional().default(null),
  cidade: z.string().trim().max(120).nullable().optional().default(null),
  uf: z.string().trim().max(2).nullable().optional().default(null),
});

export async function vincularDadosFiscaisCliente(
  supabase: SupabaseClient,
  orgId: string,
  userId: string,
  rawInput: unknown,
  opts?: { requestId?: string },
): Promise<{
  tipoPessoa: "PF" | "PJ";
  contactId: string | null;
  companyId: string | null;
  cpfCnpj: string;
  razaoSocial: string;
}> {
  const parsed = VincularClienteFiscalSchema.safeParse(rawInput);
  if (!parsed.success) {
    throw new RepoError(
      "validation_failed",
      parsed.error.issues[0]?.message ?? "Dados fiscais do cliente inválidos.",
      422,
    );
  }
  const d = parsed.data;

  await Promise.all([
    assertOrgRecordExists(supabase, "mg_ordens_servico", d.osId, orgId, "Ordem de Serviço"),
    assertOrgRecordExists(supabase, "mg_orcamentos", d.orcamentoId, orgId, "Orçamento"),
    assertOrgRecordExists(
      supabase,
      "mg_financeiro_lancamentos",
      d.financeiroLancamentoId,
      orgId,
      "Lançamento financeiro",
    ),
    assertOrgRecordExists(supabase, "companies", d.companyId, orgId, "Empresa"),
  ]);

  if (d.contactId) {
    if (!isUuid(d.contactId)) {
      throw new RepoError("validation_failed", "Contato inválido.", 422);
    }
    const { data: ctAlive, error: ctAliveErr } = await supabase
      .from("contacts")
      .select("id")
      .eq("id", d.contactId)
      .eq("organization_id", orgId)
      .is("is_merged_into", null)
      .maybeSingle();
    if (ctAliveErr) throwPgError(ctAliveErr, "validar Contato");
    if (!ctAlive) {
      throw new RepoError("not_found", "Contato não encontrado(a) para esta organização.", 404);
    }
  }

  const rawDoc = d.cpfCnpj.trim();
  const digits = onlyDigits(rawDoc);
  let docFormatted: string;
  let normalizedCnpj: string | null = null;

  if (d.tipoPessoa === "PF") {
    if (digits.length !== 11 || !isValidCpfDigits(digits)) {
      throw new RepoError("validation_failed", "CPF inválido. Confira os 11 dígitos.", 422);
    }
    docFormatted = formatCpfCnpj(digits);
  } else {
    normalizedCnpj = normalizeCnpj(rawDoc);
    if (!normalizedCnpj) {
      throw new RepoError(
        "validation_failed",
        "CNPJ inválido. Confira os 14 caracteres e dígitos verificadores.",
        422,
      );
    }
    docFormatted = formatCnpj(normalizedCnpj);
  }

  const emailNorm =
    d.email && /^[^@\s]+@[^@\s]+\.[^@\s]+$/i.test(d.email.trim()) ? d.email.trim() : null;
  const phoneNorm = d.telefone ? normalizePhoneBR(d.telefone) : null;
  const zipClean = d.cep ? onlyDigits(d.cep).slice(0, 8) || null : null;
  const ufClean = d.uf ? d.uf.trim().toUpperCase().slice(0, 2) || null : null;

  const enderecoFiscalJson = {
    cep: zipClean,
    logradouro: d.logradouro ?? null,
    numero: d.numero ?? null,
    complemento: d.complemento ?? null,
    bairro: d.bairro ?? null,
    cidade: d.cidade ?? null,
    uf: ufClean,
  };
  const enderecoCompleto = formatEnderecoParts({
    endereco_fiscal_json: enderecoFiscalJson,
  });

  let savedContactId: string | null = d.contactId ?? null;
  let savedCompanyId: string | null = d.companyId ?? null;

  if (d.tipoPessoa === "PF") {
    const cpfFields = await camposCpfParaGravar(supabase, digits);
    const contactPayload = {
      name: d.nomeRazao,
      display_name: d.nomeRazao,
      cpf_cnpj: docFormatted,
      inscricao_estadual: d.inscricaoEstadual ?? null,
      inscricao_municipal: d.inscricaoMunicipal ?? null,
      endereco_fiscal_json: enderecoFiscalJson,
      street: d.logradouro ?? null,
      number: d.numero ?? null,
      complement: d.complemento ?? null,
      district: d.bairro ?? null,
      city: d.cidade ?? null,
      state: ufClean,
      zip_code: zipClean,
      ...(emailNorm ? { email: emailNorm } : {}),
      ...(phoneNorm ? { phone_number: phoneNorm } : {}),
      ...cpfFields,
    };

    if (!savedContactId) {
      const foundCpf = await encontrarContatoPorCpfHash(supabase, orgId, hashCpf(digits));
      if (foundCpf) savedContactId = foundCpf.id;
      else if (phoneNorm) {
        const foundPhone = await encontrarContatoPorTelefone(supabase, orgId, phoneNorm);
        if (foundPhone) savedContactId = foundPhone.id;
      }
      if (!savedContactId && emailNorm) {
        const foundEmail = await encontrarContatoPorEmail(supabase, orgId, emailNorm);
        if (foundEmail) savedContactId = foundEmail.id;
      }
    }

    if (savedContactId) {
      const { error: updCtErr } = await supabase
        .from("contacts")
        .update(contactPayload)
        .eq("organization_id", orgId)
        .eq("id", savedContactId)
        .is("is_merged_into", null);
      if (updCtErr) throwPgError(updCtErr, "atualizar dados fiscais do contato");
    } else {
      const { data: insCt, error: insCtErr } = await supabase
        .from("contacts")
        .insert({
          organization_id: orgId,
          contact_type: "cliente",
          source: "manual",
          created_by_user_id: userId,
          ...contactPayload,
        })
        .select("id")
        .single();
      if (insCtErr || !insCt) throwPgError(insCtErr ?? {}, "cadastrar contato fiscal PF");
      savedContactId = String((insCt as { id: string }).id);
    }
  } else {
    // PJ -> tabela companies
    if (!savedCompanyId && normalizedCnpj) {
      const { data: existingComp, error: compLookupErr } = await supabase
        .from("companies")
        .select("id")
        .eq("organization_id", orgId)
        .eq("normalized_cnpj", normalizedCnpj)
        .maybeSingle();
      if (compLookupErr) throwPgError(compLookupErr, "consultar empresa por CNPJ");
      if (existingComp) savedCompanyId = String((existingComp as { id: string }).id);
    }

    const companyPayload = {
      legal_name: d.nomeRazao,
      trade_name: d.nomeFantasia || d.nomeRazao,
      cnpj: docFormatted,
      normalized_cnpj: normalizedCnpj,
      cpf_cnpj: docFormatted,
      inscricao_estadual: d.inscricaoEstadual || "ISENTO",
      inscricao_municipal: d.inscricaoMunicipal ?? null,
      endereco_fiscal_json: enderecoFiscalJson,
      street: d.logradouro ?? null,
      number: d.numero ?? null,
      complement: d.complemento ?? null,
      district: d.bairro ?? null,
      city: d.cidade ?? null,
      state: ufClean,
      zip_code: zipClean,
      ...(emailNorm ? { email: emailNorm } : {}),
      ...(phoneNorm ? { phone: phoneNorm } : {}),
    };

    if (savedCompanyId) {
      const { error: updCompErr } = await supabase
        .from("companies")
        .update(companyPayload)
        .eq("organization_id", orgId)
        .eq("id", savedCompanyId);
      if (updCompErr) throwPgError(updCompErr, "atualizar cadastro fiscal da empresa");
    } else {
      const { data: insComp, error: insCompErr } = await supabase
        .from("companies")
        .insert({
          organization_id: orgId,
          enrichment_status: "pending",
          created_by: userId,
          ...companyPayload,
        })
        .select("id")
        .single();
      if (insCompErr || !insComp) throwPgError(insCompErr ?? {}, "cadastrar empresa fiscal PJ");
      savedCompanyId = String((insComp as { id: string }).id);
    }

    // Garante vínculo no CRM contact se solicitado/vinculado
    if (savedContactId) {
      const { error: ctUpdErr } = await supabase
        .from("contacts")
        .update({
          cpf_cnpj: docFormatted,
          inscricao_estadual: d.inscricaoEstadual || "ISENTO",
          inscricao_municipal: d.inscricaoMunicipal ?? null,
          endereco_fiscal_json: enderecoFiscalJson,
        })
        .eq("organization_id", orgId)
        .eq("id", savedContactId)
        .is("is_merged_into", null);
      if (ctUpdErr) throwPgError(ctUpdErr, "atualizar resumo fiscal no contato vinculado");
    }
  }

  const nowIso = new Date().toISOString();

  if (d.osId) {
    const { data: osRow, error: osSelErr } = await supabase
      .from("mg_ordens_servico")
      .select("id, cliente_snapshot_json")
      .eq("organization_id", orgId)
      .eq("id", d.osId)
      .maybeSingle();
    if (osSelErr) throwPgError(osSelErr, "carregar O.S. para vínculo fiscal");
    if (osRow) {
      const prevSnap =
        (osRow as { cliente_snapshot_json?: Record<string, unknown> }).cliente_snapshot_json ?? {};
      const { error: osUpdErr } = await supabase
        .from("mg_ordens_servico")
        .update({
          ...(savedContactId ? { contact_id: savedContactId } : {}),
          cliente_snapshot_json: {
            ...prevSnap,
            ...(savedContactId ? { clienteId: savedContactId } : {}),
            ...(savedCompanyId ? { companyId: savedCompanyId } : {}),
            tipoPessoa: d.tipoPessoa,
            nomeRazao: d.nomeRazao,
            nomeFantasia: d.nomeFantasia ?? prevSnap.nomeFantasia ?? null,
            cpfCnpj: docFormatted,
            inscricaoEstadual: d.inscricaoEstadual ?? prevSnap.inscricaoEstadual ?? null,
            inscricaoMunicipal: d.inscricaoMunicipal ?? prevSnap.inscricaoMunicipal ?? null,
            enderecoCompleto: enderecoCompleto ?? prevSnap.enderecoCompleto ?? null,
          },
          updated_at: nowIso,
        })
        .eq("organization_id", orgId)
        .eq("id", d.osId);
      if (osUpdErr) throwPgError(osUpdErr, "vincular cadastro fiscal na O.S.");
    }
  }

  if (d.orcamentoId) {
    const { data: orcRow, error: orcSelErr } = await supabase
      .from("mg_orcamentos")
      .select("id, cliente_snapshot_json")
      .eq("organization_id", orgId)
      .eq("id", d.orcamentoId)
      .maybeSingle();
    if (orcSelErr) throwPgError(orcSelErr, "carregar orçamento para vínculo fiscal");
    if (orcRow) {
      const prevSnap =
        (orcRow as { cliente_snapshot_json?: Record<string, unknown> }).cliente_snapshot_json ?? {};
      const { error: orcUpdErr } = await supabase
        .from("mg_orcamentos")
        .update({
          ...(savedContactId ? { contact_id: savedContactId } : {}),
          cliente_nome: d.nomeRazao,
          cliente_documento: docFormatted,
          cliente_snapshot_json: {
            ...prevSnap,
            ...(savedContactId ? { clienteId: savedContactId } : {}),
            ...(savedCompanyId ? { companyId: savedCompanyId } : {}),
            tipoPessoa: d.tipoPessoa,
            nomeRazao: d.nomeRazao,
            cpfCnpj: docFormatted,
            inscricaoEstadual: d.inscricaoEstadual ?? prevSnap.inscricaoEstadual ?? null,
            inscricaoMunicipal: d.inscricaoMunicipal ?? prevSnap.inscricaoMunicipal ?? null,
            enderecoCompleto: enderecoCompleto ?? prevSnap.enderecoCompleto ?? null,
          },
          updated_at: nowIso,
        })
        .eq("organization_id", orgId)
        .eq("id", d.orcamentoId);
      if (orcUpdErr) throwPgError(orcUpdErr, "vincular cadastro fiscal no orçamento");
    }
  }

  if (d.financeiroLancamentoId) {
    const { error: finUpdErr } = await supabase
      .from("mg_financeiro_lancamentos")
      .update({
        ...(savedContactId ? { contact_id: savedContactId } : {}),
        ...(savedCompanyId ? { company_id: savedCompanyId } : {}),
        entidade_nome: d.nomeRazao,
        entidade_cnpj: docFormatted,
        updated_at: nowIso,
      })
      .eq("organization_id", orgId)
      .eq("id", d.financeiroLancamentoId);
    if (finUpdErr) throwPgError(finUpdErr, "vincular cadastro fiscal no título financeiro");
  }

  await audit({
    action: "mg.fiscal_cliente_linked",
    actorUserId: userId,
    organizationId: orgId,
    resourceType: d.tipoPessoa === "PJ" ? "companies" : "contacts",
    resourceId: d.tipoPessoa === "PJ" ? savedCompanyId : savedContactId,
    requestId: opts?.requestId ?? randomUUID(),
    metadata: {
      tipo_pessoa: d.tipoPessoa,
      os_id: d.osId ?? null,
      orcamento_id: d.orcamentoId ?? null,
      financeiro_lancamento_id: d.financeiroLancamentoId ?? null,
    },
  });

  return {
    tipoPessoa: d.tipoPessoa,
    contactId: savedContactId,
    companyId: savedCompanyId,
    cpfCnpj: docFormatted,
    razaoSocial: d.nomeRazao,
  };
}

const EmitirFiscalSchema = z.object({
  tipo_documento: z.enum(["nfe", "nfse", "boleto"]),
  os_id: z.string().uuid().nullable().optional().default(null),
  os_codigo: z.string().trim().max(40).nullable().optional().default(null),
  financeiro_lancamento_id: z.string().uuid().nullable().optional().default(null),
  contact_id: z.string().uuid().nullable().optional().default(null),
  company_id: z.string().uuid().nullable().optional().default(null),
  valor_total: z.number().finite().positive("Valor do documento deve ser maior que zero."),
  data_vencimento: z.string().trim().optional(),
  ncm: z.string().trim().max(16).optional(),
  cfop: z.string().trim().max(8).optional(),
  codigo_servico: z.string().trim().max(24).optional(),
  descricao_itens: z.string().trim().min(2).max(500).default("Serviços gráficos / comunicação visual"),
  emitido_por: z.string().trim().max(120).optional(),
  cliente: z
    .object({
      clienteId: z.string().nullable().optional(),
      companyId: z.string().nullable().optional(),
      nomeRazao: z.string().optional(),
      cpfCnpj: z.string().nullable().optional(),
      tipoPessoa: z.enum(["PF", "PJ"]).optional(),
      telefoneSolicitante: z.string().nullable().optional(),
      email: z.string().nullable().optional(),
      enderecoCompleto: z.string().nullable().optional(),
    })
    .optional(),
});

export async function emitirDocumentoFiscalOuBoleto(
  supabase: SupabaseClient,
  admin: SupabaseClient,
  orgId: string,
  userId: string,
  rawInput: unknown,
  opts?: { requestId?: string; usuarioNome?: string },
): Promise<{
  documento: DocumentoFiscalCobrancaRecord;
  avisoProvedor: string | null;
  financeiroLancamentoId: string | null;
}> {
  const parsed = EmitirFiscalSchema.safeParse(rawInput);
  if (!parsed.success) {
    throw new RepoError(
      "validation_failed",
      parsed.error.issues[0]?.message ?? "Payload inválido para emissão fiscal.",
      422,
    );
  }
  const d = parsed.data;

  await Promise.all([
    assertOrgRecordExists(supabase, "mg_ordens_servico", d.os_id, orgId, "Ordem de Serviço"),
    assertOrgRecordExists(
      supabase,
      "mg_financeiro_lancamentos",
      d.financeiro_lancamento_id,
      orgId,
      "Lançamento financeiro",
    ),
    assertOrgRecordExists(supabase, "companies", d.company_id, orgId, "Empresa"),
  ]);

  let resolvedContactId: string | null = d.contact_id ?? null;
  let resolvedCompanyId: string | null = d.company_id ?? null;
  let resolvedOsCodigo: string | null = d.os_codigo ?? null;
  let clienteSnapshot: Record<string, unknown> = d.cliente ? { ...d.cliente } : {};

  if (d.os_id) {
    const { data: osRow, error: osErr } = await supabase
      .from("mg_ordens_servico")
      .select("id, codigo_exibicao, contact_id, cliente_snapshot_json")
      .eq("organization_id", orgId)
      .eq("id", d.os_id)
      .maybeSingle();
    if (osErr) throwPgError(osErr, "consultar Ordem de Serviço para emissão");
    if (osRow) {
      const osRec = osRow as Record<string, unknown>;
      const snap =
        osRec.cliente_snapshot_json && typeof osRec.cliente_snapshot_json === "object"
          ? (osRec.cliente_snapshot_json as Record<string, unknown>)
          : {};
      clienteSnapshot = { ...clienteSnapshot, ...snap };
      resolvedOsCodigo = resolvedOsCodigo || (osRec.codigo_exibicao ? String(osRec.codigo_exibicao) : null);
      if (!resolvedContactId && osRec.contact_id) resolvedContactId = String(osRec.contact_id);
      if (!resolvedCompanyId && typeof snap.companyId === "string" && isUuid(snap.companyId)) {
        resolvedCompanyId = snap.companyId;
      }
    }
  }

  if (d.financeiro_lancamento_id) {
    const { data: finRow, error: finErr } = await supabase
      .from("mg_financeiro_lancamentos")
      .select("id, contact_id, company_id, entidade_nome, entidade_cnpj")
      .eq("organization_id", orgId)
      .eq("id", d.financeiro_lancamento_id)
      .maybeSingle();
    if (finErr) throwPgError(finErr, "consultar lançamento financeiro para emissão");
    if (finRow) {
      const f = finRow as Record<string, unknown>;
      if (!resolvedContactId && f.contact_id) resolvedContactId = String(f.contact_id);
      if (!resolvedCompanyId && f.company_id) resolvedCompanyId = String(f.company_id);
      if (!clienteSnapshot.nomeRazao && f.entidade_nome) {
        clienteSnapshot.nomeRazao = String(f.entidade_nome);
      }
      if (!clienteSnapshot.cpfCnpj && f.entidade_cnpj) {
        clienteSnapshot.cpfCnpj = String(f.entidade_cnpj);
      }
    }
  }

  // Validação obrigatória no banco (Trava para cliente avulso / sem CPF-CNPJ válido)
  const validacao = await validarClienteParaEmissaoFiscal(supabase, orgId, {
    contactId: resolvedContactId,
    companyId: resolvedCompanyId,
  });

  if (!validacao.ok) {
    throw new ApiError(
      422,
      CODE_CLIENTE_FISCAL_OBRIGATORIO,
      {
        missingContact: validacao.missingContact,
        missingDocument: validacao.missingDocument,
        contactId: validacao.missingContact ? null : resolvedContactId,
        companyId: resolvedCompanyId,
        osId: d.os_id,
        financeiroLancamentoId: d.financeiro_lancamento_id,
        clienteSnapshot,
      },
      opts?.requestId ?? "",
      validacao.message,
    );
  }

  const [orgRes, intRes] = await Promise.all([
    supabase
      .from("organizations")
      .select("id, display_name, legal_name, cnpj")
      .eq("id", orgId)
      .maybeSingle(),
    admin
      .from("mg_integracoes")
      .select("*")
      .eq("organization_id", orgId)
      .maybeSingle(),
  ]);

  if (orgRes.error) throwPgError(orgRes.error, "consultar emitente organização");
  if (intRes.error) throwPgError(intRes.error, "consultar parâmetros fiscais da organização");

  const orgRow = (orgRes.data as Record<string, unknown> | null) ?? null;
  const intRow = (intRes.data as Record<string, unknown> | null) ?? null;

  const { runtime: integracoes, hasFiscalCreds, hasBoletoCreds } = buildIntegracoesFromRow(
    intRow,
    true,
  );

  const regimeRaw = String(intRow?.regime_tributario ?? "simples_nacional");
  const regimeTributario =
    regimeRaw === "lucro_presumido" || regimeRaw === "mei" || regimeRaw === "lucro_real"
      ? regimeRaw
      : ("simples_nacional" as const);
  const iePersistida = intRow?.inscricao_estadual ? String(intRow.inscricao_estadual).trim() : "";
  const enderecoPersistido = intRow?.endereco_completo
    ? String(intRow.endereco_completo).trim()
    : "";

  const empresa: TenantEmpresaConfig = {
    nomeFantasia: String(orgRow?.display_name ?? DEFAULT_TENANT_EMPRESA.nomeFantasia),
    razaoSocial: String(
      orgRow?.legal_name ?? orgRow?.display_name ?? DEFAULT_TENANT_EMPRESA.razaoSocial,
    ),
    cnpj: String(orgRow?.cnpj ?? DEFAULT_TENANT_EMPRESA.cnpj),
    inscricaoEstadual: iePersistida || "ISENTO",
    inscricaoMunicipal: intRow?.inscricao_municipal ? String(intRow.inscricao_municipal) : "",
    cnae: intRow?.cnae ? String(intRow.cnae) : "",
    regimeTributario,
    telefoneWhatsapp: intRow?.email_comercial ? String(intRow.email_comercial) : "",
    emailComercial: intRow?.email_comercial ? String(intRow.email_comercial) : "",
    enderecoCompleto:
      enderecoPersistido ||
      [
        intRow?.cidade && intRow?.uf
          ? `${intRow.cidade}/${intRow.uf}`
          : intRow?.cidade
            ? String(intRow.cidade)
            : "",
        intRow?.cep ? `CEP ${intRow.cep}` : "",
      ]
        .filter(Boolean)
        .join(" • ") ||
      DEFAULT_TENANT_EMPRESA.enderecoCompleto,
    cidade: intRow?.cidade ? String(intRow.cidade) : "Brasília",
    uf: intRow?.uf ? String(intRow.uf) : "DF",
    cep: intRow?.cep ? String(intRow.cep) : "",
    logoUrl: null,
    alertaVencimentoDias: 3,
    exigirLogin: true,
  };

  let linkedFinId: string | null = d.financeiro_lancamento_id ?? null;

  const engineResult = emitirDocumentoFiscalOuCobranca({
    tipoDocumento: d.tipo_documento,
    empresa,
    integracoes,
    hasFiscalCreds,
    hasBoletoCreds,
    cliente: {
      id: validacao.companyId ?? validacao.contactId,
      nomeRazao: validacao.razaoSocial,
      cpfCnpj: validacao.documento,
      inscricaoEstadual: validacao.ie,
      inscricaoMunicipal: validacao.im,
      enderecoCompleto: validacao.enderecoCompleto,
    },
    valorTotal: d.valor_total,
    dataVencimento: d.data_vencimento,
    ncm: d.ncm,
    cfop: d.cfop,
    codigoServico: d.codigo_servico,
    descricaoItens: d.descricao_itens,
    osId: d.os_id,
    osCodigo: resolvedOsCodigo,
    financeiroLancamentoId: linkedFinId,
    emitidoPor: d.emitido_por || opts?.usuarioNome || "Sistema",
  });

  if (!engineResult.ok) {
    throw new RepoError("validation_failed", engineResult.error ?? "Erro de validação fiscal.", 422);
  }

  const generatedDoc = engineResult.documento;

  if (d.tipo_documento === "boleto" && !linkedFinId) {
    const todayIso = new Date().toISOString().slice(0, 10);
    const dueIso = generatedDoc.data_vencimento || todayIso;
    const { data: finCreated, error: finInsErr } = await supabase
      .from("mg_financeiro_lancamentos")
      .insert({
        organization_id: orgId,
        tipo: "receber",
        origem: d.os_id ? "os_pagamento" : "manual",
        os_id: d.os_id ?? null,
        contact_id: validacao.contactId,
        company_id: validacao.companyId,
        entidade_nome: validacao.razaoSocial,
        entidade_cnpj: validacao.documento,
        descricao: `${resolvedOsCodigo ? `${resolvedOsCodigo} — ` : ""}Boleto #${generatedDoc.numero}`,
        categoria: "Cobrança / Boletos",
        forma_pagamento: "BoletoPJ",
        valor_bruto: generatedDoc.valor_total,
        taxa_pct: 0,
        valor_liquido: generatedDoc.valor_total,
        data_emissao: todayIso,
        data_vencimento: dueIso,
        status: "pendente",
        linha_digitavel: generatedDoc.linha_digitavel ?? null,
        codigo_barras: generatedDoc.codigo_barras ?? null,
        banco_nome: generatedDoc.provedor,
      })
      .select("id")
      .single();

    if (finInsErr || !finCreated) throwPgError(finInsErr ?? {}, "criar conta a receber do boleto");
    linkedFinId = String((finCreated as { id: string }).id);
  }

  const { data: docInserted, error: docErr } = await supabase
    .from("mg_documentos_fiscais")
    .insert({
      organization_id: orgId,
      tipo_documento: generatedDoc.tipo_documento,
      os_id: d.os_id ?? null,
      os_codigo: resolvedOsCodigo,
      financeiro_lancamento_id: linkedFinId,
      contact_id: validacao.contactId,
      company_id: validacao.companyId,
      cliente_nome: generatedDoc.cliente_nome,
      cliente_documento: generatedDoc.cliente_documento ?? null,
      provedor: generatedDoc.provedor,
      ambiente: generatedDoc.ambiente,
      numero: generatedDoc.numero,
      serie: generatedDoc.serie,
      chave_acesso: generatedDoc.chave_acesso ?? null,
      protocolo: generatedDoc.protocolo ?? null,
      linha_digitavel: generatedDoc.linha_digitavel ?? null,
      codigo_barras: generatedDoc.codigo_barras ?? null,
      pix_copia_cola: generatedDoc.pix_copia_cola ?? null,
      valor_total: generatedDoc.valor_total,
      data_vencimento: generatedDoc.data_vencimento ?? null,
      ncm: generatedDoc.ncm ?? null,
      cfop: generatedDoc.cfop ?? null,
      codigo_servico: generatedDoc.codigo_servico ?? null,
      descricao_itens: generatedDoc.descricao_itens,
      status: generatedDoc.status,
      xml_conteudo: generatedDoc.xml_conteudo ?? null,
      mensagem_retorno: generatedDoc.mensagem_retorno,
      emitido_por: generatedDoc.emitido_por,
    })
    .select("*")
    .single();

  if (docErr || !docInserted) throwPgError(docErr ?? {}, "gravar documento fiscal emitido");

  if (generatedDoc.tipo_documento === "nfe" || generatedDoc.tipo_documento === "nfse") {
    const seqUpdate: Record<string, unknown> =
      generatedDoc.tipo_documento === "nfe"
        ? {
            organization_id: orgId,
            sefaz_proximo_numero_nfe: integracoes.sefazProximoNumeroNfe + 1,
            updated_at: new Date().toISOString(),
          }
        : {
            organization_id: orgId,
            nfse_proximo_numero: integracoes.nfseProximoNumero + 1,
            updated_at: new Date().toISOString(),
          };
    const { error: seqErr } = await admin
      .from("mg_integracoes")
      .upsert(seqUpdate, { onConflict: "organization_id" })
      .eq("organization_id", orgId);
    if (seqErr) throwPgError(seqErr, "incrementar numeração fiscal");
  }

  const mappedDoc = mapDocumentoFiscalRow({
    ...(docInserted as Record<string, unknown>),
    cliente_endereco: validacao.enderecoCompleto,
    cliente_ie: validacao.ie ?? "ISENTO",
    cliente_im: validacao.im,
  });

  await audit({
    action: "mg.fiscal_documento_emitted",
    actorUserId: userId,
    organizationId: orgId,
    resourceType: "mg_documentos_fiscais",
    resourceId: mappedDoc.id,
    requestId: opts?.requestId ?? randomUUID(),
    metadata: {
      tipo_documento: mappedDoc.tipo_documento,
      ambiente: mappedDoc.ambiente,
      provedor: mappedDoc.provedor,
      numero: mappedDoc.numero,
      valor_total: mappedDoc.valor_total,
      os_id: mappedDoc.os_id ?? null,
      financeiro_lancamento_id: linkedFinId,
    },
  });

  return {
    documento: mappedDoc,
    avisoProvedor: engineResult.avisoProvedor ?? null,
    financeiroLancamentoId: linkedFinId,
  };
}

export async function listarDocumentosFiscaisOrg(
  supabase: SupabaseClient,
  orgId: string,
  opts?: { osId?: string | null },
): Promise<DocumentoFiscalCobrancaRecord[]> {
  let q = supabase
    .from("mg_documentos_fiscais")
    .select("*")
    .eq("organization_id", orgId)
    .order("created_at", { ascending: false })
    .limit(200);

  if (opts?.osId && isUuid(opts.osId)) {
    q = q.eq("os_id", opts.osId);
  }

  const { data, error } = await q;
  if (error) throwPgError(error, "listar documentos fiscais");
  return ((data ?? []) as Array<Record<string, unknown>>).map(mapDocumentoFiscalRow);
}
