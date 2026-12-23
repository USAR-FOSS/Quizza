"use client";

import { AudienceQna } from "./qna";
import { useEffect, useEffectEvent, useState } from "react";
import Link from "next/link";
import { motion, AnimatePresence } from "motion/react";
import { Play, SkipForward, Square, Loader2, Users, Check, ClockPlus, FastForward, UserX, QrCode, Copy, Maximize2, Pause } from "lucide-react";
import { api } from "@/lib/api-client";
import { useEventStream } from "@/lib/use-event-stream";
import type { HostSnapshot } from "@/lib/realtime/events";
import { COLOR_BG, COLOR_HEX, COLOR_TEXT, type OptionColor } from "@/lib/quiz-constants";
import { Stage, useVerdict } from "@/components/stage/stage";
import type { Player, Scene } from "@/lib/stage-layout";
import { SoundToggle, useSound } from "@/components/stage/sound-toggle";
import type { Cue } from "@/lib/sound";
import { Avatar } from "@/components/ui/avatar";
import { Logo } from "@/components/site/logo";
import { formatJoinCode } from "@/lib/codes";
import { cn } from "@/lib/utils";
import { QuestionMedia } from "@/components/ui/question-media";
import { recoverHostToken } from "@/lib/actions/host";
import { QuizCover, RoomTheme } from "./room-theme";
import { QuizBuddy } from "@/components/ui/quiz-buddy";
import { RoundClock } from "./round-clock";
import { WordCloud } from "@/components/ui/word-cloud";
import { QRCode } from "@/components/ui/qr-code";
import { Dialog } from "@/components/ui/dialog";

const storeKey = (code: string) => `quizza:host:${code}`;

