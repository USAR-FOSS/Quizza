import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { Navbar } from "@/components/site/navbar";
import { Footer } from "@/components/site/footer";
import { Button } from "@/components/ui/button";
import { JoinCode } from "@/components/landing/join-code";
import { LandingRoom } from "@/components/landing/crowd";
import { Story } from "@/components/landing/story";

const more = [
  { title: "Set it as homework", text: "Choose when it opens and closes. Classes get due dates, extra time and a gradebook.", link: "Open classes", href: "/classes" },
  { title: "Start from your notes", text: "Add your own AI key, then a PDF, a link or a topic. You see the line each question came from.", link: "Draft a quiz", href: "/create/generate" },
  { title: "Run it yourself", text: "Free and open source, with an API, webhooks and plain-file export.", link: "Read the source", href: "https://github.com/USAR-FOSS/Quizza" },
];

export default function Home() {
  return (
    <>
      <Navbar />
      <main id="main-content">
        <section className="mx-auto max-w-6xl px-5 pb-20 pt-10 sm:px-8 sm:pt-14 lg:pb-28">
          <div className="grid grid-cols-1 items-end gap-x-12 gap-y-7 lg:grid-cols-[7fr_5fr]">
            <h1 className="headline text-[min(12.3vw,3rem)] leading-[.94] sm:text-[clamp(3rem,7vw,6rem)]">
              Big questions.
              <br />
              Better <span className="text-grape">together.</span>
            </h1>
            <div>
              <p className="max-w-md text-lg leading-relaxed text-ink-soft">
                Live quizzes for clubs and classrooms. You put a question on the wall, everyone answers from their phone.
              </p>
              <div className="mt-6 flex max-w-md flex-wrap items-start gap-3">
                <div className="min-w-60 flex-1"><JoinCode /></div>
                <Button href="/create" size="lg">Create a quiz</Button>
              </div>
            </div>
          </div>
          <div className="mt-10 lg:mt-12"><LandingRoom /></div>
        </section>

        <section id="how-it-works" aria-label="How it works"><Story /></section>

        <section className="mx-auto max-w-6xl px-5 py-20 sm:px-8 lg:py-32">
          <ul className="divide-y-2 divide-ink border-y-2 border-ink">
            {more.map(({ title, text, link, href }) => (
              <li key={title}>
                <Link href={href} className="group grid items-baseline gap-x-12 gap-y-3 py-8 sm:py-10 lg:grid-cols-[5fr_5fr_2fr]">
                  <h2 className="headline text-3xl transition-colors group-hover:text-grape sm:text-4xl">{title}</h2>
                  <p className="max-w-md text-lg leading-relaxed text-ink-soft">{text}</p>
                  <span className="inline-flex items-center gap-1.5 font-bold lg:justify-self-end">
                    {link} <ArrowRight className="size-4 transition-transform group-hover:translate-x-1" aria-hidden="true" />
                  </span>
                </Link>
              </li>
            ))}
          </ul>
          <div className="mt-20 flex flex-wrap items-end justify-between gap-8 lg:mt-32">
            <p className="headline text-5xl sm:text-7xl">What will you ask?</p>
            <Button href="/create" size="lg">Create a quiz</Button>
          </div>
        </section>
      </main>
      <Footer />
    </>
  );
}
