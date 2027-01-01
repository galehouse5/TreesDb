"use client";

// P1-14 branded 500 / runtime-error boundary. Must be a client component
// (Next.js error.tsx convention) -- it renders in place of the segment that
// threw, inside the root layout (this is not global-error.tsx, so no
// <html>/<body> here).
//
// Design-audit fix: this used to be bare centered text while
// `app/not-found.tsx` got a Card + brand tree icon treatment for the same
// kind of "the page you wanted isn't here" moment -- brought into line with
// that same Card + icon shell (only the heading/copy differ, plus the
// extra client-only "Try again" reset button this boundary alone needs).
// No "500" label: this also shows for errors in the browser, which never
// reached the server. A server error has a digest, which finds it in the logs.
import { useEffect, useState } from "react";
import Link from "next/link";
import { buttonVariants } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { shouldReloadFor } from "@/lib/missing-chunk";
import { cn } from "@/lib/utils";

export default function ErrorPage({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  const [reloading, setReloading] = useState(true);

  useEffect(() => {
    console.error(error);
    if (shouldReloadFor(error, () => window.sessionStorage, Date.now())) window.location.reload();
    // eslint-disable-next-line react-hooks/set-state-in-effect -- sessionStorage can only be read in the browser
    else setReloading(false);
  }, [error]);

  if (reloading) return null;

  return (
    <div className="mx-auto flex w-full max-w-md flex-1 flex-col justify-center p-4">
      <Card>
        <CardContent className="flex flex-col items-center gap-4 py-10 text-center">
          {/* eslint-disable-next-line @next/next/no-img-element -- 64px static brand asset, no optimization needed */}
          <img src="/tree-icon.png" alt="" className="h-10 w-10 opacity-30" />
          <h1 className="text-2xl font-semibold">Something went wrong</h1>
          {error.digest ? <p className="text-sm text-muted-foreground">Error reference: {error.digest}</p> : null}
          <div className="flex gap-3">
            <button
              type="button"
              onClick={() => reset()}
              className={cn(buttonVariants({ variant: "default" }))}
            >
              Try again
            </button>
            <Link href="/map" className={cn(buttonVariants({ variant: "outline" }))}>
              Back to the map
            </Link>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
