import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { useSubmitGuard } from "@/hooks/use-submit-guard";
import { cn } from "@/lib/utils";
import type { AnswerMap, AnswerOption } from "@/features/exam/answer-storage";
import { QuestionGroup } from "@/features/exam/components/question-group";
import {
  COUNTDOWN_WARNING_SECONDS,
  formatCountdown,
} from "@/features/exam/timer-math";
import { PracticeRejectedError, practiceSubmit } from "../practice-api";
import type {
  PracticeResult,
  PracticeSession as PracticeSessionData,
} from "../practice-types";

type Props = {
  identityToken: string;
  examTitle: string;
  parts: number[];
  session: PracticeSessionData;
  getDurationSeconds: () => number;
  onSubmitted: (result: PracticeResult) => void;
};

export function PracticeSessionView({
  identityToken,
  examTitle,
  parts,
  session,
  getDurationSeconds,
  onSubmitted,
}: Props) {
  const [answers, setAnswers] = useState<AnswerMap>({});
  const guard = useSubmitGuard();
  const [submitError, setSubmitError] = useState<string | null>(null);

  const questionsByGroup = useMemo(() => {
    const map = new Map<string, typeof session.questions>();
    for (const q of session.questions) {
      const list = map.get(q.group_id);
      if (list) list.push(q);
      else map.set(q.group_id, [q]);
    }
    return map;
  }, [session.questions]);

  const answeredCount = Object.keys(answers).length;
  const totalCount = session.questions.length;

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

  const startRef = useRef(Date.now());
  const [elapsedSeconds, setElapsedSeconds] = useState(0);
  useEffect(() => {
    const id = window.setInterval(() => {
      setElapsedSeconds(Math.floor((Date.now() - startRef.current) / 1000));
    }, 1000);
    return () => window.clearInterval(id);
  }, []);

  const remaining =
    session.timeLimitSeconds !== null
      ? session.timeLimitSeconds - elapsedSeconds
      : null;

  const autoSubmittedRef = useRef(false);
  useEffect(() => {
    if (remaining === null || remaining > 0 || autoSubmittedRef.current) return;
    autoSubmittedRef.current = true;
    void guard.run(doSubmit);
  }, [remaining, doSubmit, guard.run]);

  const onSelect = useCallback((questionId: string, option: AnswerOption) => {
    setAnswers((prev) => ({ ...prev, [questionId]: option }));
  }, []);

  const warning = remaining !== null && remaining <= COUNTDOWN_WARNING_SECONDS;

  return (
    <div className="min-h-[50vh] w-full shrink-0 text-base">
      <header className="bg-background/95 border-border sticky top-0 z-10 space-y-2 border-b pb-3 backdrop-blur">
        <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
          <div className="min-w-0 flex-1 space-y-1">
            <div className="flex flex-wrap items-center gap-2">
              <p className="truncate text-sm font-semibold">{examTitle}</p>
              <Badge variant="reading">Part {parts.join(", ")}</Badge>
            </div>
            <p className="text-muted-foreground text-sm">
              {answeredCount}/{totalCount} câu
            </p>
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

          <Button
            type="button"
            onClick={() => void guard.run(doSubmit)}
            disabled={guard.pending}
          >
            {guard.pending ? "Đang nộp…" : "Nộp bài"}
          </Button>
        </div>

        <div className="bg-muted h-1.5 w-full overflow-hidden rounded-full">
          <div
            className="bg-accent-pink-soft-border h-full rounded-full transition-all"
            style={{
              width: `${totalCount > 0 ? (answeredCount / totalCount) * 100 : 0}%`,
            }}
          />
        </div>
      </header>

      {submitError !== null && (
        <p className="bg-destructive/10 text-destructive mt-3 rounded-lg p-3 text-sm">
          {submitError}
        </p>
      )}

      <div className="w-full space-y-4 py-3">
        {session.groups.map((g) => (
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
