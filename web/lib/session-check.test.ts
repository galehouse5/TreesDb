import type { PGlite } from "@electric-sql/pglite";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createTestDb, pgliteSqlTag } from "@/db/queries/test-helpers";
import type { SqlTag } from "@/db/queries/sql-tag";
import { changePassword } from "./account-edit";
import { registerUser } from "./account-flows";
import { readAccountState } from "./session-check";

describe("readAccountState", () => {
  let db: PGlite;
  let sql: SqlTag;
  let userId: number;

  beforeAll(async () => {
    db = await createTestDb();
    sql = pgliteSqlTag(db);
    const result = await registerUser("stamp@example.com", "Password1", "A", "B", new Date(), sql);
    if (!result.success) throw new Error(result.message);
    userId = result.userId;
  });
  afterAll(() => db.close());

  it("keeps the stamp while the password stays, and reads roles fresh", async () => {
    const before = await readAccountState(userId, sql);
    await sql`update users set roles = 7, last_login = now() where id = ${userId}`;
    const after = await readAccountState(userId, sql);
    expect(after!.stamp).toBe(before!.stamp);
    expect(after!.roles).toEqual(["import", "export", "admin"]);
  });

  it("changes the stamp with the password", async () => {
    const before = await readAccountState(userId, sql);
    expect((await changePassword(userId, "Password1", "Password2", sql)).success).toBe(true);
    expect((await readAccountState(userId, sql))!.stamp).not.toBe(before!.stamp);
  });

  it("is null for a deleted account", async () => {
    await sql`delete from users where id = ${userId}`;
    expect(await readAccountState(userId, sql)).toBeNull();
  });
});
