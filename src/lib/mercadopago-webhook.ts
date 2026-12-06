import { createHmac, timingSafeEqual } from "crypto";

/** Valida o cabeçalho x-signature ("ts=...,v1=<hmac>") do Mercado Pago. */
export function verifyMercadoPagoSignature(input: {
  secret: string;
  signatureHeader: string;
  requestId: string;
  dataId: string;
}): boolean {
  if (!input.secret) return false;
  try {
    const parts: Record<string, string> = {};
    for (const piece of input.signatureHeader.split(",")) {
      const [k, ...rest] = piece.trim().split("=");
      if (k) parts[k] = rest.join("=");
    }
    const ts = parts["ts"] ?? "";
    const v1 = parts["v1"] ?? "";
    if (!ts || !/^[0-9a-f]{64}$/i.test(v1)) return false;
    // Mercado Pago: IDs alfanuméricos entram em minúsculas; valores ausentes saem do manifesto.
    const dataId = input.dataId.toLowerCase();
    let manifest = "";
    if (dataId) manifest += `id:${dataId};`;
    if (input.requestId) manifest += `request-id:${input.requestId};`;
    manifest += `ts:${ts};`;
    const expected = createHmac("sha256", input.secret).update(manifest).digest();
    const received = Buffer.from(v1, "hex");
    return received.length === expected.length && timingSafeEqual(received, expected);
  } catch {
    return false;
  }
}

export type MercadoPagoPayment = {
  status?: string;
  external_reference?: string | null;
  date_approved?: string | null;
  transaction_amount?: number;
  currency_id?: string;
};

export type BookingForPayment = {
  total_price: number | string | null;
  payment_provider_id: string | null;
};

/** Devolve o motivo da recusa, ou null quando o pagamento aprovado confere com o agendamento. */
export function validateApprovedPayment(
  pay: MercadoPagoPayment,
  booking: BookingForPayment,
  paymentId: string,
): string | null {
  if (pay.status !== "approved") return "Payment is not approved";
  const paid = Number(pay.transaction_amount);
  const due = Number(booking.total_price);
  if (!Number.isFinite(paid) || !Number.isFinite(due) || Math.round(paid * 100) !== Math.round(due * 100)) {
    return "Payment amount does not match booking total";
  }
  if (pay.currency_id !== "BRL") return "Unexpected payment currency";
  if (booking.payment_provider_id && String(booking.payment_provider_id) !== String(paymentId)) {
    return "Payment ID does not match booking";
  }
  return null;
}
