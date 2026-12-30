"use client";

import Link from "next/link";
import { useEffect, useMemo, useRef, useState } from "react";
import { useParams, useRouter } from "next/navigation";
import {
  apiClient,
  authStorage,
  meetingChatSocketUrl,
  resolveAssetUrl,
  type MeetingChatMessage,
  type MeetingDetail,
  type MeetingChatReaction,
  type MeetingMember,
} from "@booktalk/api-client";
import { useRequireAuth } from "../../../../lib/useRequireAuth";
import { EMOTICON_IDS, emoticonSrc, emoticonToken } from "../../../../lib/emoticon";
import { markMessagesSeen } from "../../../../lib/chatSeen";
import { Avatar } from "../../../../components/ui";
import { MeetingCover } from "../../../../components/community";
import { InviteSheet, formatDot } from "../../../../components/bookmate-sheets";
import { ReportSheet, type ReportTarget } from "../../../../components/report-sheet";
import { BubbleIcon, PaperPlaneIcon } from "../../../../components/icons";

type ChatHeaderInfo = {
  name: string;
  readingMode: string;
  closed: boolean;
  closedAt: string | null;
  bookTitle: string;
  /** 모임장만 '다음 책'을 정할 수 있다 */
  isHost: boolean;
  coverImageUrl: string | null;
  spineImageUrl: string | null;
  primaryColor: string | null;
  memberCount: number;
  members: MeetingMember[];
};

// JWT access token의 sub(=내 userId)를 디코드한다. 실패 시 null → mine은 서버 값/false로 폴백.
function decodeUserId(token: string | null): string | null {
  if (!token) return null;
  try {
    const payload = token.split(".")[1];
    const json = atob(payload.replace(/-/g, "+").replace(/_/g, "/"));
    const obj = JSON.parse(json) as { sub?: string | number };
    return obj.sub != null ? String(obj.sub) : null;
  } catch {
    return null;
  }
}

// WebSocket으로 받는 리액션 이벤트의 이모지별 userId 목록
type ReactionEventEntry = { emoji: string; userIds: number[] };

// 메시지 리액션용 고정 이모지 (백엔드 ALLOWED_REACTIONS와 동일하게 유지)
const REACTION_EMOJIS = ["👍", "❤️", "😂", "😮", "😢"];

// 두 리액션 배열이 동일한지(폴링 시 불필요한 리렌더/스크롤 방지용)
function sameReactions(a: MeetingChatReaction[], b: MeetingChatReaction[]) {
  if (a.length !== b.length) return false;
  for (let i = 0; i < a.length; i++) {
    if (a[i].emoji !== b[i].emoji || a[i].count !== b[i].count || a[i].mine !== b[i].mine) {
      return false;
    }
  }
  return true;
}

function sameDay(a: Date, b: Date) {
  return (
    a.getFullYear() === b.getFullYear() &&
    a.getMonth() === b.getMonth() &&
    a.getDate() === b.getDate()
  );
}

/** createdAt(ISO) → HH:MM */
function formatTime(iso: string) {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "";
  const h = d.getHours();
  const ampm = h < 12 ? "오전" : "오후";
  const h12 = h % 12 === 0 ? 12 : h % 12;
  return `${ampm} ${h12}:${String(d.getMinutes()).padStart(2, "0")}`;
}

/** 날짜 구분선 라벨: 오늘 / 어제 / YYYY년 M월 D일 */
function dateLabel(iso: string) {
  const d = new Date(iso);
  const now = new Date();
  const yesterday = new Date(now);
  yesterday.setDate(now.getDate() - 1);
  if (sameDay(d, now)) return "오늘";
  if (sameDay(d, yesterday)) return "어제";
  return `${d.getFullYear()}년 ${d.getMonth() + 1}월 ${d.getDate()}일`;
}

/** 파일 선택 input의 accept(문서류). 백엔드 허용 확장자와 맞춘다. */
const FILE_ACCEPT = ".pdf,.doc,.docx,.xls,.xlsx,.ppt,.pptx,.txt,.csv,.zip,.hwp,.hwpx";

