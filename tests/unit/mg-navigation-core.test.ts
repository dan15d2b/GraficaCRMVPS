import { describe, expect, it } from "vitest";

import { NAV_CATALOG, NAV_GROUPS, type NavMetadata } from "@/lib/navigation/catalogo";
import { canSee, hubSections, sidebarGroups } from "@/lib/navigation/registry";

const CATALOGO = NAV_CATALOG as readonly NavMetadata[];

const GRAFICA_ROTAS_ESPERADAS = [
  { href: "/app/orcamentos", group: "grafica", minRole: "agent", sidebar: true },
  { href: "/app/producao", group: "grafica", minRole: "agent", sidebar: true },
  { href: "/app/financeiro", group: "grafica", minRole: "manager", sidebar: true },
  { href: "/app/estoque", group: "grafica", minRole: "agent", sidebar: false },
  { href: "/app/compras", group: "grafica", minRole: "agent", sidebar: false },
  { href: "/app/cadastros-tecnicos", group: "grafica", minRole: "manager", sidebar: false },
  { href: "/app/rkw", group: "grafica", minRole: "manager", sidebar: false },
  { href: "/app/boas-vindas-grafica", group: "grafica", minRole: "manager", sidebar: false },
  { href: "/app/relatorios-grafica", group: "analise", minRole: "manager", sidebar: false },
  { href: "/app/settings/fiscal", group: "organizacao", minRole: "manager", sidebar: false },
] as const;

describe("Navegação Core da Gráfica (MetrikGraf + DeskcommCRM)", () => {
  it("declara o grupo grafica nativo com hub /app/grafica", () => {
    const grupo = NAV_GROUPS.find((g) => g.id === ("grafica" as string));
    expect(grupo).toEqual({
      id: "grafica",
      label: "Gráfica",
      hub: { href: "/app/grafica", label: "Ver tudo em Gráfica" },
    });
  });

  it("regra 3b: todas as telas da Gráfica são nativas (sem modulo ou capacidade opcional)", () => {
    for (const expected of GRAFICA_ROTAS_ESPERADAS) {
      const item = CATALOGO.find((d) => d.href === expected.href);
      expect(item, `rota ausente do NAV_CATALOG: ${expected.href}`).toBeDefined();
      expect(item?.group).toBe(expected.group);
      expect(item?.minRole).toBe(expected.minRole);
      expect(Boolean(item?.sidebar)).toBe(expected.sidebar);
      expect(item?.modulo).toBeUndefined();
      expect(item?.capacidade).toBeUndefined();
    }
  });

  it("budget 900px: sidebar do grupo grafica exibe no máximo 3 itens de uso diário", () => {
    const gruposAdmin = sidebarGroups(false, "admin");
    const grafica = gruposAdmin.find((g) => g.group.id === ("grafica" as string));
    expect(grafica).toBeDefined();
    expect(grafica!.items.map((i) => i.href)).toEqual([
      "/app/orcamentos",
      "/app/producao",
      "/app/financeiro",
    ]);

    const crm = gruposAdmin.find((g) => g.group.id === "crm");
    expect(crm?.items.map((i) => i.href)).not.toContain("/app/producao");
    expect(crm?.items.map((i) => i.href)).not.toContain("/app/financeiro");
  });

  it("permissões: agent vê Orçamentos e Produção no sidebar mas não Financeiro/RKW/Cadastros", () => {
    const graficaAgent = sidebarGroups(false, "agent").find(
      (g) => g.group.id === ("grafica" as string),
    );
    expect(graficaAgent?.items.map((i) => i.href)).toEqual(["/app/orcamentos", "/app/producao"]);

    const cadastros = CATALOGO.find((d) => d.href === "/app/cadastros-tecnicos");
    const rkw = CATALOGO.find((d) => d.href === "/app/rkw");
    const fiscal = CATALOGO.find((d) => d.href === "/app/settings/fiscal");
    expect(cadastros && canSee(cadastros, false, "agent")).toBe(false);
    expect(rkw && canSee(rkw, false, "agent")).toBe(false);
    expect(fiscal && canSee(fiscal, false, "agent")).toBe(false);
    expect(cadastros && canSee(cadastros, false, "manager")).toBe(true);
    expect(rkw && canSee(rkw, false, "manager")).toBe(true);
    expect(fiscal && canSee(fiscal, false, "manager")).toBe(true);
  });

  it("hub grafica expõe o inventário completo da gráfica para manager", () => {
    const hubHrefs = hubSections("grafica" as never, false, "manager").flatMap((s) =>
      s.items.map((i) => i.href),
    );
    expect(hubHrefs).toEqual([
      "/app/orcamentos",
      "/app/producao",
      "/app/financeiro",
      "/app/estoque",
      "/app/compras",
      "/app/cadastros-tecnicos",
      "/app/rkw",
      "/app/boas-vindas-grafica",
    ]);
  });

  it("regra 1b: substitui /app/faturamento, /app/comandas, /app/honorarios e /app/settings/tenant/financeiro no NAV_CATALOG", () => {
    const hrefs = new Set(CATALOGO.map((d) => d.href));
    expect(hrefs.has("/app/faturamento")).toBe(false);
    expect(hrefs.has("/app/comandas")).toBe(false);
    expect(hrefs.has("/app/honorarios")).toBe(false);
    expect(hrefs.has("/app/settings/tenant/financeiro")).toBe(false);
  });

  it("mantém /app/ajuda como último item do catálogo", () => {
    expect(CATALOGO[CATALOGO.length - 1]?.href).toBe("/app/ajuda");
  });
});
