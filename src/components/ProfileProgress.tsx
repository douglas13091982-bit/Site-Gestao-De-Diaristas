import { UserRound, ChevronRight } from "lucide-react";
import { Link } from "@tanstack/react-router";

type ProgressStep = { label: string; done: boolean };

export function ProfileProgress({
  steps,
  profileLink,
  compact = false,
  inHero = false,
}: {
  steps: readonly ProgressStep[];
  compact?: boolean;
  /** Versão para ficar dentro do cartão verde de boas-vindas. */
  inHero?: boolean;
  profileLink?: "/cliente/perfil" | "/pro/profile";
}) {
  const missing = steps.filter((step) => !step.done);
  const percent = Math.round((1 - missing.length / steps.length) * 100);

  if (compact && (!steps.length || !missing.length)) return null;
  if (compact && inHero) return (
    <div className="relative mt-5 space-y-2.5 rounded-2xl bg-white/10 p-4 text-white">
      <div className="flex items-center justify-between gap-3 text-[13.5px] font-bold"><span>Complete seu perfil</span><span className="font-display text-base font-extrabold tabular-nums text-[#D8B66F]">{percent}%</span></div>
      <div role="progressbar" aria-label="Conclusão do perfil" aria-valuemin={0} aria-valuemax={100} aria-valuenow={percent} className="h-2 overflow-hidden rounded-full bg-white/20"><div className="h-full rounded-full bg-[#FF9A45] transition-[width] duration-700 ease-out motion-reduce:transition-none" style={{width: `${percent}%`}}/></div>
      <div className="flex flex-wrap items-center justify-between gap-2 text-[13px] font-semibold"><span className="text-[#D3E6E1]">{percent>=80?"Falta pouco!":"Ainda faltam algumas informações."}</span>{profileLink && <Link to={profileLink} className="inline-flex items-center gap-1 font-extrabold text-[#D8B66F]">Completar <ChevronRight className="size-3.5"/></Link>}</div>
      <p className="text-xs font-semibold text-[#D3E6E1]">Falta preencher: {missing.map(step=>step.label).join(", ")}.</p>
    </div>
  );
  if (compact) return (
    <section className="mb-4 space-y-2.5 rounded-3xl bg-white p-4 shadow-[0_0_0_1px_rgba(10,69,69,.08)]">
      <div className="flex items-center gap-2.5"><span className="grid size-9 shrink-0 place-items-center rounded-xl bg-[#FFE9D4] text-[#B8500A]"><UserRound className="size-[18px]"/></span><h2 className="flex-1 text-[15px] font-bold text-[var(--bc-navy)]">Complete seu perfil</h2><span className="font-display text-base font-extrabold tabular-nums text-[var(--bc-teal)]">{percent}%</span></div>
      <div role="progressbar" aria-label="Conclusão do perfil" aria-valuemin={0} aria-valuemax={100} aria-valuenow={percent} className="h-2 overflow-hidden rounded-full bg-[var(--bc-mist)]"><div className="h-full rounded-full bg-[#FF9A45] transition-[width] duration-700 ease-out motion-reduce:transition-none" style={{width: `${percent}%`}}/></div>
      <div className="flex flex-wrap items-center justify-between gap-2 text-[13px] font-semibold"><span className="text-[#4A6B6B]">{percent>=80?"Falta pouco!":"Ainda faltam algumas informações."}</span>{profileLink && <Link to={profileLink} className="inline-flex items-center gap-1 font-extrabold text-[var(--bc-teal)]">Completar <ChevronRight className="size-3.5"/></Link>}</div>
      <p className="text-xs font-semibold text-[#4A6B6B]">Falta preencher: {missing.map(step=>step.label).join(", ")}.</p>
    </section>
  );

  return (
    <section className="mb-4 space-y-2 rounded-xl border bg-card p-3 sm:p-4">
      <div className="flex items-center justify-between gap-3">
        <h2 className="text-sm font-semibold">{missing.length ? "Complete seu perfil" : "Perfil completo"}</h2>
        <span className="shrink-0 text-sm font-semibold text-primary">{percent}%</span>
      </div>
      <progress aria-label="Conclusão do perfil" value={percent} max={100} className="block h-1.5 w-full accent-primary" />
      {missing.length > 0 && (
        <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1 text-xs">
          <p className="min-w-0 wrap-anywhere text-muted-foreground">
            <span className="font-semibold">Falta preencher:</span> {missing.map((step) => step.label).join(", ")}
          </p>
          {profileLink && <Link to={profileLink} className="font-semibold text-primary hover:underline">Completar perfil</Link>}
        </div>
      )}
    </section>
  );
}
