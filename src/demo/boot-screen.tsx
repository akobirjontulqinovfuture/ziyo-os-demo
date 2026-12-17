"use client";
import { Logo } from "@/components/brand";
import { useT } from "@/i18n/client";
import { resetDemoData } from "@/lib/db";

const STEPS = ["engine", "schema", "seed", "done"] as const;
const LABEL: Record<string, Record<(typeof STEPS)[number], string>> = {
  uz: { engine: "Ma’lumotlar bazasi ishga tushmoqda", schema: "Jadvallar tayyorlanmoqda", seed: "Test markaz tayyorlanmoqda", done: "Tayyor" },
  ru: { engine: "Запускаем базу данных", schema: "Готовим таблицы", seed: "Готовим тестовый центр", done: "Готово" },
  en: { engine: "Starting the database", schema: "Preparing tables", seed: "Preparing the test centre", done: "Ready" },
};
const NOTE: Record<string, string> = {
  uz: "Haqiqiy Postgres brauzeringiz ichida ishlaydi. Ma’lumotlar faqat shu qurilmada saqlanadi.",
  ru: "Настоящий Postgres работает прямо в браузере. Данные хранятся только на этом устройстве.",
  en: "A real Postgres runs inside your browser. Data stays on this device only.",
};

export function BootScreen({ step, failed }: { step: string; failed?: boolean }) {
  const { locale } = useT();
  const i = Math.max(0, STEPS.indexOf(step as (typeof STEPS)[number]));
  const pct = [18, 46, 78, 100][i];
  return (
    <div className="grid min-h-dvh place-items-center bg-background px-6">
      <div className="w-full max-w-sm text-center">
        <div className="mb-8 flex justify-center"><Logo /></div>
        <div className="h-1.5 overflow-hidden rounded-full bg-muted">
          <div className="h-full rounded-full bg-brand transition-[width] duration-700 ease-out" style={{ width: pct + "%" }} />
        </div>
        <p className="mt-4 font-heading text-[15px] font-bold" aria-live="polite">{failed ? "…" : LABEL[locale][STEPS[i]]}</p>
        <p className="mt-2 text-[13px] text-muted-foreground">{NOTE[locale]}</p>
        {failed && (
          <button type="button" onClick={async () => { await resetDemoData().catch(() => {}); location.reload(); }} className="tap mt-6 inline-flex h-10 items-center rounded-full bg-ink px-5 text-sm font-bold text-surface">
            {locale === "ru" ? "Сбросить тестовые данные" : locale === "en" ? "Reset test data" : "Test ma’lumotlarini tiklash"}
          </button>
        )}
      </div>
    </div>
  );
}
