"use client";

import { useEffect, useState } from "react";
import { useParams, useRouter } from "next/navigation";
import { apiClient, resolveAssetUrl, type ReadingRecord, type ReadAmount } from "@booktalk/api-client";
import { useRequireAuth } from "../../../../lib/useRequireAuth";
import { Yes24Link, YES24_CREDIT } from "../../../../components/yes24-link";
import { BellIcon } from "../../../../components/icons";
import { FEELINGS, WordSection, splitFeelings, toggleFeeling } from "../../../../components/review-tags";

export default function ReviewPage() {
  const ready = useRequireAuth();
  const router = useRouter();
  const params = useParams<{ id: string }>();
  const recordId = Number(params.id);

  const [record, setRecord] = useState<ReadingRecord | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [deleting, setDeleting] = useState(false);

  const [endDate, setEndDate] = useState("");
  const [readAmount, setReadAmount] = useState<ReadAmount>("ALL");
  const [rating, setRating] = useState(0);
  const [feelings, setFeelings] = useState<string[]>([]);
  const [oneLineNote, setOneLineNote] = useState("");

  useEffect(() => {
    if (!ready) return;
    let cancelled = false;
    setLoading(true);
    setError(null);

    apiClient
      .getMyReadingRecords("COMPLETED")
      .then((records) => {
        if (cancelled) return;
        const found = records.find((r) => r.id === recordId) ?? null;
        setRecord(found);
        if (!found) {
          setError("리뷰를 찾지 못했어요. 완독한 책만 리뷰를 볼 수 있어요.");
          return;
        }
        // 저장된 값으로 폼을 채운다. 감상 태그는 감정+분위기(과거 장르는 FEELINGS에 없어 제외).
        setEndDate(found.endDate ?? "");
        setReadAmount((found.readAmount as ReadAmount) ?? "ALL");
        setRating(found.rating ?? 0);
        setFeelings([...found.emotions, ...found.moods].filter((w) => FEELINGS.includes(w)));
        setOneLineNote(found.oneLineNote ?? "");
      })
      .catch((e) => {
        if (!cancelled) setError(e instanceof Error ? e.message : "리뷰를 불러오지 못했어요.");
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });

    return () => { cancelled = true; };
  }, [ready, recordId]);

  const canSubmit =
    feelings.length > 0 &&
    oneLineNote.trim().length > 0 &&
    endDate.length > 0 &&
    !submitting;

  async function handleSave() {
    if (!record || !canSubmit) return;
    setSubmitting(true);
    setError(null);
    try {
      // 완독 기록 재저장(수정). complete API는 상태 가드가 없어 그대로 덮어쓴다.
      await apiClient.completeReadingRecord(record.id, {
        endDate,
        rating: rating > 0 ? rating : undefined,
        oneLineNote: oneLineNote.trim(),
        ...splitFeelings(feelings),
        genres: [],
        readAmount,
      });
      // 수정 후 북로그 완독 탭으로 돌아간다. 북로그에서 들어왔으면 뒤로 가기(탭·보기 그대로),
      // 바로 열린 경우엔 완독 탭 주소로 바꾼다.
      if (window.history.length > 1) router.back();
      else router.replace("/shelf?tab=completed");
    } catch (e) {
      setError(e instanceof Error ? e.message : "리뷰 수정에 실패했어요.");
      setSubmitting(false);
    }
  }

  // 완독 기록(리뷰 포함) 삭제. 되돌릴 수 없으니 확인을 받는다.
  async function handleDelete() {
    if (!record || submitting || deleting) return;
    if (!window.confirm("정말 삭제하시겠습니까?\n남긴 리뷰와 고른 단어도 함께 지워져요.")) return;
    setDeleting(true);
    setError(null);
    try {
      await apiClient.cancelReadingRecord(record.id);
      // 삭제 후 북로그 완독 탭으로(이 기록 화면은 더 없으니 replace).
      router.replace("/shelf?tab=completed");
    } catch (e) {
      setError(e instanceof Error ? e.message : "삭제에 실패했어요.");
      setDeleting(false);
    }
  }

  if (!ready) return null;

  const book = record?.book;
  const cover = book ? book.coverImageUrl ?? resolveAssetUrl(book.spineImageUrl) : null;

  return (
    <main className="mx-auto min-h-screen max-w-md bg-white px-6 pb-28 pt-6">
      {/* 헤더 */}
      <header className="flex items-start justify-between">
        <button
          onClick={() => router.back()}
          aria-label="뒤로"
          className="-ml-1 p-1 text-gray-900"
        >
          <svg width="26" height="26" viewBox="0 0 24 24" fill="none">
            <path d="M15 19l-7-7 7-7" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
          </svg>
        </button>
        <button aria-label="알림" className="p-1 text-gray-800">
          <BellIcon />
        </button>
      </header>
      <h1 className="mt-1 text-3xl font-extrabold text-gray-900">나의 리뷰</h1>
      <div className="mt-4 border-t border-gray-200" />

      {loading && <p className="mt-8 text-sm text-gray-400">불러오는 중...</p>}

      {!loading && error && !record && (
        <div className="mt-8 flex flex-col items-center gap-4 py-16 text-center">
          <p className="text-sm text-gray-500">{error}</p>
          <button
            onClick={() => router.push("/shelf?tab=completed")}
            className="rounded-md border border-gray-300 px-4 py-2 text-sm hover:bg-gray-50"
          >
            북로그로
          </button>
        </div>
      )}

      {!loading && record && book && (
        <>
          {/* 도서 카드 */}
          <div className="mt-5 flex items-center gap-4 rounded-2xl border border-gray-200 p-4">
            {cover ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={cover} alt={book.title} className="h-20 w-14 shrink-0 rounded-md object-cover" />
            ) : (
              <div className="h-20 w-14 shrink-0 rounded-md bg-gray-200" />
            )}
            <div className="min-w-0">
              <p className="truncate text-base font-bold text-gray-900">{book.title}</p>
              <p className="truncate text-sm text-gray-400">{book.author ?? "저자 미상"}</p>
              <Yes24Link url={book.yes24Url} className="mt-1" />
            </div>
          </div>
          {book.yes24Url && <p className="mt-1.5 text-right text-[11px] text-muted">{YES24_CREDIT}</p>}

          {/* 완독 일 */}
          <div className="mt-6 flex items-center">
            <span className="w-20 text-base font-bold text-gray-900">완독 일</span>
            <input
              type="date"
              value={endDate}
              onChange={(e) => setEndDate(e.target.value)}
              className="rounded-lg border border-gray-300 px-3 py-2 text-sm text-gray-800"
            />
          </div>

          {/* 완독량 */}
          <div className="mt-5 flex items-center">
            <span className="w-20 text-base font-bold text-gray-900">완독량</span>
            <div className="flex gap-2">
              {([
                ["ALL", "전체 읽었어요"],
                ["PARTIAL", "일부 읽었어요"],
              ] as [ReadAmount, string][]).map(([value, label]) => (
                <button
                  key={value}
                  onClick={() => setReadAmount(value)}
                  className={`rounded-full border px-4 py-2 text-sm font-medium transition-colors ${
                    readAmount === value
                      ? "border-ink bg-point text-gray-900"
                      : "border-gray-300 text-gray-500 hover:bg-gray-50"
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>
          </div>

          {/* 별점 */}
          <div className="mt-5 flex items-center">
            <span className="w-20 text-base font-bold text-gray-900">별점</span>
            <div className="flex items-center gap-1">
              {[1, 2, 3, 4, 5].map((n) => (
                <button
                  key={n}
                  aria-label={`별점 ${n}점`}
                  onClick={() => setRating((prev) => (prev === n ? 0 : n))}
                  className={`text-2xl leading-none transition-colors ${
                    n <= rating ? "text-point [-webkit-text-stroke:1px_#111111]" : "text-gray-300"
                  }`}
                >
                  {n <= rating ? "★" : "☆"}
                </button>
              ))}
            </div>
          </div>

          <div className="mt-6 border-t border-gray-200" />

          {/* 나의 감상 태그 */}
          <h2 className="mt-6 text-2xl font-extrabold text-gray-900">
            나의 감상 태그<span>*</span>
          </h2>
          <WordSection hint="어떤 느낌이 남았나요?!" options={FEELINGS} selected={feelings} onToggle={toggleFeeling(setFeelings)} />

          {/* 나의 한줄평 */}
          <h2 className="mt-7 text-xl font-extrabold text-gray-900">
            나의 한줄평<span>*</span>
          </h2>
          <textarea
            value={oneLineNote}
            onChange={(e) => setOneLineNote(e.target.value)}
            placeholder="이 책을 한 줄로 남긴다면?"
            rows={3}
            className="mt-3 w-full resize-none rounded-2xl border border-gray-300 px-4 py-3 text-sm outline-none placeholder:text-gray-400 focus:border-gray-900"
          />

          {error && <p className="mt-4 text-center text-sm text-red-600">{error}</p>}

          {/* 하단 고정 버튼 */}
          <div className="fixed bottom-0 left-1/2 z-50 flex w-full max-w-md -translate-x-1/2 justify-center gap-2 bg-white px-6 pb-6 pt-3">
            <button
              onClick={handleSave}
              disabled={!canSubmit || deleting}
              className="shrink-0 rounded-full border border-gray-900 bg-point px-6 py-4 text-base font-bold text-gray-900 transition hover:brightness-95 disabled:opacity-40"
            >
              {submitting ? "저장 중..." : "수정"}
            </button>
            <button
              onClick={handleDelete}
              disabled={submitting || deleting}
              className="shrink-0 rounded-full border border-gray-900 px-6 py-4 text-base font-bold text-gray-900 transition hover:bg-gray-50 disabled:opacity-40"
            >
              {deleting ? "삭제 중..." : "삭제"}
            </button>
          </div>
        </>
      )}
    </main>
  );
}
