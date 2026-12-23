"use client";

import { AudienceQna } from "./qna";
import { useEffect, useEffectEvent, useState } from "react";
import Link from "next/link";
import { motion, AnimatePresence } from "motion/react";
import { Play, SkipForward, Square, Loader2, Users, Check, ClockPlus, FastForward, UserX, QrCode, Copy, Maximize2 } from "lucide-react";
import { api } from "@/lib/api-client";
import { useEventStream } from "@/lib/use-event-stream";
import type { HostSnapshot } from "@/lib/realtime/events";
import { COLOR_BG, COLOR_HEX, COLOR_TEXT, type OptionColor } from "@/lib/quiz-constants";
import { Stage } from "@/components/stage/stage";
import { SoundToggle, useSound } from "@/components/stage/sound-toggle";
import type { Cue } from "@/lib/sound";
import { Avatar } from "@/components/ui/avatar";
import { Logo } from "@/components/site/logo";
import { formatJoinCode } from "@/lib/codes";
import { cn } from "@/lib/utils";
import { QuestionMedia } from "@/components/ui/question-media";
import { recoverHostToken } from "@/lib/actions/host";
import { LobbyCrowd } from "./lobby-crowd";
import { QuizCover, RoomTheme } from "./room-theme";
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

  async function control(
    action: "start" | "reveal" | "next" | "end" | "extend" | "stop_timer",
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
            className="flex items-center gap-1.5 rounded-xl border-2 border-ink bg-paper px-3 py-1.5 font-display text-sm font-bold text-ink shadow-pop transition-transform hover:-translate-y-0.5 active:translate-x-[1px] active:translate-y-[1px] active:shadow-none"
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
            onClick={() => void (document.fullscreenElement ? document.exitFullscreen() : document.documentElement.requestFullscreen())}
            aria-label="Projector full screen"
            className="hidden size-11 items-center justify-center rounded-xl border-2 border-ink bg-paper text-ink shadow-pop sm:flex"
          >
            <Maximize2 className="size-5" />
          </button>
          {snap.phase !== "ended" && snap.phase !== "lobby" && (
            <button
              onClick={() => control("end")}
              className="flex items-center gap-1.5 rounded-xl border-2 border-ink bg-paper px-3 py-1.5 font-display text-sm font-bold text-ink shadow-pop transition-transform hover:-translate-y-0.5"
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
            <p className="mt-4 font-display text-xs font-bold uppercase tracking-widest text-grape">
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
              className="mt-5 inline-flex items-center gap-2 rounded-xl border-2 border-ink bg-grape px-5 py-2.5 font-display text-sm font-bold text-paper shadow-pop transition-transform hover:-translate-y-0.5 active:translate-x-[2px] active:translate-y-[2px] active:shadow-none"
            >
              {copied ? (
                <>
                  <Check className="size-4 text-mint" strokeWidth={3} />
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

      <main className="mx-auto flex w-full max-w-6xl flex-1 flex-col justify-center px-5 py-6">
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
              onStart={() => control("start")}
              onKick={handleKick}
              onOpenQR={() => setShowQR(true)}
              copied={copied}
              onCopy={copyJoinUrl}
            />
          )}

          {snap.phase === "question" && q && (
            <motion.div
              key={`q-${q.id}`}
              initial={{ opacity: 0, y: 16 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0 }}
            >
              <div className="flex items-end justify-between gap-4 font-bold">
                <span className="text-lg text-ink-soft">
                  Question {q.index + 1} of {q.total}
                </span>
                <span className="stencil text-4xl tabular-nums sm:text-6xl">
                  {snap.answeredCount}
                  <span className="text-ink-soft">/{snap.participantCount}</span> in
                </span>
              </div>
              <h1 className="stencil mt-4 text-[clamp(2.5rem,6vw,5.5rem)]">{q.prompt}</h1>
              <QuestionMedia url={q.mediaUrl} />
              {q.options.length > 0 && (
                <div className="mt-6 grid gap-3 sm:grid-cols-2">
                  {q.options.map((o, i) => (
                    <div
                      key={o.id}
                      className={cn(
                        "flex min-h-20 items-center gap-4 rounded-2xl border-2 border-[#16130f] px-4 py-3 text-[clamp(1.25rem,2.4vw,2.25rem)] font-bold leading-tight",
                        COLOR_BG[(o.color as OptionColor) ?? "grape"],
                        COLOR_TEXT[(o.color as OptionColor) ?? "grape"],
                      )}
                    >
                      <span className="stencil text-[1.8em]">{letter(i)}</span>
                      {o.label}
                    </div>
                  ))}
                </div>
              )}
              <Stage
                className="h-[22vh] min-h-32"
                label={`${snap.answeredCount} of ${snap.participantCount} players have answered`}
                scene={{ mode: "crowd", colors: snap.leaderboard.map((e) => blockColor(e.avatarColor)), answered: snap.answeredCount }}
              />
              <RoundClock
                key={q.id}
                startedAt={q.startedAt}
                seconds={q.timeLimitSec}
                clockOffsetMs={snap.clockOffsetMs}
              />
              <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
                <button
                  type="button"
                  onClick={() => control("extend")}
                  disabled={busy}
                  className="inline-flex items-center gap-1.5 rounded-xl border-2 border-ink bg-paper px-4 py-2 font-display text-sm font-bold text-ink shadow-pop transition-transform hover:-translate-y-0.5 active:translate-x-[2px] active:translate-y-[2px] active:shadow-none disabled:opacity-50"
                >
                  <ClockPlus className="size-4 text-grape" />
                  <span>+15s More Time</span>
                </button>
                <button
                  type="button"
                  onClick={() => control("stop_timer")}
                  disabled={busy}
                  className="inline-flex items-center gap-1.5 rounded-xl border-2 border-ink bg-grape px-4 py-2 font-display text-sm font-bold text-paper shadow-pop transition-transform hover:-translate-y-0.5 active:translate-x-[2px] active:translate-y-[2px] active:shadow-none disabled:opacity-50"
                >
                  <FastForward className="size-4" />
                  <span>End timer now</span>
                </button>
              </div>
            </motion.div>
          )}

          {snap.phase === "reveal" && q && (
            <motion.div
              key={`r-${q.id}`}
              initial={{ opacity: 0, y: 16 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0 }}
            >
              <h1 className="stencil text-[clamp(2rem,4vw,3.5rem)]">{q.prompt}</h1>
              <QuestionMedia url={q.mediaUrl} />
              {q.options.length > 0 && (
                <>
                <Stage
                  className="h-[40vh] min-h-56"
                  label={`Answers: ${q.options.map((o) => `${o.label} ${snap.reveal?.tallies.find((t) => t.optionId === o.id)?.count ?? 0}`).join(", ")}`}
                  scene={{
                    mode: "bins",
                    colors: [],
                    correct: snap.correctOptionId ? q.options.findIndex((o) => o.id === snap.correctOptionId) : null,
                    bins: q.options.map((o) => ({
                      count: snap.reveal?.tallies.find((t) => t.optionId === o.id)?.count ?? 0,
                      color: blockColor(o.color),
                    })),
                  }}
                />
                <div className="grid gap-2" style={{ gridTemplateColumns: `repeat(${q.options.length}, minmax(0, 1fr))` }}>
                  {q.options.map((o, i) => {
                    const count = snap.reveal?.tallies.find((t) => t.optionId === o.id)?.count ?? 0;
                    const total = snap.reveal?.totalAnswers ?? 0;
                    const correct = o.id === snap.correctOptionId;
                    return (
                      <div
                        key={o.id}
                        className={cn(
                          "rounded-2xl border-2 px-2 py-3 text-center",
                          correct ? "border-[#16130f] text-[#16130f] " + COLOR_BG[(o.color as OptionColor) ?? "grape"] : "border-ink/30",
                        )}
                      >
                        <p className="stencil text-4xl sm:text-6xl">
                          {letter(i)} {count}
                        </p>
                        <p className="break-words font-bold leading-tight sm:text-xl">{o.label}</p>
                        <p className="mt-1 flex items-center justify-center gap-1 text-sm font-bold">
                          {correct && <Check className="size-4" strokeWidth={3} />}
                          {correct ? "Correct" : total ? `${Math.round((count / total) * 100)}%` : "0%"}
                        </p>
                      </div>
                    );
                  })}
                </div>
                </>
              )}

              <MiniBoard snap={snap} onKick={handleKick} />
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

              <button
                onClick={() => control("next")}
                className="mt-6 flex h-14 w-full items-center justify-center gap-2 rounded-2xl border-2 border-ink bg-grape font-display text-lg font-bold text-paper shadow-pop transition-transform hover:-translate-y-0.5 active:translate-x-[3px] active:translate-y-[3px] active:shadow-none"
              >
                <SkipForward className="size-5" />
                {isLast ? "Finish" : "Next question"}
              </button>
            </motion.div>
          )}

          {snap.phase === "ended" && (
            <motion.div
              key="end"
              initial={{ opacity: 0, y: 16 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0 }}
              className="text-center"
            >
              <h1 className="stencil text-[clamp(3rem,8vw,6rem)]">
                {snap.quiz.polling || !snap.leaderboard[0] ? "That is a wrap" : `${snap.leaderboard[0].nickname} takes it`}
              </h1>
              {!snap.quiz.polling && snap.leaderboard.length > 0 && <Podium board={snap.leaderboard} />}
              <MiniBoard snap={snap} full onKick={handleKick} />
              <Link
                href={`/results/${code}`}
                className="mt-6 inline-flex h-12 items-center justify-center rounded-2xl border-2 border-ink bg-paper px-6 font-display font-bold text-ink shadow-pop transition-transform hover:-translate-y-0.5"
              >
                View full results & export
              </Link>
            </motion.div>
          )}
        </AnimatePresence>
        {hostToken && <div className="mt-10"><AudienceQna code={code} hostToken={hostToken} /></div>}
      </main>
    </RoomTheme>
  );
}

function Lobby({
  code,
  joinUrl,
  snap,
  onStart,
  onKick,
  onOpenQR,
  copied,
  onCopy,
}: {
  code: string;
  joinUrl: string;
  snap: HostSnapshot;
  onStart: () => void;
  onKick?: (participantId: string, nickname: string) => void;
  onOpenQR: () => void;
  copied: boolean;
  onCopy: () => void;
}) {
  return (
    <motion.div
      initial={{ opacity: 0, y: 16 }}
      animate={{ opacity: 1, y: 0 }}
      exit={{ opacity: 0 }}
      className="text-center"
    >
      <QuizCover quiz={snap.quiz} />
      <h1 className="stencil mb-4 text-[clamp(2.5rem,7vw,5rem)]">
        {snap.quiz.title}
      </h1>

      <div className="mx-auto my-6 flex flex-col items-center justify-center gap-4 sm:flex-row sm:gap-8">
        <button
          type="button"
          onClick={onOpenQR}
          title="Click to expand QR code"
          className="group relative cursor-pointer transition-transform hover:scale-105 active:scale-100"
        >
          <QRCode value={joinUrl} size={170} />
          <span className="absolute bottom-2 right-2 flex items-center gap-1 rounded-lg border border-ink bg-paper px-2 py-0.5 text-xs font-bold text-ink opacity-90 shadow-sm transition-opacity group-hover:opacity-100">
            <Maximize2 className="size-3 text-grape" />
            Expand
          </span>
        </button>

        <div className="text-center sm:text-left">
          <p className="font-display text-xs font-bold uppercase tracking-widest text-grape">
            Join at
          </p>
          <p className="mt-0.5 break-all font-display text-base font-bold text-ink">
            {joinUrl}
          </p>
          <p className="stencil mt-2 text-[clamp(4rem,12vw,9rem)] tabular-nums text-ink">
            {formatJoinCode(code)}
          </p>
          <button
            type="button"
            onClick={onCopy}
            className="mt-2 inline-flex items-center gap-1.5 rounded-xl border-2 border-ink bg-paper px-3 py-1 font-display text-xs font-bold text-ink shadow-pop transition-transform hover:-translate-y-0.5 active:translate-x-[1px] active:translate-y-[1px] active:shadow-none"
          >
            {copied ? (
              <>
                <Check className="size-3.5 text-mint" strokeWidth={3} />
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

      <p className="mt-2 text-sm font-semibold text-ink-soft">
        {snap.participantCount}{" "}
        {snap.participantCount === 1 ? "player" : "players"} joined
      </p>
      <Stage
        className="h-[28vh] min-h-40"
        label={`${snap.participantCount} players on the floor`}
        scene={{ mode: "crowd", colors: snap.onlineParticipants.map((p) => blockColor(p.avatarColor)), answered: 0 }}
      />
      <LobbyCrowd players={snap.onlineParticipants} onKick={onKick} />

      <button
        onClick={onStart}
        disabled={snap.participantCount === 0}
        className="mt-8 inline-flex h-14 items-center justify-center gap-2 rounded-2xl border-2 border-ink bg-grape px-8 font-display text-lg font-bold text-paper shadow-pop transition-transform hover:-translate-y-0.5 active:translate-x-[3px] active:translate-y-[3px] active:shadow-none disabled:opacity-50"
      >
        <Play className="size-5 fill-current" />
        Start quiz
      </button>
    </motion.div>
  );
}

function MiniBoard({
  snap,
  full,
  onKick,
}: {
  snap: HostSnapshot;
  full?: boolean;
  onKick?: (participantId: string, nickname: string) => void;
}) {
  const list = full
    ? snap.leaderboard.slice(0, 10)
    : snap.leaderboard.slice(0, 5);
  if (list.length === 0) return null;
  return (
    <div className="mx-auto mt-6 max-w-md space-y-2 text-left">
      {list.map((e) => (
        <div
          key={e.participantId}
          className="group flex items-center gap-3 rounded-2xl border-2 border-ink bg-paper p-2.5 shadow-pop"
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

/** Second, first, third: three towers as tall as their scores. */
function Podium({ board }: { board: HostSnapshot["leaderboard"] }) {
  const places = [board[1], board[0], board[2]];
  const best = Math.max(1, board[0].score);
  return (
    <>
      <Stage
        className="h-[34vh] min-h-48"
        label="Podium"
        scene={{
          mode: "bins",
          colors: [],
          correct: null,
          bins: places.map((e) => ({ count: e ? Math.max(4, Math.round((e.score / best) * 90)) : 0, color: blockColor(e?.avatarColor ?? null) })),
        }}
      />
      <ol className="grid grid-cols-3 gap-2">
        {places.map((e, i) => (
          <li key={e?.participantId ?? i} value={[2, 1, 3][i]} className="min-w-0">
            {e && (
              <>
                <p className="stencil text-4xl sm:text-6xl">{e.rank}</p>
                <p className="break-words font-bold sm:text-2xl">{e.nickname}</p>
                <p className="tabular-nums text-ink-soft">{e.score} points</p>
              </>
            )}
          </li>
        ))}
      </ol>
    </>
  );
}

/** Sounds follow the room: arrivals, the last five seconds, the reveal, the finish. */
function useHostCues(snap: (HostSnapshot & { clockOffsetMs?: number }) | null, cue: (c: Cue) => void) {
  const count = snap?.participantCount ?? 0;
  const phase = snap?.phase;
  const startedAt = snap?.question?.startedAt;
  const seconds = snap?.question?.timeLimitSec ?? 0;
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
    if (phase !== "question" || !startedAt) return;
    const left = Date.parse(startedAt) + seconds * 1000 - (Date.now() + offset);
    const timers = [5, 4, 3, 2, 1].filter((n) => left > n * 1000).map((n) => setTimeout(() => play("tick"), left - n * 1000));
    return () => timers.forEach(clearTimeout);
  }, [phase, startedAt, seconds, offset]);
}

function Shell({ children }: { children: React.ReactNode }) {
  return (
    <div className="flex min-h-screen items-center justify-center bg-paper-2 px-5">
      {children}
    </div>
  );
}

function Card({ children }: { children: React.ReactNode }) {
  return (
    <div className="w-full max-w-md rounded-3xl border-2 border-ink bg-paper p-8 text-center shadow-pop-lg">
      {children}
    </div>
  );
}