export function Host({ code }: { code: string }) {
  const [hostToken, setHostToken] = useState<string | null>(null);
  const [ready, setReady] = useState(false);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [showQR, setShowQR] = useState(false);
  const [copied, setCopied] = useState(false);
  // The view meant for the wall: no moderation queue and no remove buttons.
  const [projector, setProjector] = useState(false);

  const sound = useSound("host");

  function copyJoinUrl() {
    if (!joinUrl) return;
    navigator.clipboard.writeText(joinUrl).then(() => {
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    }).catch(() => {});
  }

  useEffect(() => {
    let alive = true;
    (async () => {
      const stored = localStorage.getItem(storeKey(code));
      const token = stored ?? (await recoverHostToken(code));
      if (!alive) return;
      if (token) localStorage.setItem(storeKey(code), token);
      setHostToken(token);
      setReady(true);
    })().catch(() => {
      if (alive) setReady(true);
    });
    return () => {
      alive = false;
    };
  }, [code]);

  const url = hostToken ? api.streamUrl(code, { host: hostToken }) : null;
  const { data: snap, connection } = useEventStream<HostSnapshot>(url);

  useHostCues(snap, sound.cue);
  const verdict = useVerdict(snap?.phase === "reveal" ? (snap.question?.id ?? null) : null);
  const reactions = useRecent(snap?.reactions);
  const say = (p: Player): Player => ({ ...p, say: reactions[p.id] });

  async function control(
    action: "start" | "reveal" | "next" | "end" | "extend" | "stop_timer" | "pause" | "resume",
  ) {
    if (!hostToken || busy) return;
    setBusy(true);
    setError("");
    try {
      await api.control(code, hostToken, action);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Couldn’t control the session. Try again.",
      );
    } finally {
      setBusy(false);
    }
  }

  async function handleKick(participantId: string, nickname: string) {
    if (!hostToken || busy) return;
    if (typeof window !== "undefined" && !window.confirm(`Remove ${nickname} from this session?`)) return;
    setBusy(true);
    setError("");
    try {
      await api.kickParticipant(code, hostToken, participantId);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Couldn't remove participant. Try again.",
      );
    } finally {
      setBusy(false);
    }
  }

  function toggleProjector() {
    // Full screen can be refused (iframes, some browsers); the view still applies.
    if (projector && document.fullscreenElement) void document.exitFullscreen();
    if (!projector) void document.documentElement.requestFullscreen?.().catch(() => {});
    setProjector(!projector);
  }

  // Presenter clickers send PageDown; the keys only drive the room in projector view.
  const onKey = useEffectEvent((e: KeyboardEvent) => {
    if (!projector || (e.target as HTMLElement).closest("input, textarea, dialog")) return;
    if (e.key === "Escape") return setProjector(false);
    if (busy || !snap) return;
    const primary = ({ lobby: "start", question: "stop_timer", reveal: "next" } as const)[snap.phase as "lobby"];
    if ((e.key === "PageDown" || e.key === "ArrowRight") && primary && (snap.phase !== "lobby" || snap.participantCount > 0)) {
      e.preventDefault();
      void control(primary);
    }
    if (e.key === "p" && snap.phase === "question") void control(snap.question?.pausedRemainingSec != null ? "resume" : "pause");
  });
  useEffect(() => {
    const key = (e: KeyboardEvent) => onKey(e);
    const left = () => !document.fullscreenElement && setProjector(false);
    document.addEventListener("keydown", key);
    document.addEventListener("fullscreenchange", left);
    return () => {
      document.removeEventListener("keydown", key);
      document.removeEventListener("fullscreenchange", left);
    };
  }, []);

  if (ready && !hostToken) {
    return (
      <Shell>
        <Card>
          <h1 className="font-display text-2xl font-extrabold text-ink">
            Not the host
          </h1>
          <p className="mt-2 text-ink-soft">
            This browser does not hold the host key for room{" "}
            {formatJoinCode(code)}. Launch the session from the quiz editor to
            control it.
          </p>
        </Card>
      </Shell>
    );
  }

  if (!snap) {
    return (
      <Shell>
        <div className="text-center">
          <Loader2 className="mx-auto size-8 animate-spin text-grape" />
          <p role="status" className="mt-4 text-sm text-ink-soft">
            {connection === "reconnecting"
              ? "Reconnecting to your room… Check your connection."
              : "Getting your room ready…"}
          </p>
        </div>
      </Shell>
    );
  }

  const joinUrl =
    typeof window !== "undefined"
      ? `${window.location.origin}/play/${code}`
      : "";
  const q = snap.question;
  const paused = q?.pausedRemainingSec != null;
  const isLast = q ? q.index + 1 >= q.total : false;

  return (
    <RoomTheme
      theme={snap.quiz.theme}
      className="flex min-h-screen flex-col bg-paper-2"
    >
      {connection === "reconnecting" && (
        <p
          role="status"
          className="bg-sun/20 p-3 text-center text-sm font-semibold"
        >
          Connection interrupted. Reconnecting to your room…
        </p>
      )}
      <header className="flex h-16 items-center justify-between border-b-2 border-ink/10 bg-paper px-5">
        <Logo className="h-7" />
        <div className="flex items-center gap-3 sm:gap-4">
          <button
            type="button"
            onClick={() => setShowQR(true)}
            title="Display QR code"
            className="flex items-center gap-1.5 rounded-xl border-2 border-edge bg-paper px-3 py-1.5 font-display text-sm font-bold text-ink shadow-pop transition-transform hover:-translate-y-0.5 active:translate-y-[1px] active:shadow-none"
          >
            <QrCode className="size-4 text-grape" />
            <span className="hidden sm:inline">QR Code</span>
          </button>
          <span className="flex items-center gap-1.5 font-display text-sm font-bold text-ink-soft">
            <Users className="size-4" />
            {snap.participantCount}
          </span>
          <SoundToggle sound={sound} />
          <button
            type="button"
            onClick={toggleProjector}
            aria-label="Projector view"
            aria-pressed={projector}
            title="Projector view. PageDown or right arrow advances, P pauses, Escape leaves."
            className="hidden size-11 items-center justify-center rounded-xl border-2 border-edge bg-paper text-ink shadow-pop sm:flex"
          >
            <Maximize2 className="size-5" />
          </button>
          {snap.phase !== "ended" && snap.phase !== "lobby" && (
            <button
              onClick={() => control("end")}
              className="flex items-center gap-1.5 rounded-xl border-2 border-edge bg-paper px-3 py-1.5 font-display text-sm font-bold text-ink shadow-pop transition-transform hover:-translate-y-0.5"
            >
              <Square className="size-4" />
              End
            </button>
          )}
        </div>
      </header>

      {showQR && (
        <Dialog title="Scan to join" onClose={() => setShowQR(false)}>
          <div className="flex flex-col items-center text-center">
            <QRCode value={joinUrl} size={260} className="mx-auto" />
            <p className="mt-4 font-display text-xs font-bold text-grape">
              Room code
            </p>
            <p className="font-mono text-4xl font-extrabold tracking-wider text-ink sm:text-5xl">
              {formatJoinCode(code)}
            </p>
            <p className="mt-2 text-sm text-ink-soft">
              Scan with your phone camera or visit{" "}
              <span className="font-mono font-bold text-ink">{joinUrl}</span>
            </p>
            <button
              type="button"
              onClick={copyJoinUrl}
              className="mt-5 inline-flex items-center gap-2 rounded-xl border-2 border-edge bg-grape px-5 py-2.5 font-display text-sm font-bold text-white shadow-pop transition-transform hover:-translate-y-0.5 active:translate-y-[2px] active:shadow-none"
            >
              {copied ? (
                <>
                  <Check className="size-4 text-[#0c5f48]" strokeWidth={3} />
                  Link copied!
                </>
              ) : (
                <>
                  <Copy className="size-4" />
                  Copy room link
                </>
              )}
            </button>
          </div>
        </Dialog>
      )}

      <main className="mx-auto flex w-full max-w-7xl flex-1 flex-col px-5 py-4">
        <div className="flex min-h-[calc(100dvh-6rem)] flex-col">
        {error && (
          <p
            role="alert"
            className="mb-4 rounded-xl bg-coral/10 p-3 text-sm font-semibold"
          >
            {error}
          </p>
        )}
        {busy && (
          <p role="status" className="mb-3 text-center text-sm text-ink-soft">
            Updating the room…
          </p>
        )}
        <AnimatePresence mode="wait">
          {snap.phase === "lobby" && (
            <Lobby
              key="lobby"
              code={code}
              joinUrl={joinUrl}
              snap={snap}
              say={say}
              onStart={() => control("start")}
              onKick={projector ? undefined : handleKick}
              onOpenQR={() => setShowQR(true)}
              copied={copied}
              onCopy={copyJoinUrl}
            />
          )}

          {snap.phase === "question" && q && (
            <motion.div key={`q-${q.id}`} initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} className="flex flex-1 flex-col">
              <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between sm:gap-6">
                <h1 className="headline min-w-0 wrap-anywhere text-[clamp(2.25rem,5vw,4.5rem)]">{q.prompt}</h1>
                <p className="headline shrink-0 text-right text-5xl tabular-nums sm:text-7xl">
                  {snap.answeredCount}
                  <span className="text-ink-soft">/{snap.participantCount}</span>
                  <span className="mt-3 block font-sans text-base tracking-normal font-bold normal-case leading-tight text-ink-soft">
                    answered, question {q.index + 1} of {q.total}
                  </span>
                </p>
              </div>
              <QuestionMedia url={q.mediaUrl} />
              {q.options.length > 0 && (
                <div className="mt-4 grid gap-3 sm:grid-cols-2">
                  {q.options.map((o, i) => (
                    <div
                      key={o.id}
                      className={cn(
                        "flex min-h-16 items-center gap-4 rounded-2xl border-2 border-[#201c35] px-4 py-2 text-[clamp(1.25rem,2.2vw,2rem)] font-bold leading-tight",
                        COLOR_BG[(o.color as OptionColor) ?? "grape"],
                        COLOR_TEXT[(o.color as OptionColor) ?? "grape"],
                      )}
                    >
                      <span className="headline text-[1.8em]">{letter(i)}</span>
                      {o.label}
                    </div>
                  ))}
                </div>
              )}
              <Stage
                className="min-h-56 flex-1"
                label={`${snap.answeredCount} of ${snap.participantCount} players have answered`}
                scene={{ mode: "crowd", players: snap.leaderboard.map(person).map(say), answered: snap.answeredIds ?? [] }}
              />
              <RoundClock key={q.id} startedAt={q.startedAt} seconds={q.timeLimitSec} clockOffsetMs={snap.clockOffsetMs} pausedSec={q.pausedRemainingSec} />
              <div className="mt-3 flex flex-wrap justify-end gap-2">
                <button type="button" onClick={() => control(paused ? "resume" : "pause")} disabled={busy} className={quiet}>
                  {paused ? <Play className="size-4" /> : <Pause className="size-4" />}
                  {paused ? "Resume" : "Pause"}
                </button>
                <button type="button" onClick={() => control("extend")} disabled={busy || paused} className={quiet}>
                  <ClockPlus className="size-4" />
                  +15s
                </button>
                <button type="button" onClick={() => control("stop_timer")} disabled={busy} className={quiet}>
                  <FastForward className="size-4" />
                  End timer now
                </button>
              </div>
            </motion.div>
          )}

          {snap.phase === "reveal" && q && (
            <motion.div key={`r-${q.id}`} initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} className="flex flex-1 flex-col">
              <h1 className="headline text-[clamp(2rem,4vw,3.5rem)]">{q.prompt}</h1>
              <QuestionMedia url={q.mediaUrl} />
              {q.options.length > 0 && (
                <>
                  <Stage
                    className="min-h-72 flex-1"
                    label={`Answers: ${q.options.map((o) => `${o.label} ${countFor(snap, o.id)}`).join(", ")}`}
                    scene={sayAll(revealScene(snap), say)}
                  />
                  <div className="grid gap-2" style={{ gridTemplateColumns: `repeat(${q.options.length}, minmax(0, 1fr))` }}>
                    {q.options.map((o, i) => {
                      const count = countFor(snap, o.id);
                      const total = snap.reveal?.totalAnswers ?? 0;
                      const correct = verdict && o.id === snap.correctOptionId;
                      const lost = verdict && snap.correctOptionId !== null && !correct;
                      return (
                        <div
                          key={o.id}
                          className={cn(
                            "rounded-2xl border-2 border-[#201c35] px-2 py-2 text-center text-[#201c35] transition-opacity",
                            COLOR_BG[(o.color as OptionColor) ?? "grape"],
                            lost && "opacity-70 saturate-50",
                            correct && "shadow-pop-lg ring-4 ring-ink",
                          )}
                        >
                          <p className="headline text-4xl sm:text-5xl">
                            {letter(i)} {count}
                          </p>
                          <p className="break-words font-bold leading-tight sm:text-xl">{o.label}</p>
                          <p className="mt-1 flex items-center justify-center gap-1 text-sm font-bold">
                            {correct && <Check className="size-4" strokeWidth={3} />}
                            {correct ? "Correct" : `${total ? Math.round((count / total) * 100) : 0}%`}
                          </p>
                        </div>
                      );
                    })}
                  </div>
                </>
              )}
              {q.type === "word_cloud" && (
                <WordCloud values={snap.reveal?.textValues ?? []} />
              )}
              {q.type === "open_text" && (
                <div className="mt-4 space-y-2">
                  {snap.reveal?.textValues.map((text, i) => (
                    <p
                      key={i}
                      className="rounded-xl border border-ink/15 bg-paper p-3 text-sm"
                    >
                      {text}
                    </p>
                  ))}
                </div>
              )}
              {q.type === "scale" && (
                <p className="mt-6 text-center font-display text-xl">
                  Room average:{" "}
                  <strong>
                    {snap.reveal?.numberAverage?.toFixed(1) ??
                      "No responses yet"}
                  </strong>
                </p>
              )}

              <div className="mt-3 flex justify-end">
                <button type="button" onClick={() => control("next")} disabled={busy} className={quiet}>
                  <SkipForward className="size-4" />
                  {isLast ? "Finish" : "Next question"}
                </button>
              </div>
              <MiniBoard snap={snap} onKick={projector ? undefined : handleKick} />
            </motion.div>
          )}

          {snap.phase === "ended" && (
            <motion.div key="end" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} className="flex flex-1 flex-col text-center">
              <h1 className="headline text-[clamp(3rem,8vw,6rem)]">
                {snap.quiz.polling || !snap.leaderboard[0] ? "That is a wrap" : `${snap.leaderboard[0].nickname} takes it`}
              </h1>
              <Stage
                className="min-h-80 flex-1"
                label="Podium"
                scene={
                  snap.quiz.polling
                    ? { mode: "crowd", players: snap.leaderboard.map(person).map(say) }
                    : {
                        mode: "podium",
                        top: snap.leaderboard.slice(0, 3).map((e) => say({ ...person(e), note: `${e.score} pts` })),
                        rest: snap.leaderboard.slice(3).map(person).map(say),
                      }
                }
              />
              <div className="flex justify-end">
                <Link href={`/results/${code}`} className={quiet}>
                  View full results & export
                </Link>
              </div>
              {!snap.quiz.polling && <MiniBoard snap={snap} rest onKick={projector ? undefined : handleKick} />}
            </motion.div>
          )}
        </AnimatePresence>
        </div>
        <ul aria-live="polite" className="pointer-events-none fixed bottom-4 left-4 z-30 space-y-1">
          {Object.entries(reactions)
            .slice(-4)
            .map(([id, text]) => (
              <li key={id} className="rounded-lg border-2 border-[#201c35] bg-[#ffc64d] px-3 py-1 text-lg font-bold text-[#201c35]">
                {snap.leaderboard.find((e) => e.participantId === id)?.nickname ?? snap.onlineParticipants.find((e) => e.participantId === id)?.nickname ?? "Someone"}: {text}
              </li>
            ))}
        </ul>
        {hostToken && !projector && <div className="mt-10"><AudienceQna code={code} hostToken={hostToken} /></div>}
      </main>
    </RoomTheme>
  );
}

