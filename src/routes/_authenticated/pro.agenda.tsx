import { createFileRoute } from "@tanstack/react-router";
import { useAuth } from "@/hooks/use-auth";
import { supabase } from "@/integrations/supabase/client";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { CalendarDays, CalendarRange, CalendarX, Moon, Sunrise, Sunset, Sun, Coffee, CheckCircle2, Trash2, Lock, Loader2 } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";
import { BOOKING_SHIFTS } from "@/shared/lib/booking-shifts";

export const Route = createFileRoute("/_authenticated/pro/agenda")({
  component: AgendaPage,
});

const DAYS = ["Domingo", "Segunda", "Terça", "Quarta", "Quinta", "Sexta", "Sábado"];

const PERIODS = [
  { value: "off", label: "Não atende", start: BOOKING_SHIFTS[0].start, end: BOOKING_SHIFTS[1].end },
  { value: "morning", label: BOOKING_SHIFTS[0].label, start: BOOKING_SHIFTS[0].start, end: BOOKING_SHIFTS[0].end },
  { value: "afternoon", label: BOOKING_SHIFTS[1].label, start: BOOKING_SHIFTS[1].start, end: BOOKING_SHIFTS[1].end },
  { value: "all", label: "Manhã e tarde", start: BOOKING_SHIFTS[0].start, end: BOOKING_SHIFTS[1].end },
] as const;

type Period = (typeof PERIODS)[number];

