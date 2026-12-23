import Link from "next/link";
import { RoomTheme } from "@/components/live/room-theme";
import { Logo } from "@/components/site/logo";

const REPO = "https://github.com/USAR-FOSS/Quizza";
const links = [
  ["How it works", "/#how-it-works"],
  ["Try a demo", "/demo"],
  ["API", "/docs"],
  ["Source", REPO],
  ["Report a problem", `${REPO}/issues`],
] as const;

export function Footer() {
  return (
    <footer className="mt-auto">
      <RoomTheme theme="grape">
        <div className="mx-auto flex w-full max-w-6xl flex-col gap-6 px-5 py-10 sm:px-8 md:flex-row md:items-center md:justify-between">
          <div>
            <Logo className="h-8" />
            <p className="mt-2 text-sm text-ink-soft">Open source quizzes and polls.</p>
          </div>
          <nav aria-label="Footer" className="-mx-2 flex flex-wrap gap-y-1">
            {links.map(([name, href]) => (
              <Link key={href} href={href} className="rounded-lg px-2 py-2 text-sm font-semibold text-ink-soft transition-colors hover:text-ink sm:px-3">
                {name}
              </Link>
            ))}
          </nav>
        </div>
      </RoomTheme>
    </footer>
  );
}
