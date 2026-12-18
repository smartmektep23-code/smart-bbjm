/** Сұрақтың суреті/сызбасы. Ақ фонда көрсетіледі (сызбалар қараңғы режимде де анық көрінуі үшін). */
export default function QuestionImage({ src, alt, className = "" }: { src?: string; alt?: string; className?: string }) {
  if (!src) return null;
  return (
    <figure className={`my-3 ${className}`}>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={src} alt={alt || ""} loading="lazy" className="mx-auto max-h-[360px] w-auto max-w-full rounded-xl border border-slate-200 bg-white object-contain p-2 dark:border-slate-700" />
      {alt && <figcaption className="sr-only">{alt}</figcaption>}
    </figure>
  );
}
