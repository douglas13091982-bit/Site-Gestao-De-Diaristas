import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { MessageCircle, ArrowUpRight } from "lucide-react";

export function SupportCard({ professional = false }: { professional?: boolean }) {
  const settings = useQuery({
    queryKey: ["support-whatsapp"],
    staleTime: 0,
    refetchOnMount: "always",
    refetchOnWindowFocus: "always",
    queryFn: async () => {
      const { data, error } = await supabase.from("app_settings").select("setting_value").eq("setting_key", "social_whatsapp").maybeSingle();
      if (error) throw error;
      return data?.setting_value ?? "";
    },
  });
  const digits = (settings.data ?? "").replace(/\D/g, "");
  const phone = /^\d{10,11}$/.test(digits) ? "55" + digits : digits;
  const valid = /^55[1-9]\d{9,10}$/.test(phone);
  const message = professional ? "Olá! Sou diarista da Gersepa Solutions e preciso de ajuda com a plataforma." : "Olá! Sou cliente da Gersepa Solutions e preciso de ajuda com a plataforma.";
  return <section className="space-y-3 rounded-3xl bg-[var(--bc-mist)] p-5">
    <div className="flex items-center gap-3"><span className="grid size-11 shrink-0 place-items-center rounded-2xl bg-white text-[var(--bc-teal)]"><MessageCircle className="size-6"/></span><div className="min-w-0"><h2 className="font-display text-base font-bold text-[var(--bc-navy)]">Precisa de ajuda?</h2><p className="text-[13px] font-semibold text-[#3F6060]">Conte com nossa equipe de atendimento.</p></div></div>
    <p className="text-[13px] leading-relaxed text-[#3F6060]">{professional ? "Dúvidas sobre serviços, agenda, recebimentos ou utilização da plataforma? Estamos aqui para ajudar." : "Dúvidas sobre pagamentos, agendamentos ou utilização da plataforma? Estamos aqui para ajudar."}</p>
    {valid ? <a href={`https://wa.me/${phone}?text=${encodeURIComponent(message)}`} target="_blank" rel="noopener noreferrer" className="flex min-h-12 items-center justify-center gap-2 rounded-2xl bg-[var(--bc-teal)] px-3 text-sm font-bold text-white transition-colors hover:bg-[var(--bc-navy)]"><MessageCircle className="size-5"/>Falar pelo WhatsApp<ArrowUpRight className="size-4"/></a> : <button type="button" disabled className="flex min-h-12 w-full items-center justify-center gap-2 rounded-2xl bg-[var(--bc-teal)] px-3 text-sm font-semibold text-white opacity-60"><MessageCircle className="size-5"/>{settings.isPending ? "Carregando atendimento…" : "WhatsApp temporariamente indisponível"}</button>}
  </section>;
}
