/**
 * Endereço estável do webhook em produção. Não usar o endereço *.lovable.app
 * com o nome do projeto: ele redireciona (307) para o domínio principal e o
 * Mercado Pago não segue redirecionamentos em POST.
 */
export const MERCADOPAGO_WEBHOOK_URL =
  "https://project--a766d745-0bdf-4c72-841f-381bd50b210a.lovable.app/api/public/webhooks/mercadopago";