function AgendaPage() {
  const { user } = useAuth();
  const qc = useQueryClient();
  const avail = useQuery({
    queryKey: ["my-avail", user?.id],
    enabled: !!user,
    queryFn: async () => {
      const { data, error } = await supabase.from("professional_availability").select("*").eq("professional_id", user!.id);
      if (error) throw error;
      return data ?? [];
    },
  });

  const blocked = useQuery({
    queryKey: ["my-blocked", user?.id],
    enabled: !!user,
    queryFn: async () => (await supabase.from("professional_blocked_dates").select("*").eq("professional_id", user!.id).order("blocked_date")).data ?? [],
  });

  const availabilityByDay = new Map(avail.data?.map((row) => [row.day_of_week, row]));

  const savePeriod = useMutation({
    mutationFn: async ({ day, period }: { day: number; period: Period }) => {
      if (!user) throw new Error("Faça login para atualizar sua agenda.");
      const { error } = await supabase.from("professional_availability").upsert({
        professional_id: user.id,
        day_of_week: day,
        start_time: period.start,
        end_time: period.end,
        is_available: period.value !== "off",
      }, { onConflict: "professional_id,day_of_week" });
      if (error) throw new Error(error.message);
    },
    onSuccess: async () => {
      await qc.invalidateQueries({ queryKey: ["my-avail", user?.id] });
      toast.success("Horário de atendimento atualizado.");
    },
    onError: (error: Error) => toast.error(error.message),
  });

  const [blockDate, setBlockDate] = useState("");
  const [blockReason, setBlockReason] = useState("");
  const addBlocked = useMutation({
    mutationFn: async () => {
      if (!user || !blockDate) return;
      const { error } = await supabase.from("professional_blocked_dates").insert({ professional_id: user.id, blocked_date: blockDate, reason: blockReason || null });
      if (error) throw new Error(error.message);
    },
    onError: (error: Error) => toast.error(error.message),
    onSuccess: () => { setBlockDate(""); setBlockReason(""); qc.invalidateQueries({ queryKey: ["my-blocked", user?.id] }); },
  });
  const rmBlocked = useMutation({
    mutationFn: async (id: number) => { const { error } = await supabase.from("professional_blocked_dates").delete().eq("id", id); if (error) throw new Error(error.message); },
    onError: (error: Error) => toast.error(error.message),
    onSuccess: () => qc.invalidateQueries({ queryKey: ["my-blocked", user?.id] }),
  });

  const icons = { off: Moon, morning: Sunrise, afternoon: Sunset, all: Sun };
  const labels = { off: "Folga", morning: "Manhã", afternoon: "Tarde", all: "Integral" };
  const count = DAYS.filter((_, i) => availabilityByDay.get(i)?.is_available).length;
  return (
    <div className="mx-auto max-w-5xl space-y-4">
      <section className="relative isolate overflow-hidden rounded-[28px] bg-[var(--bc-navy)] before:pointer-events-none before:absolute before:-right-28 before:-top-36 before:-z-10 before:size-[380px] before:rounded-full before:bg-[radial-gradient(circle,rgba(63,184,184,.4),transparent_68%)] p-6 text-white">
        <div className="flex items-center gap-3"><span className="grid size-11 shrink-0 place-items-center rounded-2xl bg-white/10 text-[#FFB977]"><CalendarDays /></span><div><p className="text-[11px] font-extrabold uppercase tracking-[.16em] text-[#FFB977]">Painel profissional</p><h1 className="font-display text-2xl font-extrabold">Minha agenda</h1><p className="text-xs text-[#d4e6dc]">Organize sua disponibilidade.</p></div></div>
        <div className="mt-4 grid grid-cols-2 gap-3 border-t border-white/20 pt-3"><div><strong className="font-display text-3xl">{avail.isLoading ? "—" : count}/7</strong><p className="text-xs text-[#d4e6dc]">Dias disponíveis</p></div><div><strong className="font-display text-3xl">{blocked.isLoading ? "—" : (blocked.data ?? []).length}</strong><p className="text-xs text-[#d4e6dc]">Datas bloqueadas</p></div></div>
      </section>
      <div className="grid min-w-0 items-start gap-4 lg:grid-cols-2">
      <section className="min-w-0 space-y-4 rounded-3xl bg-white shadow-[0_0_0_1px_rgba(10,69,69,.08)] p-4 sm:p-6">
        <div className="flex items-center gap-3"><span className="grid size-11 shrink-0 place-items-center rounded-2xl bg-[var(--bc-mist)] text-[var(--bc-teal)]"><CalendarRange className="size-5"/></span><div><h2 className="font-display text-lg font-extrabold">Disponibilidade semanal</h2><p className="text-xs text-[#536b5f]">Toque no turno que deseja atender.</p></div></div>
        {avail.isError && <p role="alert" className="text-sm text-destructive">Não foi possível carregar os horários.</p>}
        <div className="grid grid-cols-7 gap-1">{DAYS.map((day,i)=><div key={day} className={`flex flex-col items-center gap-1 rounded-xl py-2.5 text-[13px] font-extrabold ${availabilityByDay.get(i)?.is_available?"bg-[var(--bc-mist)] text-[var(--bc-teal)]":"bg-[#EEF0EC] text-[#6B8585]"}`}>{day[0]}<span className={`size-1.5 rounded-full ${availabilityByDay.get(i)?.is_available?"bg-[var(--bc-teal)]":"bg-[#B8C4C0]"}`}/></div>)}</div>
        <div className="divide-y divide-[#edf0eb]">
        {DAYS.map((day,index)=>{
          const row=availabilityByDay.get(index);
          const start=row?.start_time.slice(0,5), end=row?.end_time.slice(0,5);
          const saved=row?.is_available ? PERIODS.find(p=>p.value!=="off" && p.start===start && p.end===end)?.value ?? (start==="08:00" && end==="18:00"?"all":start==="12:00" && end==="18:00"?"afternoon":"custom") : "off";
          const value=savePeriod.isPending && savePeriod.variables.day===index?savePeriod.variables.period.value:saved;
          return <div key={day} className="space-y-2.5 py-3.5">
            <div className="flex items-center justify-between gap-2"><h3 className="text-[15px] font-extrabold">{day}</h3><span className={`text-[11px] ${value==="off"?"text-[#65746b]":"text-[#32825c]"}`}>{value==="custom"?start+" às "+end:value==="off"?"Não atende":value==="all"?"Manhã e tarde":value==="morning"?"Somente manhã":"Somente tarde"}</span></div>
            <div role="group" aria-label={day} className="grid grid-cols-4 gap-1.5">
              {PERIODS.map(period=>{const Icon=icons[period.value];const active=value===period.value;return <button key={period.value} type="button" aria-pressed={active} disabled={avail.isLoading||avail.isError||savePeriod.isPending} onClick={()=>savePeriod.mutate({day:index,period})} className={`flex min-w-0 flex-col items-center justify-center gap-1 rounded-2xl border-[1.5px] px-1 py-2.5 text-xs font-bold transition-colors disabled:opacity-60 ${active?(period.value==="off"?"border-[#6B8585] bg-[#6B8585] text-white":"border-[var(--bc-teal)] bg-[var(--bc-teal)] text-white"):"border-[rgba(10,69,69,.12)] bg-[#F6F8F4] text-[#4A6B6B] hover:border-[var(--bc-teal)]"}`}><Icon className={`size-5 ${active?"text-white":period.value==="off"?"text-[#829087]":"text-[#C9A45A]"}`}/>{labels[period.value]}</button>})}
            </div>
          </div>
        })}
        </div>
        <div className="flex items-center gap-2 rounded-2xl bg-[#FFF4E6] p-3.5 text-[13px] font-bold text-[#8A5A1A]"><Coffee className="size-4 shrink-0"/> Intervalo de almoço: 12h às 13h.</div>
        <div className="flex items-center gap-2 text-xs text-[#32825c]">{savePeriod.isPending?<Loader2 className="size-4 animate-spin"/>:<CheckCircle2 className="size-4"/>}{savePeriod.isPending?"Salvando…":"Salvamento automático"}</div>
      </section>
      <section className="min-w-0 space-y-3 rounded-3xl bg-white shadow-[0_0_0_1px_rgba(10,69,69,.08)] p-4 sm:p-6">
        <div className="flex items-center gap-3"><span className="grid size-11 shrink-0 place-items-center rounded-2xl bg-[#FFE9D4] text-[#B8500A]"><CalendarX className="size-5"/></span><div><h2 className="font-display text-lg font-extrabold">Bloquear datas</h2><p className="text-xs text-[#536b5f]">Férias, folgas e compromissos pessoais.</p></div></div>
        <label htmlFor="block-date" className="block text-sm font-medium">Selecione a data</label><Input id="block-date" type="date" value={blockDate} onChange={e=>setBlockDate(e.target.value)} className="min-w-0"/>
        <label htmlFor="block-reason" className="block text-sm font-medium">Motivo (opcional)</label><Input id="block-reason" placeholder="Ex.: Compromisso pessoal" value={blockReason} onChange={e=>setBlockReason(e.target.value)}/>
        <Button onClick={()=>addBlocked.mutate()} disabled={!blockDate||addBlocked.isPending} className="h-[52px] w-full gap-2 rounded-[14px] text-base bg-[#FF9A45] font-extrabold text-[var(--bc-navy)] shadow-[0_10px_24px_-10px_rgba(255,154,69,.9)] hover:bg-[#FFAB63]"><Lock className="size-4"/>Bloquear data</Button>
        <h3 className="border-t pt-3 text-sm font-bold text-[#173b33]">Datas bloqueadas ({(blocked.data??[]).length})</h3>
        {(blocked.data??[]).map(b=><div key={b.id} className="flex items-center gap-3 rounded-2xl bg-[#FFF4E6] p-3"><span className="grid size-11 shrink-0 place-items-center rounded-2xl bg-[#FFE0BD] font-display font-extrabold text-[#8A3B05]">{b.blocked_date.slice(8,10)}</span><div className="min-w-0 flex-1"><p className="break-words text-sm font-medium text-[#173b33]">{b.reason||"Data bloqueada"}</p><p className="text-xs text-[#536b5f]">{b.blocked_date.split("-").reverse().join("/")}</p></div><button type="button" aria-label="Remover bloqueio" disabled={rmBlocked.isPending} onClick={()=>rmBlocked.mutate(b.id)} className="shrink-0 p-2 text-destructive"><Trash2 className="size-4"/></button></div>)}
        {!blocked.isLoading && !(blocked.data??[]).length && <p className="rounded-lg bg-[#f6f7f3] p-3 text-center text-xs text-[#536b5f]">Nenhuma data bloqueada.</p>}
      </section>
      </div>
    </div>
  );
}
