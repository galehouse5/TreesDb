"use client";

import { Popover } from "@base-ui/react/popover";
import type { FieldHelpText } from "./field-help-text";

/**
 * A field name that opens its explanation when tapped, clicked or activated
 * from the keyboard (D-046). The pop-up isn't in the page until it opens, so
 * the parity check reads only the name.
 */
export function FieldHelp({ label, help }: { label: string; help: FieldHelpText }) {
  return (
    <Popover.Root>
      <Popover.Trigger className="-my-1.5 cursor-pointer rounded-sm py-1.5 text-left underline decoration-current/65 decoration-dashed decoration-1 underline-offset-4 hover:text-foreground focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring data-popup-open:text-foreground">
        {label}
      </Popover.Trigger>
      <Popover.Portal>
        <Popover.Positioner align="start" sideOffset={4} collisionPadding={12} className="z-50">
          <Popover.Popup className="w-72 max-w-(--available-width) rounded-lg border border-border bg-popover px-3.5 py-3 text-sm text-popover-foreground shadow-lg outline-none">
            <Popover.Title className="font-semibold">{help.name ? `${label}: ${help.name}` : label}</Popover.Title>
            <Popover.Description render={<div />} className="mt-1 space-y-1.5">
              <p>{help.text}</p>
              {help.missing && <p className="text-muted-foreground">{help.missing}</p>}
            </Popover.Description>
          </Popover.Popup>
        </Popover.Positioner>
      </Popover.Portal>
    </Popover.Root>
  );
}
