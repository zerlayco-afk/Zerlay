import { Container } from "@/components/ui/Container";

const values = [
  { title: "Clarity over chaos", body: "A clear next step is worth more than a perfect plan you never start." },
  { title: "Consistency over intensity", body: "Small, consistent actions build momentum. Missing a day doesn’t erase your progress." },
  { title: "Kindness over guilt", body: "ZERLAY encourages you. Missed days are part of the process." },
];

export function About() {
  return (
    <section id="about" aria-labelledby="about-title" className="relative py-24 sm:py-32">
      <Container>
        <div className="grid gap-12 lg:grid-cols-[1fr_1.1fr] lg:gap-20">
          <div data-reveal>
            <p className="font-mono text-xs font-medium uppercase tracking-[0.18em] text-violet-3">About ZERLAY</p>
            <h2 id="about-title" className="mt-4 text-3xl font-semibold leading-[1.1] sm:text-4xl lg:text-[2.75rem]">
              <span className="text-gradient">ZER</span><span className="text-subtle">o de</span><span className="text-gradient">LAY</span>
            </h2>
            <p className="mt-5 max-w-md text-base leading-relaxed text-muted sm:text-lg">
              Our name says what we’re building: less time between deciding to do something and actually doing it.
            </p>
          </div>

          <div data-reveal style={{ ["--d" as string]: 1 }}>
            <blockquote className="relative border-l-2 border-violet pl-6 text-xl leading-relaxed text-fg sm:text-2xl">
              ZERLAY was created around a simple belief: productivity shouldn’t feel overwhelming. We want to help people turn their goals into action through intelligent tools, personalised planning, and consistent progress.
            </blockquote>
            <p className="mt-6 text-[13px] text-subtle">
              ZERLAY is a productivity tool. It is not a medical product and is not intended to diagnose or treat ADHD or any other condition.
            </p>
          </div>
        </div>
        <ul data-reveal className="mt-14 grid gap-3 sm:grid-cols-3">
          {values.map((v) => (
            <li key={v.title} className="surface p-5">
              <h3 className="font-medium">{v.title}</h3>
              <p className="mt-1.5 text-[14px] leading-relaxed text-muted">{v.body}</p>
            </li>
          ))}
        </ul>
      </Container>
    </section>
  );
}
