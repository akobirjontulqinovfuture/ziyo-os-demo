"use client";
import Link from "next/link";
import { useActionState } from "react";
import { Input } from "@/components/ui/input";
import { Field, SubmitButton, useErrorText, useFieldError } from "@/components/form";
import { useT } from "@/i18n/client";
import { sendReset, setNewPassword, signIn, signUp, type AuthState } from "@/server/actions/auth";
import type { Key } from "@/i18n/t";

function Notice({ state }: { state: AuthState }) {
  const { t } = useT();
  const err = useErrorText();
  if (state?.info) return <p className="rounded-xl bg-brand-soft px-4 py-3 text-sm font-medium text-brand-ink" role="status">{t(("auth.info." + state.info) as Key)}</p>;
  if (state?.error && state.error !== "invalid") return <p className="rounded-xl bg-danger-soft px-4 py-3 text-sm font-medium text-danger" role="alert">{err(state.error)}</p>;
  return null;
}

export function LoginForm({ next, linkError }: { next?: string; linkError?: boolean }) {
  const { t } = useT();
  const fe = useFieldError();
  const [state, action] = useActionState(signIn, linkError ? { error: "link" } : undefined);
  return (
    <form action={action} className="grid gap-4" noValidate>
      <input type="hidden" name="next" value={next ?? "/app"} />
      <Notice state={state} />
      <Field label={t("auth.email")} error={fe(state?.fields, "email")}>
        <Input name="email" type="email" autoComplete="email" required autoFocus />
      </Field>
      <Field label={t("auth.password")} error={fe(state?.fields, "password")}>
        <Input name="password" type="password" autoComplete="current-password" required />
      </Field>
      <div className="-mt-1 text-right">
        <Link href="/forgot" className="text-[13px] font-semibold text-muted-foreground hover:text-foreground">{t("auth.forgot")}</Link>
      </div>
      <SubmitButton size="lg" className="w-full">{t("auth.signin")}</SubmitButton>
      <p className="text-center text-sm text-muted-foreground">
        {t("auth.noAccount")} <Link className="font-bold text-foreground underline-offset-4 hover:underline" href="/signup">{t("auth.signupLink")}</Link>
      </p>
    </form>
  );
}

export function SignupForm({ email }: { email?: string }) {
  const { t } = useT();
  const fe = useFieldError();
  const [state, action] = useActionState(signUp, undefined);
  return (
    <form action={action} className="grid gap-4" noValidate>
      <Notice state={state} />
      <Field label={t("auth.fullName")} error={fe(state?.fields, "fullName")}>
        <Input name="fullName" autoComplete="name" required autoFocus />
      </Field>
      <Field label={t("auth.email")} error={fe(state?.fields, "email")}>
        <Input name="email" type="email" autoComplete="email" required defaultValue={email} />
      </Field>
      <Field label={t("auth.password")} error={fe(state?.fields, "password")} hint={t("auth.passwordHint")}>
        <Input name="password" type="password" autoComplete="new-password" minLength={8} required />
      </Field>
      <SubmitButton size="lg" className="w-full">{t("auth.signupCta")}</SubmitButton>
      <p className="text-center text-sm text-muted-foreground">
        {t("auth.haveAccount")} <Link className="font-bold text-foreground underline-offset-4 hover:underline" href="/login">{t("auth.signin")}</Link>
      </p>
    </form>
  );
}

export function ForgotForm() {
  const { t } = useT();
  const fe = useFieldError();
  const [state, action] = useActionState(sendReset, undefined);
  return (
    <form action={action} className="grid gap-4" noValidate>
      <Notice state={state} />
      <Field label={t("auth.email")} error={fe(state?.fields, "email")}>
        <Input name="email" type="email" autoComplete="email" required autoFocus />
      </Field>
      <SubmitButton size="lg" className="w-full">{t("auth.sendLink")}</SubmitButton>
      <Link href="/login" className="text-center text-sm font-semibold text-muted-foreground hover:text-foreground">{t("common.back")}</Link>
    </form>
  );
}

export function ResetForm() {
  const { t } = useT();
  const fe = useFieldError();
  const [state, action] = useActionState(setNewPassword, undefined);
  return (
    <form action={action} className="grid gap-4" noValidate>
      <Notice state={state} />
      <Field label={t("auth.newPassword")} error={fe(state?.fields, "password")} hint={t("auth.passwordHint")}>
        <Input name="password" type="password" autoComplete="new-password" minLength={8} required autoFocus />
      </Field>
      <SubmitButton size="lg" className="w-full">{t("common.save")}</SubmitButton>
    </form>
  );
}
