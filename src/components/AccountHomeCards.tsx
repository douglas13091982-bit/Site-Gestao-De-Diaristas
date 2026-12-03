import { useState } from "react";
import { useAppInstall } from "@/components/AppInstallProvider";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Link, useNavigate } from "@tanstack/react-router";
import { useQueryClient } from "@tanstack/react-query";
import { ArrowUpRight, Download, LogOut, type LucideIcon } from "lucide-react";
import { toast } from "sonner";
import { useAuth } from "@/hooks/use-auth";

export type AccountCard = {
  to: string;
  label: string;
  description: string;
  icon: LucideIcon;
  primary?: boolean;
};

const CARD = "min-w-0 rounded-xl border p-4 text-left transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring";
const DEFAULT_CARD = "border-[#e1e6df] bg-white hover:border-[#59937d]";

export function AccountHomeCards({ cards }: { cards: readonly AccountCard[] }) {
  const { canShowCard, isIos, requestInstall } = useAppInstall();
  const [showInstallHelp, setShowInstallHelp] = useState(false);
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
      {cards.map(({ to, label, description, icon, primary }) => (
        <Link key={to} to={to} className={`${CARD} ${primary ? "border-[#c4d9c9] bg-[#e7efe6]" : DEFAULT_CARD}`}>
          <CardContent icon={icon} label={label} description={description} primary={primary} />
        </Link>
      ))}
      {canShowCard && (
        <button type="button" className={`${CARD} border-[#c4d9c9] bg-[#e7efe6] hover:border-[#59937d]`} onClick={async () => {
          if (!(await requestInstall())) setShowInstallHelp(true);
        }}>
          <CardContent icon={Download} label="Instalar aplicativo" description="Abrir pela tela inicial" />
        </button>
      )}
      <button type="button" className={`${CARD} ${DEFAULT_CARD}`} onClick={leaveAccount}>
        <CardContent icon={LogOut} label="Sair da conta" />
      </button>
      <Dialog open={canShowCard && showInstallHelp} onOpenChange={setShowInstallHelp}>
        <DialogContent className="w-[calc(100%_-_2rem)]">
          <DialogHeader>
            <DialogTitle>Instalar aplicativo</DialogTitle>
            <DialogDescription>
              {isIos
                ? "No Safari, toque em Compartilhar e depois em Adicionar à Tela de Início."
                : "Abra o menu do navegador e escolha Instalar aplicativo ou Adicionar à tela inicial."}
            </DialogDescription>
          </DialogHeader>
        </DialogContent>
      </Dialog>
    </nav>
  );
}

function CardContent({ icon: Icon, label, description, primary }: Omit<AccountCard, "to" | "description"> & { description?: string }) {
  return (
    <>
      <span className="flex items-center justify-between gap-2">
        <span className={`grid size-10 shrink-0 place-items-center rounded-lg ${primary ? "bg-[#1d604b] text-white" : "bg-[#edf2eb] text-[#24614e]"}`}>
          <Icon className="size-5" aria-hidden="true" />
        </span>
        {description && <ArrowUpRight className="size-4 shrink-0 text-[#64786c]" aria-hidden="true" />}
      </span>
      <span className="mt-3 block wrap-anywhere text-sm font-bold text-[#173b33]">{label}</span>
      {description && <span className="mt-1 block wrap-anywhere text-xs leading-relaxed text-[#536b5f]">{description}</span>}
    </>
  );
}
