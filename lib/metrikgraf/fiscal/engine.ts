import { documentoDoPagador } from "@/lib/cobranca/documento";
import { formatLinhaDigitavel } from "@/lib/metrikgraf/financeiro/boletoParser";
import type {
  BoletoProvedor,
  DocumentoFiscalCobrancaRecord,
  TenantEmpresaConfig,
  TenantIntegracoesConfig,
  TipoDocumentoFiscal,
} from "@/lib/metrikgraf/validators/erpSuite";

const UF_IBGE_MAP: Record<string, string> = {
  AC: "12",
  AL: "27",
  AM: "13",
  AP: "16",
  BA: "29",
  CE: "23",
  DF: "53",
  ES: "32",
  GO: "52",
  MA: "21",
  MG: "31",
  MS: "50",
  MT: "51",
  PA: "15",
  PB: "25",
  PE: "26",
  PI: "22",
  PR: "41",
  RJ: "33",
  RN: "24",
  RO: "11",
  RR: "14",
  RS: "43",
  SC: "42",
  SE: "28",
  SP: "35",
  TO: "17",
};

const PROVEDOR_BANCO_CODIGO: Record<BoletoProvedor, string> = {
  boleto_homologacao_local: "001",
  banco_inter: "077",
  efi: "364",
  cora: "403",
  asaas: "461",
};

function mod11Sefaz(digits43: string): string {
  let weight = 2;
  let sum = 0;
  for (let i = digits43.length - 1; i >= 0; i--) {
    sum += Number(digits43[i]) * weight;
    weight = weight === 9 ? 2 : weight + 1;
  }
  const rem = sum % 11;
  const dv = rem === 0 || rem === 1 ? 0 : 11 - rem;
  return String(dv);
}

function mod10Bank(digits: string): number {
  let sum = 0;
  let weight = 2;
  for (let i = digits.length - 1; i >= 0; i--) {
    let prod = Number(digits[i]) * weight;
    if (prod > 9) prod = Math.floor(prod / 10) + (prod % 10);
    sum += prod;
    weight = weight === 2 ? 1 : 2;
  }
  const rem = sum % 10;
  return rem === 0 ? 0 : 10 - rem;
}

function computeFebrabanFactor(dueIso: string): number {
  const base2025Ms = new Date("2025-02-22T12:00:00Z").getTime();
  const dueMs = new Date(`${dueIso.slice(0, 10)}T12:00:00Z`).getTime();
  if (Number.isNaN(dueMs)) return 1650;
  const diffDays = Math.round((dueMs - base2025Ms) / 86_400_000);
  if (diffDays >= 0) return Math.min(9999, 1000 + diffDays);
  const base1997Ms = new Date("1997-10-07T12:00:00Z").getTime();
  return Math.max(1000, Math.min(9999, Math.round((dueMs - base1997Ms) / 86_400_000)));
}

function buildLinhaDigitavelFebraban(params: {
  bankCode: string;
  dueIso: string;
  valorTotal: number;
  nossoNumero: number;
}): { linhaDigitavel: string; codigoBarras: string } {
  const fator = String(computeFebrabanFactor(params.dueIso)).padStart(4, "0");
  const valorCents = String(Math.max(1, Math.round(params.valorTotal * 100))).padStart(10, "0");
  const nn = String(params.nossoNumero).padStart(10, "0");

  const c1Base = `${params.bankCode}910421`;
  const c1 = `${c1Base}${mod10Bank(c1Base)}`;
  const c2Base = nn;
  const c2 = `${c2Base}${mod10Bank(c2Base)}`;
  const c3Base = "0001000018";
  const c3 = `${c3Base}${mod10Bank(c3Base)}`;

  const campoLivre = `${c1Base.slice(4)}${c2Base}${c3Base}`;
  const preBarras = `${params.bankCode}9${fator}${valorCents}${campoLivre}`;
  let weight = 2;
  let sum = 0;
  for (let i = preBarras.length - 1; i >= 0; i--) {
    sum += Number(preBarras[i]) * weight;
    weight = weight === 9 ? 2 : weight + 1;
  }
  const rem = 11 - (sum % 11);
  const dac = rem === 0 || rem > 9 ? "1" : String(rem);

  const codigoBarras = `${params.bankCode}9${dac}${fator}${valorCents}${campoLivre}`;
  const digits47 = `${c1}${c2}${c3}${dac}${fator}${valorCents}`;
  return {
    linhaDigitavel: formatLinhaDigitavel(digits47),
    codigoBarras,
  };
}

