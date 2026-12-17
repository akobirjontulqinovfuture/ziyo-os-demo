/**
 * Demo centre generator. Used by scripts/db/seed-demo.ts and the nightly demo reset.
 * Self-contained on purpose (no "@/" imports) so Node can run it directly with type stripping.
 * Only ever touches organizations flagged is_demo = true.
 */
export type SeedQ = <T = Record<string, unknown>>(sql: string, params?: unknown[]) => Promise<T[]>;

const DAY = 86_400_000;
function tashkentToday(): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Tashkent", year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date());
}
function addDays(iso: string, n: number) { return new Date(Date.parse(iso + "T00:00:00Z") + n * DAY).toISOString().slice(0, 10); }
export function isoDow(iso: string) { const d = new Date(iso + "T00:00:00Z").getUTCDay(); return d === 0 ? 7 : d; }
function monthStart(iso: string) { return iso.slice(0, 8) + "01"; }
function addMonths(iso: string, n: number) { const d = new Date(iso + "T00:00:00Z"); d.setUTCMonth(d.getUTCMonth() + n); return d.toISOString().slice(0, 10); }
function rng(seed: number) { return () => { seed |= 0; seed = (seed + 0x6d2b79f5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
const ts = (date: string, hhmm: string) => date + "T" + hhmm + ":00+05:00";

const FIRST_M = ["Abdulloh", "Jahongir", "Sardor", "Bekzod", "Ozodbek", "Javohir", "Doniyor", "Shohruh", "Asadbek", "Islom", "Muhammadali", "Behruz", "Firdavs", "Diyorbek", "Ulug‘bek", "Otabek", "Samandar", "Azizbek", "Temur", "Mirjalol", "Akmal", "Jamshid", "Sanjar", "Nodirbek", "Ibrohim", "Xurshid", "Bobur", "Alisher", "Elyor", "Komil"];
const FIRST_F = ["Madina", "Sevara", "Dilnoza", "Zarina", "Mohinur", "Shahzoda", "Nilufar", "Malika", "Sabina", "Gulnoza", "Kamola", "Mubina", "Rayhona", "Farangiz", "Iroda", "Nigora", "Laylo", "Durdona", "Munisa", "Oydin", "Shaxnoza", "Charos", "Feruza", "Robiya", "Hilola", "Maftuna", "Yulduz", "Ziyoda", "Sitora", "Barno"];
const LAST = ["Karimov", "Rahimov", "Toshmatov", "Yusupov", "Ergashev", "Abdullayev", "Xolmatov", "Nazarov", "Saidov", "Qodirov", "Mirzayev", "Sobirov", "Ismoilov", "Raximov", "Tursunov", "Normatov", "Aliyev", "Hasanov", "Jo‘rayev", "Usmonov", "Bakirov", "Murodov", "Sultonov", "Rustamov"];
const PARENT_M = ["Anvar", "Baxtiyor", "Rustam", "Shavkat", "Farxod", "Ilhom", "Murod", "Zafar", "Odil", "Sherzod", "Bahodir", "Ravshan"];
const PARENT_F = ["Gulchehra", "Dilfuza", "Nodira", "Mavluda", "Zulfiya", "Shoira", "Muqaddas", "Feruza", "Saodat", "Lola"];

function phone(r: () => number) {
  const ops = ["90", "91", "93", "94", "95", "97", "98", "99", "33", "88"];
  let n = "";
  for (let i = 0; i < 7; i++) n += Math.floor(r() * 10);
  return "+998" + ops[Math.floor(r() * ops.length)] + n;
}
const fem = (last: string) => (last.endsWith("ov") || last.endsWith("ev") ? last + "a" : last);

/** Deletes every demo organization and all its rows, in an order that satisfies restrictive FKs. */
export async function resetDemo(q: SeedQ) {
  const orgs = await q<{ id: string }>("select id from organizations where is_demo");
  for (const { id } of orgs) {
    await q("delete from payments where org_id = $1", [id]);
    await q("delete from memberships where org_id = $1", [id]);
    await q("delete from groups where org_id = $1", [id]);
    await q("delete from organizations where id = $1 and is_demo", [id]);
  }
  return orgs.length;
}

/** Builds a lively, realistic demo centre for the given (already existing) demo user. Returns the org id. */
export async function seedDemo(q: SeedQ, userId: string): Promise<string> {
  const r = rng(20261217);
  const pick = <T,>(a: readonly T[]) => a[Math.floor(r() * a.length)];
  const today = tashkentToday();
  const nowMin = (() => { const p = new Intl.DateTimeFormat("en-GB", { timeZone: "Asia/Tashkent", hour: "2-digit", minute: "2-digit", hour12: false }).format(new Date()).split(":"); return Number(p[0]) * 60 + Number(p[1]); })();

  // Organisation via the same function real sign-ups use (creates settings, branch, roles, director membership).
  await q("select set_config('request.jwt.claims', $1, true)", [JSON.stringify({ sub: userId, role: "authenticated" })]);
  const [{ id: org }] = await q<{ id: string }>("select app.create_organization($1, $2) as id", ["Nur Akademiyasi", "+998712005040"]);
  await q("update organizations set is_demo = true, onboarding_step = 5 where id = $1", [org]);
  await q("update organization_settings set address = $2, contact_telegram = $3 where org_id = $1", [org, "Toshkent sh., Chilonzor tumani, Bunyodkor ko‘chasi 7", "nur_akademiya"]);
  const [{ id: branch }] = await q<{ id: string }>("select id from branches where org_id = $1 limit 1", [org]);

  const courses: Record<string, { id: string; price: number }> = {};
  for (const [key, name, price] of [["ielts", "IELTS", 650_000], ["eng", "Ingliz tili", 450_000], ["math", "Matematika", 400_000], ["py", "Python dasturlash", 550_000], ["rus", "Rus tili", 380_000]] as const) {
    const [c] = await q<{ id: string }>("insert into courses (org_id, name, price) values ($1, $2, $3) returning id", [org, name, price]);
    courses[key] = { id: c.id, price };
  }
  const teachers: Record<string, string> = {};
  for (const [key, name, type, value] of [["aziza", "Aziza Karimova", "percent", 40], ["jasur", "Jasur Rahimov", "fixed", 4_500_000], ["dilnoza", "Dilnoza Ergasheva", "per_lesson", 60_000], ["sardor", "Sardor Yo‘ldoshev", "percent", 45], ["malika", "Malika Xolmatova", "fixed", 3_000_000], ["jurabek", "Jurabek Xushvaqtov", "percent", 40]] as const) {
    const [t] = await q<{ id: string }>("insert into teachers (org_id, branch_id, full_name, phone, salary_type, salary_value) values ($1, $2, $3, $4, $5, $6) returning id", [org, branch, name, phone(r), type, value]);
    teachers[key] = t.id;
  }
  const rooms: Record<string, string> = {};
  for (const [key, name, cap] of [["r1", "1-xona", 12], ["r2", "2-xona", 14], ["r3", "3-xona", 16], ["lab", "Kompyuter xonasi", 10]] as const) {
    const [x] = await q<{ id: string }>("insert into rooms (org_id, branch_id, name, capacity) values ($1, $2, $3, $4) returning id", [org, branch, name, cap]);
    rooms[key] = x.id;
  }
  const odd = [1, 3, 5], even = [2, 4, 6];
  const groupDefs = [
    { key: "ielts1", name: "IELTS 1", course: "ielts", teacher: "aziza", room: "r1", days: odd, time: "09:00", dur: 90, cap: 12, size: 11, start: addMonths(today, -3) },
    { key: "ielts2", name: "IELTS 2", course: "ielts", teacher: "aziza", room: "r1", days: even, time: "14:00", dur: 90, cap: 12, size: 9, start: addMonths(today, -2) },
    { key: "beg", name: "Beginner A1", course: "eng", teacher: "jasur", room: "r2", days: odd, time: "15:00", dur: 90, cap: 14, size: 12, start: addMonths(today, -3) },
    { key: "kids", name: "Kids English", course: "eng", teacher: "jasur", room: "r2", days: even, time: "10:00", dur: 60, cap: 10, size: 8, start: addMonths(today, -2) },
    { key: "math", name: "Matematika 9-sinf", course: "math", teacher: "dilnoza", room: "r3", days: even, time: "16:00", dur: 90, cap: 15, size: 13, start: addMonths(today, -3) },
    { key: "py", name: "Python asoslari", course: "py", teacher: "sardor", room: "lab", days: odd, time: "17:00", dur: 120, cap: 10, size: 7, start: addMonths(today, -1) },
    { key: "rus", name: "Rus tili", course: "rus", teacher: "malika", room: "r3", days: odd, time: "11:00", dur: 90, cap: 12, size: 6, start: addMonths(today, -2) },
    { key: "engb1", name: "English B1", course: "eng", teacher: "jurabek", room: "r2", days: odd, time: "12:30", dur: 90, cap: 14, size: 10, start: addMonths(today, -2) },
    { key: "speak", name: "Speaking Club", course: "eng", teacher: "jurabek", room: "r1", days: even, time: "17:00", dur: 60, cap: 12, size: 8, start: addMonths(today, -1) },
  ];
  const groups: Record<string, { id: string; def: (typeof groupDefs)[number] }> = {};
  for (const g of groupDefs) {
    const [row] = await q<{ id: string }>(
      "insert into groups (org_id, branch_id, course_id, teacher_id, room_id, name, capacity, days, start_time, duration_min, start_date) values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11) returning id",
      [org, branch, courses[g.course].id, teachers[g.teacher], rooms[g.room], g.name, g.cap, g.days, g.time, g.dur, g.start],
    );
    groups[g.key] = { id: row.id, def: g };
  }
  // Lessons: last 8 weeks of history + 4 weeks ahead.
  const from = addDays(today, -56), to = addDays(today, 28);
  await q(
    "insert into lessons (org_id, group_id, teacher_id, room_id, origin_date, date, start_time, duration_min) select g.org_id, g.id, g.teacher_id, g.room_id, d::date, d::date, g.start_time, g.duration_min from groups g cross join generate_series($2::date, $3::date, interval '1 day') d where g.org_id = $1 and d::date >= g.start_date and extract(isodow from d)::smallint = any (g.days) on conflict do nothing",
    [org, from, to],
  );

  // Students, parents, enrolments.
  type S = { id: string; parent: string; groups: string[]; start: string; discount: number; payer: "good" | "partial" | "late" | "risk" };
  const students: S[] = [];
  const usedNames = new Set<string>();
  const extra = ["ielts2", "math", "py", "rus", "kids", "beg"]; // second-group students
  let idx = 0;
  for (const g of groupDefs) {
    for (let i = 0; i < g.size; i++) {
      idx++;
      if (i === g.size - 1 && extra.length && g.key !== "py") {
        // reuse an earlier student for a second group
        const other = students[Math.floor(r() * students.length)];
        if (other && !other.groups.includes(g.key)) { other.groups.push(g.key); continue; }
      }
      const female = r() < 0.5;
      let first: string, last: string, full: string;
      do { first = female ? pick(FIRST_F) : pick(FIRST_M); last = pick(LAST); full = first + " " + (female ? fem(last) : last); } while (usedNames.has(full));
      usedNames.add(full);
      const momOrDad = r() < 0.55;
      const sibling = idx % 17 === 0 && students.length > 3 ? students[students.length - 2] : null;
      let parentId: string;
      if (sibling) parentId = sibling.parent;
      else {
        const pName = momOrDad ? pick(PARENT_F) + " " + fem(last) : pick(PARENT_M) + " " + last;
        const [p] = await q<{ id: string }>("insert into parents (org_id, full_name, phone) values ($1, $2, $3) on conflict (org_id, phone) do update set full_name = excluded.full_name returning id", [org, pName, phone(r)]);
        parentId = p.id;
      }
      const startOffset = Math.floor(r() * 20);
      const start = addDays(g.start, r() < 0.7 ? 0 : startOffset + 7);
      const roll = r();
      const payer: S["payer"] = roll < 0.72 ? "good" : roll < 0.84 ? "partial" : roll < 0.95 ? "late" : "risk";
      const discount = r() < 0.1 ? pick([10, 15, 20]) : 0;
      const [s] = await q<{ id: string }>(
        "insert into students (org_id, branch_id, parent_id, full_name, phone, source, created_at) values ($1, $2, $3, $4, $5, $6, $7) returning id",
        [org, branch, parentId, full, r() < 0.8 ? phone(r) : null, pick(["instagram", "telegram", "friend", "friend", "banner", "walkin"]), ts(addDays(start, -2), "12:00")],
      );
      students.push({ id: s.id, parent: parentId, groups: [g.key], start: start > today ? today : start, discount, payer });
    }
  }
  const risky = students.filter((s) => s.payer === "risk").slice(0, 3);
  while (risky.length < 3) { const s = students[risky.length * 7 + 3]; s.payer = "risk"; risky.push(s); }

  // Enrolments + monthly invoices + payments.
  const dueDay = 5;
  const payments: { student: string; amount: number; at: string; method: string; note: string | null }[] = [];
  for (const s of students) {
    let owedToDate = 0, paidSoFar = 0;
    for (const gk of s.groups) {
      const g = groups[gk];
      const start = s.groups[0] === gk ? s.start : (g.def.start > s.start ? g.def.start : s.start);
      const [e] = await q<{ id: string }>("insert into enrollments (org_id, student_id, group_id, start_date, discount_percent, created_at) values ($1,$2,$3,$4,$5,$6) returning id", [org, s.id, g.id, start, s.discount, ts(start, "10:00")]);
      const price = courses[g.def.course].price;
      for (let m = monthStart(start); m <= monthStart(today); m = addMonths(m, 1)) {
        let amount = price;
        if (m === monthStart(start) && start > m) {
          const daysIn = new Date(Date.parse(addMonths(m, 1) + "T00:00:00Z") - DAY).getUTCDate();
          const left = daysIn - Number(start.slice(8, 10)) + 1;
          amount = Math.max(1000, Math.floor((price * left) / daysIn / 1000) * 1000);
        }
        const discount = Math.min(amount, Math.ceil(Math.floor((amount * s.discount) / 100) / 1000) * 1000);
        const due = m === monthStart(start) ? start : m.slice(0, 8) + String(dueDay).padStart(2, "0");
        await q("insert into invoices (org_id, student_id, enrollment_id, period, amount, discount, due_date, created_at) values ($1,$2,$3,$4,$5,$6,$7,$8)", [org, s.id, e.id, m, amount, discount, due, ts(m < start ? start : m, "08:00")]);
        const net = amount - discount;
        const isCurrent = m === monthStart(today);
        owedToDate += net;
        // Payment behaviour
        let pay = net;
        if (isCurrent) pay = s.payer === "good" ? net : s.payer === "partial" ? Math.floor(net / 2 / 1000) * 1000 : 0;
        else if (s.payer === "late" && addMonths(m, 1) === monthStart(today)) pay = Math.floor(net / 2 / 1000) * 1000;
        if (pay > 0) {
          const day = isCurrent ? (due > today ? today : due) : due;
          const payDate = addDays(day < start ? start : day, Math.floor(r() * 4));
          const at = payDate > today ? today : payDate;
          const method = pick(["cash", "cash", "cash", "card", "transfer"]);
          if (r() < 0.15 && pay >= 200_000) {
            const half = Math.floor(pay / 2 / 1000) * 1000;
            payments.push({ student: s.id, amount: half, at, method, note: null });
            payments.push({ student: s.id, amount: pay - half, at: addDays(at, 6) > today ? today : addDays(at, 6), method, note: "Qolgan qismi" });
          } else payments.push({ student: s.id, amount: pay, at, method, note: null });
          paidSoFar += pay;
        }
      }
    }
    void owedToDate; void paidSoFar;
  }
  payments.sort((a, b) => a.at.localeCompare(b.at));
  for (const [i, p] of payments.entries()) {
    const hh = String(9 + (i % 9)).padStart(2, "0") + ":" + String((i * 7) % 60).padStart(2, "0");
    await q("insert into payments (org_id, student_id, amount, method, paid_at, received_by, note, idempotency_key) values ($1,$2,$3,$4,$5,$6,$7,$8)", [org, p.student, p.amount, p.method, ts(p.at, hh), userId, p.note, "seed-" + i + "-" + p.student.slice(0, 8)]);
  }
  // One voided payment, so the history shows how corrections look.
  await q("update payments set status = 'void', void_reason = 'Noto‘g‘ri o‘quvchiga yozilgan', voided_by = $2, voided_at = paid_at + interval '5 minutes' where id = (select id from payments where org_id = $1 order by paid_at desc offset 20 limit 1)", [org, userId]);
  const [{ id: wrongStudent }] = await q<{ id: string }>("select student_id as id from payments where org_id = $1 and status = 'void'", [org]);
  void wrongStudent;

  // Attendance for past lessons (yesterday's Python lesson and today's lessons are left for the user to mark).
  const lessons = await q<{ id: string; group_id: string; date: string; start_time: string; duration_min: number }>(
    "select id, group_id, to_char(date, 'YYYY-MM-DD') as date, to_char(start_time, 'HH24:MI') as start_time, duration_min from lessons where org_id = $1 and date <= $2 order by date",
    [org, today],
  );
  const groupByKey = Object.fromEntries(Object.entries(groups).map(([k, v]) => [v.id, k]));
  const yesterdayLessons = lessons.filter((l) => l.date === addDays(today, -1) || l.date === addDays(today, -2));
  const skip = new Set<string>();
  const unmarked = yesterdayLessons.find((l) => groupByKey[l.group_id] === "py") ?? yesterdayLessons[0];
  if (unmarked) skip.add(unmarked.id);
  const rows: { lesson: string; student: string; status: string; grade: number | null; comment: string | null; at: string }[] = [];
  for (const l of lessons) {
    if (skip.has(l.id)) continue;
    const [h, mi] = l.start_time.split(":").map(Number);
    if (l.date === today) {
      // lessons that already ended today are marked except the most recent one
      if (h * 60 + mi + l.duration_min > nowMin - 30) continue;
    }
    const gk = groupByKey[l.group_id];
    for (const s of students.filter((x) => x.groups.includes(gk) && x.start <= l.date)) {
      const recent = Date.parse(l.date) > Date.parse(today) - 30 * DAY;
      let status = "present";
      const x = r();
      if (s.payer === "risk" && recent) status = x < 0.45 ? "absent" : x < 0.55 ? "late" : "present";
      else status = x < 0.84 ? "present" : x < 0.91 ? "late" : x < 0.96 ? "absent" : "excused";
      const grade = status !== "absent" && status !== "excused" && r() < 0.4 ? pick([3, 4, 4, 5, 5, 5]) : null;
      const comment = grade === 5 && r() < 0.25 ? pick(["Uy vazifasini a’lo bajardi", "Darsda faol qatnashdi", "Yaxshi natija, shunday davom eting"]) : grade === 3 && r() < 0.5 ? "Uy vazifasiga ko‘proq vaqt ajratish kerak" : null;
      rows.push({ lesson: l.id, student: s.id, status, grade, comment, at: ts(l.date, String(Math.min(23, h + 1)).padStart(2, "0") + ":" + String(mi).padStart(2, "0")) });
    }
  }
  for (let i = 0; i < rows.length; i += 500) {
    const chunk = rows.slice(i, i + 500);
    await q(
      "insert into attendance (org_id, lesson_id, student_id, status, grade, comment, marked_by, marked_at) select $1, l, s, st::app.attendance_status, g, c, $2, at from unnest($3::uuid[], $4::uuid[], $5::text[], $6::smallint[], $7::text[], $8::timestamptz[]) as t(l, s, st, g, c, at)",
      [org, userId, chunk.map((x) => x.lesson), chunk.map((x) => x.student), chunk.map((x) => x.status), chunk.map((x) => x.grade), chunk.map((x) => x.comment), chunk.map((x) => x.at)],
    );
  }

  // A schedule clash next week: Kids English moved into room 1 while IELTS 2 is there.
  const [clash] = await q<{ id: string }>(
    "select l.id from lessons l join groups g on g.id = l.group_id where g.id = $1 and l.date > $2 order by l.date offset 2 limit 1",
    [groups.kids.id, today],
  );
  if (clash) {
    const [ielts2] = await q<{ date: string }>("select to_char(date, 'YYYY-MM-DD') as date from lessons where group_id = $1 and date > $2 order by date offset 1 limit 1", [groups.ielts2.id, today]);
    if (ielts2) await q("update lessons set date = $2, start_time = '14:30', room_id = $3, note = 'Ota-onalar so‘rovi bilan ko‘chirildi' where id = $1", [clash.id, ielts2.date, rooms.r1]);
  }
  // One cancelled lesson (holiday-style) in the past week.
  await q("update lessons set status = 'cancelled', note = 'Ustoz kasal' where id = (select id from lessons where group_id = $1 and date < $2 and not exists (select 1 from attendance a where a.lesson_id = lessons.id) order by date desc limit 1)", [groups.rus.id, addDays(today, -7)]);

  // Leads pipeline.
  const leadDefs: [string, string, string, string, number, number | null, string | null][] = [
    // name, course, source, stage, created days ago, next contact (days from now), lost reason
    ["Asilbek Normatov", "math", "instagram", "new", 2, null, null],
    ["Sabrina Aliyeva", "py", "telegram", "new", 3, null, null],
    ["Mirzo Hasanov", "ielts", "instagram", "new", 0, null, null],
    ["Komila Usmonova", "eng", "friend", "new", 0, 0.1, null],
    ["Javlon Saidov", "math", "banner", "contacted", 4, -0.2, null],
    ["Nozima Rustamova", "py", "instagram", "contacted", 5, 1, null],
    ["Ilyos Bakirov", "rus", "walkin", "contacted", 6, 2, null],
    ["Shoxista Murodova", "ielts", "telegram", "contacted", 2, 0.3, null],
    ["Davron Sultonov", "math", "friend", "trial", 7, 1, null],
    ["Lobar Tursunova", "eng", "instagram", "trial", 6, 3, null],
    ["Umid Qodirov", "py", "telegram", "trial", 8, 2, null],
    ["Muxlisa Ismoilova", "eng", "friend", "lost", 20, null, "Narx qimmatlik qildi"],
    ["Aziz Jo‘rayev", "ielts", "banner", "lost", 25, null, "Vaqti to‘g‘ri kelmadi"],
  ];
  let pos = 0;
  for (const [name, course, source, stage, ago, next, lost] of leadDefs) {
    pos += 1;
    const created = new Date(Date.now() - ago * DAY - 3 * 3_600_000).toISOString();
    await q(
      "insert into leads (org_id, full_name, phone, course_id, source, stage, position, next_contact_at, last_contact_at, lost_reason, created_at, updated_at) values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$11)",
      [org, name, phone(r), courses[course].id, source, stage, pos, next === null ? null : new Date(Date.now() + next * DAY).toISOString(), stage === "new" ? null : new Date(Date.now() - (ago / 2) * DAY).toISOString(), lost, created],
    );
  }
  // Leads that became students (stage won) — link to three recent students.
  for (const s of students.slice(-3)) {
    const [st] = await q<{ full_name: string; phone: string | null; created_at: string }>("select full_name, phone, created_at from students where id = $1", [s.id]);
    await q("insert into leads (org_id, full_name, phone, course_id, source, stage, position, student_id, created_at, updated_at) values ($1,$2,$3,$4,'instagram','won',$5,$6,$7,$7)", [org, st.full_name, st.phone ?? phone(r), courses[groups[s.groups[0]].def.course].id, ++pos, s.id, st.created_at]);
  }

  // Expenses for each month and last month's payroll.
  for (let m = monthStart(addMonths(today, -3)); m <= monthStart(today); m = addMonths(m, 1)) {
    const last = m === monthStart(today);
    const list: [string, number, string, string][] = [
      ["rent", 7_000_000, m.slice(0, 8) + "03", "Bino ijarasi"],
      ["utilities", 850_000 + Math.floor(r() * 30) * 10_000, m.slice(0, 8) + "10", "Elektr, gaz, internet"],
      ["marketing", 1_200_000 + Math.floor(r() * 6) * 100_000, m.slice(0, 8) + "12", "Instagram reklama"],
    ];
    if (r() < 0.6) list.push(["supplies", 300_000 + Math.floor(r() * 10) * 50_000, m.slice(0, 8) + "15", "Kitoblar va markerlar"]);
    for (const [cat, amount, day, note] of list) {
      if (last && day > today) continue;
      await q("insert into expenses (org_id, branch_id, category, amount, spent_on, note, created_by) values ($1,$2,$3,$4,$5,$6,$7)", [org, branch, cat, amount, day, note, userId]);
    }
  }
  const prev = monthStart(addMonths(today, -1));
  const payroll: [string, number][] = [["aziza", 3_900_000], ["jasur", 4_500_000], ["dilnoza", 3_120_000], ["sardor", 1_700_000], ["malika", 3_000_000]];
  for (const [t, amount] of payroll) {
    const [e] = await q<{ id: string }>("insert into expenses (org_id, branch_id, category, amount, spent_on, note, created_by) values ($1,$2,'salary',$3,$4,$5,$6) returning id", [org, branch, amount, addMonths(prev, 1).slice(0, 8) + "02", "Ish haqi: " + prev.slice(0, 7), userId]);
    await q("insert into payroll (org_id, teacher_id, period, amount, basis, paid_at, expense_id) values ($1,$2,$3,$4,$5,$6,$7)", [org, teachers[t], prev, amount, JSON.stringify({ note: "demo" }), ts(addMonths(prev, 1).slice(0, 8) + "02", "12:00"), e.id]);
  }

  // Two welcome drafts waiting for confirmation.
  for (const s of students.slice(-2)) {
    const [st] = await q<{ full_name: string }>("select full_name from students where id = $1", [s.id]);
    await q("insert into notifications (org_id, kind, parent_id, student_id, body, created_by) values ($1,'welcome',$2,$3,$4,$5)", [org, s.parent, s.id, "Assalomu alaykum! " + st.full_name + " Nur Akademiyasida «" + groups[s.groups[0]].def.name + "» guruhiga qabul qilindi. Darslar jadvali va to‘lovlarni ota-ona portalida ko‘rishingiz mumkin.", userId]);
  }

  // Make the history timeline match the story instead of "everything happened just now".
  await q("update audit_logs a set created_at = p.paid_at from payments p where a.org_id = $1 and a.entity = 'payments' and a.entity_id = p.id and a.action = 'insert'", [org]);
  await q("update audit_logs a set created_at = p.voided_at from payments p where a.org_id = $1 and a.entity = 'payments' and a.entity_id = p.id and a.action = 'update'", [org]);
  await q("update audit_logs a set created_at = i.created_at from invoices i where a.org_id = $1 and a.entity = 'invoices' and a.entity_id = i.id", [org]);
  await q("update audit_logs a set created_at = e.created_at from enrollments e where a.org_id = $1 and a.entity = 'enrollments' and a.entity_id = e.id", [org]);
  await q("update audit_logs a set created_at = s.created_at from students s where a.org_id = $1 and a.entity = 'students' and a.entity_id = s.id", [org]);
  await q("update audit_logs a set created_at = t.marked_at from attendance t where a.org_id = $1 and a.entity = 'attendance' and a.entity_id = t.id", [org]);
  return org;
}
