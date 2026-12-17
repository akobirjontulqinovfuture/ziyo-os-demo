// Action Engine: plain rules over a snapshot of the center. No AI, every item says what happened,
// why it matters and what to do, and the UI shows a button that does it.

export type Snapshot = {
  today: string; // YYYY-MM-DD in Asia/Tashkent
  nowMin: number; // minutes since midnight, Asia/Tashkent
  overdue: { studentId: string; name: string; debt: number; oldestDue: string }[];
  lessons: { lessonId: string; groupId: string; groupName: string; date: string; start: string; duration: number; marked: number; enrolled: number; teacherName: string | null }[];
  leads: { id: string; name: string; stage: "new" | "contacted" | "trial"; createdAt: string; nextContactAt: string | null }[];
  groups: { id: string; name: string; capacity: number; enrolled: number; courseId: string; waitingLeads: number }[];
  conflicts: { a: { groupName: string; date: string; start: string }; b: { groupName: string; date: string; start: string }; kind: "teacher" | "room" }[];
  absences: { studentId: string; name: string; absent: number; lastStatuses: string[]; debt: number }[];
  snoozed: string[];
};

export type ActionKind = "overdue" | "attendance" | "leads" | "seats" | "conflict" | "risk";

export type ActionItem = {
  key: string; // stable rule key, used to snooze
  kind: ActionKind;
  severity: 1 | 2 | 3; // 3 = money or a lesson today
  count: number;
  params: Record<string, string | number>;
  items: { id: string; label: string; detail?: string; href?: string }[];
  action: { type: "link"; href: string } | { type: "payment"; studentId?: string } | { type: "attendance"; lessonId: string };
};

const daysBetween = (a: string, b: string) => Math.round((Date.parse(b + "T00:00:00Z") - Date.parse(a + "T00:00:00Z")) / 86400000);
const toMin = (hhmm: string) => Number(hhmm.slice(0, 2)) * 60 + Number(hhmm.slice(3, 5));

export const RISK_ABSENCES = 3;
export const LEAD_SLA_HOURS = 24;

