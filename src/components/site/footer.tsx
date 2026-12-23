import { RoomTheme } from "@/components/live/room-theme";
import { Logo } from "@/components/site/logo";

export function Footer() {
  return (
    <footer className="mt-auto">
      <RoomTheme theme="grape">
      <div className="mx-auto flex w-full max-w-6xl flex-col items-center justify-between gap-4 px-5 py-8 sm:flex-row">
        <Logo className="h-7" />
        <p className="text-sm text-ink-soft">
          Open source quiz software.
        </p>
        <a
          href="https://github.com/USAR-FOSS/Quizza"
          target="_blank"
          rel="noopener noreferrer"
          className="text-sm font-semibold text-ink-soft transition-colors hover:text-ink"
        >
          GitHub
        </a>
      </div>
      </RoomTheme>
    </footer>
  );
}
