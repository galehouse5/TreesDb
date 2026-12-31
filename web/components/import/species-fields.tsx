"use client";

// Common/scientific name inputs with known-species suggestions. Port of
// `TMD/js/Import/Trees.js:11-27` (jQuery UI autocomplete, minLength 2):
// picking a suggestion for either name fills in the other. Suggestions only;
// any name can still be typed.
import { useEffect, useId, useRef, useState, type KeyboardEvent, type RefObject } from "react";
import { Input } from "@/components/ui/input";
import { cn } from "@/lib/utils";

const DEBOUNCE_MS = 200;
const MIN_LENGTH = 2;

interface Species {
  commonName: string;
  scientificName: string;
}

type NameKind = "common" | "scientific";

/** Sets an uncontrolled input the way typing would, so form-level `input` listeners hear it. */
function setInputValue(input: HTMLInputElement | null, value: string) {
  if (!input) return;
  input.value = value;
  input.dispatchEvent(new Event("input", { bubbles: true }));
}

async function fetchSuggestions(by: NameKind, term: string, signal: AbortSignal): Promise<Species[]> {
  const res = await fetch(`/api/species/suggest?by=${by}&term=${encodeURIComponent(term)}`, { signal });
  if (!res.ok) return [];
  const rows = (await res.json()) as { value: string; ScientificName?: string; CommonName?: string }[];
  return rows.map((row) =>
    by === "common"
      ? { commonName: row.value, scientificName: row.ScientificName ?? "" }
      : { commonName: row.CommonName ?? "", scientificName: row.value },
  );
}

interface SpeciesFieldsProps {
  treeId: number;
  commonName: string;
  scientificName: string;
  commonNameError?: string;
  scientificNameError?: string;
}

export function SpeciesFields({
  treeId,
  commonName,
  scientificName,
  commonNameError,
  scientificNameError,
}: SpeciesFieldsProps) {
  const commonRef = useRef<HTMLInputElement>(null);
  const scientificRef = useRef<HTMLInputElement>(null);

  return (
    <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
      <SpeciesNameField
        kind="common"
        id={`commonName-${treeId}`}
        name="commonName"
        label="Common name"
        defaultValue={commonName}
        error={commonNameError}
        inputRef={commonRef}
        onPick={(species) => setInputValue(scientificRef.current, species.scientificName)}
      />
      <SpeciesNameField
        kind="scientific"
        id={`scientificName-${treeId}`}
        name="scientificName"
        label="Scientific name"
        defaultValue={scientificName}
        error={scientificNameError}
        inputRef={scientificRef}
        onPick={(species) => setInputValue(commonRef.current, species.commonName)}
      />
    </div>
  );
}

interface SpeciesNameFieldProps {
  kind: NameKind;
  id: string;
  name: string;
  label: string;
  defaultValue: string;
  error?: string;
  inputRef: RefObject<HTMLInputElement | null>;
  onPick: (species: Species) => void;
}

function SpeciesNameField({ kind, id, name, label, defaultValue, error, inputRef, onPick }: SpeciesNameFieldProps) {
  const listboxId = useId();
  const [suggestions, setSuggestions] = useState<Species[]>([]);
  const [activeIndex, setActiveIndex] = useState(-1);
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const requestRef = useRef<AbortController | null>(null);

  function cancelPending() {
    if (timerRef.current) clearTimeout(timerRef.current);
    requestRef.current?.abort();
  }
  useEffect(() => cancelPending, []);

  function close() {
    cancelPending();
    setSuggestions([]);
    setActiveIndex(-1);
  }

  function suggestFor(text: string) {
    cancelPending();
    const term = text.trim();
    if (term.length < MIN_LENGTH) {
      close();
      return;
    }
    timerRef.current = setTimeout(async () => {
      const request = new AbortController();
      requestRef.current = request;
      try {
        const found = await fetchSuggestions(kind, term, request.signal);
        if (request.signal.aborted) return;
        setSuggestions(found);
        setActiveIndex(-1);
      } catch {
        // Aborted or offline: typing the name by hand still works.
      }
    }, DEBOUNCE_MS);
  }

  function pick(species: Species) {
    setInputValue(inputRef.current, kind === "common" ? species.commonName : species.scientificName);
    onPick(species);
    close();
  }

  function handleKeyDown(event: KeyboardEvent<HTMLInputElement>) {
    if (suggestions.length === 0) return;
    if (event.key === "ArrowDown") {
      event.preventDefault();
      setActiveIndex((i) => (i + 1) % suggestions.length);
    } else if (event.key === "ArrowUp") {
      event.preventDefault();
      setActiveIndex((i) => (i <= 0 ? suggestions.length - 1 : i - 1));
    } else if (event.key === "Enter" && activeIndex >= 0) {
      event.preventDefault();
      pick(suggestions[activeIndex]!);
    } else if (event.key === "Escape") {
      event.preventDefault();
      close();
    }
  }

  const open = suggestions.length > 0;
  const errorId = `${id}-error`;

  return (
    <div className="space-y-1">
      <label htmlFor={id} className="text-sm font-medium">
        {label}
      </label>
      <div className="relative">
        <Input
          ref={inputRef}
          id={id}
          name={name}
          defaultValue={defaultValue}
          autoComplete="off"
          role="combobox"
          aria-autocomplete="list"
          aria-expanded={open}
          aria-controls={listboxId}
          aria-activedescendant={activeIndex >= 0 ? `${listboxId}-${activeIndex}` : undefined}
          aria-invalid={!!error}
          aria-describedby={error ? errorId : undefined}
          onInput={(event) => {
            // Only while typing here: a value filled in by the other field
            // (or by picking) must not open a list.
            if (event.nativeEvent.isTrusted) suggestFor(event.currentTarget.value);
          }}
          onKeyDown={handleKeyDown}
          onBlur={close}
        />
        <ul
          id={listboxId}
          role="listbox"
          aria-label={`${label} suggestions`}
          hidden={!open}
          className="absolute z-20 mt-1 w-full overflow-hidden rounded-md border border-border bg-popover text-popover-foreground shadow-lg"
        >
          {suggestions.map((species, index) => (
            <li
              key={`${species.commonName}|${species.scientificName}`}
              id={`${listboxId}-${index}`}
              role="option"
              aria-selected={index === activeIndex}
              // Keep focus in the input, so blur doesn't close the list before the click lands.
              onPointerDown={(event) => event.preventDefault()}
              onMouseDown={(event) => event.preventDefault()}
              onClick={() => pick(species)}
              className={cn("cursor-pointer px-3 py-2 text-sm hover:bg-accent", index === activeIndex && "bg-accent")}
            >
              <span className="font-medium">{kind === "common" ? species.commonName : species.scientificName}</span>{" "}
              <span className="text-muted-foreground">
                {kind === "common" ? species.scientificName : species.commonName}
              </span>
            </li>
          ))}
        </ul>
        <span aria-live="polite" className="sr-only">
          {open ? `${suggestions.length} suggestion${suggestions.length === 1 ? "" : "s"}` : ""}
        </span>
      </div>
      {error ? (
        <p id={errorId} role="alert" className="text-xs text-destructive">
          {error}
        </p>
      ) : null}
    </div>
  );
}
