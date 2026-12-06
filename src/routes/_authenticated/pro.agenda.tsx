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
      <section className="rounded-xl bg-gradient-to-br from-[#0d4036] to-[#246551] p-5 text-white">
        <div className="flex items-center gap-3"><span className="grid size-11 shrink-0 place-items-center rounded-xl bg-white/10 text-[#D8B66F]"><CalendarDays /></span><div><p className="text-[10px] font-bold tracking-widest text-[#D8B66F]">PAINEL PROFISSIONAL</p><h1 className="text-xl font-bold">Minha agenda</h1><p className="text-xs text-[#d4e6dc]">Organize sua disponibilidade.</p></div></div>
        <div className="mt-4 grid grid-cols-2 gap-3 border-t border-white/20 pt-3"><div><strong className="text-2xl">{avail.isLoading ? "—" : count}/7</strong><p className="text-xs text-[#d4e6dc]">Dias disponíveis</p></div><div><strong className="text-2xl">{blocked.isLoading ? "—" : (blocked.data ?? []).length}</strong><p className="text-xs text-[#d4e6dc]">Datas bloqueadas</p></div></div>
      </section>
      <div className="grid min-w-0 items-start gap-4 lg:grid-cols-2">
      <section className="min-w-0 space-y-4 rounded-xl border border-[#e1e6df] bg-white p-3 sm:p-5">
        <div className="flex items-center gap-3"><span className="grid size-10 shrink-0 place-items-center rounded-lg bg-[#edf2eb] text-[#24614e]"><CalendarRange className="size-5"/></span><div><h2 className="font-bold text-[#173b33]">Disponibilidade semanal</h2><p className="text-xs text-[#536b5f]">Toque no turno que deseja atender.</p></div></div>
        {avail.isError && <p role="alert" className="text-sm text-destructive">Não foi possível carregar os horários.</p>}
        <div className="grid grid-cols-7 gap-1">{DAYS.map((day,i)=><div key={day} className={`flex flex-col items-center gap-1 rounded-md py-2 text-xs font-bold ${availabilityByDay.get(i)?.is_available?"bg-[#e3efe4] text-[#24614e]":"bg-[#f0f1ee] text-[#65746b]"}`}>{day[0]}<span className={`size-1.5 rounded-full ${availabilityByDay.get(i)?.is_available?"bg-[#32825c]":"bg-[#b8c0b8]"}`}/></div>)}</div>
        <div className="divide-y divide-[#edf0eb]">
        {DAYS.map((day,index)=>{
          const row=availabilityByDay.get(index);
          const start=row?.start_time.slice(0,5), end=row?.end_time.slice(0,5);
          const saved=row?.is_available ? PERIODS.find(p=>p.value!=="off" && p.start===start && p.end===end)?.value ?? (start==="08:00" && end==="18:00"?"all":start==="12:00" && end==="18:00"?"afternoon":"custom") : "off";
          const value=savePeriod.isPending && savePeriod.variables.day===index?savePeriod.variables.period.value:saved;
          return <div key={day} className="space-y-2 py-3">
            <div className="flex items-center justify-between gap-2"><h3 className="text-sm font-semibold text-[#173b33]">{day}</h3><span className={`text-[11px] ${value==="off"?"text-[#65746b]":"text-[#32825c]"}`}>{value==="custom"?start+" às "+end:value==="off"?"Não atende":value==="all"?"Manhã e tarde":value==="morning"?"Somente manhã":"Somente tarde"}</span></div>
            <div role="group" aria-label={day} className="grid grid-cols-4 gap-1.5">
              {PERIODS.map(period=>{const Icon=icons[period.value];const active=value===period.value;return <button key={period.value} type="button" aria-pressed={active} disabled={avail.isLoading||avail.isError||savePeriod.isPending} onClick={()=>savePeriod.mutate({day:index,period})} className={`flex min-w-0 flex-col items-center justify-center gap-1 rounded-lg border px-1 py-2 text-[11px] font-medium transition-colors disabled:opacity-60 ${active?(period.value==="off"?"border-[#65746b] bg-[#65746b] text-white":"border-[#17604b] bg-[#17604b] text-white"):"border-[#e3e9e0] bg-[#f6f8f4] text-[#536b5f] hover:border-[#78a68b]"}`}><Icon className={`size-5 ${active?"text-white":period.value==="off"?"text-[#829087]":"text-[#C9A45A]"}`}/>{labels[period.value]}</button>})}
            </div>
          </div>
        })}
        </div>
        <div className="flex items-center gap-2 rounded-lg bg-[#f5f5ec] p-3 text-xs text-[#75643e]"><Coffee className="size-4 shrink-0"/> Intervalo de almoço: 12h às 13h.</div>
        <div className="flex items-center gap-2 text-xs text-[#32825c]">{savePeriod.isPending?<Loader2 className="size-4 animate-spin"/>:<CheckCircle2 className="size-4"/>}{savePeriod.isPending?"Salvando…":"Salvamento automático"}</div>
      </section>
      <section className="min-w-0 space-y-3 rounded-xl border border-[#e1e6df] bg-white p-4 sm:p-5">
        <div className="flex items-center gap-3"><span className="grid size-10 shrink-0 place-items-center rounded-lg bg-[#f7ede3] text-[#a57542]"><CalendarX className="size-5"/></span><div><h2 className="font-bold text-[#173b33]">Bloquear datas</h2><p className="text-xs text-[#536b5f]">Férias, folgas e compromissos pessoais.</p></div></div>
        <label htmlFor="block-date" className="block text-sm font-medium">Selecione a data</label><Input id="block-date" type="date" value={blockDate} onChange={e=>setBlockDate(e.target.value)} className="min-w-0"/>
        <label htmlFor="block-reason" className="block text-sm font-medium">Motivo (opcional)</label><Input id="block-reason" placeholder="Ex.: Compromisso pessoal" value={blockReason} onChange={e=>setBlockReason(e.target.value)}/>
        <Button onClick={()=>addBlocked.mutate()} disabled={!blockDate||addBlocked.isPending} className="min-h-11 w-full gap-2 bg-[#17604b] text-white hover:bg-[#104b3c]"><Lock className="size-4"/>Bloquear data</Button>
        <h3 className="border-t pt-3 text-sm font-bold text-[#173b33]">Datas bloqueadas ({(blocked.data??[]).length})</h3>
        {(blocked.data??[]).map(b=><div key={b.id} className="flex items-center gap-3 rounded-lg border border-[#eee4d9] bg-[#faf7f3] p-3"><span className="grid size-10 shrink-0 place-items-center rounded-lg bg-[#f2e6d7] font-bold text-[#9a6838]">{b.blocked_date.slice(8,10)}</span><div className="min-w-0 flex-1"><p className="break-words text-sm font-medium text-[#173b33]">{b.reason||"Data bloqueada"}</p><p className="text-xs text-[#536b5f]">{b.blocked_date.split("-").reverse().join("/")}</p></div><button type="button" aria-label="Remover bloqueio" disabled={rmBlocked.isPending} onClick={()=>rmBlocked.mutate(b.id)} className="shrink-0 p-2 text-destructive"><Trash2 className="size-4"/></button></div>)}
        {!blocked.isLoading && !(blocked.data??[]).length && <p className="rounded-lg bg-[#f6f7f3] p-3 text-center text-xs text-[#536b5f]">Nenhuma data bloqueada.</p>}
      </section>
      </div>
    </div>
  );
}
