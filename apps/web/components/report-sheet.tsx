"use client";

/**
 * 신고 · 차단 시트. 채팅 메시지(길게 누르기)와 모임 멤버 목록에서 함께 쓴다.
 * 처음에는 신고하기/차단하기를 고르고, 신고하기를 누르면 사유를 받는다.
 */
import { useState } from "react";
import { apiClient, type ReportReason } from "@booktalk/api-client";
import { REPORT_REASONS } from "../lib/report";
import { BottomSheet } from "./bookmate-sheets";

export type ReportTarget = {
  userId: number;
  nickname: string;
  /** 있으면 메시지 신고, 없으면 사용자 신고 */
  messageId?: number;
};

const DETAIL_MAX = 500;
const PRIMARY =
  "w-full rounded-full border border-ink bg-point py-3.5 text-[15px] font-bold text-ink disabled:opacity-40";
const SECONDARY = "w-full rounded-full border border-ink py-3.5 text-[15px] font-bold text-ink disabled:opacity-40";

/** 대상이 바뀔 때마다 처음 단계부터 시작하도록 key로 다시 마운트해서 쓴다. */
export function ReportSheet({
  target,
  blocked = false,
  onClose,
  onBlocked,
}: {
  target: ReportTarget;
  blocked?: boolean;
  onClose: () => void;
  onBlocked: (userId: number) => void;
}) {
  const [step, setStep] = useState<"menu" | "report" | "done">("menu");
  const [reason, setReason] = useState<ReportReason | null>(null);
  const [detail, setDetail] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function run(fn: () => Promise<void>) {
    if (busy) return;
    setBusy(true);
    setError(null);
    try {
      await fn();
    } catch (e) {
      setError(e instanceof Error ? e.message : "처리하지 못했어요. 잠시 후 다시 시도해 주세요.");
    } finally {
      setBusy(false);
    }
  }

  const submitReport = () =>
    run(async () => {
      if (!reason) return;
      await apiClient.createReport({
        ...(target.messageId != null ? { messageId: target.messageId } : { targetUserId: target.userId }),
        reason,
        detail: detail.trim() || undefined,
      });
      setStep("done");
    });

  const block = () =>
    run(async () => {
      await apiClient.blockUser(target.userId);
      onBlocked(target.userId);
      onClose();
    });

  const blockNote = (
    <p className="mt-3 text-center text-xs leading-relaxed text-gray-500">
      차단하면 {target.nickname}님의 대화와 알림이 보이지 않아요.
      <br />
      상대에게는 알리지 않고, 내정보에서 해제할 수 있어요.
    </p>
  );

  return (
    <BottomSheet open onClose={onClose}>
      {step === "menu" && (
        <>
          <h2 className="text-xl font-bold text-gray-900">{target.nickname}님</h2>
          <div className="mt-5 flex flex-col gap-3">
            <button type="button" onClick={() => setStep("report")} className={PRIMARY}>
              {target.messageId != null ? "이 메시지 신고하기" : "신고하기"}
            </button>
            {!blocked && (
              <button type="button" onClick={block} disabled={busy} className={SECONDARY}>
                {busy ? "처리 중..." : "차단하기"}
              </button>
            )}
          </div>
          {!blocked && blockNote}
        </>
      )}

      {step === "report" && (
        <>
          <h2 className="text-xl font-bold text-gray-900">신고하는 이유를 알려주세요</h2>
          <div className="mt-4 flex flex-col">
            {REPORT_REASONS.map((r) => (
              <label key={r.value} className="flex cursor-pointer items-center gap-3 py-2.5 text-[15px] text-gray-900">
                <input
                  type="radio"
                  name="report-reason"
                  checked={reason === r.value}
                  onChange={() => setReason(r.value)}
                  className="h-4 w-4 accent-black"
                />
                {r.label}
              </label>
            ))}
          </div>
          <textarea
            value={detail}
            onChange={(e) => setDetail(e.target.value)}
            maxLength={DETAIL_MAX}
            rows={3}
            placeholder="자세한 내용(선택)"
            className="mt-3 w-full resize-none rounded-3xl border border-gray-300 px-5 py-3 text-[15px] outline-none focus:border-gray-900"
          />
          <button type="button" onClick={submitReport} disabled={!reason || busy} className={`mt-4 ${PRIMARY}`}>
            {busy ? "보내는 중..." : "신고하기"}
          </button>
        </>
      )}

      {step === "done" && (
        <>
          <h2 className="text-xl font-bold text-gray-900">신고를 접수했어요</h2>
          <p className="mt-2 text-sm text-gray-600">운영자가 확인하고 필요한 조치를 할게요.</p>
          <div className="mt-5 flex flex-col gap-3">
            {!blocked && (
              <button type="button" onClick={block} disabled={busy} className={SECONDARY}>
                {busy ? "처리 중..." : `${target.nickname}님 차단하기`}
              </button>
            )}
            <button type="button" onClick={onClose} className={PRIMARY}>
              확인
            </button>
          </div>
          {!blocked && blockNote}
        </>
      )}

      {error && <p className="mt-3 text-center text-sm text-red-600">{error}</p>}
    </BottomSheet>
  );
}
