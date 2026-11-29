import { describe, expect, it } from "vitest";
import { MG_PRESETS_SUBSTRATOS } from "@/lib/metrikgraf/presets/catalogData";
import { buildLocalSubstratesFromCatalog } from "@/lib/metrikgraf/cadastros/defaults";
import { aplicarCompraNoEstoque, baixarEstoqueAoLiberarOs } from "@/lib/metrikgraf/estoque/baixaOs";
import type { OrdemServicoRecord } from "@/lib/metrikgraf/ordens-servico/defaults";

const baseSubstrates = buildLocalSubstratesFromCatalog(
  MG_PRESETS_SUBSTRATOS as unknown as Array<Record<string, unknown>>,
);

function buildMockOs(opts: {
  id: string;
  substratoId?: string | null;
  substratoNome: string;
  folhasInteiras: number;
  estoqueBaixadoEm?: string | null;
}): OrdemServicoRecord {
  return {
    id: opts.id,
    numeroSequencial: 1099,
    codigoExibicao: "OS-1099",
    orcamentoId: null,
    orcamentoCodigo: null,
    orcamentoItemId: null,
    cliente: {
      clienteId: null,
      tipoPessoa: "PJ",
      grupoCliente: "empresa",
      nomeRazao: "Cliente Teste Ltda",
      nomeFantasia: null,
      cpfCnpj: "11.222.333/0001-81",
      inscricaoEstadual: "ISENTO",
      inscricaoMunicipal: null,
      solicitanteNome: null,
      telefoneSolicitante: "(61) 99999-0000",
      email: null,
      enderecoCompleto: null,
    },
    vendedorNome: "Daniel Brito",
    tituloServico: "Folder Teste A4",
    tipoOrcamentoNome: "Panfleto / Folder Comercial",
    quantidade: 1000,
    unidadeComercial: "Un",
    prazoEntrega: new Date().toISOString(),
    modalidadeEntrega: "Retirada no Balcão",
    localEntrega: null,
    etapaKanban: "impressao_corte",
    statusArte: "aprovada",
    bloquearProducaoSemSinal: false,
    condicaoPagamento: "a_vista",
    condicaoPagamentoTexto: "Pix",
    formaPagamentoPrevista: "Pix",
    valorTotal: 850,
    valorEntradaPrevisto: 0,
    instrucoesTecnicas: "",
    checklist: [],
    estoqueBaixadoEm: opts.estoqueBaixadoEm ?? null,
    snapshotProducao: {
      planos: [
        {
          planoId: "pl-1",
          nome: "Plano Principal",
          cores: "4x4",
          densidade: "Media",
          substratoId: opts.substratoId ?? null,
          substratoVariationId: null,
          substratoNome: opts.substratoNome,
          substratoTipo: "folha",
          substratoLarguraCm: 66,
          substratoAlturaCm: 96,
          comercialWCm: 21,
          comercialHCm: 29.7,
          prodWCm: 21.6,
          prodHCm: 30.3,
          sangriaMm: 3,
          paginasOuVias: 1,
          ehPaginado: false,
          formatoCorteLabel: "4× SRA3",
          folhasInteirasEstoque: opts.folhasInteiras,
          folhasBrutasMaquina: opts.folhasInteiras * 4,
          cutParts: 4,
          cutWCm: 33,
          cutHCm: 48,
          feedWCm: 33,
          feedHCm: 48,
          cols: 1,
          rows: 2,
          effectiveUp: 2,
          rotated: false,
          gripperMm: 12,
          maquinaNome: "Xerox Versant 180",
          maquinaCodigo: null,
          machineVelocidadeLabel: "2200 fls/h",
          tempoMin: 20,
          metrosLinearesBobina: 0,
          metrosQuadradosTotais: 0,
          instrucaoAlmoxarifado: "Retirar 130 folhas inteiras",
          estruturaMetalon: null,
        },
      ],
      roteiro: [],
      insumosExtras: [],
    },
    ordemColuna: 0,
    pagamentos: [],
    ativo: true,
    criadoEm: new Date().toISOString(),
    atualizadoEm: new Date().toISOString(),
  };
}

describe("Baixa Idempotente na O.S. & Entrada de Compras no Estoque", () => {
  it("baixa estoque automaticamente ao liberar O.S. uma única vez e permite saldo negativo com alerta", () => {
    const sub = { ...baseSubstrates[0]!, estoque_atual: 50, estoque_minimo: 20 };
    const os = buildMockOs({
      id: "os-teste-1",
      substratoId: sub.id,
      substratoNome: sub.nome,
      folhasInteiras: 80,
    });

    const first = baixarEstoqueAoLiberarOs({
      os,
      substrates: [sub],
      insumos: [],
      usuarioNome: "Operador",
    });

    expect(first.baixadoAgora).toBe(true);
    expect(first.substrates[0]!.estoque_atual).toBe(-30);
    expect(first.alertas.length).toBeGreaterThan(0);
    expect(first.movimentacoes).toHaveLength(1);
    expect(first.movimentacoes[0]!.tipo).toBe("baixa_os");

    const second = baixarEstoqueAoLiberarOs({
      os: { ...os, estoqueBaixadoEm: first.estoqueBaixadoEm },
      substrates: first.substrates,
      insumos: [],
      usuarioNome: "Operador",
    });
    expect(second.baixadoAgora).toBe(false);
    expect(second.substrates[0]!.estoque_atual).toBe(-30);
    expect(second.movimentacoes).toHaveLength(0);
  });

  it("aplica entrada de compra somando saldo no estoque e atualizando custo unitário do substrato", () => {
    const sub = { ...baseSubstrates[0]!, estoque_atual: 10, custo_unitario: 1.5 };
    const res = aplicarCompraNoEstoque({
      compraId: "comp-1",
      numeroPedido: "CP-001",
      substrates: [sub],
      insumos: [],
      atualizarCusto: true,
      itens: [
        {
          id: "it-1",
          entidade_tipo: "substrato",
          entidade_id: sub.id,
          descricao: sub.nome,
          unidade: "folha",
          quantidade: 500,
          custo_unitario: 1.85,
          subtotal: 925,
        },
      ],
      usuarioNome: "Compras",
    });

    expect(res.substrates[0]!.estoque_atual).toBe(510);
    expect(res.substrates[0]!.custo_unitario).toBe(1.85);
    expect(res.movimentacoes).toHaveLength(1);
    expect(res.movimentacoes[0]!.tipo).toBe("entrada_compra");
  });
});
