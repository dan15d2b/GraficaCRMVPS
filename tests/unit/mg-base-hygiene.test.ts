import { execFileSync } from "node:child_process";
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";

import { describe, expect, it } from "vitest";

const ROOT = process.cwd();

const REMOVED_VPS_WORKFLOWS = [
  "deploy-graficacrm.yml",
  "publish-image.yml",
  "release.yml",
  "relogio.yml",
] as const;

const WINDOWS_SCRIPTS = [
  "scripts/windows/setup.ps1",
  "scripts/windows/dev.ps1",
] as const;

const REQUIRED_DOCS = [
  "docs/superpowers/specs/2026-11-28-metrikgraf-crm-integrado-design.md",
  "docs/superpowers/plans/2026-11-28-metrikgraf-crm-integrado.md",
] as const;

describe("Higiene da base isolada MetrikGraf CRM Integrado", () => {
  it("removeu workflows de deploy e release da VPS em .github/workflows/", () => {
    for (const workflow of REMOVED_VPS_WORKFLOWS) {
      const fullPath = join(ROOT, ".github", "workflows", workflow);
      expect(existsSync(fullPath), `${workflow} nao deveria existir`).toBe(false);
    }
  });

  it(".git/config nao contem tokens ghp_ nem referencia ao repo GraficaCRMVPS", () => {
    const gitConfigPath = join(ROOT, ".git", "config");
    expect(existsSync(gitConfigPath)).toBe(true);
    const content = readFileSync(gitConfigPath, "utf8");
    expect(content).not.toMatch(/ghp_/i);
    expect(content).not.toMatch(/GraficaCRMVPS/i);
  });

  it("docs de design e plano de implementacao existem", () => {
    for (const relPath of REQUIRED_DOCS) {
      const fullPath = join(ROOT, relPath);
      expect(existsSync(fullPath), `${relPath} deve existir`).toBe(true);
      expect(readFileSync(fullPath, "utf8").trim().length).toBeGreaterThan(0);
    }
  });

  it("scripts/windows/setup.ps1 e dev.ps1 existem e sao compativeis com PowerShell 5.1", () => {
    for (const relPath of WINDOWS_SCRIPTS) {
      const fullPath = join(ROOT, relPath);
      expect(existsSync(fullPath), `${relPath} deve existir`).toBe(true);

      const content = readFileSync(fullPath, "utf8");
      expect(content).not.toContain("??");
      expect(content).not.toContain("&&");

      if (process.platform === "win32") {
        const psCommand = [
          "$errors = $null;",
          "$tokens = $null;",
          `[void][System.Management.Automation.Language.Parser]::ParseFile('${fullPath.replaceAll("'", "''")}', [ref]$tokens, [ref]$errors);`,
          "if ($errors -and $errors.Count -gt 0) {",
          "  $errors | ForEach-Object { Write-Error $_.Message };",
          "  exit 1",
          "}",
        ].join(" ");

        execFileSync("powershell.exe", ["-NoProfile", "-NonInteractive", "-Command", psCommand], {
          encoding: "utf8",
          stdio: "pipe",
        });
      }
    }
  });

  it("setup.ps1 e dev.ps1 contem o fluxo esperado de bootstrap e dev", () => {
    const setupContent = readFileSync(join(ROOT, "scripts/windows/setup.ps1"), "utf8");
    expect(setupContent).toContain("https://www.docker.com/products/docker-desktop/");
    expect(setupContent).toContain("npx pnpm install");
    expect(setupContent).toContain("npx supabase start");
    expect(setupContent).toContain("npx supabase status -o json");
    expect(setupContent).toContain("npx supabase migration up");
    expect(setupContent).toContain("scripts/seed-mg-presets.ts");
    expect(setupContent).toContain("NEXT_PUBLIC_SUPABASE_URL");
    expect(setupContent).toContain("NEXT_PUBLIC_SUPABASE_ANON_KEY");
    expect(setupContent).toContain("SUPABASE_SERVICE_ROLE_KEY");
    expect(setupContent).toContain("NEXT_PUBLIC_APP_URL");
    expect(setupContent).toContain("INTERNAL_SECRET");
    expect(setupContent).toContain("MG_ALLOW_LOCAL_WHATSAPP_SIMULATION");

    const devContent = readFileSync(join(ROOT, "scripts/windows/dev.ps1"), "utf8");
    expect(devContent).toContain(".env.local");
    expect(devContent).toContain("setup.ps1");
    expect(devContent).toContain("npx pnpm dev");
  });
});
