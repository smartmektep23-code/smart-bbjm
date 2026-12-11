/** Мәтін ішіндегі «| a | b |» жолдарын кестеге айналдырып көрсетеді, қалғанын абзац ретінде шығарады */
export default function RichText({ text, className = "" }: { text: string; className?: string }) {
  const lines = text.split("\n");
  const blocks: ({ t: "p"; v: string } | { t: "table"; rows: string[][] })[] = [];
  for (const l of lines) {
    if (/^\s*\|.*\|\s*$/.test(l)) {
      const cells = l.trim().slice(1, -1).split("|").map((c) => c.trim());
      const last = blocks[blocks.length - 1];
      if (last && last.t === "table") last.rows.push(cells);
      else blocks.push({ t: "table", rows: [cells] });
    } else blocks.push({ t: "p", v: l });
  }
  return (
    <div className={className}>
      {blocks.map((b, i) =>
        b.t === "table" ? (
          <div key={i} className="my-2 overflow-x-auto">
            <table className="min-w-full border-collapse text-sm">
              <tbody>
                {b.rows.map((r, ri) => (
                  <tr key={ri} className={ri === 0 ? "bg-indigo-50 font-semibold dark:bg-indigo-500/10" : ""}>
                    {r.map((c, ci) => (
                      <td key={ci} className="border border-slate-200 px-2 py-1 dark:border-slate-700">{c}</td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : b.v.trim() ? (
          <p key={i} className="mb-2 last:mb-0">{b.v}</p>
        ) : null,
      )}
    </div>
  );
}
