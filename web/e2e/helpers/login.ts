import { expect, type Page } from "@playwright/test";
import { hashLoginCode } from "../../lib/login-code";
import { openTestSql } from "./db";

const CODE = "246810";

/** Logs in from the login page. The emailed code can't be read back, so once
 * the app has issued one, this puts a known code in its place. */
export async function logIn(page: Page, user: { userId: number; email: string }): Promise<void> {
  await page.getByLabel("Email", { exact: true }).fill(user.email);
  await page.getByRole("button", { name: "Email me a code" }).click();
  const code = page.getByLabel("Code", { exact: true });
  await expect(code).toBeVisible();

  const sql = openTestSql();
  try {
    await sql`
      update users set forgotten_password_assistance_token = ${hashLoginCode(user.userId, CODE)}
      where id = ${user.userId} and forgotten_password_assistance_token is not null
    `;
  } finally {
    await sql.end({ timeout: 5 });
  }

  await code.fill("111111");
  await page.getByRole("button", { name: "Log in", exact: true }).click();
  await expect(page.getByText("That code isn't right.")).toBeVisible();
  await code.fill(CODE);
  await code.press("Enter");
}
