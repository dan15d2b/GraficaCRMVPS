import { redirect } from "next/navigation";

export const dynamic = "force-dynamic";

export default function HonorariosRedirectPage() {
  redirect("/app/financeiro");
}
