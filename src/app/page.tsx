"use client";
import Link from "next/link";
import { ArrowRight, BellRing, CalendarClock, Check, ClipboardCheck, Command, KanbanSquare, PlayCircle, ShieldCheck, Smartphone, Users, Wallet, Workflow, Zap } from "lucide-react";
import { useT } from "@/i18n/client";
import { Logo } from "@/components/brand";
import { LocaleSwitch } from "@/components/locale-switch";
import { HeroApp } from "@/components/landing/hero-app";
import { PhoneAttendance } from "@/components/landing/phone-attendance";
import { Reveal } from "@/components/landing/reveal";
import { Voxels } from "@/components/landing/voxels";
import { CLUSTER_A, CLUSTER_B, CLUSTER_S } from "@/components/landing/voxel-shapes";
import { HeroStage, Spotlight } from "@/components/landing/stage";
import { cn } from "@/lib/utils";
import type { Key } from "@/i18n/t";


const H2 = "font-heading text-[34px] leading-[1.08] font-extrabold tracking-[-0.04em] text-balance md:text-[52px]";

/** Splits "Hammasi nazoratda." so the last word gets the marker. */
function marked(s: string) {
  const i = s.trimEnd().lastIndexOf(" ");
  return i < 0 ? [s, ""] : [s.slice(0, i + 1), s.slice(i + 1)];
}

