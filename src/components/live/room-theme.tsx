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
          "--color-paper": room.ground,
          "--color-paper-2": room.raised,
          "--color-ink": room.ink,
          "--color-ink-soft": room.soft,
          background: room.ground,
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
    <div className="relative mb-5 overflow-hidden rounded-2xl border border-ink/10 bg-grape/10">
      {quiz.coverImage && isMediaUrl(quiz.coverImage) ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img
          src={quiz.coverImage}
          alt={`Cover for ${quiz.title}`}
          className="max-h-48 w-full object-cover"
          referrerPolicy="no-referrer"
        />
      ) : (
        <div className="h-16 bg-grape" />
      )}
      <div className="absolute bottom-2 left-3 flex size-11 items-center justify-center overflow-hidden rounded-xl border-2 border-ink bg-paper shadow-pop">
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
