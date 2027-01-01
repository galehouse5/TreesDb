import type { PGlite } from "@electric-sql/pglite";
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { createTestDb, pgliteSqlTag } from "@/db/queries/test-helpers";
import type { SqlTag } from "@/db/queries/sql-tag";
import { registerUser, verifyEmail } from "./account-flows";
import { attemptLogin } from "./auth-flow";
import { encodeToken } from "./crypto/secure-token";
import { loginEmailError, loginWithCode, sendLoginCode } from "./login-code";

const at = (seconds: number) => new Date(Date.UTC(2027, 0, 1, 0, 0, seconds));

describe("login codes", () => {
  let db: PGlite;
  let sql: SqlTag;
  let inbox: { to: string; code: string }[];
  const send = async (to: string, code: string) => void inbox.push({ to, code });
  const wrong = (code: string) => (code === "000000" ? "000001" : "000000");

  beforeAll(async () => {
    vi.stubEnv("AUTH_SECRET", "test-secret");
    db = await createTestDb();
    sql = pgliteSqlTag(db);
  }, 30000);
  beforeEach(() => void (inbox = []));
  afterAll(async () => {
    vi.unstubAllEnvs();
    await db.close();
  });

  async function member(email: string): Promise<void> {
    const made = await registerUser(email, "Password1", "Ann", "Lee", at(0), sql);
    if (!made.success) throw new Error(made.message);
    await verifyEmail(encodeToken(made.verificationToken), at(0), sql);
  }

  it("logs a member in once, and leaves their password working for a rollback", async () => {
    await member("ann@example.com");
    expect(await sendLoginCode(" Ann@Example.com ", at(0), send, sql)).toBe("sent");
    expect(inbox).toEqual([{ to: "ann@example.com", code: expect.stringMatching(/^\d{6}$/) }]);
    const spaced = `${inbox[0]!.code.slice(0, 3)} ${inbox[0]!.code.slice(3)}`;
    expect(await loginWithCode("ann@example.com", spaced, at(30), sql)).toMatchObject({
      ok: true,
      user: { email: "ann@example.com", firstname: "Ann", roles: ["import", "export"] },
    });
    expect(await loginWithCode("ann@example.com", inbox[0]!.code, at(31), sql)).toEqual({ ok: false, reason: "expired" });
    expect(await attemptLogin("ann@example.com", "Password1", at(40), sql)).toMatchObject({ ok: true });
  });

  it("gives a new address an account that its first code confirms", async () => {
    await sendLoginCode("new@example.com", at(0), send, sql);
    const before = await db.query<{ email_verified: Date | null }>("select email_verified from users where email = 'new@example.com'");
    expect(before.rows).toEqual([{ email_verified: null }]);
    expect(await loginWithCode("new@example.com", inbox[0]!.code, at(5), sql)).toMatchObject({ ok: true });
    const after = await db.query<{ email_verified: Date | null }>("select email_verified from users where email = 'new@example.com'");
    expect(after.rows[0]!.email_verified).not.toBeNull();
  });

  it("drops a password someone else set before the address was confirmed", async () => {
    await registerUser("victim@example.com", "Attacker1", "", "", at(0), sql);
    await sendLoginCode("victim@example.com", at(0), send, sql);
    expect(await loginWithCode("victim@example.com", inbox[0]!.code, at(5), sql)).toMatchObject({ ok: true });
    expect(await attemptLogin("victim@example.com", "Attacker1", at(6), sql)).toEqual({ ok: false, reason: "bad-password" });
  });

  it("expires after ten minutes", async () => {
    await sendLoginCode("slow@example.com", at(0), send, sql);
    expect(await loginWithCode("slow@example.com", inbox[0]!.code, at(601), sql)).toEqual({ ok: false, reason: "expired" });
  });

  it("sends at most one a minute; a newer code replaces the older one", async () => {
    await sendLoginCode("twice@example.com", at(0), send, sql);
    expect(await sendLoginCode("twice@example.com", at(59), send, sql)).toBe("wait");
    expect(await sendLoginCode("twice@example.com", at(60), send, sql)).toBe("sent");
    expect(inbox).toHaveLength(2);
    if (inbox[0]!.code !== inbox[1]!.code) {
      expect(await loginWithCode("twice@example.com", inbox[0]!.code, at(61), sql)).toEqual({ ok: false, reason: "bad-code" });
    }
    expect(await loginWithCode("twice@example.com", inbox[1]!.code, at(62), sql)).toMatchObject({ ok: true });
  });

  it("can be asked for again at once when the email failed", async () => {
    const failing = async () => {
      throw new Error("mail is down");
    };
    await expect(sendLoginCode("down@example.com", at(0), failing, sql)).rejects.toThrow("mail is down");
    expect(await sendLoginCode("down@example.com", at(1), send, sql)).toBe("sent");
  });

  it("stops after ten wrong tries, even sent together and even with the right code", async () => {
    await sendLoginCode("guess@example.com", at(0), send, sql);
    const code = inbox[0]!.code;
    const tries = await Promise.all(Array.from({ length: 15 }, () => loginWithCode("guess@example.com", wrong(code), at(1), sql)));
    expect(tries.filter((t) => !t.ok && t.reason === "bad-code")).toHaveLength(10);
    expect(tries.filter((t) => !t.ok && t.reason === "rate-limited")).toHaveLength(5);
    expect(await loginWithCode("guess@example.com", code, at(2), sql)).toEqual({ ok: false, reason: "rate-limited" });
    // A new code doesn't reset the count, but waiting lets one more try in.
    await sendLoginCode("guess@example.com", at(100), send, sql);
    expect(await loginWithCode("guess@example.com", inbox[1]!.code, at(101), sql)).toEqual({ ok: false, reason: "rate-limited" });
    await sendLoginCode("guess@example.com", at(902), send, sql);
    expect(await loginWithCode("guess@example.com", inbox[2]!.code, at(903), sql)).toMatchObject({ ok: true });
  });

  it("rejects codes for the wrong account or that aren't codes", async () => {
    await sendLoginCode("one@example.com", at(0), send, sql);
    expect(await loginWithCode("two@example.com", inbox[0]!.code, at(1), sql)).toEqual({ ok: false, reason: "bad-code" });
    expect(await loginWithCode("one@example.com", "12345", at(1), sql)).toEqual({ ok: false, reason: "bad-code" });
  });
});

describe("loginEmailError", () => {
  it.each(["a@b.co", " First.Last+tag@mail.example.org "])("accepts %s", (email) => expect(loginEmailError(email)).toBeNull());
  it.each(["", "nobody", "a@b", "a b@c.com", "a@b.com,c@d.com", `${"x".repeat(100)}@a.com`])("rejects %s", (email) =>
    expect(loginEmailError(email)).not.toBeNull(),
  );
});
