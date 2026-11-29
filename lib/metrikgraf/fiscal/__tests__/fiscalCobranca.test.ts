import { describe, expect, it } from "vitest";
import {
  buildPixPayload,
  crc16Ccitt,
  emitirDocumentoFiscalOuCobranca,
} from "../engine";
import { decodeLinhaDigitavel } from "@/lib/metrikgraf/financeiro/boletoParser";
import type { TenantEmpresaConfig, TenantIntegracoesConfig } from "@/lib/metrikgraf/validators/erpSuite";

const mockEmpresa: TenantEmpresaConfig = {
  nomeFantasia: "MetrikGraf Gráfica",
  razaoSocial: "MetrikGraf Indústria Gráfica Ltda",
  cnpj: "11.222.333/0001-81",
  inscricaoEstadual: "0738190200155",
  inscricaoMunicipal: "1029481",
  cnae: "1813001",
  regimeTributario: "simples_nacional",
  telefoneWhatsapp: "(61) 99999-0000",
  emailComercial: "contato@metrikgraf.com.br",
  enderecoCompleto: "SCLN 205 Bloco A — Brasília/DF",
  cidade: "Brasília",
  uf: "DF",
  cep: "70843510",
  logoUrl: null,
  alertaVencimentoDias: 3,
  exigirLogin: false,
};

const mockInteg: TenantIntegracoesConfig = {
  fiscalProvedor: "sefaz_a1_direto",
  fiscalAmbiente: "homologacao",
  fiscalApiToken: "",
  sefazUf: "DF",
  sefazSerieNfe: 1,
  sefazProximoNumeroNfe: 12,
  nfseSerie: "RPS",
  nfseProximoNumero: 5,
  nfseCodigoServicoPadrao: "13.05",
  nfseAliquotaIssPct: 2,
  certificadoA1Nome: "certificado_a1_empresa.pfx",
  certificadoA1Validade: "2027-08-01",
  certificadoA1Base64: null,
  certificadoA1SenhaMasked: "****",
  boletoProvedor: "boleto_homologacao_local",
  boletoAmbiente: "homologacao",
  boletoApiToken: "",
  boletoClientId: "",
  boletoClientSecretMasked: "",
  boletoMtlsCertB64: null,
  boletoMtlsKeyB64: null,
  boletoChavePix: "11222333000181",
  boletoMultaPct: 2,
  boletoJurosMesPct: 1,
};