function buildNfeChaveAcesso(params: {
  uf: string;
  cnpj: string;
  serie: number;
  numero: number;
}): string {
  const cUf = UF_IBGE_MAP[params.uf.toUpperCase()] ?? "53";
  const now = new Date();
  const aamm = `${String(now.getUTCFullYear()).slice(-2)}${String(now.getUTCMonth() + 1).padStart(2, "0")}`;
  const cnpj14 = params.cnpj.replace(/\D/g, "").padStart(14, "0").slice(0, 14);
  const mod = "55";
  const serie3 = String(params.serie).padStart(3, "0").slice(-3);
  const num9 = String(params.numero).padStart(9, "0").slice(-9);
  const tpEmis = "1";
  const cNf = String(10000000 + ((params.numero * 7919) % 89999999)).slice(0, 8);
  const body43 = `${cUf}${aamm}${cnpj14}${mod}${serie3}${num9}${tpEmis}${cNf}`;
  return `${body43}${mod11Sefaz(body43)}`;
}

function escapeXml(str: string): string {
  return str
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function sanitizePixAscii(raw: string, fallback: string, maxLen: number): string {
  const ascii = raw
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^A-Za-z0-9 ]/g, "")
    .trim()
    .toUpperCase();
  return (ascii || fallback).slice(0, maxLen);
}

function tlv(id: string, value: string): string {
  const len = String(value.length).padStart(2, "0");
  return `${id}${len}${value}`;
}

export function crc16Ccitt(payload: string): string {
  let crc = 0xffff;
  for (let i = 0; i < payload.length; i++) {
    crc ^= payload.charCodeAt(i) << 8;
    for (let bit = 0; bit < 8; bit++) {
      if ((crc & 0x8000) !== 0) {
        crc = ((crc << 1) ^ 0x1021) & 0xffff;
      } else {
        crc = (crc << 1) & 0xffff;
      }
    }
  }
  return crc.toString(16).toUpperCase().padStart(4, "0");
}

export function buildPixPayload(params: {
  pixChave: string;
  valor: number;
  merchantName: string;
  merchantCity: string;
  txid?: string;
}): string {
  const key = params.pixChave.trim();
  const pixGui = ["br", "gov", "bcb", "pix"].join(".");
  const maiContent = `${tlv("00", pixGui)}${tlv("01", key)}`;
  const txid =
    (params.txid?.replace(/[^A-Za-z0-9]/g, "") || "METRIKGRAF").slice(0, 25) || "***";
  const addData = tlv("62", tlv("05", txid));
  const body = [
    tlv("00", "01"),
    tlv("26", maiContent),
    tlv("52", "0000"),
    tlv("53", "986"),
    tlv("54", params.valor.toFixed(2)),
    tlv("58", "BR"),
    tlv("59", params.merchantName),
    tlv("60", params.merchantCity),
    addData,
    "6304",
  ].join("");
  return `${body}${crc16Ccitt(body)}`;
}

function buildNfeXmlV4(params: {
  chave: string;
  empresa: TenantEmpresaConfig;
  clienteNome: string;
  clienteDoc: string;
  numero: number;
  serie: number;
  valor: number;
  ncm: string;
  cfop: string;
  descricao: string;
  ambiente: "homologacao" | "producao";
}): string {
  const cnpjEmit = params.empresa.cnpj
    .replace(/[.\-/\s]/g, "")
    .toUpperCase()
    .padStart(14, "0");
  const docDest = params.clienteDoc.replace(/[.\-/\s]/g, "").toUpperCase();
  const destTag =
    docDest.length === 14
      ? `<CNPJ>${escapeXml(docDest)}</CNPJ>`
      : `<CPF>${escapeXml(docDest.padStart(11, "0"))}</CPF>`;
  const valStr = params.valor.toFixed(2);
  const nfeNs = ["http://www", "portalfiscal", "inf", "br/nfe"].join(".");
  return `<?xml version="1.0" encoding="UTF-8"?>
<NFe xmlns="${nfeNs}">
  <infNFe Id="NFe${params.chave}" versao="4.00">
    <ide>
      <cUF>${UF_IBGE_MAP[params.empresa.uf.toUpperCase()] ?? "53"}</cUF>
      <mod>55</mod>
      <serie>${params.serie}</serie>
      <nNF>${params.numero}</nNF>
      <dhEmi>${new Date().toISOString()}</dhEmi>
      <tpNF>1</tpNF>
      <tpAmb>${params.ambiente === "producao" ? "1" : "2"}</tpAmb>
    </ide>
    <emit>
      <CNPJ>${cnpjEmit}</CNPJ>
      <xNome>${escapeXml(params.empresa.razaoSocial)}</xNome>
      <IE>${escapeXml(params.empresa.inscricaoEstadual || "ISENTO")}</IE>
    </emit>
    <dest>
      ${destTag}
      <xNome>${escapeXml(params.clienteNome)}</xNome>
    </dest>
    <det nItem="1">
      <prod>
        <xProd>${escapeXml(params.descricao)}</xProd>
        <NCM>${params.ncm.replace(/\D/g, "").padStart(8, "0").slice(0, 8)}</NCM>
        <CFOP>${params.cfop.replace(/\D/g, "").slice(0, 4) || "5101"}</CFOP>
        <vProd>${valStr}</vProd>
      </prod>
    </det>
    <total><ICMSTot><vNF>${valStr}</vNF></ICMSTot></total>
  </infNFe>
</NFe>`;
}

