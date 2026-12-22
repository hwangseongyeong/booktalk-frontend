"use client";

import Link from "next/link";
import { Suspense, useCallback, useEffect, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import {
  apiClient,
  resolveAssetUrl,
  type BookNote,
  type Meeting,
} from "@booktalk/api-client";
import { useRequireAuth } from "../../lib/useRequireAuth";
import { useIsEmbeddedApp } from "../../lib/embeddedApp";
import { BottomNav } from "../../components/bottom-nav";
import { BubbleIcon, PencilIcon, PlusIcon, TrashIcon } from "../../components/icons";
import { NotifyAndAddBookActions } from "../../components/header-actions";
import { getLastSeenMessageId } from "../../lib/chatSeen";
import { ReadingModeBadge, MeetingCover } from "../../components/community";
import { BottomSheet } from "../../components/bookmate-sheets";

type BookmateTab = "함께 북톡" | "혼자 북톡";

/** 책 필터 검색: 제목·저자에 검색어가 들어 있는지(공백 무시, 대소문자 무시) */
function matchesQuery(b: { title: string; author: string | null }, q: string): boolean {
  const norm = (v: string) => v.replace(/\s+/g, "").toLowerCase();
  const key = norm(q);
  if (!key) return true;
  return norm(b.title).includes(key) || norm(b.author ?? "").includes(key);
}

/**
 * 혼자 북톡 카드(북메이트.svg 혼자기록 — 리스트는 포스트잇 요소 활용)
 * - 사진 있는 기록: 위 사진 / 아래 글 2줄 + 책 제목
 * - 글만 있는 기록: 포스트잇(큰 따옴표, 오른쪽 위 접힌 모서리), 흰색·연회색 번갈아
 */
function BookNoteCard({
  note,
  index,
  onOpen,
  onDelete,
}: {
  note: BookNote;
  index: number;
  onOpen: (note: BookNote) => void;
  onDelete: (id: number) => void;
}) {
  const image = resolveAssetUrl(note.imageUrl);
  const bookTitle = note.book?.title ?? "책 없이 남긴 기록";
  const gray = !image && index % 2 === 1;
  const open = () => onOpen(note);

  // 카드 아래: 책 제목 + 삭제(휴지통). 카드 열기와 겹치지 않게 클릭 전파를 막는다.
  const footer = (
    <div className="flex items-center gap-1">
      <p className="min-w-0 flex-1 truncate text-[11px] text-gray-400">{bookTitle}</p>
      <button
        type="button"
        aria-label="삭제"
        onClick={(e) => {
          e.stopPropagation();
          onDelete(note.id);
        }}
        className="-mr-1 flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-gray-400 hover:bg-black/5 hover:text-gray-700"
      >
        <TrashIcon size={13} />
      </button>
    </div>
  );

  return (
    <div
      role="button"
      tabIndex={0}
      onClick={open}
      onKeyDown={(e) => {
        if (e.target !== e.currentTarget) return; // 안쪽 삭제 버튼의 키 입력은 그 버튼이 처리
        if (e.key === "Enter" || e.key === " ") {
          e.preventDefault();
          open();
        }
      }}
      // 테두리·모서리는 함께 북톡 모임 카드와 맞춤(12/03 회의: 너무 진한 검정 → 중간 회색, 덜 둥글게)
      className={`relative flex aspect-[1/1.05] w-full cursor-pointer flex-col overflow-hidden rounded-xl border border-gray-300 text-left ${
        gray ? "bg-[#F2F2F2]" : "bg-white"
      } ${image ? "" : "px-3 pb-1.5 pt-3"}`}
    >
      {image ? (
        <>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={image} alt="" className="h-[52%] w-full shrink-0 border-b border-gray-300 bg-[#F2F2F2] object-cover" />
          <div className="flex min-h-0 flex-1 flex-col justify-between px-3 pb-1.5 pt-2.5">
            <p className="line-clamp-2 text-[13px] leading-snug text-gray-900">{note.content || "사진 기록"}</p>
            {footer}
          </div>
        </>
      ) : (
        <>
          {/* 접힌 모서리 */}
          <span
            aria-hidden
            className={`absolute right-0 top-0 h-6 w-6 rounded-bl-[3px] border-b border-l border-gray-300 ${gray ? "bg-white" : "bg-[#F2F2F2]"}`}
          />
          <span aria-hidden className="font-serif text-3xl font-black leading-none text-gray-300">
            &ldquo;
          </span>
          <p className="mt-2 line-clamp-4 flex-1 text-[13px] leading-snug text-gray-900">{note.content}</p>
          {footer}
        </>
      )}
    </div>
  );
}

/** 목록 카드 */
function MeetingListCard({ meeting, hasNewTalk }: { meeting: Meeting; hasNewTalk: boolean }) {
  return (
    <Link
      href={`/community/${meeting.id}/chat`}
      // 테두리·모서리는 혼자 북톡 포스트잇 카드와 맞춤(12/03 회의: 연한 회색 → 조금 진하게, 덜 둥글게)
      className="relative flex items-start gap-4 rounded-xl border border-gray-300 bg-white p-4 transition-colors hover:bg-gray-50"
    >
      <MeetingCover
        title={meeting.book.title}
        coverImageUrl={meeting.book.coverImageUrl ?? meeting.book.spineImageUrl}
        primaryColor={meeting.book.primaryColor}
        className="h-20 w-14"
      />
      <div className="min-w-0 flex-1">
        <div className="flex items-start justify-between gap-2">
          <span className="flex items-center gap-1.5">
            <ReadingModeBadge mode={meeting.readingMode} />
            {/* 새 톡: 빨간 (N) 표시 */}
            {hasNewTalk && (
              <span
                aria-label="새 톡"
                className="flex h-4 w-4 items-center justify-center rounded-full bg-red-500 text-[9px] font-bold leading-none text-white"
              >
                N
              </span>
            )}
          </span>
        </div>
        <p className="mt-1.5 truncate text-base font-bold text-gray-900">{meeting.name}</p>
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

/** 탭 아래 안내 카드(12/16 요청) */
const TAB_INTRO: Record<BookmateTab, [string, string]> = {
  "함께 북톡": ["같은 책을 읽고 함께 이야기해요", "모임방에서 생각을 나눠요"],
  "혼자 북톡": ["마음에 남은 문장을 혼자 적어요", "다른 사람에게는 보이지 않아요"],
};

/** 오른쪽 아래 노란 원형 버튼 — 탭별로 모임 만들기(+) / 기록하기(연필) (12/01·12/16 요청) */
function FloatingAction({ label, href, icon }: { label: string; href: string; icon: "plus" | "pencil" }) {
  // 앱에서는 웹 하단바(h-20)가 숨겨지고 네이티브 탭바가 아래에 붙으므로, 탭바 바로 위로 내린다(12/01 요청 6).
  const embedded = useIsEmbeddedApp();
  return (
    <div className={`pointer-events-none fixed ${embedded ? "bottom-4" : "bottom-24"} left-1/2 z-40 flex w-full max-w-md -translate-x-1/2 justify-end px-5`}>
      <Link href={href} aria-label={label} className="pointer-events-auto flex flex-col items-center gap-1">
        <span className="flex h-14 w-14 items-center justify-center rounded-full border border-ink bg-point text-ink">
          {icon === "plus" ? <PlusIcon size={22} /> : <PencilIcon size={22} />}
        </span>
        <span className="text-xs font-bold text-ink">{label}</span>
      </Link>
    </div>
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
  // 탭을 바꾸면 URL(?tab=solo)도 바꿔 둔다 → 상세에서 뒤로 왔을 때 보던 탭이 그대로 열린다
  const changeTab = useCallback(
    (t: BookmateTab) => {
      setTab(t);
      router.replace(t === "혼자 북톡" ? "/community?tab=solo" : "/community", { scroll: false });
    },
    [router],
  );
  const [meetings, setMeetings] = useState<Meeting[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // 새 톡이 있는 모임 id (이 기기에서 마지막으로 본 메시지 이후 남이 보낸 메시지가 있으면)
  const [newTalkIds, setNewTalkIds] = useState<Set<number>>(new Set());

  const [notes, setNotes] = useState<BookNote[]>([]);
  const [notesLoading, setNotesLoading] = useState(true);
  const [notesError, setNotesError] = useState<string | null>(null);
  // 혼자 북톡 책 필터(null = 전체 책)
  // 홈에서 책을 눌러 오면(?tab=solo&book=<id>) 그 책으로 거른 채 시작한다(12/16 요청)
  const [bookFilter, setBookFilter] = useState<number | null>(() => {
    const id = Number(searchParams.get("book"));
    return Number.isInteger(id) && id > 0 ? id : null;
  });
  const [filterOpen, setFilterOpen] = useState(false);
  const [filterDraft, setFilterDraft] = useState<number | null>(null);
  const [filterQuery, setFilterQuery] = useState("");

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
    const removed = notes.find((n) => n.id === id);
    setNotes((list) => list.filter((n) => n.id !== id)); // 낙관적 제거
    try {
      await apiClient.deleteBookNote(id);
    } catch {
      // 실패한 기록만 되돌린다(그 사이 다른 삭제는 유지), 최신 순 정렬 유지
      if (removed) setNotes((list) => [...list, removed].sort((a, b) => b.id - a.id));
      window.alert("삭제에 실패했어요. 다시 시도해주세요.");
    }
  }

  // 혼자 북톡에 등장하는 책(중복 제거, 최근 기록 순)
  const noteBooks = notes.reduce<{ id: number; title: string; author: string | null; coverImageUrl: string | null }[]>(
    (acc, n) => {
      if (n.book && !acc.some((b) => b.id === n.book!.id)) {
        acc.push({ id: n.book.id, title: n.book.title, author: n.book.author, coverImageUrl: n.book.coverImageUrl });
      }
      return acc;
    },
    [],
  );
  // 고른 책의 기록이 모두 지워지면 '전체 책'으로 되돌아간 것처럼 보이므로 실제 필터도 해제한다
  const activeFilter = bookFilter != null && noteBooks.some((b) => b.id === bookFilter) ? bookFilter : null;
  const filteredNotes = activeFilter == null ? notes : notes.filter((n) => n.book?.id === activeFilter);

  if (!ready) return null;

  const hasMeetings = meetings.length > 0;

  return (
    <main className="mx-auto flex min-h-screen max-w-md flex-col bg-white px-5 pb-24 pt-8">
      {/* 헤더 */}
      <header className="flex items-start justify-between">
        <h1 className="text-3xl font-bold tracking-tight text-gray-900">북메이트</h1>
        {/* 12/01 요청: 다른 탭 화면과 같은 알림·책등록. 모임 만들기는 오른쪽 아래 버튼, 초대는 모임 상세에서 */}
        <div className="flex items-center gap-4">
          <NotifyAndAddBookActions />
        </div>
      </header>

      {/* 소개 문구 */}
      <p className="mt-2 text-sm font-medium text-gray-500">
        책으로 연결되고, 이야기로 가까워지는 우리
      </p>

      {/* 탭 */}
      <div className="mt-5 flex border-b border-gray-200">
        {(["함께 북톡", "혼자 북톡"] as BookmateTab[]).map((t) => {
          const active = tab === t;
          return (
            <button
              key={t}
              onClick={() => changeTab(t)}
              className={`-mb-px flex flex-1 items-center justify-center gap-1.5 border-b-2 pb-3 text-base font-bold transition-colors ${
                active ? "border-ink text-ink" : "border-transparent text-gray-400"
              }`}
            >
              {t === "함께 북톡" ? <BubbleIcon size={20} /> : <PencilIcon size={18} />}
              {t}
            </button>
          );
        })}
      </div>

      {/* 탭 안내 */}
      <div className="mt-4 rounded-card bg-surface px-4 py-3.5">
        <p className="text-sm font-bold text-ink">{TAB_INTRO[tab][0]}</p>
        <p className="mt-0.5 text-xs font-medium text-ink-soft">{TAB_INTRO[tab][1]}</p>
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
              <div className="mt-6 flex flex-col gap-3 pb-[6.5rem]">
                <div className="flex items-baseline justify-between">
                  <h2 className="text-base font-bold text-ink">내 책모임</h2>
                  <p className="text-xs font-medium text-gray-500">{meetings.length}개 모임 참여 중</p>
                </div>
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
              <>
              {/* 책 필터 칩 → '어떤 책의 기록을 볼까요?' 시트 (북메이트.svg 혼자기록) */}
              <div className="mt-4">
                <button
                  type="button"
                  onClick={() => {
                    setFilterDraft(activeFilter);
                    setFilterQuery("");
                    setFilterOpen(true);
                  }}
                  className="flex max-w-full items-center gap-1 rounded-full border border-ink px-3.5 py-1.5 text-xs font-bold text-ink"
                >
                  <span className="truncate">
                    {activeFilter == null ? "전체 책" : noteBooks.find((b) => b.id === activeFilter)?.title ?? "전체 책"}
                  </span>
                  <span aria-hidden className="text-[10px]">▾</span>
                </button>
              </div>
              {filteredNotes.length === 0 && (
                <p className="py-10 text-center text-sm text-gray-400">이 책으로 남긴 기록이 없어요</p>
              )}
              {/* 아래 여백: 오른쪽 아래 + 버튼이 마지막 카드(휴지통)를 가리지 않게. .pb-24는 앱에서 0으로 덮이므로 임의값 사용 */}
              <div className="mt-3 grid grid-cols-2 gap-3 pb-[6.5rem]">
                {filteredNotes.map((n, i) => (
                  <BookNoteCard
                    key={n.id}
                    note={n}
                    index={i}
                    onOpen={(note) => router.push(`/community/notes/${note.id}`)}
                    onDelete={handleDeleteNote}
                  />
                ))}
              </div>
              </>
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

      {tab === "함께 북톡" ? (
        <FloatingAction label="책모임 만들기" href="/community/new" icon="plus" />
      ) : (
        <FloatingAction
          label="기록하기"
          href={activeFilter != null ? `/community/record?bookId=${activeFilter}` : "/community/record"}
          icon="pencil"
        />
      )}

      <BottomSheet open={filterOpen} onClose={() => setFilterOpen(false)}>
        <h2 className="text-xl font-bold text-gray-900">어떤 책의 기록을 볼까요?</h2>
        <input
          value={filterQuery}
          onChange={(e) => setFilterQuery(e.target.value)}
          placeholder="제목, 저자로 찾기"
          className="mt-4 w-full rounded-xl border border-gray-300 px-4 py-3 text-sm outline-none focus:border-gray-900"
        />
        <ul className="mt-3 flex max-h-72 flex-col overflow-y-auto">
          {[{ id: null as number | null, title: "전체 책", author: null as string | null, coverImageUrl: null as string | null }, ...noteBooks]
            .filter((b) => b.id == null || matchesQuery(b, filterQuery))
            .map((b) => {
              const checked = filterDraft === b.id;
              return (
                <li key={b.id ?? "all"} className="border-b border-gray-100 last:border-b-0">
                  <button
                    type="button"
                    onClick={() => setFilterDraft(b.id)}
                    className="flex w-full items-center gap-3 py-3 text-left"
                  >
                    {b.id == null ? (
                      <span className="h-10 w-7 shrink-0 rounded-sm border border-gray-300 bg-gray-50" />
                    ) : (
                      <MeetingCover title={b.title} coverImageUrl={b.coverImageUrl} className="h-10 w-7 shrink-0" />
                    )}
                    <span className="min-w-0 flex-1 truncate text-sm text-gray-900">{b.title}</span>
                    <span
                      aria-hidden
                      className={`flex h-5 w-5 shrink-0 items-center justify-center rounded border border-ink text-[11px] font-bold ${
                        checked ? "bg-point" : "bg-white"
                      }`}
                    >
                      {checked ? "V" : ""}
                    </span>
                  </button>
                </li>
              );
            })}
        </ul>
        <button
          type="button"
          onClick={() => {
            setBookFilter(filterDraft);
            setFilterOpen(false);
          }}
          className="mt-5 w-full rounded-full border border-ink bg-point py-3.5 text-[15px] font-bold text-ink"
        >
          다음
        </button>
      </BottomSheet>

      <BottomNav />
    </main>
  );
}