describe("Emissão Fiscal (Sefaz A1 Direto / NFS-e) & Boleto FEBRABAN", () => {
  it("gera NF-e v4.00 com Chave de Acesso de 44 dígitos válida e XML em homologação via Sefaz A1 Direto", () => {
    const res = emitirDocumentoFiscalOuCobranca({
      tipoDocumento: "nfe",
      empresa: mockEmpresa,
      integracoes: mockInteg,
      cliente: {
        id: "cli-1",
        nomeRazao: "Construtora Horizonte Ltda",
        cpfCnpj: "22.333.444/0001-81",
        inscricaoEstadual: "ISENTO",
        enderecoCompleto: "SIA Trecho 3 — Brasília/DF",
      },
      valorTotal: 1590.4,
      descricaoItens: "1.000 un Folder Institucional A4 Couchê 170g",
      osId: "os-10",
      osCodigo: "OS-1090",
      emitidoPor: "Daniel Brito",
    });

    expect(res.ok).toBe(true);
    expect(res.documento.tipo_documento).toBe("nfe");
    expect(res.documento.chave_acesso).toMatch(/^\d{44}$/);
    expect(res.documento.xml_conteudo).toContain("<NFe");
    expect(res.documento.status).toBe("homologacao_emitida");
  });

  it("emite alerta claro ao solicitar NFS-e municipal enquanto provedor estiver em sefaz_a1_direto", () => {
    const res = emitirDocumentoFiscalOuCobranca({
      tipoDocumento: "nfse",
      empresa: mockEmpresa,
      integracoes: mockInteg,
      cliente: {
        nomeRazao: "Cliente Serviço Ltda",
        cpfCnpj: "22.333.444/0001-81",
      },
      valorTotal: 900,
      descricaoItens: "Instalação em campo de fachada ACM",
      emitidoPor: "Daniel Brito",
    });

    expect(res.ok).toBe(true);
    expect(res.avisoProvedor).toContain("Sefaz A1 direto emite apenas NF-e");
  });

  it("gera Boleto bancário FEBRABAN decodificável com Linha Digitável válida e Pix Copia-e-Cola", () => {
    const res = emitirDocumentoFiscalOuCobranca({
      tipoDocumento: "boleto",
      empresa: mockEmpresa,
      integracoes: mockInteg,
      cliente: {
        nomeRazao: "Cliente Boleto SA",
        cpfCnpj: "22.333.444/0001-81",
      },
      valorTotal: 745.8,
      dataVencimento: "2026-12-15",
      descricaoItens: "Saldo OS-1090",
      emitidoPor: "Financeiro",
    });

    expect(res.ok).toBe(true);
    expect(res.documento.linha_digitavel).toBeTruthy();
    expect(res.documento.pix_copia_cola).toContain("11222333000181");
    const decoded = decodeLinhaDigitavel(
      res.documento.linha_digitavel!,
      new Date("2026-11-28T12:00:00Z"),
    );
    expect(decoded).not.toBeNull();
    expect(decoded!.valor).toBe(745.8);
    expect(decoded!.dataVencimento).toBe("2026-12-15");
  });

  it("gera Pix EMV TLV com comprimentos dinâmicos e CRC16-CCITT válido (0x1021) para chaves variadas", () => {
    const payload = buildPixPayload({
      pixChave: "financeiro@metrikgraf.com.br",
      valor: 1234.5,
      merchantName: "METRIKGRAF",
      merchantCity: "BRASILIA",
      txid: "BOL12345",
    });

    // Verifica CRC16-CCITT real nos últimos 4 hexadecimais após 6304
    expect(payload).toMatch(/6304[0-9A-F]{4}$/);
    const bodyWith6304 = payload.slice(0, -4);
    const crc = payload.slice(-4);
    expect(crc).toBe(crc16Ccitt(bodyWith6304));

    // Verifica TLV dinâmico de tag 26 (MAI), 54 (valor), 59 (nome), 60 (cidade) e 62 (txid)
    const key = "financeiro@metrikgraf.com.br";
    const expectedMaiInner = `0014br.gov.bcb.pix01${String(key.length).padStart(2, "0")}${key}`;
    expect(payload).toContain(`26${String(expectedMaiInner.length).padStart(2, "0")}${expectedMaiInner}`);
    expect(payload).toContain("54071234.50");
    expect(payload).toContain("5910METRIKGRAF");
    expect(payload).toContain("6008BRASILIA");
    expect(payload).toContain("62120508BOL12345");
  });

  it("aceita CNPJ alfanumérico válido na emissão de NF-e e Boleto com Pix", () => {
    const resNfe = emitirDocumentoFiscalOuCobranca({
      tipoDocumento: "nfe",
      empresa: mockEmpresa,
      integracoes: mockInteg,
      cliente: {
        id: "cli-alfa",
        nomeRazao: "Empresa Alfanumérica Ltda",
        cpfCnpj: "12.ABC.345/01DE-35",
      },
      valorTotal: 500,
      descricaoItens: "Impressão Offset",
    });

    expect(resNfe.ok).toBe(true);
    expect(resNfe.documento.xml_conteudo).toContain("<CNPJ>12ABC34501DE35</CNPJ>");

    const resBoleto = emitirDocumentoFiscalOuCobranca({
      tipoDocumento: "boleto",
      empresa: { ...mockEmpresa, cnpj: "12.ABC.345/01DE-35" },
      integracoes: { ...mockInteg, boletoChavePix: "" },
      cliente: {
        nomeRazao: "Empresa Alfanumérica Ltda",
        cpfCnpj: "12.ABC.345/01DE-35",
      },
      valorTotal: 500,
      descricaoItens: "Boleto Alfanumérico",
    });

    expect(resBoleto.ok).toBe(true);
    expect(resBoleto.documento.pix_copia_cola).toContain("12ABC34501DE35");
  });
});
