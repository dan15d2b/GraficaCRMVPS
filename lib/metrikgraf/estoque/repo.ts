import { randomUUID } from "node:crypto";
import type { SupabaseClient } from "@supabase/supabase-js";
import { z } from "zod";
import { audit } from "@/lib/audit";
import type { SubstrateRecord } from "@/lib/metrikgraf/cadastros/defaults";
import {
  assertOrgRecordExists,
  isUuid,
  mapSubstrateRow,
  RepoError,
} from "@/lib/metrikgraf/cadastros/repo";
import type {
  CompraItemRecord,
  CompraPedidoRecord,
  EstoqueMovimentacaoRecord,
  FornecedorRecord,
  InsumoEstoqueRecord,
  RetalhoEstoqueRecord,
} from "@/lib/metrikgraf/validators/erpSuite";
import {
  FornecedorSchema,
  InsumoEstoqueSchema,
  RetalhoEstoqueSchema,
} from "@/lib/metrikgraf/validators/erpSuite";

function round2(v: number): number {
  return Math.round(v * 100) / 100;
}

function round3(v: number): number {
  return Math.round(v * 1000) / 1000;
}

function stripNestedCostFields(value: unknown): unknown {
  if (value === null || value === undefined || typeof value !== "object") return value;
  if (Array.isArray(value)) return value.map((entry) => stripNestedCostFields(entry));

  const out: Record<string, unknown> = {};
  for (const [key, val] of Object.entries(value as Record<string, unknown>)) {
    const lower = key.toLowerCase();
    if (
      lower.startsWith("custo") ||
      lower.includes("_custo") ||
      lower.startsWith("valor_compra")
    ) {
      if (key === "custoUnitario" || key === "custo_unitario") {
        out[key] = 0;
      }
      continue;
    }
    out[key] = stripNestedCostFields(val);
  }
  return out;
}

/**
 * Regra 4a: remove/zera custo unitário e quaisquer custos aninhados (ex.: variacoes_extras[].custoUnitario)
 * antes de devolver substratos para papéis sem permissão financeira (`agent`).
 */
export function stripSubstrateCostsForAgent(s: SubstrateRecord): SubstrateRecord {
  const sanitizedRegras = stripNestedCostFields(s.regras_calculo_json ?? {}) as Record<
    string,
    unknown
  >;
  return {
    ...s,
    custo_unitario: 0,
    regras_calculo_json: sanitizedRegras,
  };
}

function throwPgError(error: { code?: string; message?: string }, context: string): never {
  if (error.code === "23505") {
    throw new RepoError("conflict", "Já existe um registro com este código/identificador.", 409);
  }
  if (error.code === "23503") {
    throw new RepoError("conflict", "Referência vinculada não encontrada na organização.", 409);
  }
  throw new RepoError("internal_error", `${context}: ${error.message ?? "erro desconhecido"}`, 500);
}

export function mapInsumoEstoqueRow(r: Record<string, unknown>): InsumoEstoqueRecord {
  return {
    id: String(r.id),
    codigo: String(r.codigo ?? ""),
    nome: String(r.nome ?? ""),
    categoria: String(r.categoria ?? "insumo_geral"),
    unidade: String(r.unidade ?? "un"),
    estoque_atual: Number(r.estoque_atual ?? 0),
    estoque_minimo: Number(r.estoque_minimo ?? 0),
    custo_unitario: Number(r.custo_unitario ?? 0),
    fornecedor_padrao_id: r.fornecedor_padrao_id ? String(r.fornecedor_padrao_id) : null,
    origem_importacao: r.origem_importacao ? String(r.origem_importacao) : null,
    ativo: r.ativo === undefined ? true : Boolean(r.ativo),
  };
}

export function mapRetalhoEstoqueRow(r: Record<string, unknown>): RetalhoEstoqueRecord {
  const fmtRaw = String(r.formato_tipo ?? "chapa");
  const formatoTipo =
    fmtRaw === "folha" || fmtRaw === "bobina" || fmtRaw === "barra" ? fmtRaw : "chapa";
  const statusRaw = String(r.status ?? "disponivel");
  const status =
    statusRaw === "reservado" || statusRaw === "consumido" || statusRaw === "descartado"
      ? statusRaw
      : "disponivel";
  const createdRaw = r.created_at ?? r.criado_em;

  return {
    id: String(r.id),
    substrato_id: r.substrato_id ? String(r.substrato_id) : null,
    os_origem_id: r.os_origem_id ? String(r.os_origem_id) : null,
    codigo_etiqueta: String(r.codigo_etiqueta ?? ""),
    nome_material: String(r.nome_material ?? ""),
    formato_tipo: formatoTipo,
    largura_cm: Number(r.largura_cm ?? 0),
    altura_cm: Number(r.altura_cm ?? 0),
    comprimento_cm: Number(r.comprimento_cm ?? 0),
    area_m2: Number(r.area_m2 ?? 0),
    quantidade: Number(r.quantidade ?? 1),
    localizacao_fisica: r.localizacao_fisica ? String(r.localizacao_fisica) : null,
    status,
    observacao: r.observacao ? String(r.observacao) : null,
    criado_em: createdRaw ? new Date(String(createdRaw)).toISOString() : new Date().toISOString(),
  };
}

