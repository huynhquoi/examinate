import { useCallback, useMemo, useState } from "react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { useSubmitGuard } from "@/hooks/use-submit-guard";
import type { AnswerMap, AnswerOption } from "@/features/exam/answer-storage";
import { QuestionGroup } from "@/features/exam/components/question-group";
import {
  COUNTDOWN_WARNING_SECONDS,
  formatCountdown,
} from "@/features/exam/timer-math";
import { READING_PARTS } from "@/lib/toeic-constants";
import { cn } from "@/lib/utils";
import { PracticeRejectedError, practiceSubmit } from "../practice-api";
import type {
  PracticeResult,
  PracticeSession as PracticeSessionData,
} from "../practice-types";
import { useTwoPhaseSession } from "../use-two-phase-session";
import { useListeningPlayback } from "../use-listening-playback";
import { ListeningPlaybackView } from "./listening-playback-view";

const READING = new Set<number>(READING_PARTS);

type Props = {
  identityToken: string;
  examTitle: string;
  scopeLabel: string;
  listeningCeilingSeconds: number;
  readingLimitSeconds: number | null;
  totalLimitSeconds: number | null;
  session: PracticeSessionData;
  getDurationSeconds: () => number;
  onSubmitted: (result: PracticeResult) => void;
};

export function PracticeTwoPhaseSession({
  identityToken,
  examTitle,
  scopeLabel,
  listeningCeilingSeconds,
  readingLimitSeconds,
  totalLimitSeconds,
  session,
  getDurationSeconds,
  onSubmitted,
}: Props) {
  const [answers, setAnswers] = useState<AnswerMap>({});
  const guard = useSubmitGuard();
  const [submitError, setSubmitError] = useState<string | null>(null);

  const onSelect = useCallback((questionId: string, option: AnswerOption) => {
    setAnswers((prev) => ({ ...prev, [questionId]: option }));
  }, []);

  const questionsByGroup = useMemo(() => {
    const map = new Map<string, typeof session.questions>();
    for (const q of session.questions) {
      const list = map.get(q.group_id);
      if (list) list.push(q);
      else map.set(q.group_id, [q]);
    }
    return map;
  }, [session.questions]);

  const doSubmit = useCallback(async () => {
    setSubmitError(null);
    try {
      const result = await practiceSubmit(
        identityToken,
        session.practiceAttemptId,
        answers,
        getDurationSeconds(),
      );
      onSubmitted(result);
    } catch (err) {
      setSubmitError(
        err instanceof PracticeRejectedError
          ? err.message
          : "Chưa nộp được bài. Kiểm tra kết nối rồi thử lại.",
      );
    }
  }, [
    answers,
    getDurationSeconds,
    identityToken,
    onSubmitted,
    session.practiceAttemptId,
  ]);

  const listening = useListeningPlayback(session.audioSegments);
  const currentListeningGroup = useMemo(
    () => session.groups.find((g) => g.id === listening.displayGroupId) ?? null,
    [session.groups, listening.displayGroupId],
  );

  const onTimeUp = useCallback(
    () => void guard.run(doSubmit),
    [doSubmit, guard.run],
  );
  const { phase, remaining } = useTwoPhaseSession(
    listeningCeilingSeconds,
    readingLimitSeconds,
    totalLimitSeconds,
    session.audioSegments.length > 0,
    listening,
    onTimeUp,
  );

  const readingGroups = useMemo(
    () => session.groups.filter((g) => READING.has(g.part)),
    [session.groups],
  );
  const readingQuestions = useMemo(
    () => session.questions.filter((q) => READING.has(q.part)),
    [session.questions],
  );
  const answeredReadingCount = readingQuestions.filter(
    (q) => answers[q.id] !== undefined,
  ).length;

  const warning = remaining !== null && remaining <= COUNTDOWN_WARNING_SECONDS;

  return (
    <div className="min-h-[50vh] w-full shrink-0 text-base">
      <header className="bg-background/95 border-border sticky top-0 z-10 space-y-2 border-b pb-3 backdrop-blur">
        <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
          <div className="min-w-0 flex-1 space-y-1">
            <div className="flex flex-wrap items-center gap-2">
              <p className="truncate text-sm font-semibold">
                {examTitle} · {scopeLabel}
              </p>
              <Badge variant={phase === "listening" ? "listening" : "reading"}>
                {phase === "listening" ? "Phần Nghe" : "Phần Đọc"}
              </Badge>
            </div>
            {phase === "reading" && (
              <p className="text-muted-foreground text-sm">
                {answeredReadingCount}/{readingQuestions.length} câu
              </p>
            )}
          </div>

          {remaining !== null && (
            <p
              className={cn(
                "font-mono text-xl font-semibold tabular-nums",
                warning ? "text-destructive" : "text-muted-foreground",
              )}
            >
              {formatCountdown(remaining)}
            </p>
          )}

          {phase === "reading" && (
            <Button
              type="button"
              onClick={() => void guard.run(doSubmit)}
              disabled={guard.pending}
            >
              {guard.pending ? "Đang nộp…" : "Nộp bài"}
            </Button>
          )}
        </div>

        {phase === "reading" && (
          <div className="bg-muted h-1.5 w-full overflow-hidden rounded-full">
            <div
              className="bg-accent-pink-soft-border h-full rounded-full transition-all"
              style={{
                width: `${
                  readingQuestions.length > 0
                    ? (answeredReadingCount / readingQuestions.length) * 100
                    : 0
                }%`,
              }}
            />
          </div>
        )}
      </header>

      {submitError !== null && (
        <p className="bg-destructive/10 text-destructive mt-3 rounded-lg p-3 text-sm">
          {submitError}
        </p>
      )}

      <div className="w-full space-y-4 py-3">
        {phase === "listening" && (
          <ListeningPlaybackView
            playback={listening}
            waitingTitle="Sẵn sàng bắt đầu phần Nghe?"
            group={currentListeningGroup}
            questions={
              currentListeningGroup
                ? (questionsByGroup.get(currentListeningGroup.id) ?? [])
                : []
            }
            answers={answers}
            onSelect={onSelect}
          />
        )}

        {phase === "reading" &&
          readingGroups.map((g) => (
            <QuestionGroup
              key={g.id}
              group={g}
              questions={questionsByGroup.get(g.id) ?? []}
              answers={answers}
              onSelect={onSelect}
            />
          ))}
      </div>
    </div>
  );
}
