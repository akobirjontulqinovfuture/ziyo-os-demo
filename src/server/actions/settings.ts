import { BASE_PATH } from "@/demo/base";
import { revalidatePath } from "@/demo/cache";
import { z } from "zod";
import crypto from "@/demo/crypto";
import { audit, byId, db, mutate, newId, nowIso } from "@/lib/store";
import { getContext, need } from "@/server/context";
import { guard, type Result } from "@/server/result";
import { hhmm, optionalPhone, uuid } from "@/lib/validation";
import { sendTelegram } from "@/lib/integrations/telegram";

const snap = (row: object) => ({ ...row }) as Record<string, unknown>;
const idSchema = z.string().regex(/^[a-z0-9-]{1,40}$/);

export async function saveCenter(_: unknown, form: FormData): Promise<Result<null>> {
  return guard(async () => {
    const ctx = await getContext();
    need(ctx, "settings.write");
    const f = z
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
    mutate((d) => {
      d.org.name = f.name;
      d.org.phone = f.phone ?? null;
      const s = d.settings;
      s.contact_phone = f.phone ?? null;
      s.contact_telegram = f.telegram ? f.telegram.replace(/^@?/, "@") : null;
      s.address = f.address ?? null;
      s.payment_due_day = f.dueDay;
      s.work_start = f.workStart;
      s.work_end = f.workEnd;
      s.locale = f.locale;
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
    mutate((d) => {
      d.settings.flows[k] = on;
    });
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
    const found = mutate((d) => {
      const p = byId(d.parents, id);
      if (!p) return false;
      const before = snap(p);
      p.portal_token_hash = hash;
      p.telegram_link_code = p.telegram_link_code ?? code;
      if (JSON.stringify(before) !== JSON.stringify(p)) audit(d, "parents", "update", p.id, null, before, snap(p));
      return true;
    });
    if (!found) throw new Error("not_found");
    return { url: window.location.origin + BASE_PATH + "/p/?token=" + token };
  });
}

export async function sendNotification(id: string): Promise<Result<null>> {
  return guard(async () => {
    const ctx = await getContext();
    need(ctx, "students.write");
    const nid = uuid.parse(id);
    const d0 = db();
    const n0 = byId(d0.notifications, nid);
    if (!n0) throw new Error("not_found");
    if (n0.status === "sent") throw new Error("already_sent");
    const p0 = byId(d0.parents, n0.parent_id);
    const chat = p0?.telegram_chat_id != null ? String(p0.telegram_chat_id) : null;
    if (!chat || !p0?.telegram_opt_in) throw new Error("parent_not_connected");
    const r = await sendTelegram(chat, n0.body);
    if (!r.ok) {
      mutate((d) => {
        const n = byId(d.notifications, nid);
        if (n) { n.status = "failed"; n.error = r.error; }
      });
      throw new Error(r.error === "not_configured" ? "telegram_not_configured" : "telegram_failed");
    }
    mutate((d) => {
      const n = byId(d.notifications, nid);
      if (n) { n.status = "sent"; n.sent_at = nowIso(); n.error = null; }
    });
    revalidatePath("/app", "layout");
    return null;
  });
}

export async function dismissNotification(id: string): Promise<Result<null>> {
  return guard(async () => {
    const ctx = await getContext();
    need(ctx, "students.write");
    const nid = uuid.parse(id);
    mutate((d) => {
      const n = byId(d.notifications, nid);
      if (n && n.status !== "sent") n.status = "skipped";
    });
    revalidatePath("/app", "layout");
    return null;
  });
}

/** Hides an Action Engine item until tomorrow (stored as a done task with the rule key). */
export async function snoozeAction(key: string): Promise<Result<null>> {
  return guard(async () => {
    const ctx = await getContext();
    const k = z.string().min(3).max(200).parse(key);
    mutate((d) => {
      const until = new Date(Date.now() + 20 * 3600_000).toISOString();
      const t = d.tasks.find((x) => x.rule_key === k);
      if (t) { t.snoozed_until = until; t.done_at = nowIso(); return; }
      d.tasks.push({ id: newId(d, "k"), title: k, due_at: null, assignee_id: ctx.userId, rule_key: k, snoozed_until: until, done_at: nowIso(), created_by: ctx.userId, created_at: nowIso() });
    });
    revalidatePath("/app");
    return null;
  });
}

export async function unsnoozeAction(key: string): Promise<Result<null>> {
  return guard(async () => {
    await getContext();
    const k = z.string().max(200).parse(key);
    mutate((d) => {
      d.tasks = d.tasks.filter((t) => t.rule_key !== k);
    });
    revalidatePath("/app");
    return null;
  });
}

export async function updateCourse(_: unknown, form: FormData): Promise<Result<null>> {
  return guard(async () => {
    const ctx = await getContext();
    need(ctx, "groups.write");
    const f = z
      .object({ id: idSchema, name: z.string().trim().min(2, "name").max(120, "name"), price: z.coerce.number().int().min(0).max(1_000_000_000) })
      .parse({ id: form.get("id"), name: form.get("name"), price: String(form.get("price") ?? "").replace(/D/g, "") || 0 });
    const found = mutate((d) => {
      const c = byId(d.courses, f.id);
      if (!c) return false;
      const before = snap(c);
      c.name = f.name;
      c.price = f.price;
      if (JSON.stringify(before) !== JSON.stringify(c)) audit(d, "courses", "update", c.id, null, before, snap(c));
      return true;
    });
    if (!found) throw new Error("not_found");
    revalidatePath("/app", "layout");
    return null;
  });
}

export async function setCourseActive(id: string, active: boolean): Promise<Result<null>> {
  return guard(async () => {
    const ctx = await getContext();
    need(ctx, "groups.write");
    const cid = idSchema.parse(id);
    const found = mutate((d) => {
      const c = byId(d.courses, cid);
      if (!c) return false;
      const before = snap(c);
      c.active = active;
      if (JSON.stringify(before) !== JSON.stringify(c)) audit(d, "courses", "update", c.id, null, before, snap(c));
      return true;
    });
    if (!found) throw new Error("not_found");
    revalidatePath("/app", "layout");
    return null;
  });
}

export async function deleteRoom(id: string): Promise<Result<null>> {
  return guard(async () => {
    const ctx = await getContext();
    need(ctx, "settings.write");
    const rid = idSchema.parse(id);
    const found = mutate((d) => {
      if (d.groups.filter((g) => g.room_id === rid && !g.archived).length > 0) throw new Error("in_use");
      const room = byId(d.rooms, rid);
      if (!room) return false;
      d.rooms = d.rooms.filter((r) => r.id !== rid);
      for (const g of d.groups) if (g.room_id === rid) g.room_id = null;
      for (const l of d.lessons) if (l.room_id === rid) l.room_id = null;
      return true;
    });
    if (!found) throw new Error("not_found");
    revalidatePath("/app", "layout");
    return null;
  });
}
