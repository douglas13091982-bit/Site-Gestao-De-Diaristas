// The mandatory profile gate first shipped in PR #57. Existing professional
// profiles keep their access independently of the WhatsApp confirmation state.
const REQUIRED_FROM = Date.parse("2026-12-03T13:59:17Z");

export function requiresWhatsAppOnboarding(profile: { is_professional: boolean; created_at: string } | null | undefined) {
  return !!profile?.is_professional && Date.parse(profile.created_at) >= REQUIRED_FROM;
}
