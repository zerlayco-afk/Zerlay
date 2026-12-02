import { Compass, Layers, Hourglass, Shuffle, Repeat } from "lucide-react";
import { Container } from "@/components/ui/Container";
import { SectionHeading } from "@/components/ui/SectionHeading";

const problems = [
  { icon: Compass, title: "Not knowing where to start", body: "A big assignment feels like one huge block, so the first step never gets taken.", thought: "Where do I even begin?", tone: "text-z-blue" },
  { icon: Layers, title: "Feeling overwhelmed", body: "Classes, deadlines, work and life pile up until everything feels urgent at once.", thought: "There’s too much.", tone: "text-z-pink" },
  { icon: Hourglass, title: "Constantly postponing", body: "“Later” turns into tonight, then tomorrow, then the night before the deadline.", thought: "I’ll do it later.", tone: "text-z-orange" },
  { icon: Shuffle, title: "Losing focus", body: "Notifications and tab-switching break concentration before real progress happens.", thought: "Just one quick check…", tone: "text-violet-2" },
  { icon: Repeat, title: "Struggling to stay consistent", body: "Motivation spikes on Monday and fades by Thursday. Good habits never get time to stick.", thought: "I’ll start fresh next week.", tone: "text-z-green" },
];

export function Problem() {
  return (
    <section id="problem" aria-labelledby="problem-title" className="relative py-24 sm:py-32">
      <Container>
        <SectionHeading
          id="problem-title"
          eyebrow="The problem"
          title="Knowing what to do isn’t the same as getting it done."
          lead="Most people don’t lack goals or to-do lists. The hard part is the gap between knowing and doing."
        />

        <ul className="mt-14 grid gap-3 sm:grid-cols-2 lg:grid-cols-6">
          {problems.map(({ icon: Icon, title, body, thought, tone }, i) => (
            <li
              key={title}
              data-reveal
              style={{ ["--d" as string]: i }}
              className={`surface group relative overflow-hidden p-6 ${i < 3 ? "lg:col-span-2" : "lg:col-span-3"} ${i === 4 ? "sm:col-span-2 lg:col-span-3" : ""}`}
            >
              <div className="flex items-start justify-between gap-4">
                <span className={`grid size-10 place-items-center rounded-xl border border-line bg-white/[0.03] ${tone}`}>
                  <Icon className="size-5" strokeWidth={1.8} aria-hidden="true" />
                </span>
                <span className="rounded-full border border-dashed border-line-strong px-3 py-1 font-mono text-[11px] italic text-subtle transition-colors group-hover:text-fg-2">
                  “{thought}”
                </span>
              </div>
              <h3 className="mt-6 text-lg font-semibold">{title}</h3>
              <p className="mt-2 text-[15px] leading-relaxed text-muted">{body}</p>
            </li>
          ))}
        </ul>
      </Container>
    </section>
  );
}
