// Deterministic test centre: the real Westminster and Mirzo Ulug‘bek rosters under one teacher (Jurabek Xushvaqtov).
// Generated in the browser from the name list below (no data files), so the download stays tiny.
import type { DB, Attendance, Payment, Student } from "./store";

const DAY = 86_400_000;
const today0 = () => new Date(Date.now() + 5 * 3600_000).toISOString().slice(0, 10);
const addDays = (iso: string, n: number) => new Date(Date.parse(iso + "T00:00:00Z") + n * DAY).toISOString().slice(0, 10);
const isoDow = (iso: string) => { const d = new Date(iso + "T00:00:00Z").getUTCDay(); return d === 0 ? 7 : d; };
const monthStart = (iso: string) => iso.slice(0, 8) + "01";
const addMonths = (iso: string, n: number) => { const d = new Date(iso + "T00:00:00Z"); d.setUTCMonth(d.getUTCMonth() + n); return d.toISOString().slice(0, 10); };
function rng(seed: number) { return () => { seed |= 0; seed = (seed + 0x6d2b79f5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
/** Tashkent wall-clock instant, never later than five minutes ago. */
const ts = (date: string, hhmm: string) => { const v = date + "T" + hhmm + ":00+05:00"; const cap = Date.now() - 5 * 60_000; return Date.parse(v) > cap ? new Date(cap).toISOString() : new Date(Date.parse(v)).toISOString(); };

export const ROSTER: { key: string; name: string; students: string[] }[] = [
  { key: "w1", name: "Westminster — 1-guruh", students: ["Ravshanova E’zoza", "Rustamov Miralixon", "Aliqulova Samira", "Sa’dullayev Javohir", "Farhodov Karimbek", "Nurqulov Davlat", "Akbarov Afzalbek", "Olimjonov Humoyun", "Ortikov Amirbek", "Asqaraliyev Nurmuhammad", "Hamzayev Saidakmal", "Ashurov Fozilbek", "To‘lqinova Odinaxon", "Narzullayev Humoyun", "Mustafoqulova Mahliyo", "Inoqov Diyorbek", "Abdurazzoqova Fotima", "Kamoliddinov Mustafo", "Solikova Afruza"] },
  { key: "w2", name: "Westminster — 2-guruh", students: ["Shavkatova Gulasal", "Abdurazzoqova Zuhra", "Zokirova Farzona", "Shuhratov Muslimbek", "To‘ramurodov Zuxriddin", "Bahromov Javohir", "Farxodov Islom", "Rajabova Afruza", "Begimjonova Mohlaroyim", "Mahmudova Sevara", "Soipov Rasul", "Muhiddinov Muhammadrizo", "Yolkinov Temurmalik", "Ziyodullayev Abdulazizbek", "Jovliddinov Davlatbek", "Ergashev Azizbek", "Karshiyeva Malika", "Hamidullayev Amirbek", "Normamatov Firdavs", "Shavkatov Sarvar", "Tursunov Azimjon", "Shuxratov Temurbek", "Kamolova Kumush", "Rizoqulov Bobur"] },
  { key: "w3", name: "Westminster — 3-guruh", students: ["Muhiddinov Sunnatbek", "Moyliyeva Kumush", "Abdulhaqov Bunyodbek", "A'zamov Otabek", "Sunnatov Abdumalik", "Jo‘rayev Jonibek", "Erkinov Shahriyor", "Mo‘minov Shohnur", "Nurqulov Ja’far", "Majidova Soliha", "Djumaboyev Arslon", "Ahadullayeva Fazilat", "Dilshodova Shaxzoda", "Pirmamatova Asila", "Eshpo‘latov Sunnat", "Rizoqulov Akbar", "Turdiniyozov Jahongir", "Sobirova Mastura", "Bozorova Dilso‘z", "Bo‘ronov Bahodir", "Abdiyev Shamshod", "Ibragimova Ziynatbonu", "To‘lqinova Farzona"] },
  { key: "w4", name: "Westminster — 4-guruh (PMT)", students: ["Ahadjonova Nasiba", "Xo‘jamberdiyeva Dilnura", "Shokirova Charos", "Choriyorova Zarina", "A'zamov Arslonbek", "Shavkatova Malika", "Xonimov Elshod", "Shuhratova Orasta", "Mamatova Roziya", "Karimova Diyora", "Ismoilov Temur", "Saidov Bekzod", "O‘ktamov Jahongir", "Sheraliyev Zuhriddin", "Ablayorova Malika", "O‘ktamov Islom"] },
  { key: "w5", name: "Westminster — 5-guruh", students: ["Habibullayeva Afruza", "Qalandarov Islombek", "G‘afforov Sardorbek", "Ne’matova Anisa", "Salimboyeva Madinabonu", "Xurramova Shahrizoda", "Rahimberdiyev Abdulhamid", "Toshboyev Davlatbek", "Baxtiyorova Durdona"] },
  { key: "w6", name: "Westminster — 6-guruh (PMT)", students: ["Panjiyeva Shirina", "Abdullayev Alisher", "Shamsiddinova Dilnura", "Musayev Sirojiddin", "Xudoyshukurova Aziza", "Nodirov Sardor", "Ixtiyorova Zebo", "Jumayev Ulug‘bek", "Bobonazarova Zarina", "Jamolova Lola", "Pirmamatov Abdulaziz", "Abdinazarov Akbarshoh", "Normurodov Alimardon", "Zayniddinov Islombek", "Abdusalomova Saodat", "Hasanov Farrux", "To‘xtamurodov Murodbek"] },
  { key: "w7", name: "Westminster — 7-guruh", students: ["Sanoqulova Sabrina", "Xikmatullayeva Ruxshona", "To‘rayeva Sevinch", "Mustafoyeva Dilarabonu", "Narzullayev Akrom", "Qosimov Mirjalol", "Murodullayeva Parvinoz", "Igoreva Sabina", "Eshqobilova Mushtariy", "Ixtiyorova Xafizabonu", "Qo‘ziboyeva Iroda", "Naimov Sardor", "Feruzova Asilzoda", "Abdijabborov Akobir"] },
  { key: "mu1", name: "Mirzo Ulug‘bek — 1-guruh", students: ["Norpo‘latova Oqila", "Rajabaliyeva Mubina", "Maxmudov Ulug‘bek", "Po‘latov Ravshan", "Berdimurodov Asadbek", "To‘ychiyev Dilxushbek", "Inoyatullayev Bobur"] },
  { key: "mu2", name: "Mirzo Ulug‘bek — 2-guruh", students: ["Abdumurodov Asilbek", "Erkayeva Shirina", "Bobonazarova Shahina", "Xoliyorova Dilnoza", "Olimov Shahriyor", "Xojimurodova Samira", "Anvarova Asila", "Axrolov Behruz", "Mustafoyeva Mohinabonu", "Boymamatova Asila", "Bo‘ronov Muhammadali", "Ravshanova Aziza", "Abduhamidov Alisher", "Abdulhafizova Mehribonbonu", "Taymasova Odina", "O‘ktamova Soliha", "Komilov Aminjon", "Xolmanova Shirina", "Chorimurodov Fazliddin"] },
  { key: "mu3", name: "Mirzo Ulug‘bek — 3-guruh", students: ["Rajabov Muhammadjon", "Faxriddinov In’omjon", "Ortikov Olmosbek", "Kamolov Sardor", "Po‘latov Mironshoh", "Saidaliyev Abdulaziz", "Ergashev Akobir", "Isayeva Iymona", "Muzaffarov Boboxon"] },
  { key: "mu4", name: "Mirzo Ulug‘bek — 4-guruh", students: ["Abdumurodova E'zoza", "Ro‘ziyeva Nozima", "Pardayev Oybekjon", "Ahmadjonov Sardor", "Axrorova Sevinch", "O‘ktamov Shohjahon", "Majidov Asadbek", "Boymanova Zarina", "Ahmadova Shaxrizoda", "To‘rayev Ulug‘bek", "Ahmedov Alizod", "Voitov Lutfullo", "Anvarov Amirbek", "Yo‘ldosheva Bahora", "Zayniddinova Nilufar", "Ergasheva Laylo"] },
];

const PARENT_M = ["Anvar", "Baxtiyor", "Rustam", "Shavkat", "Farxod", "Ilhom", "Murod", "Zafar", "Odil", "Sherzod", "Bahodir", "Ravshan"];
const PARENT_F = ["Gulchehra", "Dilfuza", "Nodira", "Mavluda", "Zulfiya", "Shoira", "Muqaddas", "Feruza", "Saodat", "Lola"];
const OPS = ["90", "91", "93", "94", "95", "97", "98", "99", "33", "88"];
const fem = (last: string) => (last.endsWith("ov") || last.endsWith("ev") ? last + "a" : last);
const familyName = (surname: string) => (/(ov|ev|yev)a$/.test(surname) ? surname.slice(0, -1) : surname);

export function buildSeed(): DB {
  const r = rng(20261217);
  const pick = <T,>(a: readonly T[]) => a[Math.floor(r() * a.length)];
  const phone = () => { let n = ""; for (let i = 0; i < 7; i++) n += Math.floor(r() * 10); return "+998" + OPS[Math.floor(r() * OPS.length)] + n; };
  const today = today0();
  const nowMin = Math.floor(((Date.now() + 5 * 3600_000) % DAY) / 60_000);
  const nowIso = new Date().toISOString();
  let seq = 0;
  const id = (p: string) => p + (++seq).toString(36);
  const U = "u1";
  const created = ts(addMonths(today, -4), "09:00");

  const d: DB = {
    v: "", day: today, seq: 0, audit_seq: 0, user_id: U,
    org: { id: "o1", name: "Nur Akademiyasi", phone: "+998712005040", is_demo: true, onboarding_step: 5, receipt_seq: 0, created_at: created },
    settings: { locale: "uz", payment_due_day: 5, contact_phone: "+998712005040", contact_telegram: "nur_akademiya", address: "Toshkent sh., Chilonzor tumani, Bunyodkor ko‘chasi 7", flows: { enroll_invoice: true, enroll_welcome: true, monthly_invoices: true, absence_notice: true, debt_reminder: true }, work_start: "08:00", work_end: "20:00" },
    users: [{ id: U, email: "direktor@ziyo.test", full_name: "Direktor", phone: null, created_at: created }],
    roles: [
      { id: "rl1", key: "director", permissions: ["*"] },
      { id: "rl2", key: "admin", permissions: ["students.read", "students.write", "groups.write", "attendance.write", "payments.read", "payments.write", "leads.write", "expenses.write", "schedule.write"] },
      { id: "rl3", key: "accountant", permissions: ["students.read", "payments.read", "payments.write", "payments.void", "finance.view", "expenses.write", "payroll.write", "audit.read"] },
      { id: "rl4", key: "teacher", permissions: ["attendance.own"] },
    ],
    memberships: [{ id: "m1", user_id: U, role_id: "rl1", invite_email: null, invite_token_hash: null, status: "active", created_at: created }],
    teachers: [{ id: "t1", user_id: null, full_name: "Jurabek Xushvaqtov", phone: "+998932232520", salary_type: "percent", salary_value: 40, active: true, created_at: created }],
    rooms: [["r1", "1-xona", 26], ["r2", "2-xona", 26], ["r3", "3-xona", 20]].map(([i, n, c]) => ({ id: i as string, name: n as string, capacity: c as number, created_at: created })),
    courses: [{ id: "c1", name: "Ingliz tili", price: 450_000, duration_months: null, active: true, created_at: created }],
    groups: [], parents: [], students: [], enrollments: [], lessons: [], attendance: [], invoices: [], payments: [], expenses: [], payroll: [], leads: [], tasks: [], notifications: [], audit_logs: [],
  };
  const audit = (entity: string, entityId: string, studentId: string | null, after: object, at: string, action: "insert" | "update" = "insert", before: object | null = null) => {
    d.audit_seq += 1;
    d.audit_logs.push({ id: d.audit_seq, actor_id: U, action, entity, entity_id: entityId, student_id: studentId, before: before as never, after: after as never, created_at: at });
  };

  const odd = [1, 3, 5], even = [2, 4, 6];
  const SLOTS: [number[], string, string][] = [
    [odd, "08:30", "r1"], [odd, "10:10", "r2"], [odd, "11:50", "r1"], [odd, "14:00", "r3"], [odd, "15:40", "r1"], [odd, "17:20", "r2"],
    [even, "08:30", "r1"], [even, "10:10", "r2"], [even, "14:00", "r1"], [even, "15:40", "r3"], [even, "17:20", "r2"],
  ];
  const gid: Record<string, string> = {};
  ROSTER.forEach((g, i) => {
    const row = { id: "g" + (i + 1), course_id: "c1", teacher_id: "t1", room_id: SLOTS[i][2], name: g.name, capacity: g.students.length <= 14 ? 16 : 26, days: SLOTS[i][0], start_time: SLOTS[i][1], duration_min: 90, start_date: addMonths(today, i < 7 ? -3 : -2), price_override: null, archived: false, created_at: created };
    d.groups.push(row);
    gid[g.key] = row.id;
  });

  // Lessons: five weeks of history + four weeks ahead (enough for every view, small enough to stay light).
  for (let day = addDays(today, -35); day <= addDays(today, 28); day = addDays(day, 1)) {
    const dow = isoDow(day);
    for (const g of d.groups) if (day >= g.start_date && g.days.includes(dow))
      d.lessons.push({ id: id("l"), group_id: g.id, teacher_id: g.teacher_id, room_id: g.room_id, origin_date: day, date: day, start_time: g.start_time, duration_min: 90, status: "scheduled", note: null, created_at: created });
  }

  type S = { id: string; parent: string; group: string; start: string; discount: number; payer: "good" | "partial" | "late" | "risk" };
  const ss: S[] = [];
  const families = new Map<string, string>();
  const phones = new Set<string>();
  for (const g of ROSTER) {
    const grp = d.groups.find((x) => x.id === gid[g.key])!;
    for (const full of g.students) {
      const fam = familyName(full.split(" ")[0]);
      let parentId = families.get(fam);
      if (!parentId) {
        const pName = r() < 0.55 ? pick(PARENT_M) + " " + fam : pick(PARENT_F) + " " + fem(fam);
        let ph = phone(); while (phones.has(ph)) ph = phone(); phones.add(ph);
        parentId = id("p");
        d.parents.push({ id: parentId, full_name: pName, phone: ph, telegram_chat_id: null, telegram_opt_in: false, telegram_link_code: null, portal_token_hash: null, created_at: created });
        families.set(fam, parentId);
      }
      const late = r() < 0.15;
      const start = addDays(grp.start_date, late ? 7 + Math.floor(r() * 25) : 0);
      const roll = r();
      const payer: S["payer"] = roll < 0.87 ? "good" : roll < 0.93 ? "partial" : roll < 0.98 ? "late" : "risk";
      const discount = r() < 0.08 ? pick([10, 15, 20]) : 0;
      const st: Student = { id: id("s"), parent_id: parentId, full_name: full, phone: r() < 0.8 ? phone() : null, birth_date: null, notes: null, status: "active", source: pick(["instagram", "telegram", "friend", "friend", "banner", "walkin"]), created_at: ts(addDays(start, -2), "12:00"), archived_at: null };
      d.students.push(st);
      audit("students", st.id, st.id, { full_name: st.full_name, status: "active" }, st.created_at);
      const yesterday = addDays(today, -1);
      ss.push({ id: st.id, parent: parentId, group: grp.id, start: start > yesterday ? yesterday : start, discount, payer });
    }
  }
  const risky = ss.filter((s) => s.payer === "risk").slice(0, 3);
  while (risky.length < 3) { const s = ss[risky.length * 7 + 3]; s.payer = "risk"; risky.push(s); }

  const pays: { student: string; amount: number; at: string; method: Payment["method"]; note: string | null }[] = [];
  for (const s of ss) {
    const eid = id("e");
    d.enrollments.push({ id: eid, student_id: s.id, group_id: s.group, start_date: s.start, end_date: null, discount_percent: s.discount, active: true, created_at: ts(s.start, "10:00") });
    const price = 450_000;
    for (let m = monthStart(s.start); m <= monthStart(today); m = addMonths(m, 1)) {
      let amount = price;
      if (m === monthStart(s.start) && s.start > m) {
        const daysIn = new Date(Date.parse(addMonths(m, 1) + "T00:00:00Z") - DAY).getUTCDate();
        const left = daysIn - Number(s.start.slice(8, 10)) + 1;
        amount = Math.max(1000, Math.floor((price * left) / daysIn / 1000) * 1000);
      }
      const discount = Math.min(amount, Math.ceil(Math.floor((amount * s.discount) / 100) / 1000) * 1000);
      const due = m === monthStart(s.start) ? s.start : m.slice(0, 8) + "05";
      const iid = id("i");
      const at = ts(m < s.start ? s.start : m, "08:00");
      d.invoices.push({ id: iid, student_id: s.id, enrollment_id: eid, period: m, amount, discount, due_date: due, status: "ok", created_at: at });
      const net = amount - discount;
      const isCurrent = m === monthStart(today);
      let pay = net;
      if (isCurrent) pay = s.payer === "good" ? net : s.payer === "partial" ? Math.floor(net / 2 / 1000) * 1000 : 0;
      else if (s.payer === "late" && addMonths(m, 1) === monthStart(today)) pay = Math.floor(net / 2 / 1000) * 1000;
      if (pay > 0) {
        const day = isCurrent ? (due > today ? today : due) : due;
        const payDate = addDays(day < s.start ? s.start : day, Math.floor(r() * 4));
        const pat = payDate > today ? today : payDate;
        const method = pick(["cash", "cash", "cash", "card", "transfer"] as const);
        if (r() < 0.15 && pay >= 200_000) {
          const half = Math.floor(pay / 2 / 1000) * 1000;
          pays.push({ student: s.id, amount: half, at: pat, method, note: null });
          pays.push({ student: s.id, amount: pay - half, at: addDays(pat, 6) > today ? today : addDays(pat, 6), method, note: "Qolgan qismi" });
        } else pays.push({ student: s.id, amount: pay, at: pat, method, note: null });
      }
    }
  }
  pays.sort((a, b) => a.at.localeCompare(b.at));
  pays.forEach((p, i) => {
    const hh = String(9 + (i % 9)).padStart(2, "0") + ":" + String((i * 7) % 60).padStart(2, "0");
    d.org.receipt_seq += 1;
    const row: Payment = { id: id("y"), student_id: p.student, amount: p.amount, method: p.method, paid_at: ts(p.at, hh), received_by: U, note: p.note, receipt_no: d.org.receipt_seq, idempotency_key: "seed-" + i, status: "ok", void_reason: null, voided_by: null, voided_at: null };
    d.payments.push(row);
    audit("payments", row.id, row.student_id, { amount: row.amount, method: row.method, receipt_no: row.receipt_no }, row.paid_at);
  });
  // One voided payment, so the history shows how corrections look.
  const v = d.payments[d.payments.length - 21];
  if (v) {
    v.status = "void"; v.void_reason = "Noto‘g‘ri o‘quvchiga yozilgan"; v.voided_by = U; v.voided_at = new Date(Date.parse(v.paid_at) + 5 * 60_000).toISOString();
    audit("payments", v.id, v.student_id, { status: "void", void_reason: v.void_reason }, v.voided_at, "update", { status: "ok" });
  }

  // Attendance for past lessons; one recent Mirzo Ulug‘bek 3 lesson and the latest of today are left to mark.
  const past = d.lessons.filter((l) => l.date <= today);
  const recentL = past.filter((l) => l.date === addDays(today, -1) || l.date === addDays(today, -2));
  const unmarked = recentL.find((l) => l.group_id === gid.mu3) ?? recentL[0];
  const byGroup = new Map<string, S[]>();
  for (const s of ss) { const a = byGroup.get(s.group); if (a) a.push(s); else byGroup.set(s.group, [s]); }
  for (const l of past) {
    if (l === unmarked) continue;
    const [h, mi] = l.start_time.split(":").map(Number);
    if (l.date === today && h * 60 + mi + l.duration_min > nowMin - 30) continue;
    for (const s of byGroup.get(l.group_id) ?? []) {
      if (s.start > l.date) continue;
      const x = r();
      let status: Attendance["status"];
      if (s.payer === "risk") status = x < 0.45 ? "absent" : x < 0.55 ? "late" : "present";
      else status = x < 0.84 ? "present" : x < 0.91 ? "late" : x < 0.96 ? "absent" : "excused";
      const grade = status !== "absent" && status !== "excused" && r() < 0.4 ? pick([3, 4, 4, 5, 5, 5]) : null;
      const comment = grade === 5 && r() < 0.25 ? pick(["Uy vazifasini a’lo bajardi", "Darsda faol qatnashdi", "Yaxshi natija, shunday davom eting"]) : grade === 3 && r() < 0.5 ? "Uy vazifasiga ko‘proq vaqt ajratish kerak" : null;
      d.attendance.push({ id: id("a"), lesson_id: l.id, student_id: s.id, status, grade, comment, marked_by: U, marked_at: ts(l.date, String(Math.min(23, h + 1)).padStart(2, "0") + ":" + String(mi).padStart(2, "0")) });
    }
  }

  // A schedule clash next week and one cancelled lesson last week.
  const fut = (g: string) => d.lessons.filter((l) => l.group_id === g && l.date > today);
  const clash = fut(gid.mu4)[2], w4 = fut(gid.w4)[1];
  if (clash && w4) { clash.date = w4.date; clash.start_time = "14:30"; clash.room_id = "r3"; clash.note = "Ota-onalar so‘rovi bilan ko‘chirildi"; }
  const marked = new Set(d.attendance.map((a) => a.lesson_id));
  const cancel = d.lessons.filter((l) => l.group_id === gid.mu1 && l.date < addDays(today, -7) && !marked.has(l.id)).pop();
  if (cancel) { cancel.status = "cancelled"; cancel.note = "Ustoz seminarda"; }

  // Leads pipeline.
  const leadDefs: [string, string, string, number, number | null, string | null][] = [
    ["Asilbek Normatov", "instagram", "new", 2, null, null], ["Sabrina Aliyeva", "telegram", "new", 3, null, null],
    ["Mirzo Hasanov", "instagram", "new", 0, null, null], ["Komila Usmonova", "friend", "new", 0, 0.1, null],
    ["Javlon Saidov", "banner", "contacted", 4, -0.2, null], ["Nozima Rustamova", "instagram", "contacted", 5, 1, null],
    ["Ilyos Bakirov", "walkin", "contacted", 6, 2, null], ["Shoxista Murodova", "telegram", "contacted", 2, 0.3, null],
    ["Davron Sultonov", "friend", "trial", 7, 1, null], ["Lobar Tursunova", "instagram", "trial", 6, 3, null],
    ["Umid Qodirov", "telegram", "trial", 8, 2, null], ["Muxlisa Ismoilova", "friend", "lost", 20, null, "Narx qimmatlik qildi"],
    ["Aziz Jo‘rayev", "banner", "lost", 25, null, "Vaqti to‘g‘ri kelmadi"],
  ];
  let pos = 0;
  for (const [name, source, stage, ago, next, lost] of leadDefs) {
    const c = new Date(Date.now() - ago * DAY - 3 * 3_600_000).toISOString();
    d.leads.push({ id: id("d"), full_name: name, phone: phone(), course_id: "c1", source, stage: stage as never, position: ++pos, next_contact_at: next === null ? null : new Date(Date.now() + next * DAY).toISOString(), last_contact_at: stage === "new" ? null : new Date(Date.now() - (ago / 2) * DAY).toISOString(), note: null, lost_reason: lost, student_id: null, created_at: c, updated_at: c });
  }
  for (const s of ss.slice(-3)) {
    const st = d.students.find((x) => x.id === s.id)!;
    d.leads.push({ id: id("d"), full_name: st.full_name, phone: st.phone ?? phone(), course_id: "c1", source: "instagram", stage: "won", position: ++pos, next_contact_at: null, last_contact_at: null, note: null, lost_reason: null, student_id: st.id, created_at: st.created_at, updated_at: st.created_at });
  }

  // Expenses per month and last month's payroll.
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
      d.expenses.push({ id: id("x"), category: cat, amount, spent_on: day, note, created_by: U, created_at: ts(day, "11:00") });
    }
  }
  const prev = monthStart(addMonths(today, -1)), cur = monthStart(today);
  const prevRevenue = d.payments.reduce((s, p) => { const dd = new Date(Date.parse(p.paid_at) + 5 * 3600_000).toISOString().slice(0, 10); return p.status === "ok" && dd >= prev && dd < cur ? s + p.amount : s; }, 0);
  const amount = Math.round((prevRevenue * 0.4) / 1000) * 1000;
  if (amount > 0) {
    const paidDay = cur.slice(0, 8) + "02" > today ? today : cur.slice(0, 8) + "02";
    const ex = { id: id("x"), category: "salary", amount, spent_on: paidDay, note: "Ish haqi: " + prev.slice(0, 7), created_by: U, created_at: ts(paidDay, "12:00") };
    d.expenses.push(ex);
    d.payroll.push({ id: id("w"), teacher_id: "t1", period: prev, amount, basis: { note: "Tushumdan 40%" }, paid_at: ts(paidDay, "12:00"), expense_id: ex.id, created_at: ts(paidDay, "12:00") });
  }

  for (const s of ss.slice(-2)) {
    const st = d.students.find((x) => x.id === s.id)!;
    const g = d.groups.find((x) => x.id === s.group)!;
    d.notifications.push({ id: id("n"), kind: "welcome", channel: "telegram", parent_id: s.parent, student_id: s.id, body: "Assalomu alaykum! " + st.full_name + " Nur Akademiyasida «" + g.name + "» guruhiga qabul qilindi. Darslar jadvali va to‘lovlarni ota-ona portalida ko‘rishingiz mumkin.", status: "draft", error: null, created_by: U, created_at: nowIso, sent_at: null });
  }
  d.audit_logs.sort((a, b) => (a.created_at < b.created_at ? -1 : 1));
  d.audit_logs.forEach((a, i) => (a.id = i + 1));
  d.seq = seq;
  return d;
}
