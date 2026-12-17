import { BASE_PATH } from "@/demo/base";
import { revalidatePath } from "@/demo/cache";
import { z } from "zod";
import crypto from "@/demo/crypto";
import { asUser } from "@/lib/db";
import { getContext, need } from "@/server/context";
import { guard, type Result } from "@/server/result";
import { hhmm, optionalPhone, uuid } from "@/lib/validation";
import { sendTelegram } from "@/lib/integrations/telegram";

export async function saveCenter(_: unknown, form: FormData): Promise<Result<null>> {
  return guard(async () => {
    const ctx = await getContext();
    need(ctx, "settings.write");
    const d = z
      .object({
        name: z.string().trim().min(2, "name").max(120, "name"),
        phone: optionalPhone,
        telegram: z.string().trim().max(64).regex(/^@?[A-Za-z0-9_]{0,64}$/, "telegram").optional(),
        address: z.string().trim().max(300).optional(),
        dueDay: z.coerce.number().int().min(1).max(28),
        workStart: hhmm,
        workEnd: hhmm,
        locale: z.enum(["uz", "ru", "en"]),
      })
      .refine((v) => v.workStart < v.workEnd, { message: "time", path: ["workEnd"] })
      .parse({
        name: form.get("name"), phone: form.get("phone") || undefined, telegram: form.get("telegram") || undefined, address: form.get("address") || undefined,
        dueDay: form.get("dueDay"), workStart: form.get("workStart"), workEnd: form.get("workEnd"), locale: form.get("locale") || "uz",
      });
    await asUser(ctx.userId, async (q) => {
      await q("update organizations set name = $2, phone = $3 where id = $1", [ctx.org.id, d.name, d.phone]);
      await q(
        "update organization_settings set contact_phone = $2, contact_telegram = $3, address = $4, payment_due_day = $5, work_start = $6, work_end = $7, locale = $8, updated_at = now() where org_id = $1",
        [ctx.org.id, d.phone, d.telegram ? d.telegram.replace(/^@?/, "@") : null, d.address ?? null, d.dueDay, d.workStart, d.workEnd, d.locale],
      );
    });
    revalidatePath("/app", "layout");
    return null;
  });
}

const FLOW_KEYS = ["enroll_invoice", "enroll_welcome", "monthly_invoices", "absence_notice", "debt_reminder"] as const;

export async function setFlow(key: string, on: boolean): Promise<Result<null>> {
  return guard(async () => {
    const ctx = await getContext();
    need(ctx, "settings.write");
    const k = z.enum(FLOW_KEYS).parse(key);
    await asUser(ctx.userId, (q) => q("update organization_settings set flows = jsonb_set(flows, $2, to_jsonb($3::boolean)), updated_at = now() where org_id = $1", [ctx.org.id, "{" + k + "}", on]));
    revalidatePath("/app/settings");
    return null;
  });
}

/** Creates a fresh portal link for a parent. Only the hash is stored; the link is shown once to be shared. */
export async function makePortalLink(parentId: string): Promise<Result<{ url: string }>> {
  return guard(async () => {
    const ctx = await getContext();
    need(ctx, "students.write");
    const id = uuid.parse(parentId);
    const token = crypto.randomBytes(24).toString("base64url");
    const hash = crypto.createHash("sha256").update(token).digest("hex");
    const code = crypto.randomBytes(9).toString("base64url");
    const rows = await asUser(ctx.userId, (q) =>
      q("update parents set portal_token_hash = $3, telegram_link_code = coalesce(telegram_link_code, $4) where id = $1 and org_id = $2 returning id", [id, ctx.org.id, hash, code]),
    );
    if (!rows.length) throw new Error("not_found");
    return { url: window.location.origin + BASE_PATH + "/p/?token=" + token };
  });
}

