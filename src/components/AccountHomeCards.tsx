import { useAppInstall } from "@/components/AppInstallProvider";
import { Link, useNavigate } from "@tanstack/react-router";
import { useQueryClient } from "@tanstack/react-query";
import { ArrowRight, Download, LogOut, type LucideIcon } from "lucide-react";
import { toast } from "sonner";
import { useAuth } from "@/hooks/use-auth";

export type AccountCard = {
  to: string;
  label: string;
  description: string;
  icon: LucideIcon;
  primary?: boolean;
  badge?: number;
};

const CARD = "group min-w-0 rounded-3xl p-4 text-left transition-all duration-300 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring motion-safe:hover:-translate-y-1 sm:p-5";
const DEFAULT_CARD = "bg-white shadow-[0_0_0_1px_rgba(10,69,69,.08)] hover:shadow-[0_26px_44px_-28px_rgba(10,69,69,.4),0_0_0_1px_rgba(15,107,107,.3)]";
const PRIMARY_CARD = "col-span-2 bg-[#D8B66F] shadow-[0_18px_36px_-20px_rgba(201,164,90,.45)] hover:bg-[#C9A45A]";

export function AccountHomeCards({ cards }: { cards: readonly AccountCard[] }) {
  const { canInstall, requestInstall } = useAppInstall();
  const { signOut } = useAuth();
  const queryClient = useQueryClient();
  const navigate = useNavigate();

  async function leaveAccount() {
    try {
      await queryClient.cancelQueries();
      await signOut();
      queryClient.clear();
      await navigate({ to: "/", replace: true });
    } catch {
      toast.error("Não foi possível sair da conta. Tente novamente.");
    }
  }

  return (
    <nav aria-label="Meu espaço" className="grid grid-cols-2 gap-3">
      {cards.map(({ to, label, description, icon, primary, badge }) => (
        <Link key={to} to={to} className={`${CARD} relative ${primary ? PRIMARY_CARD : DEFAULT_CARD}`}>
          <CardContent icon={icon} label={label} description={description} primary={primary} />
          {badge != null && badge > 0 && (
            <span
              aria-label={`${badge} novidades não visualizadas`}
              className="absolute -right-1.5 -top-1.5 z-10 grid min-h-7 min-w-7 place-items-center rounded-full border-2 border-white bg-[#C83D35] px-1.5 text-xs font-extrabold leading-none text-white shadow-md"
            >
              {badge > 99 ? "99+" : badge}
            </span>
          )}
        </Link>
      ))}
      {canInstall && (
        <button type="button" className={`${CARD} bg-[var(--bc-mist)] shadow-[0_0_0_1px_rgba(15,107,107,.2)]`} onClick={requestInstall}>
          <CardContent icon={Download} label="Instalar aplicativo" description="Abrir pela tela inicial" />
        </button>
      )}
      <button type="button" className={`${CARD} ${DEFAULT_CARD}`} onClick={leaveAccount}>
        <CardContent icon={LogOut} label="Sair da conta" />
      </button>
    </nav>
  );
}

function CardContent({ icon: Icon, label, description, primary }: Omit<AccountCard, "to" | "description"> & { description?: string }) {
  if (primary) {
    return (
      <span className="flex items-center gap-4">
        <span className="grid size-11 shrink-0 place-items-center rounded-2xl bg-[rgba(10,69,69,.12)] text-[var(--bc-navy)]"><Icon className="size-[22px]" aria-hidden="true" /></span>
        <span className="min-w-0 flex-1">
          <span className="block wrap-anywhere text-base font-bold text-[var(--bc-navy)] sm:text-[17px]">{label}</span>
          {description && <span className="mt-0.5 block wrap-anywhere text-[13.5px] font-semibold text-[var(--bc-navy)]">{description}</span>}
        </span>
        <span className="grid size-10 shrink-0 place-items-center rounded-full bg-[var(--bc-navy)] text-white transition-transform duration-300 group-hover:translate-x-1"><ArrowRight className="size-[18px]" aria-hidden="true" /></span>
      </span>
    );
  }
  return (
    <>
      <span className="grid size-11 shrink-0 place-items-center rounded-2xl bg-[var(--bc-mist)] text-[var(--bc-teal)]"><Icon className="size-[22px]" aria-hidden="true" /></span>
      <span className="mt-3.5 block wrap-anywhere text-base font-bold text-[var(--bc-navy)]">{label}</span>
      {description && <span className="mt-0.5 block wrap-anywhere text-[13.5px] font-semibold leading-snug text-[#4A6B6B]">{description}</span>}
    </>
  );
}