/** bytes → 사람이 읽기 쉬운 크기 */
function formatFileSize(bytes: number | null): string {
  if (!bytes || bytes <= 0) return "";
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${Math.round(bytes / 1024)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

function PhotoIcon({ size = 22 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round">
      <rect x="3" y="3" width="18" height="18" rx="3" />
      <circle cx="8.5" cy="8.5" r="1.5" />
      <path d="M21 15l-5-5L5 21" />
    </svg>
  );
}

function PaperclipIcon({ size = 22 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round">
      <path d="M21.44 11.05l-9.19 9.19a5 5 0 01-7.07-7.07l9.19-9.19a3.5 3.5 0 014.95 4.95l-9.2 9.19a2 2 0 01-2.83-2.83l8.49-8.48" />
    </svg>
  );
}

function FileIcon({ size = 26, className = "" }: { size?: number; className?: string }) {
  return (
    <svg className={className} width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.6} strokeLinecap="round" strokeLinejoin="round">
      <path d="M14 2H6a2 2 0 00-2 2v16a2 2 0 002 2h12a2 2 0 002-2V8z" />
      <path d="M14 2v6h6" />
    </svg>
  );
}

/** 메시지 첨부(사진 썸네일 / 파일 다운로드 카드). 없으면 null. */
function AttachmentBlock({ m, mine }: { m: MeetingChatMessage; mine: boolean }) {
  if (!m.attachmentUrl) return null;
  const url = resolveAssetUrl(m.attachmentUrl);
  if (!url) return null;

  if (m.attachmentType === "IMAGE") {
    return <ImageAttachment url={url} alt={m.attachmentName ?? "이미지"} mine={mine} />;
  }

  // FILE — 다운로드 카드. name 쿼리로 원본 파일명을 넘겨 서버가 Content-Disposition에 지정.
  const name = m.attachmentName ?? "파일";
  const downloadUrl = `${url}${url.includes("?") ? "&" : "?"}name=${encodeURIComponent(name)}`;
  const meta = [formatFileSize(m.attachmentSize), "다운로드"].filter(Boolean).join(" · ");
  return (
    <a
      href={downloadUrl}
      download={name}
      className={`flex items-center gap-3 rounded-2xl border bg-white px-3.5 py-3 text-gray-900 transition-colors hover:bg-gray-50 ${
        mine ? "border-ink" : "border-gray-200 shadow-sm"
      }`}
    >
      <FileIcon size={26} className="text-gray-400" />
      <span className="min-w-0">
        <span className="block max-w-[180px] truncate text-sm font-medium">{name}</span>
        <span className="text-xs text-gray-400">{meta}</span>
      </span>
    </a>
  );
}

/**
 * 채팅 사진: 탭하면 같은 화면 위 전체화면 뷰어로 연다.
 * 새 탭(target=_blank)으로 열면 앱 WebView에서 나갈 방법이 없어 앱을 꺼야 했다(12/01 요청) — 상단에 닫기(X)를 둔다.
 */
function ImageAttachment({ url, alt, mine }: { url: string; alt: string; mine: boolean }) {
  const [open, setOpen] = useState(false);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open]);

  return (
    <>
      <button type="button" onClick={() => setOpen(true)} className="block" aria-label="사진 크게 보기">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src={url}
          alt={alt}
          className={`max-h-64 max-w-full rounded-2xl object-cover ${mine ? "ml-auto" : ""}`}
        />
      </button>
      {open && (
        <div role="dialog" aria-modal className="fixed inset-0 z-[60] flex flex-col bg-black">
          <div className="flex items-center px-3 pb-2 pt-[max(2rem,env(safe-area-inset-top))]">
            <button
              type="button"
              onClick={() => setOpen(false)}
              aria-label="닫기"
              className="flex h-10 w-10 items-center justify-center text-3xl leading-none text-white"
            >
              ×
            </button>
          </div>
          <div className="flex min-h-0 flex-1 items-center justify-center p-2" onClick={() => setOpen(false)}>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={url} alt={alt} className="max-h-full max-w-full object-contain" />
          </div>
        </div>
      )}
    </>
  );
}

/** 시스템 메시지(다음 책·모임장 넘김·모임 끝냄)인지 */
function isSystem(m: MeetingChatMessage | undefined): boolean {
  return !!m && !!m.type && m.type !== "TEXT";
}

/** 가는 회색 선 사이에 글자를 둔 구분선 */
function DividerLabel({ children, strong = false }: { children: React.ReactNode; strong?: boolean }) {
  return (
    <div className="flex items-center gap-3">
      <span className={`h-px flex-1 ${strong ? "bg-gray-400" : "bg-gray-300"}`} />
      <span className={`shrink-0 text-xs ${strong ? "font-bold text-gray-900" : "text-gray-400"}`}>{children}</span>
      <span className={`h-px flex-1 ${strong ? "bg-gray-400" : "bg-gray-300"}`} />
    </div>
  );
}

/** 다음 책 정함(시스템 메시지): 『이전 책』 끝 / ○○님이 다음 책을 『새 책』으로 정했어요 / 『새 책』 시작 (북메이트 시안) */
function BookChangeNotice({ m }: { m: MeetingChatMessage }) {
  return (
    <div className="my-5 flex flex-col gap-2.5">
      {m.prevBookTitle && <DividerLabel>『{m.prevBookTitle}』 끝</DividerLabel>}
      <p className="text-center text-xs text-gray-500">
        {m.senderNickname}님이 다음 책을 『{m.nextBookTitle}』(으)로 정했어요
      </p>
      <DividerLabel strong>『{m.nextBookTitle}』 시작</DividerLabel>
    </div>
  );
}