export async function sendNotification(id: string): Promise<Result<null>> {
  return guard(async () => {
    const ctx = await getContext();
    need(ctx, "students.write");
    const nid = uuid.parse(id);
    await asUser(ctx.userId, async (q) => {
      const [n] = await q<{ body: string; chat: string | null; opt: boolean; status: string }>(
        "select n.body, p.telegram_chat_id::text as chat, p.telegram_opt_in as opt, n.status from notifications n left join parents p on p.id = n.parent_id where n.id = $1 and n.org_id = $2 for update of n",
        [nid, ctx.org.id],
      );
      if (!n) throw new Error("not_found");
      if (n.status === "sent") throw new Error("already_sent");
      if (!n.chat || !n.opt) throw new Error("parent_not_connected");
      const r = await sendTelegram(n.chat, n.body);
      if (!r.ok) {
        await q("update notifications set status = 'failed', error = $3 where id = $1 and org_id = $2", [nid, ctx.org.id, r.error]);
        throw new Error(r.error === "not_configured" ? "telegram_not_configured" : "telegram_failed");
      }
      await q("update notifications set status = 'sent', sent_at = now(), error = null where id = $1 and org_id = $2", [nid, ctx.org.id]);
    });
    revalidatePath("/app", "layout");
    return null;
  });
}

export async function dismissNotification(id: string): Promise<Result<null>> {
  return guard(async () => {
    const ctx = await getContext();
    need(ctx, "students.write");
    await asUser(ctx.userId, (q) => q("update notifications set status = 'skipped' where id = $1 and org_id = $2 and status <> 'sent'", [uuid.parse(id), ctx.org.id]));
    revalidatePath("/app", "layout");
    return null;
  });
}

/** Hides an Action Engine item until tomorrow (stored as a done task with the rule key). */
export async function snoozeAction(key: string): Promise<Result<null>> {
  return guard(async () => {
    const ctx = await getContext();
    const k = z.string().min(3).max(200).parse(key);
    await asUser(ctx.userId, (q) =>
      q(
        `insert into tasks (org_id, title, rule_key, snoozed_until, done_at, created_by, assignee_id)
         values ($1, $2, $2, now() + interval '20 hours', now(), $3, $3)
         on conflict (org_id, rule_key) where rule_key is not null do update set snoozed_until = excluded.snoozed_until, done_at = now()`,
        [ctx.org.id, k, ctx.userId],
      ),
    );
    revalidatePath("/app");
    return null;
  });
}

export async function unsnoozeAction(key: string): Promise<Result<null>> {
  return guard(async () => {
    const ctx = await getContext();
    await asUser(ctx.userId, (q) => q("delete from tasks where org_id = $1 and rule_key = $2", [ctx.org.id, z.string().max(200).parse(key)]));
    revalidatePath("/app");
    return null;
  });
}

export async function updateCourse(_: unknown, form: FormData): Promise<Result<null>> {
  return guard(async () => {
    const ctx = await getContext();
    need(ctx, "groups.write");
    const d = z
      .object({ id: z.string().uuid(), name: z.string().trim().min(2, "name").max(120, "name"), price: z.coerce.number().int().min(0).max(1_000_000_000) })
      .parse({ id: form.get("id"), name: form.get("name"), price: String(form.get("price") ?? "").replace(/D/g, "") || 0 });
    const rows = await asUser(ctx.userId, (q) => q("update courses set name = $3, price = $4 where id = $1 and org_id = $2 returning id", [d.id, ctx.org.id, d.name, d.price]));
    if (!rows.length) throw new Error("not_found");
    revalidatePath("/app", "layout");
    return null;
  });
}

export async function setCourseActive(id: string, active: boolean): Promise<Result<null>> {
  return guard(async () => {
    const ctx = await getContext();
    need(ctx, "groups.write");
    const rows = await asUser(ctx.userId, (q) => q("update courses set active = $3 where id = $1 and org_id = $2 returning id", [z.string().uuid().parse(id), ctx.org.id, active]));
    if (!rows.length) throw new Error("not_found");
    revalidatePath("/app", "layout");
    return null;
  });
}

export async function deleteRoom(id: string): Promise<Result<null>> {
  return guard(async () => {
    const ctx = await getContext();
    need(ctx, "settings.write");
    const rows = await asUser(ctx.userId, async (q) => {
      const [used] = await q<{ n: number }>("select count(*)::int as n from groups where room_id = $1 and not archived", [z.string().uuid().parse(id)]);
      if (used.n > 0) throw new Error("in_use");
      return q("delete from rooms where id = $1 and org_id = $2 returning id", [id, ctx.org.id]);
    });
    if (!rows.length) throw new Error("not_found");
    revalidatePath("/app", "layout");
    return null;
  });
}
