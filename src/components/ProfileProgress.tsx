import { Link } from "@tanstack/react-router";

type ProgressStep = { label: string; done: boolean };

export function ProfileProgress({
  steps,
  profileLink,
}: {
  steps: readonly ProgressStep[];
  profileLink?: "/cliente/perfil" | "/pro/profile";
}) {
  const missing = steps.filter((step) => !step.done);
  const percent = Math.round((1 - missing.length / steps.length) * 100);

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