export function mapMovimentacaoRow(r: Record<string, unknown>): EstoqueMovimentacaoRecord {
  const entRaw = String(r.entidade_tipo ?? "substrato");
  const entTipo =
    entRaw === "insumo" || entRaw === "retalho" ? entRaw : ("substrato" as const);
  const tipoRaw = String(r.tipo ?? "ajuste_manual");
  const tipo =
    tipoRaw === "entrada_compra" ||
    tipoRaw === "baixa_os" ||
    tipoRaw === "geracao_retalho" ||
    tipoRaw === "uso_retalho"
      ? tipoRaw
      : ("ajuste_manual" as const);
  const createdRaw = r.created_at ?? r.criado_em;

  return {
    id: String(r.id),
    entidade_tipo: entTipo,
    entidade_id: String(r.entidade_id ?? ""),
    variation_id: r.variation_id ? String(r.variation_id) : null,
    item_nome: String(r.item_nome ?? ""),
    tipo,
    quantidade: Number(r.quantidade ?? 0),
    custo_unitario: Number(r.custo_unitario ?? 0),
    os_id: r.os_id ? String(r.os_id) : null,
    compra_id: r.compra_id ? String(r.compra_id) : null,
    observacao: r.observacao ? String(r.observacao) : null,
    usuario_nome: String(r.usuario_nome ?? "Sistema"),
    criado_em: createdRaw ? new Date(String(createdRaw)).toISOString() : new Date().toISOString(),
  };
}

export function mapFornecedorRow(r: Record<string, unknown>): FornecedorRecord {
  return {
    id: String(r.id),
    tipo_pessoa: String(r.tipo_pessoa ?? "PJ") === "PF" ? "PF" : "PJ",
    nome_razao: String(r.nome_razao ?? ""),
    nome_fantasia: r.nome_fantasia ? String(r.nome_fantasia) : null,
    cpf_cnpj: r.cpf_cnpj ? String(r.cpf_cnpj) : null,
    inscricao_estadual: r.inscricao_estadual ? String(r.inscricao_estadual) : null,
    categoria_principal: String(r.categoria_principal ?? "papel"),
    contato_nome: r.contato_nome ? String(r.contato_nome) : null,
    telefone_whatsapp: String(r.telefone_whatsapp ?? ""),
    email: r.email ? String(r.email) : null,
    endereco_completo: r.endereco_completo ? String(r.endereco_completo) : null,
    prazo_pagamento_padrao: String(r.prazo_pagamento_padrao ?? "30 dias"),
    observacoes: r.observacoes ? String(r.observacoes) : null,
    ativo: r.ativo === undefined ? true : Boolean(r.ativo),
  };
}

function mapCompraItemRow(r: Record<string, unknown>): CompraItemRecord {
  return {
    id: String(r.id),
    entidade_tipo: String(r.entidade_tipo ?? "substrato") === "insumo" ? "insumo" : "substrato",
    entidade_id: r.entidade_id ? String(r.entidade_id) : null,
    variation_id: r.variation_id ? String(r.variation_id) : null,
    descricao: String(r.descricao ?? ""),
    unidade: String(r.unidade ?? "un"),
    quantidade: Number(r.quantidade ?? 0),
    custo_unitario: Number(r.custo_unitario ?? 0),
    subtotal: Number(r.subtotal ?? 0),
  };
}

function mapCompraPedidoRow(
  r: Record<string, unknown>,
  itens: CompraItemRecord[],
): CompraPedidoRecord {
  const statusRaw = String(r.status ?? "recebido");
  const status =
    statusRaw === "rascunho" || statusRaw === "cancelado" ? statusRaw : ("recebido" as const);
  const createdRaw = r.created_at ?? r.criado_em;

  return {
    id: String(r.id),
    numero_pedido: String(r.numero_pedido ?? ""),
    fornecedor_id: r.fornecedor_id ? String(r.fornecedor_id) : null,
    fornecedor_nome: String(r.fornecedor_nome ?? "Fornecedor"),
    numero_nf: r.numero_nf ? String(r.numero_nf) : null,
    data_emissao: r.data_emissao
      ? String(r.data_emissao).slice(0, 10)
      : new Date().toISOString().slice(0, 10),
    data_entrada: r.data_entrada ? String(r.data_entrada).slice(0, 10) : null,
    valor_total: Number(r.valor_total ?? 0),
    status,
    atualizou_custo_substrato: Boolean(r.atualizou_custo_substrato),
    gerou_conta_pagar: Boolean(r.gerou_conta_pagar),
    observacoes: r.observacoes ? String(r.observacoes) : null,
    itens,
    criado_em: createdRaw ? new Date(String(createdRaw)).toISOString() : new Date().toISOString(),
  };
}

