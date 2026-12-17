"use client";
// Renders a page written as an async server component, in the browser: the page function runs against
// the in-browser Postgres and returns its JSX, which React then renders like any client tree.
import { useSearchParams } from "next/navigation";
import { useLoader } from "./live";
import { useClientLocale } from "./locale";
import { useT } from "@/i18n/client";

type SP = Record<string, string>;
type PageFn = (props: { params: Promise<SP>; searchParams: Promise<SP> }) => Promise<React.ReactNode>;

export function AsyncPage({ page, paramKeys = [] }: { page: PageFn; paramKeys?: string[] }) {
  const sp = useSearchParams();
  const locale = useClientLocale();
  const all = Object.fromEntries(sp.entries()) as SP;
  const params: SP = {};
  for (const k of paramKeys) params[k] = all[k] ?? "";
  const { data, error } = useLoader(() => page({ params: Promise.resolve(params), searchParams: Promise.resolve(all) }), [sp.toString(), locale]);
  if (data === undefined && error) return <PageError />;
  if (data === undefined) return <PageSkeleton />;
  return <>{data}</>;
}

function PageError() {
  const { t } = useT();
  return <div className="rounded-[20px] border bg-surface p-8 text-center text-sm text-muted-foreground">{t("err.server")}</div>;
}

export function PageSkeleton() {
  return (
    <div aria-busy="true" className="grid gap-4">
      <div className="h-9 w-56 animate-pulse rounded-xl bg-muted" />
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">{[0, 1, 2, 3].map((i) => <div key={i} className="h-28 animate-pulse rounded-[20px] bg-muted" />)}</div>
      <div className="h-72 animate-pulse rounded-[20px] bg-muted" />
    </div>
  );
}
