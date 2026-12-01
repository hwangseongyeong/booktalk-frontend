"use client";

/**
 * 북박스 — 내 책장 꾸미기(디자인) / 리딩 데이터(통계).
 * 디자인: 북박스.svg (토글은 '알약 토글 · 연도 옆 배치' 시안, 책장 배경 #FBFAF7).
 */
import { useEffect, useMemo, useState, type ReactNode } from "react";
import { useRouter } from "next/navigation";
import { apiClient, authStorage } from "@booktalk/api-client";
import { useRequireAuth } from "../../lib/useRequireAuth";
import { ChevronRightIcon, PencilIcon, ShareIcon } from "../../components/icons";
import { BottomNav } from "../../components/bottom-nav";
import { NotifyAndAddBookActions } from "../../components/header-actions";
import {
  GridView,
  ShelfView,
  StackView,
  THEMES,
  toShelfEntry,
  type ColorTheme,
  type ShelfEntry,
  type ViewMode,
} from "../../components/bookbox/shelf";
import { BookSummary, ReadingDataView } from "../../components/bookbox/stats";
import { ShareSheet } from "../../components/bookbox/share-sheet";
import type { TemplateKind } from "../../components/bookbox/share-image";
import { HeadlineSheet, renderHeadline, useHeadlineChoice } from "../../components/bookbox/headline-sheet";

type BoxTab = "디자인" | "통계";
type Granularity = "연간" | "월간";

// ---------- 알약 세그먼트 토글 ----------
function Segmented<T extends string>({
  value,
  options,
  onChange,
  label,
}: {
  value: T;
  options: { value: T; label: string }[];
  onChange: (v: T) => void;
  label: string;
}) {
  return (
    <div role="radiogroup" aria-label={label} className="inline-flex shrink-0 rounded-full bg-[#ECECEC] p-0.5">
      {options.map((o) => {
        const active = o.value === value;
        return (
          <button
            key={o.value}
            type="button"
            role="radio"
            aria-checked={active}
            onClick={() => onChange(o.value)}
            className={`rounded-full px-2.5 py-1.5 text-[11px] font-bold transition-colors ${
              active ? "bg-paper-pure text-ink shadow-[0_1px_3px_rgba(0,0,0,0.12)]" : "text-ink-soft"
            }`}
          >
            {o.label}
          </button>
        );
      })}
    </div>
  );
}

/** 노란 공유 버튼(얇은 테두리) */
function ShareButton({
  onClick,
  disabled,
  children,
}: {
  onClick: () => void;
  disabled?: boolean;
  children: ReactNode;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      className="mt-6 flex w-full items-center justify-center gap-2 rounded-full border border-ink bg-point py-4 text-base font-bold text-ink disabled:opacity-40"
    >
      <ShareIcon size={20} />
      {children}
    </button>
  );
}