export async function listarEstoqueOrg(
  supabase: SupabaseClient,
  orgId: string,
): Promise<{
  substrates: SubstrateRecord[];
  insumos: InsumoEstoqueRecord[];
  retalhos: RetalhoEstoqueRecord[];
  movimentacoes: EstoqueMovimentacaoRecord[];
  ordensResumo: Array<{ id: string; codigoExibicao: string }>;
}> {
  const [subsRes, insRes, retRes, movRes, osRes] = await Promise.all([
    supabase
      .from("mg_substratos")
      .select("*")
      .eq("organization_id", orgId)
      .eq("ativo", true)
      .order("nome", { ascending: true }),
    supabase
      .from("mg_insumos_estoque")
      .select("*")
      .eq("organization_id", orgId)
      .eq("ativo", true)
      .order("nome", { ascending: true }),
    supabase
      .from("mg_retalhos_estoque")
      .select("*")
      .eq("organization_id", orgId)
      .order("created_at", { ascending: false })
      .limit(200),
    supabase
      .from("mg_estoque_movimentacoes")
      .select("*")
      .eq("organization_id", orgId)
      .order("created_at", { ascending: false })
      .limit(250),
    supabase
      .from("mg_ordens_servico")
      .select("id, codigo_exibicao")
      .eq("organization_id", orgId)
      .eq("ativo", true)
      .order("created_at", { ascending: false })
      .limit(100),
  ]);

  if (subsRes.error) throwPgError(subsRes.error, "listar substratos em estoque");
  if (insRes.error) throwPgError(insRes.error, "listar insumos de estoque");
  if (retRes.error) throwPgError(retRes.error, "listar retalhos de estoque");
  if (movRes.error) throwPgError(movRes.error, "listar movimentações de estoque");
  if (osRes.error) throwPgError(osRes.error, "listar ordens para vínculo de retalho");

  return {
    substrates: ((subsRes.data ?? []) as Array<Record<string, unknown>>).map(mapSubstrateRow),
    insumos: ((insRes.data ?? []) as Array<Record<string, unknown>>).map(mapInsumoEstoqueRow),
    retalhos: ((retRes.data ?? []) as Array<Record<string, unknown>>).map(mapRetalhoEstoqueRow),
    movimentacoes: ((movRes.data ?? []) as Array<Record<string, unknown>>).map(mapMovimentacaoRow),
    ordensResumo: ((osRes.data ?? []) as Array<Record<string, unknown>>).map((o) => ({
      id: String(o.id),
      codigoExibicao: String(o.codigo_exibicao ?? ""),
    })),
  };
}

export async function criarInsumoEstoqueOrg(
  supabase: SupabaseClient,
  orgId: string,
  userId: string,
  rawInput: unknown,
  opts?: { requestId?: string; usuarioNome?: string },
): Promise<InsumoEstoqueRecord> {
  const parsed = InsumoEstoqueSchema.safeParse(rawInput);
  if (!parsed.success) {
    throw new RepoError(
      "validation_failed",
      parsed.error.issues[0]?.message ?? "Dados do insumo inválidos.",
      422,
    );
  }
  const d = parsed.data;

  await assertOrgRecordExists(
    supabase,
    "mg_fornecedores",
    d.fornecedor_padrao_id ?? null,
    orgId,
    "Fornecedor padrão",
  );

  const { data: inserted, error } = await supabase
    .from("mg_insumos_estoque")
    .insert({
      organization_id: orgId,
      codigo: d.codigo,
      nome: d.nome,
      categoria: d.categoria,
      unidade: d.unidade,
      estoque_atual: d.estoque_atual,
      estoque_minimo: d.estoque_minimo,
      custo_unitario: d.custo_unitario,
      fornecedor_padrao_id: d.fornecedor_padrao_id ?? null,
      origem_importacao: d.origem_importacao ?? "manual",
      ativo: true,
    })
    .select("*")
    .single();

  if (error || !inserted) throwPgError(error ?? {}, "cadastrar insumo de estoque");
  const record = mapInsumoEstoqueRow(inserted as Record<string, unknown>);

  if (record.estoque_atual !== 0) {
    const { error: movErr } = await supabase.from("mg_estoque_movimentacoes").insert({
      organization_id: orgId,
      entidade_tipo: "insumo",
      entidade_id: record.id,
      item_nome: record.nome,
      tipo: "ajuste_manual",
      quantidade: Math.abs(record.estoque_atual),
      custo_unitario: record.custo_unitario,
      observacao: `Saldo inicial (${record.estoque_atual} ${record.unidade})`,
      usuario_nome: opts?.usuarioNome ?? "Almoxarifado",
    });
    if (movErr) throwPgError(movErr, "registrar movimentação inicial de insumo");
  }

  await audit({
    action: "mg.estoque_insumo_created",
    actorUserId: userId,
    organizationId: orgId,
    resourceType: "mg_insumos_estoque",
    resourceId: record.id,
    requestId: opts?.requestId ?? randomUUID(),
    metadata: {
      codigo: record.codigo,
      estoque_atual: record.estoque_atual,
      custo_unitario: record.custo_unitario,
    },
  });

  return record;
}