function Lobby({
  code,
  joinUrl,
  snap,
  say,
  onStart,
  onKick,
  onOpenQR,
  copied,
  onCopy,
}: {
  code: string;
  joinUrl: string;
  snap: HostSnapshot;
  say: (p: Player) => Player;
  onStart: () => void;
  onKick?: (participantId: string, nickname: string) => void;
  onOpenQR: () => void;
  copied: boolean;
  onCopy: () => void;
}) {
  return (
    <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} className="flex flex-1 flex-col text-center">
      <QuizCover quiz={snap.quiz} />
      <h1 className="headline text-[clamp(2.5rem,6vw,4.5rem)]">
        {snap.quiz.title}
      </h1>

      <div className="mx-auto my-3 flex flex-col items-center justify-center gap-4 sm:flex-row sm:gap-8">
        <button
          type="button"
          onClick={onOpenQR}
          title="Click to expand QR code"
          className="group relative cursor-pointer transition-transform hover:scale-105 active:scale-100"
        >
          <QRCode value={joinUrl} size={150} />
          <span className="absolute bottom-2 right-2 flex items-center gap-1 rounded-lg border border-ink bg-paper px-2 py-0.5 text-xs font-bold text-ink opacity-90 shadow-sm transition-opacity group-hover:opacity-100">
            <Maximize2 className="size-3 text-grape" />
            Expand
          </span>
        </button>

        <div className="text-center sm:text-left">
          <p className="font-display text-xs font-bold text-grape">
            Join at
          </p>
          <p className="mt-0.5 break-all font-display text-base font-bold text-ink">
            {joinUrl}
          </p>
          <p className="headline mt-2 text-[clamp(4rem,10vw,8rem)] tabular-nums text-ink">
            {formatJoinCode(code)}
          </p>
          <button
            type="button"
            onClick={onCopy}
            className="mt-2 inline-flex items-center gap-1.5 rounded-xl border-2 border-edge bg-paper px-3 py-1 font-display text-xs font-bold text-ink shadow-pop transition-transform hover:-translate-y-0.5 active:translate-y-[1px] active:shadow-none"
          >
            {copied ? (
              <>
                <Check className="size-3.5 text-[#0c5f48]" strokeWidth={3} />
                Link copied!
              </>
            ) : (
              <>
                <Copy className="size-3.5" />
                Copy room link
              </>
            )}
          </button>
        </div>
      </div>

      <p className="text-lg font-bold text-ink-soft">
        {snap.participantCount} {snap.participantCount === 1 ? "player" : "players"} joined
      </p>
      {snap.participantCount === 0 ? (
        <p className="flex min-h-56 flex-1 items-center justify-center text-xl text-ink-soft">The stage is yours. Send out the invite.</p>
      ) : (
        <Stage
          className="min-h-56 flex-1"
          label={`${snap.participantCount} players on stage`}
          scene={{ mode: "crowd", players: snap.onlineParticipants.map(person).map(say) }}
          onKick={onKick}
        />
      )}
      <button
        onClick={onStart}
        disabled={snap.participantCount === 0}
        className="mx-auto mt-2 inline-flex h-14 items-center justify-center gap-2 rounded-2xl border-2 border-edge bg-grape px-8 font-display text-lg font-bold text-white shadow-pop transition-transform hover:-translate-y-0.5 active:translate-y-[3px] active:shadow-none disabled:opacity-50"
      >
        <Play className="size-5 fill-current" />
        Start quiz
      </button>
    </motion.div>
  );
}

