import { createFileRoute } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { useState } from "react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { AdminPageHeader } from "./admin";
import { Button } from "@/components/ui/button";
import { generateResetLinkForRequest, ignoreResetRequest } from "@/lib/account.functions";
import {
  MessageCircle, Copy, Trash2, RefreshCw, KeyRound, Clock3,
  CheckCircle2, Archive, Mail, Phone, CalendarDays, UserRound,
  ShieldCheck, Sparkles,
} from "lucide-react";

type Req = {
  id: number;
  email: string;
  full_name: string | null;
  phone: string | null;
  is_professional: boolean;
  status: "pending" | "sent" | "ignored";
  handled_at: string | null;
  created_at: string;
};

type Tab = "pending" | "sent" | "ignored";

export const Route = createFileRoute("/_authenticated/admin/password-resets")({
  head: () => ({ meta: [{ title: "Redefinições de senha — Admin Gersepa" }] }),
  component: PasswordResetsPage,
});

function onlyDigits(v: string) {
  return v.replace(/\\D/g, "");
}

function waLink(phone: string, message: string) {
  const digits = onlyDigits(phone);
  const withCountry = digits.startsWith("55") ? digits : `55${digits}`;
  return `https://wa.me/${withCountry}?text=${encodeURIComponent(message)}`;
}

function formatDate(value: string) {
  return new Date(value).toLocaleString("pt-BR", {
    day: "2-digit", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit",
  });
}