export async function criarRetalhoEstoqueOrg(
  supabase: SupabaseClient,
  orgId: string,
  userId: string,
  rawInput: unknown,
  opts?: { requestId?: string; usuarioNome?: string },
): Promise<RetalhoEstoqueRecord> {
  const parsed = RetalhoEstoqueSchema.safeParse(rawInput);
  if (!parsed.success) {
    throw new RepoError(
      "validation_failed",
      parsed.error.issues[0]?.message ?? "Dados do retalho inválidos.",
      422,
    );
  }
  const d = parsed.data;

  await Promise.all([
    assertOrgRecordExists(supabase, "mg_substratos", d.substrato_id ?? null, orgId, "Substrato"),
    assertOrgRecordExists(
      supabase,
      "mg_ordens_servico",
      d.os_origem_id ?? null,
      orgId,
      "Ordem de Serviço de origem",
    ),
  ]);

  const computedAreaM2 =
    d.area_m2 > 0
      ? d.area_m2
      : Math.round(((d.largura_cm * d.altura_cm) / 10000) * d.quantidade * 10000) / 10000;

  const { data: inserted, error } = await supabase
    .from("mg_retalhos_estoque")
    .insert({
      organization_id: orgId,
      substrato_id: d.substrato_id ?? null,
      os_origem_id: d.os_origem_id ?? null,
      codigo_etiqueta: d.codigo_etiqueta,
      nome_material: d.nome_material,
      formato_tipo: d.formato_tipo,
      largura_cm: d.largura_cm,
      altura_cm: d.altura_cm,
      comprimento_cm: d.comprimento_cm,
      area_m2: computedAreaM2,
      quantidade: d.quantidade,
      localizacao_fisica: d.localizacao_fisica ?? null,
      status: "disponivel",
      observacao: d.observacao ?? null,
    })
    .select("*")
    .single();

  if (error || !inserted) throwPgError(error ?? {}, "cadastrar retalho de estoque");
  const record = mapRetalhoEstoqueRow(inserted as Record<string, unknown>);

  const { error: movErr } = await supabase.from("mg_estoque_movimentacoes").insert({
    organization_id: orgId,
    entidade_tipo: "retalho",
    entidade_id: record.id,
    item_nome: record.nome_material,
    tipo: "geracao_retalho",
    quantidade: record.quantidade,
    custo_unitario: 0,
    os_id: record.os_origem_id ?? null,
    observacao: `Etiqueta ${record.codigo_etiqueta} (${record.largura_cm}×${record.altura_cm} cm)`,
    usuario_nome: opts?.usuarioNome ?? "Almoxarifado",
  });
  if (movErr) throwPgError(movErr, "registrar movimentação de geração de retalho");

  await audit({
    action: "mg.estoque_retalho_created",
    actorUserId: userId,
    organizationId: orgId,
    resourceType: "mg_retalhos_estoque",
    resourceId: record.id,
    requestId: opts?.requestId ?? randomUUID(),
    metadata: {
      codigo_etiqueta: record.codigo_etiqueta,
      area_m2: record.area_m2,
      quantidade: record.quantidade,
    },
  });

  return record;
}

export async function usarRetalhoEstoqueOrg(
  supabase: SupabaseClient,
  orgId: string,
  userId: string,
  retalhoId: string,
  opts?: { requestId?: string; usuarioNome?: string },
): Promise<RetalhoEstoqueRecord> {
  if (!isUuid(retalhoId)) {
    throw new RepoError("validation_failed", "Identificador de retalho inválido.", 422);
  }

  const { data: updated, error } = await supabase
    .from("mg_retalhos_estoque")
    .update({ status: "consumido", updated_at: new Date().toISOString() })
    .eq("organization_id", orgId)
    .eq("id", retalhoId)
    .select("*")
    .maybeSingle();

  if (error) throwPgError(error, "baixar retalho");
  if (!updated) throw new RepoError("not_found", "Retalho não encontrado.", 404);

  const record = mapRetalhoEstoqueRow(updated as Record<string, unknown>);

  const { error: movErr } = await supabase.from("mg_estoque_movimentacoes").insert({
    organization_id: orgId,
    entidade_tipo: "retalho",
    entidade_id: record.id,
    item_nome: record.nome_material,
    tipo: "uso_retalho",
    quantidade: record.quantidade,
    custo_unitario: 0,
    os_id: record.os_origem_id ?? null,
    observacao: `Retalho ${record.codigo_etiqueta} reaproveitado na produção`,
    usuario_nome: opts?.usuarioNome ?? "Almoxarifado",
  });
  if (movErr) throwPgError(movErr, "registrar uso de retalho");

  await audit({
    action: "mg.estoque_adjusted",
    actorUserId: userId,
    organizationId: orgId,
    resourceType: "mg_retalhos_estoque",
    resourceId: record.id,
    requestId: opts?.requestId ?? randomUUID(),
    metadata: { entidade_tipo: "retalho", status: "consumido" },
  });

  return record;
}

const AdjustStockSchema = z.object({
  entidade_tipo: z.enum(["substrato", "insumo"]),
  entidade_id: z.string().uuid("ID do item inválido."),
  delta: z
    .number()
    .finite()
    .refine((v) => v !== 0, "Informe uma quantidade de ajuste diferente de zero."),
  observacao: z.string().trim().max(240).optional(),
});