function MiniBoard({
  snap,
  rest,
  onKick,
}: {
  snap: HostSnapshot;
  rest?: boolean;
  onKick?: (participantId: string, nickname: string) => void;
}) {
  const list = rest ? snap.leaderboard.slice(3, 10) : snap.leaderboard.slice(0, 5);
  if (list.length === 0) return null;
  return (
    <div className="mx-auto mt-6 max-w-md space-y-2 text-left">
      {list.map((e) => (
        <div
          key={e.participantId}
          className="group flex items-center gap-3 rounded-2xl border-2 border-edge bg-paper p-2.5 shadow-pop"
        >
          <span className="w-6 text-center font-display font-extrabold text-ink-soft">
            {e.rank}
          </span>
          <Avatar
            name={e.nickname}
            color={e.avatarColor}
            src={e.avatarUrl}
            size="sm"
          />
          <span className="min-w-0 flex-1 truncate font-display font-bold text-ink">
            {e.nickname}{e.teamName && <span className="ml-2 font-sans text-xs font-medium text-ink-soft">{e.teamName}</span>}
          </span>
          <span className="font-display font-extrabold text-ink">
            {e.score}
          </span>
          {onKick && (
            <button
              type="button"
              onClick={() => onKick(e.participantId, e.nickname)}
              title={`Remove ${e.nickname}`}
              aria-label={`Remove ${e.nickname}`}
              className="hidden size-6 items-center justify-center rounded-lg border border-ink/20 text-ink-soft transition-colors hover:border-coral hover:bg-coral hover:text-white group-hover:flex focus:flex"
            >
              <UserX className="size-3.5" />
            </button>
          )}
        </div>
      ))}
    </div>
  );
}

