// Logging in with a 6-digit code sent by email (D-042).
//
// The code is kept, as a keyed hash, in the columns that hold a password-reset
// link. Both are a single-use secret with an issue time, and only one of the
// two features is on at a time (lib/password-login.ts). It needs no change to
// the database, so going back to passwords doesn't either.
//
// An address nobody has used gets an account, so there is no separate sign-up
// and the form never reveals who has one. It can't do anything until its first
// code is entered, which also proves the address.
import { createHmac, randomBytes, randomInt, timingSafeEqual } from "node:crypto";
import { hash as argon2Hash } from "@node-rs/argon2";
import { createUser, decodeRoles, findUserByEmail, ZERO_TOKEN } from "@/db/queries/auth.sql";
import { defaultSql, type SqlTag } from "@/db/queries/sql-tag";
import type { AttemptLoginUser } from "./auth-flow";

export const LOGIN_CODE_LIFETIME_MINUTES = 10;
const LIFETIME_MS = LOGIN_CODE_LIFETIME_MINUTES * 60 * 1000;
/** One email a minute, so this can't be used to flood someone's inbox. */
const RESEND_INTERVAL_MS = 60 * 1000;
/** The D-013 limit: 10 wrong tries, then one every 15 minutes. */
const MAX_TRIES = 10;
const BLOCK_MS = 15 * 60 * 1000;
const TRIES_REMEMBERED_MS = 60 * 60 * 1000;

/** Six digits are quickly guessed from a plain hash, so this one needs the server's secret as well. */
export function hashLoginCode(userId: number, code: string, secret = process.env.AUTH_SECRET): Buffer {
  if (!secret) throw new Error("AUTH_SECRET is needed for login codes.");
  return createHmac("sha256", secret).update(`treesdb-login-code:${userId}:${code}`).digest();
}

/** A password nobody knows, for the column that must have one. */
function unusablePasswordHash(): Promise<string> {
  return argon2Hash(randomBytes(32).toString("base64"));
}

export function loginEmailError(email: string): string | null {
  const trimmed = email.trim();
  if (!trimmed) return "Enter your email address.";
  if (trimmed.length > 100) return "Email must not exceed 100 characters.";
  if (!/^[^\s@,;<>]+@[^\s@,;<>]+\.[^\s@,;<>]+$/.test(trimmed)) return "That doesn't look like an email address.";
  return null;
}

async function findOrCreateUserId(email: string, now: Date, sql: SqlTag): Promise<number> {
  const existing = await findUserByEmail(email, sql);
  if (existing) return existing.id;
  const passwordArgon2 = await unusablePasswordHash();
  try {
    return await createUser(
      { email, firstname: "", lastname: "", passwordArgon2, emailVerificationToken: ZERO_TOKEN, now },
      sql,
    );
  } catch (err) {
    // Two requests at once: the other one created it.
    const created = await findUserByEmail(email, sql);
    if (created) return created.id;
    throw err;
  }
}

/** Emails a new code. "wait" means one went out less than a minute ago, and still works. */
export async function sendLoginCode(
  email: string,
  now: Date,
  send: (to: string, code: string) => Promise<void>,
  sql: SqlTag = defaultSql(),
): Promise<"sent" | "wait"> {
  const to = email.trim().toLowerCase();
  const userId = await findOrCreateUserId(to, now, sql);
  const code = String(randomInt(1_000_000)).padStart(6, "0");
  const token = hashLoginCode(userId, code);
  const issued = await sql<{ id: number }>`
    update users set
      forgotten_password_assistance_token = ${token},
      forgotten_password_assistance_token_issued = ${now},
      forgotten_password_assistance_token_used = null
    where id = ${userId}
      and (forgotten_password_assistance_token_issued is null
        or forgotten_password_assistance_token_used is not null
        or forgotten_password_assistance_token_issued <= ${new Date(now.getTime() - RESEND_INTERVAL_MS)})
    returning id
  `;
  if (issued.length === 0) return "wait";
  try {
    await send(to, code);
  } catch (err) {
    // Nothing arrived, so let them try again at once.
    await sql`
      update users set forgotten_password_assistance_token = null, forgotten_password_assistance_token_issued = null
      where id = ${userId} and forgotten_password_assistance_token = ${token}
    `;
    throw err;
  }
  return "sent";
}

export type LoginCodeResult =
  | { ok: true; user: AttemptLoginUser }
  | { ok: false; reason: "bad-code" | "expired" | "rate-limited" };

export async function loginWithCode(
  email: string,
  typedCode: string,
  now: Date,
  sql: SqlTag = defaultSql(),
): Promise<LoginCodeResult> {
  const code = typedCode.replace(/[\s-]/g, "");
  if (!/^\d{6}$/.test(code)) return { ok: false, reason: "bad-code" };
  const user = await findUserByEmail(email, sql);
  if (!user) return { ok: false, reason: "bad-code" };

  // Counted before the code is checked, in one statement, so sending many
  // guesses at once doesn't get past the limit.
  const counted = await sql<{ token: Uint8Array | null; issued: Date | null; used: Date | null }>`
    update users set
      recently_failed_login_attempts = case
        when last_failed_login_attempt is null
          or last_failed_login_attempt < ${new Date(now.getTime() - TRIES_REMEMBERED_MS)}
          then 1
        else recently_failed_login_attempts + 1
      end,
      last_failed_login_attempt = ${now}
    where id = ${user.id}
      and (recently_failed_login_attempts < ${MAX_TRIES}
        or last_failed_login_attempt is null
        or last_failed_login_attempt <= ${new Date(now.getTime() - BLOCK_MS)})
    returning
      forgotten_password_assistance_token as token,
      forgotten_password_assistance_token_issued as issued,
      forgotten_password_assistance_token_used as used
  `;
  const stored = counted[0];
  if (!stored) return { ok: false, reason: "rate-limited" };
  if (!stored.token || !stored.issued || stored.used || now.getTime() - stored.issued.getTime() > LIFETIME_MS) {
    return { ok: false, reason: "expired" };
  }
  const expected = Buffer.from(stored.token);
  const actual = hashLoginCode(user.id, code);
  if (expected.length !== actual.length || !timingSafeEqual(expected, actual)) return { ok: false, reason: "bad-code" };

  // Someone may have registered this address with a password of their own before
  // its owner proved it here. That password must never open the account.
  const newPassword = user.emailVerified ? null : await unusablePasswordHash();
  const claimed = await sql<{ id: number; email: string; firstname: string; lastname: string; roles: number }>`
    update users set
      forgotten_password_assistance_token_used = ${now},
      recently_failed_login_attempts = 0,
      last_login = ${now},
      email_verified = coalesce(email_verified, ${now}::timestamptz),
      email_verification_token = ${ZERO_TOKEN},
      password_argon2 = coalesce(${newPassword}::text, password_argon2),
      password_algo = case when ${newPassword}::text is null then password_algo else 'argon2id' end
    where id = ${user.id}
      and forgotten_password_assistance_token = ${expected}
      and forgotten_password_assistance_token_used is null
    returning id, email, firstname, lastname, roles
  `;
  const row = claimed[0];
  if (!row) return { ok: false, reason: "expired" };
  return { ok: true, user: { ...row, roles: decodeRoles(row.roles) } };
}
