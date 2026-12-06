import { createFileRoute, Link } from "@tanstack/react-router";
import { useEffect, useMemo } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/use-auth";
import { Header } from "@/components/Header";
import { Bell, BellOff, CheckCheck, Trash2, ExternalLink, Stethoscope } from "lucide-react";
import { toast } from "sonner";

type Notif = {
  id: number;
  title: string;
  body: string | null;
  link: string | null;
  image_url: string | null;
  is_read: boolean;
  created_at: string;
};

export const Route = createFileRoute("/_authenticated/notificacoes")({
  head: () => ({
    meta: [
      { title: "Central de Notificações — Gersepa Solutions" },
      { name: "description", content: "Veja e gerencie suas notificações." },
    ],
  }),
  component: NotificationsCenter,
});

function formatWhen(iso: string) {
  const d = new Date(iso);
  const now = Date.now();
  const diff = Math.floor((now - d.getTime()) / 1000);
  if (diff < 60) return "agora";
  if (diff < 3600) return `${Math.floor(diff / 60)} min`;
  if (diff < 86400) return `${Math.floor(diff / 3600)} h`;
  if (diff < 604800) return `${Math.floor(diff / 86400)} d`;
  return d.toLocaleDateString("pt-BR", { day: "2-digit", month: "2-digit", year: "2-digit" });
}

