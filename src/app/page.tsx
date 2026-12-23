import Link from "next/link";
import { Navbar } from "@/components/site/navbar";
import { Footer } from "@/components/site/footer";
import { Button } from "@/components/ui/button";
import { JoinCard } from "@/components/landing/join-card";
import { LandingCrowd } from "@/components/landing/crowd";
import { QuizBuddy } from "@/components/ui/quiz-buddy";

const round = [
  ["Ask", "Your question fills the wall. Phones turn into four big buttons."],
  ["Lock in", "Every answer makes a block jump on the floor, so the room can see who is still thinking."],
  ["Reveal", "The blocks sort into piles. The wrong piles drop through the floor."],
] as const;

const inside = [
  ["Ways to ask", "Multiple choice, true or false, typed answers, polls, word clouds, scales and open text."],
  ["Live or in your own time", "Host a room, or set an opening and closing time and let people finish when they can."],
  ["For classes", "Class rosters, due dates, extra time per learner, a marking guide and a gradebook export."],
  ["Drafts from your notes", "Paste text or upload a PDF and draft questions with your own model key. Nothing publishes until you say."],
  ["Yours to run", "Open source, with an API, webhooks and a portable quiz file."],
] as const;

export default function Home() {
  return (
    <>
      <Navbar />
      <main id="main-content">
        <section className="bg-sun text-[#1c1305]">
          <div className="mx-auto grid max-w-6xl gap-10 px-5 pt-12 sm:px-8 lg:grid-cols-[1.4fr_1fr] lg:items-center lg:pt-16">
            <div>
              <h1 className="stencil text-[clamp(4rem,13vw,10.5rem)]">The whole room plays</h1>
              <p className="mt-6 max-w-md text-xl font-semibold">
                Live quizzes and polls for clubs and classrooms. Players join with a code, no account needed.
              </p>
              <div className="mt-7 flex flex-wrap gap-3">
                <Button href="/create" size="lg">Make a quiz</Button>
                <Button href="/demo" variant="outline" size="lg">Try a round</Button>
              </div>
            </div>
            <div id="join-room">
              <JoinCard />
            </div>
          </div>
          <div className="mx-auto max-w-6xl px-5 sm:px-8">
            <LandingCrowd />
          </div>
        </section>

        <section id="how-it-works" className="mx-auto max-w-6xl px-5 py-20 sm:px-8">
          <h2 className="stencil text-6xl sm:text-7xl">One round</h2>
          <ol className="mt-8 border-t-4 border-ink">
            {round.map(([name, text]) => (
              <li key={name} className="grid gap-2 border-b-2 border-ink/20 py-6 sm:grid-cols-[18rem_1fr] sm:items-baseline">
                <span className="stencil text-5xl text-grape">{name}</span>
                <span className="max-w-xl text-xl">{text}</span>
              </li>
            ))}
          </ol>
        </section>

        <section className="bg-[#43247a] text-[#fbf4ff]">
          <div className="mx-auto grid max-w-6xl gap-10 px-5 py-20 sm:px-8 lg:grid-cols-[1fr_1.6fr]">
            <div>
              <h2 className="stencil text-6xl sm:text-7xl">What you get</h2>
              <QuizBuddy className="mt-6 w-44" mood="wave" />
            </div>
            <dl className="space-y-7">
              {inside.map(([term, detail]) => (
                <div key={term}>
                  <dt className="text-2xl font-bold text-[#ffc23d]">{term}</dt>
                  <dd className="mt-1 max-w-xl text-lg">{detail}</dd>
                </div>
              ))}
            </dl>
          </div>
        </section>

        <section className="mx-auto max-w-6xl px-5 py-20 sm:px-8">
          <h2 className="stencil max-w-3xl text-6xl sm:text-8xl">Put it on the big screen</h2>
          <div className="mt-8 flex flex-wrap items-center gap-6">
            <Button href="/create" size="lg">Make a quiz</Button>
            <Link href="https://github.com/USAR-FOSS/Quizza" className="font-bold underline underline-offset-4">
              Read the source
            </Link>
          </div>
        </section>
      </main>
      <Footer />
    </>
  );
}