export async function ajustarEstoqueOrg(
  supabase: SupabaseClient,
  orgId: string,
  userId: string,
  rawInput: unknown,
  opts?: { requestId?: string; usuarioNome?: string },
): Promise<{
  entidade_tipo: "substrato" | "insumo";
  entidade_id: string;
  estoque_atual: number;
  movimentacao: EstoqueMovimentacaoRecord;
}> {
  const parsed = AdjustStockSchema.safeParse(rawInput);
  if (!parsed.success) {
    throw new RepoError(
      "validation_failed",
      parsed.error.issues[0]?.message ?? "Ajuste de estoque inválido.",
      422,
    );
  }
  const { entidade_tipo, entidade_id, delta, observacao } = parsed.data;
  const table = entidade_tipo === "substrato" ? "mg_substratos" : "mg_insumos_estoque";

  const { data: current, error: selErr } = await supabase
    .from(table)
    .select("*")
    .eq("organization_id", orgId)
    .eq("id", entidade_id)
    .maybeSingle();

  if (selErr) throwPgError(selErr, `buscar ${entidade_tipo} para ajuste`);
  if (!current) {
    throw new RepoError(
      "not_found",
      `${entidade_tipo === "substrato" ? "Substrato" : "Insumo"} não encontrado para esta organização.`,
      404,
    );
  }

  const row = current as Record<string, unknown>;
  const prevSaldo = Number(row.estoque_atual ?? 0);
  const nextSaldo = round3(prevSaldo + delta);
  const itemNome = String(row.nome ?? "Item");
  const custoUnit = Number(row.custo_unitario ?? 0);
  const unidade =
    entidade_tipo === "substrato"
      ? String(row.unidade_consumo ?? "un")
      : String(row.unidade ?? "un");

  const { error: updErr } = await supabase
    .from(table)
    .update({ estoque_atual: nextSaldo, updated_at: new Date().toISOString() })
    .eq("organization_id", orgId)
    .eq("id", entidade_id);

  if (updErr) throwPgError(updErr, `atualizar saldo do ${entidade_tipo}`);

  const { data: movData, error: movErr } = await supabase
    .from("mg_estoque_movimentacoes")
    .insert({
      organization_id: orgId,
      entidade_tipo,
      entidade_id,
      item_nome: itemNome,
      tipo: "ajuste_manual",
      quantidade: Math.abs(delta),
      custo_unitario: custoUnit,
      observacao:
        observacao || `Ajuste manual (${delta > 0 ? `+${delta}` : delta} ${unidade})`,
      usuario_nome: opts?.usuarioNome ?? "Almoxarifado",
    })
    .select("*")
    .single();

  if (movErr || !movData) throwPgError(movErr ?? {}, "registrar movimentação de ajuste");

  await audit({
    action: "mg.estoque_adjusted",
    actorUserId: userId,
    organizationId: orgId,
    resourceType: table,
    resourceId: entidade_id,
    requestId: opts?.requestId ?? randomUUID(),
    metadata: {
      entidade_tipo,
      delta,
      saldo_anterior: prevSaldo,
      saldo_novo: nextSaldo,
    },
  });

  return {
    entidade_tipo,
    entidade_id,
    estoque_atual: nextSaldo,
    movimentacao: mapMovimentacaoRow(movData as Record<string, unknown>),
  };
}

export async function listarComprasOrg(
  supabase: SupabaseClient,
  orgId: string,
): Promise<{
  fornecedores: FornecedorRecord[];
  compras: CompraPedidoRecord[];
  substrates: SubstrateRecord[];
  insumos: InsumoEstoqueRecord[];
}> {
  const [fornRes, compRes, itensRes, subsRes, insRes] = await Promise.all([
    supabase
      .from("mg_fornecedores")
      .select("*")
      .eq("organization_id", orgId)
      .eq("ativo", true)
      .order("nome_razao", { ascending: true }),
    supabase
      .from("mg_compras_pedidos")
      .select("*")
      .eq("organization_id", orgId)
      .order("created_at", { ascending: false })
      .limit(120),
    supabase
      .from("mg_compras_itens")
      .select("*")
      .eq("organization_id", orgId),
    supabase
      .from("mg_substratos")
      .select("*")
      .eq("organization_id", orgId)
      .eq("ativo", true)
      .order("nome", { ascending: true }),
    supabase
      .from("mg_insumos_estoque")
      .select("*")
      .eq("organization_id", orgId)
      .eq("ativo", true)
      .order("nome", { ascending: true }),
  ]);

  if (fornRes.error) throwPgError(fornRes.error, "listar fornecedores");
  if (compRes.error) throwPgError(compRes.error, "listar pedidos de compra");
  if (itensRes.error) throwPgError(itensRes.error, "listar itens de compra");
  if (subsRes.error) throwPgError(subsRes.error, "listar substratos em compras");
  if (insRes.error) throwPgError(insRes.error, "listar insumos em compras");

  const itensByCompra = new Map<string, CompraItemRecord[]>();
  for (const row of (itensRes.data ?? []) as Array<Record<string, unknown>>) {
    const cid = String(row.compra_id ?? "");
    if (!cid) continue;
    const arr = itensByCompra.get(cid) ?? [];
    arr.push(mapCompraItemRow(row));
    itensByCompra.set(cid, arr);
  }

  return {
    fornecedores: ((fornRes.data ?? []) as Array<Record<string, unknown>>).map(mapFornecedorRow),
    compras: ((compRes.data ?? []) as Array<Record<string, unknown>>).map((row) =>
      mapCompraPedidoRow(row, itensByCompra.get(String(row.id)) ?? []),
    ),
    substrates: ((subsRes.data ?? []) as Array<Record<string, unknown>>).map(mapSubstrateRow),
    insumos: ((insRes.data ?? []) as Array<Record<string, unknown>>).map(mapInsumoEstoqueRow),
  };
}

