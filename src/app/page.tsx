import Image from "next/image";
import Link from "next/link";
import { ArrowUpRight } from "lucide-react";
import { Navbar } from "@/components/site/navbar";
import { Footer } from "@/components/site/footer";
import { Button } from "@/components/ui/button";
import { QuizBuddy } from "@/components/ui/quiz-buddy";
import { Show } from "@/components/landing/show";
import builder from "@/components/landing/builder.webp";
import phone from "@/components/landing/phone.webp";

const more = [
  { title: "Set it as homework.", text: "Pick when it opens and closes. Classes get due dates, extra time and a gradebook.", href: "/classes", hover: "hover:bg-sky focus-visible:bg-sky" },
  { title: "Feed it your notes.", text: "Bring your own AI key and a PDF, a link or a topic. You check every question before anyone sees it.", href: "/create/generate", hover: "hover:bg-coral focus-visible:bg-coral" },
  { title: "Run your own.", text: "Free and open source, with an API, webhooks and plain-file export.", href: "https://github.com/USAR-FOSS/Quizza", hover: "hover:bg-mint focus-visible:bg-mint" },
];

const gutter = "px-5 sm:px-8 lg:px-12";
const big = "headline text-[clamp(3.2rem,9vw,9rem)] leading-[.88]";

export default function Home() {
  return (
    <>
      <Navbar wide />
      <main id="main-content">
        <Show />

        <section className="relative overflow-hidden border-t-2 border-ink bg-sky">
          <div className={`${gutter} grid gap-6 pt-16 lg:grid-cols-[2fr_1fr] lg:items-end lg:pt-24`}>
            <h2 className={big}>You write it here.</h2>
            <p className="max-w-sm text-lg font-medium leading-snug lg:pb-3">Six kinds of question, with pictures, sound and a clock. Tap the circle next to the right answer and you are done.</p>
          </div>
          <div className="relative mt-10 pb-0 lg:mt-14">
            <Image src={builder} alt="The quiz editor, open on a question about berries with Banana marked as the right answer" unoptimized className="ml-5 h-[62vw] max-h-[52rem] w-[150vw] max-w-none rounded-tl-3xl border-l-2 border-t-2 border-ink object-cover object-left-top sm:ml-8 lg:ml-12 lg:h-[50vw] lg:w-full" />
          </div>
        </section>

        <section className="relative border-t-2 border-ink bg-lime">
          <div className={`${gutter} grid items-center gap-12 pt-16 lg:grid-cols-[1.5fr_1fr] lg:pt-0`}>
            <div className="lg:py-28">
              <h2 className={big}>They play it there.</h2>
              <p className="mt-6 max-w-md text-lg font-medium leading-snug">Six digits and a nickname, on whatever phone they have. No app and no account. If the wifi drops, they keep their seat and their score.</p>
            </div>
            <div className="mx-auto h-[26rem] w-72 overflow-hidden rounded-t-[2.75rem] border-[10px] border-b-0 border-ink bg-ink sm:h-[32rem] sm:w-80 lg:-mt-32 lg:h-[46rem] lg:w-[25rem]">
              <Image src={phone} alt="A phone showing the same question, with Banana picked" unoptimized className="w-full rounded-t-[2rem]" />
            </div>
          </div>
        </section>

        <section aria-label="More" className="border-t-2 border-ink bg-ink text-white">
          {more.map(({ title, text, href, hover }) => (
            <Link key={title} href={href} className={`${gutter} ${hover} group grid items-center gap-x-10 gap-y-4 border-b-2 border-white/15 py-10 transition-colors duration-150 last:border-0 hover:text-ink focus-visible:text-ink lg:grid-cols-[3fr_2fr_auto] lg:py-14`}>
              <h2 className="headline text-[clamp(2.6rem,6vw,6rem)]">{title}</h2>
              <p className="max-w-md text-lg font-medium leading-snug">{text}</p>
              <ArrowUpRight className="hidden size-14 transition-transform duration-150 group-hover:-translate-y-1 group-hover:translate-x-1 lg:block" aria-hidden="true" />
            </Link>
          ))}
        </section>

        <section className="overflow-hidden bg-grape text-white">
          <div className={`${gutter} flex flex-col items-start gap-10 pt-20 lg:flex-row lg:items-end lg:justify-between lg:pt-28`}>
            <div className="lg:pb-28">
              <p className="headline text-[clamp(4rem,13vw,13rem)] leading-[.84]">Your turn<br />to ask.</p>
              <Button href="/create" size="lg" variant="lime" className="mt-10">Create a quiz</Button>
            </div>
            <QuizBuddy mood="wave" className="-mb-6 w-64 shrink-0 self-end sm:w-80 lg:w-[30vw]" />
          </div>
        </section>
      </main>
      <Footer wide />
    </>
  );
}