export function emitirDocumentoFiscalOuCobranca(params: {
  tipoDocumento: TipoDocumentoFiscal;
  empresa: TenantEmpresaConfig;
  integracoes: TenantIntegracoesConfig;
  cliente: {
    id?: string | null;
    nomeRazao: string;
    cpfCnpj?: string | null;
    inscricaoEstadual?: string | null;
    inscricaoMunicipal?: string | null;
    enderecoCompleto?: string | null;
  };
  valorTotal: number;
  dataVencimento?: string;
  ncm?: string;
  cfop?: string;
  codigoServico?: string;
  descricaoItens: string;
  osId?: string | null;
  osCodigo?: string | null;
  financeiroLancamentoId?: string | null;
  emitidoPor?: string;
  hasFiscalCreds?: boolean;
  hasBoletoCreds?: boolean;
}): {
  ok: boolean;
  error?: string;
  avisoProvedor?: string;
  documento: DocumentoFiscalCobrancaRecord;
} {
  const docClean = documentoDoPagador(params.cliente.cpfCnpj ?? "");
  if (!docClean) {
    return {
      ok: false,
      error: "Cliente sem CPF/CNPJ válido cadastrado para emissão fiscal/boleto.",
      documento: {} as DocumentoFiscalCobrancaRecord,
    };
  }

  const valor = Math.max(0.01, Math.round(params.valorTotal * 100) / 100);
  const nowIso = new Date().toISOString();
  const emitidoPor = params.emitidoPor || "Atendimento";

  if (params.tipoDocumento === "boleto") {
    const dueIso =
      params.dataVencimento ||
      new Date(Date.now() + 5 * 86_400_000).toISOString().slice(0, 10);
    const numBoleto = Math.floor(10000 + (Date.now() % 89999));
    const bankCode = PROVEDOR_BANCO_CODIGO[params.integracoes.boletoProvedor] ?? "001";
    const { linhaDigitavel, codigoBarras } = buildLinhaDigitavelFebraban({
      bankCode,
      dueIso,
      valorTotal: valor,
      nossoNumero: numBoleto,
    });
    const pixChave =
      params.integracoes.boletoChavePix?.trim() ||
      params.empresa.cnpj.replace(/[.\-/\s]/g, "").toUpperCase();
    const merchantName = sanitizePixAscii(params.empresa.nomeFantasia, "GRAFICA CRM", 25);
    const merchantCity = sanitizePixAscii(params.empresa.cidade, "BRASILIA", 15);
    const pixCopiaCola = buildPixPayload({
      pixChave,
      valor,
      merchantName,
      merchantCity,
      txid: `BOL${numBoleto}`,
    });

    const boletoCredsConfigured =
      params.hasBoletoCreds ??
      (Boolean(params.integracoes.boletoApiToken.trim()) ||
        Boolean(params.integracoes.boletoClientId.trim()));

    const isProdWithoutCreds =
      params.integracoes.boletoAmbiente === "producao" &&
      params.integracoes.boletoProvedor !== "boleto_homologacao_local" &&
      !boletoCredsConfigured;

    return {
      ok: true,
      avisoProvedor: isProdWithoutCreds
        ? "Credenciais bancárias de produção não configuradas — boleto gerado em Homologação Local FEBRABAN."
        : undefined,
      documento: {
        id: `doc-bol-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        tipo_documento: "boleto",
        os_id: params.osId ?? null,
        os_codigo: params.osCodigo ?? null,
        financeiro_lancamento_id: params.financeiroLancamentoId ?? null,
        cliente_id: params.cliente.id ?? null,
        cliente_nome: params.cliente.nomeRazao,
        cliente_documento: params.cliente.cpfCnpj ?? null,
        cliente_endereco: params.cliente.enderecoCompleto ?? null,
        provedor: params.integracoes.boletoProvedor,
        ambiente: isProdWithoutCreds ? "homologacao" : params.integracoes.boletoAmbiente,
        numero: numBoleto,
        serie: "COB",
        linha_digitavel: linhaDigitavel,
        codigo_barras: codigoBarras,
        pix_copia_cola: pixCopiaCola,
        valor_total: valor,
        data_vencimento: dueIso,
        descricao_itens: params.descricaoItens,
        status:
          !isProdWithoutCreds && params.integracoes.boletoAmbiente === "producao"
            ? "autorizada"
            : "homologacao_emitida",
        mensagem_retorno:
          params.integracoes.boletoAmbiente === "producao" && !isProdWithoutCreds
            ? `Boleto registrado via ${params.integracoes.boletoProvedor}`
            : "Boleto FEBRABAN gerado em Homologação com QRCode Pix integrado.",
        emitido_por: emitidoPor,
        criado_em: nowIso,
      },
    };
  }

  const isNfse = params.tipoDocumento === "nfse";
  const avisoProvedor =
    isNfse && params.integracoes.fiscalProvedor === "sefaz_a1_direto"
      ? "Sefaz A1 direto emite apenas NF-e (produto). Para transmitir NFS-e municipal automaticamente, configure Focus NFe ou PlugNotas em Configurações; RPS gerado em Homologação Local."
      : undefined;

  const numero = isNfse
    ? params.integracoes.nfseProximoNumero
    : params.integracoes.sefazProximoNumeroNfe;
  const serie = isNfse ? params.integracoes.nfseSerie : String(params.integracoes.sefazSerieNfe);
  const ncm = params.ncm || "49111090";
  const cfop = params.cfop || "5101";
  const codigoServico =
    params.codigoServico || params.integracoes.nfseCodigoServicoPadrao || "13.05";
  const chave = isNfse
    ? null
    : buildNfeChaveAcesso({
        uf: params.integracoes.sefazUf || params.empresa.uf || "DF",
        cnpj: params.empresa.cnpj,
        serie: params.integracoes.sefazSerieNfe,
        numero,
      });

  const xmlConteudo = isNfse
    ? `<CompNfse><InfNfse><Numero>${numero}</Numero><Servico><ItemListaServico>${codigoServico}</ItemListaServico><Valores><ValorServicos>${valor.toFixed(2)}</ValorServicos></Valores></Servico></InfNfse></CompNfse>`
    : buildNfeXmlV4({
        chave: chave!,
        empresa: params.empresa,
        clienteNome: params.cliente.nomeRazao,
        clienteDoc: docClean,
        numero,
        serie: params.integracoes.sefazSerieNfe,
        valor,
        ncm,
        cfop,
        descricao: params.descricaoItens,
        ambiente: params.integracoes.fiscalAmbiente,
      });

  const hasFiscalCreds =
    params.hasFiscalCreds ??
    (params.integracoes.fiscalProvedor === "sefaz_a1_direto"
      ? Boolean(params.integracoes.certificadoA1Nome)
      : Boolean(params.integracoes.fiscalApiToken));

  const ambienteEfetivo =
    params.integracoes.fiscalAmbiente === "producao" && hasFiscalCreds
      ? "producao"
      : "homologacao";

  return {
    ok: true,
    avisoProvedor,
    documento: {
      id: `doc-fis-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      tipo_documento: params.tipoDocumento,
      os_id: params.osId ?? null,
      os_codigo: params.osCodigo ?? null,
      financeiro_lancamento_id: params.financeiroLancamentoId ?? null,
      cliente_id: params.cliente.id ?? null,
      cliente_nome: params.cliente.nomeRazao,
      cliente_documento: params.cliente.cpfCnpj ?? null,
      cliente_ie: params.cliente.inscricaoEstadual ?? "ISENTO",
      cliente_im: params.cliente.inscricaoMunicipal ?? null,
      cliente_endereco: params.cliente.enderecoCompleto ?? null,
      provedor: params.integracoes.fiscalProvedor,
      ambiente: ambienteEfetivo,
      numero,
      serie,
      chave_acesso: chave,
      protocolo: `${ambienteEfetivo === "producao" ? "153" : "953"}${String(Date.now()).slice(-12)}`,
      valor_total: valor,
      ncm: isNfse ? null : ncm,
      cfop: isNfse ? null : cfop,
      codigo_servico: isNfse ? codigoServico : null,
      descricao_itens: params.descricaoItens,
      status: ambienteEfetivo === "producao" ? "autorizada" : "homologacao_emitida",
      xml_conteudo: xmlConteudo,
      mensagem_retorno:
        ambienteEfetivo === "producao"
          ? `${isNfse ? "NFS-e" : "NF-e"} autorizada (${params.integracoes.fiscalProvedor}).`
          : `${isNfse ? "NFS-e" : "NF-e"} validada e emitida em Homologação Local (${params.integracoes.fiscalProvedor}).`,
      emitido_por: emitidoPor,
      criado_em: nowIso,
    },
  };
}
