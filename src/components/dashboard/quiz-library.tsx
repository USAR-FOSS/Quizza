"use client";
import Link from "next/link";
import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Copy, Loader2, Pencil, Play, Search, ArrowRight } from "lucide-react";
import { coverIcon } from "@/components/ui/quiz-icons";
import { QuizBuddy } from "@/components/ui/quiz-buddy";
import { DeleteQuiz } from "@/components/dashboard/delete-quiz";
import { duplicateQuiz } from "@/lib/actions/quiz";
import { roomFor } from "@/lib/rooms";
import { isMediaUrl } from "@/lib/media";

type Quiz = {
  id: string;
  title: string;
  coverIcon: string;
  theme: string;
  coverImage?: string | null;
  iconImage?: string | null;
  questionCount: number;
  updatedAt: string;
};
export function QuizLibrary({ quizzes }: { quizzes: Quiz[] }) {
  const router = useRouter();
  const [search, setSearch] = useState("");
  const [sort, setSort] = useState("recent");
  const [pending, start] = useTransition();
  const [copying, setCopying] = useState<string>();
  const [error, setError] = useState("");
  const filtered = quizzes
    .filter((q) => q.title.toLowerCase().includes(search.toLowerCase()))
    .sort((a, b) =>
      sort === "name"
        ? a.title.localeCompare(b.title)
        : b.updatedAt.localeCompare(a.updatedAt),
    );
  function copy(id: string) {
    setCopying(id);
    setError("");
    start(async () => {
      try {
        router.push(`/build/${await duplicateQuiz(id)}`);
      } catch (err) {
        setError(
          err instanceof Error ? err.message : "Couldn’t duplicate this quiz.",
        );
      }
    });
  }
  return (
    <section className="mt-10">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <h2 className="stencil text-4xl">On the shelf</h2>
        <div className="flex w-full gap-2 sm:w-auto">
          <label className="flex min-w-0 flex-1 items-center gap-2 rounded-xl border border-ink/20 bg-paper px-3 py-2">
            <Search className="size-4 shrink-0 text-ink-soft" />
            <input
              type="search"
              aria-label="Search quizzes"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search quizzes…"
              className="w-full min-w-0 bg-transparent text-sm outline-none"
            />
          </label>
          <select
            aria-label="Sort quizzes"
            value={sort}
            onChange={(e) => setSort(e.target.value)}
            className="rounded-xl border border-ink/20 bg-paper px-3 text-sm"
          >
            <option value="recent">Recent first</option>
            <option value="name">A → Z</option>
          </select>
        </div>
      </div>
      {error && (
        <p role="alert" className="mt-4 text-sm text-grape-dark">
          {error}
        </p>
      )}
      {!filtered.length ? (
        <div className="mt-6 rounded-3xl border border-dashed border-ink/25 bg-paper p-10 text-center">
          <QuizBuddy className="mx-auto w-32" />
          <h3 className="mt-3 font-display text-xl font-bold">
            {quizzes.length
              ? "No matching quizzes."
              : "Your next great quiz starts here."}
          </h3>
          <p className="mt-2 text-sm text-ink-soft">
            {quizzes.length
              ? "Try searching for a different title."
              : "An icebreaker, a friendly rivalry, a campus classic. What will you make?"}
          </p>
          {!quizzes.length && (
            <Link
              href="/create"
              className="mt-5 inline-flex items-center gap-2 font-bold text-grape"
            >
              Create your first quiz
              <ArrowRight className="size-4" />
            </Link>
          )}
        </div>
      ) : (
        <ul className="mt-5 space-y-4">
          {filtered.map((q) => {
            const Icon = coverIcon(q.coverIcon);
            const room = roomFor(q.theme);
            const picture = [q.iconImage, q.coverImage].find((src) => src && isMediaUrl(src));
            return (
              <li
                key={q.id}
                className="flex flex-col overflow-hidden rounded-2xl border-2 border-edge shadow-pop sm:flex-row"
                style={{ backgroundColor: room.ground, color: room.ink }}
              >
                <Link href={`/build/${q.id}`} className="flex min-w-0 flex-1 items-center gap-4 p-5">
                  {picture ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img src={picture} alt="" loading="lazy" referrerPolicy="no-referrer" className="size-16 shrink-0 rounded-xl border-2 border-edge object-cover" />
                  ) : (
                    <Icon className="size-14 shrink-0" />
                  )}
                  <span className="min-w-0">
                    <span className="stencil block truncate text-4xl sm:text-5xl">{q.title}</span>
                    <span className="block text-sm font-bold" style={{ color: room.soft }}>
                      {q.questionCount} {q.questionCount === 1 ? "question" : "questions"}, updated{" "}
                      {new Date(q.updatedAt).toLocaleDateString("en", { month: "short", day: "numeric", year: "numeric", timeZone: "UTC" })}
                    </span>
                  </span>
                </Link>
                <div className="flex flex-wrap items-center gap-2 bg-paper p-4 text-ink sm:w-80 sm:border-l-2 sm:border-edge">
                  <Link
                    href={`/present/${q.id}`}
                    className="flex h-10 flex-1 items-center justify-center gap-2 rounded-xl border-2 border-edge bg-grape text-sm font-bold text-paper"
                  >
                    <Play className="size-4" />
                    Launch
                  </Link>
                  <Link href={`/build/${q.id}`} className="flex h-10 flex-1 items-center justify-center gap-2 rounded-xl border-2 border-edge text-sm font-bold">
                    <Pencil className="size-4" />
                    Edit
                  </Link>
                  <div className="flex w-full items-center justify-between gap-3 text-sm font-semibold">
                    <button type="button" disabled={pending} onClick={() => copy(q.id)} aria-label={`Duplicate ${q.title}`} className="inline-flex items-center gap-1 underline disabled:opacity-50">
                      {pending && copying === q.id ? <Loader2 className="size-4 animate-spin" /> : <Copy className="size-4" />}
                      Duplicate
                    </button>
                    <a href={`/api/v1/quizzes/${q.id}/export`} className="underline">Export</a>
                    <DeleteQuiz quizId={q.id} title={q.title} />
                  </div>
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}
