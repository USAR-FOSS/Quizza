import Link from "next/link";
import { ArrowRight, ArrowUpRight, CalendarClock, Check, FileText, Link2, PencilLine, Radio, Trophy } from "lucide-react";
import { Navbar } from "@/components/site/navbar";
import { Footer } from "@/components/site/footer";
import { Button } from "@/components/ui/button";
import { QuizBuddy } from "@/components/ui/quiz-buddy";
import { JoinCard } from "@/components/landing/join-card";
import { LandingRoom } from "@/components/landing/crowd";
import { Cards, Code, Marks } from "@/components/landing/pictures";

const steps = [
  { title: "Create a quiz", text: "Six kinds of question, with images, timers and typed answers that mark themselves.", color: "bg-grape-tint", Picture: Cards },
  { title: "Share a code", text: "Players type six digits and a nickname. Any phone, no app and no account.", color: "bg-lime-tint", Picture: Code },
  { title: "Play and review", text: "See who knew what, question by question. Take the results out as a CSV.", color: "bg-coral-tint", Picture: Marks },
];

const sources = [
  { Icon: PencilLine, name: "A topic or a description", example: "Second-years, first week of networking" },
  { Icon: FileText, name: "Your notes or a PDF", example: "unit-3-routing.pdf" },
  { Icon: Link2, name: "Links and named references", example: "RFC 1918, section 3" },
];

const h2 = "headline text-4xl sm:text-5xl";

