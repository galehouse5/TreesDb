"use server";

// Both steps of logging in with an emailed code (D-042, lib/login-code.ts).
import * as Sentry from "@sentry/nextjs";
import { CredentialsSignin } from "next-auth";
import { isRedirectError } from "next/dist/client/components/redirect-error";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { signIn } from "@/auth";
import { loginCodeEmail } from "@/lib/email/templates";
import { getMailTransport } from "@/lib/email/transport";
import { LOGIN_CODE_LIFETIME_MINUTES, loginEmailError, sendLoginCode } from "@/lib/login-code";
import { isPasswordLoginEnabled } from "@/lib/password-login";
import { sameOriginPath } from "@/lib/same-origin-path";
import { allowLoginCode, visitorKey } from "@/lib/visitor-limit";
import type { CodeLoginState } from "./code-login-form";
import { applyRememberMe } from "./remember-me";

const CODE_ERRORS: Record<string, string> = {
  "rate-limited": "Too many tries. Wait 15 minutes, then send a new code.",
  expired: "That code has expired or was already used. Send a new one.",
};

export async function codeLoginAction(
  callbackUrl: string,
  _prev: CodeLoginState,
  formData: FormData,
): Promise<CodeLoginState> {
  if (isPasswordLoginEnabled()) redirect("/account/login");
  const email = String(formData.get("email") ?? "").trim();
  const rememberMe = formData.get("rememberMe") === "on";
  const intent = formData.get("intent");
  const emailStep = (error?: string): CodeLoginState => ({ step: "email", email, rememberMe, error });
  const codeStep = (message: Pick<CodeLoginState, "error" | "notice">): CodeLoginState => ({
    step: "code",
    email,
    rememberMe,
    ...message,
  });

  if (intent === "change-email") return emailStep();
  const emailError = loginEmailError(email);
  if (emailError) return emailStep(emailError);

  if (intent === "verify") {
    try {
      await signIn("email-code", {
        email,
        code: String(formData.get("code") ?? ""),
        // Bound into the form, so it comes back from the browser: check it again.
        redirectTo: sameOriginPath(callbackUrl) ?? "/map",
      });
    } catch (error) {
      if (error instanceof CredentialsSignin) {
        return codeStep({ error: CODE_ERRORS[error.code] ?? "That code isn't right. Check it and try again." });
      }
      // signIn reports success by throwing its redirect, after setting the cookie.
      if (isRedirectError(error)) await applyRememberMe(rememberMe);
      throw error;
    }
  }

  if (!allowLoginCode(visitorKey(await headers()), Date.now())) {
    const message = "Too many codes have been requested from your connection. Please try again in an hour.";
    return intent === "resend" ? codeStep({ error: message }) : emailStep(message);
  }

  try {
    const result = await sendLoginCode(email, new Date(), (to, code) =>
      getMailTransport().sendMail({ to, ...loginCodeEmail(code, LOGIN_CODE_LIFETIME_MINUTES) }),
    );
    if (result === "wait") {
      return codeStep({ notice: "We sent a code less than a minute ago. Use that one, or wait a moment to send another." });
    }
    return codeStep(intent === "resend" ? { notice: "We sent a new code. Earlier ones no longer work." } : {});
  } catch (error) {
    // Sentry is optional, so also leave a trace in the server's log.
    console.error("Login code email failed:", error);
    Sentry.captureException(error);
    const message = "We couldn't send the email. Please try again in a few minutes.";
    return intent === "resend" ? codeStep({ error: message }) : emailStep(message);
  }
}
