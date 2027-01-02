/** What the index columns in the /locations tables mean. Detail pages explain them field by field (field-help-text.ts). */

function Notes({ summary, children }: { summary: string; children: React.ReactNode }) {
  return (
    <details className="mt-3 text-sm text-muted-foreground">
      <summary className="w-fit cursor-pointer py-1 text-link hover:underline">{summary}</summary>
      <div className="mt-1 space-y-1.5">{children}</div>
    </details>
  );
}

export function RuckerIndexNotes() {
  return (
    <Notes summary="What are RHI and RGI?">
      <p>
        <strong>RHI5, RHI10, RHI20</strong> (Rucker Height Index): take the tallest tree of each species, then average the
        heights of the top 5, 10 or 20 species.
      </p>
      <p>
        <strong>RGI5, RGI10, RGI20</strong> (Rucker Girth Index): the same, using the largest girth of each species.
      </p>
      <p>
        A dash means the place doesn&apos;t have that many species measured yet. A species without a height or girth counts
        as zero, which lowers the average.
      </p>
    </Notes>
  );
}
