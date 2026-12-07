"use client";

import Link from "next/link";
import { useEffect, useState, type ReactNode } from "react";
import { useRouter } from "next/navigation";
import { apiClient, authStorage, resolveAssetUrl, type ReadingRecord } from "@booktalk/api-client";
import { useRequireAuth } from "../../lib/useRequireAuth";
import { KebabIcon, TrashIcon } from "../../components/icons";
import { BottomNav } from "../../components/bottom-nav";
import { NotifyAndAddBookActions } from "../../components/header-actions";

// ---------- 색상 폴백 ----------
const FALLBACK_COLORS = ["#8B5E3C", "#4A6C6F", "#7A6C5D", "#5B6B8C", "#8C5B6B", "#6B8C5B", "#8C7A5B", "#5B7A8C"];

function hashSeed(seed: string) {
  let hash = 0;
  for (let i = 0; i < seed.length; i++) hash = seed.charCodeAt(i) + ((hash << 5) - hash);
  return Math.abs(hash);
}

function fallbackColor(seed: string) {
  return FALLBACK_COLORS[hashSeed(seed) % FALLBACK_COLORS.length];
}

// ---------- 공통 스타일 ----------
/** 감상 태그: 화이트 바탕 + 얇은 회색 테두리 */
const TAG_CLS = "rounded-full border border-neutral-300 bg-paper-pure px-3 py-1 text-xs font-medium text-ink";
/** 카드 주 버튼: 회색 알약(독서중·담아둔 책 공통) */
const GRAY_PILL =
  "flex min-w-0 flex-1 items-center justify-center rounded-full bg-neutral-200 px-2 py-1.5 text-[11px] font-bold text-ink transition-colors hover:bg-neutral-300 disabled:opacity-50";

/** 카드 끝의 작은 휴지통 버튼. 주 버튼과 영역을 분리한다. */
function TrashButton({ onClick, busy }: { onClick: () => void; busy: boolean }) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={busy}
      aria-label="삭제"
      title="삭제"
      className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-neutral-200 text-ink-soft transition-colors hover:bg-neutral-300 disabled:opacity-50"
    >
      {busy ? "…" : <TrashIcon size={14} />}
    </button>
  );
}

// ---------- 타입 ----------
type ShelfTab = "완독책" | "독서중" | "담아둔책";
type CompletedView = "표지" | "리스트";

/**
 * 탭·보기 상태를 URL(?tab=&view=)에 남긴다. 완독 책을 눌러 리뷰로 갔다가 뒤로 오면
 * 같은 탭(완독)·같은 보기로 돌아오게 하기 위함. 다른 화면에서 북로그로 보낼 때도 이 값을 쓴다.
 */
const TAB_QUERY: Record<ShelfTab, string> = {
  "독서중": "reading",
  "완독책": "completed",
  "담아둔책": "wishlist",
};

function readShelfQuery(): { tab: ShelfTab; view: CompletedView } {
  if (typeof window === "undefined") return { tab: "독서중", view: "표지" };
  const params = new URLSearchParams(window.location.search);
  const tabParam = params.get("tab");
  const tab = (Object.keys(TAB_QUERY) as ShelfTab[]).find((t) => TAB_QUERY[t] === tabParam) ?? "독서중";
  return { tab, view: params.get("view") === "list" ? "리스트" : "표지" };
}

function shelfHref(tab: ShelfTab, view: CompletedView): string {
  const view_ = tab === "완독책" && view === "리스트" ? "&view=list" : "";
  return `/shelf?tab=${TAB_QUERY[tab]}${view_}`;
}

/** 탭 키 → 화면에 보이는 라벨 */
const TAB_LABEL: Record<ShelfTab, string> = {
  "독서중": "독서중",
  "완독책": "완독",
  "담아둔책": "담아둔 책",
};

/** 북로그에 올릴 한 권. 독서 기록(ReadingRecord)에서 화면에 필요한 값만 뽑은 형태. */
type ShelfEntry = {
  key: string;
  title: string;
  author: string | null;
  coverImageUrl: string | null;
  spineImageUrl: string | null;
  primaryColor: string | null;
  /** 완독책 전용: 완독일/별점/한줄평/감상 태그 (리스트 뷰·정렬에 사용) */
  endDate: string | null;
  rating: number | null;
  oneLineNote: string | null;
  myWords: string[];
};

