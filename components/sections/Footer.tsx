import { Mail } from "lucide-react";
import { Container } from "@/components/ui/Container";
import { Logo } from "@/components/ui/Logo";
import { ScrollLink } from "@/components/ui/ScrollLink";
import { InstagramIcon } from "@/components/ui/InstagramIcon";
import { LegalLink } from "@/components/legal/LegalLink";
import { nav, site } from "@/lib/site";

export function Footer({ homePage = true }: { homePage?: boolean }) {
  return (
    <footer className="border-t border-line pt-16 pb-10">
      <Container>
        <div className="grid gap-10 md:grid-cols-[1.4fr_1fr_1fr]">
          <div className="max-w-xs">
            <Logo homePage={homePage} />
            <p className="mt-4 text-[14px] leading-relaxed text-muted">
              Your AI-powered productivity companion. Turn overwhelming responsibilities into manageable actions.
            </p>
            <p className="mt-3 font-mono text-[12px] text-subtle">Stop procrastinating. Start executing.</p>
          </div>

          <nav aria-label="Footer">
            <h2 className="text-[13px] font-medium text-fg-2">Explore</h2>
            <ul className="mt-4 space-y-2.5 text-[14px] text-muted">
              {nav.map((n) => (
                <li key={n.id}><ScrollLink to={n.id} className="transition hover:text-fg">{n.label}</ScrollLink></li>
              ))}
              <li><ScrollLink to="early-access" className="transition hover:text-fg">Get started</ScrollLink></li>
            </ul>
          </nav>

          <div>
            <h2 className="text-[13px] font-medium text-fg-2">Contact</h2>
            <ul className="mt-4 space-y-2.5 text-[14px] text-muted">
              <li><a href={`mailto:${site.email}`} className="inline-flex items-center gap-2 transition hover:text-fg"><Mail className="size-4" aria-hidden="true" />{site.email}</a></li>
              <li><a href={site.instagram} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-2 transition hover:text-fg"><InstagramIcon className="size-4" />{site.instagramHandle}</a></li>
            </ul>
          </div>
        </div>

        <div className="mt-14 flex flex-col-reverse items-start justify-between gap-4 border-t border-line pt-6 text-[13px] text-subtle sm:flex-row sm:items-center">
          <p>© {new Date().getFullYear()} ZERLAY. All rights reserved.</p>
          <ul className="flex gap-5">
            <li><LegalLink doc="privacy" className="transition hover:text-fg-2">Privacy Policy</LegalLink></li>
            <li><LegalLink doc="terms" className="transition hover:text-fg-2">Terms of Service</LegalLink></li>
          </ul>
        </div>
      </Container>
    </footer>
  );
}
