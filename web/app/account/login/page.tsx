// Login page. Members log in with an emailed code (D-042, ./code-actions.ts).
// What follows describes the password form, shown only when passwords are
// switched back on (lib/password-login.ts).
//
// Password login -- task P2-03 (doc 04 §P2-03). Legacy equivalent:
// `AccountController.LogOn`/`Logon` (TMD/Controllers/AccountController.cs:56-91),
// view `TMD/Views/Account/LogOn.cshtml`.
//
// Error message: legacy's POST handler (AccountController.cs:70-83) uses
// the EXACT SAME `ModelState.AddModelError("Email", "Invalid email or
// password.")` for an unknown email, an unverified one, AND a wrong
// password (see lib/auth-flow.ts's header for the full citation) -- so
// this page shows that identical string for all three cases too, rather
// than inventing a "distinct unverified message" legacy never had. The
// one genuinely new case is D-013's rate limit (no legacy equivalent,
// doc 01 §13: legacy never enforced a lockout), which gets its own message
// via auth.ts's `RateLimitedSignin.code` -- see that file's header.
//
// Redirect after success: to the `callbackUrl` query param (set by
// middleware.ts when redirecting an anonymous user away from a protected
// `/import/**` route) or `/map` by default (doc 04 §P2-03 task brief).
import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { CredentialsSignin } from "next-auth";
import { isRedirectError } from "next/dist/client/components/redirect-error";
import { signIn } from "@/auth";
import { isPasswordLoginEnabled } from "@/lib/password-login";
import { SUPPORT_EMAIL } from "@/lib/support-email";
import { sameOriginPath } from "@/lib/same-origin-path";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { codeLoginAction } from "./code-actions";
import { CodeLoginForm } from "./code-login-form";
import { LoginForm, type LoginFormState } from "./login-form";
import { applyRememberMe } from "./remember-me";
import { isPreviewTestLoginEnabled } from "@/lib/preview-login";
import { firstParam } from "@/lib/request-params";

export const metadata: Metadata = {
  title: "Log in - TreesDb",
  description: "Log in to your TreesDb account.",
};

const DEFAULT_CALLBACK_URL = "/map";

interface LoginPageProps {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}

/** Only allow same-app relative paths through as a redirect target (no open redirect). */
function sanitizeCallbackUrl(candidate: string | undefined): string {
  return sameOriginPath(candidate) ?? DEFAULT_CALLBACK_URL;
}

export default async function LoginPage({ searchParams }: LoginPageProps) {
  const sp = await searchParams;
  const callbackUrl = sanitizeCallbackUrl(firstParam(sp.callbackUrl));
  const code = firstParam(sp.code);

  // Server-side `signIn` THROWS on a failed credentials attempt (@auth/core
  // raw mode rethrows AuthError instead of redirecting with
  // `?error=...&code=...` the way the API-route flow does). Rather than
  // translating that into a PRG redirect (which re-rendered a FRESH form,
  // clearing the typed email -- UX report 2026-07), the failure is returned
  // as useActionState state: login-form.tsx echoes the email back into the
  // field and maps `code` ("credentials" for authorize() returning null,
  // "rate-limited" for auth.ts's RateLimitedSignin) to the same messages
  // this page maps `?code=` to for redirect-driven arrivals.
  async function login(_prev: LoginFormState | null, formData: FormData): Promise<LoginFormState> {
    "use server";
    if (!isPasswordLoginEnabled()) redirect("/account/login");
    const email = String(formData.get("email") ?? "");
    const rememberMe = formData.get("rememberMe") === "on";
    try {
      await signIn("credentials", {
        email,
        password: formData.get("password"),
        redirectTo: callbackUrl,
      });
    } catch (error) {
      if (error instanceof CredentialsSignin) {
        return { code: error.code, email, rememberMe };
      }
      // Reached on success too (signIn's redirect is a thrown NEXT_REDIRECT,
      // after it has set the session cookie): apply "Remember me".
      if (isRedirectError(error)) await applyRememberMe(rememberMe);
      // Success path: signIn redirects to `redirectTo` by throwing
      // NEXT_REDIRECT, which must propagate. Non-credentials AuthErrors
      // (e.g. misconfiguration) are genuine 500s and propagate too.
      throw error;
    }
    // Unreachable in practice -- a successful signIn always throws
    // NEXT_REDIRECT above -- but TypeScript needs a tail return.
    return { code: "credentials", email, rememberMe };
  }

  // D-024: preview deployments only (see lib/preview-login.ts).
  const previewTestLogin = isPreviewTestLoginEnabled();
  async function loginAsPreviewTester(): Promise<void> {
    "use server";
    if (!isPreviewTestLoginEnabled()) return;
    await signIn("preview-test", { redirectTo: callbackUrl });
  }

  return (
    <div className="mx-auto flex w-full max-w-md flex-1 flex-col justify-center p-4">
      <Card>
        <CardHeader className="border-b bg-primary/5">
          <CardTitle as="h1" className="font-semibold text-primary">Log in</CardTitle>
        </CardHeader>
        <CardContent>
          {previewTestLogin && (
            <form action={loginAsPreviewTester} className="mb-6 rounded-md border border-dashed border-primary/40 bg-primary/5 p-4 text-sm">
              <p className="mb-3 text-muted-foreground">
                Preview deployment: sign in as the shared test account (import role) without a password.
              </p>
              <button
                type="submit"
                className="rounded-md bg-primary px-3 py-1.5 font-medium text-primary-foreground hover:bg-primary/90"
              >
                Sign in as preview tester
              </button>
            </form>
          )}
          {!isPasswordLoginEnabled() ? (
            <CodeLoginForm action={codeLoginAction.bind(null, callbackUrl)} supportEmail={SUPPORT_EMAIL} />
          ) : (
            <>
              <LoginForm action={login} initialCode={code} />
              {/* Registration + reset were previously reachable only by typing
                  the URL (code-audit finding: no inbound links anywhere) -- a
                  dead end for new or locked-out users. */}
              <div className="mt-4 flex items-center justify-between border-t border-border pt-4 text-sm">
                <Link
                  href="/account/password-assistance"
                  className="text-link underline underline-offset-4 hover:no-underline"
                >
                  Forgot your password?
                </Link>
                <Link
                  href="/account/register"
                  className="text-link underline underline-offset-4 hover:no-underline"
                >
                  Create an account
                </Link>
              </div>
            </>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