function UsersIcon() {\n  return <UserRound className="h-4 w-4 text-[#0F6B6B]" />;\n}\n\nfunction PasswordResetsPage() {
  const qc = useQueryClient();
  const [tab, setTab] = useState<Tab>("pending");
  const genLink = useServerFn(generateResetLinkForRequest);
  const ignore = useServerFn(ignoreResetRequest);

  const q = useQuery({
    queryKey: ["password-reset-requests", tab],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("password_reset_requests")
        .select("id,email,full_name,phone,is_professional,status,handled_at,created_at")
        .eq("status", tab)
        .order("created_at", { ascending: false })
        .limit(200);
      if (error) throw error;
      return (data ?? []) as Req[];
    },
  });

  async function handleSend(r: Req) {
    try {
      const res = await genLink({
        data: { requestId: r.id, redirectTo: `${window.location.origin}/reset-password` },
      });
      const nome = res.fullName?.split(" ")[0] ?? "";
      const oi = nome ? `Olá, ${nome}!` : "Olá!";
      const msg =
        `${oi} Aqui é da Gersepa Solutions.\\n\\n` +
        `*Criar nova senha*\\n${res.link}\\n\\n` +
        "O link é válido por 1 hora.";
      if (res.phone) {
        window.open(waLink(res.phone, msg), "_blank", "noopener,noreferrer");
        toast.success("Link gerado — WhatsApp aberto em nova aba.");
      } else {
        await navigator.clipboard.writeText(res.link).catch(() => {});
        toast.success("Link copiado (usuária sem telefone cadastrado).");
      }
      qc.invalidateQueries({ queryKey: ["password-reset-requests"] });
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Falha ao gerar link");
    }
  }

  async function handleCopyLink(r: Req) {
    try {
      const res = await genLink({
        data: { requestId: r.id, redirectTo: `${window.location.origin}/reset-password` },
      });
      await navigator.clipboard.writeText(res.link);
      toast.success("Link copiado para a área de transferência.");
      qc.invalidateQueries({ queryKey: ["password-reset-requests"] });
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Falha ao gerar link");
    }
  }

  async function handleIgnore(r: Req) {
    if (!confirm("Ignorar este pedido? A pessoa precisará pedir de novo.")) return;
    try {
      await ignore({ data: { requestId: r.id } });
      toast.success("Pedido marcado como ignorado.");
      qc.invalidateQueries({ queryKey: ["password-reset-requests"] });
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Falha");
    }
  }

  const tabs: { id: Tab; label: string; Icon: typeof Clock3; active: string }[] = [
    { id: "pending", label: "Pendentes", Icon: Clock3, active: "bg-[#0F6B6B] text-white shadow-sm" },
    { id: "sent", label: "Enviados", Icon: CheckCircle2, active: "bg-[#0F6B6B] text-white shadow-sm" },
    { id: "ignored", label: "Ignorados", Icon: Archive, active: "bg-[#0F6B6B] text-white shadow-sm" },
  ];

  return (
    <div className="min-h-full bg-[#FBF8F1] p-3 sm:p-5 lg:p-8">
      <div className="mx-auto max-w-7xl space-y-5">
        <AdminPageHeader
          title="Redefinições de senha"
          subtitle="Gerencie os pedidos de recuperação e envie o acesso seguro para criar uma nova senha."
          actions={
            <div className="flex w-full flex-col gap-2 sm:w-auto sm:flex-row">
              <Button
                size="sm"
                className="w-full rounded-xl bg-[#0F6B6B] text-white hover:bg-[#0A5555] sm:w-auto"
                onClick={async () => {
                  const msg =
                    `Olá! Aqui é da Gersepa Solutions. 😊\\n\\n` +
                    `Para continuar recebendo agendamentos, crie sua nova senha:\\n` +
                    `1. Acesse ${window.location.origin}/auth\\n` +
                    `2. Digite seu e-mail\\n` +
                    `3. Toque em "Criar / redefinir senha"\\n\\n` +
                    `Você vai receber um link no seu e-mail para criar a nova senha. Se não encontrar, confira a caixa de spam.`;
                  try {
                    await navigator.clipboard.writeText(msg);
                    toast.success("Mensagem copiada! Cole no grupo ou lista de transmissão do WhatsApp.");
                  } catch {
                    toast.error("Não foi possível copiar a mensagem.");
                  }
                }}
              >
                <MessageCircle className="mr-2 h-4 w-4" /> Copiar aviso para diaristas
              </Button>
              <Button
                variant="outline"
                size="sm"
                className="w-full rounded-xl border-[#DCE9E4] bg-white text-[#35584F] hover:bg-[#F1F7F4] sm:w-auto"
                onClick={() => qc.invalidateQueries({ queryKey: ["password-reset-requests"] })}
              >
                <RefreshCw className="mr-2 h-4 w-4" /> Atualizar
              </Button>
            </div>
          }
        />

        <section className="relative overflow-hidden rounded-2xl border border-[#DCE9E4] bg-white p-4 shadow-[0_8px_30px_-22px_rgba(16,62,51,0.3)] sm:p-5">
          <div className="pointer-events-none absolute -right-8 -top-12 h-36 w-36 rounded-full bg-[#E8F3F1]" />
          <div className="relative flex items-start gap-3 sm:items-center">
            <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-[#E8F3F1] text-[#0F6B6B]">
              <KeyRound className="h-5 w-5" />
            </div>
            <div className="min-w-0 flex-1">
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="font-semibold text-[#103E33]">Central de recuperação</h2>
                <span className="inline-flex items-center gap-1 rounded-full bg-[#E8F3F1] px-2 py-1 text-[10px] font-semibold uppercase tracking-wide text-[#0F6B6B]">
                  <ShieldCheck className="h-3 w-3" /> Acesso seguro
                </span>
              </div>
              <p className="mt-1 max-w-3xl text-xs leading-relaxed text-[#647B72] sm:text-sm">
                Os pedidos feitos na tela de login aparecem aqui. Gere um link individual e encaminhe pelo WhatsApp ou copie para enviar por outro canal.
              </p>
            </div>
          </div>
        </section>

        <section className="grid grid-cols-1 gap-3 sm:grid-cols-3">
          <div className="rounded-2xl border border-[#DCE9E4] bg-white p-4">
            <div className="flex items-center justify-between">
              <span className="text-xs font-medium text-[#647B72]">Nesta categoria</span>
              <PasswordsSummaryIcon />
            </div>
            <div className="mt-2 text-2xl font-bold tabular-nums text-[#103E33]">{q.isLoading ? "—" : q.data?.length ?? 0}</div>
            <p className="mt-1 text-[11px] text-[#7A8D84]">{tabs.find((item) => item.id === tab)?.label} para consultar</p>
          </div>
          <div className="rounded-2xl border border-[#DCE9E4] bg-white p-4">
            <div className="flex items-center justify-between">
              <span className="text-xs font-medium text-[#647B72]">Atendimento</span>
              <MessageCircle className="h-4 w-4 text-[#0F6B6B]" />
            </div>
            <div className="mt-2 text-lg font-bold text-[#103E33]">WhatsApp</div>
            <p className="mt-1 text-[11px] text-[#7A8D84]">Envie o link direto para a pessoa</p>
          </div>
          <div className="rounded-2xl border border-[#DCE9E4] bg-white p-4">
            <div className="flex items-center justify-between">
              <span className="text-xs font-medium text-[#647B72]">Validade do acesso</span>
              <ShieldCheck className="h-4 w-4 text-[#0F6B6B]" />
            </div>
            <div className="mt-2 text-lg font-bold text-[#103E33]">1 hora</div>
            <p className="mt-1 text-[11px] text-[#7A8D84]">Cada novo link invalida o anterior</p>
          </div>
        </section>
