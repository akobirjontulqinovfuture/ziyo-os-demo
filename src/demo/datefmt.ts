// Browsers ship different ICU data and some lack Uzbek month names, so Uzbek dates are spelled out by hand.
import { LOCALE_TAG, type Locale } from "@/i18n/config";

const UZ_DAYS = ["yakshanba", "dushanba", "seshanba", "chorshanba", "payshanba", "juma", "shanba"];
const UZ_DAYS_SHORT = ["Yak", "Dush", "Sesh", "Chor", "Pay", "Jum", "Shan"];
const UZ_MONTHS = ["yanvar", "fevral", "mart", "aprel", "may", "iyun", "iyul", "avgust", "sentabr", "oktabr", "noyabr", "dekabr"];

export function fmtDate(locale: Locale, d: Date, style: "long" | "short", timeZone: string) {
  if (locale !== "uz") {
    return new Intl.DateTimeFormat(LOCALE_TAG[locale], style === "long" ? { weekday: "long", day: "numeric", month: "long", timeZone } : { weekday: "short", day: "numeric", month: "short", timeZone }).format(d);
  }
  const p = Object.fromEntries(new Intl.DateTimeFormat("en-US", { timeZone, year: "numeric", month: "numeric", day: "numeric", weekday: "short" }).formatToParts(d).map((x) => [x.type, x.value]));
  const wd = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"].indexOf(p.weekday);
  const m = Number(p.month) - 1;
  return style === "long" ? p.day + "-" + UZ_MONTHS[m] + ", " + UZ_DAYS[wd] : UZ_DAYS_SHORT[wd] + ", " + p.day + " " + UZ_MONTHS[m].slice(0, 3);
}