function toShelfEntry(record: ReadingRecord): ShelfEntry {
  return {
    key: String(record.id),
    title: record.book.title,
    author: record.book.author,
    coverImageUrl: record.book.coverImageUrl,
    spineImageUrl: resolveAssetUrl(record.book.spineImageUrl),
    primaryColor: record.book.primaryColor,
    endDate: record.endDate,
    rating: record.rating,
    oneLineNote: record.oneLineNote,
    myWords: record.myWords,
  };
}

// 완독 기록의 한줄평에는 완독 시 선택한 #태그 줄이 함께 저장된다. 실제 한줄평만 남긴다.
function reviewText(note: string | null): string {
  if (!note) return "";
  return note
    .split("\n")
    .filter((line) => !/^\s*#/.test(line))
    .join(" ")
    .trim();
}

// 완독일(endDate) 최신순 정렬. 날짜 없으면 뒤로.
function byRecentlyCompleted(a: ShelfEntry, b: ShelfEntry) {
  return (b.endDate ?? "").localeCompare(a.endDate ?? "");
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

/** 표지 썸네일 (이미지 없으면 색상 폴백). */
function Cover({ book }: { book: ShelfEntry }) {
  const image = book.coverImageUrl ?? book.spineImageUrl;
  return (
    <div
      title={book.title}
      className="flex aspect-[3/4] flex-col overflow-hidden rounded-md bg-fill"
    >
      {image ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={image} alt={book.title} className="h-full w-full object-cover" />
      ) : (
        <div
          className="flex h-full w-full flex-col items-center justify-center gap-1 p-2 text-center"
          style={{ backgroundColor: book.primaryColor ?? fallbackColor(book.title) }}
        >
          <span className="line-clamp-3 text-[11px] font-bold leading-tight text-white">{book.title}</span>
          {book.author && (
            <span className="line-clamp-1 text-[9px] text-white/70">{book.author}</span>
          )}
        </div>
      )}
    </div>
  );
}

/** 완독 책 메뉴에서 실행할 동작들. */
type CompletedActions = {
  onEdit: (key: string) => void;
  onReopen: (key: string) => void;
  onDelete: (key: string) => void;
  busyKey: string | null;
  openMenuKey: string | null;
  onToggleMenu: (key: string | null) => void;
};

/**
 * 완독 책 더보기 메뉴: 수정 · 읽는 중으로 되돌리기 · 삭제.
 * (독서중 카드에 있던 KebabIcon 더보기 메뉴와 같은 모양 — 흰 원형 버튼 + 굵은 테두리 팝업)
 * align: 3열 그리드 첫 열은 왼쪽 정렬해야 메뉴가 화면 밖으로 나가지 않는다.
 */
function CompletedMenu({
  bookKey,
  actions,
  align = "right",
}: {
  bookKey: string;
  actions: CompletedActions;
  align?: "left" | "right";
}) {
  const open = actions.openMenuKey === bookKey;
  const busy = actions.busyKey === bookKey;
  const itemCls =
    "flex w-full items-center whitespace-nowrap px-4 py-2.5 text-left text-[13px] font-bold text-ink hover:bg-fill disabled:opacity-50";
  function run(fn: (key: string) => void) {
    actions.onToggleMenu(null);
    fn(bookKey);
  }
  return (
    <div className="relative">
      <button
        type="button"
        onClick={() => actions.onToggleMenu(open ? null : bookKey)}
        disabled={busy}
        aria-label="더보기"
        aria-haspopup="menu"
        aria-expanded={open}
        className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-neutral-200 text-ink transition-colors hover:bg-neutral-300 disabled:opacity-50"
      >
        {busy ? "…" : <KebabIcon size={16} />}
      </button>
      {open && (
        <>
          {/* 바깥을 누르면 닫힘 */}
          <div className="fixed inset-0 z-10" aria-hidden onClick={() => actions.onToggleMenu(null)} />
          <div
            role="menu"
            className={`absolute top-9 z-20 overflow-hidden rounded-xl border-bold border-line bg-paper-pure shadow-[0_2px_10px_rgba(0,0,0,0.15)] ${
              align === "left" ? "left-0" : "right-0"
            }`}
          >
            <button type="button" role="menuitem" className={itemCls} onClick={() => run(actions.onEdit)}>
              수정
            </button>
            <button
              type="button"
              role="menuitem"
              className={`${itemCls} border-t border-neutral-200`}
              onClick={() => run(actions.onReopen)}
            >
              읽는 중으로 되돌리기
            </button>
            <button
              type="button"
              role="menuitem"
              className={`${itemCls} gap-1.5 border-t border-neutral-200 text-red-600`}
              onClick={() => run(actions.onDelete)}
            >
              <TrashIcon size={14} />
              삭제
            </button>
          </div>
        </>
      )}
    </div>
  );
}

/** 리스트 뷰: 홈 '나의 리뷰'과 동일한 카드 형태. */
function ReviewList({
  books,
  actions,
}: {
  books: ShelfEntry[];
  /** 있으면 카드 오른쪽 위에 더보기(수정·되돌리기·삭제) 메뉴 */
  actions?: CompletedActions;
}) {
  return (
    <div className="flex flex-col gap-4">
      {books.map((book) => {
        const review = reviewText(book.oneLineNote);
        return (
          <div key={book.key} className="rounded-card bg-surface p-5">
            <div className="flex items-start justify-between gap-2">
              <p className="text-base font-bold text-ink">{book.title}</p>
              {actions && <CompletedMenu bookKey={book.key} actions={actions} />}
            </div>
            <p className="mt-1 text-sm text-muted">
              완독일 {book.endDate ?? "-"}
              {book.rating != null && <Stars rating={book.rating} />}
            </p>
            {review && <p className="mt-3 text-sm text-ink-soft">&quot;{review}&quot;</p>}
            {book.myWords.length > 0 && (
              <div className="mt-3 flex flex-wrap gap-2">
                {book.myWords.map((word) => (
                  <span key={word} className={TAG_CLS}>
                    {word}
                  </span>
                ))}
              </div>
            )}
          </div>
        );
      })}
    </div>
  );
}

// ---------- 탭별 빈 상태 ----------
/** 빈 상태 아이콘(12/01 요청 시안에서 추출한 PNG: public/images/empty/*.png) */
function EmptyIcon({ name }: { name: "reading" | "completed" | "wishlist" }) {
  // eslint-disable-next-line @next/next/no-img-element
  return <img src={`/images/empty/${name}.png`} alt="" width={64} height={64} className="h-16 w-16" />;
}

const EMPTY_CONFIG: Record<
  ShelfTab,
  { icon: ReactNode; title: string; subtitle: [string, string] }
> = {
  "독서중": {
    icon: <EmptyIcon name="reading" />,
    title: "아직 독서중인 책이 없어요",
    subtitle: ["요즘 펼친 책을 등록하고", "오늘의 독서를 기록해보세요"],
  },
  "완독책": {
    icon: <EmptyIcon name="completed" />,
    title: "아직 완독한 책이 없어요",
    subtitle: ["요즘 펼친 책을 등록하고", "오늘의 독서를 기록해보세요"],
  },
  "담아둔책": {
    icon: <EmptyIcon name="wishlist" />,
    title: "아직 담아둔 책이 없어요",
    subtitle: ["요즘 펼친 책을 등록하고", "오늘의 독서를 기록해보세요"],
  },
};

function ShelfEmptyState({ tab }: { tab: ShelfTab }) {
  const { icon, title, subtitle } = EMPTY_CONFIG[tab];
  return (
    <div className="flex flex-col items-center gap-4 py-24 text-center">
      {icon}
      <p className="text-xl font-bold text-ink">{title}</p>
      <p className="text-sm font-medium leading-relaxed text-muted">
        {subtitle[0]}
        <br />
        {subtitle[1]}
      </p>
    </div>
  );
}

/** 독서중 카드: 표지 + 제목/저자 + '다 읽었어요' / 휴지통. */
function ReadingBookCard({
  book,
  onDelete,
  deleting,
}: {
  book: ShelfEntry;
  onDelete: () => void;
  deleting: boolean;
}) {
  const completeHref = `/records/${book.key}/complete`;
  return (
    <div className="flex flex-col gap-2">
      <Link href={completeHref} aria-label={book.title}>
        <Cover book={book} />
      </Link>
      <div className="min-w-0">
        <p className="truncate text-sm font-bold text-ink">{book.title}</p>
        {book.author && <p className="mt-0.5 truncate text-xs text-muted">{book.author}</p>}
      </div>
      <div className="flex items-center gap-1">
        <Link href={completeHref} className={GRAY_PILL}>
          다 읽었어요
        </Link>
        <TrashButton onClick={onDelete} busy={deleting} />
      </div>
    </div>
  );
}

/** 완독책 표지 그리드 — 표지만 보여주고 클릭하면 상세(리뷰). */
function CoverGrid({
  books,
  buildHref,
  actions,
}: {
  books: ShelfEntry[];
  buildHref?: (key: string) => string;
  /** 있으면 표지 아래에 더보기(수정·되돌리기·삭제) 메뉴 */
  actions?: CompletedActions;
}) {
  return (
    <div className="grid grid-cols-3 gap-3">
      {books.map((book, i) => {
        const href = buildHref?.(book.key);
        const cover = <Cover book={book} />;
        return (
          <div key={book.key} className="flex flex-col gap-2">
            {href ? <Link href={href}>{cover}</Link> : cover}
            {actions && (
              <div className="flex justify-end">
                <CompletedMenu bookKey={book.key} actions={actions} align={i % 3 === 0 ? "left" : "right"} />
              </div>
            )}
          </div>
        );
      })}
    </div>
  );
}

/** 담아둔 책 카드 — 표지 + '읽기 시작' / 휴지통. */
function WishlistCard({
  book,
  onStart,
  starting,
  onCancel,
  canceling,
}: {
  book: ShelfEntry;
  onStart: () => void;
  starting: boolean;
  onCancel: () => void;
  canceling: boolean;
}) {
  return (
    <div className="flex flex-col gap-2">
      <Cover book={book} />
      {/* 12/01 요청: [읽기 시작  ×] 한 덩어리 회색 알약 */}
      <div className="flex items-center rounded-full bg-neutral-200">
        <button
          type="button"
          onClick={onStart}
          disabled={starting}
          className="min-w-0 flex-1 py-1.5 pl-3 text-center text-[11px] font-bold text-ink disabled:opacity-50"
        >
          {starting ? "시작 중..." : "읽기 시작"}
        </button>
        <button
          type="button"
          onClick={onCancel}
          disabled={canceling}
          aria-label="삭제"
          title="삭제"
          className="flex h-7 w-7 shrink-0 items-center justify-center text-xs font-bold text-ink-soft hover:text-ink disabled:opacity-50"
        >
          {canceling ? "…" : "✕"}
        </button>
      </div>
    </div>
  );
}

// ---------- 메인 페이지 ----------
export default function ShelfPage() {
  const ready = useRequireAuth();
  const router = useRouter();
  const [completed, setCompleted] = useState<ShelfEntry[]>([]);
  const [reading, setReading] = useState<ShelfEntry[]>([]);
  const [wishlist, setWishlist] = useState<ShelfEntry[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [startingKey, setStartingKey] = useState<string | null>(null);
  const [cancelingKey, setCancelingKey] = useState<string | null>(null);
  // 탭·보기는 URL(?tab=&view=)에서 시작한다(뒤로 가기로 돌아와도 같은 탭 유지).
  // 이 페이지는 ready 전엔 null을 그리므로 서버/클라이언트 첫 렌더가 달라도 hydration 불일치가 없다.
  const [tab, setTabState] = useState<ShelfTab>(() => readShelfQuery().tab);
  // 완독책 보기 모드: 표지(그리드) / 리스트(나의 리뷰)
  const [completedView, setCompletedViewState] = useState<CompletedView>(() => readShelfQuery().view);
  const [openMenuKey, setOpenMenuKey] = useState<string | null>(null);

  // 탭/보기를 바꾸면 URL도 바꿔 둔다(history는 쌓지 않음).
  function setTab(next: ShelfTab) {
    setTabState(next);
    setOpenMenuKey(null);
    router.replace(shelfHref(next, completedView), { scroll: false });
  }
  function setCompletedView(next: CompletedView) {
    setCompletedViewState(next);
    setOpenMenuKey(null);
    router.replace(shelfHref(tab, next), { scroll: false });
  }

  useEffect(() => {
    if (!ready) return;
    let cancelled = false;

    async function load() {
      setLoadError(null);
      try {
        const [completedRecords, readingRecords, wishlistRecords] = await Promise.all([
          apiClient.getMyReadingRecords("COMPLETED"),
          apiClient.getMyReadingRecords("READING"),
          apiClient.getMyReadingRecords("WISHLIST"),
        ]);
        if (!cancelled) {
          // 완독책은 완독일 최신순으로 정렬해서 보여준다.
          setCompleted(completedRecords.map(toShelfEntry).sort(byRecentlyCompleted));
          setReading(readingRecords.map(toShelfEntry));
          setWishlist(wishlistRecords.map(toShelfEntry));
        }
      } catch (e) {
        if (cancelled) return;
        const msg = e instanceof Error ? e.message : "";
        // 토큰 만료/무효 → 조용히 빈 화면 대신 로그인으로
        if (msg.includes("로그인")) {
          authStorage.clearTokens();
          router.replace("/login");
          return;
        }
        setLoadError("북로그를 불러오지 못했어요. 잠시 후 다시 시도해주세요.");
      } finally {
        if (!cancelled) setLoading(false);
      }
    }

    load();
    return () => { cancelled = true; };
  }, [ready, router]);

  // 읽고 싶은 책 → 읽기 시작. 성공하면 위시리스트에서 '독서중'으로 옮기고 해당 탭으로 전환한다.
  async function handleStartReading(key: string) {
    setStartingKey(key);
    setActionError(null);
    try {
      await apiClient.startReadingFromWishlist(Number(key));
      const moved = wishlist.find((b) => b.key === key);
      setWishlist((prev) => prev.filter((b) => b.key !== key));
      if (moved) setReading((prev) => [moved, ...prev]);
      setTab("독서중");
    } catch (e) {
      setActionError(e instanceof Error ? e.message : "읽기 시작 처리에 실패했어요.");
    } finally {
      setStartingKey(null);
    }
  }

  // 독서중 삭제 → 기록 삭제. 되돌릴 수 없으니 확인을 받는다.
  async function handleDeleteReading(key: string) {
    if (!window.confirm("정말 삭제하시겠습니까?")) return;
    setCancelingKey(key);
    setActionError(null);
    try {
      await apiClient.cancelReadingRecord(Number(key));
      setReading((prev) => prev.filter((b) => b.key !== key));
    } catch (e) {
      setActionError(e instanceof Error ? e.message : "삭제에 실패했어요.");
    } finally {
      setCancelingKey(null);
    }
  }

  // 완독 삭제 → 기록(리뷰 포함) 삭제. 되돌릴 수 없으니 확인을 받는다.
  async function handleDeleteCompleted(key: string) {
    if (!window.confirm("완독한 책을 삭제할까요?\n남긴 리뷰와 고른 단어도 함께 지워져요.")) return;
    setCancelingKey(key);
    setActionError(null);
    try {
      await apiClient.cancelReadingRecord(Number(key));
      setCompleted((prev) => prev.filter((b) => b.key !== key));
    } catch (e) {
      setActionError(e instanceof Error ? e.message : "삭제에 실패했어요.");
    } finally {
      setCancelingKey(null);
    }
  }

  // 완독 → 읽는 중으로 되돌리기(실수로 완독한 경우). 리뷰 값은 서버에 남고 완독일만 비워진다.
  async function handleReopenCompleted(key: string) {
    if (!window.confirm("이 책을 읽는 중으로 되돌릴까요?\n남긴 리뷰는 다시 완독할 때 불러와요.")) return;
    setCancelingKey(key);
    setActionError(null);
    try {
      const updated = await apiClient.reopenReadingRecord(Number(key));
      setCompleted((prev) => prev.filter((b) => b.key !== key));
      setReading((prev) => [toShelfEntry(updated), ...prev]);
      setTab("독서중");
    } catch (e) {
      setActionError(e instanceof Error ? e.message : "읽는 중으로 되돌리지 못했어요.");
    } finally {
      setCancelingKey(null);
    }
  }

  // 담아둔책 삭제 → 위시리스트 기록 삭제. 성공하면 담아둔책 목록에서 제거한다.
  async function handleCancelWishlist(key: string) {
    if (!window.confirm("이 책을 삭제할까요?")) return;
    setCancelingKey(key);
    setActionError(null);
    try {
      await apiClient.cancelReadingRecord(Number(key));
      setWishlist((prev) => prev.filter((b) => b.key !== key));
    } catch (e) {
      setActionError(e instanceof Error ? e.message : "삭제에 실패했어요.");
    } finally {
      setCancelingKey(null);
    }
  }

  if (!ready) return null;

  const completedActions: CompletedActions = {
    // 수정: 완독 리뷰 수정 화면(별점·완독일·감상 태그·한줄평). 저장 후 완독 탭으로 돌아온다.
    onEdit: (key) => router.push(`/records/${key}/review`),
    onReopen: handleReopenCompleted,
    onDelete: handleDeleteCompleted,
    busyKey: cancelingKey,
    openMenuKey,
    onToggleMenu: setOpenMenuKey,
  };

  const activeBooks =
    tab === "완독책" ? completed : tab === "독서중" ? reading : wishlist;
  const hasBooks = activeBooks.length > 0;
  // 통계는 책이 있을 때만 노출한다(빈 상태 시안 기준).
  const showStats = !loading && !loadError && tab === "완독책" && hasBooks;

  return (
    <div className="app-shell pb-24">
      {/* 헤더 */}
      <header className="flex items-start justify-between px-5 pt-8">
        <h1 className="text-3xl font-bold tracking-tight text-ink">북로그</h1>
        <div className="flex items-center gap-4">
          <NotifyAndAddBookActions />
        </div>
      </header>

      {/* 소개 문구 */}
      <p className="mt-2 px-5 text-sm font-medium text-muted">
        읽은 책을 기록하고, 나만의 독서 로그를 쌓아보세요
      </p>

      {/* 탭 */}
      <div className="mt-5 flex border-b border-fill-strong px-5">
        {(["독서중", "완독책", "담아둔책"] as ShelfTab[]).map((t) => (
          <button
            key={t}
            onClick={() => setTab(t)}
            className={`flex-1 pb-2.5 text-center text-lg font-bold transition-colors ${
              tab === t ? "border-b-2 border-ink text-ink" : "text-muted"
            }`}
          >
            {TAB_LABEL[t]}
          </button>
        ))}
      </div>

      {/* 통계 (완독책, 책이 있을 때만) */}
      {showStats && (
        <div className="mt-6 px-5">
          <p className="text-center text-base font-semibold text-ink-soft">
            총 <span className="text-2xl font-bold text-ink">{completed.length}</span>권의 책을 읽었어요
          </p>
        </div>
      )}

      {/* 북로그 */}
      <div className="mt-5 px-5">
        {loading ? (
          <p className="text-center text-sm text-muted-light">불러오는 중...</p>
        ) : loadError ? (
          <div className="flex flex-col items-center gap-3 rounded-card border-bold border-dashed border-muted-light py-14">
            <p className="text-sm text-muted">{loadError}</p>
            <button
              onClick={() => location.reload()}
              className="rounded-full bg-neutral-200 px-5 py-2.5 text-sm font-bold text-ink"
            >
              다시 시도
            </button>
          </div>
        ) : !hasBooks ? (
          <ShelfEmptyState tab={tab} />
        ) : (
          <>
            {actionError && (
              <p className="mb-3 text-center text-sm text-red-600">{actionError}</p>
            )}

            {tab === "독서중" && (
              // 완독·담아둔 책과 같은 3열 그리드(가로 꽉 채움)
              <div className="grid grid-cols-3 gap-3">
                {reading.map((book) => (
                  <ReadingBookCard
                    key={book.key}
                    book={book}
                    onDelete={() => handleDeleteReading(book.key)}
                    deleting={cancelingKey === book.key}
                  />
                ))}
              </div>
            )}

            {tab === "완독책" && (
              <>
                <div className="mb-4 flex justify-end gap-1">
                  {(["표지", "리스트"] as const).map((v) => (
                    <button
                      key={v}
                      onClick={() => setCompletedView(v)}
                      className={`rounded-full px-3 py-1.5 text-xs font-bold transition-colors ${
                        completedView === v
                          ? "bg-neutral-200 text-ink"
                          : "border border-neutral-300 text-ink"
                      }`}
                    >
                      {v}로 보기
                    </button>
                  ))}
                </div>
                {completedView === "리스트" ? (
                  <ReviewList books={completed} actions={completedActions} />
                ) : (
                  <CoverGrid
                    books={completed}
                    buildHref={(key) => `/records/${key}/review`}
                    actions={completedActions}
                  />
                )}
              </>
            )}

            {tab === "담아둔책" && (
              <div className="grid grid-cols-3 gap-3">
                {wishlist.map((book) => (
                  <WishlistCard
                    key={book.key}
                    book={book}
                    onStart={() => handleStartReading(book.key)}
                    starting={startingKey === book.key}
                    onCancel={() => handleCancelWishlist(book.key)}
                    canceling={cancelingKey === book.key}
                  />
                ))}
              </div>
            )}
          </>
        )}
      </div>

      <BottomNav />
    </div>
  );
}
