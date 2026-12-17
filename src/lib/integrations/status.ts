// Demo: no integrations are connected; the UI shows them as "not connected".
export function integrationStatus() {
  return { telegram: false, click: false, payme: false };
}
export type IntegrationStatus = ReturnType<typeof integrationStatus>;
