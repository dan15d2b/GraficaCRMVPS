import { z } from "zod";

const nonNegNum = z.number().finite().min(0);

export const CRITERIOS_RATEIO_RKW = [
  { id: "direto_cc", label: "Direto CC", desc: "Alocado integralmente ao centro escolhido" },
  { id: "peso_produtivo", label: "Peso Produtivo (%)", desc: "Rateado pelo peso percentual de cada centro produtivo" },
  { id: "area_m2", label: "Área (m²)", desc: "Proporcional à área física ocupada (m²)" },
  { id: "horas_produtivas", label: "Horas Produtivas", desc: "Proporcional às horas efetivas mensais" },
  { id: "kwh", label: "Consumo (kWh)", desc: "Proporcional à potência/consumo instalado (kWh)" },
  { id: "funcionarios", label: "Nº Funcionários", desc: "Proporcional ao quadro de colaboradores" },
] as const;

export const NATUREZAS_DESPESA_RKW = [
  "Salários e Encargos",
  "Energia Elétrica",
  "Aluguel e Condomínio",
  "Água e Despesas Prediais",
  "Depreciação Extra",
  "Manutenção Preventiva",
  "Peças e Reposição",
  "Materiais Auxiliares",
  "Despesas Administrativas",
  "Despesas Comerciais",
  "Softwares, Internet & TI",
  "Custos Indiretos Gerais",
  "Outros Custos Personalizados",
] as const;

export const CriterioRateioEnum = z.enum([
  "direto_cc",
  "peso_produtivo",
  "area_m2",
  "horas_produtivas",
  "kwh",
  "funcionarios",
]);

export const TipoCentroRkwEnum = z.enum(["produtivo", "auxiliar_rateio"]);

export const CentroCustoRkwSchema = z
  .object({
    codigo: z
      .string()
      .trim()
      .min(2, "Código do centro é obrigatório")
      .max(30)
      .transform((v) => v.toUpperCase())
      .refine((v) => /^[A-Z0-9_-]+$/.test(v), "Código deve usar apenas letras, números, '-' ou '_'"),
    nome: z.string().trim().min(2, "Nome do centro é obrigatório").max(120),
    tipo_centro: TipoCentroRkwEnum.default("produtivo"),
    horas_disponiveis_mes: z.number().finite().min(0).max(744).default(200),
    eficiencia_operacional_pct: z.number().finite().min(0).max(100).default(80),
    area_m2: nonNegNum.default(0),
    consumo_kwh_instalado: nonNegNum.default(0),
    numero_funcionarios: z.number().int().min(0).max(5000).default(1),
    peso_rateio_indireto: z.number().finite().min(0).max(100).default(0),
    ativo: z.boolean().default(true),
  })
  .superRefine((data, ctx) => {
    if (data.tipo_centro === "produtivo" && data.horas_disponiveis_mes <= 0) {
      ctx.addIssue({
        code: "custom",
        path: ["horas_disponiveis_mes"],
        message: "Centro produtivo precisa ter horas disponíveis > 0 no mês.",
      });
    }
    if (data.tipo_centro === "produtivo" && data.eficiencia_operacional_pct <= 0) {
      ctx.addIssue({
        code: "custom",
        path: ["eficiencia_operacional_pct"],
        message: "Centro produtivo precisa ter eficiência operacional > 0%.",
      });
    }
  });

export const DespesaMensalRkwSchema = z.object({
  centro_custo_id: z.string().uuid().nullable().optional(),
  categoria: z.string().trim().min(2, "Natureza da despesa é obrigatória").max(100),
  descricao: z.string().trim().min(2, "Descrição é obrigatória").max(200),
  valor_mensal: z.number().finite().positive("Valor mensal deve ser maior que zero"),
  criterio_rateio: CriterioRateioEnum.default("peso_produtivo"),
  ratear_entre_produtivos: z.boolean().default(true),
  ativo: z.boolean().default(true),
});

export const MaquinaRkwVinculoSchema = z.object({
  rkw_centro_custo_id: z.string().uuid().nullable().optional(),
  custo_hora_rkw_manual: nonNegNum.nullable().optional(),
  valor_equipamento: nonNegNum.optional(),
  valor_residual: nonNegNum.optional(),
  vida_util_meses: z.number().int().min(1).max(600).optional(),
  horas_mes_referencia: z.number().finite().min(1).max(744).optional(),
});

export const ReprocessarRkwSchema = z.object({
  observacao: z.string().trim().max(300).optional().default("Reprocessamento manual do Mapa RKW"),
});

export type CentroCustoRkwPayload = z.infer<typeof CentroCustoRkwSchema>;
export type DespesaMensalRkwPayload = z.infer<typeof DespesaMensalRkwSchema>;
export type MaquinaRkwVinculoPayload = z.infer<typeof MaquinaRkwVinculoSchema>;
export type ReprocessarRkwPayload = z.infer<typeof ReprocessarRkwSchema>;
