"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import {
  apiClient,
  type BookSearchResult,
  type MeetingDetail,
} from "@booktalk/api-client";
import { useRequireAuth } from "../../../lib/useRequireAuth";
import { BooksStackIcon } from "../../../components/icons";
import { NotificationBell } from "../../../components/header-actions";
import { MeetingCover } from "../../../components/community";
import { KakaoInviteButton } from "../../../components/bookmate-sheets";

export default function CreateMeetingPage() {
  const ready = useRequireAuth();
  const router = useRouter();

  const [name, setName] = useState("");
  const [intro, setIntro] = useState(""); // 모임 소개(선택)
  const [book, setBook] = useState<BookSearchResult | null>(null);

  // 책 선택(검색) 패널
  const [pickerOpen, setPickerOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [results, setResults] = useState<BookSearchResult[]>([]);
  const [searching, setSearching] = useState(false);
  const [searchError, setSearchError] = useState<string | null>(null);

  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);
  // 만들기 완료 → 바로 카카오톡 친구 초대 단계(12/03 회의: 초대 코드 방식 대신 카카오톡 초대)
  const [created, setCreated] = useState<MeetingDetail | null>(null);

  if (!ready) return null;

  const canSubmit = !!book && name.trim().length > 0 && !submitting;

  async function handleSearch(e?: React.SyntheticEvent) {
    e?.preventDefault();
    if (!query.trim()) return;
    setSearching(true);
    setSearchError(null);
    try {
      setResults(await apiClient.searchBooks(query));
    } catch (err) {
      setSearchError(err instanceof Error ? err.message : "책 검색에 실패했어요.");
    } finally {
      setSearching(false);
    }
  }

  function pickBook(item: BookSearchResult) {
    setBook(item);
    setPickerOpen(false);
    if (!name.trim()) setName(`${item.title} 함께 읽기`);
  }

  async function handleSubmit() {
    if (!book || name.trim().length === 0 || submitting) return;
    setSubmitting(true);
    setSubmitError(null);
    try {
      // 카카오 검색 결과(id 없음)는 모임 생성 전에 먼저 로컬에 등록한다.
      let bookId = book.id;
      if (bookId == null) {
        const registered = await apiClient.registerBook({
          title: book.title,
          author: book.author ?? undefined,
          publisher: book.publisher ?? undefined,
          isbn: book.isbn ?? undefined,
          coverImageUrl: book.coverImageUrl ?? undefined,
        });
        bookId = registered.id;
      }

      // 읽는 방식/공개 범위는 현재 화면에 없으므로 기본값(함께·공개)으로 생성한다.
      const meeting = await apiClient.createMeeting({
        readingMode: "TOGETHER",
        bookId,
        name: name.trim(),
        description: intro.trim() || undefined,
        visibility: "PUBLIC",
      });
      // 초대 링크 토큰은 상세 조회(멤버에게만)로 받는다. 실패해도 모임은 만들어졌으니 목록으로 보낸다.
      try {
        setCreated(await apiClient.getMeeting(meeting.id));
      } catch {
        router.replace("/community");
      }
    } catch (err) {
      setSubmitError(err instanceof Error ? err.message : "모임 생성에 실패했어요.");
      setSubmitting(false);
    }
  }

  // 완료 단계: 만든 모임 요약 + 카카오톡 친구 초대. replace로 나가 뒤로가기로 폼에 돌아오지 않게(중복 생성 방지)
  if (created) {
    return (
      <main className="mx-auto flex min-h-screen max-w-md flex-col bg-white px-5 pb-10 pt-8">
        <div className="flex flex-1 flex-col items-center justify-center text-center">
          <MeetingCover
            title={created.book.title}
            coverImageUrl={created.book.coverImageUrl ?? created.book.spineImageUrl}
            primaryColor={created.book.primaryColor}
            className="h-28 w-20"
          />
          <h1 className="mt-6 text-2xl font-bold text-gray-900">모임을 만들었어요</h1>
          <p className="mt-2 text-base font-bold text-gray-700">{created.name}</p>
          <p className="mt-4 text-sm leading-relaxed text-gray-500">
            함께 읽을 친구를 카카오톡으로 초대해 보세요.
            <br />
            초대받은 친구는 바로 참여할 수 있어요.
          </p>
        </div>
        <KakaoInviteButton meeting={created} />
        <button
          type="button"
          onClick={() => router.replace("/community")}
          className="mt-3 w-full rounded-full border border-gray-300 bg-white py-3 text-sm font-bold text-gray-700"
        >
          완료
        </button>
      </main>
    );
  }

  return (
    <main className="mx-auto min-h-screen max-w-md bg-white px-5 pb-28 pt-8">
      {/* 헤더 */}
      <header>
        <div className="flex items-center justify-between">
          <button onClick={() => router.back()} aria-label="뒤로" className="text-2xl text-gray-900">
            ←
          </button>
          <NotificationBell className="text-gray-900" />
        </div>
        <h1 className="mt-2 text-3xl font-bold tracking-tight text-gray-900">책 모임 만들기</h1>
      </header>

      {/* 모임 이름 */}
      <section className="mt-8">
        <h2 className="text-base font-bold text-gray-900">책 모임 이름</h2>
        <input
          value={name}
          onChange={(e) => setName(e.target.value)}
          placeholder="예: 소년이 온다 함께 읽기"
          className="mt-3 w-full rounded-full border border-gray-300 bg-white px-5 py-4 text-base outline-none placeholder:text-gray-400 focus:border-gray-900"
        />
      </section>

      {/* 모임 소개 */}
      <section className="mt-7">
        <h2 className="text-base font-bold text-gray-900">책 모임 소개</h2>
        <textarea
          value={intro}
          onChange={(e) => setIntro(e.target.value)}
          placeholder="예: 한 장씩 읽고 문장을 나눠요"
          className="mt-3 h-[87px] w-full resize-none rounded-3xl border border-gray-300 bg-white px-5 py-4 text-base outline-none placeholder:text-gray-400 focus:border-gray-900"
        />
      </section>

      {/* 함께 읽을 첫 책 */}
      <section className="mt-7">
        <h2 className="text-base font-bold text-gray-900">함께 읽을 첫 책</h2>
        <button
          onClick={() => setPickerOpen(true)}
          className="mt-3 flex w-full items-center gap-4 rounded-3xl border-2 border-dashed border-gray-300 px-5 py-2.5 text-left"
        >
          {book ? (
            <>
              <MeetingCover
                title={book.title}
                coverImageUrl={book.coverImageUrl}
                className="h-12 w-9"
              />
              <div className="min-w-0 flex-1">
                <p className="truncate text-base font-bold text-gray-900">{book.title}</p>
                <p className="truncate text-sm text-gray-400">{book.author ?? "저자 미상"}</p>
              </div>
              <span className="shrink-0 text-sm font-medium text-gray-400">변경</span>
            </>
          ) : (
            <span className="relative flex h-12 w-9 items-center justify-center rounded-md border border-gray-300 text-xl text-gray-400">
              {/* 책갈피 */}
              <span className="absolute left-1/2 top-0 h-2.5 w-2 -translate-x-1/2 bg-point" aria-hidden />
              +
            </span>
          )}
        </button>

        {/* 첫 책 검색: 화면 아래에 펼치면 스크롤해야 보여서 가운데 모달로 띄운다 */}
        {pickerOpen && (
          <div
            className="fixed inset-0 z-[60] flex items-start justify-center bg-black/60 px-5 pt-[10vh]"
            onClick={() => setPickerOpen(false)}
          >
            <div
              role="dialog"
              aria-modal
              aria-label="함께 읽을 첫 책 검색"
              className="flex max-h-[80vh] w-full max-w-md flex-col rounded-3xl bg-white p-5"
              onClick={(e) => e.stopPropagation()}
              onKeyDown={(e) => e.key === "Escape" && setPickerOpen(false)}
            >
              <div className="mb-4 flex items-center justify-between">
                <h2 className="text-lg font-bold text-gray-900">함께 읽을 첫 책</h2>
                <button
                  type="button"
                  aria-label="닫기"
                  onClick={() => setPickerOpen(false)}
                  className="-mr-1 p-1 text-2xl leading-none text-gray-500"
                >
                  ×
                </button>
              </div>
              <form onSubmit={handleSearch} className="flex gap-2">
                <input
                  autoFocus
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  placeholder="제목, 저자로 검색"
                  className="min-w-0 flex-1 rounded-full border border-gray-300 bg-white px-4 py-2.5 text-sm outline-none focus:border-gray-900"
                />
                <button
                  type="button"
                  onClick={handleSearch}
                  className="shrink-0 rounded-full bg-neutral-200 px-5 py-2.5 text-sm font-bold text-gray-900 hover:bg-neutral-300"
                >
                  검색
                </button>
              </form>

              {searching && <p className="mt-4 px-1 text-center text-sm text-gray-400">불러오는 중...</p>}
              {searchError && <p className="mt-4 px-1 text-center text-sm text-red-600">{searchError}</p>}

              {!searching && !searchError && results.length === 0 && (
                <div className="flex flex-col items-center py-8 text-center text-gray-400">
                  <BooksStackIcon />
                  <p className="mt-4 text-base font-bold text-gray-700">어떤 책을 함께 읽을까요?</p>
                  <p className="mt-1 text-sm leading-relaxed">
                    제목이나 지은이 이름으로
                    <br />
                    책을 찾아보세요
                  </p>
                </div>
              )}

              {!searching && results.length > 0 && (
                <ul className="mt-3 flex min-h-0 flex-1 flex-col gap-2 overflow-y-auto">
                  {results.map((item) => (
                    <li key={`${item.source}-${item.id ?? item.isbn ?? item.title}`}>
                      <button
                        onClick={() => pickBook(item)}
                        className="flex w-full items-center gap-3 rounded-xl bg-gray-50 p-2.5 text-left hover:bg-gray-100"
                      >
                        <MeetingCover
                          title={item.title}
                          coverImageUrl={item.coverImageUrl}
                          className="h-12 w-9"
                        />
                        <div className="min-w-0 flex-1">
                          <p className="truncate text-sm font-bold text-gray-900">{item.title}</p>
                          <p className="truncate text-xs text-gray-400">{item.author ?? "저자 미상"}</p>
                        </div>
                      </button>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </div>
        )}
      </section>

      {/* 하단 고정 버튼 */}
      <div className="fixed bottom-0 left-1/2 z-50 w-full max-w-md -translate-x-1/2 bg-white px-5 pb-6 pt-3">
        {submitError && <p className="mb-2 text-center text-sm text-red-600">{submitError}</p>}
        <button
          onClick={handleSubmit}
          disabled={!canSubmit}
          className="w-full rounded-full bg-point py-4 text-base font-bold text-gray-900 transition-[filter] hover:brightness-95 disabled:opacity-40"
        >
          {submitting ? "만드는 중..." : "책 모임 만들기"}
        </button>
      </div>
    </main>
  );
}
