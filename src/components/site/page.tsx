import { Footer } from "@/components/site/footer";
import { Navbar } from "@/components/site/navbar";
import { QuizBuddy } from "@/components/ui/quiz-buddy";
import { cn } from "@/lib/utils";

/** A working page: one column on plain paper. */
export function Sheet({ className, children }: { className?: string; children: React.ReactNode }) {
  return (
    <>
      <Navbar />
      <main className={cn("page-enter mx-auto w-full max-w-4xl flex-1 px-5 pb-20 pt-12 sm:px-8", className)}>{children}</main>
      <Footer />
    </>
  );
}

/** A page with one thing to do. Quip looks over the top of the card when `peek` is set. */
export function Room({ nav = true, peek, className, children }: { nav?: boolean; peek?: "wave" | "thinking" | "happy"; className?: string; children: React.ReactNode }) {
  return (
    <>
      {nav && <Navbar />}
      <main className={cn("bg-dots flex min-h-[70vh] flex-1 flex-col items-center justify-center px-5 py-12", peek && "pt-32", className)}>
        {peek ? (
          <div className="relative flex w-full flex-col items-center">
            <QuizBuddy mood={peek} className="absolute bottom-[calc(100%-2.6rem)] w-40" />
            <div className="relative flex w-full flex-col items-center">{children}</div>
          </div>
        ) : (
          children
        )}
      </main>
      {nav && <Footer />}
    </>
  );
}
