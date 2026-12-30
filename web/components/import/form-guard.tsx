"use client";

// Keeps typed-but-unsaved wizard fields from being lost, and brings errors
// into view. Render one inside the form it guards.
//
// - A link marked `data-save-intent="..."` (another site's or tree's Edit)
//   submits the form with that intent when there are unsaved changes, so the
//   server saves first, the same as Add tree and Continue. With nothing
//   unsaved it is an ordinary link.
// - Any other link out of the page (Back, step links, the site header) asks
//   first, as does closing or reloading the tab.
// - So does the browser's Back button, where the browser lets a page do that
//   (the Navigation API; elsewhere Back still leaves without asking).
// - A repeat click on the same button while its save is running is ignored.
//   This covers buttons outside the form (Add tree, Continue), which
//   SubmitButton can't. A different button (Save, then Continue) still counts.
// - Fields that failed validation are scrolled to and focused, as legacy did
//   (SmoothScrollInFocus). A form the user just opened is scrolled into view.
// - With a mouse or trackpad, a form that was just opened or is still blank
//   gets the cursor in its first field. Not on touch, where that would throw
//   the keyboard over the page.
import { useEffect, useRef } from "react";
import { useFormStatus } from "react-dom";

const LEAVE_MESSAGE = "You have unsaved changes on this page. Leave without saving them?";

/** The part of the Navigation API used here; TypeScript's DOM types may lack it. */
interface NavigationLike {
  addEventListener(type: "navigate", listener: (event: NavigateEventLike) => void): void;
  removeEventListener(type: "navigate", listener: (event: NavigateEventLike) => void): void;
}
type NavigateEventLike = Event & { navigationType: string };

interface FormGuardProps {
  /** What the fields were rendered with. A change means the server has caught up with the form. */
  savedValues: string;
  /** The fields were rendered from a rejected save, so they differ from the stored record. */
  unsaved: boolean;
  /** The user asked for this form (Edit, Add), as opposed to it being open by default. */
  opened?: boolean;
  /** Identifies one rejected save, so each new one moves to its errors again. */
  errorKey?: string;
}

export function FormGuard({ savedValues, unsaved, opened = false, errorKey }: FormGuardProps) {
  // Also the form's first submit button, which makes it the one Enter presses:
  // with no name set, that is a plain save.
  const submitRef = useRef<HTMLButtonElement>(null);
  const dirtyRef = useRef(unsaved);

  const { pending } = useFormStatus();
  const submittingRef = useRef<string | null>(null);

  useEffect(() => {
    if (!pending) submittingRef.current = null;
  }, [pending]);

  useEffect(() => {
    dirtyRef.current = unsaved;
  }, [savedValues, unsaved, errorKey]);

  useEffect(() => {
    const button = submitRef.current;
    const form = button?.form;
    if (!button || !form) return;

    const markDirty = () => {
      dirtyRef.current = true;
    };

    const onClick = (event: MouseEvent) => {
      if (!dirtyRef.current || event.defaultPrevented || event.button !== 0) return;
      if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
      const link = event.target instanceof Element ? event.target.closest<HTMLAnchorElement>("a[href]") : null;
      if (!link || link.target === "_blank") return;

      const intent = link.dataset.saveIntent;
      if (intent) {
        event.preventDefault();
        event.stopPropagation();
        button.name = "intent";
        button.value = intent;
        form.requestSubmit(button);
        button.removeAttribute("name");
        button.removeAttribute("value");
      } else if (confirm(LEAVE_MESSAGE)) {
        dirtyRef.current = false;
      } else {
        event.preventDefault();
        event.stopPropagation();
      }
    };

    const onBeforeUnload = (event: BeforeUnloadEvent) => {
      if (dirtyRef.current) event.preventDefault();
    };

    const onSubmit = (event: SubmitEvent) => {
      const intent = event.submitter instanceof HTMLButtonElement ? event.submitter.value : "";
      if (submittingRef.current === intent) {
        event.preventDefault();
        event.stopPropagation();
      }
      submittingRef.current = intent;
    };

    const navigation = (window as { navigation?: NavigationLike }).navigation;
    const onNavigate = (event: NavigateEventLike) => {
      if (event.navigationType !== "traverse" || !event.cancelable || !dirtyRef.current) return;
      if (confirm(LEAVE_MESSAGE)) dirtyRef.current = false;
      else event.preventDefault();
    };

    form.addEventListener("input", markDirty);
    form.addEventListener("submit", onSubmit);
    navigation?.addEventListener("navigate", onNavigate);
    // Capture on window: runs before next/link's own click handler.
    window.addEventListener("click", onClick, true);
    window.addEventListener("beforeunload", onBeforeUnload);
    return () => {
      form.removeEventListener("input", markDirty);
      form.removeEventListener("submit", onSubmit);
      navigation?.removeEventListener("navigate", onNavigate);
      window.removeEventListener("click", onClick, true);
      window.removeEventListener("beforeunload", onBeforeUnload);
    };
  }, []);

  useEffect(() => {
    // After the router's own scroll-to-top for the navigation that got here.
    const frame = requestAnimationFrame(() => {
      const form = submitRef.current?.form;
      if (!form) return;
      const invalid = errorKey ? form.querySelector<HTMLElement>('[aria-invalid="true"]') : null;
      if (invalid) {
        invalid.focus({ preventScroll: true });
        invalid.scrollIntoView({ block: "center" });
        return;
      }
      if (opened) form.scrollIntoView({ block: "start" });
      const field = form.querySelector<HTMLInputElement>("input:not([type=hidden], [type=radio], [type=checkbox])");
      if (field && (opened || field.value === "") && matchMedia("(pointer: fine)").matches) {
        field.focus({ preventScroll: true });
      }
    });
    return () => cancelAnimationFrame(frame);
  }, [errorKey, opened]);

  return <button ref={submitRef} type="submit" hidden tabIndex={-1} aria-hidden="true" />;
}
