/** What the site, state and tree index numbers mean. Formulas: db/queries/metrics.sql.ts, calculateTDI2/3, TMD.Model Measurement.cs. */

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

export function TreeIndexNotes() {
  return (
    <Notes summary="What are ENTSPTS and TDI?">
      <p>
        <strong>ENTSPTS</strong>: height × girth, in feet. <strong>ENTSPTS2</strong>: height × girth² ÷ 100.
      </p>
      <p>
        <strong>TDI2</strong> (Tree Dimension Index): height and girth, each as a share of the largest recorded for the
        species, added together. <strong>TDI3</strong> adds crown spread. A tree holding every record scores 2 or 3.
      </p>
      <p>
        <strong>Champion points</strong>: girth in inches + height in feet + a quarter of the average crown spread in feet.
      </p>
      <p>A dash means there aren&apos;t enough measurements yet.</p>
    </Notes>
  );
}
