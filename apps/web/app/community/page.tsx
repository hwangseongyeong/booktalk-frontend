"use client";

import Link from "next/link";
import { Suspense, useEffect, useState, type ReactNode } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import {
  apiClient,
  type BookNote,
  type Meeting,
} from "@booktalk/api-client";
import { useRequireAuth } from "../../lib/useRequireAuth";
import { formatDday } from "../../lib/meetings";
import { shareMeetingToKakao } from "../../lib/kakao";
import { BottomNav } from "../../components/bottom-nav";
import { BellIcon, PlusIcon, SquarePlusIcon, UserPlusIcon } from "../../components/icons";
import { HeaderAction, HEADER_ICON_SIZE } from "../../components/header-actions";
import { getLastSeenMessageId } from "../../lib/chatSeen";
import { ReadingModeBadge, MeetingCover } from "../../components/community";

type BookmateTab = "함께 북톡" | "혼자 북톡";

/** 혼자 북톡 작성일 표기(예: 2026.10.24) */
function formatNoteDate(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "";
  const p = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}.${p(d.getMonth() + 1)}.${p(d.getDate())}`;
}

/** 혼자 북톡 카드 — 썸네일은 책표지, 클릭하면 이미지+글 상세 모달 */
function BookNoteCard({
  note,
  onOpen,
  onDelete,
}: {
  note: BookNote;
  onOpen: (note: BookNote) => void;
  onDelete: (id: number) => void;
}) {
  return (
    <div
      role="button"
      tabIndex={0}
      onClick={() => onOpen(note)}
      onKeyDown={(e) => {
        if (e.key === "Enter" || e.key === " ") {
          e.preventDefault();
          onOpen(note);
        }
      }}
      className="flex cursor-pointer gap-3 rounded-2xl border border-gray-200 bg-white p-3 shadow-sm transition-shadow hover:shadow-md"
    >
      <MeetingCover
        title={note.book?.title ?? ""}
        coverImageUrl={note.book?.coverImageUrl ?? note.book?.spineImageUrl ?? null}
        primaryColor={note.book?.primaryColor ?? null}
        className="h-20 w-14 shrink-0"
      />
      <div className="min-w-0 flex-1">
        <div className="flex items-start justify-between gap-2">
          <span className="text-xs text-gray-400">{formatNoteDate(note.createdAt)}</span>
          <button
            onClick={(e) => {
              e.stopPropagation();
              onDelete(note.id);
            }}
            aria-label="삭제"
            className="shrink-0 text-xs text-gray-300 hover:text-gray-500"
          >
            삭제
          </button>
        </div>
        {note.book && (
          <p className="mt-0.5 truncate text-sm font-bold text-gray-900">{note.book.title}</p>
        )}
        {note.content && (
          <p className="mt-1 line-clamp-2 text-sm leading-relaxed text-gray-400">{note.content}</p>
        )}
      </div>
    </div>
  );
}

/** 목록 카드 */
function MeetingListCard({ meeting, hasNewTalk }: { meeting: Meeting; hasNewTalk: boolean }) {
  return (
    <Link
      href={`/community/${meeting.id}/chat`}
      className="relative flex items-start gap-4 rounded-2xl border border-gray-200 bg-white p-4 shadow-sm transition-shadow hover:shadow-md"
    >
      <MeetingCover
        title={meeting.book.title}
        coverImageUrl={meeting.book.coverImageUrl ?? meeting.book.spineImageUrl}
        primaryColor={meeting.book.primaryColor}
        className="h-20 w-14"
      />
      <div className="min-w-0 flex-1">
        <div className="flex items-start justify-between gap-2">
          <ReadingModeBadge mode={meeting.readingMode} />
          <span className="shrink-0 text-sm font-bold text-gray-900">{formatDday(meeting.dday)}</span>
        </div>
        <p className="mt-1.5 flex items-center gap-1.5 text-base font-bold text-gray-900">
          <span className="truncate">{meeting.name}</span>
          {/* 새 톡: 카톡처럼 빨간 점 */}
          {hasNewTalk && <span aria-label="새 톡" className="h-2 w-2 shrink-0 rounded-full bg-red-500" />}
        </p>
        <p className="mt-0.5 truncate text-sm text-gray-400">
          {meeting.book.title}
          {meeting.book.author ? ` • ${meeting.book.author}` : ""}
        </p>
        <p className="mt-1 text-xs text-gray-400">
          {meeting.currentMemberCount}/{meeting.capacity}명 참여 중
        </p>
      </div>
    </Link>
  );
}

/** 빈 상태(일러스트 + 문구) */
function EmptyState({
  image,
  title,
  lines,
}: {
  image: string;
  title: string;
  lines: [string, string];
}) {
  return (
    <div className="flex flex-col items-center text-center">
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={image} alt="" className="h-36 w-auto" />
      <p className="mt-6 text-lg font-bold text-gray-900">{title}</p>
      <p className="mt-2 text-sm leading-relaxed text-gray-400">
        {lines[0]}
        <br />
        {lines[1]}
      </p>
    </div>
  );
}

/** 상단 원형 액션 버튼 (올리기 옆에 나란히). 아이콘은 추후 추가 — 지금은 빈 동그라미. */
function CircleAction({
  label,
  onClick,
  href,
  children,
}: {
  label: string;
  onClick?: () => void;
  href?: string;
  children?: ReactNode;
}) {
  const circle = (
    <span className="flex h-14 w-14 items-center justify-center rounded-full border-2 border-dashed border-gray-300 text-gray-400">
      {children}
    </span>
  );
  const labelEl = <span className="text-xs font-bold text-gray-700">{label}</span>;
  const cls = "flex flex-col items-center gap-1.5";
  if (href) {
    return (
      <Link href={href} className={cls} aria-label={label}>
        {circle}
        {labelEl}
      </Link>
    );
  }
  return (
    <button type="button" onClick={onClick} className={cls} aria-label={label}>
      {circle}
      {labelEl}
    </button>
  );
}

export default function CommunityPage() {
  return (
    <Suspense fallback={<main className="min-h-screen bg-white" />}>
      <CommunityPageInner />
    </Suspense>
  );
}

function CommunityPageInner() {
  const ready = useRequireAuth();
  const router = useRouter();
  const searchParams = useSearchParams();
  const [tab, setTab] = useState<BookmateTab>(
    searchParams.get("tab") === "solo" ? "혼자 북톡" : "함께 북톡",
  );
  const [meetings, setMeetings] = useState<Meeting[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // 새 톡이 있는 모임 id (이 기기에서 마지막으로 본 메시지 이후 남이 보낸 메시지가 있으면)
  const [newTalkIds, setNewTalkIds] = useState<Set<number>>(new Set());

  const [notes, setNotes] = useState<BookNote[]>([]);
  const [notesLoading, setNotesLoading] = useState(true);
  const [notesError, setNotesError] = useState<string | null>(null);

  // 카카오톡 친구초대: 모임이 여러 개일 때 고르는 시트 + 공유 진행 상태
  const [invitePickerOpen, setInvitePickerOpen] = useState(false);
  const [inviting, setInviting] = useState(false);

  // 함께 북톡 = 참여 중인 모임 목록
  useEffect(() => {
    if (!ready) return;
    let cancelled = false;
    setLoading(true);
    setError(null);

    apiClient
      .getJoinedMeetings()
      .then((list) => { if (!cancelled) setMeetings(list); })
      .catch((e) => {
        if (!cancelled) setError(e instanceof Error ? e.message : "모임을 불러오지 못했어요.");
      })
      .finally(() => { if (!cancelled) setLoading(false); });

    return () => { cancelled = true; };
  }, [ready]);

  // 새 톡 확인 — 본 적 없는 모임은 전체, 본 적 있으면 그 이후 메시지만 조회한다.
  useEffect(() => {
    if (meetings.length === 0) return;
    let cancelled = false;
    Promise.all(
      meetings.map(async (m) => {
        try {
          const lastSeen = getLastSeenMessageId(m.id);
          const list = await apiClient.getMeetingMessages(m.id, lastSeen ?? undefined);
          return list.some((msg) => !msg.mine && (lastSeen == null || msg.id > lastSeen)) ? m.id : null;
        } catch {
          return null;
        }
      }),
    ).then((ids) => {
      if (!cancelled) setNewTalkIds(new Set(ids.filter((id): id is number => id != null)));
    });
    return () => { cancelled = true; };
  }, [meetings]);

  // 혼자 북톡 목록
  useEffect(() => {
    if (!ready) return;
    let cancelled = false;
    setNotesLoading(true);
    setNotesError(null);

    apiClient
      .getMyBookNotes()
      .then((list) => { if (!cancelled) setNotes(list); })
      .catch((e) => {
        if (!cancelled) setNotesError(e instanceof Error ? e.message : "기록을 불러오지 못했어요.");
      })
      .finally(() => { if (!cancelled) setNotesLoading(false); });

    return () => { cancelled = true; };
  }, [ready]);

  // 혼자 북톡 삭제
  async function handleDeleteNote(id: number) {
    if (!window.confirm("이 기록을 삭제할까요?")) return;
    const prev = notes;
    setNotes((list) => list.filter((n) => n.id !== id)); // 낙관적 제거
    try {
      await apiClient.deleteBookNote(id);
    } catch {
      setNotes(prev); // 실패 시 복구
      window.alert("삭제에 실패했어요. 다시 시도해주세요.");
    }
  }

  // 카카오톡 친구초대 — 내 모임의 비공개 초대 링크를 카카오톡으로 공유한다.
  // 모임이 없으면 만들기로 유도하고, 여러 개면 어떤 모임으로 초대할지 고른다.
  function handleInviteToKakao() {
    if (meetings.length === 0) {
      if (window.confirm("초대할 모임이 없어요. 모임을 먼저 만들까요?")) {
        router.push("/community/new");
      }
      return;
    }
    if (meetings.length === 1) {
      inviteToMeeting(meetings[0]);
      return;
    }
    setInvitePickerOpen(true);
  }

  // 선택한 모임의 초대 토큰을 조회해 카카오톡으로 공유한다. (토큰은 상세에만 내려온다)
  async function inviteToMeeting(meeting: Meeting) {
    if (inviting) return;
    setInviting(true);
    try {
      const detail = await apiClient.getMeeting(meeting.id);
      if (!detail.inviteToken) {
        window.alert("초대 링크를 불러오지 못했어요.");
        return;
      }
      await shareMeetingToKakao({
        url: `${window.location.origin}/community/invite/${detail.inviteToken}`,
        meetingName: detail.name,
        bookTitle: detail.book.title,
        coverImageUrl: detail.book.coverImageUrl,
      });
      setInvitePickerOpen(false);
    } catch (e) {
      window.alert(e instanceof Error ? e.message : "초대 공유에 실패했어요.");
    } finally {
      setInviting(false);
    }
  }

  if (!ready) return null;

  const hasMeetings = meetings.length > 0;

  return (
    <main className="mx-auto flex min-h-screen max-w-md flex-col bg-white px-5 pb-24 pt-8">
      {/* 헤더 */}
      <header className="flex items-start justify-between">
        <h1 className="text-3xl font-bold tracking-tight text-gray-900">북메이트</h1>
        {/* 모임 만들기·초대하기는 하단보다 잘 보이도록 알림 옆에 둔다 */}
        <div className="flex items-center gap-4">
          <HeaderAction label="모임 만들기" href="/community/new">
            <SquarePlusIcon size={HEADER_ICON_SIZE} />
          </HeaderAction>
          <HeaderAction label="초대하기" onClick={handleInviteToKakao}>
            <UserPlusIcon size={HEADER_ICON_SIZE} />
          </HeaderAction>
          {/* 알림 화면은 준비 중 */}
          <HeaderAction label="알림">
            <BellIcon size={HEADER_ICON_SIZE} />
          </HeaderAction>
        </div>
      </header>

      {/* 소개 문구 */}
      <p className="mt-2 text-sm font-medium text-gray-500">
        책으로 연결되고, 이야기로 가까워지는 우리
      </p>

      {/* 상단 원형 액션: 올리기 + 탭별 액션 (아이콘은 추후, 지금은 빈 동그라미) */}
      <div className="mt-5 flex gap-4">
        <CircleAction label="올리기" onClick={() => window.alert("준비 중이에요.")}>
          <PlusIcon size={20} />
        </CircleAction>
        {tab === "혼자 북톡" && (
          <CircleAction label="기록 남기기" onClick={() => router.push("/community/record")} />
        )}
      </div>

      {/* 탭 */}
      <div className="mt-5 flex border-b border-gray-200">
        {(["함께 북톡", "혼자 북톡"] as BookmateTab[]).map((t) => {
          const active = tab === t;
          const count = t === "함께 북톡" ? meetings.length : notes.length;
          return (
            <button
              key={t}
              onClick={() => setTab(t)}
              className={`-mb-px flex-1 border-b-2 pb-3 text-center text-[15px] transition-colors ${
                active
                  ? "border-gray-900 font-bold text-gray-900"
                  : "border-transparent font-medium text-gray-400"
              }`}
            >
              {t} {count}
            </button>
          );
        })}
      </div>

      {/* 본문 */}
      <div className="flex flex-1 flex-col">
        {tab === "함께 북톡" ? (
          <>
            {loading ? (
              <p className="py-16 text-center text-sm text-gray-400">불러오는 중...</p>
            ) : error ? (
              <p className="py-16 text-center text-sm text-red-600">{error}</p>
            ) : hasMeetings ? (
              <div className="mt-5 flex flex-col gap-4">
                {meetings.map((m) => (
                  <MeetingListCard key={m.id} meeting={m} hasNewTalk={newTalkIds.has(m.id)} />
                ))}
              </div>
            ) : (
              <div className="flex flex-1 items-center justify-center py-10">
                <EmptyState
                  image="/images/bookmate-together.png"
                  title="아직 함께하는 북톡이 없어요"
                  lines={["같은 책을 읽고 문장을 나눌", "첫 모임을 만들어 보세요"]}
                />
              </div>
            )}
          </>
        ) : (
          <>
            {notesLoading ? (
              <p className="py-16 text-center text-sm text-gray-400">불러오는 중...</p>
            ) : notesError ? (
              <p className="py-16 text-center text-sm text-red-600">{notesError}</p>
            ) : notes.length > 0 ? (
              <div className="mt-5 flex flex-col gap-3">
                {notes.map((n) => (
                  <BookNoteCard
                    key={n.id}
                    note={n}
                    onOpen={(note) => router.push(`/community/notes/${note.id}`)}
                    onDelete={handleDeleteNote}
                  />
                ))}
              </div>
            ) : (
              <div className="flex flex-1 items-center justify-center py-10">
                <EmptyState
                  image="/images/bookmate-solo.png"
                  title="아직 남긴 기록이 없어요"
                  lines={["읽다가 멈춘 문장, 떠오른 생각을", "가볍게 남겨 보세요"]}
                />
              </div>
            )}
          </>
        )}
      </div>

      {/* 카카오톡 친구초대 — 모임이 여러 개일 때 선택 시트 */}
      {invitePickerOpen && (
        <div
          className="fixed inset-0 z-50 flex items-end justify-center bg-black/40"
          onClick={() => !inviting && setInvitePickerOpen(false)}
        >
          <div
            className="w-full max-w-md rounded-t-2xl bg-white p-5 pb-8"
            onClick={(e) => e.stopPropagation()}
          >
            <p className="text-base font-bold text-gray-900">어떤 모임으로 초대할까요?</p>
            <p className="mt-1 text-sm text-gray-400">카카오톡으로 초대 링크를 보내요.</p>
            <div className="mt-4 flex flex-col gap-2">
              {meetings.map((m) => (
                <button
                  key={m.id}
                  onClick={() => inviteToMeeting(m)}
                  disabled={inviting}
                  className="flex items-center gap-3 rounded-2xl border border-gray-200 p-3 text-left transition-colors hover:bg-gray-50 disabled:opacity-50"
                >
                  <MeetingCover
                    title={m.book.title}
                    coverImageUrl={m.book.coverImageUrl ?? m.book.spineImageUrl}
                    primaryColor={m.book.primaryColor}
                    className="h-16 w-11 shrink-0"
                  />
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-sm font-bold text-gray-900">{m.name}</span>
                    <span className="block truncate text-xs text-gray-400">{m.book.title}</span>
                  </span>
                </button>
              ))}
            </div>
            <button
              onClick={() => setInvitePickerOpen(false)}
              disabled={inviting}
              className="mt-4 w-full rounded-full border border-gray-300 py-3 text-sm font-bold text-gray-600 disabled:opacity-50"
            >
              닫기
            </button>
          </div>
        </div>
      )}

      <BottomNav />
    </main>
  );
}