function NotificationsCenter() {
  const { user } = useAuth();
  const qc = useQueryClient();

  const q = useQuery({
    enabled: !!user,
    queryKey: ["my-notifications", user?.id],
    queryFn: async (): Promise<Notif[]> => {
      const { data, error } = await supabase
        .from("notifications")
        .select("id, title, body, link, image_url, is_read, created_at")
        .eq("user_id", user!.id)
        .order("created_at", { ascending: false })
        .limit(200);
      if (error) throw error;
      return (data ?? []) as Notif[];
    },
  });

  useEffect(() => {
    if (!user) return;
    const ch = supabase
      .channel(`notif-${user.id}`)
      .on(
        "postgres_changes",
        { event: "INSERT", schema: "public", table: "notifications", filter: `user_id=eq.${user.id}` },
        () => qc.invalidateQueries({ queryKey: ["my-notifications", user.id] }),
      )
      .subscribe();
    return () => {
      supabase.removeChannel(ch);
    };
  }, [user, qc]);

  const items = q.data ?? [];
  const unread = useMemo(() => items.filter((n) => !n.is_read).length, [items]);

  const markOne = useMutation({
    mutationFn: async (id: number) => {
      const { error } = await supabase.from("notifications").update({ is_read: true }).eq("id", id);
      if (error) throw error;
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ["my-notifications", user?.id] }),
  });

  const markAll = useMutation({
    mutationFn: async () => {
      if (!user) return;
      const { error } = await supabase
        .from("notifications")
        .update({ is_read: true })
        .eq("user_id", user.id)
        .eq("is_read", false);
      if (error) throw error;
    },
    onSuccess: () => {
      toast.success("Todas as notificações marcadas como lidas");
      qc.invalidateQueries({ queryKey: ["my-notifications", user?.id] });
    },
    onError: (e: Error) => toast.error(e.message),
  });

  const remove = useMutation({
    mutationFn: async (id: number) => {
      const { error } = await supabase.from("notifications").delete().eq("id", id);
      if (error) throw error;
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ["my-notifications", user?.id] }),
    onError: (e: Error) => toast.error(e.message),
  });

  return (
    <div className="min-h-screen bg-[var(--bc-paper)]">
      <Header />
      <div className="max-w-2xl mx-auto px-4 sm:px-6 py-6 sm:py-10">
        <div className="flex items-center justify-between mb-5">
          <div>
            <h1 className="font-display text-[28px] font-extrabold tracking-tight text-[var(--bc-navy)] sm:text-3xl">Notificações</h1>
            <p className={`text-sm font-bold ${unread > 0 ? "text-[#B8500A]" : "text-[#4A6B6B]"}`}>
              {unread > 0 ? `${unread} não lida(s)` : "Você está em dia"}
            </p>
          </div>
          <div className="flex items-center gap-2">
            <Link
              to="/diagnostico-push"
              className="inline-flex items-center gap-2 rounded-full border-[1.5px] border-[rgba(10,69,69,.16)] bg-white px-3 py-2.5 text-sm font-bold text-[var(--bc-navy)] hover:bg-[var(--bc-mist)]"
              title="Diagnóstico de notificações"
            >
              <Stethoscope className="h-4 w-4" />
              <span className="hidden sm:inline">Diagnóstico</span>
            </Link>
            <button
              onClick={() => markAll.mutate()}
              disabled={markAll.isPending || unread === 0}
              className="inline-flex items-center gap-2 rounded-full border-[1.5px] border-[rgba(10,69,69,.16)] bg-white px-4 py-2.5 text-sm font-extrabold text-[var(--bc-navy)] transition-colors disabled:opacity-50 hover:bg-[var(--bc-mist)]"
            >
              <CheckCheck className="h-4 w-4" /> Marcar todas
            </button>
          </div>
        </div>

        <div className="space-y-3">
          {q.isLoading && (
            <div className="rounded-3xl bg-white p-10 text-center shadow-[0_0_0_1px_rgba(10,69,69,.08)] text-sm text-muted-foreground">
              Carregando…
            </div>
          )}

          {!q.isLoading && items.length === 0 && (
            <div className="rounded-3xl bg-white p-10 text-center shadow-[0_0_0_1px_rgba(10,69,69,.08)]">
              <BellOff className="h-8 w-8 mx-auto text-muted-foreground mb-3" />
              <div className="text-sm text-muted-foreground">Nenhuma notificação por aqui ainda.</div>
            </div>
          )}

          {items.map((n) => (
            <article
              key={n.id}
              className={`flex items-start gap-3.5 rounded-3xl p-4 transition-transform duration-300 motion-safe:hover:-translate-y-0.5 sm:p-[18px] ${
                n.is_read ? "bg-white shadow-[0_0_0_1px_rgba(10,69,69,.08)]" : "bg-[var(--bc-mist)] shadow-[0_0_0_1.5px_rgba(15,107,107,.35)]"
              }`}
            >
              <div
                className={`shrink-0 h-10 w-10 rounded-full flex items-center justify-center ${
                  n.is_read ? "bg-[#E4EAE8] text-[#4A6B6B]" : "bg-[var(--bc-teal)] text-white"
                }`}
              >
                <Bell className="h-4 w-4" />
              </div>
              <div className="flex-1 min-w-0">
                <div className="flex items-start justify-between gap-3">
                  <h3 className="text-[15px] font-bold text-[var(--bc-navy)] truncate">{n.title}</h3>
                  <span className="text-xs font-bold text-[#4A6B6B] whitespace-nowrap">{formatWhen(n.created_at)}</span>
                </div>
                {n.body && <p className="mt-1 text-sm leading-relaxed text-[#3F6060] whitespace-pre-line">{n.body}</p>}
                {n.image_url && (
                  <img
                    src={n.image_url}
                    alt=""
                    className="mt-2 rounded-lg max-h-52 w-full object-cover border border-border"
                    onError={(e) => ((e.currentTarget.style.display = "none"))}
                  />
                )}
                <div className="mt-3 flex items-center gap-2">
                  {n.link && (
                    <Link
                      to={n.link.startsWith("/") ? (n.link as never) : "/notificacoes"}
                      onClick={() => !n.is_read && markOne.mutate(n.id)}
                      className="inline-flex items-center gap-1 text-[13px] font-extrabold text-[var(--bc-teal)] hover:underline"
                    >
                      <ExternalLink className="h-3 w-3" /> Abrir
                    </Link>
                  )}
                  {!n.is_read && (
                    <button
                      onClick={() => markOne.mutate(n.id)}
                      className="text-[13px] font-bold text-[#4A6B6B] hover:text-[var(--bc-navy)]"
                    >
                      Marcar como lida
                    </button>
                  )}
                  <button
                    onClick={() => remove.mutate(n.id)}
                    className="ml-auto inline-flex items-center gap-1 text-[13px] font-bold text-destructive hover:underline"
                  >
                    <Trash2 className="h-3 w-3" /> Excluir
                  </button>
                </div>
              </div>
            </article>
          ))}
        </div>
      </div>
    </div>
  );
}