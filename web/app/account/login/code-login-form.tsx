"use client";

import { useActionState, useEffect, useRef } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";

export interface CodeLoginState {
  step: "email" | "code";
  email: string;
  rememberMe: boolean;
  error?: string;
  notice?: string;
}

const START: CodeLoginState = { step: "email", email: "", rememberMe: false };

export function CodeLoginForm({
  action,
  supportEmail,
}: {
  action: (prev: CodeLoginState, formData: FormData) => Promise<CodeLoginState>;
  supportEmail: string;
}) {
  const [state, formAction, pending] = useActionState(action, START);
  const codeRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (state.step !== "code") return;
    if (codeRef.current) codeRef.current.value = "";
    codeRef.current?.focus();
  }, [state]);

  const messages = (
    <>
      {state.error ? (
        <p id="login-error" role="alert" className="rounded-md bg-destructive/10 px-3 py-2 text-sm text-destructive">
          {state.error}
        </p>
      ) : null}
      {state.notice ? (
        <p role="status" className="rounded-md bg-primary/10 px-3 py-2 text-sm text-primary">
          {state.notice}
        </p>
      ) : null}
    </>
  );

  if (state.step === "code") {
    return (
      <form key="code" action={formAction} className="space-y-4">
        <input type="hidden" name="email" value={state.email} />
        {state.rememberMe ? <input type="hidden" name="rememberMe" value="on" /> : null}
        <p className="text-sm [overflow-wrap:anywhere]">
          We sent a 6-digit code to <strong className="font-semibold">{state.email}</strong>.
        </p>
        <div className="space-y-1.5">
          <label htmlFor="code" className="text-sm font-medium">
            Code
          </label>
          <Input
            ref={codeRef}
            id="code"
            name="code"
            type="text"
            inputMode="numeric"
            autoComplete="one-time-code"
            maxLength={9}
            required
            aria-invalid={state.error ? true : undefined}
            aria-describedby={state.error ? "login-error" : undefined}
            className="h-11 text-center text-xl tracking-[0.3em] tabular-nums md:text-xl"
          />
        </div>
        {messages}
        {/* First, so that Enter logs in. */}
        <Button type="submit" name="intent" value="verify" disabled={pending} className="w-full">
          Log in
        </Button>
        <div className="flex flex-wrap justify-between gap-2">
          <Button type="submit" name="intent" value="resend" formNoValidate disabled={pending} variant="outline">
            Send a new code
          </Button>
          <Button type="submit" name="intent" value="change-email" formNoValidate disabled={pending} variant="ghost">
            Use a different email
          </Button>
        </div>
        <p className="text-xs text-muted-foreground">
          Nothing after a few minutes? Check your spam folder, or{" "}
          <a href={`mailto:${supportEmail}`} className="text-link underline underline-offset-4">
            ask us for help
          </a>
          .
        </p>
      </form>
    );
  }

  return (
    <form key="email" action={formAction} className="space-y-4">
      <div className="space-y-1.5">
        <label htmlFor="email" className="text-sm font-medium">
          Email
        </label>
        <Input
          id="email"
          name="email"
          type="email"
          autoComplete="email"
          maxLength={100}
          required
          defaultValue={state.email}
          aria-describedby="email-help"
        />
        <p id="email-help" className="text-xs text-muted-foreground">
          We&rsquo;ll email you a 6-digit code. If you&rsquo;re new, this also creates your account.
        </p>
      </div>
      <div className="flex items-center gap-2">
        <input
          id="rememberMe"
          name="rememberMe"
          type="checkbox"
          defaultChecked={state.rememberMe}
          className="size-4 rounded border-input accent-primary"
        />
        <label htmlFor="rememberMe" className="text-sm">
          Remember me on this computer
        </label>
      </div>
      {messages}
      <Button type="submit" name="intent" value="send" disabled={pending} className="w-full">
        {pending ? "Sending..." : "Email me a code"}
      </Button>
    </form>
  );
}