const letter = (i: number) => String.fromCharCode(65 + i);
const blockColor = (color: string | null) => COLOR_HEX[color as OptionColor] ?? COLOR_HEX.grape;
const person = (p: { participantId: string; nickname: string; avatarColor: string; avatarUrl?: string | null }): Player => ({
  photo: p.avatarUrl,
  id: p.participantId,
  name: p.nickname,
  color: blockColor(p.avatarColor),
});
const countFor = (snap: HostSnapshot, optionId: string) => snap.reveal?.tallies.find((t) => t.optionId === optionId)?.count ?? 0;
const quiet =
  "inline-flex h-10 items-center gap-1.5 rounded-xl border-2 border-ink/30 px-4 text-sm font-bold text-ink-soft hover:border-ink hover:text-ink disabled:opacity-50";

/** Everyone walks to the platform they chose. Polls are anonymous, so there only the counts are cast. */
function revealScene(snap: HostSnapshot): Scene {
  const options = snap.question!.options;
  const correct = options.findIndex((o) => o.id === snap.correctOptionId);
  const players = snap.quiz.polling
    ? options.flatMap((o, pad) => Array.from({ length: countFor(snap, o.id) }, (_, i) => ({ id: `${o.id}:${i}`, color: blockColor(o.color), pad })))
    : snap.leaderboard.map((e) => {
        const pad = options.findIndex((o) => o.id === snap.picks?.[e.participantId]);
        return { ...person(e), pad: pad < 0 ? null : pad };
      });
  return { mode: "bins", players, correct: correct < 0 ? null : correct, pads: options.map((o, i) => ({ label: letter(i), color: blockColor(o.color) })) };
}

