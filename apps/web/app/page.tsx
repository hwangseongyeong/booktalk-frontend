"use client";

import Link from "next/link";
import { useEffect, useState, type ReactNode } from "react";
import { apiClient, resolveAssetUrl, type ReadingRecord } from "@booktalk/api-client";
import { useRequireAuth } from "../lib/useRequireAuth";
import { BottomNav } from "../components/bottom-nav";
import { NotifyAndAddBookActions } from "../components/header-actions";
import {
  ArticleIcon,
  LibraryIcon,
  CheckIcon,
  MegaphoneIcon,
  OpenBookIcon,
} from "../components/icons";

/** 책 읽는 캐릭터(홈화면 디자인 이미지). */
function ReaderCharacter({ size }: { size: number }) {
  return (
    // eslint-disable-next-line @next/next/no-img-element
    <img
      src="/images/reader-character.png"
      alt=""
      width={size}
      height={size}
      style={{ width: size, height: size }}
      className="shrink-0"
    />
  );
}

// 완독 기록의 한줄평에는 완독 처리 시 선택한 키워드가 #태그 줄로 함께 저장된다.
// '나의 리뷰' 섹션에서는 태그 줄을 걸러 실제 한줄평만 보여준다.
function reviewText(note: string | null): string {
  if (!note) return "";
  return note
    .split("\n")
    .filter((line) => !/^\s*#/.test(line))
    .join(" ")
    .trim();
}

/** 채운 별: 홈 노랑(point) + 얇은 검정 외곽선(연한 노랑이 회색 카드 위에서 묻히지 않게). */
const STAR_ON = "text-point [-webkit-text-stroke:0.7px_#111111]";

/** 별점을 항상 5개로 보여주고, 점수만큼 진하게 칠한다. */
function Stars({ rating }: { rating: number }) {
  const filled = Math.round(rating);
  return (
    <span className="ml-2">
      {[1, 2, 3, 4, 5].map((n) => (
        <span key={n} className={n <= filled ? STAR_ON : "text-fill-strong"}>
          ★
        </span>
      ))}
    </span>
  );
}

/** 진행 중 카드의 도서 표지(표지 없으면 책등 → 회색 자리표시). */
function BookCover({ book }: { book: ReadingRecord["book"] }) {
  const image = book.coverImageUrl ?? resolveAssetUrl(book.spineImageUrl);
  const cls = "h-[140px] w-[104px] shrink-0 rounded-md";
  if (image) {
    return (
      // eslint-disable-next-line @next/next/no-img-element
      <img src={image} alt={book.title} className={`${cls} object-cover`} />
    );
  }
  return <div aria-hidden className={`${cls} bg-[#D9D9D9]`} />;
}

/** 북메이트 > 혼자 북톡을 이 책으로 거른 화면 */
function soloTalkHref(bookId: number) {
  return `/community?tab=solo&book=${bookId}`;
}

/** 독서 상태 안내 한 줄: 원형 아이콘 + 제목/설명 */
function StatusGuide({
  icon,
  circleClass,
  title,
  desc,
}: {
  icon: ReactNode;
  circleClass: string;
  title: string;
  desc: string;
}) {
  return (
    <div className="flex items-center gap-3">
      <span
        className={`flex h-12 w-12 shrink-0 items-center justify-center rounded-full border border-ink text-ink ${circleClass}`}
      >
        {icon}
      </span>
      <div className="min-w-0">
        <p className="text-base font-bold text-ink">{title}</p>
        <p className="mt-0.5 text-sm font-medium text-ink-soft">{desc}</p>
      </div>
    </div>
  );
}

/** 홈 카드 안의 얇은 테두리 알약 버튼 */
const THIN_PILL = "inline-flex items-center justify-center rounded-full border border-ink text-sm font-bold text-ink";

/** 둘러보기 타일. href 없으면 준비 중(흐리게, 비활성). */
function ExploreTile({
  label,
  icon,
  href,
}: {
  label: string;
  icon: ReactNode;
  href?: string;
}) {
  const inner = (
    <>
      <span className="text-ink">{icon}</span>
      <span className="whitespace-pre-line text-sm font-bold leading-tight text-ink">{label}</span>
    </>
  );
  const cls =
    "flex h-24 flex-col justify-between rounded-card bg-fill p-4 text-left transition-colors";
  return href ? (
    <Link href={href} className={`${cls} hover:bg-fill-strong`}>
      {inner}
    </Link>
  ) : (
    <div className={`${cls} opacity-60`} aria-disabled title="준비 중">
      {inner}
    </div>
  );
}

export default function HomePage() {
  const ready = useRequireAuth();
  const [reading, setReading] = useState<ReadingRecord[]>([]);
  const [completed, setCompleted] = useState<ReadingRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!ready) return;
    let cancelled = false;
    setLoading(true);
    setError(null);

    Promise.all([
      apiClient.getMyReadingRecords("READING"),
      apiClient.getMyReadingRecords("COMPLETED"),
    ])
      .then(([readingRecords, completedRecords]) => {
        if (cancelled) return;
        setReading(readingRecords);
        // 나의 리뷰: 최종완독일(endDate) 최신순. 완독일이 같으면 최근 기록(id) 우선.
        setCompleted(
          [...completedRecords].sort((a, b) => {
            const byDate = (b.endDate ?? "").localeCompare(a.endDate ?? "");
            return byDate !== 0 ? byDate : b.id - a.id;
          })
        );
      })
      .catch((e) => {
        if (!cancelled) setError(e instanceof Error ? e.message : "홈을 불러오지 못했습니다.");
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });

    return () => { cancelled = true; };
  }, [ready]);

  if (!ready) return null;

  return (
    <main className="app-shell px-6 pb-28 pt-8">
      {/* 헤더: 좌측 로고 + 우측 알림·책등록 */}
      <header className="mt-3 flex items-start justify-between">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src="/logo.png" alt="text42" width={112} style={{ width: 112 }} className="mt-1 h-auto" />
        <div className="flex items-center gap-5">
          <NotifyAndAddBookActions />
        </div>
      </header>

      {/* 히어로 타이틀 */}
      <h1 className="mt-5 text-[26px] font-bold leading-snug text-ink">
        지금은 어떤 책과
        <br />
        42좋게 놀고 있나요?!
      </h1>
      <p className="mt-2 text-sm font-bold text-muted">책과 나 사이, 텍스트42</p>

      {error && <p className="mt-6 text-sm font-medium text-red-600">{error}</p>}

      {/* 지금 읽고 있어요 */}
      <section className="mt-8">
        <h2 className="text-lg font-bold text-ink">지금 읽고 있어요</h2>

        {loading ? (
          <p className="mt-4 text-sm text-muted">불러오는 중...</p>
        ) : reading.length === 0 ? (
          <div className="mt-4 flex items-center justify-between gap-2 overflow-hidden rounded-card bg-surface p-5">
            <div>
              <p className="text-sm font-bold leading-relaxed text-ink">
                아직 읽는 책이 없어요.
                <br />
                등록하고 기록을 시작해요.
              </p>
              <Link href="/books" className={`${THIN_PILL} mt-4 bg-point px-5 py-2.5`}>
                + 책 등록하기
              </Link>
            </div>
            <ReaderCharacter size={104} />
          </div>
        ) : (
          <div className="mt-4 flex flex-col gap-4">
            {reading.map((record) => (
              <div key={record.id} className="rounded-card bg-surface p-5">
                <div className="flex gap-4">
                  {/* 12/16 요청: 책(표지·제목)을 누르면 북메이트 > 혼자 북톡에서 그 책의 기록만 본다 */}
                  <Link href={soloTalkHref(record.book.id)} aria-label={`${record.book.title} 혼자 북톡`}>
                    <BookCover book={record.book} />
                  </Link>
                  <div className="flex min-w-0 flex-1 flex-col">
                    <Link href={soloTalkHref(record.book.id)} className="block">
                      <p className="line-clamp-2 text-base font-bold text-ink">{record.book.title}</p>
                      {record.book.author && (
                        <p className="mt-1 truncate text-xs font-medium text-ink-soft">{record.book.author}</p>
                      )}
                    </Link>
                    {/* 표지를 키운 대신 버튼은 작은 알약으로 — 표지 아래쪽에 맞춰 정렬.
                        모바일에서도 위아래로 쌓이지 않게 한 줄(nowrap)로 두고, 폭을 나눠 글자·여백을 줄였다. */}
                    <div className="mt-auto flex gap-1.5 pt-4">
                      <Link
                        href={`/community/record?bookId=${record.book.id}&from=home`}
                        className={`${THIN_PILL} min-w-0 flex-1 whitespace-nowrap bg-point px-2 py-2 !text-[13px] sm:flex-none sm:px-5 sm:!text-sm`}
                      >
                        기록하기
                      </Link>
                      <Link
                        href={`/records/${record.id}/complete`}
                        className={`${THIN_PILL} min-w-0 flex-1 whitespace-nowrap bg-paper-pure px-2 py-2 !text-[13px] sm:flex-none sm:px-5 sm:!text-sm`}
                      >
                        완독하기
                      </Link>
                    </div>
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* 독서 상태 안내(12/16 요청): 카드의 기록하기·완독하기가 무엇인지 알려준다 */}
      <div className="mt-4 flex flex-col gap-4 rounded-card bg-surface p-5">
        <StatusGuide
          icon={<OpenBookIcon size={20} />}
          circleClass="bg-paper-pure"
          title="독서중"
          desc="아직 읽는 중! 남기고 싶은 걸 기록해요"
        />
        <StatusGuide
          icon={<CheckIcon size={18} strokeWidth={2} />}
          circleClass="bg-point"
          title="완독"
          desc="끝까지 다 읽었어요! 리뷰를 남겨요"
        />
      </div>

      {/* 둘러보기 — 우선 숨김(연결할 페이지 준비 후 노출) */}
      {false && (
        <section className="mt-10">
          <h2 className="text-lg font-bold text-ink">둘러보기</h2>
          <div className="mt-4 grid grid-cols-2 gap-3">
            <ExploreTile label="주변 도서관" icon={<LibraryIcon size={26} />} />
            <ExploreTile label={"?????\n?????"} icon={<span className="block h-[26px]" />} />
            <ExploreTile label="읽을거리" icon={<ArticleIcon size={26} />} />
            <ExploreTile label="공지사항" icon={<MegaphoneIcon size={26} />} />
          </div>
        </section>
      )}

      {/* 나의 리뷰 */}
      <section className="mt-10">
        <h2 className="text-lg font-bold text-ink">나의 리뷰</h2>

        {loading ? (
          <p className="mt-4 text-sm text-muted">불러오는 중...</p>
        ) : completed.length === 0 ? (
          <div className="mt-4 flex flex-col items-center gap-2 rounded-card border border-dashed border-neutral-400 bg-paper px-6 py-10 text-center">
            <p className="text-base font-bold text-ink">아직 남긴 리뷰가 없어요</p>
            <p className="text-sm font-medium text-muted">완독한 책의 짧은 한 줄 리뷰를 남겨보세요</p>
            <Link href="/shelf" className={`${THIN_PILL} mt-4 bg-paper-pure px-6 py-2.5`}>
              리뷰 쓰기
            </Link>
          </div>
        ) : (
          <div className="mt-4 flex flex-col gap-4">
            {completed.map((record) => {
              const review = reviewText(record.oneLineNote);
              return (
                <div key={record.id} className="rounded-card bg-surface p-5">
                  <p className="text-base font-bold text-ink">{record.book.title}</p>
                  <p className="mt-1 text-sm text-muted">
                    완독일 {record.endDate}
                    {record.rating != null && <Stars rating={record.rating} />}
                  </p>
                  {review && <p className="mt-3 text-sm text-ink-soft">&quot;{review}&quot;</p>}
                  {record.myWords.length > 0 && (
                    <div className="mt-3 flex flex-wrap gap-2">
                      {record.myWords.map((word) => (
                        <span
                          key={word}
                          className="rounded-full border border-neutral-300 bg-paper-pure px-3 py-1 text-xs font-medium text-ink"
                        >
                          {word}
                        </span>
                      ))}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </section>

      <BottomNav />
    </main>
  );
}
