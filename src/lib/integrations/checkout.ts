// Demo: no payment providers are connected, so the portal shows no Click/Payme buttons.
export function checkoutLinks(_invoiceId: string, _amount: number, _returnUrl: string): { click?: string; payme?: string } {
  return {};
}