/** Reactions fade after a few seconds. */
function useRecent(all: HostSnapshot["reactions"]) {
  const [now, setNow] = useState(0);
  useEffect(() => {
    if (!all) return;
    const tick = () => setNow(Date.now());
    const first = setTimeout(tick, 0);
    const later = setTimeout(tick, 4100);
    return () => {
      clearTimeout(first);
      clearTimeout(later);
    };
  }, [all]);
  return Object.fromEntries(Object.entries(all ?? {}).flatMap(([id, r]) => (now - r.at < 4000 ? [[id, r.text]] : [])));
}

function sayAll(scene: Scene, say: (p: Player) => Player): Scene {
  return scene.mode === "bins" ? { ...scene, players: scene.players.map((p) => ({ ...say(p), pad: p.pad })) } : scene;
}

/** Sounds follow the room: arrivals, the last five seconds, the reveal, the finish. */
function useHostCues(snap: (HostSnapshot & { clockOffsetMs?: number }) | null, cue: (c: Cue) => void) {
  const count = snap?.participantCount ?? 0;
  const phase = snap?.phase;
  const startedAt = snap?.question?.startedAt;
  const seconds = snap?.question?.timeLimitSec ?? 0;
  const paused = snap?.question?.pausedRemainingSec != null;
  const offset = snap?.clockOffsetMs ?? 0;
  const play = useEffectEvent(cue);

  useEffect(() => {
    if (phase === "lobby" && count > 0) play("join");
  }, [count, phase]);
  useEffect(() => {
    if (phase === "reveal") play("reveal");
    if (phase === "ended") play("win");
  }, [phase]);
  useEffect(() => {
    if (phase !== "question" || !startedAt || paused) return;
    const left = Date.parse(startedAt) + seconds * 1000 - (Date.now() + offset);
    const timers = [5, 4, 3, 2, 1].filter((n) => left > n * 1000).map((n) => setTimeout(() => play("tick"), left - n * 1000));
    return () => timers.forEach(clearTimeout);
  }, [phase, startedAt, seconds, offset, paused]);
}

function Shell({ children }: { children: React.ReactNode }) {
  return (
    <RoomTheme theme="grape" className="flex min-h-screen items-center justify-center px-5 pt-20">
      {children}
    </RoomTheme>
  );
}

function Card({ children }: { children: React.ReactNode }) {
  return (
    <div className="relative w-full max-w-md">
      <QuizBuddy mood="thinking" className="absolute bottom-[calc(100%-2.6rem)] left-1/2 w-40 -translate-x-1/2" />
      <div className="relative rounded-3xl border-2 border-edge bg-paper-2 p-8 shadow-pop-lg text-center">{children}</div>
    </div>
  );
}