export async function criarFornecedorOrg(
  supabase: SupabaseClient,
  orgId: string,
  userId: string,
  rawInput: unknown,
  opts?: { requestId?: string },
): Promise<FornecedorRecord> {
  const parsed = FornecedorSchema.safeParse(rawInput);
  if (!parsed.success) {
    throw new RepoError(
      "validation_failed",
      parsed.error.issues[0]?.message ?? "Dados do fornecedor inválidos.",
      422,
    );
  }
  const d = parsed.data;

  const { data: inserted, error } = await supabase
    .from("mg_fornecedores")
    .insert({
      organization_id: orgId,
      tipo_pessoa: d.tipo_pessoa,
      nome_razao: d.nome_razao,
      nome_fantasia: d.nome_fantasia ?? null,
      cpf_cnpj: d.cpf_cnpj ?? null,
      inscricao_estadual: d.inscricao_estadual ?? null,
      categoria_principal: d.categoria_principal,
      contato_nome: d.contato_nome ?? null,
      telefone_whatsapp: d.telefone_whatsapp,
      email: d.email ?? null,
      endereco_completo: d.endereco_completo ?? null,
      prazo_pagamento_padrao: d.prazo_pagamento_padrao,
      observacoes: d.observacoes ?? null,
      ativo: true,
    })
    .select("*")
    .single();

  if (error || !inserted) throwPgError(error ?? {}, "cadastrar fornecedor");
  const record = mapFornecedorRow(inserted as Record<string, unknown>);

  await audit({
    action: "mg.fornecedor_created",
    actorUserId: userId,
    organizationId: orgId,
    resourceType: "mg_fornecedores",
    resourceId: record.id,
    requestId: opts?.requestId ?? randomUUID(),
    metadata: {
      tipo_pessoa: record.tipo_pessoa,
      categoria_principal: record.categoria_principal,
    },
  });

  return record;
}

export async function inativarFornecedorOrg(
  supabase: SupabaseClient,
  orgId: string,
  userId: string,
  fornecedorId: string,
  opts?: { requestId?: string },
): Promise<{ id: string; ativo: false }> {
  if (!isUuid(fornecedorId)) {
    throw new RepoError("validation_failed", "ID de fornecedor inválido.", 422);
  }

  const { data, error } = await supabase
    .from("mg_fornecedores")
    .update({ ativo: false, updated_at: new Date().toISOString() })
    .eq("organization_id", orgId)
    .eq("id", fornecedorId)
    .select("id")
    .maybeSingle();

  if (error) throwPgError(error, "inativar fornecedor");
  if (!data) throw new RepoError("not_found", "Fornecedor não encontrado.", 404);

  await audit({
    action: "mg.fornecedor_inactivated",
    actorUserId: userId,
    organizationId: orgId,
    resourceType: "mg_fornecedores",
    resourceId: fornecedorId,
    requestId: opts?.requestId ?? randomUUID(),
    metadata: { ativo: false },
  });

  return { id: String((data as { id: string }).id), ativo: false };
}

const CompraItemInputSchema = z.object({
  entidade_tipo: z.enum(["substrato", "insumo"]).default("substrato"),
  entidade_id: z.string().nullable().optional().default(null),
  variation_id: z.string().nullable().optional().default(null),
  descricao: z.string().trim().min(1, "Descrição do item é obrigatória."),
  unidade: z.string().trim().default("un"),
  quantidade: z.number().finite().positive("Quantidade deve ser positiva."),
  custo_unitario: z.number().finite().min(0, "Custo unitário inválido."),
});

const RegistrarCompraSchema = z.object({
  numero_pedido: z.string().trim().optional(),
  fornecedor_id: z.string().nullable().optional().default(null),
  fornecedor_nome: z.string().trim().optional(),
  numero_nf: z.string().trim().nullable().optional().default(null),
  data_emissao: z.string().trim().optional(),
  atualizar_custo: z.boolean().default(true),
  gerar_conta_pagar: z.boolean().default(true),
  data_vencimento: z.string().trim().optional(),
  observacoes: z.string().trim().nullable().optional().default(null),
  itens: z.array(CompraItemInputSchema).min(1, "Informe ao menos um item na compra."),
});

