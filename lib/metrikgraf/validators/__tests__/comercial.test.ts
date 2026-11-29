import { describe, expect, it } from "vitest";
import { DEFAULT_CLIENTES_SEED, DEFAULT_PRODUTOS_SEED } from "@/lib/metrikgraf/comercial/defaults";
import {
  ClienteSchema,
  formatCpfCnpj,
  formatTelefoneBR,
  isValidCnpjDigits,
  isValidCpfDigits,
  ProdutoTemplateSchema,
} from "@/lib/metrikgraf/validators/comercial";

describe("Comercial Passo 4 — Validadores de Clientes & Produtos/Templates", () => {
  it("valida CPF/CNPJ e formata documentos + WhatsApp do solicitante", () => {
    expect(isValidCpfDigits("52998224725")).toBe(true);
    expect(isValidCpfDigits("11111111111")).toBe(false);
    expect(isValidCnpjDigits("11222333000181")).toBe(true);
    expect(isValidCnpjDigits("11222333000182")).toBe(false);

    expect(formatCpfCnpj("11222333000181")).toBe("11.222.333/0001-81");
    expect(formatCpfCnpj("52998224725")).toBe("529.982.247-25");
    expect(formatTelefoneBR("61998124410")).toBe("(61) 99812-4410");
  });

  it("valida todos os clientes seed padrão (Empresas, Governo e Cliente Final) e rejeita cliente sem telefone do solicitante", () => {
    expect(DEFAULT_CLIENTES_SEED.some((c) => c.grupo_cliente === "empresa")).toBe(true);
    expect(DEFAULT_CLIENTES_SEED.some((c) => c.grupo_cliente === "governo")).toBe(true);
    expect(DEFAULT_CLIENTES_SEED.some((c) => c.grupo_cliente === "cliente_final")).toBe(true);

    for (const c of DEFAULT_CLIENTES_SEED) {
      const parsed = ClienteSchema.safeParse(c);
      expect(parsed.success, `Falha no cliente ${c.nome_razao}`).toBe(true);
    }

    const gov = ClienteSchema.safeParse({
      tipo_pessoa: "PJ",
      grupo_cliente: "governo",
      nome_razao: "Prefeitura Teste",
      cpf_cnpj: "11222333000181",
      inscricao_estadual: "0809427800174",
      inscricao_municipal: "123456-0",
      telefone_solicitante: "(61) 99999-1234",
    });
    expect(gov.success).toBe(true);

    const semWhats = ClienteSchema.safeParse({
      tipo_pessoa: "PJ",
      grupo_cliente: "empresa",
      nome_razao: "Empresa Teste Ltda",
      cpf_cnpj: "11222333000181",
      telefone_solicitante: "",
    });
    expect(semWhats.success).toBe(false);

    const cnpjInvalido = ClienteSchema.safeParse({
      tipo_pessoa: "PJ",
      grupo_cliente: "empresa",
      nome_razao: "Empresa Documento Inválido",
      cpf_cnpj: "11.222.333/0001-99",
      telefone_solicitante: "(61) 99999-1234",
    });
    expect(cnpjInvalido.success).toBe(false);
  });

  it("valida os 15 templates padrão de Produtos & Serviços vinculados ao Passo 2 e bloqueia margem + imposto >= 95%", () => {
    expect(DEFAULT_PRODUTOS_SEED).toHaveLength(15);
    for (const p of DEFAULT_PRODUTOS_SEED) {
      const parsed = ProdutoTemplateSchema.safeParse(p);
      expect(parsed.success, `Falha no template ${p.nome}`).toBe(true);
      expect(p.planos_padrao_json[0]?.maquina_codigo).toBeTruthy();
      expect(p.planos_padrao_json[0]?.substrato_codigo).toBeTruthy();
      expect(p.acabamentos_comuns_json.length).toBeGreaterThan(0);
      for (const acab of p.acabamentos_comuns_json) {
        expect(acab.tipo).toBe("cadastrado");
        expect(acab.acabamento_codigo).toMatch(/^ACB-/);
      }
    }

    const comTerceirizado = ProdutoTemplateSchema.safeParse({
      nome: "Pasta c/ Faca Especial Terceirizada",
      sangria_padrao_mm: 5,
      acabamentos_comuns_json: [
        {
          tipo: "terceirizado",
          nome: "Corte e Vinco Faca Externa",
          unidade_calculo: "fixo",
          custo_manual: 220.5,
          fornecedor_obs: "Faca + batida terceirizada",
        },
      ],
    });
    expect(comTerceirizado.success).toBe(true);

    const somaInvalida = ProdutoTemplateSchema.safeParse({
      nome: "Produto Teste Margem Impossível",
      sangria_padrao_mm: 3,
      margem_padrao_pct: 80,
      impostos_padrao_pct: 20,
    });
    expect(somaInvalida.success).toBe(false);
  });
});
