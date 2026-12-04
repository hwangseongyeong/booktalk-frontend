"use client";

/**
 * 북메이트 공용 시트/팝업 (북메이트.svg 시안)
 * - BottomSheet: 아래에서 올라오는 흰 시트(오른쪽 위 X)
 * - ConfirmDialog: 가운데 흰 팝업(제목·설명·취소/확인 알약 버튼)
 * - InviteSheet: 친구 초대하기(카카오톡 친구 초대)
 * - KakaoInviteButton: 카카오톡 친구 초대 버튼(모임 만들기 완료 화면에서도 사용)
 */
import { useEffect, useState, type ReactNode } from "react";
import type { MeetingDetail } from "@booktalk/api-client";
import { shareMeetingToKakao } from "../lib/kakao";

export function BottomSheet({
  open,
  onClose,
  children,
}: {
  open: boolean;
  onClose: () => void;
  children: ReactNode;
}) {
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, onClose]);

  if (!open) return null;
  return (
    <div className="fixed inset-0 z-[60] flex items-end justify-center bg-black/60" onClick={onClose}>
      <div
        role="dialog"
        aria-modal
        className="max-h-[85vh] w-full max-w-md overflow-y-auto rounded-t-3xl bg-white px-6 pb-8 pt-5"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex justify-end">
          <button type="button" onClick={onClose} aria-label="닫기" className="text-xl font-bold text-gray-900">
            ✕
          </button>
        </div>
        {children}
      </div>
    </div>
  );
}

export function ConfirmDialog({
  open,
  title,
  description,
  confirmLabel,
  busy = false,
  icon,
  onConfirm,
  onCancel,
}: {
  open: boolean;
  title: ReactNode;
  description?: ReactNode;
  confirmLabel: string;
  busy?: boolean;
  icon?: ReactNode;
  onConfirm: () => void;
  onCancel: () => void;
}) {
  if (!open) return null;
  return (
    <div className="fixed inset-0 z-[70] flex items-center justify-center bg-black/60 px-8" onClick={() => !busy && onCancel()}>
      <div
        role="alertdialog"
        aria-modal
        className="w-full max-w-xs rounded-3xl bg-white px-6 pb-6 pt-7 text-center"
        onClick={(e) => e.stopPropagation()}
      >
        {icon && <div className="mb-3 flex justify-center">{icon}</div>}
        <p className="whitespace-pre-line text-lg font-bold leading-snug text-gray-900">{title}</p>
        {description && (
          <p className="mt-3 whitespace-pre-line text-sm leading-relaxed text-gray-600">{description}</p>
        )}
        <div className="mt-6 flex gap-2.5">
          <button
            type="button"
            onClick={onCancel}
            disabled={busy}
            className="flex-1 rounded-full border border-ink py-2.5 text-sm font-bold text-ink disabled:opacity-40"
          >
            취소
          </button>
          <button
            type="button"
            onClick={onConfirm}
            disabled={busy}
            className="flex-1 rounded-full border border-ink py-2.5 text-sm font-bold text-ink disabled:opacity-40"
          >
            {busy ? "처리 중..." : confirmLabel}
          </button>
        </div>
      </div>
    </div>
  );
}

/** 노란 원 안 체크(모임 끝내기 팝업 아이콘) */
export function YellowCheckIcon() {
  return (
    <svg width="28" height="28" viewBox="0 0 28 28" fill="none" aria-hidden>
      <circle cx="14" cy="14" r="12.5" fill="#F7EF82" stroke="currentColor" strokeWidth="1.5" />
      <path d="M9 14.5 L12.5 18 L19 10.5" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

/** 2026-10-18T... → 2026.10.18 */
export function formatDot(iso: string | null | undefined): string {
  if (!iso) return "";
  const d = new Date(iso);
  return `${d.getFullYear()}.${String(d.getMonth() + 1).padStart(2, "0")}.${String(d.getDate()).padStart(2, "0")}`;
}

/** 초대 링크(절대 URL). 초대 토큰은 멤버에게만 내려온다. */
export function inviteUrlOf(meeting: Pick<MeetingDetail, "inviteToken">): string | null {
  if (!meeting.inviteToken || typeof window === "undefined") return null;
  return `${window.location.origin}/community/invite/${meeting.inviteToken}`;
}

/**
 * 카카오톡 친구 초대 버튼(+ 실패 안내). 친구 초대 시트와 모임 만들기 완료 화면에서 함께 쓴다.
 * 12/03 회의: 문구는 "카카오톡 친구 초대", 링크 복사는 제공하지 않는다.
 */
export function KakaoInviteButton({
  meeting,
  className = "",
}: {
  meeting: MeetingDetail;
  className?: string;
}) {
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const url = inviteUrlOf(meeting);

  async function invite() {
    if (!url || busy) return;
    setBusy(true);
    setMessage(null);
    try {
      await shareMeetingToKakao({
        url,
        meetingName: meeting.name,
        bookTitle: meeting.book.title,
        coverImageUrl: meeting.book.coverImageUrl,
      });
    } catch (e) {
      setMessage(e instanceof Error ? e.message : "카카오톡 친구 초대에 실패했어요.");
    } finally {
      setBusy(false);
    }
  }

  if (!url) return <p className="text-sm text-gray-400">모임 멤버만 친구를 초대할 수 있어요.</p>;
  return (
    <div className={className}>
      <button
        type="button"
        onClick={invite}
        disabled={busy}
        className="w-full rounded-full border border-ink bg-point py-3 text-sm font-bold text-ink disabled:opacity-50"
      >
        카카오톡 친구 초대
      </button>
      {message && <p className="mt-3 text-center text-sm text-gray-600">{message}</p>}
    </div>
  );
}

/**
 * 친구 초대하기 시트. 카카오톡으로 초대받은 친구는 링크로 바로 참여할 수 있다.
 * (시안의 '닉네임으로 찾기·앱 친구'는 친구 기능이 생기면 추가)
 */
export function InviteSheet({
  open,
  meeting,
  onClose,
}: {
  open: boolean;
  meeting: MeetingDetail | null;
  onClose: () => void;
}) {
  return (
    <BottomSheet open={open} onClose={onClose}>
      <h2 className="text-2xl font-bold text-gray-900">친구 초대하기</h2>
      <p className="mt-2 text-sm text-gray-500">카카오톡으로 초대받은 친구는 바로 참여할 수 있어요</p>
      {meeting ? (
        // 시트를 열 때마다 안내 문구가 초기화되도록 key로 다시 마운트
        <KakaoInviteButton key={String(open)} meeting={meeting} className="mt-5" />
      ) : (
        <p className="mt-5 text-sm text-gray-400">모임 멤버만 친구를 초대할 수 있어요.</p>
      )}
    </BottomSheet>
  );
}
