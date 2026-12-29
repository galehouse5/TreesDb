/** A text field from a submitted form. NUL characters are dropped: Postgres
 * can't store them, so one pasted in would fail the whole save. */
export function formText(formData: FormData, name: string): string {
  return String(formData.get(name) ?? "").replaceAll("\0", "");
}
