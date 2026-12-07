"use client";

/**
 * 함께 북톡 — 다음 책 고르기(모임장만). 디자인: 북메이트.svg「함께 북톡 - 다음책 고르기」
 * 검색(또는 직접 등록) → 카드의 [이 책으로 정하기] → 확인 시트 [정하기] → 채팅방으로 돌아가면
 * '『이전 책』 끝 / ○○님이 다음 책을 정했어요 / 『새 책』 시작' 구분선이 보인다.
 */
import { useEffect, useState } from "react";
import { useParams, useRouter } from "next/navigation";
import { apiClient, type BookSearchResult } from "@booktalk/api-client";
import { useRequireAuth } from "../../../../lib/useRequireAuth";
import { BooksStackIcon } from "../../../../components/icons";
import { MeetingCover } from "../../../../components/community";

const SEARCH_BTN =
  "shrink-0 rounded-full border-2 border-ink bg-white px-6 text-base font-bold text-ink transition-colors hover:bg-gray-50";

export default function NextBookPage() {
  const ready = useRequireAuth();
  const router = useRouter();
  const params = useParams<{ id: string }>();
  const meetingId = Number(params.id);

  const [memberCount, setMemberCount] = useState<number | null>(null);
  const [currentBookTitle, setCurrentBookTitle] = useState<string | null>(null);

  // 검색은 화면 가운데 모달에서 한다(화면 아래로 결과가 펼쳐지면 보기 불편해서).
  const [searchOpen, setSearchOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [searched, setSearched] = useState(false);
  const [results, setResults] = useState<BookSearchResult[]>([]);
  const [searching, setSearching] = useState(false);
  const [searchError, setSearchError] = useState<string | null>(null);

  // 직접 등록(검색 결과에 없을 때)
  const [manualOpen, setManualOpen] = useState(false);
  const [manualTitle, setManualTitle] = useState("");
  const [manualAuthor, setManualAuthor] = useState("");

  // 확인 시트
  const [picked, setPicked] = useState<BookSearchResult | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);

  useEffect(() => {
    if (!ready) return;
    let cancelled = false;
    apiClient.getMeeting(meetingId).then(
      (m) => {
        if (cancelled) return;
        // 모임장이 아니면 정할 수 없으니 채팅방으로 돌려보낸다
        if (!m.isHost) {
          window.alert("다음 책은 모임장만 정할 수 있어요.");
          router.replace(`/community/${meetingId}/chat`);
          return;
        }
        setMemberCount(m.currentMemberCount);
        setCurrentBookTitle(m.book.title);
      },
      () => {},
    );
    return () => { cancelled = true; };
  }, [ready, meetingId, router]);

  if (!ready) return null;

  async function handleSearch(e?: React.SyntheticEvent) {
    e?.preventDefault();
    if (!query.trim()) return;
    setSearching(true);
    setSearchError(null);
    setManualOpen(false);
    try {
      setResults(await apiClient.searchBooks(query.trim()));
      setSearched(true);
    } catch (err) {
      setSearchError(err instanceof Error ? err.message : "책 검색에 실패했어요.");
    } finally {
      setSearching(false);
    }
  }

  function pickManual() {
    if (!manualTitle.trim()) return;
    setSubmitError(null);
    setPicked({
      id: null,
      source: "LOCAL",
      isbn: null,
      title: manualTitle.trim(),
      author: manualAuthor.trim() || null,
      publisher: null,
      coverImageUrl: null,
      yes24Url: null,
    });
  }

  async function confirm() {
    if (!picked || submitting) return;
    setSubmitting(true);
    setSubmitError(null);
    try {
      // 카카오 검색 결과·직접 입력(id 없음)은 먼저 책으로 등록한다(모임 만들기와 동일).
      let bookId = picked.id;
      if (bookId == null) {
        const registered = await apiClient.registerBook({
          title: picked.title,
          author: picked.author ?? undefined,
          publisher: picked.publisher ?? undefined,
          isbn: picked.isbn ?? undefined,
          coverImageUrl: picked.coverImageUrl ?? undefined,
        });
        bookId = registered.id;
        // 다음 단계가 실패해 다시 누를 때 같은 책을 또 등록하지 않도록 id를 기억한다
        const id = bookId;
        setPicked((p) => (p ? { ...p, id } : p));
      }
      await apiClient.setMeetingNextBook(meetingId, bookId);
      // 채팅에서 push로 왔으므로 뒤로 가면 채팅방(구분선은 실시간으로 도착). 바로 들어온 경우만 replace
      if (window.history.length > 1) router.back();
      else router.replace(`/community/${meetingId}/chat`);
    } catch (err) {
      setSubmitError(err instanceof Error ? err.message : "다음 책을 정하지 못했어요.");
      setSubmitting(false);
    }
  }

  const showEmpty = !searching && !searchError && !manualOpen && results.length === 0;

  return (
    <main className="mx-auto min-h-screen max-w-md bg-white px-5 pb-16 pt-[max(2rem,env(safe-area-inset-top))]">
      <header>
        <button onClick={() => router.back()} aria-label="뒤로" className="text-2xl text-gray-900">
          ←
        </button>
        <h1 className="mt-3 text-3xl font-bold tracking-tight text-gray-900">다음 책 고르기</h1>
        <p className="mt-4 text-lg font-bold leading-snug text-gray-900">
          읽은 책이 하나의
          <br />
          서재가 되다
        </p>
      </header>

      {/* 검색 열기: 누르면 가운데 모달로 검색 */}
      <button
        type="button"
        onClick={() => setSearchOpen(true)}
        className="mt-6 flex h-12 w-full items-center rounded-full border border-gray-300 bg-white px-5 text-left text-sm text-gray-400 hover:border-gray-900"
      >
        {query.trim() || "제목, 저자로 검색 (카카오 통합검색)"}
      </button>
      <div className="flex flex-col items-center py-20 text-center">
        <BooksStackIcon />
        <p className="mt-6 text-base font-bold text-gray-900">다음엔 어떤 책을 읽을까요?</p>
        <p className="mt-2 text-sm text-gray-400">검색창을 눌러 제목이나 지은이 이름으로 찾아보세요</p>
      </div>

      {/* 검색 모달. 책을 고르면 위에 확인 시트(z-50)가 뜨고, 취소하면 검색 결과로 돌아온다 */}
      {searchOpen && (
        <div
          className="fixed inset-0 z-40 flex items-start justify-center bg-black/60 px-5 pt-[8vh]"
          onClick={() => setSearchOpen(false)}
        >
          <div
            role="dialog"
            aria-modal
            aria-label="다음 책 검색"
            className="flex max-h-[84vh] w-full max-w-md flex-col rounded-3xl bg-white p-5"
            onClick={(e) => e.stopPropagation()}
            onKeyDown={(e) => e.key === "Escape" && !picked && setSearchOpen(false)}
          >
            <div className="mb-4 flex shrink-0 items-center justify-between">
              <h2 className="text-lg font-bold text-gray-900">다음 책 검색</h2>
              <button
                type="button"
                aria-label="닫기"
                onClick={() => setSearchOpen(false)}
                className="-mr-1 p-1 text-2xl leading-none text-gray-500"
              >
                ×
              </button>
            </div>
            <div className="min-h-0 flex-1 overflow-y-auto">
            <form onSubmit={handleSearch} className="flex h-12 shrink-0 gap-2">
              <input
                autoFocus
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="제목, 저자로 검색 (카카오 통합검색)"
                enterKeyHint="search"
                className="min-w-0 flex-1 rounded-full border border-gray-300 bg-white px-5 text-sm outline-none placeholder:text-gray-400 focus:border-gray-900"
              />
              <button type="submit" className={SEARCH_BTN}>
                검색
              </button>
            </form>

            {/* 직접 등록 */}
            {!manualOpen ? (
              (showEmpty || searched) && (
                <button
                  type="button"
                  onClick={() => {
                    setManualOpen(true);
                    if (!manualTitle) setManualTitle(query.trim());
                  }}
                  className="mt-3 w-full rounded-xl border border-dashed border-gray-300 py-3 text-center text-sm text-gray-400 hover:bg-gray-50"
                >
                  + 검색 결과에 없나요? 직접 등록하기
                </button>
              )
            ) : (
              <div className="mt-3 flex flex-col gap-2 rounded-2xl border border-dashed border-gray-300 p-4">
                <input
                  value={manualTitle}
                  onChange={(e) => setManualTitle(e.target.value)}
                  placeholder="책 제목 (필수)"
                  className="rounded-full border border-gray-300 px-4 py-3 text-sm outline-none focus:border-gray-900"
                />
                <input
                  value={manualAuthor}
                  onChange={(e) => setManualAuthor(e.target.value)}
                  placeholder="지은이 (선택)"
                  className="rounded-full border border-gray-300 px-4 py-3 text-sm outline-none focus:border-gray-900"
                />
                <div className="mt-1 flex gap-2">
                  <button
                    type="button"
                    onClick={() => setManualOpen(false)}
                    className="flex-1 rounded-full border border-gray-300 py-2.5 text-sm font-bold text-gray-700"
                  >
                    닫기
                  </button>
                  <button
                    type="button"
                    onClick={pickManual}
                    disabled={!manualTitle.trim()}
                    className="flex-1 rounded-full border border-ink bg-point py-2.5 text-sm font-bold text-ink disabled:opacity-40"
                  >
                    이 책으로 정하기
                  </button>
                </div>
              </div>
            )}

            {searching && <p className="py-10 text-center text-sm text-gray-400">찾는 중...</p>}
            {searchError && <p className="py-10 text-center text-sm text-red-600">{searchError}</p>}

            {showEmpty && (
              <div className="flex flex-col items-center py-10 text-center">
                <BooksStackIcon />
                <p className="mt-6 text-base font-bold text-gray-900">
                  {searched ? "검색 결과가 없어요" : "다음엔 어떤 책을 읽을까요?"}
                </p>
                <p className="mt-2 text-sm text-gray-400">
                  {searched ? "직접 등록해서 정할 수도 있어요" : "제목이나 지은이 이름으로 찾아보세요"}
                </p>
              </div>
            )}

            {/* 검색 결과 */}
            {!searching && results.length > 0 && (
              <ul className="mt-4 flex flex-col gap-2.5">
                {results.map((item) => {
                  const isCurrent = !!currentBookTitle && item.title === currentBookTitle;
                  return (
                    <li
                      key={`${item.source}-${item.id ?? item.isbn ?? item.title}`}
                      className="flex items-center gap-3 rounded-2xl border border-ink bg-white p-3"
                    >
                      <MeetingCover title={item.title} coverImageUrl={item.coverImageUrl} className="h-16 w-12 shrink-0" />
                      <div className="min-w-0 flex-1">
                        <p className="line-clamp-2 text-sm font-bold text-gray-900">{item.title}</p>
                        <p className="mt-0.5 truncate text-sm text-gray-400">{item.author ?? "저자 미상"}</p>
                      </div>
                      <button
                        type="button"
                        onClick={() => {
                          setSubmitError(null);
                          setPicked(item);
                        }}
                        disabled={isCurrent}
                        className="shrink-0 rounded-full border border-ink px-3.5 py-2 text-xs font-bold text-ink transition-colors hover:bg-gray-50 disabled:border-gray-300 disabled:text-gray-400"
                      >
                        {isCurrent ? "읽는 중" : "이 책으로 정하기"}
                      </button>
                    </li>
                  );
                })}
              </ul>
            )}
            </div>
          </div>
        </div>
      )}

      {/* 확인 시트 */}
      {picked && (
        <div
          className="fixed inset-0 z-50 flex items-end justify-center bg-black/60"
          onClick={() => !submitting && setPicked(null)}
        >
          <div
            role="dialog"
            aria-modal
            className="w-full max-w-md rounded-t-3xl bg-white px-6 pb-8 pt-5"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex justify-end">
              <button
                type="button"
                onClick={() => setPicked(null)}
                aria-label="닫기"
                disabled={submitting}
                className="text-xl font-bold text-gray-900"
              >
                ✕
              </button>
            </div>
            <div className="flex flex-col items-center text-center">
              <MeetingCover title={picked.title} coverImageUrl={picked.coverImageUrl} className="h-28 w-20" />
              <p className="mt-6 text-xl font-bold leading-snug text-gray-900">
                『{picked.title}』을
                <br />
                다음 책으로 정할까요?
              </p>
              {memberCount != null && (
                <p className="mt-2 text-sm text-gray-500">멤버 {memberCount}명에게 알림이 가요</p>
              )}
              {submitError && <p className="mt-3 text-sm text-red-600">{submitError}</p>}
            </div>
            <div className="mt-7 flex gap-3">
              <button
                type="button"
                onClick={() => setPicked(null)}
                disabled={submitting}
                className="flex-1 rounded-full border border-ink py-3.5 text-base font-bold text-ink"
              >
                취소
              </button>
              <button
                type="button"
                onClick={confirm}
                disabled={submitting}
                className="flex-1 rounded-full border border-ink bg-point py-3.5 text-base font-bold text-ink disabled:opacity-60"
              >
                {submitting ? "정하는 중..." : "정하기"}
              </button>
            </div>
          </div>
        </div>
      )}
    </main>
  );
}
