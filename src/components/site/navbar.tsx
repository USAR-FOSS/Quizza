import { Suspense } from "react";
import Link from "next/link";
import { CircleUserRound, LogIn } from "lucide-react";
import { GithubIcon } from "@/components/ui/icons";
import { Button } from "@/components/ui/button";
import { Logo } from "@/components/site/logo";
import { getCurrentUser } from "@/lib/auth";
import { cn } from "@/lib/utils";
import { NavLogout } from "@/components/site/nav-logout";

async function NavAccount() {
  const user = await getCurrentUser();
  if (!user) return <Link href="/login" aria-label="Sign in" title="Sign in"
    className="inline-flex h-10 min-w-10 items-center justify-center rounded-xl text-sm font-semibold text-ink-soft hover:text-ink sm:px-3">
    <LogIn className="size-5 sm:hidden" aria-hidden="true" /><span className="hidden sm:inline">Sign in</span>
  </Link>;
  return <div className="flex items-center gap-1">
    <Link href="/dashboard" aria-label={`Signed in as ${user.name || user.email || "Host"}. My quizzes`}
      className="inline-flex size-10 items-center justify-center rounded-xl text-grape hover:bg-grape/10"
      title={`Signed in as ${user.name || user.email || "Host"}`}>
      <CircleUserRound className="size-5" aria-hidden="true" />
    </Link>
    <NavLogout />
  </div>;
}

export function Navbar({ wide = false }: { wide?: boolean }) {
  return (
    <header className="sticky top-0 z-50 border-b border-ink/10 bg-paper/95 backdrop-blur">
      <nav className={cn("mx-auto flex h-16 w-full items-center justify-between px-5 sm:px-8", wide ? "lg:px-12" : "max-w-6xl")}>
        <Link href="/" className="flex items-center gap-2">
          <Logo className="h-8 w-auto" />
        </Link>

        <div className="flex items-center gap-1 sm:gap-3">
          <Link
            href="/#join-room"
            className="rounded-xl px-1 py-2 text-xs font-semibold text-grape sm:px-2 sm:text-sm"
          >
            Join
          </Link>
          <Link
            href="/#how-it-works"
            className="hidden px-3 py-2 text-sm font-semibold text-ink-soft hover:text-grape lg:block"
          >
            How it works
          </Link>
          <Link
            href="/dashboard"
            className="hidden rounded-xl px-1 py-2 text-xs font-semibold text-ink-soft transition-colors hover:text-grape sm:block sm:px-3 sm:text-sm"
          >
            My quizzes
          </Link>
          <a
            href="https://github.com/USAR-FOSS/Quizza"
            target="_blank"
            rel="noopener noreferrer"
            className="hidden items-center gap-2 rounded-xl px-3 py-2 text-sm font-semibold text-ink-soft transition-colors hover:text-ink md:flex"
          >
            <GithubIcon className="size-4" />
            GitHub
          </a>
          <Suspense fallback={<span className="size-10 animate-pulse rounded-xl bg-ink/10" aria-hidden="true" />}>
            <NavAccount />
          </Suspense>
          <Button href="/create" variant="primary" size="sm">
            <span className="sm:hidden">Create</span>
            <span className="hidden sm:inline">Create a quiz</span>
          </Button>
        </div>
      </nav>
    </header>
  );
}
