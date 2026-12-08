import { useCallback, useMemo, useState } from "react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { useSubmitGuard } from "@/hooks/use-submit-guard";
import type { AnswerMap, AnswerOption } from "@/features/exam/answer-storage";
import { PracticeRejectedError, practiceSubmit } from "../practice-api";
import type {
  PracticeResult,
  PracticeSession as PracticeSessionData,
} from "../practice-types";
import { useListeningPlayback } from "../use-listening-playback";
import { ListeningPlaybackView } from "./listening-playback-view";

type Props = {
  identityToken: string;
  examTitle: string;
  parts: number[];
  session: PracticeSessionData;
  getDurationSeconds: () => number;
  onSubmitted: (result: PracticeResult) => void;
};

export function PracticeListening({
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

  const playback = useListeningPlayback(session.audioSegments);

  const questionsByGroup = useMemo(() => {
    const map = new Map<string, typeof session.questions>();
    for (const q of session.questions) {
      const list = map.get(q.group_id);
      if (list) list.push(q);
      else map.set(q.group_id, [q]);
    }
    return map;
  }, [session.questions]);

  const currentGroup = useMemo(
    () => session.groups.find((g) => g.id === playback.displayGroupId) ?? null,
    [session.groups, playback.displayGroupId],
  );

  const onSelect = useCallback((questionId: string, option: AnswerOption) => {
    setAnswers((prev) => ({ ...prev, [questionId]: option }));
  }, []);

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

  return (
    <div className="min-h-[50vh] w-full shrink-0 text-base">
      <header className="bg-background/95 border-border sticky top-0 z-10 flex flex-wrap items-center gap-x-4 gap-y-2 border-b pb-3 backdrop-blur">
        <div className="min-w-0 flex-1 space-y-1">
          <div className="flex flex-wrap items-center gap-2">
            <p className="truncate text-sm font-semibold">{examTitle}</p>
            <Badge variant="listening">Part {parts.join(", ")}</Badge>
          </div>
          {playback.started && (
            <p className="text-muted-foreground text-sm">
              {playback.finished
                ? "Đã nghe hết — sẵn sàng nộp bài"
                : "Đang phát…"}
            </p>
          )}
        </div>

        {playback.started && playback.finished && (
          <Button
            type="button"
            onClick={() => void guard.run(doSubmit)}
            disabled={guard.pending}
          >
            {guard.pending ? "Đang nộp…" : "Nộp bài"}
          </Button>
        )}
      </header>

      {submitError !== null && (
        <p className="bg-destructive/10 text-destructive mt-3 rounded-lg p-3 text-sm">
          {submitError}
        </p>
      )}

      <div className="w-full space-y-4 py-3">
        <ListeningPlaybackView
          playback={playback}
          waitingTitle={`Sẵn sàng luyện Part ${parts.join(", ")}?`}
          group={currentGroup}
          questions={
            currentGroup ? (questionsByGroup.get(currentGroup.id) ?? []) : []
          }
          answers={answers}
          onSelect={onSelect}
        />
      </div>
    </div>
  );
}