export function runEngine(s: Snapshot, nowIso: string): ActionItem[] {
  const out: ActionItem[] = [];
  const snoozed = new Set(s.snoozed);

  // 1. Money: payments past due.
  if (s.overdue.length) {
    const total = s.overdue.reduce((a, o) => a + o.debt, 0);
    const sorted = s.overdue.slice().sort((a, b) => b.debt - a.debt);
    out.push({
      key: "overdue:" + s.today,
      kind: "overdue",
      severity: 3,
      count: s.overdue.length,
      params: { count: s.overdue.length, total, maxDays: Math.max(...s.overdue.map((o) => daysBetween(o.oldestDue, s.today))) },
      items: sorted.slice(0, 50).map((o) => ({ id: o.studentId, label: o.name, detail: String(o.debt), href: "/app/student?id=" + o.studentId })),
      action: sorted.length === 1 ? { type: "payment", studentId: sorted[0].studentId } : { type: "link", href: "/app/finance?tab=debtors" },
    });
  }

  // 2. Attendance not marked for lessons that already ended today (or earlier this week).
  const unmarked = s.lessons.filter((l) => {
    if (l.enrolled === 0 || l.marked >= l.enrolled) return false;
    if (l.date < s.today) return true;
    return l.date === s.today && toMin(l.start) + l.duration <= s.nowMin;
  });
  if (unmarked.length) {
    out.push({
      key: "attendance:" + s.today,
      kind: "attendance",
      severity: 3,
      count: unmarked.length,
      params: { count: unmarked.length },
      items: unmarked.map((l) => ({ id: l.lessonId, label: l.groupName, detail: l.date + " " + l.start + (l.teacherName ? " · " + l.teacherName : ""), href: "/app/group?id=" + l.groupId + "&lesson=" + l.lessonId })),
      action: { type: "attendance", lessonId: unmarked[0].lessonId },
    });
  }

  // 3. Leads nobody answered: new for more than 24h, or the agreed call time has passed.
  const now = Date.parse(nowIso);
  const stale = s.leads.filter((l) => {
    if (l.nextContactAt) return Date.parse(l.nextContactAt) <= now;
    return l.stage === "new" && now - Date.parse(l.createdAt) >= LEAD_SLA_HOURS * 3600_000;
  });
  if (stale.length) {
    out.push({
      key: "leads:" + s.today,
      kind: "leads",
      severity: 2,
      count: stale.length,
      params: { count: stale.length },
      items: stale.map((l) => ({ id: l.id, label: l.name, href: "/app/leads?focus=" + l.id })),
      action: { type: "link", href: "/app/leads?focus=" + stale[0].id },
    });
  }

  // 4. Groups with free seats (only worth acting on if there are leads for that course). More than 2 → one summary item.
  const seatGroups = s.groups.filter((g) => g.capacity - g.enrolled > 0 && g.waitingLeads > 0).sort((a, b) => b.waitingLeads - a.waitingLeads || (b.capacity - b.enrolled) - (a.capacity - a.enrolled));
  if (seatGroups.length > 2) {
    const free = seatGroups.reduce((n, g) => n + g.capacity - g.enrolled, 0);
    out.push({
      key: "seats:many:" + s.today.slice(0, 7),
      kind: "seats",
      severity: 1,
      count: seatGroups.length,
      params: { many: 1, count: seatGroups.length, free },
      items: seatGroups.map((g) => ({ id: g.id, label: g.name, detail: String(g.capacity - g.enrolled) + " / " + String(g.capacity), href: "/app/group?id=" + g.id })),
      action: { type: "link", href: "/app/leads?course=" + seatGroups[0].courseId },
    });
  } else for (const g of seatGroups) {
    const free = g.capacity - g.enrolled;
    out.push({
      key: "seats:" + g.id,
      kind: "seats",
      severity: 1,
      count: free,
      params: { group: g.name, free, leads: g.waitingLeads },
      items: [],
      action: { type: "link", href: "/app/leads?course=" + g.courseId },
    });
  }

  // 5. Schedule clashes.
  if (s.conflicts.length) {
    out.push({
      key: "conflict:" + s.conflicts.map((c) => c.a.groupName + c.b.groupName + c.a.date).join("|").slice(0, 120),
      kind: "conflict",
      severity: 3,
      count: s.conflicts.length,
      params: { count: s.conflicts.length },
      items: s.conflicts.map((c, i) => ({ id: String(i), label: c.a.groupName + " ↔ " + c.b.groupName, detail: c.a.date + " " + c.a.start + " · " + c.kind })),
      action: { type: "link", href: "/app/groups?view=week&date=" + s.conflicts[0].a.date },
    });
  }

  // 6. Students who may need help: 3+ absences in 30 days, or the last 2 lessons missed and owing money. More than 2 → one summary item.
  const atRisk = s.absences.filter((a) => {
    const lastTwoMissed = a.lastStatuses.slice(0, 2).length === 2 && a.lastStatuses.slice(0, 2).every((x) => x === "absent");
    return a.absent >= RISK_ABSENCES || (lastTwoMissed && a.debt > 0);
  }).sort((a, b) => b.absent - a.absent || b.debt - a.debt);
  if (atRisk.length > 2) {
    out.push({
      key: "risk:many:" + s.today,
      kind: "risk",
      severity: 2,
      count: atRisk.length,
      params: { many: 1, count: atRisk.length },
      items: atRisk.map((a) => ({ id: a.studentId, label: a.name, detail: String(a.absent), href: "/app/student?id=" + a.studentId + "&tab=attendance" })),
      action: { type: "link", href: "/app/student?id=" + atRisk[0].studentId + "&tab=attendance" },
    });
  } else for (const a of atRisk) {
    out.push({
      key: "risk:" + a.studentId + ":" + s.today.slice(0, 7),
      kind: "risk",
      severity: 2,
      count: 1,
      params: { name: a.name, absent: a.absent, debt: a.debt },
      items: [],
      action: { type: "link", href: "/app/student?id=" + a.studentId + "&tab=attendance" },
    });
  }

  return out.filter((i) => !snoozed.has(i.key)).sort((a, b) => b.severity - a.severity || b.count - a.count);
}
