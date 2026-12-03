import { getAccountHome } from "@/features/auth/account-navigation";
import { Link, useLocation } from "@tanstack/react-router";
import { useAuth } from "@/hooks/use-auth";
import { Button } from "@/components/ui/button";
import { Sparkles, MapPin, ChevronDown, Home } from "lucide-react";
import { UserMenu } from "@/components/UserMenu";
import { useBranding } from "@/hooks/use-branding";

export function Header({ dashboardHome = false }: { dashboardHome?: boolean }) {
  const { user, roles, loading } = useAuth();
  const showCatalog = !user || (!loading && (!roles.includes("professional") || roles.includes("admin")));
  const { pathname } = useLocation();
  const accountHome = user ? getAccountHome(pathname, roles) : null;
  const showHomeLink = accountHome && pathname.replace(/\/$/, "") !== accountHome;
  const { logoUrl, siteName } = useBranding();
  const [brand, sub] = siteName.includes(" ")
    ? [siteName.split(" ")[0], siteName.split(" ").slice(1).join(" ")]
    : [siteName, ""];
  return (
    <header className={`sticky top-0 z-40 border-b border-border backdrop-blur ${dashboardHome ? "bg-primary text-primary-foreground md:bg-background/85 md:text-foreground" : "bg-background/85"}`}>
      <div className="max-w-7xl mx-auto h-14 md:h-16 px-4 md:px-6 flex items-center justify-between gap-3">
        <Link to={accountHome ?? "/"} className="flex min-w-0 items-center gap-2 font-bold md:shrink-0">
          {logoUrl ? (
            <img src={logoUrl} alt={siteName} className="h-8 md:h-9 w-auto max-w-12 shrink-0 object-contain md:max-w-none" />
          ) : (
            <span className="inline-flex shrink-0 h-8 w-8 md:h-9 md:w-9 items-center justify-center rounded-xl bg-primary text-primary-foreground">
              <Sparkles className="h-4 w-4 md:h-5 md:w-5" />
            </span>
          )}
          <span className={`min-w-0 truncate text-base md:text-lg ${dashboardHome ? "text-primary-foreground md:text-foreground" : "text-foreground"}`}>{brand}<span className={dashboardHome ? "md:text-primary" : "text-primary"}> {sub}</span></span>
        </Link>
        {accountHome ? (
          showHomeLink && (
            <Link to={accountHome} aria-label="Voltar para o início da conta" className="inline-flex h-10 shrink-0 items-center gap-2 rounded-xl border border-border bg-background px-3 text-sm font-semibold text-primary hover:bg-muted">
              <Home className="size-4" aria-hidden="true" />
              Início
            </Link>
          )
        ) : (
          <>
            <nav className="hidden md:flex items-center gap-7 text-sm font-medium text-muted-foreground">
              <Link to="/" className="hover:text-primary transition">Início</Link>
              {showCatalog && <Link to="/professionals" className="hover:text-primary transition">Diaristas</Link>}
              <a href="/#sobre" className="hover:text-primary transition">Sobre</a>
              <a
                href="https://wa.me/5547999999999"
                target="_blank"
                rel="noreferrer"
                className="hover:text-primary transition"
              >
                Contato
              </a>
              <Link to="/seja-diarista" className="text-primary font-semibold hover:underline">Seja Diarista</Link>
            </nav>
            <div className="hidden md:flex items-center gap-3">
              <button
                type="button"
                className="inline-flex items-center gap-1.5 rounded-full border border-border bg-background px-3 py-1.5 text-sm font-medium text-foreground hover:border-primary/50 transition"
              >
                <MapPin className="h-3.5 w-3.5 text-primary" />
                Joinville
                <ChevronDown className="h-3.5 w-3.5 text-muted-foreground" />
              </button>
              {user ? (
                <UserMenu />
              ) : (
                <>
                  <Link to="/auth" className="text-sm font-medium text-muted-foreground hover:text-primary">Entrar</Link>
                  <Link to="/cadastro">
                    <Button size="sm">Cadastrar</Button>
                  </Link>
                </>
              )}
            </div>
            <div className="shrink-0 md:hidden">
              {user ? <UserMenu compact /> : null}
            </div>
          </>
        )}
      </div>
    </header>
  );
}