export default function Home() {
  return (
    <>
      <Navbar />
      <main id="main-content">
        <section className="relative">
          <div className="hero-grid pointer-events-none absolute inset-0" />
          <div className="relative mx-auto grid max-w-6xl items-center gap-14 px-5 pb-16 pt-12 sm:px-8 sm:pb-20 sm:pt-20 lg:grid-cols-[1.15fr_1fr] lg:gap-16 lg:pb-24">
            <div>
              <h1 className="max-w-xl font-display text-[clamp(3.1rem,5.8vw,5.2rem)] font-extrabold leading-[.98] tracking-[-.065em]">
                Big questions.
                <br />
                Better{" "}
                <span className="relative inline-block text-grape">
                  together.
                  <svg aria-hidden="true" viewBox="0 0 400 24" className="absolute -bottom-3 left-0 w-full">
                    <path d="M5 16Q180 0 394 12" stroke="#c2dd66" strokeWidth="8" strokeLinecap="round" fill="none" />
                  </svg>
                </span>
              </h1>
              <p className="mt-8 max-w-[31rem] text-lg leading-relaxed text-ink-soft">
                Live quizzes and polls for clubs and classrooms. You put a question on the wall, everyone answers from their phone.
              </p>
              <div className="mt-8 flex flex-wrap gap-3">
                <Button href="/create" size="lg">
                  Make a quiz <ArrowUpRight className="size-5" />
                </Button>
                <Button href="/demo" variant="outline" size="lg">
                  Try the demo
                </Button>
              </div>
              <ul className="mt-7 flex flex-wrap items-center gap-x-5 gap-y-2 text-sm font-semibold text-ink-soft">
                {["Free and open source", "No player accounts", "Works on phones"].map((text) => (
                  <li key={text} className="flex items-center gap-1.5">
                    <Check className="size-4 text-grape" strokeWidth={3} />
                    {text}
                  </li>
                ))}
              </ul>
            </div>
            <div className="relative mx-auto w-full max-w-md">
              <div className="absolute inset-x-8 inset-y-6 -rotate-6 rounded-[2rem] bg-grape-tint" />
              <div id="join-room" className="relative z-10">
                <JoinCard />
              </div>
              <QuizBuddy mood="wave" className="relative z-20 -mb-6 -mt-3 w-36 -rotate-6 sm:-ml-12 sm:w-40" />
            </div>
          </div>
        </section>

        <section id="how-it-works" className="border-y-2 border-ink bg-white">
          <div className="mx-auto max-w-6xl px-5 py-20 sm:px-8 sm:py-24">
            <h2 className={h2}>Three simple steps</h2>
            <ol className="mt-10 grid gap-6 md:grid-cols-3">
              {steps.map(({ title, text, color, Picture }, index) => (
                <li key={title}>
                  <div className="h-full">
                    <article className="flex h-full flex-col overflow-hidden rounded-3xl border-2 border-ink bg-paper">
                      <div className={`border-b-2 border-ink p-5 ${color}`}>
                        <Picture />
                      </div>
                      <div className="p-6">
                        <h3 className="font-display text-2xl font-bold tracking-tight">
                          {index + 1}. {title}
                        </h3>
                        <p className="mt-2 leading-relaxed text-ink-soft">{text}</p>
                      </div>
                    </article>
                  </div>
                </li>
              ))}
            </ol>
          </div>
        </section>

        <section className="mx-auto max-w-6xl px-5 py-20 sm:px-8 sm:py-24">
          <h2 className={h2}>Play a round now</h2>
          <p className="mt-3 text-lg text-ink-soft">Twenty-nine others are already in. You are at the front, with the name tag.</p>
          <div className="mt-8">
            <LandingRoom />
          </div>
        </section>

        <section className="mx-auto max-w-6xl px-5 pb-20 sm:px-8 sm:pb-24">
          <h2 className={h2}>Live or scheduled</h2>
          <div className="mt-10 grid gap-6 md:grid-cols-2">
            <div className="h-full">
              <article className="flex h-full flex-col rounded-[2rem] border-2 border-ink bg-grape-tint p-7 sm:p-9">
                <Radio className="size-7" aria-hidden="true" />
                <h3 className="mt-4 font-display text-3xl font-extrabold tracking-tight">Play together</h3>
                <p className="mb-9 mt-3 max-w-sm leading-relaxed text-ink-soft">
                  Everyone answers the same question at once, and the answer comes out for the whole room.
                </p>
                <div aria-hidden="true" className="mt-auto space-y-1 rounded-2xl border-2 border-ink bg-white p-3 shadow-pop">
                  {[["Asha", "2,840"], ["Dev", "2,610"], ["Meera", "2,455"]].map(([name, points], i) => (
                    <div key={name} className={`flex items-center gap-3 rounded-xl px-3 py-2.5 ${i ? "" : "bg-lime"}`}>
                      {i ? <span className="w-5 text-center font-mono text-sm">{i + 1}</span> : <Trophy className="size-5" />}
                      <span className="flex-1 font-display font-bold">{name}</span>
                      <span className="font-mono text-sm font-bold">{points}</span>
                    </div>
                  ))}
                </div>
              </article>
            </div>
            <div className="h-full">
              <article className="flex h-full flex-col rounded-[2rem] border-2 border-ink bg-lime-tint p-7 sm:p-9">
                <CalendarClock className="size-7" aria-hidden="true" />
                <h3 className="mt-4 font-display text-3xl font-extrabold tracking-tight">Play on your schedule</h3>
                <p className="mb-9 mt-3 max-w-sm leading-relaxed text-ink-soft">
                  Set when it opens and closes. People finish at their own pace, and classes get due dates, extra time and a gradebook.
                </p>
                <div aria-hidden="true" className="mt-auto rounded-2xl border-2 border-ink bg-white p-5 shadow-pop">
                  <div className="flex items-center justify-between gap-3">
                    <span className="font-display font-bold">Networks, week 3</span>
                    <span className="rounded-full bg-mint px-3 py-1 text-xs font-bold">Open until Friday</span>
                  </div>
                  <div className="mt-5 flex gap-2">
                    {[1, 2, 3, 4, 5, 6, 7].map((n) => (
                      <div key={n} className={`h-3 flex-1 rounded-full ${n < 5 ? "bg-grape" : "bg-ink/10"}`} />
                    ))}
                  </div>
                  <p className="mt-3 text-sm text-ink-soft">4 of 7 answered. Progress is saved.</p>
                </div>
              </article>
            </div>
          </div>
        </section>

        <section className="border-y-2 border-ink bg-sun-tint">
          <div className="mx-auto grid max-w-6xl items-center gap-12 px-5 py-20 sm:px-8 sm:py-24 lg:grid-cols-2">
            <div>
              <h2 className={h2}>Start from what you already have</h2>
              <p className="mt-4 max-w-lg text-lg leading-relaxed text-ink-soft">
                Add your own AI key and Quizza drafts the questions. You check them before anyone sees them, next to the line each one came from.
              </p>
              <ul className="mt-8 divide-y-2 divide-ink border-y-2 border-ink">
                {sources.map(({ Icon, name, example }) => (
                  <li key={name} className="flex items-center gap-4 py-4">
                    <Icon className="size-6 shrink-0" aria-hidden="true" />
                    <span className="min-w-0">
                      <span className="block font-display text-lg font-bold">{name}</span>
                      <span className="block truncate text-sm text-ink-soft">{example}</span>
                    </span>
                  </li>
                ))}
              </ul>
            </div>
            <div>
              <figure className="rounded-3xl border-2 border-ink bg-white p-6 shadow-pop-lg sm:p-8">
                <p className="font-display text-2xl font-extrabold tracking-tight">Which address can you use on a private network?</p>
                <div className="mt-5 grid gap-2.5 sm:grid-cols-2">
                  {["8.8.8.8", "192.168.1.20", "1.1.1.1", "172.217.4.1"].map((a, i) => (
                    <span key={a} className={`flex items-center gap-2 rounded-xl border-2 border-ink px-3 py-3 font-mono font-bold ${i === 1 ? "bg-mint" : ""}`}>
                      {a} {i === 1 && <Check className="ml-auto size-5" strokeWidth={3} aria-label="correct" />}
                    </span>
                  ))}
                </div>
                <figcaption className="mt-5 border-l-4 border-grape pl-4 text-ink-soft">
                  “192.168.0.0 to 192.168.255.255 is reserved for private internets.”
                  <span className="mt-1 block text-sm font-semibold text-ink">RFC 1918, section 3</span>
                </figcaption>
              </figure>
            </div>
          </div>
        </section>

        <section className="mx-auto max-w-6xl px-5 py-20 sm:px-8 sm:py-24">
          <div className="relative overflow-hidden rounded-[2rem] border-2 border-ink bg-lime px-7 py-12 shadow-pop-lg sm:px-14 sm:py-16">
            <div className="relative z-10 max-w-xl">
              <h2 className={h2}>Ready to make a quiz?</h2>
              <p className="mt-4 max-w-md leading-relaxed">
                Use it here, or host it on your own server. The API, webhooks and plain-file export come with it.
              </p>
              <div className="mt-7 flex flex-wrap items-center gap-x-6 gap-y-3">
                <Button href="/create" size="lg">
                  Create a quiz <ArrowRight className="size-5" />
                </Button>
                <Link href="https://github.com/USAR-FOSS/Quizza" className="font-semibold underline underline-offset-4">
                  Read the source
                </Link>
              </div>
            </div>
            <QuizBuddy mood="wave" className="absolute -bottom-3 right-6 hidden w-72 rotate-6 lg:block" />
          </div>
        </section>
      </main>
      <Footer />
    </>
  );
}
