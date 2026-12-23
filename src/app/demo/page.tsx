import { Room } from "@/components/site/page";
import { DemoQuiz } from "@/components/landing/demo-quiz";

export const metadata = { title: "Demo - quizza" };
export default function DemoPage() {
  return (
    <Room>
      <DemoQuiz />
    </Room>
  );
}
