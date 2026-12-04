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
  Users, ArrowUpRight, ShieldCheck, Sparkles,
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

function PasswordResetsPage() {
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
          <div className={`rounded-2xl border p-4 transition-colors ${tab === "pending" ? "border-[#9CCBC0] bg-[#F0F7F4]" : "border-[#E2EAE4] bg-white"}`}>
            <div className="flex items-center justify-between">
              <span className="text-xs font-medium text-[#647B72]">Pedidos pendentes</span>
              <Clock3 className="h-4 w-4 text-[#0F6B6B]" />
            </div>
            <div className="mt-2 text-2xl font-bold tabular-nums text-[#103E33]">{tab === "pending" && !q.isLoading ? q.data?.length ?? 0 : "—"}</div>
            <p className="mt-1 text-[11px] text-[#7A8D84]">Aguardando atendimento</p>
          </div>
          <div className={`rounded-2xl border p-4 transition-colors ${tab === "sent" ? "border-[#9CCBC0] bg-[#F0F7F4]" : "border-[#E2EAE4] bg-white"}`}>
            <div className="flex items-center justify-between">
              <span className="text-xs font-medium text-[#647B72]">Links enviados</span>
              <CheckCircle2 className="h-4 w-4 text-[#0F6B6B]" />
            </div>
            <div className="mt-2 text-2xl font-bold tabular-nums text-[#103E33]">{tab === "sent" && !q.isLoading ? q.data?.length ?? 0 : "—"}</div>
            <p className="mt-1 text-[11px] text-[#7A8D84]">Solicitações atendidas</p>
          </div>
          <div className={`rounded-2xl border p-4 transition-colors ${tab === "ignored" ? "border-[#9CCBC0] bg-[#F0F7F4]" : "border-[#E2EAE4] bg-white"}`}>
            <div className="flex items-center justify-between">
              <span className="text-xs font-medium text-[#647B72]">Pedidos ignorados</span>
              <Archive className="h-4 w-4 text-[#0F6B6B]" />
            </div>
            <div className="mt-2 text-2xl font-bold tabular-nums text-[#103E33]">{tab === "ignored" && !q.isLoading ? q.data?.length ?? 0 : "—"}</div>
            <p className="mt-1 text-[11px] text-[#7A8D84]">Fora da fila de atendimento</p>
          </div>
        </section>

        <section className="overflow-hidden rounded-2xl border border-[#E2EAE4] bg-white shadow-[0_8px_30px_-22px_rgba(16,62,51,0.25)]">
          <div className="border-b border-[#E8EFEB] p-4 sm:p-5">
            <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
              <div>
                <h3 className="font-semibold text-[#103E33]">Solicitações recebidas</h3>
                <p className="mt-1 text-xs text-[#7A8D84]">Selecione uma situação para consultar os pedidos.</p>
              </div>
              <div className="flex w-full rounded-xl bg-[#F3F7F4] p-1 sm:w-auto">
                {tabs.map(({ id, label, Icon, active }) => (
                  <button
                    key={id}
                    type="button"
                    onClick={() => setTab(id)}
                    className={`flex min-w-0 flex-1 items-center justify-center gap-1.5 rounded-lg px-2.5 py-2 text-xs font-semibold transition-all sm:flex-none sm:px-4 ${tab === id ? active : "text-[#647B72] hover:bg-white hover:text-[#103E33]"}`}
                  >
                    <Icon className="h-3.5 w-3.5 shrink-0" />
                    <span>{label}</span>
                  </button>
                ))}
              </div>
            </div>
          </div>

          {q.isLoading ? (
            <div className="flex flex-col items-center justify-center px-5 py-14 text-center">
              <div className="mb-3 flex h-11 w-11 items-center justify-center rounded-2xl bg-[#E8F3F1] text-[#0F6B6B]"><RefreshCw className="h-5 w-5 animate-spin" /></div>
              <p className="text-sm font-medium text-[#35584F]">Carregando solicitações…</p>
              <p className="mt-1 text-xs text-[#8A9A92]">Só um instante.</p>
            </div>
          ) : q.isError ? (
            <div className="px-5 py-12 text-center">
              <p className="text-sm font-semibold text-[#103E33]">Não foi possível carregar os pedidos.</p>
              <p className="mt-1 text-xs text-[#7A8D84]">Verifique sua conexão e tente novamente.</p>
              <Button size="sm" variant="outline" className="mt-4 rounded-xl" onClick={() => q.refetch()}>Tentar novamente</Button>
            </div>
          ) : !q.data?.length ? (
            <div className="px-5 py-12 text-center">
              <div className="mx-auto mb-3 flex h-14 w-14 items-center justify-center rounded-2xl bg-[#F1F7F4] text-[#0F6B6B]">
                {tab === "pending" ? <Sparkles className="h-6 w-6" /> : tab === "sent" ? <CheckCircle2 className="h-6 w-6" /> : <Archive className="h-6 w-6" />}
              </div>
              <p className="text-sm font-semibold text-[#103E33]">
                {tab === "pending" ? "Tudo em dia por aqui!" : tab === "sent" ? "Nenhum link enviado ainda" : "Nenhum pedido ignorado"}
              </p>
              <p className="mt-1 text-xs text-[#7A8D84]">
                {tab === "pending" ? "Não há solicitações aguardando redefinição de senha." : "Quando houver registros nesta categoria, eles aparecerão aqui."}
              </p>
            </div>
          ) : (
            <div className="grid gap-3 p-3 sm:p-4 lg:grid-cols-2">
              {q.data.map((r) => (
                <article key={r.id} className="min-w-0 rounded-2xl border border-[#E2EAE4] bg-white p-4 transition-all hover:border-[#B9D8CF] hover:shadow-[0_8px_24px_-18px_rgba(16,62,51,0.35)] sm:p-5">
                  <div className="flex items-start gap-3">
                    <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-[#E8F3F1] text-[#0F6B6B]">
                      <UserRound className="h-5 w-5" />
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <h4 className="break-words text-sm font-bold text-[#103E33]">{r.full_name || "Nome não informado"}</h4>
                        <span className={`rounded-full px-2 py-0.5 text-[10px] font-semibold ${r.is_professional ? "bg-[#E8F3F1] text-[#0F6B6B]" : "bg-[#F2F3FA] text-[#555B91]"}`}>
                          {r.is_professional ? "Diarista" : "Cliente"}
                        </span>
                      </div>
                      <div className="mt-2 space-y-1.5">
                        <div className="flex min-w-0 items-center gap-2 text-xs text-[#647B72]"><Mail className="h-3.5 w-3.5 shrink-0 text-[#8AA69A]" /><span className="break-all">{r.email}</span></div>
                        <div className="flex min-w-0 items-center gap-2 text-xs text-[#647B72]"><Phone className="h-3.5 w-3.5 shrink-0 text-[#8AA69A]" /><span>{r.phone || "Telefone não cadastrado"}</span></div>
                      </div>
                    </div>
                  </div>

                  <div className="mt-4 flex flex-wrap items-center justify-between gap-2 border-t border-[#EEF2EF] pt-3">
                    <div className="flex items-center gap-1.5 text-[11px] text-[#7A8D84]">
                      <CalendarDays className="h-3.5 w-3.5" />
                      <span>Solicitado em {formatDate(r.created_at)}</span>
                    </div>
                    {r.handled_at && <span className="text-[10px] text-[#8A9A92]">Atendido em {formatDate(r.handled_at)}</span>}
                  </div>

                  <div className="mt-4 flex flex-col gap-2 sm:flex-row sm:flex-wrap">
                    {tab !== "sent" && (
                      <Button
                        size="sm"
                        className="w-full rounded-xl bg-[#0F6B6B] text-white hover:bg-[#0A5555] sm:w-auto"
                        onClick={() => handleSend(r)}
                        disabled={!r.phone}
                        title={r.phone ? "Gerar link e abrir WhatsApp" : "Sem telefone cadastrado"}
                      >
                        <MessageCircle className="mr-2 h-4 w-4" /> Enviar WhatsApp
                      </Button>
                    )}
                    <Button size="sm" variant="outline" className="w-full rounded-xl border-[#C9DDD5] text-[#35584F] hover:bg-[#F1F7F4] sm:w-auto" onClick={() => handleCopyLink(r)}>
                      <Copy className="mr-2 h-4 w-4" /> Copiar link
                    </Button>
                    {tab === "pending" && (
                      <Button size="sm" variant="ghost" className="w-full rounded-xl text-[#A65B50] hover:bg-[#FBF1EF] hover:text-[#91483F] sm:ml-auto sm:w-auto" onClick={() => handleIgnore(r)}>
                        <Trash2 className="mr-2 h-4 w-4" /> Ignorar
                      </Button>
                    )}
                    {tab === "pending" && !r.phone && <p className="w-full text-[11px] text-[#A4774B]">Sem telefone cadastrado: use “Copiar link” para encaminhar por outro canal.</p>}
                  </div>
                </article>
              ))}
            </div>
          )}
          {!!q.data?.length && (
            <div className="border-t border-[#E8EFEB] bg-[#FBFDFC] px-4 py-3 text-xs text-[#7A8D84]">
              Exibindo {q.data.length} solicitação(ões) nesta categoria.
            </div>
          )}
        </section>

        <div className="flex items-start gap-3 rounded-xl border border-[#E9E5D8] bg-[#FBF8F1] p-4">
          <div className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-white text-[#9A8658]"><ShieldCheck className="h-4 w-4" /></div>
          <p className="text-xs leading-relaxed text-[#756F5D]">
            <strong className="font-semibold text-[#5E594A]">Segurança:</strong> o link de recuperação é válido por 1 hora e direciona a pessoa para a tela de criação de senha. Cada novo link gerado invalida o anterior.
          </p>
        </div>
      </div>
    </div>
  );
}
