import { randomUUID } from "node:crypto";
import type { NextRequest } from "next/server";
import { extractPdfText, PdfExtractError } from "@/lib/ai/rag/extractors/pdf";
import { fail, ok } from "@/lib/api/wrappers";
import { audit } from "@/lib/audit";
import { requireRole } from "@/lib/auth/require-role";
import { requireSupportWrite } from "@/lib/impersonate/support";
import { handleMgRepoError } from "@/lib/metrikgraf/apiHelpers";
import { parseBoletoText } from "@/lib/metrikgraf/financeiro/boletoParser";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const MAX_PDF_BYTES = 15 * 1024 * 1024;

export async function POST(req: NextRequest): Promise<Response> {
  const supportDenied = await requireSupportWrite();
  if (supportDenied) return supportDenied;

  const requestId = randomUUID();
  const authz = await requireRole("manager", { requestId, resource: "mg_financeiro_boleto" });
  if (!authz.ok) return authz.response;

  try {
    const contentType = req.headers.get("content-type") ?? "";
    let pdfBuffer: Buffer | null = null;
    let fileName = "boleto.pdf";

    if (contentType.includes("multipart/form-data")) {
      const form = await req.formData();
      const file = form.get("file");
      if (!(file instanceof File)) {
        return fail("validation_failed", "Envie um arquivo PDF no campo 'file'.", 422, {
          requestId,
        });
      }
      fileName = file.name || fileName;
      if (file.size > MAX_PDF_BYTES) {
        return fail("validation_failed", "Arquivo PDF excede o limite de 15 MB.", 422, {
          requestId,
        });
      }
      pdfBuffer = Buffer.from(await file.arrayBuffer());
    } else {
      const body = (await req.json().catch(() => null)) as
        | { base64?: string; fileName?: string }
        | null;
      if (!body?.base64) {
        return fail(
          "validation_failed",
          "Payload inválido: envie 'file' (FormData) ou 'base64'.",
          422,
          { requestId },
        );
      }
      fileName = body.fileName || fileName;
      const cleanB64 = body.base64.replace(/^data:[^;]+;base64,/, "");
      pdfBuffer = Buffer.from(cleanB64, "base64");
      if (pdfBuffer.byteLength > MAX_PDF_BYTES) {
        return fail("validation_failed", "Arquivo PDF excede o limite de 15 MB.", 422, {
          requestId,
        });
      }
    }

    let rawText = "";
    try {
      rawText = await extractPdfText(pdfBuffer);
    } catch (err) {
      if (err instanceof PdfExtractError && err.motivo === "sem_texto") {
        // PDF escaneado sem camada de texto -> sinaliza manual_sem_texto graciosamente
        rawText = "";
      } else {
        const message =
          err instanceof Error ? err.message : "Erro ao processar camada de texto do PDF.";
        return fail("pdf_extract_failed", message, 422, { requestId });
      }
    }

    const parsed = parseBoletoText(rawText);

    await audit({
      action: "mg.boleto_pdf_parsed",
      actorUserId: authz.user.id,
      organizationId: authz.org.orgId,
      resourceType: "mg_financeiro_lancamentos",
      resourceId: null,
      requestId,
      metadata: {
        confianca: parsed.confianca,
        has_linha_digitavel: Boolean(parsed.linhaDigitavel),
        valor_identificado: parsed.valor !== null,
      },
    });

    return ok({ fileName, parsed }, { requestId });
  } catch (err) {
    return handleMgRepoError(err, requestId, "Erro ao processar PDF do boleto.");
  }
}
