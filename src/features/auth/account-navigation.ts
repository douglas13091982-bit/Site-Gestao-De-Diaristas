export function getAccountHome(pathname: string, roles: readonly string[]) {
  if (roles.includes("admin")) return null;
  const path = pathname.replace(/\/$/, "");
  const sharedPage = path === "/notificacoes" || path === "/diagnostico-push";

  if (path === "/pro" || path.startsWith("/pro/") || (sharedPage && roles.includes("professional"))) {
    return "/pro";
  }
  if (path === "/cliente" || path.startsWith("/cliente/")) return "/cliente";

  const bookingPage = path === "/professionals" || path.startsWith("/professionals/")
    || path === "/agendamento" || path === "/agendamento-rapido" || path.startsWith("/agendamento-sucesso/");
  return roles.includes("client") && (sharedPage || bookingPage) ? "/cliente" : null;
}
