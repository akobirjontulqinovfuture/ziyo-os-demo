import crypto from "@/demo/crypto";
import { revalidatePath } from "@/demo/cache";
import { mutate } from "@/lib/store";
import { clientIp, rateLimit } from "@/server/context";
import { guard, type Result } from "@/server/result";

/** Parent turns Telegram notifications off from the portal (token in the URL is the only credential). Port of app.portal_telegram_off. */
export async function portalTelegramOff(token: string): Promise<Result<null>> {
  return guard(async () => {
    if (!/^[A-Za-z0-9_-]{20,64}$/.test(token)) throw new Error("not_found");
    if (!(await rateLimit("portal-off:" + (await clientIp()), 20, 3600))) throw new Error("rate_limited");
    const hash = crypto.createHash("sha256").update(token).digest("hex");
    mutate((d) => {
      if (hash.length !== 64) return;
      for (const p of d.parents) if (p.portal_token_hash === hash) p.telegram_opt_in = false;
    });
    revalidatePath("/p?token=" + token);
    return null;
  });
}
