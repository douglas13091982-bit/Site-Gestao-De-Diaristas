export function getPaidBookingWhatsApp(paymentStatus: string | null, phone: string | null | undefined) {
  if (paymentStatus !== "paid" || !phone) return null;
  const digits = phone.replace(/\D/g, "");
  const number = /^\d{10,11}$/.test(digits) ? "55" + digits : digits;
  return /^55\d{10,11}$/.test(number) ? `https://wa.me/${number}` : null;
}
