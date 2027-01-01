import { cookies } from "next/headers";
import { makeSessionCookiesSessionOnly, SESSION_ONLY_MARKER } from "@/lib/session-persistence";

/** Legacy "Remember me on this computer": unticked means a browser-session
 * cookie (lib/session-persistence.ts). Ticked keeps Auth.js's persistent
 * cookie and clears any marker left from an earlier unticked sign-in. */
export async function applyRememberMe(rememberMe: boolean): Promise<void> {
  const store = await cookies();
  if (rememberMe) {
    store.delete(SESSION_ONLY_MARKER);
    return;
  }
  makeSessionCookiesSessionOnly(store);
  store.set({
    name: SESSION_ONLY_MARKER,
    value: "1",
    httpOnly: true,
    sameSite: "lax",
    path: "/",
    secure: process.env.NODE_ENV === "production",
  });
}
