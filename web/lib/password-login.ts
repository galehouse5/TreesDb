// D-042: members log in with an emailed code. Passwords are off but not
// deleted, so this can be undone: set PASSWORD_LOGIN=1 and redeploy, and the
// password pages come back with everyone's old password still working.
export function isPasswordLoginEnabled(env: Record<string, string | undefined> = process.env): boolean {
  return env.PASSWORD_LOGIN === "1";
}
