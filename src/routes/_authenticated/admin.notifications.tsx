import { createFileRoute } from "@tanstack/react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { AdminPageHeader } from "./admin";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { toast } from "sonner";
import { useMemo, useState } from "react";
import { Bell, Send, Users, Briefcase, UserCheck, CheckSquare, Square, Loader2, Upload, X, Zap, Mail, History, Search } from "lucide-react";
import { listAdminPushRecipients, sendPushToUsers } from "@/lib/push.functions";
import { listAdminEmailHistory, sendAdminEmailBroadcast, type EmailSendResult } from "@/lib/admin-email.functions";
import { PushNotificationButton } from "@/components/PushNotificationButton";

type Audience = "all" | "professionals" | "clients" | "select";

export const Route = createFileRoute("/_authenticated/admin/notifications")({
  head: () => ({ meta: [{ title: "Notificações Push — Admin Gersepa" }] }),
  component: AdminNotifications,
});

function AdminNotifications() {
  const qc = useQueryClient();
  const [lastPush, setLastPush] = useState<{ sent: number; failed: number; unknown: number } | null>(null);
  const [activeTab, setActiveTab] = useState<"push" | "email">("push");
  const [audience, setAudience] = useState<Audience>("all");
  const [title, setTitle] = useState("");
  const [body, setBody] = useState("");
  const [link, setLink] = useState("");
  const [imageUrl, setImageUrl] = useState("");
  const [uploading, setUploading] = useState(false);
  const [search, setSearch] = useState("");
  const [selected, setSelected] = useState<Set<string>>(new Set());

  const users = useQuery({
    queryKey: ["admin-notif-users"],
    queryFn: () => listAdminPushRecipients(),
  });

  const targets = useMemo(() => {
    const all = users.data ?? [];
    if (audience === "professionals") return all.filter((u) => u.is_professional);
    if (audience === "clients") return all.filter((u) => !u.is_professional);
    if (audience === "select") return all.filter((u) => selected.has(u.id));
    return all;
  }, [users.data, audience, selected]);

  const filtered = useMemo(() => {
    const all = users.data ?? [];
    const q = search.trim().toLowerCase();
    if (!q) return all;
    return all.filter((u) => (u.full_name ?? "").toLowerCase().includes(q) || (u.email ?? "").toLowerCase().includes(q));
  }, [users.data, search]);

  const eligible = targets.filter((recipient) => recipient.devices > 0);
  const devices = eligible.reduce((total, recipient) => total + recipient.devices, 0);

  const payload = {
    title: title.trim(),
    body: body.trim(),
    link: link.trim() || "/",
    ...(imageUrl.trim() ? { imageUrl: imageUrl.trim() } : {}),
    systemNotification: true,
  };

  const send = useMutation({
    mutationFn: async () => {
      if (!title.trim() || !body.trim()) throw new Error("Informe o título e a mensagem.");
      if (!eligible.length) throw new Error("Nenhum destinatário tem um dispositivo registrado.");
      let sent = 0;
      let failed = 0;
      let unknown = 0;
      for (let start = 0; start < eligible.length; start += 100) {
        const batch = eligible.slice(start, start + 100);
        try {
          const result = await sendPushToUsers({ data: { ...payload, userIds: batch.map(({ id }) => id) } });
          if (result.error) throw new Error(result.error);
          sent += result.sent;
          failed += result.failed;
        } catch (error) {
          console.warn("[push] lote sem retorno confirmado", error);
          unknown += batch.length;
        }
      }
      return { sent, failed, unknown };
    },
    onSuccess: (result) => {
      setLastPush(result);
      if (!result.sent) toast.warning("Nenhum push aceito pelo Firebase. Veja o resultado abaixo.");
      else if (result.failed || result.unknown) toast.warning("Envio parcial. Veja o resultado abaixo.");
      else toast.success(`Firebase aceitou o push para ${result.sent} dispositivo(s).`);
      if (result.sent && !result.failed && !result.unknown) {
        setTitle(""); setBody(""); setLink(""); setImageUrl(""); setSelected(new Set());
      }
      void qc.invalidateQueries({ queryKey: ["admin-notif-users"] });
    },
    onError: (error: Error) => toast.error(error.message),
  });

  const sendTestToMe = useMutation({
    mutationFn: async () => {
      const { data: { user } } = await supabase.auth.getUser();
      if (!user) throw new Error("Você precisa estar logado.");
      const result = await sendPushToUsers({ data: {
        ...payload,
        userIds: [user.id],
        title: payload.title || "Teste de notificação push",
        body: payload.body || "Este aviso foi enviado pelo Super Admin.",
      } });
      if (result.error) throw new Error("Não foi possível consultar os dispositivos registrados.");
      return result;
    },
    onSuccess: ({ sent, failed }) => {
      if (sent) toast.success(`Firebase aceitou o teste para ${sent} dispositivo(s). Confira a central de notificações do aparelho.`);
      else if (failed) toast.error("O Firebase rejeitou o teste neste dispositivo.");
      else toast.warning("Nenhum dispositivo registrado. Ative ou registre este dispositivo.");
    },
    onError: () => toast.error("O teste de push falhou. Confira a configuração do Firebase."),
  });

  const toggleUser = (id: string) => {
    const next = new Set(selected);
    next.has(id) ? next.delete(id) : next.add(id);
    setSelected(next);
  };

  const AudBtn = ({ id, label, count, Icon }: { id: Audience; label: string; count: number; Icon: typeof Users }) => (
    <button
      type="button"
      onClick={() => setAudience(id)}
      className={`inline-flex items-center gap-2 rounded-xl border px-3 py-2.5 text-sm font-semibold transition-colors ${
        audience === id ? "border-[#0F6B6B] bg-[#0F6B6B] text-white shadow-sm" : "border-[#DCE9E4] bg-white text-[#35584F] hover:border-[#7FB8AA] hover:bg-[#F4F8F5]"
      }`}
    >
      <Icon className="w-4 h-4" /> {label}
      <span className={`text-xs px-1.5 py-0.5 rounded ${audience === id ? "bg-emerald-600" : "bg-slate-100"}`}>{count}</span>
    </button>
  );

  const totalPros = (users.data ?? []).filter((u) => u.is_professional).length;
  const totalClients = (users.data ?? []).filter((u) => !u.is_professional).length;
  const totalAll = users.data?.length ?? 0;

  return (
    <div className="min-h-full bg-[#FBF8F1] p-4 md:p-8"><div className="mx-auto max-w-7xl">
      <AdminPageHeader title="Central de Comunicações" subtitle="Gerencie notificações push e comunicados por e-mail para os usuários do GERSEPA." />

      <div className="mb-6 grid grid-cols-2 gap-2 rounded-2xl border border-[#DCE9E4] bg-white p-2 shadow-sm" role="tablist" aria-label="Tipo de comunicação">
        <button type="button" role="tab" aria-selected={activeTab === "push"} onClick={() => setActiveTab("push")} className={`flex min-h-11 items-center justify-center gap-2 rounded-xl px-3 py-2 text-sm font-semibold transition ${activeTab === "push" ? "bg-[#103E33] text-white shadow-sm" : "text-[#46645A] hover:bg-[#F1F6F2]"}`}><Bell className="size-4"/> Notificações Push</button>
        <button type="button" role="tab" aria-selected={activeTab === "email"} onClick={() => setActiveTab("email")} className={`flex min-h-11 items-center justify-center gap-2 rounded-xl px-3 py-2 text-sm font-semibold transition ${activeTab === "email" ? "bg-[#103E33] text-white shadow-sm" : "text-[#46645A] hover:bg-[#F1F6F2]"}`}><Mail className="size-4"/> E-mails</button>
      </div>

      {activeTab === "push" ? (<>

      <div className="mb-6 flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-[#DCE9E4] bg-[#103E33] p-5 text-white shadow-sm">
        <div>
          <p className="text-sm font-semibold text-white">Seu dispositivo</p>
          <p className="mt-1 text-xs text-white/70">Ative as notificações neste aparelho para testar o recebimento de mensagens.</p>
        </div>
        <PushNotificationButton />
      </div>

      <div className="grid items-start gap-5 lg:grid-cols-[minmax(0,1.45fr)_minmax(290px,0.75fr)]"><section className="min-w-0 rounded-2xl border border-[#E2EAE4] bg-white p-4 shadow-[0_8px_30px_-18px_rgba(16,62,51,0.25)] sm:p-6">
        <div className="flex items-center gap-2 mb-5">
          <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#E8F3F1]"><Bell className="h-5 w-5 text-[#0F6B6B]" /></span>
          <div><h3 className="font-semibold text-[#103E33]">Criar mensagem</h3><p className="mt-0.5 text-xs text-[#647B72]">Prepare o conteúdo que será enviado aos destinatários.</p></div>
        </div>

        <label className="text-xs font-medium text-slate-700 mb-2 block">Destinatários</label>
        <div className="flex flex-wrap gap-2 mb-5">
          <AudBtn id="all" label="Todos" count={totalAll} Icon={Users} />
          <AudBtn id="professionals" label="Diaristas" count={totalPros} Icon={Briefcase} />
          <AudBtn id="clients" label="Clientes" count={totalClients} Icon={UserCheck} />
          <AudBtn id="select" label="Selecionar" count={selected.size} Icon={CheckSquare} />
        </div>

        {audience === "select" && (
          <div className="mb-5 overflow-hidden rounded-xl border border-[#DCE9E4]">
            <div className="border-b border-[#E2EAE4] bg-[#F7FAF8] p-3">
              <Input placeholder="Buscar por nome ou email..." value={search} onChange={(e) => setSearch(e.target.value)} />
            </div>
            <div className="max-h-64 divide-y divide-[#EEF2EF] overflow-y-auto">
              {filtered.map((u) => {
                const on = selected.has(u.id);
                return (
                  <button
                    key={u.id}
                    type="button"
                    onClick={() => toggleUser(u.id)}
                    className="flex w-full items-center gap-3 px-3 py-3 text-left transition-colors hover:bg-[#F7FAF8]"
                  >
                    {on ? <CheckSquare className="w-4 h-4 text-emerald-600" /> : <Square className="w-4 h-4 text-slate-400" />}
                    <div className="flex-1 min-w-0">
                      <div className="text-sm text-slate-900 truncate">{u.full_name || u.email || "Conta sem perfil"}</div>
                      <div className="text-xs text-slate-500 truncate">{u.email ? `${u.email} · ` : ""}{u.devices ? `${u.devices} dispositivo(s)` : "Sem push registrado"}</div>
                    </div>
                    <span className={`text-[10px] px-1.5 py-0.5 rounded ${u.is_professional ? "bg-emerald-50 text-emerald-700" : "bg-blue-50 text-blue-700"}`}>
                      {u.is_professional ? "Diarista" : "Cliente"}
                    </span>
                  </button>
                );
              })}
              {filtered.length === 0 && <div className="p-4 text-center text-sm text-slate-500">Nenhum usuário encontrado</div>}
            </div>
          </div>
        )}

        <label className="text-xs font-medium text-slate-700 mb-1 block">Título *</label>
        <Input placeholder="Ex: Nova promoção disponível" value={title} onChange={(e) => setTitle(e.target.value)} maxLength={120} className="mb-4 rounded-xl border-[#DCE9E4] focus-visible:ring-[#0F6B6B]" />

        <label className="text-xs font-medium text-slate-700 mb-1 block">Mensagem *</label>
        <textarea
          placeholder="Digite a mensagem da notificação..."
          value={body}
          onChange={(e) => setBody(e.target.value)}
          rows={4}
          maxLength={300}
          className="mb-4 w-full resize-none rounded-xl border border-[#DCE9E4] bg-white px-3.5 py-3 text-sm text-[#103E33] outline-none transition focus:border-[#0F6B6B] focus:ring-2 focus:ring-[#0F6B6B]/10"
        />

        <label className="text-xs font-medium text-slate-700 mb-1 block">Link (opcional)</label>
        <Input placeholder="Ex: / ou https://..." maxLength={300} value={link} onChange={(e) => setLink(e.target.value)} className="mb-5 rounded-xl border-[#DCE9E4] focus-visible:ring-[#0F6B6B]" />

        <label className="text-xs font-medium text-slate-700 mb-1 block">Imagem (opcional)</label>
        <div className="mb-2 flex flex-col gap-2 sm:flex-row">
          <label
            className={`inline-flex items-center justify-center gap-2 rounded-md border border-dashed border-slate-300 bg-slate-50 px-4 py-2 text-sm font-medium text-slate-700 cursor-pointer hover:bg-slate-100 ${uploading ? "opacity-60 pointer-events-none" : ""}`}
          >
            {uploading ? <Loader2 className="h-4 w-4 animate-spin" /> : <Upload className="h-4 w-4" />}
            {uploading ? "Enviando..." : "Enviar JPG/PNG"}
            <input
              type="file"
              accept="image/jpeg,image/png,image/webp"
              className="hidden"
              onChange={async (e) => {
                const file = e.target.files?.[0];
                e.target.value = "";
                if (!file) return;
                if (file.size > 5 * 1024 * 1024) {
                  toast.error("Imagem muito grande (máx 5MB)");
                  return;
                }
                setUploading(true);
                try {
                  const ext = file.name.split(".").pop()?.toLowerCase() || "jpg";
                  const path = `admin/${Date.now()}-${Math.random().toString(36).slice(2, 8)}.${ext}`;
                  const { error: upErr } = await supabase.storage
                    .from("notification-images")
                    .upload(path, file, { contentType: file.type, upsert: false });
                  if (upErr) throw upErr;
                  const { data: signed, error: signErr } = await supabase.storage
                    .from("notification-images")
                    .createSignedUrl(path, 60 * 60 * 24 * 365); // 1 ano
                  if (signErr) throw signErr;
                  setImageUrl(signed.signedUrl);
                  toast.success("Imagem enviada");
                } catch (err) {
                  const msg = err instanceof Error ? err.message : "Falha no upload";
                  toast.error(msg);
                } finally {
                  setUploading(false);
                }
              }}
            />
          </label>
          <Input
            placeholder="ou cole uma URL https://..."
            value={imageUrl}
            onChange={(e) => setImageUrl(e.target.value)}
            className="w-full min-w-0 rounded-xl border-[#DCE9E4] focus-visible:ring-[#0F6B6B] sm:flex-1"
          />
          {imageUrl && (
            <button
              type="button"
              onClick={() => setImageUrl("")}
              className="inline-flex items-center gap-1 rounded-md border border-slate-200 px-3 py-2 text-sm text-slate-600 hover:bg-slate-50"
            >
              <X className="h-4 w-4" /> Remover
            </button>
          )}
        </div>
        {imageUrl.trim() && (
          <div className="mb-5">
            <div className="text-[11px] text-slate-500 mb-1">Prévia</div>
            <img
              src={imageUrl}
              alt="Prévia da notificação"
              className="max-h-40 rounded-xl border border-[#DCE9E4] object-cover"
              onError={(e) => ((e.currentTarget.style.display = "none"))}
            />
          </div>
        )}

        <div className="mt-6 flex flex-wrap items-center justify-between gap-4 border-t border-[#E8EFEB] pt-5">
          <div className="text-sm text-slate-500">
            {users.isError ? "Não foi possível carregar a cobertura de push." : users.isLoading ? "Carregando destinatários…" : <><strong>{eligible.length} de {targets.length}</strong> conta(s) com push · <strong>{devices}</strong> dispositivo(s) registrado(s)</>}
          </div>
          <div className="flex flex-wrap gap-2">
            <Button
              type="button"
              onClick={() => sendTestToMe.mutate()}
              disabled={sendTestToMe.isPending || uploading}
              variant="outline"
              className="rounded-xl border-[#B9D8CF] text-[#0F6B6B] hover:bg-[#E8F3F1]"
            >
              {sendTestToMe.isPending ? <Loader2 className="w-4 h-4 mr-2 animate-spin" /> : <Zap className="w-4 h-4 mr-2" />}
              Enviar teste para mim
            </Button>
            <Button onClick={() => send.mutate()} disabled={send.isPending || uploading || !eligible.length} className="rounded-xl bg-[#0F6B6B] text-white shadow-sm hover:bg-[#0A5555]">
              {send.isPending ? <Loader2 className="w-4 h-4 mr-2 animate-spin" /> : <Send className="w-4 h-4 mr-2" />}
              Enviar push
            </Button>
          </div>
        </div>
      </section>

      <aside className="space-y-4 lg:sticky lg:top-6">
        <div className="overflow-hidden rounded-2xl border border-[#DCE9E4] bg-white shadow-[0_8px_30px_-18px_rgba(16,62,51,0.25)]">
          <div className="border-b border-[#E8EFEB] px-5 py-4">
            <div className="flex items-center justify-between">
              <div><h3 className="font-semibold text-[#103E33]">Prévia da notificação</h3><p className="mt-0.5 text-xs text-[#647B72]">Como a mensagem pode aparecer no aparelho.</p></div>
              <span className="rounded-full bg-[#E8F3F1] px-2.5 py-1 text-[10px] font-semibold uppercase tracking-wide text-[#0F6B6B]">Prévia</span>
            </div>
          </div>
          <div className="bg-[#F5F8F6] p-4 sm:p-5">
            <div className="mx-auto max-w-[320px] rounded-[1.6rem] border-[5px] border-[#103E33] bg-white p-3 shadow-lg">
              <div className="mb-3 flex items-center justify-between px-1 text-[10px] font-semibold text-[#557067]"><span>GERSEPA</span><span>Agora</span></div>
              <div className="rounded-xl border border-[#E2EAE4] bg-white p-3">
                <div className="mb-2 flex items-center gap-2">
                  <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-[#E8F3F1]"><Bell className="h-4 w-4 text-[#0F6B6B]" /></span>
                  <span className="text-[11px] font-bold text-[#103E33]">GERSEPA</span>
                  <span className="ml-auto text-[10px] text-[#84968F]">agora</span>
                </div>
                <p className="break-words text-sm font-bold text-[#103E33]">{title.trim() || "Título da notificação"}</p>
                <p className="mt-1 whitespace-pre-wrap break-words text-xs leading-relaxed text-[#526B61]">{body.trim() || "A mensagem que você escrever aparecerá aqui para os destinatários."}</p>
                {imageUrl.trim() && <img src={imageUrl} alt="Imagem da notificação" className="mt-3 max-h-36 w-full rounded-lg border border-[#E2EAE4] object-cover" onError={(e) => { e.currentTarget.style.display = "none"; }} />}
                {link.trim() && <p className="mt-2 truncate text-[10px] font-semibold text-[#0F6B6B]">{link}</p>}
              </div>
            </div>
          </div>
          <div className="space-y-3 p-5">
            <div className="flex items-center justify-between text-sm"><span className="text-[#647B72]">Público selecionado</span><strong className="text-[#103E33]">{targets.length} contas</strong></div>
            <div className="flex items-center justify-between text-sm"><span className="text-[#647B72]">Com dispositivo ativo</span><strong className="text-[#103E33]">{eligible.length} contas</strong></div>
            <div className="flex items-center justify-between text-sm"><span className="text-[#647B72]">Dispositivos registrados</span><strong className="text-[#103E33]">{devices}</strong></div>
            <div className="rounded-xl bg-[#FBF8F1] p-3 text-xs leading-relaxed text-[#6B6A59]">O envio será direcionado somente às contas com dispositivo registrado e elegível para receber push.</div>
          </div>
        </div>
      </aside>
      </div>

      {lastPush && (
        <div role="status" className="mt-5 rounded-2xl border border-[#DCE9E4] bg-white p-5 shadow-sm">
          <h3 className="font-semibold text-[#103E33]">Resultado da última tentativa</h3>
          <p className="mt-1 text-sm text-[#647B72]">
            {lastPush.sent} dispositivo(s) aceitos pelo Firebase · {lastPush.failed} falha(s) · {lastPush.unknown} conta(s) sem retorno confirmado
          </p>
        </div>
      )}
      </>) : <EmailComposer recipients={(users.data ?? []).filter((u) => u.is_professional)} loading={users.isLoading} />}
    </div></div>
  );
}

type EmailModel = { id: string; label: string; subject: string; message: string; buttonText: string; buttonUrl: string };

// Modelos prontos: ao escolher, preenchem assunto, mensagem e botão (tudo continua editável).
const EMAIL_MODELS: EmailModel[] = [
  {
    id: "diarista-refazer",
    label: "Diarista: refazer cadastro",
    subject: "Refaça seu cadastro de diarista na Gersepa",
    message: "Olá!\n\nSeu cadastro de diarista na Gersepa Solutions não pôde ser concluído, pois o número de WhatsApp informado estava incorreto.\n\nPara aparecer para os clientes e receber pedidos de limpeza, é só refazer o cadastro com o número certo. Leva poucos minutos.\n\nQualquer dúvida, responda este e-mail.",
    buttonText: "Refazer meu cadastro",
    buttonUrl: "https://gersepa.com.br/cadastro?tipo=professional",
  },
  {
    id: "cliente-refazer",
    label: "Cliente: refazer cadastro",
    subject: "Refaça seu cadastro na Gersepa",
    message: "Olá!\n\nSeu cadastro na Gersepa Solutions não foi concluído e, por isso, ainda não conseguimos liberar o agendamento da sua limpeza.\n\nÉ só refazer o cadastro, de forma rápida e segura, e escolher a profissional ideal para a sua casa ou empresa.\n\nQualquer dúvida, responda este e-mail.",
    buttonText: "Refazer meu cadastro",
    buttonUrl: "https://gersepa.com.br/cadastro?tipo=client",
  },
  {
    id: "diarista-concluir",
    label: "Diarista: concluir perfil",
    subject: "Falta pouco para você aparecer na Gersepa",
    message: "Olá!\n\nVimos que seu cadastro de diarista ainda está incompleto. Para aparecer para os clientes, confirme seu WhatsApp e complete seu perfil com foto, regiões atendidas e chave Pix.\n\nÉ rápido, e logo depois nossa equipe libera seu perfil.",
    buttonText: "Completar meu perfil",
    buttonUrl: "https://gersepa.com.br/pro/profile",
  },
  {
    id: "diarista-aprovada",
    label: "Diarista: perfil aprovado",
    subject: "Seu perfil foi aprovado na Gersepa!",
    message: "Olá!\n\nBoas notícias: seu perfil de diarista foi verificado e já aparece para os clientes na Gersepa Solutions.\n\nMantenha sua agenda atualizada para receber mais pedidos. Bem-vinda!",
    buttonText: "Acessar minha área",
    buttonUrl: "https://gersepa.com.br/pro",
  },
  {
    id: "comunicado",
    label: "Comunicado geral",
    subject: "Comunicado importante da Gersepa",
    message: "Olá!\n\nEscreva aqui o seu comunicado.",
    buttonText: "",
    buttonUrl: "",
  },
];

type EmailRecipient = { id: string; full_name: string | null; email: string | null; is_professional: boolean; devices: number };

function EmailComposer({ recipients, loading }: { recipients: EmailRecipient[]; loading: boolean }) {
  const [mode, setMode] = useState<"all" | "selected" | "paste">("all");
  const [pasted, setPasted] = useState("");
  const [lastSend, setLastSend] = useState<{ sent: number; failed: number; errors: EmailSendResult[] } | null>(null);
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [searchTerm, setSearchTerm] = useState("");
  const [subject, setSubject] = useState("");
  const [message, setMessage] = useState("");
  const [buttonText, setButtonText] = useState("");
  const [buttonUrl, setButtonUrl] = useState("");
  const [showHistory, setShowHistory] = useState(false);
  const eligible = recipients.filter((r) => !!r.email?.trim());
  // Lista colada: aceita e-mails separados por espaço, vírgula, ponto e vírgula ou linha.
  const pastedEmails = Array.from(new Set(pasted.split(/[\s,;]+/).map((e) => e.trim().toLowerCase()).filter((e) => /^[^\s@<>]+@[^\s@<>]+\.[^\s@<>]+$/.test(e))));
  const targetEmails = mode === "paste"
    ? pastedEmails
    : Array.from(new Set((mode === "all" ? eligible : eligible.filter((r) => selected.has(r.id))).map((r) => r.email!.trim().toLowerCase())));
  const targets = targetEmails;
  const history = useQuery({ queryKey: ["admin-email-history"], enabled: showHistory, queryFn: () => listAdminEmailHistory() });
  const sendEmails = useMutation({
    mutationFn: async () => {
      if (!subject.trim() || !message.trim()) throw new Error("Preencha o assunto e a mensagem.");
      if (!targetEmails.length) throw new Error("Nenhum destinatário com e-mail válido.");
      if (!window.confirm(`Enviar este e-mail para ${targetEmails.length} destinatária(s)?`)) return null;
      if (buttonText.trim() && !/^https:\/\//i.test(buttonUrl.trim())) throw new Error("O link do botão deve começar com https://");
      return sendAdminEmailBroadcast({ data: { emails: targetEmails, subject, message, buttonText: buttonText.trim(), buttonUrl: buttonUrl.trim() } });
    },
    onSuccess: (r) => {
      if (!r) return;
      setLastSend({ sent: r.sent, failed: r.failed, errors: r.results.filter((x) => !x.ok) });
      if (r.failed === 0) toast.success(`${r.sent} e-mail(s) enviado(s).`);
      else toast.warning(`${r.sent} enviado(s), ${r.failed} com falha.`);
      void history.refetch();
    },
    onError: (e: Error) => toast.error(e.message),
  });
  const filtered = eligible.filter((r) => (r.full_name ?? "").toLowerCase().includes(searchTerm.toLowerCase()) || (r.email ?? "").toLowerCase().includes(searchTerm.toLowerCase()));
  const toggle = (id: string) => setSelected((prev) => { const next = new Set(prev); next.has(id) ? next.delete(id) : next.add(id); return next; });
  return (
    <div className="space-y-5">
      <div className="grid gap-3 sm:grid-cols-3">
        <div className="rounded-2xl border border-[#DCE9E4] bg-white p-4"><div className="flex items-center justify-between text-xs text-[#647B72]"><span>Diaristas cadastradas</span><Users className="size-4"/></div><p className="mt-2 text-2xl font-bold text-[#103E33]">{loading ? "—" : recipients.length}</p></div>
        <div className="rounded-2xl border border-[#DCE9E4] bg-white p-4"><div className="flex items-center justify-between text-xs text-[#647B72]"><span>Com e-mail</span><Mail className="size-4 text-[#0F6B6B]"/></div><p className="mt-2 text-2xl font-bold text-[#0F6B6B]">{loading ? "—" : eligible.length}</p></div>
        <div className="rounded-2xl border border-[#DCE9E4] bg-white p-4"><div className="flex items-center justify-between text-xs text-[#647B72]"><span>Sem e-mail</span><UserCheck className="size-4"/></div><p className="mt-2 text-2xl font-bold text-[#103E33]">{loading ? "—" : recipients.length - eligible.length}</p></div>
      </div>
      <div className="grid items-start gap-5 lg:grid-cols-[minmax(0,1.4fr)_minmax(280px,.8fr)]">
        <section className="min-w-0 rounded-2xl border border-[#E2EAE4] bg-white p-4 shadow-sm sm:p-6">
          <div className="mb-5 flex items-center gap-3"><span className="grid size-10 place-items-center rounded-xl bg-[#E8F3F1]"><Mail className="size-5 text-[#0F6B6B]"/></span><div><h2 className="font-semibold text-[#103E33]">Novo e-mail</h2><p className="text-xs text-[#647B72]">Prepare um comunicado para as diaristas.</p></div></div>
          <label className="mb-2 block text-xs font-semibold text-[#35584F]">Destinatários</label>
          <div className="mb-4 grid gap-2 sm:grid-cols-3">
            <button type="button" onClick={() => setMode("all")} className={`rounded-xl border p-3 text-left text-sm ${mode === "all" ? "border-[#0F6B6B] bg-[#E8F3F1] text-[#103E33]" : "border-[#DCE9E4] text-[#526B61]"}`}><span className="block font-semibold">Todas com e-mail</span><span className="mt-1 block text-xs opacity-75">{eligible.length} destinatárias</span></button>
            <button type="button" onClick={() => setMode("selected")} className={`rounded-xl border p-3 text-left text-sm ${mode === "selected" ? "border-[#0F6B6B] bg-[#E8F3F1] text-[#103E33]" : "border-[#DCE9E4] text-[#526B61]"}`}><span className="block font-semibold">Selecionar pessoas</span><span className="mt-1 block text-xs opacity-75">{selected.size} selecionadas</span></button>
            <button type="button" onClick={() => setMode("paste")} className={`rounded-xl border p-3 text-left text-sm ${mode === "paste" ? "border-[#0F6B6B] bg-[#E8F3F1] text-[#103E33]" : "border-[#DCE9E4] text-[#526B61]"}`}><span className="block font-semibold">Colar e-mails</span><span className="mt-1 block text-xs opacity-75">{pastedEmails.length} válidos</span></button>
          </div>
          {mode === "selected" && <div className="mb-5 overflow-hidden rounded-xl border border-[#DCE9E4]"><div className="border-b border-[#E2EAE4] bg-[#F7FAF8] p-3"><div className="relative"><Search className="absolute left-3 top-1/2 size-4 -translate-y-1/2 text-[#82968D]"/><Input value={searchTerm} onChange={(e) => setSearchTerm(e.target.value)} placeholder="Buscar diarista ou e-mail..." className="pl-9"/></div></div><div className="max-h-64 divide-y divide-[#EEF2EF] overflow-y-auto">{filtered.map((r) => <label key={r.id} className="flex cursor-pointer items-center gap-3 px-3 py-3 hover:bg-[#F7FAF8]"><input type="checkbox" checked={selected.has(r.id)} onChange={() => toggle(r.id)} className="size-4 accent-[#0F6B6B]"/><span className="min-w-0 flex-1"><span className="block truncate text-sm font-medium text-[#253D34]">{r.full_name || "Diarista"}</span><span className="block truncate text-xs text-[#647B72]">{r.email}</span></span></label>)}{!filtered.length && <p className="p-4 text-center text-sm text-[#647B72]">Nenhuma diarista com e-mail encontrada.</p>}</div></div>}
          {mode === "paste" && <div className="mb-5"><label className="mb-1 block text-xs font-semibold text-[#35584F]">E-mails (um por linha, ou separados por vírgula)</label><textarea value={pasted} onChange={(e) => setPasted(e.target.value)} rows={5} placeholder="maria@gmail.com, joana@gmail.com" className="w-full resize-y rounded-xl border border-[#DCE9E4] bg-white px-3.5 py-3 font-mono text-xs text-[#103E33] outline-none focus:border-[#0F6B6B] focus:ring-2 focus:ring-[#0F6B6B]/10"/><p className="mt-1 text-xs text-[#647B72]">{pastedEmails.length} e-mail(s) válido(s) reconhecido(s). Cada pessoa recebe o e-mail individualmente.</p></div>}
          <div className="mb-4"><label className="mb-2 block text-xs font-semibold text-[#35584F]">Modelos prontos</label><div className="flex flex-wrap gap-2">{EMAIL_MODELS.map((m) => <button key={m.id} type="button" onClick={() => { setSubject(m.subject); setMessage(m.message); setButtonText(m.buttonText); setButtonUrl(m.buttonUrl); }} className="rounded-full border border-[#DCE9E4] bg-white px-3 py-1.5 text-xs font-semibold text-[#0F6B6B] hover:bg-[#E8F3F1]">{m.label}</button>)}</div><p className="mt-1.5 text-xs text-[#647B72]">Clique em um modelo para preencher o e-mail. Você pode editar tudo antes de enviar.</p></div>
          <label className="mb-1 block text-xs font-semibold text-[#35584F]">Assunto do e-mail</label><Input value={subject} onChange={(e) => setSubject(e.target.value)} maxLength={180} placeholder="Ex.: Comunicado importante — GERSEPA" className="mb-4 rounded-xl border-[#DCE9E4]"/>
          <label className="mb-1 block text-xs font-semibold text-[#35584F]">Mensagem</label><textarea value={message} onChange={(e) => setMessage(e.target.value)} rows={9} placeholder="Escreva aqui o comunicado que será enviado..." className="w-full resize-y rounded-xl border border-[#DCE9E4] bg-white px-3.5 py-3 text-sm text-[#103E33] outline-none focus:border-[#0F6B6B] focus:ring-2 focus:ring-[#0F6B6B]/10"/>
          <div className="mt-4 grid gap-3 sm:grid-cols-2"><div><label className="mb-1 block text-xs font-semibold text-[#35584F]">Texto do botão (opcional)</label><Input value={buttonText} onChange={(e) => setButtonText(e.target.value)} maxLength={40} placeholder="Ex.: Refazer meu cadastro" className="rounded-xl border-[#DCE9E4]"/></div><div><label className="mb-1 block text-xs font-semibold text-[#35584F]">Link do botão</label><Input value={buttonUrl} onChange={(e) => setButtonUrl(e.target.value)} placeholder="https://gersepa.com.br/cadastro" className="rounded-xl border-[#DCE9E4]"/></div></div>
          <div className="mt-5 rounded-xl border border-[#DCE9E4] bg-[#F7FAF8] p-3 text-xs leading-relaxed text-[#526B61]">Os e-mails saem de <strong>noreply@gersepa.com.br</strong>, um por destinatária. Quem pediu para não receber e-mails não será incluída.</div>
          {lastSend && <div role="status" className="mt-3 rounded-xl border border-[#DCE9E4] bg-white p-3 text-xs text-[#35584F]"><strong>Último envio:</strong> {lastSend.sent} enviado(s), {lastSend.failed} com falha.{lastSend.errors.length > 0 && <ul className="mt-2 list-disc space-y-0.5 pl-5 text-rose-700">{lastSend.errors.map((x) => <li key={x.email}>{x.email}: {x.error}</li>)}</ul>}</div>}
          <div className="mt-5 flex flex-wrap items-center justify-between gap-3 border-t border-[#E8EFEB] pt-4"><span className="text-sm text-[#647B72]"><strong className="text-[#103E33]">{targets.length}</strong> destinatária(s) com e-mail</span><Button onClick={() => sendEmails.mutate()} disabled={sendEmails.isPending || !targetEmails.length || !subject.trim() || !message.trim()} className="rounded-xl bg-[#0F6B6B] text-white">{sendEmails.isPending ? <Loader2 className="mr-2 size-4 animate-spin"/> : <Send className="mr-2 size-4"/>}Enviar e-mails</Button></div>
        </section>
        <aside className="space-y-4">
          <section className="overflow-hidden rounded-2xl border border-[#DCE9E4] bg-white shadow-sm"><div className="border-b border-[#E8EFEB] px-4 py-3"><h3 className="font-semibold text-[#103E33]">Prévia do e-mail</h3><p className="mt-1 text-xs text-[#647B72]">Visualização aproximada para a destinatária.</p></div><div className="bg-[#EEF3F0] p-3"><div className="overflow-hidden rounded-xl border border-[#DCE9E4] bg-white shadow-sm"><div className="flex items-center gap-3 bg-[#103E33] px-4 py-4"><img src="/icons/icon-192.png" alt="" className="size-10 rounded-lg"/><span className="font-bold text-white">Gersepa <span className="font-normal text-[#F9B26B]">Solutions</span></span></div><div className="h-1 bg-[#F07A1A]"/><div className="px-4 pb-2 pt-5"><h4 className="mb-3 break-words text-lg font-bold text-[#103E33]">{subject || "Assunto do e-mail"}</h4><p className="min-h-20 whitespace-pre-wrap break-words text-sm leading-relaxed text-[#35584F]">{message || "O conteúdo da sua mensagem aparecerá aqui."}</p>{buttonText.trim() && <span className="mt-4 inline-block rounded-xl bg-[#F07A1A] px-5 py-3 text-sm font-bold text-white">{buttonText.trim()}</span>}</div><div className="px-4 pb-4 pt-3 text-xs text-[#35584F]"><div className="border-t border-[#E2EAE4] pt-3">Um abraço,<br/><strong className="text-[#103E33]">Equipe Gersepa Solutions</strong></div></div><div className="border-t border-[#E2EAE4] bg-[#F7FAF8] px-4 py-3 text-center text-[11px] text-[#647B72]"><strong className="text-[#0F6B6B]">gersepa.com.br</strong> · Limpeza profissional em Joinville</div></div></div></section>
          <section className="rounded-2xl border border-[#DCE9E4] bg-white p-4"><button type="button" onClick={() => setShowHistory(!showHistory)} className="flex w-full items-center justify-between text-left"><span className="flex items-center gap-2 font-semibold text-[#103E33]"><History className="size-4"/> Histórico de envios</span><span className="text-xs text-[#647B72]">{showHistory ? "Fechar" : "Consultar"}</span></button>{showHistory && <div className="mt-3 rounded-lg bg-[#F7FAF8] p-3 text-xs text-[#647B72]">{history.isLoading ? "Carregando…" : history.isError ? "Não foi possível carregar o histórico." : !history.data?.length ? "Nenhum envio registrado ainda." : <ul className="max-h-64 space-y-1.5 overflow-y-auto">{history.data.map((h, i) => <li key={i} className="flex items-start justify-between gap-2"><span className="min-w-0 truncate text-[#35584F]">{h.recipient}</span><span className="shrink-0">{h.event}{h.status ? ` · ${h.status}` : ""} · {new Date(h.timestamp).toLocaleString("pt-BR", { day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" })}</span></li>)}</ul>}</div>}</section>
        </aside>
      </div>
    </div>
  );
}
