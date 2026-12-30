"use client";

// Shown when the root layout itself fails, so it can't use the layout's styles
// or navigation. app/error.tsx covers every other page.
import { useEffect } from "react";
import * as Sentry from "@sentry/nextjs";

export default function GlobalError({ error }: { error: Error & { digest?: string } }) {
  useEffect(() => {
    Sentry.captureException(error);
  }, [error]);

  return (
    <html lang="en">
      <body style={{ fontFamily: "system-ui, sans-serif", margin: "4rem auto", maxWidth: "28rem", padding: "0 1rem" }}>
        <h1 style={{ fontSize: "1.5rem" }}>Something went wrong</h1>
        <p>TreesDb couldn&apos;t load this page. Please try again in a moment.</p>
        {/* A full page load: the app's own navigation may be what failed. */}
        {/* eslint-disable-next-line @next/next/no-html-link-for-pages */}
        <a href="/map">Back to the map</a>
      </body>
    </html>
  );
}
