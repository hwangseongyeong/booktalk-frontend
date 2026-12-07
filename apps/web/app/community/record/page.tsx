"use client";

import { Suspense, useEffect, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import {
  apiClient,
  resolveAssetUrl,
  type ReadingRecord,
} from "@booktalk/api-client";
import { useRequireAuth } from "../../../lib/useRequireAuth";
import { CameraSparkleIcon } from "../../../components/icons";

// 카메라로 다녀오는 동안 작성 중이던 글을 유지하기 위한 임시 저장 키
const DRAFT_KEY = "booktalk:recordDraft";

export default function RecordWritePage() {
  return (
    <Suspense fallback={<div className="min-h-screen bg-white" />}>
      <RecordWriteInner />
    </Suspense>
  );
}

function RecordWriteInner() {
  const ready = useRequireAuth();
  const router = useRouter();
  const searchParams = useSearchParams();
  const imageFromQuery = searchParams.get("image"); // 카메라에서 업로드 후 돌아올 때 전달됨
  const bookIdFromQuery = Number(searchParams.get("bookId")) || null; // 홈 '기록하기'에서 책을 지정해 들어올 때
  const noBookFromQuery = searchParams.get("bookId") === "none"; // 카메라에서 '책 없이'를 고른 경우
  // 혼자 북톡 상세의 '수정'으로 들어온 경우 수정할 기록 id(없으면 새 기록 작성)
  const editId = Number(searchParams.get("edit")) || null;
  // 어디서 들어왔는지(home | 없음=혼자 북톡). 닫기(뒤로) 시 그 화면으로 돌아간다. 카메라를 다녀와도 유지.
  const from = searchParams.get("from") === "home" ? "home" : null;
  const fromQuery = from ? `from=${from}` : "";
  // 수정 중 임시 저장은 새 글 임시 저장과 섞이지 않게 키를 나눈다
  const draftKey = editId ? `${DRAFT_KEY}:edit:${editId}` : DRAFT_KEY;

  const [content, setContent] = useState("");
  const [bookId, setBookId] = useState<number | "">("");
  const [imageUrl, setImageUrl] = useState<string | null>(null);
  const [books, setBooks] = useState<ReadingRecord[]>([]);
  // 수정 모드: 원래 사진(삭제 여부 판단용)과 연결된 책 제목(수정 중에는 책은 바꾸지 않고 보여주기만)
  const [originalImageUrl, setOriginalImageUrl] = useState<string | null>(null);
  const [editBookTitle, setEditBookTitle] = useState<string | null>(null);
  const [loadFailed, setLoadFailed] = useState(false);

  const [hydrated, setHydrated] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const imageSrc = resolveAssetUrl(imageUrl);

  // 작성 중이던 임시 글 복원 + 카메라에서 돌아온 사진 반영(새 기록 작성 시)
  useEffect(() => {
    if (editId) return; // 수정 모드는 아래에서 기존 기록을 불러와 채운다
    try {
      const raw = sessionStorage.getItem(DRAFT_KEY);
      if (raw) {
        const d = JSON.parse(raw) as { content?: string; bookId?: number | ""; imageUrl?: string | null };
        if (d.content) setContent(d.content);
        if (d.bookId !== undefined && d.bookId !== "") setBookId(d.bookId);
        if (d.imageUrl && !imageFromQuery) setImageUrl(d.imageUrl);
      }
    } catch {
      /* 손상된 임시 저장은 무시 */
    }
    if (imageFromQuery) setImageUrl(imageFromQuery);
    if (bookIdFromQuery) setBookId(bookIdFromQuery);
    if (noBookFromQuery) setBookId("");
    setHydrated(true);
    // 마운트 시 1회만
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // 수정 모드: 기존 기록을 불러와 채운다. 카메라에 다녀온 경우엔 임시 저장 + 새 사진을 우선한다.
  useEffect(() => {
    if (!ready || !editId) return;
    let cancelled = false;
    apiClient
      .getBookNote(editId)
      .then((n) => {
        if (cancelled) return;
        let draft: { content?: string; imageUrl?: string | null } | null = null;
        try {
          const raw = sessionStorage.getItem(draftKey);
          if (raw) draft = JSON.parse(raw);
        } catch {
          /* 손상된 임시 저장은 무시 */
        }
        setOriginalImageUrl(n.imageUrl);
        setEditBookTitle(n.book?.title ?? null);
        setContent(draft ? draft.content ?? "" : n.content ?? "");
        setImageUrl(imageFromQuery ?? (draft ? draft.imageUrl ?? null : n.imageUrl));
        setHydrated(true);
      })
      .catch(() => {
        if (!cancelled) setLoadFailed(true);
      });
    return () => {
      cancelled = true;
    };
    // 진입 시 1회만
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ready, editId]);

  // 변경 사항을 임시 저장(카메라 왕복 중 유실 방지)
  useEffect(() => {
    if (!hydrated) return;
    try {
      sessionStorage.setItem(draftKey, JSON.stringify({ content, bookId, imageUrl }));
    } catch {
      /* 저장 실패는 무시 */
    }
  }, [hydrated, draftKey, content, bookId, imageUrl]);

  // 기록에 연결할 수 있는 책 후보 — 내가 읽고 있는 책만
  useEffect(() => {
    if (!ready || editId) return; // 수정 모드에서는 책을 바꾸지 않는다
    let cancelled = false;
    apiClient
      .getMyReadingRecords()
      .then((list) => {
        if (cancelled) return;
        // 같은 책이 여러 번 담긴 경우(재독 등)에도 선택지에는 한 번만 보이게 책 id로 중복 제거
        const seen = new Set<number>();
        setBooks(
          list.filter((r) => {
            if (r.status !== "READING" || seen.has(r.book.id)) return false;
            seen.add(r.book.id);
            return true;
          }),
        );
      })
      .catch(() => {
        /* 책 목록은 선택 사항이라 실패해도 작성은 가능 */
      });
    return () => {
      cancelled = true;
    };
  }, [ready, editId]);

  if (!ready) return null;

  const canSubmit = (content.trim().length > 0 || !!imageUrl) && !submitting && (!editId || hydrated);

  // 사진 추가/변경 — 현재 작성 내용을 저장하고 카메라로 이동
  function goToCamera() {
    try {
      sessionStorage.setItem(draftKey, JSON.stringify({ content, bookId, imageUrl }));
    } catch {
      /* 저장 실패는 무시 */
    }
    if (editId) {
      // 수정 모드: 카메라 ↔ 수정 화면을 replace로 오가 뒤로가기 스택을 [상세 → 수정]으로 유지
      router.replace(`/community/camera?edit=${editId}`);
      return;
    }
    router.push(`/community/camera${fromQuery ? `?${fromQuery}` : ""}`);
  }

  function clearDraft() {
    try {
      sessionStorage.removeItem(draftKey);
    } catch {
      /* 무시 */
    }
  }

  // 작성 취소 — 임시 글 버리고 들어온 화면으로(홈에서 왔으면 홈, 아니면 혼자 북톡)
  function handleClose() {
    clearDraft();
    if (editId) {
      backToDetail();
      return;
    }
    router.push(from === "home" ? "/" : "/community?tab=solo");
  }

  // 수정 모드 종료 → 상세로(상세에서 push로 들어왔으므로 back. 직접 진입이면 상세로 replace)
  function backToDetail() {
    if (typeof window !== "undefined" && window.history.length > 1) router.back();
    else router.replace(`/community/notes/${editId}`);
  }

  async function handleSubmit() {
    if (!canSubmit) return;
    setSubmitting(true);
    setError(null);
    try {
      if (editId) {
        await apiClient.updateBookNote(editId, {
          content: content.trim(), // 빈 문자열이면 글 삭제
          imageUrl: imageUrl && imageUrl !== originalImageUrl ? imageUrl : undefined,
          removeImage: !imageUrl && !!originalImageUrl ? true : undefined,
        });
        clearDraft();
        backToDetail();
        return;
      }
      await apiClient.createBookNote({
        content: content.trim() || undefined,
        imageUrl: imageUrl ?? undefined,
        bookId: bookId === "" ? undefined : bookId,
      });
      clearDraft();
      router.replace("/community?tab=solo");
    } catch (e) {
      setError(e instanceof Error ? e.message : "기록을 저장하지 못했어요.");
      setSubmitting(false);
    }
  }

  return (
    <main className="mx-auto flex min-h-screen max-w-md flex-col bg-white">
      {/* 헤더 */}
      <header className="flex items-center justify-between px-5 pb-3 pt-5">
        <button onClick={handleClose} aria-label="닫기" className="text-2xl text-gray-900">
          ‹
        </button>
        <h1 className="text-base font-bold text-gray-900">{editId ? "기록 수정" : "기록 남기기"}</h1>
        <button
          onClick={handleSubmit}
          disabled={!canSubmit}
          className="text-[15px] font-bold text-gray-900 disabled:text-gray-300"
        >
          {submitting ? "저장 중..." : "완료"}
        </button>
      </header>

      {editId && loadFailed ? (
        <p className="py-20 text-center text-sm text-gray-400">기록을 불러오지 못했어요.</p>
      ) : editId && !hydrated ? (
        <p className="py-20 text-center text-sm text-gray-400">불러오는 중...</p>
      ) : (
      <div className="flex flex-1 flex-col gap-5 px-5 pb-8 pt-2">
        {/* 수정 모드: 연결된 책은 보여주기만 */}
        {editId && editBookTitle && <p className="text-lg font-bold text-gray-900">{editBookTitle}</p>}

        {/* 사진 (선택) */}
        {imageSrc ? (
          <div className="flex flex-col gap-2">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={imageSrc} alt="첨부한 사진" className="w-full rounded-2xl object-cover" />
            <div className="flex items-center gap-3">
              <button
                onClick={goToCamera}
                className="flex-1 rounded-xl border border-gray-200 py-2.5 text-sm font-bold text-gray-700 hover:bg-gray-50"
              >
                사진 변경
              </button>
              <button
                onClick={() => setImageUrl(null)}
                className="flex-1 rounded-xl border border-gray-200 py-2.5 text-sm font-bold text-gray-400 hover:bg-gray-50"
              >
                사진 삭제
              </button>
            </div>
          </div>
        ) : (
          <button
            onClick={goToCamera}
            className="flex w-full flex-col items-center justify-center gap-2 rounded-2xl border border-dashed border-gray-300 py-10 text-gray-400 hover:bg-gray-50"
          >
            <CameraSparkleIcon size={44} className="text-gray-700" />
            <span className="text-sm font-medium">사진 추가하기 (선택)</span>
          </button>
        )}

        {/* 책 연결(선택) */}
        {books.length > 0 && (
          <label className="flex flex-col gap-1.5">
            <span className="text-sm font-bold text-gray-700">책 연결 (선택)</span>
            {/* 박스가 얇아 보여 세로를 키움(12/01 요청). iOS는 기본 select 높이를 무시하므로 appearance-none + 꺾쇠 직접 표시 */}
            <span className="relative">
            <select
              value={bookId}
              onChange={(e) => setBookId(e.target.value === "" ? "" : Number(e.target.value))}
              className="h-14 w-full appearance-none rounded-2xl border border-gray-300 bg-white pl-4 pr-10 text-[15px] text-gray-900"
            >
              <option value="">책 없이 기록</option>
              {books.map((r) => (
                <option key={r.id} value={r.book.id}>
                  {r.book.title}
                </option>
              ))}
            </select>
              <span aria-hidden className="pointer-events-none absolute right-4 top-1/2 -translate-y-1/2 text-gray-400">
                <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2.4} strokeLinecap="round" strokeLinejoin="round">
                  <path d="M6 9 L12 15 L18 9" />
                </svg>
              </span>
            </span>
          </label>
        )}

        {/* 글 */}
        <textarea
          value={content}
          onChange={(e) => setContent(e.target.value)}
          placeholder="읽다가 멈춘 문장, 떠오른 생각을 가볍게 남겨 보세요"
          rows={8}
          className="w-full flex-1 resize-none rounded-2xl border border-gray-200 px-4 py-3.5 text-[15px] leading-relaxed text-gray-900 placeholder:text-gray-400 focus:border-gray-900 focus:outline-none"
        />

        {error && <p className="text-sm text-red-600">{error}</p>}

        <button
          onClick={handleSubmit}
          disabled={!canSubmit}
          className="flex items-center justify-center rounded-full bg-point py-3.5 text-[15px] font-bold text-gray-900 transition-colors hover:brightness-95 disabled:opacity-40"
        >
          {submitting ? "저장 중..." : editId ? "수정 완료" : "기록 남기기"}
        </button>
      </div>
      )}
    </main>
  );
}
