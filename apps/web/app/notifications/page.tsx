"use client";

/**
 * 알림 목록. 지금은 함께 북톡(모임 채팅)에 다른 사람이 올린 메시지만 쌓인다.
 * 알림을 누르면 모달로 내용을 보여주고(읽음 처리), 모달에서 채팅방으로 갈 수 있다.
 */
import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { apiClient, type AppNotification } from "@booktalk/api-client";
import { useRequireAuth } from "../../lib/useRequireAuth";

/** 목록용 상대 시간: 방금 전 / N분 전 / N시간 전 / 어제 / M월 D일 */
function relativeTime(iso: string) {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "";
  const diffMin = Math.floor((Date.now() - d.getTime()) / 60000);
  if (diffMin < 1) return "방금 전";
  if (diffMin < 60) return `${diffMin}분 전`;
  const diffHour = Math.floor(diffMin / 60);
  if (diffHour < 24) return `${diffHour}시간 전`;
  if (diffHour < 48) return "어제";
  return `${d.getMonth() + 1}월 ${d.getDate()}일`;
}

/** 모달용 전체 시각: YYYY.MM.DD 오전/오후 H:MM */
function fullTime(iso: string) {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "";
  const h = d.getHours();
  const h12 = h % 12 === 0 ? 12 : h % 12;
  return `${d.getFullYear()}.${String(d.getMonth() + 1).padStart(2, "0")}.${String(d.getDate()).padStart(2, "0")} ${
    h < 12 ? "오전" : "오후"
  } ${h12}:${String(d.getMinutes()).padStart(2, "0")}`;
}

export default function NotificationsPage() {
  const ready = useRequireAuth();
  const router = useRouter();
  const [items, setItems] = useState<AppNotification[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [opened, setOpened] = useState<AppNotification | null>(null);

  useEffect(() => {
    if (!ready) return;
    let cancelled = false;
    apiClient
      .getNotifications()
      .then((r) => {
        if (!cancelled) setItems(r.items);
      })
      .catch((e) => {
        if (!cancelled) setError(e instanceof Error ? e.message : "알림을 불러오지 못했어요.");
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [ready]);

  if (!ready) return null;

  const hasUnread = items.some((n) => !n.read);

  function open(n: AppNotification) {
    setOpened(n);
    if (n.read) return;
    // 낙관적으로 읽음 표시 후 서버 반영(실패해도 다음 진입 때 다시 안 읽음으로 보일 뿐)
    setItems((prev) => prev.map((x) => (x.id === n.id ? { ...x, read: true } : x)));
    apiClient.markNotificationRead(n.id).catch(() => {});
  }

  function readAll() {
    setItems((prev) => prev.map((x) => ({ ...x, read: true })));
    apiClient.markAllNotificationsRead().catch(() => {});
  }

  return (
    <main className="app-shell px-5 pb-16 pt-8">
      <header className="flex items-center justify-between">
        <button type="button" onClick={() => router.back()} aria-label="뒤로" className="-ml-1 p-1 text-ink">
          <svg width="26" height="26" viewBox="0 0 24 24" fill="none" aria-hidden>
            <path d="M15 19l-7-7 7-7" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
          </svg>
        </button>
        {hasUnread && (
          <button type="button" onClick={readAll} className="text-sm font-medium text-muted hover:text-ink">
            모두 읽음
          </button>
        )}
      </header>
      <h1 className="mt-2 text-3xl font-bold tracking-tight text-ink">알림</h1>

      {loading ? (
        <p className="py-16 text-center text-sm text-muted-light">불러오는 중...</p>
      ) : error ? (
        <p className="py-16 text-center text-sm text-red-600">{error}</p>
      ) : items.length === 0 ? (
        <div className="py-24 text-center">
          <p className="text-base font-bold text-ink">아직 알림이 없어요</p>
          <p className="mt-2 text-sm text-muted">함께 북톡에 새 메시지가 오면 여기에 알려 드려요</p>
        </div>
      ) : (
        <ul className="mt-5 flex flex-col gap-2">
          {items.map((n) => (
            <li key={n.id}>
              <button
                type="button"
                onClick={() => open(n)}
                className={`flex w-full items-start gap-3 rounded-2xl p-4 text-left transition-colors ${
                  n.read ? "bg-white hover:bg-gray-50" : "bg-point/30 hover:bg-point/40"
                }`}
              >
                <span
                  aria-hidden
                  className={`mt-1.5 h-2 w-2 shrink-0 rounded-full ${n.read ? "bg-transparent" : "bg-red-500"}`}
                />
                <span className="min-w-0 flex-1">
                  <span className="flex items-baseline justify-between gap-2">
                    <span className="truncate text-sm font-bold text-ink">{n.meetingName ?? "함께 북톡"}</span>
                    <span className="shrink-0 text-[11px] text-muted">{relativeTime(n.createdAt)}</span>
                  </span>
                  <span className="mt-1 line-clamp-2 block text-sm text-ink-soft">
                    <span className="font-medium text-ink">{n.actorNickname ?? "멤버"}</span>님이 함께 읽기에 글을 올렸어요
                  </span>
                </span>
              </button>
            </li>
          ))}
        </ul>
      )}

      {/* 알림 내용 모달 */}
      {opened && (
        <div
          className="fixed inset-0 z-[60] flex items-center justify-center bg-black/60 px-6"
          onClick={() => setOpened(null)}
        >
          <div
            role="dialog"
            aria-modal
            aria-label="알림 내용"
            className="flex max-h-[80vh] w-full max-w-sm flex-col rounded-3xl bg-white p-6"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0">
                <p className="text-xs font-medium text-muted">함께 북톡</p>
                <h2 className="mt-0.5 truncate text-lg font-bold text-ink">{opened.meetingName ?? "모임"}</h2>
              </div>
              <button
                type="button"
                aria-label="닫기"
                onClick={() => setOpened(null)}
                className="-mr-1 shrink-0 p-1 text-2xl leading-none text-gray-500"
              >
                ×
              </button>
            </div>
            <p className="mt-4 text-sm font-bold text-ink">{opened.actorNickname ?? "멤버"}</p>
            <p className="mt-1.5 min-h-0 flex-1 overflow-y-auto whitespace-pre-wrap break-words rounded-2xl bg-[#F5F5F5] px-4 py-3 text-sm leading-relaxed text-ink">
              {opened.content || "(내용 없음)"}
            </p>
            <p className="mt-2 text-right text-[11px] text-muted">{fullTime(opened.createdAt)}</p>
            <div className="mt-5 flex gap-2">
              <button
                type="button"
                onClick={() => setOpened(null)}
                className="h-11 flex-1 rounded-full border border-gray-900 text-sm font-bold text-gray-900 hover:bg-gray-50"
              >
                닫기
              </button>
              {opened.meetingId != null && (
                <button
                  type="button"
                  onClick={() => router.push(`/community/${opened.meetingId}/chat`)}
                  className="h-11 flex-1 rounded-full border border-gray-900 bg-point text-sm font-bold text-gray-900 hover:brightness-95"
                >
                  채팅방으로 가기
                </button>
              )}
            </div>
          </div>
        </div>
      )}
    </main>
  );
}
