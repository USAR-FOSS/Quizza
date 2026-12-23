import Link from "next/link";
import { Navbar } from "@/components/site/navbar";
import { Footer } from "@/components/site/footer";
import { Button } from "@/components/ui/button";
import { Apart } from "@/components/landing/apart";
import { JoinCard } from "@/components/landing/join-card";
import { LandingPodium, LandingRoom } from "@/components/landing/crowd";
import { Line } from "@/components/landing/line";
import { RoomTheme } from "@/components/live/room-theme";

export default function Home() {
  return (
    <>
      <Navbar />
      <main id="main-content">
        <RoomTheme theme="grape">
          <div className="mx-auto max-w-6xl px-5 pb-12 pt-8 sm:px-8">
            <div>
              <h1 className="stencil text-[clamp(4.2rem,9.4vw,8.1rem)]">The whole room plays</h1>
              <div className="mt-5 flex flex-wrap items-center justify-between gap-x-10 gap-y-5">
                <p className="max-w-xl text-xl">
                  Live quizzes and polls for clubs and classrooms. You put a question on the wall, everyone answers from their phone.
                </p>
                <div className="flex flex-wrap gap-3">
                  <Button href="/create" size="lg">Make a quiz</Button>
                  <Button href="#how-it-works" variant="outline" size="lg">How it works</Button>
                </div>
              </div>
            </div>
            <div className="mt-9">
              <LandingRoom />
            </div>
            <div id="join-room" className="mt-8">
              <JoinCard />
            </div>
          </div>
        </RoomTheme>

        <div className="sheet">
        <section id="how-it-works" className="mx-auto max-w-7xl px-5 py-20 sm:px-8">
          <h2 className="stencil max-w-3xl text-6xl sm:text-7xl">From an idea to a page of marks</h2>
          <div className="mt-10">
            <Line />
          </div>
        </section>

        <section className="px-3 pb-3 sm:px-5 sm:pb-5">
          <div className="mx-auto max-w-7xl rounded-[2rem] bg-paper-2 px-5 py-16 sm:px-14">
            <h2 className="stencil text-6xl sm:text-7xl">One question, taken apart</h2>
            <div className="mt-6">
              <Apart />
            </div>
          </div>
        </section>
        </div>

        <RoomTheme theme="grape">
          <div className="mx-auto grid max-w-6xl items-center gap-8 px-5 pt-16 sm:px-8 lg:grid-cols-[1fr_1.3fr]">
            <div>
              <h2 className="stencil text-6xl sm:text-7xl">Yours to run</h2>
              <p className="mt-4 max-w-md text-xl">
                Quizza is open source. Host it on your own server, connect it through the API and webhooks, and take your quizzes out as plain files.
              </p>
              <div className="mt-6 flex flex-wrap items-center gap-6">
                <Button href="/create" size="lg">Make a quiz</Button>
                <Link href="https://github.com/USAR-FOSS/Quizza" className="font-bold underline underline-offset-4">
                  Read the source
                </Link>
              </div>
            </div>
            <LandingPodium />
          </div>
        </RoomTheme>
      </main>
      <Footer />
    </>
  );
}
