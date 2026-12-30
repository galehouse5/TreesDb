// Ties a sign-in to the account as it is now, not as it was when it started.
//
// The session is a signed cookie valid for 7 days, so by itself it outlives a
// password change, a deleted account and a removed role. Each session carries a
// stamp made from the stored password; auth.ts compares it with the database
// whenever a page or action reads the session.
import { createHash } from "node:crypto";
import { cache } from "react";
import { decodeRoles, type UserRoleName } from "@/db/queries/auth.sql";
import { defaultSql, type SqlTag } from "@/db/queries/sql-tag";

export interface AccountState {
  stamp: string;
  roles: UserRoleName[];
}

/** The account's current stamp and roles, or null when it no longer exists. */
export async function readAccountState(userId: number, sql: SqlTag = defaultSql()): Promise<AccountState | null> {
  const rows = await sql<{ roles: number; password_hash: Buffer; password_argon2: string | null }>`
    select roles, password_hash, password_argon2 from users where id = ${userId}
  `;
  const user = rows[0];
  if (!user) return null;
  const stamp = createHash("sha256")
    .update(user.password_hash)
    .update(user.password_argon2 ?? "")
    .digest("base64url")
    .slice(0, 22);
  return { stamp, roles: decodeRoles(user.roles) };
}

/** `readAccountState`, once per page render however often the session is read. */
export const currentAccountState = cache((userId: number) => readAccountState(userId));
