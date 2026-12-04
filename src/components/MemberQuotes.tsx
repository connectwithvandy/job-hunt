/**
 * Real members' words, shown only with their written yes (asked 4 Dec 2026, from vandana@). Add a quote only after the
 * member agrees to it, word for word; never edit or invent one.
 */
const QUOTES = [{ text: "I applied to jobs using this, it is really great.", who: "Anisha, JobPipe member" }];

export function MemberQuotes() {
  return (
    <section className="mt-8" aria-label="What members say">
      <div className="label mb-2">What members say</div>
      {/* A row that swipes sideways once there are more quotes than fit; with one, it's a single card. */}
      <div className="-mx-1 flex snap-x snap-mandatory gap-3 overflow-x-auto px-1 pb-2">
        {QUOTES.map((q) => (
          <figure key={q.who} className="card w-[min(420px,85vw)] shrink-0 snap-start border-l-4 border-l-[#C6FF3D] p-5">
            <blockquote className="text-[15px] text-ink">&ldquo;{q.text}&rdquo;</blockquote>
            <figcaption className="mt-2 text-[13px] text-ink-3">{q.who}</figcaption>
          </figure>
        ))}
      </div>
    </section>
  );
}
