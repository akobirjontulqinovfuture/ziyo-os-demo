// Demo: Telegram is not connected in the static demo; calls report "not_configured" like the server does without a token.
export async function sendTelegram(_chatId: string, _text: string): Promise<{ ok: true } | { ok: false; error: string }> {
  return { ok: false, error: "not_configured" };
}

export function botLink(_code: string | null | undefined): string | null {
  return null;
}