// ---------- 메인 페이지 ----------
export default function BookBoxPage() {
  const ready = useRequireAuth();
  const router = useRouter();
  const [completed, setCompleted] = useState<ShelfEntry[]>([]);
  const [noteDates, setNoteDates] = useState<Set<string>>(new Set());
  const [nickname, setNickname] = useState("");
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);

  const now = useMemo(() => new Date(), []);
  const [year, setYear] = useState(now.getFullYear());
  const [month, setMonth] = useState(now.getMonth() + 1);
  const [tab, setTab] = useState<BoxTab>("디자인");
  const [granularity, setGranularity] = useState<Granularity>("연간");
  const [viewMode, setViewMode] = useState<ViewMode>("가로");
  const [colorTheme, setColorTheme] = useState<ColorTheme>("모노톤");
  const [shareFrom, setShareFrom] = useState<TemplateKind | null>(null);
  const [headlineChoice, setHeadlineChoice] = useHeadlineChoice();
  const [editingHeadline, setEditingHeadline] = useState(false);

  useEffect(() => {
    if (!ready) return;
    let cancelled = false;

    async function load() {
      setLoadError(null);
      try {
        const records = await apiClient.getMyReadingRecords("COMPLETED");
        if (!cancelled) setCompleted(records.map(toShelfEntry));
      } catch (e) {
        if (cancelled) return;
        const msg = e instanceof Error ? e.message : "";
        if (msg.includes("로그인")) {
          authStorage.clearTokens();
          router.replace("/login");
          return;
        }
        setLoadError("북박스를 불러오지 못했어요. 잠시 후 다시 시도해주세요.");
      } finally {
        if (!cancelled) setLoading(false);
      }
    }

    // 부가 데이터(독서 달력의 '기록한 날', 공유 템플릿 닉네임)는 실패해도 화면은 그대로 보여준다.
    apiClient
      .getMyBookNotes()
      .then((notes) => {
        if (!cancelled) setNoteDates(new Set(notes.map((n) => n.createdAt.slice(0, 10))));
      })
      .catch(() => {});
    apiClient
      .getMe()
      .then((me) => {
        if (!cancelled) setNickname(me.nickname);
      })
      .catch(() => {});

    load();
    return () => {
      cancelled = true;
    };
  }, [ready, router]);

  // 완독일(endDate) 기준으로 기간(연/월)에 해당하는 책만 추리고, 과거→최근 순으로 정렬한다.
  const books = useMemo(() => {
    const inPeriod =
      granularity === "연간"
        ? completed.filter((b) => b.endDate?.slice(0, 4) === String(year))
        : completed.filter((b) => b.endDate?.startsWith(`${year}-${String(month).padStart(2, "0")}`));
    return [...inPeriod].sort((a, b) => (a.endDate ?? "").localeCompare(b.endDate ?? ""));
  }, [completed, granularity, year, month]);

  if (!ready) return null;

  const theme = THEMES[colorTheme];
  const periodLabel = granularity === "연간" ? `${year}년` : `${year}년 ${month}월`;
  const headlineVars = { name: nickname || "나", period: periodLabel, count: books.length };
  const headline = renderHeadline(headlineChoice, headlineVars);

  function shiftPeriod(delta: number) {
    if (granularity === "연간") {
      setYear((y) => y + delta);
      return;
    }
    const d = new Date(year, month - 1 + delta, 1);
    setYear(d.getFullYear());
    setMonth(d.getMonth() + 1);
  }

  function renderStatus(): ReactNode | null {
    if (loading) return <p className="py-16 text-center text-sm text-muted-light">불러오는 중...</p>;
    if (loadError) {
      return (
        <div className="flex flex-col items-center gap-3 py-14">
          <p className="text-sm text-muted">{loadError}</p>
          <button
            onClick={() => location.reload()}
            className="rounded-full bg-neutral-200 px-5 py-2.5 text-sm font-bold text-ink hover:bg-neutral-300"
          >
            다시 시도
          </button>
        </div>
      );
    }
    return null;
  }

  // 책 시각화(최대 10권) — 뷰 모드별
  function renderShelf() {
    const status = renderStatus();
    if (status) return status;
    if (books.length === 0) {
      return (
        <p className="py-16 text-center text-sm text-muted">
          이 {granularity === "연간" ? "해" : "달"}에 완독한 책이 없어요.
        </p>
      );
    }
    // 최근에 읽은 10권
    const shown = books.slice(-10);
    return (
      <>
        {viewMode === "가로" ? (
          <ShelfView books={shown} theme={theme} />
        ) : viewMode === "세로" ? (
          <StackView books={shown} theme={theme} />
        ) : (
          <GridView books={shown} theme={theme} />
        )}
        {books.length > 10 && (
          <p className="mt-4 text-center text-xs text-muted">책장에는 최근에 읽은 책 10권이 보여져요</p>
        )}
      </>
    );
  }

  return (
    <div className="app-shell px-5 pb-28 pt-8">
      {/* 헤더 */}
      <header className="flex items-start justify-between">
        <h1 className="mt-4 text-3xl font-bold tracking-tight text-ink">북박스</h1>
        <div className="flex items-center gap-4">
          <NotifyAndAddBookActions />
        </div>
      </header>

      {/* 소개 문구 */}
      <p className="mt-3 text-sm font-medium text-ink">나만의 책장을 디자인하고, 친구들과 공유해 보세요.</p>

      {/* 탭 */}
      <div className="mt-4 grid grid-cols-2 border-b border-fill-strong">
        {(["디자인", "통계"] as BoxTab[]).map((t) => (
          <button
            key={t}
            type="button"
            onClick={() => setTab(t)}
            className={`-mb-px py-3 text-sm font-bold transition-colors ${
              tab === t ? "border-b-2 border-ink text-ink" : "text-muted"
            }`}
          >
            {t === "디자인" ? "내 책장 꾸미기" : "리딩 데이터"}
          </button>
        ))}
      </div>

      {/* 기간 이동 + 연간/월간 토글 (양쪽 탭 공통) */}
      <div className="mt-5 flex items-center gap-3">
        <button type="button" onClick={() => shiftPeriod(-1)} aria-label="이전" className="text-ink">
          <ChevronRightIcon size={20} className="rotate-180" />
        </button>
        <span className="text-xl font-medium text-ink">{periodLabel}</span>
        <button type="button" onClick={() => shiftPeriod(1)} aria-label="다음" className="text-ink">
          <ChevronRightIcon size={20} />
        </button>
        <div className="ml-auto">
          <Segmented
            label="기간"
            value={granularity}
            options={[
              { value: "연간", label: "연간" },
              { value: "월간", label: "월간" },
            ]}
            onChange={setGranularity}
          />
        </div>
      </div>

      {tab === "디자인" ? (
        <>
          {/* 쌓기/색감 토글 — 한 줄 (좁으면 가로 스크롤) */}
          <div className="mt-4 flex justify-between gap-1.5 overflow-x-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
            <Segmented
              label="쌓기"
              value={viewMode}
              options={[
                { value: "가로", label: "가로쌓기" },
                { value: "세로", label: "세로쌓기" },
                { value: "펼치기", label: "펼치기" },
              ]}
              onChange={setViewMode}
            />
            <Segmented
              label="색감"
              value={colorTheme}
              options={[
                { value: "모노톤", label: "모노톤" },
                { value: "파스텔", label: "파스텔" },
                { value: "컬러", label: "컬러" },
                { value: "실사", label: "실사" },
              ]}
              onChange={setColorTheme}
            />
          </div>

          {/* 책장 문구 + 문구 바꾸기 (12/01 요청) */}
          {!loading && !loadError && (
            <div className="mt-6 flex items-end justify-between gap-3">
              <p className="whitespace-pre-line text-xl font-bold leading-snug text-ink">{headline}</p>
              <button
                type="button"
                onClick={() => setEditingHeadline(true)}
                className="flex shrink-0 items-center gap-1 pb-1 text-[11px] font-medium text-muted hover:text-ink"
              >
                <PencilIcon size={12} />
                문구 바꾸기
              </button>
            </div>
          )}

          {/* 읽은 책 / 고른 단어 / 남긴 리뷰 — 리딩 데이터 탭과 같은 요약 카드 */}
          {!loading && !loadError && (
            <div className="mt-4">
              <BookSummary books={books} />
            </div>
          )}

          {/* 책장 카드 */}
          <div className="mt-6 flex min-h-[380px] flex-col justify-end px-1 pb-2 pt-5">
            {renderShelf()}
          </div>

          <ShareButton onClick={() => setShareFrom("shelf")} disabled={books.length === 0}>이 책장 공유하기</ShareButton>
        </>
      ) : (
        <>
          {renderStatus() ?? (
            <ReadingDataView
              granularity={granularity}
              year={year}
              month={month}
              books={books}
              noteDates={noteDates}
            />
          )}
          <ShareButton onClick={() => setShareFrom("genre")} disabled={books.length === 0}>리딩 데이터 공유하기</ShareButton>
        </>
      )}

      {editingHeadline && (
        <HeadlineSheet
          initial={headlineChoice}
          vars={headlineVars}
          onClose={() => setEditingHeadline(false)}
          onApply={(c) => {
            setHeadlineChoice(c);
            setEditingHeadline(false);
          }}
        />
      )}

      {shareFrom && (
        <ShareSheet
          initial={shareFrom}
          onClose={() => setShareFrom(null)}
          data={{ nickname: nickname || "나", periodLabel, books, theme }}
        />
      )}

      <BottomNav />
    </div>
  );
}
