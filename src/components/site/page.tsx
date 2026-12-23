import { Footer } from "@/components/site/footer";
import { Navbar } from "@/components/site/navbar";
import { RoomTheme } from "@/components/live/room-theme";
import { QuizBuddy } from "@/components/ui/quiz-buddy";
import { cn } from "@/lib/utils";

/** A working page: a white sheet laid on the purple room. */
export function Sheet({ className, children }: { className?: string; children: React.ReactNode }) {
  return (
    <>
      <Navbar />
      <div className="sheet page-enter flex-1">
        <main className={cn("mx-auto w-full max-w-4xl px-5 pb-20 pt-12 sm:px-8", className)}>{children}</main>
      </div>
      <Footer />
    </>
  );
}

/** A page with one thing to do. Quip looks over the top of the card when `peek` is set. */
export function Room({ nav = true, peek, className, children }: { nav?: boolean; peek?: "wave" | "thinking" | "happy"; className?: string; children: React.ReactNode }) {
  return (
    <>
      {nav && <Navbar />}
      <RoomTheme theme="grape" className="flex min-h-[70vh] flex-1 flex-col">
        <main className={cn("flex flex-1 flex-col items-center justify-center px-5 py-12", peek && "pt-32", className)}>
          {peek ? (
            <div className="relative flex w-full flex-col items-center">
              <QuizBuddy mood={peek} className="absolute bottom-[calc(100%-2.6rem)] w-40" />
              <div className="light relative flex w-full flex-col items-center">{children}</div>
            </div>
          ) : (
            children
          )}
        </main>
      </RoomTheme>
      {nav && <Footer />}
    </>
  );
}
