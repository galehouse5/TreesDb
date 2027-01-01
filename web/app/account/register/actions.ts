"use server";

// Server action backing app/account/register/page.tsx's form. Field-presence
// and Compare-attribute checks mirror `AccountRegistrationModel`
// (`TMD/Models/AccountModel.cs:31-52`) exactly, including its messages, since
// that's the closest legacy equivalent even though this task's registration
// form additionally collects first/last name up front (a modernization --
// legacy's `User.Create` left them empty at registration and only set them
// later via Account/Edit, doc 04 §P2-06).
import * as Sentry from "@sentry/nextjs";
import { redirect } from "next/navigation";
import { encodeToken } from "@/lib/crypto/secure-token";
import { registerUser } from "@/lib/account-flows";
import { verificationEmail } from "@/lib/email/templates";
import { getMailTransport } from "@/lib/email/transport";
import { isPasswordLoginEnabled } from "@/lib/password-login";

function failWith(message: string): never {
  redirect(`/account/register?error=${encodeURIComponent(message)}`);
}

export async function registerAction(formData: FormData): Promise<void> {
  if (!isPasswordLoginEnabled()) redirect("/account/login"); // D-042
  const email = String(formData.get("email") ?? "");
  const confirmEmail = String(formData.get("confirmEmail") ?? "");
  const password = String(formData.get("password") ?? "");
  const confirmPassword = String(formData.get("confirmPassword") ?? "");

  if (!email.trim()) failWith("You must enter an email.");
  if (email.trim().length > 100) failWith("Email must not exceed 100 characters.");
  if (!confirmEmail.trim()) failWith("You must confirm your email.");
  if (email !== confirmEmail) failWith("Your emails do not match.");
  if (!password) failWith("You must enter a password.");
  if (!confirmPassword) failWith("You must confirm your password.");
  if (password !== confirmPassword) failWith("Your passwords do not match.");

  // Legacy's registration asked only for email and password
  // (AccountRegistrationModel, Register.cshtml); names start empty, as in
  // User.Create, and are set later on the account page.
  const result = await registerUser(email, password, "", "", new Date());
  if (!result.success) {
    failWith(result.message);
  }

  const tokenString = encodeToken(result.verificationToken);
  const mail = verificationEmail(tokenString);
  try {
    await getMailTransport().sendMail({ to: email.trim().toLowerCase(), ...mail });
  } catch (err) {
    // The account exists but is unverified, so registering again resends.
    Sentry.captureException(err);
    failWith("We couldn't send the confirmation email. Please try again in a few minutes.");
  }

  redirect("/account/register?sent=1");
}
