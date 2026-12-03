import { UserRound, ChevronRight } from "lucide-react";
import { Link } from "@tanstack/react-router";

type ProgressStep = { label: string; done: boolean };

export function ProfileProgress({
  steps,
  profileLink,
  compact = false,
}: {
  steps: readonly ProgressStep[];
  compact?: boolean;
  profileLink?: "/cliente/perfil" | "/pro/profile";
}) {
  const missing = steps.filter((step) => !step.done);
  const percent = Math.round((1 - missing.length / steps.length) * 100);

  if (compact && (!steps.length || !missing.length)) return null;
  if (compact) return (
    <section className="mb-4 space-y-2 rounded-xl border border-[#e1e6df] bg-white p-3">
      <div className="flex items-center gap-2"><UserRound className="size-4 shrink-0 text-[#32825c]"/><h2 className="flex-1 text-sm font-semibold text-[#173b33]">Complete seu perfil</h2><span className="text-sm font-bold tabular-nums text-[#24614e]">{percent}%</span></div>
      <div role="progressbar" aria-label="Conclusão do perfil" aria-valuemin={0} aria-valuemax={100} aria-valuenow={percent} className="h-[5px] overflow-hidden rounded-full bg-[#e7eee7]"><div className="h-full rounded-full bg-[#32825c] transition-[width] duration-500 ease-out motion-reduce:transition-none" style={{width: `${percent}%`}}/></div>
      <div className="flex flex-wrap items-center justify-between gap-2 text-xs"><span className="text-[#536b5f]">{percent>=80?"Falta pouco!":"Ainda faltam algumas informações."}</span>{profileLink && <Link to={profileLink} className="inline-flex items-center gap-1 font-semibold text-[#24614e]">Completar <ChevronRight className="size-3"/></Link>}</div>
      <p className="text-[11px] text-[#536b5f]">Falta preencher: {missing.map(step=>step.label).join(", ")}.</p>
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