export async function registrarCompraOrg(
  supabase: SupabaseClient,
  orgId: string,
  userId: string,
  rawInput: unknown,
  opts?: { requestId?: string; usuarioNome?: string },
): Promise<CompraPedidoRecord> {
  const parsed = RegistrarCompraSchema.safeParse(rawInput);
  if (!parsed.success) {
    throw new RepoError(
      "validation_failed",
      parsed.error.issues[0]?.message ?? "Dados da nota de compra inválidos.",
      422,
    );
  }
  const d = parsed.data;

  await assertOrgRecordExists(
    supabase,
    "mg_fornecedores",
    d.fornecedor_id ?? null,
    orgId,
    "Fornecedor",
  );

  for (const item of d.itens) {
    if (!item.entidade_id) continue;
    await assertOrgRecordExists(
      supabase,
      item.entidade_tipo === "substrato" ? "mg_substratos" : "mg_insumos_estoque",
      item.entidade_id,
      orgId,
      item.entidade_tipo === "substrato" ? "Substrato" : "Insumo",
    );
  }

  let fornecedorNome = d.fornecedor_nome?.trim() || "Fornecedor Avulso";
  let fornecedorDoc: string | null = null;
  if (d.fornecedor_id) {
    const { data: fornRow, error: fornErr } = await supabase
      .from("mg_fornecedores")
      .select("nome_razao, cpf_cnpj")
      .eq("organization_id", orgId)
      .eq("id", d.fornecedor_id)
      .maybeSingle();
    if (fornErr) throwPgError(fornErr, "consultar fornecedor da compra");
    if (fornRow) {
      const f = fornRow as { nome_razao?: string; cpf_cnpj?: string | null };
      if (!d.fornecedor_nome?.trim() && f.nome_razao) fornecedorNome = f.nome_razao;
      fornecedorDoc = f.cpf_cnpj ?? null;
    }
  }

  const nowIso = new Date().toISOString();
  const dataEmissao = (d.data_emissao || nowIso).slice(0, 10);
  const dataEntrada = nowIso.slice(0, 10);
  const dataVencimento =
    d.data_vencimento?.slice(0, 10) ||
    new Date(Date.now() + 28 * 86_400_000).toISOString().slice(0, 10);
  const numeroPedido = d.numero_pedido?.trim() || `CP-${String(Date.now()).slice(-6)}`;
  const valorTotal = round2(
    d.itens.reduce((sum, it) => sum + Number(it.quantidade) * Number(it.custo_unitario), 0),
  );

  const { data: compInserted, error: compErr } = await supabase
    .from("mg_compras_pedidos")
    .insert({
      organization_id: orgId,
      numero_pedido: numeroPedido,
      fornecedor_id: d.fornecedor_id ?? null,
      fornecedor_nome: fornecedorNome,
      numero_nf: d.numero_nf ?? null,
      data_emissao: dataEmissao,
      data_entrada: dataEntrada,
      valor_total: valorTotal,
      status: "recebido",
      atualizou_custo_substrato: Boolean(d.atualizar_custo),
      gerou_conta_pagar: Boolean(d.gerar_conta_pagar),
      observacoes: d.observacoes ?? null,
    })
    .select("*")
    .single();

  if (compErr || !compInserted) throwPgError(compErr ?? {}, "registrar pedido de compra");
  const compraId = String((compInserted as { id: string }).id);

  const itensRowsToInsert = d.itens.map((it) => ({
    organization_id: orgId,
    compra_id: compraId,
    entidade_tipo: it.entidade_tipo,
    entidade_id: it.entidade_id ?? null,
    variation_id: it.variation_id ?? null,
    descricao: it.descricao,
    unidade: it.unidade,
    quantidade: it.quantidade,
    custo_unitario: it.custo_unitario,
    subtotal: round2(it.quantidade * it.custo_unitario),
  }));

  const { data: insertedItens, error: itensErr } = await supabase
    .from("mg_compras_itens")
    .insert(itensRowsToInsert)
    .select("*");

  if (itensErr) throwPgError(itensErr, "registrar itens do pedido de compra");

  const movRows: Array<Record<string, unknown>> = [];
  const subIds = [...new Set(d.itens.filter((i) => i.entidade_tipo === "substrato" && i.entidade_id).map((i) => i.entidade_id!))];
  const insIds = [...new Set(d.itens.filter((i) => i.entidade_tipo === "insumo" && i.entidade_id).map((i) => i.entidade_id!))];

  const subMap = new Map<string, Record<string, unknown>>();
  if (subIds.length > 0) {
    const { data: subData, error: subSelErr } = await supabase
      .from("mg_substratos")
      .select("*")
      .eq("organization_id", orgId)
      .in("id", subIds);
    if (subSelErr) throwPgError(subSelErr, "ler substratos da compra");
    for (const s of (subData ?? []) as Array<Record<string, unknown>>) {
      subMap.set(String(s.id), s);
    }
  }

  const insMap = new Map<string, Record<string, unknown>>();
  if (insIds.length > 0) {
    const { data: insData, error: insSelErr } = await supabase
      .from("mg_insumos_estoque")
      .select("*")
      .eq("organization_id", orgId)
      .in("id", insIds);
    if (insSelErr) throwPgError(insSelErr, "ler insumos da compra");
    for (const ins of (insData ?? []) as Array<Record<string, unknown>>) {
      insMap.set(String(ins.id), ins);
    }
  }

  for (const it of d.itens) {
    if (!it.entidade_id) continue;
    if (it.entidade_tipo === "substrato") {
      const sub = subMap.get(it.entidade_id);
      if (!sub) continue;
      const nextSaldo = round3(Number(sub.estoque_atual ?? 0) + it.quantidade);
      const nextCusto =
        d.atualizar_custo && it.custo_unitario > 0
          ? it.custo_unitario
          : Number(sub.custo_unitario ?? 0);
      const regras =
        sub.regras_calculo_json && typeof sub.regras_calculo_json === "object"
          ? { ...(sub.regras_calculo_json as Record<string, unknown>) }
          : {};
      if (it.variation_id && Array.isArray(regras.variacoes_extras)) {
        regras.variacoes_extras = regras.variacoes_extras.map((v: Record<string, unknown>) => {
          if (String(v.id ?? "") !== it.variation_id) return v;
          return {
            ...v,
            estoqueAtual: round3(Number(v.estoqueAtual ?? 0) + it.quantidade),
            custoUnitario:
              d.atualizar_custo && it.custo_unitario > 0
                ? it.custo_unitario
                : Number(v.custoUnitario ?? nextCusto),
          };
        });
      }
      sub.estoque_atual = nextSaldo;
      sub.custo_unitario = nextCusto;
      sub.regras_calculo_json = regras;

      const { error: updSubErr } = await supabase
        .from("mg_substratos")
        .update({
          estoque_atual: nextSaldo,
          custo_unitario: nextCusto,
          regras_calculo_json: regras,
          updated_at: nowIso,
        })
        .eq("organization_id", orgId)
        .eq("id", it.entidade_id);
      if (updSubErr) throwPgError(updSubErr, "atualizar saldo e custo do substrato na compra");
    } else {
      const ins = insMap.get(it.entidade_id);
      if (!ins) continue;
      const nextSaldo = round3(Number(ins.estoque_atual ?? 0) + it.quantidade);
      const nextCusto =
        d.atualizar_custo && it.custo_unitario > 0
          ? it.custo_unitario
          : Number(ins.custo_unitario ?? 0);
      ins.estoque_atual = nextSaldo;
      ins.custo_unitario = nextCusto;

      const { error: updInsErr } = await supabase
        .from("mg_insumos_estoque")
        .update({
          estoque_atual: nextSaldo,
          custo_unitario: nextCusto,
          updated_at: nowIso,
        })
        .eq("organization_id", orgId)
        .eq("id", it.entidade_id);
      if (updInsErr) throwPgError(updInsErr, "atualizar saldo e custo do insumo na compra");
    }

    movRows.push({
      organization_id: orgId,
      entidade_tipo: it.entidade_tipo,
      entidade_id: it.entidade_id,
      variation_id: it.variation_id ?? null,
      item_nome: it.descricao,
      tipo: "entrada_compra",
      quantidade: it.quantidade,
      custo_unitario: it.custo_unitario,
      compra_id: compraId,
      observacao: `Compra ${numeroPedido}${d.numero_nf ? ` • NF ${d.numero_nf}` : ""}`,
      usuario_nome: opts?.usuarioNome ?? "Compras / Entrada NF",
    });
  }

  if (movRows.length > 0) {
    const { error: movErr } = await supabase.from("mg_estoque_movimentacoes").insert(movRows);
    if (movErr) throwPgError(movErr, "registrar movimentações de entrada de compra");
  }

  if (d.gerar_conta_pagar) {
    const { error: finErr } = await supabase.from("mg_financeiro_lancamentos").insert({
      organization_id: orgId,
      tipo: "pagar",
      origem: "compra",
      compra_id: compraId,
      fornecedor_id: d.fornecedor_id ?? null,
      entidade_nome: fornecedorNome,
      entidade_cnpj: fornecedorDoc,
      descricao: `Compra ${numeroPedido}${d.numero_nf ? ` (NF ${d.numero_nf})` : ""}`,
      categoria: "Compras / Matéria-Prima",
      forma_pagamento: "Boleto",
      valor_bruto: valorTotal,
      taxa_pct: 0,
      valor_liquido: valorTotal,
      data_emissao: dataEmissao,
      data_vencimento: dataVencimento,
      status: "pendente",
    });
    if (finErr) throwPgError(finErr, "gerar conta a pagar da compra");
  }

  const mappedItens = ((insertedItens ?? itensRowsToInsert) as Array<Record<string, unknown>>).map(
    (row, idx) =>
      mapCompraItemRow({
        id: row.id ?? `item-${idx}`,
        ...row,
      }),
  );

  await audit({
    action: "mg.compra_recorded",
    actorUserId: userId,
    organizationId: orgId,
    resourceType: "mg_compras_pedidos",
    resourceId: compraId,
    requestId: opts?.requestId ?? randomUUID(),
    metadata: {
      numero_pedido: numeroPedido,
      itens_count: mappedItens.length,
      valor_total: valorTotal,
      atualizar_custo: Boolean(d.atualizar_custo),
      gerar_conta_pagar: Boolean(d.gerar_conta_pagar),
    },
  });

  return mapCompraPedidoRow(compInserted as Record<string, unknown>, mappedItens);
}