function ArrowUpIcon() {
  return (
    <svg width={18} height={18} viewBox="0 0 24 24" fill="none" aria-hidden>
      <path d="M12 19 V5 M6 11 L12 5 L18 11" stroke="currentColor" strokeWidth={2.2} strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

/** 메시지 본문: 이모티콘이면 이미지만, 아니면 흰 바탕 + 얇은 검정 테두리 말풍선(양쪽 공통, 12/16 요청) */
function MessageBody({ content }: { content: string | null }) {
  if (!content) return null;
  const emoticon = emoticonSrc(content);
  if (emoticon) {
    // eslint-disable-next-line @next/next/no-img-element
    return <img src={emoticon} alt="이모티콘" className="h-24 w-24 object-contain" />;
  }
  return (
    <p className="w-fit max-w-full whitespace-pre-wrap break-words rounded-xl border border-ink bg-white px-4 py-3 text-sm leading-relaxed text-gray-900">
      {content}
    </p>
  );
}

function PersonPlusIcon() {
  return (
    <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" aria-hidden>
      <circle cx="10" cy="8" r="3.5" />
      <path d="M3.5 20c0-3.6 2.9-6 6.5-6s6.5 2.4 6.5 6" />
      <path d="M19 9v5M16.5 11.5h5" />
    </svg>
  );
}

function PersonArrowIcon() {
  return (
    <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
      <circle cx="10" cy="8" r="3.5" />
      <path d="M3.5 20c0-3.6 2.9-6 6.5-6 1.4 0 2.7.4 3.7 1" />
      <path d="M16 17.5h5.5M19 15l2.5 2.5L19 20" />
    </svg>
  );
}

export default function MeetingChatPage() {
  const ready = useRequireAuth();
  const router = useRouter();
  const params = useParams<{ id: string }>();
  const meetingId = Number(params.id);

  // 내 userId(JWT에서 디코드). 브로드캐스트 메시지/리액션의 mine을 직접 계산하는 데 쓴다.
  const myId = useMemo(
    () => (typeof window === "undefined" ? null : decodeUserId(authStorage.getAccessToken())),
    [],
  );

  const [header, setHeader] = useState<ChatHeaderInfo | null>(null);
  const [messages, setMessages] = useState<MeetingChatMessage[]>([]);
  // 마지막 시스템 메시지(다음 책·모임장 넘김·모임 끝냄). 도착하면 헤더를 다시 불러온다
  const lastSystemId = useMemo(() => {
    for (let i = messages.length - 1; i >= 0; i--) if (isSystem(messages[i])) return messages[i].id;
    return null;
  }, [messages]);
  const [detail, setDetail] = useState<MeetingDetail | null>(null);
  const [inviteOpen, setInviteOpen] = useState(false);
  const [input, setInput] = useState("");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [sending, setSending] = useState(false);
  const [showEmoji, setShowEmoji] = useState(false);
  // 리액션 피커가 열려 있는 메시지 id (없으면 null)
  const [reactingTo, setReactingTo] = useState<number | null>(null);
  // 내 메시지를 길게 누르면 뜨는 복사·삭제 메뉴(카카오톡처럼)
  const [actionFor, setActionFor] = useState<MeetingChatMessage | null>(null);
  const [toast, setToast] = useState<string | null>(null);
  // 신고·차단 시트의 대상(없으면 닫힘)
  const [reportTarget, setReportTarget] = useState<ReportTarget | null>(null);
  // 차단한 사용자. 목록은 서버가 걸러 주지만 WebSocket은 모두에게 오므로 화면에서도 거른다.
  const [blockedIds, setBlockedIds] = useState<Set<number>>(new Set());
  const visibleMessages = useMemo(
    () => (blockedIds.size === 0 ? messages : messages.filter((m) => isSystem(m) || !blockedIds.has(m.senderId))),
    [messages, blockedIds],
  );
  const pressTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const pressFired = useRef(false);

  // 폴링에서 마지막으로 받은 메시지 id (afterId). stale closure 방지로 ref 사용.
  const lastIdRef = useRef<number>(0);
  const bottomRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const imageInputRef = useRef<HTMLInputElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [uploading, setUploading] = useState(false);

  // 브로드캐스트/로드된 메시지의 mine을 내 userId 기준으로 정규화한다(브로드캐스트엔 수신자별 mine이 없음).
  function withMine(m: MeetingChatMessage): MeetingChatMessage {
    if (myId == null) return m;
    const mine = String(m.senderId) === myId;
    return mine === m.mine ? m : { ...m, mine };
  }

  function appendMessages(incoming: MeetingChatMessage[]) {
    if (incoming.length === 0) return;
    setMessages((prev) => {
      const seen = new Set(prev.map((m) => m.id));
      const added = incoming.filter((m) => !seen.has(m.id)).map(withMine);
      if (added.length === 0) return prev;
      const merged = [...prev, ...added];
      const last = merged[merged.length - 1];
      if (last) lastIdRef.current = last.id;
      return merged;
    });
  }

  // 리액션 등으로 갱신된 단일 메시지를 목록에 반영한다.
  function updateMessage(updated: MeetingChatMessage) {
    setMessages((prev) => prev.map((m) => (m.id === updated.id ? updated : m)));
  }

  // WebSocket 리액션 이벤트를 해당 메시지에 반영한다.
  // 서버는 이모지별 userId 목록을 보내고, count/mine은 내 userId로 여기서 계산한다.
  function applyReactionEvent(messageId: number, entries: ReactionEventEntry[]) {
    setMessages((prev) =>
      prev.map((m) => {
        if (m.id !== messageId) return m;
        const reactions: MeetingChatReaction[] = entries.map((e) => ({
          emoji: e.emoji,
          count: e.userIds.length,
          mine: myId != null && e.userIds.some((uid) => String(uid) === myId),
        }));
        return sameReactions(m.reactions, reactions) ? m : { ...m, reactions };
      }),
    );
  }

  // 메시지에 이모지 리액션 토글(이모지별 독립). 응답으로 온 집계 결과로 해당 메시지를 갱신한다.
  // 여러 이모지를 연속으로 달 수 있도록 선택해도 피커를 닫지 않는다(닫기는 🙂 버튼으로).
  function removeMessage(messageId: number) {
    setMessages((prev) => prev.filter((m) => m.id !== messageId));
    setActionFor((cur) => (cur?.id === messageId ? null : cur));
  }

  function showToast(text: string) {
    setToast(text);
    setTimeout(() => setToast((t) => (t === text ? null : t)), 1500);
  }

  // 길게 누르기(0.5초). 손가락이 움직이면(스크롤) 취소. 데스크톱은 우클릭(contextmenu)으로도 연다.
  // 내 메시지 → 복사·삭제 메뉴, 다른 사람 메시지 → 리액션 이모지(카카오톡처럼).
  function longPressHandlers(onFire: () => void) {
    const cancel = () => {
      if (pressTimer.current) clearTimeout(pressTimer.current);
      pressTimer.current = null;
    };
    return {
      onPointerDown: () => {
        pressFired.current = false;
        cancel();
        pressTimer.current = setTimeout(() => {
          pressFired.current = true;
          onFire();
        }, 500);
      },
      onPointerUp: cancel,
      onPointerLeave: cancel,
      onPointerMove: (e: React.PointerEvent) => {
        if (Math.abs(e.movementX) + Math.abs(e.movementY) > 4) cancel();
      },
      onPointerCancel: cancel,
      onContextMenu: (e: React.MouseEvent) => {
        e.preventDefault();
        cancel();
        pressFired.current = true;
        onFire();
      },
      // 길게 누른 직후의 클릭(사진 크게 보기 등)은 막는다
      onClickCapture: (e: React.MouseEvent) => {
        if (pressFired.current) {
          e.preventDefault();
          e.stopPropagation();
          pressFired.current = false;
        }
      },
    };
  }

  async function handleCopy(m: MeetingChatMessage) {
    setActionFor(null);
    const text = m.content ?? "";
    try {
      await navigator.clipboard.writeText(text);
    } catch {
      // clipboard API가 막힌 WebView 등: 임시 textarea로 복사
      const ta = document.createElement("textarea");
      ta.value = text;
      ta.style.position = "fixed";
      ta.style.opacity = "0";
      document.body.appendChild(ta);
      ta.select();
      document.execCommand("copy");
      ta.remove();
    }
    showToast("복사했어요");
  }

  async function handleDeleteMessage(m: MeetingChatMessage) {
    setActionFor(null);
    if (!window.confirm("정말 삭제하시겠습니까?")) return;
    try {
      await apiClient.deleteMeetingMessage(meetingId, m.id);
      removeMessage(m.id);
    } catch (e) {
      showToast(e instanceof Error ? e.message : "삭제하지 못했어요.");
    }
  }

  async function handleReact(messageId: number, emoji: string) {
    try {
      const updated = await apiClient.reactToMeetingMessage(meetingId, messageId, emoji);
      updateMessage(updated);
    } catch {
      // 리액션 실패는 조용히 무시(대화 흐름을 막지 않음)
    }
  }

  // 모임 이름(헤더용) — 실패해도 채팅엔 영향 없다.
  // 화면에 보인 마지막 메시지를 '본 것'으로 기록한다(북메이트 목록의 새 톡 표시용).
  useEffect(() => {
    const last = messages[messages.length - 1];
    if (last) markMessagesSeen(meetingId, last.id);
  }, [messages, meetingId]);

  // 채팅방을 보고 있으면 이 모임 알림은 읽은 것으로 처리한다(들어올 때 + 보는 중 새 메시지가 올 때).
  const lastSeenId = messages[messages.length - 1]?.id;
  useEffect(() => {
    if (!ready || error) return;
    apiClient.markMeetingNotificationsRead(meetingId).catch(() => {});
  }, [ready, error, meetingId, lastSeenId]);

  useEffect(() => {
    if (!ready) return;
    let cancelled = false;
    apiClient.getMeeting(meetingId).then(
      (m) => {
        if (cancelled) return;
        setDetail(m);
        setHeader({
            name: m.name,
            readingMode: m.readingMode,
            closed: m.status === "CLOSED",
            closedAt: m.closedAt ?? null,
            bookTitle: m.book.title,
            isHost: m.isHost,
            coverImageUrl: m.book.coverImageUrl,
            spineImageUrl: m.book.spineImageUrl,
            primaryColor: m.book.primaryColor,
            memberCount: m.currentMemberCount,
            members: m.members,
          });
      },
      () => {},
    );
    return () => { cancelled = true; };
  }, [ready, meetingId, lastSystemId]);

  useEffect(() => {
    if (!ready) return;
    let cancelled = false;
    apiClient.getBlockedUsers().then(
      (list) => { if (!cancelled) setBlockedIds(new Set(list.map((u) => u.userId))); },
      () => {},
    );
    return () => { cancelled = true; };
  }, [ready]);

  // 최초 로드
  useEffect(() => {
    if (!ready) return;
    let cancelled = false;
    setLoading(true);
    setError(null);
    apiClient
      .getMeetingMessages(meetingId)
      .then((list) => {
        if (cancelled) return;
        setMessages(list.map(withMine));
        const last = list[list.length - 1];
        if (last) lastIdRef.current = last.id;
      })
      .catch((e) => {
        if (!cancelled) setError(e instanceof Error ? e.message : "대화를 불러오지 못했어요.");
      })
      .finally(() => { if (!cancelled) setLoading(false); });
    return () => { cancelled = true; };
  }, [ready, meetingId]);

  // 실시간 수신: WebSocket으로 새 메시지/리액션을 push 받는다(폴링 대체).
  // 전송·리액션은 기존 REST로 하고, 서버가 저장 후 참여자 전원에게 브로드캐스트한다.
  useEffect(() => {
    if (!ready || error) return;
    if (!authStorage.getAccessToken()) return;

    let closed = false;
    let ws: WebSocket | null = null;
    let retry = 0;
    let reconnectTimer: ReturnType<typeof setTimeout> | null = null;

    function scheduleReconnect() {
      if (closed) return;
      retry += 1;
      const delay = Math.min(1000 * 2 ** retry, 15000);
      reconnectTimer = setTimeout(connect, delay);
    }

    function connect() {
      // 재연결마다 최신 토큰을 읽는다(세션 중 토큰이 갱신돼도 핸드셰이크가 통과하도록).
      const token = authStorage.getAccessToken();
      if (!token) {
        scheduleReconnect();
        return;
      }
      ws = new WebSocket(meetingChatSocketUrl(meetingId, token));

      ws.onopen = () => {
        retry = 0;
        // (재)연결 시 끊긴 동안 놓친 메시지를 afterId로 보충한다.
        apiClient
          .getMeetingMessages(meetingId, lastIdRef.current || undefined)
          .then((list) => appendMessages(list))
          .catch(() => {});
      };

      ws.onmessage = (ev) => {
        try {
          const data = JSON.parse(ev.data);
          if (data.type === "MESSAGE" && data.message) {
            appendMessages([data.message as MeetingChatMessage]);
          } else if (data.type === "DELETE" && typeof data.messageId === "number") {
            removeMessage(data.messageId);
          } else if (data.type === "REACTION" && typeof data.messageId === "number") {
            applyReactionEvent(data.messageId, (data.reactions ?? []) as ReactionEventEntry[]);
          }
        } catch {
          // 파싱 실패 메시지는 무시
        }
      };

      ws.onclose = () => {
        scheduleReconnect(); // 지수 백오프로 재연결(최대 15초)
      };

      ws.onerror = () => {
        ws?.close(); // onclose로 이어져 재연결 로직을 탄다
      };
    }

    connect();

    return () => {
      closed = true;
      if (reconnectTimer) clearTimeout(reconnectTimer);
      ws?.close();
    };
  }, [ready, error, meetingId]);

  // 새 메시지가 오면 맨 아래로 스크롤. 리액션만 바뀐 경우(길이 동일)는 스크롤하지 않는다.
  const messageCount = visibleMessages.length;
  const lastMessageId = visibleMessages[visibleMessages.length - 1]?.id;
  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messageCount, lastMessageId]);

  async function handleSend(e: React.FormEvent) {
    e.preventDefault();
    const content = input.trim();
    if (!content || sending) return;
    setSending(true);
    try {
      const saved = await apiClient.sendMeetingMessage(meetingId, { content });
      appendMessages([saved]);
      setInput("");
      setShowEmoji(false);
    } catch (err) {
      // 전송 실패로 대화 목록 전체를 에러 화면으로 바꾸지 않는다(입력 내용 유지).
      window.alert(err instanceof Error ? err.message : "메시지 전송에 실패했어요.");
      // 그 사이 모임이 끝났을 수 있으니 헤더를 다시 불러와 입력창 잠금을 반영한다
      apiClient.getMeeting(meetingId).then(
        (m) => {
          setDetail(m);
          setHeader((h) => (h ? { ...h, closed: m.status === "CLOSED", closedAt: m.closedAt ?? null } : h));
        },
        () => {},
      );
    } finally {
      setSending(false);
    }
  }

  // 이모티콘은 고르는 즉시 한 개짜리 메시지로 보낸다(입력 중인 글은 그대로 둔다).
  async function sendEmoticon(id: string) {
    if (sending) return;
    setSending(true);
    try {
      const saved = await apiClient.sendMeetingMessage(meetingId, { content: emoticonToken(id) });
      appendMessages([saved]);
      setShowEmoji(false);
    } catch (err) {
      window.alert(err instanceof Error ? err.message : "이모티콘 전송에 실패했어요.");
    } finally {
      setSending(false);
    }
  }

  // 사진/파일 업로드 후 첨부 메시지를 전송한다. 업로드 실패는 대화를 막지 않도록 alert로만 알린다.
  async function handlePickImage(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    e.target.value = ""; // 같은 파일 재선택 허용
    if (!file || uploading) return;
    setUploading(true);
    try {
      const { url } = await apiClient.uploadImage(file);
      const saved = await apiClient.sendMeetingMessage(meetingId, {
        attachmentUrl: url,
        attachmentType: "IMAGE",
        attachmentName: file.name,
        attachmentSize: file.size,
      });
      appendMessages([saved]);
    } catch (err) {
      window.alert(err instanceof Error ? err.message : "사진 전송에 실패했어요.");
    } finally {
      setUploading(false);
    }
  }

  async function handlePickFile(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file || uploading) return;
    setUploading(true);
    try {
      const res = await apiClient.uploadFile(file);
      const saved = await apiClient.sendMeetingMessage(meetingId, {
        attachmentUrl: res.url,
        attachmentType: "FILE",
        attachmentName: res.name ?? file.name,
        attachmentSize: res.size ?? file.size,
      });
      appendMessages([saved]);
    } catch (err) {
      window.alert(err instanceof Error ? err.message : "파일 전송에 실패했어요.");
    } finally {
      setUploading(false);
    }
  }

  if (!ready) return null;

  return (
    <main className="mx-auto flex h-screen max-w-md flex-col bg-white">
      {/* 헤더(12/16 요청): 위 줄 = 뒤로 · 초대/정보, 아래 줄 = 표지 · 모임 정보 · 다음 책 */}
      <header className="sticky top-0 z-10 bg-white px-5 pt-[max(1.25rem,env(safe-area-inset-top))]">
        <div className="flex items-center justify-between">
          <button
            onClick={() => router.back()}
            aria-label="뒤로"
            className="-ml-1 flex h-9 w-9 items-center justify-center text-gray-900"
          >
            <span aria-hidden className="text-2xl leading-none">←</span>
          </button>
          <div className="flex items-center gap-4 text-gray-900">
            {header && !header.closed && (
              <button type="button" aria-label="친구 초대하기" onClick={() => setInviteOpen(true)}>
                <PersonPlusIcon />
              </button>
            )}
            <Link href={`/community/${meetingId}`} aria-label="책모임 정보">
              <PersonArrowIcon />
            </Link>
          </div>
        </div>
        <div className="mt-2 flex items-end gap-3 border-b border-ink pb-4">
          {header && (
            <MeetingCover
              title={header.name}
              coverImageUrl={header.coverImageUrl ?? header.spineImageUrl}
              primaryColor={header.primaryColor}
              className="h-20 w-14 shrink-0"
            />
          )}
          {/* 모임명 클릭 시 모임 정보 페이지로 이동 */}
          <Link href={`/community/${meetingId}`} className="min-w-0 flex-1">
            <h1 className="truncate text-base font-bold text-gray-900">{header?.name ?? "대화방"}</h1>
            {header && (
              <p className="mt-0.5 flex items-center gap-1.5 text-base font-bold text-gray-900">
                <span className="truncate">{header.bookTitle}</span>
                {header.closed && (
                  <span className="shrink-0 rounded-full bg-gray-900 px-2 py-0.5 text-[10px] font-bold text-white">종료</span>
                )}
              </p>
            )}
            {header && <p className="mt-1 text-[11px] text-gray-500">{header.readingMode === "SOLO" ? "따로 읽기" : "같이 읽기"}</p>}
            <p className="text-[11px] text-gray-500">
              {!header
                ? "참여자 대화방"
                : header.closed
                  ? `${header.memberCount}명이 함께 읽었어요${header.closedAt ? ` · ${formatDot(header.closedAt)} 종료` : ""}`
                  : `${header.memberCount}명 참여 중`}
            </p>
          </Link>
          {header && !header.closed && (
            <button
              onClick={() =>
                header.isHost
                  ? router.push(`/community/${meetingId}/next-book`)
                  : window.alert("다음 책은 모임장만 정할 수 있어요.")
              }
              className="shrink-0 rounded-full border border-ink bg-point px-4 py-1.5 text-xs font-bold text-gray-900 transition-colors hover:brightness-95"
            >
              다음 책 →
            </button>
          )}
        </div>
      </header>
      <InviteSheet open={inviteOpen} meeting={detail} onClose={() => setInviteOpen(false)} />

      {/* 참여자 */}
      {header && header.members.length > 0 && (
        <div className="mx-5 flex items-center gap-3 overflow-x-auto border-b border-ink py-3">
          {header.members.map((m) => (
            <div key={m.userId} className="flex w-12 shrink-0 flex-col items-center gap-1">
              <Avatar
                nickname={m.nickname}
                src={m.profileImageUrl}
                color={m.profileColor ?? undefined}
                size={44}
                border="thin"
              />
              <span className="w-full truncate text-center text-[11px] text-gray-600">{m.nickname}</span>
            </div>
          ))}
        </div>
      )}

      {/* 메시지 목록 */}
      <div className="flex flex-1 flex-col overflow-y-auto px-4 py-4">
        {loading ? (
          <p className="py-10 text-center text-sm text-gray-400">불러오는 중...</p>
        ) : error ? (
          <p className="py-10 text-center text-sm text-red-600">{error}</p>
        ) : visibleMessages.length === 0 ? (
          <div className="flex flex-1 flex-col items-center justify-center gap-3 text-center">
            <BubbleIcon size={56} className="text-gray-300" />
            <p className="text-sm font-medium text-gray-400">
              아직 대화가 없어요.
              <br />
              첫 메시지를 남겨보세요.
            </p>
          </div>
        ) : (
          visibleMessages.map((m, i) => {
            const prev = visibleMessages[i - 1];
            const next = visibleMessages[i + 1];
            const d = new Date(m.createdAt);
            const showDate = !prev || !sameDay(new Date(prev.createdAt), d);
            // 다음 책 구분선 앞뒤로는 말풍선 묶음을 끊는다
            const startOfGroup =
              showDate || !prev || prev.senderId !== m.senderId || isSystem(prev);
            const endOfGroup =
              !next ||
              !sameDay(new Date(next.createdAt), d) ||
              next.senderId !== m.senderId ||
              isSystem(next);

            // 리액션 집계 칩(양쪽 메시지 공통). 내가 누른 이모지는 강조.
            const chips = m.reactions.length > 0 && (
              <div className={`mt-1 flex flex-wrap gap-1 ${m.mine ? "justify-end" : ""}`}>
                {m.reactions.map((r) => (
                  <button
                    key={r.emoji}
                    type="button"
                    onClick={() => handleReact(m.id, r.emoji)}
                    className={`flex items-center gap-1 rounded-full px-2 py-0.5 text-xs transition-colors ${
                      r.mine
                        ? "bg-gray-900/10 font-medium text-gray-900"
                        : "bg-white text-gray-600 hover:bg-gray-50"
                    }`}
                  >
                    <span aria-hidden>{r.emoji}</span>
                    <span className="tabular-nums">{r.count}</span>
                  </button>
                ))}
              </div>
            );

            return (
              <div key={m.id}>
                {showDate && (
                  <div className="my-4 flex justify-center">
                    <span className="rounded-full bg-gray-900/5 px-3 py-1 text-[11px] font-medium text-gray-500">
                      {dateLabel(m.createdAt)}
                    </span>
                  </div>
                )}

                {m.type === "BOOK_CHANGE" ? (
                  <BookChangeNotice m={m} />
                ) : m.type === "HOST_CHANGE" ? (
                  <p className="my-5 text-center text-xs text-gray-500">{m.content}</p>
                ) : m.type === "MEETING_CLOSE" ? (
                  <div className="my-5">
                    <DividerLabel strong>{m.content}</DividerLabel>
                  </div>
                ) : m.mine ? (
                  <div className={startOfGroup ? "mt-4" : "mt-1"}>
                    {/* 내 말풍선(12/16 요청): 오른쪽 정렬, 묶음 시작에 닉네임 + 아바타를 오른쪽에. 시간은 말풍선 왼쪽 아래.
                        길게 누르면 복사·삭제 메뉴 */}
                    {startOfGroup && (
                      <div className="mb-1 flex items-center justify-end gap-2">
                        <p className="text-sm font-bold text-gray-900">{m.senderNickname}</p>
                        <Avatar
                          nickname={m.senderNickname}
                          src={m.senderProfileImageUrl}
                          color={m.senderProfileColor ?? undefined}
                          size={36}
                          border="none"
                        />
                      </div>
                    )}
                    <div className="flex items-end justify-end gap-1.5 pr-11">
                      {endOfGroup && (
                        <span className="mb-0.5 shrink-0 text-[10px] text-gray-400">{formatTime(m.createdAt)}</span>
                      )}
                      <div
                        {...longPressHandlers(() => {
                          setReactingTo(null);
                          setActionFor(m);
                        })}
                        className="flex max-w-[74%] select-none flex-col items-end gap-1 [-webkit-touch-callout:none]"
                      >
                        <AttachmentBlock m={m} mine />
                        <MessageBody content={m.content} />
                      </div>
                    </div>
                    {chips}
                  </div>
                ) : (
                  <div className={`flex items-start gap-2 ${startOfGroup ? "mt-4" : "mt-1"}`}>
                    <div className="w-9 shrink-0">
                      {startOfGroup && (
                        <Avatar
                          nickname={m.senderNickname}
                          src={m.senderProfileImageUrl}
                          color={m.senderProfileColor ?? undefined}
                          size={36}
                          border="none"
                        />
                      )}
                    </div>
                    <div className="min-w-0">
                      {startOfGroup && (
                        <p className="mb-1 ml-1 text-sm font-bold text-gray-900">{m.senderNickname}</p>
                      )}
                      <div className="relative flex items-end gap-1.5">
                        {/* 길게 누르면 리액션 이모지 선택 + 복사 · 신고(카카오톡처럼) */}
                        <div
                          {...longPressHandlers(() => {
                            setActionFor(null);
                            setReactingTo(m.id);
                          })}
                          className="flex max-w-[74%] select-none flex-col gap-1 [-webkit-touch-callout:none]"
                        >
                          <AttachmentBlock m={m} mine={false} />
                          <MessageBody content={m.content} />
                        </div>
                        {endOfGroup && (
                          <span className="mb-0.5 shrink-0 text-[10px] text-gray-400">{formatTime(m.createdAt)}</span>
                        )}
                        {/* 리액션 이모지 피커 + 복사 · 신고 */}
                        {reactingTo === m.id && (
                          <div className="absolute bottom-full left-0 z-10 mb-1 flex items-center gap-0.5 rounded-full border border-gray-200 bg-white px-1.5 py-1 shadow-lg">
                            {REACTION_EMOJIS.map((emoji) => {
                              const picked = m.reactions.some((r) => r.emoji === emoji && r.mine);
                              return (
                                <button
                                  key={emoji}
                                  type="button"
                                  onClick={() => {
                                    setReactingTo(null); // 고르면 닫기(카카오톡처럼)
                                    handleReact(m.id, emoji);
                                  }}
                                  className={`flex h-8 w-8 items-center justify-center rounded-full text-lg transition-colors hover:bg-gray-100 ${
                                    picked ? "bg-gray-100" : ""
                                  }`}
                                >
                                  {emoji}
                                </button>
                              );
                            })}
                            {m.content && !emoticonSrc(m.content) && (
                              <>
                                <span className="mx-1 h-5 w-px bg-gray-200" aria-hidden />
                                <button
                                  type="button"
                                  onClick={() => {
                                    setReactingTo(null);
                                    handleCopy(m);
                                  }}
                                  className="h-8 shrink-0 whitespace-nowrap rounded-full px-2.5 text-sm font-medium text-gray-700 transition-colors hover:bg-gray-100"
                                >
                                  복사
                                </button>
                              </>
                            )}
                            <button
                              type="button"
                              onClick={() => {
                                setReactingTo(null);
                                setReportTarget({ userId: m.senderId, nickname: m.senderNickname, messageId: m.id });
                              }}
                              className="h-8 shrink-0 whitespace-nowrap rounded-full px-2.5 text-sm font-medium text-red-600 transition-colors hover:bg-gray-100"
                            >
                              신고
                            </button>
                          </div>
                        )}
                      </div>
                      {chips}
                    </div>
                  </div>
                )}
              </div>
            );
          })
        )}
        <div ref={bottomRef} />
      </div>

      {/* 내 메시지 길게 누르기 메뉴: 복사 · 삭제 */}
      {actionFor && (
        <div className="fixed inset-0 z-[60] flex items-end justify-center bg-black/40" onClick={() => setActionFor(null)}>
          <div
            role="menu"
            aria-label="메시지 메뉴"
            className="w-full max-w-md px-4 pb-[max(1rem,env(safe-area-inset-bottom))]"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="overflow-hidden rounded-2xl bg-white">
              {actionFor.content && !emoticonSrc(actionFor.content) && (
                <button
                  type="button"
                  role="menuitem"
                  onClick={() => handleCopy(actionFor)}
                  className="w-full py-4 text-center text-base font-medium text-gray-900 hover:bg-gray-50"
                >
                  복사
                </button>
              )}
              <button
                type="button"
                role="menuitem"
                onClick={() => handleDeleteMessage(actionFor)}
                className={`w-full py-4 text-center text-base font-medium text-red-600 hover:bg-gray-50 ${
                  actionFor.content && !emoticonSrc(actionFor.content) ? "border-t border-gray-100" : ""
                }`}
              >
                삭제
              </button>
            </div>
            <button
              type="button"
              onClick={() => setActionFor(null)}
              className="mt-2 w-full rounded-2xl bg-white py-4 text-center text-base font-bold text-gray-900 hover:bg-gray-50"
            >
              취소
            </button>
          </div>
        </div>
      )}

      {/* 신고 · 차단 */}
      {reportTarget && (
        <ReportSheet
          key={`${reportTarget.userId}-${reportTarget.messageId}`}
          target={reportTarget}
          onClose={() => setReportTarget(null)}
          onBlocked={(userId) => {
            setBlockedIds((prev) => new Set(prev).add(userId));
            showToast("차단했어요");
          }}
        />
      )}

      {toast && (
        <div className="pointer-events-none fixed inset-x-0 bottom-28 z-[70] flex justify-center">
          <span className="rounded-full bg-gray-900/85 px-4 py-2 text-sm text-white">{toast}</span>
        </div>
      )}

      {/* 리액션 피커 바깥 탭 시 닫기 */}
      {reactingTo !== null && (
        <div
          className="fixed inset-0 z-[5]"
          aria-hidden
          onClick={() => setReactingTo(null)}
        />
      )}

      {/* 끝난 모임: 글을 올릴 수 없음 */}
      {!error && header?.closed && (
        <div className="sticky bottom-0 bg-white/95 px-4 py-3">
          <div className="flex items-center gap-3 rounded-full bg-gray-100 py-2 pl-5 pr-2 text-sm text-gray-500">
            <span aria-hidden>🔒</span>
            <span className="flex-1">끝난 모임이에요. 글을 올릴 수 없어요</span>
            <span className="flex h-9 w-9 items-center justify-center rounded-full bg-gray-300 text-white" aria-hidden>
              <PaperPlaneIcon size={16} />
            </span>
          </div>
        </div>
      )}

      {/* 입력 바(12/16 요청): 위 검정 선, 첨부·사진·이모티콘, 테두리 입력창, 노란 원형 전송 */}
      {!error && !header?.closed && (
        <div className="sticky bottom-0 border-t border-ink bg-white">
          {/* 이모티콘 패널: 고르면 바로 보낸다 */}
          {showEmoji && (
            <div className="grid grid-cols-9 gap-1 border-b border-ink px-3 py-3">
              {EMOTICON_IDS.map((id) => (
                <button
                  key={id}
                  type="button"
                  aria-label={`이모티콘 ${id}`}
                  disabled={sending}
                  onClick={() => sendEmoticon(id)}
                  className="flex aspect-square items-center justify-center rounded-lg transition-colors hover:bg-gray-100 disabled:opacity-40"
                >
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={`/images/emoticons/${id}.png`} alt="" className="h-full w-full object-contain" />
                </button>
              ))}
            </div>
          )}

          {/* 업로드 진행 표시 */}
          {uploading && (
            <div className="border-b border-gray-100 px-4 py-1.5 text-center text-xs text-gray-400">
              첨부 파일 전송 중...
            </div>
          )}

          {/* 숨겨진 파일 선택 input (사진 / 문서) */}
          <input
            ref={imageInputRef}
            type="file"
            accept="image/*"
            className="hidden"
            onChange={handlePickImage}
          />
          <input
            ref={fileInputRef}
            type="file"
            accept={FILE_ACCEPT}
            className="hidden"
            onChange={handlePickFile}
          />

          <form onSubmit={handleSend} className="flex items-center gap-1 px-3 py-3">
            <button
              type="button"
              aria-label="파일 첨부"
              disabled={uploading}
              onClick={() => fileInputRef.current?.click()}
              className="flex h-10 w-9 shrink-0 items-center justify-center rounded-full text-gray-700 transition-colors hover:bg-gray-100 disabled:opacity-40"
            >
              <PaperclipIcon size={22} />
            </button>
            <button
              type="button"
              aria-label="사진 첨부"
              disabled={uploading}
              onClick={() => imageInputRef.current?.click()}
              className="flex h-10 w-9 shrink-0 items-center justify-center rounded-full text-gray-700 transition-colors hover:bg-gray-100 disabled:opacity-40"
            >
              <PhotoIcon size={22} />
            </button>
            <button
              type="button"
              aria-label="이모티콘"
              aria-pressed={showEmoji}
              onClick={() => setShowEmoji((v) => !v)}
              className={`flex h-10 w-9 shrink-0 items-center justify-center rounded-full transition-colors hover:bg-gray-100 ${
                showEmoji ? "bg-gray-100" : ""
              }`}
            >
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src="/images/emoticons/03.png" alt="" className="h-6 w-6" />
            </button>
            <input
              ref={inputRef}
              value={input}
              onChange={(e) => setInput(e.target.value)}
              onFocus={() => setShowEmoji(false)}
              placeholder="메시지를 입력하세요"
              className="ml-1 min-w-0 flex-1 rounded-full border border-ink bg-white px-4 py-2.5 text-sm text-gray-900 outline-none placeholder:text-gray-400"
            />
            <button
              type="submit"
              aria-label="전송"
              disabled={!input.trim() || sending}
              className="ml-1 flex h-10 w-10 shrink-0 items-center justify-center rounded-full border border-ink bg-point text-gray-900 transition-colors hover:brightness-95 disabled:opacity-40"
            >
              <ArrowUpIcon />
            </button>
          </form>
        </div>
      )}
    </main>
  );
}