export default function Landing() {
  const { t } = useT();
  const user = null as null | object;
  const demo = true;
  const k = (s: string) => t(s as Key);
  const startHref = "/app";
  const startLabel = user ? t("land.open") : t("land.cta1");
  const pill = "tap inline-flex h-12 items-center justify-center gap-2 rounded-full px-6 text-[15px] font-bold hover:-translate-y-0.5";
  const primary = (
    <Link href={startHref} className={cn(pill, "bg-ink text-surface shadow-[0_10px_24px_-12px_rgb(17_24_39/0.7)] hover:bg-ink/90")}>
      {startLabel}<ArrowRight className="size-4" />
    </Link>
  );
  const secondaryCls = cn(pill, "border bg-surface shadow-soft hover:border-foreground/25");
  const secondary = demo ? (
    <Link href="/app" className={secondaryCls}><PlayCircle className="size-4" />{t("land.cta2")}</Link>
  ) : (
    <a href="#preview" className={secondaryCls}><PlayCircle className="size-4" />{t("land.cta2")}</a>
  );
  const [lead, mark] = marked(t("land.title2"));

  return (
    <div className="min-h-dvh overflow-x-clip bg-background">
      <a href="#main" className="sr-only focus:not-sr-only focus:fixed focus:top-3 focus:left-3 focus:z-50 focus:rounded-lg focus:bg-ink focus:px-3 focus:py-2 focus:text-surface">{t("a11y.skip")}</a>

      {/* Floating pill header */}
      <header className="sticky top-3 z-40 px-3">
        <div className="mx-auto flex h-14 max-w-6xl items-center gap-5 rounded-full bg-surface/80 pr-2 pl-4 shadow-[0_8px_30px_-14px_rgb(17_24_39/0.25)] ring-1 ring-black/[0.05] backdrop-blur-md md:h-16 md:pl-5 dark:ring-white/[0.08]">
          <Link href="/" aria-label="ZIYO OS"><Logo /></Link>
          <nav className="mx-auto hidden items-center gap-1 text-sm font-semibold text-muted-foreground md:flex" aria-label={t("a11y.mainNav")}>
            {([["#features", "land.nav.features"], ["#how", "land.nav.how"], ["#pricing", "land.nav.pricing"]] as const).map(([h, l]) => (
              <a key={h} href={h} className="tap rounded-full px-3.5 py-2 hover:bg-muted hover:text-foreground">{t(l)}</a>
            ))}
            <a href="#faq" className="tap rounded-full px-3.5 py-2 hover:bg-muted hover:text-foreground">FAQ</a>
          </nav>
          <div className="ml-auto flex items-center gap-1.5 md:ml-0">
            <LocaleSwitch className="hidden rounded-full sm:flex [&_button]:rounded-full" />
            
            <Link href={startHref} className="tap inline-flex h-10 items-center rounded-full bg-ink px-5 text-sm font-bold text-surface hover:bg-ink/90 md:h-11">{startLabel}</Link>
          </div>
        </div>
      </header>

      <main id="main">
        {/* Hero */}
        <HeroStage className="stage wash relative -mt-[76px] overflow-x-clip pt-[76px]">
          <div className="pointer-events-none absolute inset-x-0 top-16 mx-auto max-w-[1400px]" aria-hidden>
            <div className="depth-1 absolute top-2 -left-12 w-[120px] opacity-80 sm:top-6 sm:left-0 sm:w-[210px] sm:opacity-100 lg:top-10 lg:left-4 lg:w-[270px]"><div className="float-slow"><Voxels heights={CLUSTER_A} palette="emerald" accent={[0]} /></div></div>
            <div className="depth-2 absolute top-0 -right-12 w-[110px] opacity-80 sm:right-0 sm:w-[200px] sm:opacity-100 lg:top-4 lg:right-6 lg:w-[250px]"><div className="float-slower"><Voxels heights={CLUSTER_B} palette="sky" /></div></div>
            <div className="depth-3 absolute top-[420px] left-[6%] hidden w-[70px] lg:block"><div className="float-slower"><Voxels heights={CLUSTER_S} palette="porcelain" accent={[1]} /></div></div>
            <div className="depth-3 absolute top-[380px] right-[7%] hidden w-[56px] lg:block"><div className="float-slow"><Voxels heights={[[1, 1]]} palette="emerald" /></div></div>
          </div>
          <div className="relative mx-auto max-w-6xl px-5 pt-24 text-center md:pt-24">
            <p className="inline-flex items-center gap-2 rounded-full bg-surface/80 px-3.5 py-1.5 text-xs font-bold text-foreground/80 shadow-soft ring-1 ring-black/[0.05] dark:ring-white/[0.08]">
              <span className="relative grid size-2 place-items-center"><span className="absolute size-2 animate-ping rounded-full bg-brand/60" /><span className="size-1.5 rounded-full bg-brand" /></span>
              {t("land.kicker")}
            </p>
            <h1 className="rise-t mx-auto mt-6 max-w-4xl font-heading text-[46px] leading-[1.02] font-extrabold tracking-[-0.05em] text-balance sm:text-[64px] lg:text-[84px]">
              {t("land.title1")}<br />
              {lead}<span className="marker text-ink dark:text-[#05241a]">{mark}</span>
            </h1>
            <p className="rise-t mx-auto mt-6 max-w-2xl text-lg leading-relaxed text-muted-foreground text-pretty [animation-delay:60ms] md:text-xl">{t("land.subtitle")}</p>
            <div className="rise-t mt-9 flex flex-col justify-center gap-3 [animation-delay:120ms] sm:flex-row">{primary}{secondary}</div>
            <ul className="rise-t mx-auto mt-7 flex max-w-3xl flex-wrap justify-center gap-x-6 gap-y-2 text-sm font-medium text-muted-foreground [animation-delay:180ms]">
              {(["land.h1", "land.h2", "land.h3", "land.h4"] as Key[]).map((x) => <li key={x} className="flex items-center gap-1.5"><Check className="size-4 text-brand-ink" strokeWidth={3} />{t(x)}</li>)}
            </ul>
          </div>
          <div id="preview" data-stage-preview className="tilt-wrap relative mx-auto mt-14 max-w-[1120px] scroll-mt-28 px-3 pb-20 text-left md:mt-16 md:px-5 md:pb-28">
            <div className="tilt"><HeroApp /></div>
            {/* Floating product moments around the preview (parallax, desktop only). */}
            <div className="pointer-events-none absolute inset-0 hidden lg:block" aria-hidden>
              <div className="depth-3 absolute top-[18%] -left-14"><div className="chip chip-in" style={{ ["--d" as string]: 900 }}><span className="grid size-8 place-items-center rounded-[10px] bg-brand text-brand-foreground"><Wallet className="size-4" /></span><span>{t("land.chip.pay")}<span className="num block text-[12px] font-extrabold text-brand-ink">+450 000 so‘m</span></span></div></div>
              <div className="depth-2 absolute top-[46%] -right-16"><div className="chip chip-in" style={{ ["--d" as string]: 1200 }}><span className="grid size-8 place-items-center rounded-[10px] bg-ink text-surface"><ClipboardCheck className="size-4" /></span><span>{t("land.chip.att")}<span className="num block text-[12px] font-extrabold text-muted-foreground">Westminster 5 · 9 / 9</span></span></div></div>
              <div className="depth-1 absolute bottom-[14%] -left-10"><div className="chip chip-in" style={{ ["--d" as string]: 1500 }}><span className="grid size-8 place-items-center rounded-[10px] bg-info-soft text-info"><BellRing className="size-4" /></span>{t("land.chip.parent")}</div></div>
            </div>
          </div>
        </HeroStage>
        <Spotlight />

        {/* Three questions */}
        <section className="mx-auto max-w-6xl px-5 py-20 md:py-28">
          <Reveal><h2 className={cn(H2, "mx-auto max-w-3xl text-center")}>{t("land.f.title")}</h2></Reveal>
          <div className="mt-12 grid gap-4 md:grid-cols-3">
            {[1, 2, 3].map((i) => (
              <Reveal key={i} delay={i} as="article" className="lift rounded-[26px] border border-black/[0.05] bg-surface p-7 shadow-soft dark:border-white/[0.06]">
                <span className="num grid size-11 place-items-center rounded-full bg-brand-soft font-heading text-lg font-extrabold text-brand-ink">{i}</span>
                <p className="mt-6 font-heading text-[22px] leading-snug font-extrabold tracking-[-0.025em]">{k("land.q" + i)}</p>
                <p className="mt-2 text-[15px] leading-relaxed text-muted-foreground">{k("land.qa" + i)}</p>
              </Reveal>
            ))}
          </div>
        </section>

        {/* Bento features */}
        <section id="features" className="scroll-mt-24 px-3 md:px-5">
          <div className="mx-auto max-w-6xl rounded-[36px] bg-surface px-4 py-16 shadow-soft ring-1 ring-black/[0.04] md:px-10 md:py-24 dark:ring-white/[0.06]">
            <Reveal className="mx-auto max-w-2xl text-center">
              <h2 className={H2}>{t("land.u1")}</h2>
              <p className="mt-4 text-lg text-muted-foreground">{t("land.f.sub")}</p>
            </Reveal>
            <div className="mt-14 grid gap-4 lg:grid-cols-3">
              {/* Attendance */}
              <Reveal as="article" className="lift spot group relative overflow-hidden rounded-[28px] bg-brand-soft p-7 lg:col-span-2">
                <Feature icon={<ClipboardCheck />} title={k("land.f2")} text={k("land.f2d")} />
                <div className="mt-7 grid gap-2 sm:max-w-md">
                  {["Abdulloh A.", "Madina K.", "Sardor T."].map((n, r) => (
                    <div key={n} className="flex items-center gap-3 rounded-2xl bg-surface px-3 py-2.5 shadow-soft">
                      <span className="flex-1 text-sm font-bold">{n}</span>
                      {[0, 1, 2, 3].map((c) => (
                        <span key={c} data-x={c} style={{ ["--i" as string]: r }} className={cn("att-cell grid size-8 place-items-center rounded-[10px] border text-xs", c === (r === 1 ? 2 : 0) ? (r === 1 ? "border-warn bg-warn text-white" : "border-brand bg-brand text-brand-foreground") : "bg-surface text-muted-foreground")}>
                          {c === 0 ? "✓" : c === 1 ? "✕" : c === 2 ? "◔" : "!"}
                        </span>
                      ))}
                    </div>
                  ))}
                </div>
                              </Reveal>
              {/* Finance */}
              <Reveal as="article" delay={1} className="lift spot group rounded-[28px] border border-black/[0.05] bg-background p-7 dark:border-white/[0.06]">
                <Feature icon={<Wallet />} title={k("land.f4")} text={k("land.f4d")} />
                <div className="bars mt-7 flex h-28 items-end gap-2">
                  {[38, 52, 46, 64, 58, 82].map((h, i) => (
                    <span key={i} className={cn("flex-1 rounded-t-lg", i === 5 ? "bg-brand" : "bg-foreground/10 group-hover:bg-foreground/20")} style={{ height: h + "%", ["--i" as string]: i }} />
                  ))}
                </div>
              </Reveal>
              {/* Leads */}
              <Reveal as="article" className="lift spot group rounded-[28px] bg-info-soft p-7">
                <Feature icon={<KanbanSquare />} title={k("land.f5")} text={k("land.f5d")} />
                <div className="mt-7 grid grid-cols-3 gap-2">
                  {[3, 2, 1].map((n, c) => (
                    <div key={c} className="grid content-start gap-1.5 rounded-2xl bg-surface/70 p-2">
                      {Array.from({ length: n }, (_, i) => <span key={i} className={cn("h-6 rounded-lg bg-surface shadow-soft", c === 2 && "ring-2 ring-brand", c === 0 && i === 0 && "kan-move relative z-10 bg-brand-soft ring-1 ring-brand/40")} />)}
                    </div>
                  ))}
                </div>
              </Reveal>
              {/* Schedule */}
              <Reveal as="article" delay={1} className="lift spot group rounded-[28px] border border-black/[0.05] bg-background p-7 lg:col-span-2 dark:border-white/[0.06]">
                <Feature icon={<CalendarClock />} title={k("land.f3")} text={k("land.f3d")} />
                <div className="mt-7 grid grid-cols-5 gap-2 text-[11px] font-bold">
                  {["Du", "Se", "Ch", "Pa", "Ju"].map((d, i) => (
                    <div key={d} className="grid gap-1.5">
                      <span className="text-center text-muted-foreground">{d}</span>
                      <span className={cn("h-9 rounded-xl px-2 py-1.5", i % 2 ? "bg-info-soft text-info" : "bg-brand-soft text-brand-ink")}>West.</span>
                      <span className={cn("h-9 rounded-xl px-2 py-1.5", i === 2 ? "pulse-ring bg-danger-soft text-danger ring-2 ring-danger/40" : "bg-muted text-foreground/60")}>{i === 2 ? "!" : "M. U."}</span>
                    </div>
                  ))}
                </div>
              </Reveal>
              {/* Students 360 */}
              <Reveal as="article" className="lift spot group rounded-[28px] bg-warn-soft p-7">
                <Feature icon={<Users />} title={k("land.f1")} text={k("land.f1d")} />
                <div className="mt-7 flex items-center gap-3 rounded-2xl bg-surface p-3 shadow-soft">
                  <span className="grid size-10 place-items-center rounded-full bg-ink text-sm font-bold text-surface">ER</span>
                  <div className="min-w-0 flex-1"><p className="text-sm font-bold">Ravshanova E’zoza</p><p className="text-xs text-muted-foreground">Westminster — 1-guruh · 96%</p></div>
                  <span className="rounded-full bg-brand-soft px-2.5 py-1 text-xs font-bold text-brand-ink">4.8</span>
                </div>
              </Reveal>
              {/* Parents */}
              <Reveal as="article" delay={1} className="lift relative overflow-hidden rounded-[28px] bg-[#111827] text-white dark:bg-[#0d1f19] dark:ring-1 dark:ring-brand/20 p-7 lg:col-span-2">
                <Feature dark icon={<Smartphone />} title={k("land.f6")} text={k("land.f6d")} />
                <ul className="mt-6 grid gap-2 text-sm sm:max-w-md">
                  {(["land.u1a", "land.u1b", "land.u1c"] as Key[]).map((x) => <li key={x} className="flex gap-2.5"><span className="mt-1.5 size-1.5 shrink-0 rounded-full bg-brand" />{t(x)}</li>)}
                </ul>
                              </Reveal>
            </div>
            {/* Signature pair */}
            <div className="mt-4 grid gap-4 md:grid-cols-2">
              <Reveal as="article" className="lift rounded-[28px] border border-black/[0.05] bg-background p-7 dark:border-white/[0.06]">
                <Feature icon={<Workflow />} title={t("land.u2")} text={t("land.u2d")} />
                <ol className="mt-6 grid gap-2 text-sm">
                  {(["flow.step.profile", "flow.step.group", "flow.step.invoice", "flow.step.schedule", "flow.step.message"] as Key[]).map((x, i) => (
                    <li key={x} className="flex items-center gap-3 rounded-xl bg-surface px-3 py-2 shadow-soft"><span className="num grid size-6 place-items-center rounded-full bg-brand text-[11px] font-extrabold text-brand-foreground">{i + 1}</span>{t(x)}</li>
                  ))}
                </ol>
              </Reveal>
              <Reveal as="article" delay={1} className="lift rounded-[28px] border border-black/[0.05] bg-background p-7 dark:border-white/[0.06]">
                <Feature icon={<Command />} title={t("land.u3")} text={t("land.u3d")} />
                <div className="mt-6 rounded-2xl bg-surface p-3 text-sm shadow-soft">
                  <p className="flex items-center gap-2 border-b pb-2.5 text-muted-foreground"><kbd className="rounded-md border bg-muted px-1.5 text-[11px] font-bold">Ctrl K</kbd>to‘lov<span className="ml-0.5 h-4 w-px animate-pulse bg-foreground" /></p>
                  <p className="mt-2 flex items-center gap-2 rounded-xl bg-brand-soft px-2.5 py-2 font-semibold text-brand-ink"><Wallet className="size-4" />{t("quick.payment")}</p>
                  <p className="mt-1 flex items-center gap-2 px-2.5 py-2 text-muted-foreground"><Users className="size-4" />{t("search.debtors")}</p>
                </div>
              </Reveal>
            </div>
          </div>
        </section>

        {/* How it works */}
        <section id="how" className="mx-auto max-w-6xl scroll-mt-24 px-5 py-20 md:py-28">
          <Reveal className="max-w-2xl"><h2 className={H2}>{t("land.how")}</h2><p className="mt-4 text-lg text-muted-foreground">{t("land.howSub")}</p></Reveal>
          <ol className="relative mt-14 grid gap-4 md:grid-cols-4">
            <span aria-hidden className="absolute top-[30px] right-[12%] left-[12%] hidden h-px border-t border-dashed border-foreground/20 md:block" />
            {[1, 2, 3, 4].map((i) => (
              <Reveal key={i} as="li" delay={i} className="relative">
                <span className={cn("num relative grid size-[60px] place-items-center rounded-full font-heading text-xl font-extrabold shadow-soft ring-8 ring-background", i === 4 ? "bg-brand text-brand-foreground" : "bg-surface")}>{i}</span>
                <h3 className="mt-5 text-lg font-extrabold tracking-[-0.01em]">{k("onb.t" + i)}</h3>
                <p className="mt-1.5 text-[15px] leading-relaxed text-muted-foreground">{k("onb.d" + i)}</p>
              </Reveal>
            ))}
          </ol>
        </section>

        {/* Mobile */}
        <section className="px-3 md:px-5">
          <div className="mx-auto grid max-w-6xl items-center gap-12 rounded-[36px] bg-brand-soft px-6 py-16 md:grid-cols-2 md:px-14 md:py-20">
            <Reveal>
              <h2 className={H2}>{t("land.m.title")}</h2>
              <p className="mt-4 max-w-md text-lg text-foreground/70">{t("land.m.sub")}</p>
              <ul className="mt-8 grid gap-3">
                {([["land.m.a", BellRing], ["land.m.b", ClipboardCheck], ["land.m.c", ShieldCheck]] as const).map(([x, Icon]) => (
                  <li key={x} className="flex gap-3 rounded-2xl bg-surface/70 p-3"><span className="grid size-10 shrink-0 place-items-center rounded-xl bg-brand text-brand-foreground"><Icon className="size-[18px]" /></span><span><span className="block font-bold">{k(x)}</span><span className="text-sm text-muted-foreground">{k(x + "d")}</span></span></li>
                ))}
              </ul>
            </Reveal>
            <Reveal delay={2}><PhoneAttendance /></Reveal>
          </div>
        </section>

        {/* Pricing */}
        <section id="pricing" className="mx-auto max-w-6xl scroll-mt-24 px-5 py-20 md:py-28">
          <Reveal className="mx-auto max-w-2xl text-center"><h2 className={H2}>{t("land.pr.title")}</h2><p className="mt-4 text-lg text-muted-foreground">{t("land.pr.sub")}</p></Reveal>
          <div className="mt-14 grid gap-4 lg:grid-cols-3">
            {[1, 2, 3].map((i) => (
              <Reveal key={i} as="article" delay={i} className={cn("lift relative flex flex-col rounded-[28px] p-7", i === 2 ? "bg-[#111827] text-white dark:bg-[#0d1f19] dark:ring-1 dark:ring-brand/20 shadow-lift" : "border border-black/[0.05] bg-surface shadow-soft dark:border-white/[0.06]")}>
                {i === 2 && <span className="absolute top-6 right-6 rounded-full bg-brand px-3 py-1 text-xs font-extrabold text-brand-foreground">Beta · 0</span>}
                <h3 className="text-lg font-extrabold">{k("land.pr.n" + i)}</h3>
                <p className={cn("mt-1 text-sm", i === 2 ? "text-white/70" : "text-muted-foreground")}>{k("land.pr.d" + i)}</p>
                <p className="num mt-7 font-heading text-[40px] leading-none font-extrabold tracking-[-0.04em]">{k("land.pr.p" + i)}</p>
                <p className={cn("mt-1.5 text-sm", i === 2 ? "text-white/70" : "text-muted-foreground")}>{k("land.pr.u" + i)}</p>
                <ul className="mt-7 grid flex-1 content-start gap-2.5 text-sm">
                  {k("land.pr.f" + i).split("|").map((x) => <li key={x} className="flex gap-2"><span className={cn("grid size-5 shrink-0 place-items-center rounded-full", i === 2 ? "bg-brand text-brand-foreground" : "bg-brand-soft text-brand-ink")}><Check className="size-3" strokeWidth={3.5} /></span>{x}</li>)}
                </ul>
                <Link href={startHref} className={cn("tap mt-8 inline-flex h-12 items-center justify-center rounded-full text-sm font-bold hover:-translate-y-0.5", i === 2 ? "bg-brand text-brand-foreground" : "bg-ink text-surface")}>{t("land.cta1")}</Link>
              </Reveal>
            ))}
          </div>
          <p className="mt-6 text-center text-sm text-muted-foreground">{t("land.pr.note")}</p>
        </section>

        {/* FAQ */}
        <section id="faq" className="mx-auto max-w-3xl scroll-mt-24 px-5 pb-20 md:pb-28">
          <Reveal><h2 className={cn(H2, "text-center")}>{t("land.faq")}</h2></Reveal>
          <div className="mt-10 grid gap-2.5">
            {[1, 2, 3, 4, 5, 6].map((i) => (
              <Reveal key={i} delay={i % 3}>
                <details className="group rounded-[22px] border border-black/[0.05] bg-surface px-5 py-4 shadow-soft transition-shadow duration-300 open:shadow-lift dark:border-white/[0.06] [&_summary::-webkit-details-marker]:hidden">
                  <summary className="flex min-h-8 cursor-pointer list-none items-center justify-between gap-4 font-bold">
                    {k("land.fq" + i)}
                    <span className="grid size-8 shrink-0 place-items-center rounded-full bg-muted text-lg leading-none transition-all duration-300 group-open:rotate-45 group-open:bg-brand group-open:text-brand-foreground">+</span>
                  </summary>
                  <p className="mt-3 text-[15px] leading-relaxed text-muted-foreground">{k("land.fa" + i)}</p>
                </details>
              </Reveal>
            ))}
          </div>
        </section>

        {/* Final CTA */}
        <section className="px-3 pb-6 md:px-5">
          <div className="relative mx-auto max-w-6xl overflow-hidden rounded-[36px] bg-[#111827] text-white dark:bg-[#0d1f19] dark:ring-1 dark:ring-brand/20 px-6 py-16 text-center md:py-24">
            <div className="pointer-events-none absolute -top-6 -left-8 w-[160px] md:w-[230px]" aria-hidden><Voxels heights={CLUSTER_A} palette="porcelain" size={30} accent={[0, 5]} /></div>
            <div className="pointer-events-none absolute -right-8 -bottom-10 w-[170px] md:w-[240px]" aria-hidden><Voxels heights={CLUSTER_B} palette="emerald" size={30} /></div>
            <Reveal className="relative">
              <h2 className="mx-auto max-w-2xl font-heading text-[36px] leading-[1.06] font-extrabold tracking-[-0.04em] text-balance md:text-[56px]">{t("land.end")}</h2>
              <p className="mx-auto mt-4 max-w-lg text-lg text-white/70">{t("land.endSub")}</p>
              <div className="mt-9 flex flex-col justify-center gap-3 sm:flex-row">
                <Link href={startHref} className={cn(pill, "bg-brand text-brand-foreground hover:bg-brand/90")}>{startLabel}<ArrowRight className="size-4" /></Link>
                {demo && <Link href="/app" className={cn(pill, "border border-white/20 hover:bg-white/10")}><Zap className="size-4" />{t("land.cta2")}</Link>}
              </div>
            </Reveal>
          </div>
        </section>
      </main>

      <footer>
        <div className="mx-auto flex max-w-6xl flex-col gap-4 px-5 py-8 text-sm text-muted-foreground sm:flex-row sm:items-center">
          <Logo className="text-foreground" />
          <span>{t("land.footer")}</span>
          <span className="sm:ml-auto">© 2026 ZIYO OS</span>
        </div>
      </footer>
    </div>
  );
}

function Feature({ icon, title, text, dark }: { icon: React.ReactNode; title: string; text: string; dark?: boolean }) {
  return (
    <>
      <span className={cn("grid size-11 place-items-center rounded-2xl [&_svg]:size-5", dark ? "bg-white/10 text-brand" : "bg-surface text-foreground shadow-soft")}>{icon}</span>
      <h3 className="mt-5 font-heading text-[22px] leading-snug font-extrabold tracking-[-0.025em]">{title}</h3>
      <p className={cn("mt-2 max-w-md text-[15px] leading-relaxed", dark ? "text-white/70" : "text-muted-foreground")}>{text}</p>
    </>
  );
}
