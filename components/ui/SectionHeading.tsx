import type { ReactNode } from "react";

type Props = {
  eyebrow: string;
  title: ReactNode;
  lead?: ReactNode;
  align?: "center" | "left";
  id?: string;
};

export function SectionHeading({ eyebrow, title, lead, align = "center", id }: Props) {
  const center = align === "center";
  return (
    <div className={`${center ? "mx-auto text-center" : ""} max-w-2xl`} data-reveal>
      <p className="font-mono text-xs font-medium uppercase tracking-[0.18em] text-violet-3">{eyebrow}</p>
      <h2 id={id} className="mt-4 text-3xl font-semibold leading-[1.1] text-fg sm:text-4xl lg:text-[2.75rem]">
        {title}
      </h2>
      {lead ? <p className="mt-4 text-base leading-relaxed text-muted sm:text-lg">{lead}</p> : null}
    </div>
  );
}
