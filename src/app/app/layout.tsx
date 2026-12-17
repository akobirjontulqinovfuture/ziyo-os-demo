"use client";
import { useEffect, useState } from "react";
import { getContext } from "@/server/context";
import { loadOptions } from "@/server/options";
import { navFor, quickActionsFor } from "@/lib/permissions";
import { AppShell } from "@/components/shell/app-shell";
import { integrationStatus } from "@/lib/integrations/status";
import { onBootProgress } from "@/lib/db";
import { useLoader } from "@/demo/live";
import { BootScreen } from "@/demo/boot-screen";

export default function AppLayout({ children }: { children: React.ReactNode }) {
  const [step, setStep] = useState("engine");
  useEffect(() => onBootProgress((p) => setStep(p.step)), []);
  const { data, error } = useLoader(async () => {
    const ctx = await getContext();
    const options = await loadOptions(ctx);
    return { ctx, options };
  }, []);
  if (!data) return <BootScreen step={step} failed={Boolean(error)} />;
  const { ctx, options } = data;
  return (
    <AppShell
      nav={navFor(ctx.perms)}
      quick={quickActionsFor(ctx.perms)}
      perms={ctx.perms}
      user={{ name: ctx.fullName || ctx.email || "", email: ctx.email, role: ctx.role }}
      org={ctx.org}
      orgs={ctx.orgs}
      options={options}
      telegram={integrationStatus().telegram}
    >
      {children}
    </AppShell>
  );
}
