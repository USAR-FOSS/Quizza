import { Room } from "@/components/site/page";
import { QuizBuddy } from "@/components/ui/quiz-buddy";
import { Button } from "@/components/ui/button";

export const metadata = { title: "Page not found - quizza" };

export default function NotFound() {
  return (
    <Room className="text-center">
      <QuizBuddy mood="thinking" className="w-52" />
      <h1 className="headline mt-6 text-6xl sm:text-7xl">
        Page not found
      </h1>
      <p className="mb-7 mt-3 text-ink-soft">
        The link may be old, or the quiz was deleted.
      </p>
      <Button href="/">Back to Quizza</Button>
    </Room>
  );
}
