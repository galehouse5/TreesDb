"use client";

// Form for one photo action. The action returns its error instead of
// redirecting, so the page is refreshed in place and whatever is typed but
// unsaved in the site/tree form next to it stays put (legacy posted these
// over AJAX for the same effect).
import { useActionState, type ReactNode } from "react";
import type { PhotoActionState } from "@/app/import/photo-actions";

interface PhotoFormProps {
  action: (previous: PhotoActionState, formData: FormData) => Promise<PhotoActionState>;
  className?: string;
  children: ReactNode;
}

export function PhotoForm({ action, className, children }: PhotoFormProps) {
  const [state, formAction] = useActionState(action, { error: null });
  return (
    <form action={formAction} className={className}>
      {children}
      {state.error ? (
        <p role="alert" className="w-full text-xs text-destructive">
          {state.error}
        </p>
      ) : null}
    </form>
  );
}
