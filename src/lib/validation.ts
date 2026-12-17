import { z } from "zod";

// No runtime code generation: keeps zod working under our CSP (script-src without 'unsafe-eval').
z.config({ jitless: true });
import { parseUZS } from "./money";

/** Normalises Uzbek numbers to +998XXXXXXXXX. Accepts "90 123 45 67", "+998 (90) 123-45-67", "998901234567". */
export function normalizePhone(input: string): string | null {
  const digits = input.replace(/\D/g, "");
  let local: string;
  if (digits.length === 12 && digits.startsWith("998")) local = digits.slice(3);
  else if (digits.length === 9) local = digits;
  else return null;
  if (!/^(33|50|55|61|62|65|66|67|69|70|71|72|73|74|75|76|77|78|79|88|90|91|93|94|95|97|98|99|20)\d{7}$/.test(local)) return null;
  return "+998" + local;
}

export function formatPhone(p: string | null | undefined): string {
  if (!p) return "";
  const m = /^\+998(\d{2})(\d{3})(\d{2})(\d{2})$/.exec(p);
  return m ? "+998 " + m[1] + " " + m[2] + " " + m[3] + " " + m[4] : p;
}

export const phone = z.string().trim().transform((v, ctx) => {
  const n = normalizePhone(v);
  if (!n) {
    ctx.addIssue({ code: "custom", message: "phone" });
    return z.NEVER;
  }
  return n;
});
export const optionalPhone = z
  .string()
  .trim()
  .optional()
  .transform((v, ctx) => {
    if (!v) return null;
    const n = normalizePhone(v);
    if (!n) {
      ctx.addIssue({ code: "custom", message: "phone" });
      return z.NEVER;
    }
    return n;
  });

export const money = z.union([z.string(), z.number()]).transform((v, ctx) => {
  const n = parseUZS(v);
  if (n === null) {
    ctx.addIssue({ code: "custom", message: "money" });
    return z.NEVER;
  }
  return n;
});
export const positiveMoney = money.refine((n) => n > 0 && n <= 1_000_000_000, { message: "money" });

export const uuid = z.string().regex(/^[a-z0-9-]{1,40}$/);
export const optionalUuid = z.preprocess((v) => (v === "" || v == null ? null : v), z.string().regex(/^[a-z0-9-]{1,40}$/).nullable());
export const name = z.string().trim().min(2, "name").max(120, "name");
export const isoDate = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "date");
export const hhmm = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/, "time");

export const studentCreate = z.object({
  fullName: name,
  phone: optionalPhone,
  groupId: optionalUuid,
  parentPhone: optionalPhone,
  parentName: z.string().trim().max(120).optional(),
});

export const paymentCreate = z.object({
  studentId: uuid,
  amount: positiveMoney,
  method: z.enum(["cash", "card", "transfer"]),
  note: z.string().trim().max(500).optional(),
  idempotencyKey: z.string().min(8).max(100),
});

export const groupCreate = z.object({
  name: z.string().trim().min(1, "name").max(120),
  courseId: uuid,
  teacherId: optionalUuid,
  roomId: optionalUuid,
  days: z.array(z.coerce.number().int().min(1).max(7)).min(1, "days").max(7),
  startTime: hhmm,
  durationMin: z.coerce.number().int().min(15).max(360),
  capacity: z.coerce.number().int().min(1).max(500),
  startDate: isoDate,
});

export const leadCreate = z.object({
  fullName: name,
  phone,
  courseId: optionalUuid,
  source: z.string().trim().max(60).optional(),
  note: z.string().trim().max(2000).optional(),
});

export const expenseCreate = z.object({
  category: z.enum(["rent", "salary", "utilities", "marketing", "supplies", "other"]),
  amount: positiveMoney,
  spentOn: isoDate,
  note: z.string().trim().max(500).optional(),
});

export const attendanceMark = z.object({
  lessonId: uuid,
  marks: z
    .array(
      z.object({
        studentId: uuid,
        status: z.enum(["present", "absent", "late", "excused"]),
        grade: z.coerce.number().int().min(1).max(5).nullable().optional(),
        comment: z.string().trim().max(500).nullable().optional(),
      }),
    )
    .min(1)
    .max(200),
});
