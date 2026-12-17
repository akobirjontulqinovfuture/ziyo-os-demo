"use client";
import { Printer } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useT } from "@/i18n/client";

export function PrintButton() {
  const { t } = useT();
  return <Button variant="outline" onClick={() => window.print()} className="gap-2"><Printer className="size-4" />{t("receipt.print")}</Button>;
}
