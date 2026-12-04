// Contas de comissão, sem dependências, para serem testadas isoladamente.

/**
 * Valor que a diarista recebe: total menos a comissão, arredondado em centavos
 * (mesma regra do banco). Sem porcentagem válida, retorna 0 (nunca um valor chutado).
 */
export function computePayout(total: number | null | undefined, pct: number | null | undefined) {
  if (pct == null || !Number.isFinite(pct)) return 0;
  const cents = Math.round(Number(total ?? 0) * 100);
  return Math.max(0, Math.round((cents * (100 - pct)) / 100)) / 100;
}

/** Comissão retida pela plataforma sobre um serviço, em reais (arredondada em centavos). */
export function computeCommission(total: number | null | undefined, pct: number | null | undefined) {
  if (pct == null || !Number.isFinite(pct)) return 0;
  const cents = Math.round(Number(total ?? 0) * 100);
  return Math.max(0, Math.round((cents * pct) / 100)) / 100;
}
