import { z } from "zod";
import type { SupabaseClient } from "@supabase/supabase-js";
import { assertOrgRecordExists, RepoError } from "@/lib/metrikgraf/cadastros/repo";
import {
  FinishSchema,
  MachineSchema,
  SubstrateSchema,
} from "@/lib/metrikgraf/validators/cadastros";
import { InsumoEstoqueSchema } from "@/lib/metrikgraf/validators/erpSuite";

export const ZeniteImportBatchSchema = z.object({
  machines: z.array(MachineSchema).max(500).default([]),
  substrates: z.array(SubstrateSchema).max(2000).default([]),
  finishes: z.array(FinishSchema).max(500).default([]),
  insumos: z.array(InsumoEstoqueSchema).max(2000).default([]),
});

export type ZeniteImportBatchPayload = z.infer<typeof ZeniteImportBatchSchema>;

export async function importarLoteZeniteOrg(
  supabase: SupabaseClient,
  organizationId: string,
  payload: ZeniteImportBatchPayload,
): Promise<{
  machines: number;
  substrates: number;
  finishes: number;
  insumos: number;
}> {
  let machinesInserted = 0;
  let substratesInserted = 0;
  let finishesInserted = 0;
  let insumosInserted = 0;

  if (payload.machines.length > 0) {
    const { data: existing, error: exErr } = await supabase
      .from("mg_maquinas")
      .select("nome")
      .eq("organization_id", organizationId);
    if (exErr) throw new RepoError("internal_error", exErr.message, 500);

    const existingNames = new Set((existing ?? []).map((r) => String(r.nome).toLowerCase()));
    const toInsert = payload.machines.filter((m) => !existingNames.has(m.nome.toLowerCase()));
    if (toInsert.length > 0) {
      const rkwCentroIds = new Set(
        toInsert.map((m) => m.rkw_centro_custo_id).filter((id): id is string => Boolean(id)),
      );
      for (const ccId of rkwCentroIds) {
        await assertOrgRecordExists(
          supabase,
          "mg_rkw_centros_custo",
          ccId,
          organizationId,
          "Centro de custo RKW",
        );
      }
      const { error } = await supabase.from("mg_maquinas").insert(
        toInsert.map((m) => ({
          organization_id: organizationId,
          preset_origem_codigo: m.preset_origem_codigo ?? null,
          rkw_centro_custo_id: m.rkw_centro_custo_id ?? null,
          nome: m.nome,
          fabricante: m.fabricante,
          modelo: m.modelo,
          categoria: m.categoria,
          tipo_alimentacao: m.tipo_alimentacao,
          formato_max_w_mm: m.formato_max_w_mm,
          formato_max_h_mm: m.formato_max_h_mm,
          formato_min_w_mm: m.formato_min_w_mm,
          formato_min_h_mm: m.formato_min_h_mm,
          pinca_mm: m.pinca_mm,
          contrapinca_mm: m.contrapinca_mm,
          margem_lateral_mm: m.margem_lateral_mm,
          kerf_mm: m.kerf_mm,
          cores_suportadas_json: m.cores_suportadas_json,
          modos_impressao_json: m.modos_impressao_json,
          tempo_acerto_min: m.tempo_acerto_min,
          perda_acerto_fixa: m.perda_acerto_fixa,
          perda_variavel_pct: m.perda_variavel_pct,
          velocidade_nominal: m.velocidade_nominal,
          unidade_velocidade: m.unidade_velocidade,
          fator_eficiencia: m.fator_eficiencia,
          consumo_kwh: m.consumo_kwh,
          valor_equipamento: m.valor_equipamento,
          valor_residual: m.valor_residual,
          vida_util_meses: m.vida_util_meses,
          horas_mes_referencia: m.horas_mes_referencia,
          depreciacao_hora: m.depreciacao_hora,
          custo_hora_rkw_manual: m.custo_hora_rkw_manual ?? null,
          custo_hora_rkw_efetivo: m.custo_hora_rkw_efetivo,
          custo_insumo_json: m.custo_insumo_json,
          parametros_especificos_json: m.parametros_especificos_json,
          ativo: m.ativo,
        })),
      );
      if (error) throw new RepoError("internal_error", error.message, 500);
      machinesInserted = toInsert.length;
    }
  }

  if (payload.substrates.length > 0) {
    const { data: existing, error: exErr } = await supabase
      .from("mg_substratos")
      .select("nome")
      .eq("organization_id", organizationId);
    if (exErr) throw new RepoError("internal_error", exErr.message, 500);

    const existingNames = new Set((existing ?? []).map((r) => String(r.nome).toLowerCase()));
    const toInsert = payload.substrates.filter((s) => !existingNames.has(s.nome.toLowerCase()));
    if (toInsert.length > 0) {
      const { error } = await supabase.from("mg_substratos").insert(
        toInsert.map((s) => ({
          organization_id: organizationId,
          preset_origem_codigo: s.preset_origem_codigo ?? null,
          nome: s.nome,
          categoria: s.categoria,
          origem: s.origem,
          formato_tipo: s.formato_tipo,
          largura_mm: s.largura_mm,
          altura_mm: s.altura_mm,
          gramatura_g: s.gramatura_g,
          espessura_mm: s.espessura_mm,
          peso_kg: s.peso_kg,
          sentido_fibra: s.sentido_fibra,
          unidade_compra: s.unidade_compra,
          unidade_consumo: s.unidade_consumo,
          fator_conversao: s.fator_conversao,
          custo_unitario: s.custo_unitario,
          perda_tecnica_pct: s.perda_tecnica_pct,
          estoque_atual: s.estoque_atual,
          estoque_minimo: s.estoque_minimo,
          aceita_retalho_util: s.aceita_retalho_util,
          retalho_min_w_mm: s.retalho_min_w_mm,
          retalho_min_h_mm: s.retalho_min_h_mm,
          regras_calculo_json: s.regras_calculo_json,
          ativo: s.ativo,
        })),
      );
      if (error) throw new RepoError("internal_error", error.message, 500);
      substratesInserted = toInsert.length;
    }
  }

  if (payload.finishes.length > 0) {
    const { data: existing, error: exErr } = await supabase
      .from("mg_acabamentos")
      .select("nome")
      .eq("organization_id", organizationId);
    if (exErr) throw new RepoError("internal_error", exErr.message, 500);

    const existingNames = new Set((existing ?? []).map((r) => String(r.nome).toLowerCase()));
    const toInsert = payload.finishes.filter((f) => !existingNames.has(f.nome.toLowerCase()));
    if (toInsert.length > 0) {
      const maqIds = new Set(
        toInsert.map((f) => f.maquina_id).filter((id): id is string => Boolean(id)),
      );
      const frmIds = new Set(
        toInsert.map((f) => f.formula_id).filter((id): id is string => Boolean(id)),
      );
      for (const mId of maqIds) {
        await assertOrgRecordExists(supabase, "mg_maquinas", mId, organizationId, "Máquina vinculada");
      }
      for (const fId of frmIds) {
        await assertOrgRecordExists(supabase, "mg_formulas", fId, organizationId, "Fórmula AST");
      }
      const { error } = await supabase.from("mg_acabamentos").insert(
        toInsert.map((f) => ({
          organization_id: organizationId,
          preset_origem_codigo: f.preset_origem_codigo ?? null,
          maquina_id: f.maquina_id ?? null,
          formula_id: f.formula_id ?? null,
          nome: f.nome,
          categoria: f.categoria,
          tipo_aplicacao: f.tipo_aplicacao,
          escala_tiragem: f.escala_tiragem,
          unidade_calculo: f.unidade_calculo,
          custo_insumo_unitario: f.custo_insumo_unitario,
          tempo_setup_min: f.tempo_setup_min,
          velocidade_hora: f.velocidade_hora,
          custo_hora_rkw: f.custo_hora_rkw,
          quebra_variavel_pct: f.quebra_variavel_pct,
          parametros_json: f.parametros_json,
          ativo: f.ativo,
        })),
      );
      if (error) throw new RepoError("internal_error", error.message, 500);
      finishesInserted = toInsert.length;
    }
  }

  if (payload.insumos.length > 0) {
    const { data: existing, error: exErr } = await supabase
      .from("mg_insumos_estoque")
      .select("codigo, nome")
      .eq("organization_id", organizationId);
    if (exErr) throw new RepoError("internal_error", exErr.message, 500);

    const existingKeys = new Set(
      (existing ?? []).map((r) => `${String(r.codigo).toLowerCase()}::${String(r.nome).toLowerCase()}`),
    );
    const toInsert = payload.insumos.filter(
      (ins) => !existingKeys.has(`${ins.codigo.toLowerCase()}::${ins.nome.toLowerCase()}`),
    );
    if (toInsert.length > 0) {
      const fornIds = new Set(
        toInsert.map((ins) => ins.fornecedor_padrao_id).filter((id): id is string => Boolean(id)),
      );
      for (const fId of fornIds) {
        await assertOrgRecordExists(
          supabase,
          "mg_fornecedores",
          fId,
          organizationId,
          "Fornecedor padrão",
        );
      }
      const { error } = await supabase.from("mg_insumos_estoque").insert(
        toInsert.map((ins) => ({
          organization_id: organizationId,
          codigo: ins.codigo,
          nome: ins.nome,
          categoria: ins.categoria,
          unidade: ins.unidade,
          estoque_atual: ins.estoque_atual,
          estoque_minimo: ins.estoque_minimo,
          custo_unitario: ins.custo_unitario,
          fornecedor_padrao_id: ins.fornecedor_padrao_id ?? null,
          origem_importacao: ins.origem_importacao ?? "zenite_csv",
          ativo: ins.ativo,
        })),
      );
      if (error) throw new RepoError("internal_error", error.message, 500);
      insumosInserted = toInsert.length;
    }
  }

  return {
    machines: machinesInserted,
    substrates: substratesInserted,
    finishes: finishesInserted,
    insumos: insumosInserted,
  };
}
