/**
 * Payment collection model (report §12): the default rail is bank transfer to the platform's collection account,
 * matched and confirmed by Finance (a real ledger in this system). An online gateway is an open decision in the
 * report; the adapter is enabled only when PAYMENT_GATEWAY_PROVIDER and its keys are configured AND a provider
 * module is implemented for it. Until then the UI shows the gateway as unavailable — it is never simulated.
 */
export type GatewayProvider = "none";
export function gatewayConfigured() {
  const p = process.env.PAYMENT_GATEWAY_PROVIDER;
  return Boolean(p && p !== "none" && process.env.PAYMENT_GATEWAY_SECRET_KEY && IMPLEMENTED.includes(p));
}
/** Providers with an implemented adapter. Add the provider here once its checkout + webhook module exists. */
const IMPLEMENTED: string[] = [];

/** Bank details for transfers are configured by the operator, never invented. */
export function collectionAccount() {
  const iban = process.env.PLATFORM_COLLECTION_IBAN;
  return iban ? { iban, bank: process.env.PLATFORM_COLLECTION_BANK ?? "", beneficiary: process.env.PLATFORM_COLLECTION_BENEFICIARY ?? "" } : null;
}
