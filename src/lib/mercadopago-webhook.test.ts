import { createHmac } from "crypto";
import { describe, expect, it } from "vitest";
import { validateApprovedPayment, verifyMercadoPagoSignature } from "./mercadopago-webhook";

const secret = "test-secret";
const sign = (manifest: string) => createHmac("sha256", secret).update(manifest).digest("hex");

describe("assinatura do Mercado Pago", () => {
  const v1 = sign("id:193684336230;request-id:req-1;ts:1700000000;");
  const base = { secret, signatureHeader: `ts=1700000000,v1=${v1}`, requestId: "req-1", dataId: "193684336230" };

  it("aceita notificação assinada corretamente", () => {
    expect(verifyMercadoPagoSignature(base)).toBe(true);
  });
  it("recusa assinatura de outro pagamento", () => {
    expect(verifyMercadoPagoSignature({ ...base, dataId: "999" })).toBe(false);
  });
  it("recusa notificação sem assinatura ou sem segredo", () => {
    expect(verifyMercadoPagoSignature({ ...base, signatureHeader: "" })).toBe(false);
    expect(verifyMercadoPagoSignature({ ...base, secret: "" })).toBe(false);
  });
});

describe("conferência do pagamento aprovado", () => {
  const booking = { total_price: "181.80", payment_provider_id: "193124218288" };
  const pay = { status: "approved", transaction_amount: 181.8, currency_id: "BRL" };

  it("aceita pagamento aprovado com valor, moeda e identificação corretos", () => {
    expect(validateApprovedPayment(pay, booking, "193124218288")).toBeNull();
  });
  it("recusa pagamento não aprovado", () => {
    expect(validateApprovedPayment({ ...pay, status: "pending" }, booking, "193124218288")).not.toBeNull();
  });
  it("recusa valor diferente do agendamento", () => {
    expect(validateApprovedPayment({ ...pay, transaction_amount: 2 }, booking, "193124218288")).not.toBeNull();
  });
  it("recusa moeda diferente de BRL", () => {
    expect(validateApprovedPayment({ ...pay, currency_id: "USD" }, booking, "193124218288")).not.toBeNull();
  });
  it("recusa pagamento com identificação diferente da registrada", () => {
    expect(validateApprovedPayment(pay, booking, "111")).not.toBeNull();
  });
});
