import type { CSSProperties } from "react";
import { roomFor } from "@/lib/rooms";
import { isMediaUrl } from "@/lib/media";
import { COVER_ICON_MAP } from "@/components/ui/quiz-icons";

export function RoomTheme({
  theme,
  className,
  children,
}: {
  theme: string;
  className?: string;
  children: React.ReactNode;
}) {
  const room = roomFor(theme);
  return (
    <div
      className={className}
      style={
        {
          "--color-grape": room.accent,
          "--color-grape-dark": room.accent,
          "--color-paper": room.raised,
          "--color-paper-2": `color-mix(in oklab, ${room.ground} 40%, ${room.raised})`,
          "--color-ink": room.ink,
          "--color-ink-soft": room.soft,
          "--color-edge": room.ink,
          backgroundColor: room.ground,
          color: room.ink,
        } as CSSProperties
      }
    >
      {children}
    </div>
  );
}

export function QuizCover({
  quiz,
}: {
  quiz: {
    title: string;
    coverImage?: string | null;
    iconImage?: string | null;
    coverIcon?: string;
  };
}) {
  const Icon =
    COVER_ICON_MAP[quiz.coverIcon ?? "shapes"] ?? COVER_ICON_MAP.shapes;
  return (
    <div
      className={
        quiz.coverImage && isMediaUrl(quiz.coverImage)
          ? "relative mb-5 overflow-hidden rounded-2xl border border-ink/10"
          : "relative mx-auto mb-3 size-11"
      }
    >
      {quiz.coverImage && isMediaUrl(quiz.coverImage) ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img
          src={quiz.coverImage}
          alt={`Cover for ${quiz.title}`}
          className="max-h-48 w-full object-cover"
          referrerPolicy="no-referrer"
        />
      ) : null}
      <div className="absolute bottom-0 left-0 flex size-11 items-center justify-center overflow-hidden rounded-xl border-2 border-edge bg-paper shadow-pop">
        {quiz.iconImage && isMediaUrl(quiz.iconImage) ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            src={quiz.iconImage}
            alt=""
            className="size-full object-cover"
            referrerPolicy="no-referrer"
          />
        ) : (
          <Icon className="size-6" />
        )}
      </div>
    </div>
  );
}
