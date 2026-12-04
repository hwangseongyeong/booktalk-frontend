"use client";

/**
 * 북박스 책장 시각화 — 가로쌓기(책꽂이) / 세로쌓기(눕혀 쌓기) / 펼치기(표지).
 * 색감 팔레트·라인 스타일은 북박스 디자인(북박스.svg '색감' 시안) 기준.
 * 디자이너 메모: 색감은 아직 임시 — 확정되면 THEMES 값만 바꾸면 된다.
 */
import { useEffect, useRef, useState, type ReactNode } from "react";
import type { ReadingRecord } from "@booktalk/api-client";

// 12/03 회의: 실사(예스24 책등 사진)가 잘 나와 '컬러'는 없앰. 모노톤 · 파스텔 · 실사만 남긴다.
export type ColorTheme = "모노톤" | "파스텔" | "실사";
export const COLOR_THEMES: ColorTheme[] = ["모노톤", "파스텔", "실사"];
export const DEFAULT_COLOR_THEME: ColorTheme = "모노톤";
/** 저장값·외부 입력을 색감으로 바꾼다. 없어진 '컬러' 등 모르는 값은 기본(모노톤)으로. */
export function toColorTheme(value: unknown): ColorTheme {
  return COLOR_THEMES.includes(value as ColorTheme) ? (value as ColorTheme) : DEFAULT_COLOR_THEME;
}
export type ViewMode = "가로" | "세로" | "펼치기";

type Theme = {
  /** 책등 색 — 책 순서대로 돌려 쓴다 */
  spines: string[];
  /** 북엔드(책 양옆 받침) */
  bookend: string;
  /** 선반/바닥 */
  shelf: string;
  /** 실사: 예스24 책등 사진을 쓴다(사진이 없는 책은 spines 색으로 그린다). */
  photo?: boolean;
};

/** 책장(선반·북엔드)은 색감과 상관없이 회색으로 고정(12/01 요청: 책장 = 회색 기본값). */
const SHELF_GRAY = { bookend: "#D9D9D9", shelf: "#E0E0E0" } as const;

export const THEMES: Record<ColorTheme, Theme> = {
  "모노톤": {
    spines: ["#E7E7E7", "#BFBFBF", "#D6D6D6", "#FDFDFD", "#C3C3C3"],
    bookend: SHELF_GRAY.bookend,
    shelf: SHELF_GRAY.shelf,
  },
  "파스텔": {
    spines: ["#F7CF87", "#FFFEAC", "#FFFDE8", "#D8EAF6", "#E0F3C7", "#FFE1FC"],
    bookend: SHELF_GRAY.bookend,
    shelf: SHELF_GRAY.shelf,
  },
  "실사": {
    spines: ["#E7E7E7", "#BFBFBF", "#D6D6D6", "#FDFDFD", "#C3C3C3"],
    bookend: SHELF_GRAY.bookend,
    shelf: SHELF_GRAY.shelf,
    photo: true,
  },
};

/** 책등 두께(px). 10권 + 북엔드가 모바일 카드 폭(약 320px)에 들어가는 값. */
const SPINE_WIDTH_BASE = 24;

/* ---------- 실사 책등(예스24 책등 사진) ---------- */
/**
 * 예스24 책등 사진은 세로 400px, 폭은 책 두께만큼(약 19~70px)이다.
 * 사진이 없는 상품은 280×400 '이미지 준비중' 대체 이미지를 주므로 폭/높이 비율로 걸러낸다.
 */
const MAX_SPINE_RATIO = 0.25;
export function isRealSpineRatio(ratio: number) {
  return ratio > 0 && ratio <= MAX_SPINE_RATIO;
}
/**
 * 실사 책등 크기: 두께는 모든 책 같게, 길이는 실제 책 비율에 가깝게.
 * 12/03 회의: 모노톤 · 파스텔도 실사와 같은 크기를 쓴다(예전 그린 책등은 짧아 눌린 느낌) → spineHeight와 같다.
 */
export const PHOTO_SPINE_WIDTH = SPINE_WIDTH_BASE; // 그린 책등과 같은 두께
export function photoSpineHeight(title: string) {
  return spineHeight(title);
}

/**
 * 저장된 주소는 예스24 '/SIDE/L'(높이 400px)이라 폰 화면(3배 밀도)에서 늘어나 흐려진다.
 * 같은 이미지의 '/SIDE/XL'(높이 1200px)로 바꿔 받는다. 비율은 같고, '이미지 준비중'은 420×600이라 계속 걸러진다.
 */
export function hiResSpineUrl(url: string): string {
  return url.replace(/\/SIDE\/L$/i, "/SIDE/XL");
}

/** url → 폭/높이 비율(쓸 수 없으면 null). 같은 책등을 다시 그릴 때 깜빡이지 않도록 모듈에 기억한다. */
const ratioCache = new Map<string, number | null>();

/**
 * 공유 이미지(canvas)에서도 같은 사진을 쓰므로 crossOrigin으로 받는다(예스24는 CORS 허용).
 * 화면 <img>도 같은 모드로 받아 브라우저 캐시가 canvas를 오염시키지 않게 한다.
 */
export function loadSpineImage(url: string): Promise<HTMLImageElement | null> {
  return new Promise((resolve) => {
    const img = new Image();
    img.crossOrigin = "anonymous";
    img.onload = () => {
      const ratio = img.naturalHeight ? img.naturalWidth / img.naturalHeight : 0;
      const ok = isRealSpineRatio(ratio);
      ratioCache.set(url, ok ? ratio : null);
      resolve(ok ? img : null);
    };
    img.onerror = () => {
      ratioCache.set(url, null);
      resolve(null);
    };
    img.src = hiResSpineUrl(url);
  });
}

/** 실사 책등 비율. 로딩 중이거나 쓸 수 없으면 null(그동안은 그린 책등을 보여 준다). */
function useSpineRatio(url: string | null, enabled: boolean): number | null {
  const [ratio, setRatio] = useState<number | null>(() => (url ? ratioCache.get(url) ?? null : null));
  useEffect(() => {
    if (!enabled || !url) return;
    if (ratioCache.has(url)) {
      setRatio(ratioCache.get(url) ?? null);
      return;
    }
    let alive = true;
    loadSpineImage(url).then(() => alive && setRatio(ratioCache.get(url) ?? null));
    return () => {
      alive = false;
    };
  }, [url, enabled]);
  return enabled && url ? ratio : null;
}

/** 어두운 책등에는 흰 글자를 쓴다. */
export function spineTextColor(bg: string) {
  const n = parseInt(bg.slice(1), 16);
  const r = (n >> 16) & 255;
  const g = (n >> 8) & 255;
  const b = n & 255;
  return 0.299 * r + 0.587 * g + 0.114 * b < 140 ? "#FFFFFF" : "#1E1E1E";
}

export function hashSeed(seed: string) {
  let hash = 0;
  for (let i = 0; i < seed.length; i++) hash = seed.charCodeAt(i) + ((hash << 5) - hash);
  return Math.abs(hash);
}

export type ShelfEntry = {
  key: string;
  title: string;
  author: string | null;
  publisher: string | null;
  coverImageUrl: string | null;
  /** 예스24 책등 사진(실사 모드). 없거나 대체 이미지면 그린 책등으로 대신한다. */
  sideCoverUrl: string | null;
  myWords: string[];
  genres: string[];
  /** 책 장르(예스24 분야, 예: 소설/시/희곡). 분류 정보가 없으면 null */
  genre: string | null;
  oneLineNote: string | null;
  endDate: string | null;
};

export function toShelfEntry(record: ReadingRecord): ShelfEntry {
  return {
    key: String(record.id),
    title: record.book.title,
    author: record.book.author,
    publisher: record.book.publisher,
    coverImageUrl: record.book.coverImageUrl,
    sideCoverUrl: record.book.sideCoverUrl,
    myWords: record.myWords,
    genres: record.genres,
    genre: record.book.genre,
    oneLineNote: record.oneLineNote,
    endDate: record.endDate,
  };
}

/* ---------- 책등 치수(공유 이미지 생성에서도 같은 값을 쓴다) ---------- */
/*
 * 12/03 회의: 모든 색감 · 쌓기 방식에서 실사와 같은 '실제 책 비율'을 쓴다.
 * 국내 단행본은 대개 높이 205~225mm · 두께 15~25mm(높이:두께 ≈ 9:1)라서,
 * 두께 24px에 높이 196~237px(약 8~10배)로 잡는다. 예스24 책등 사진은 높이가 모두 400px로 고정이라
 * 실제 높이(판형)는 알 수 없어, 책마다 조금씩 다르게(제목 해시) 둔다.
 */
// 10권 + 북엔드가 모바일 카드 폭(약 320px)에 들어가도록 잡은 폭
export const SPINE_WIDTH = SPINE_WIDTH_BASE;
export function spineHeight(title: string) {
  return Math.round((170 + (hashSeed(title) % 4) * 12) * 1.15); // 196~237
}
/** 눕힌 책(세로 쌓기)의 길이 — 세운 책등과 같은 책이 같은 길이로 보이도록 spineHeight와 같게. */
export function flatBookLength(title: string) {
  return spineHeight(title);
}
export function spineTitle(title: string, height: number) {
  // 12/01 요청: 예전보다 3글자씩 더 보이게(글자 10px·줄간격 1, 출판사는 아래 가로 한 줄)
  const maxChars = Math.min(17, Math.max(11, Math.floor((height - 44) / 11) + 3));
  return title.length > maxChars ? `${title.slice(0, maxChars - 1)}…` : title;
}
/** 가운데 한 권만 살짝 기울인다(디자인: 두 권이 기대어 있는 느낌). */
export function isTilted(index: number, count: number) {
  return count > 2 && (index === Math.floor(count / 2) - 1 || index === count - 1);
}
export const TILT_DEG = 4;

/* ---------- 세워둔 책등 ---------- */
function BookSpine({ book, color, tilt, photo }: { book: ShelfEntry; color: string; tilt: boolean; photo?: boolean }) {
  const height = photo ? photoSpineHeight(book.title) : spineHeight(book.title);
  const width = photo ? PHOTO_SPINE_WIDTH : SPINE_WIDTH;
  const ink = spineTextColor(color);
  const ratio = useSpineRatio(book.sideCoverUrl, !!photo);
  const lean = tilt ? Math.ceil(height * Math.sin((TILT_DEG * Math.PI) / 180)) : undefined;

  if (ratio != null && book.sideCoverUrl) {
    return (
      // eslint-disable-next-line @next/next/no-img-element
      <img
        src={hiResSpineUrl(book.sideCoverUrl)}
        crossOrigin="anonymous"
        alt={book.title}
        title={book.title}
        className="shrink-0 origin-bottom-left rounded-[2px] object-fill shadow-[0_0_0_1px_rgba(0,0,0,0.15)]"
        style={{
          width,
          height,
          transform: tilt ? `rotate(${TILT_DEG}deg)` : undefined,
          marginRight: lean,
        }}
      />
    );
  }

  return (
    <div
      title={book.title}
      className="flex shrink-0 origin-bottom-left flex-col items-center justify-between overflow-hidden rounded-[3px] border border-ink py-2"
      style={{
        width,
        height,
        backgroundColor: color,
        color: ink,
        transform: tilt ? `rotate(${TILT_DEG}deg)` : undefined,
        // 기운 책 윗부분이 옆 책을 덮지 않도록 오른쪽에 여백
        marginRight: tilt ? Math.ceil(height * Math.sin((TILT_DEG * Math.PI) / 180)) : undefined,
      }}
    >
      <span className="flex flex-col items-center leading-none">
        {Array.from(spineTitle(book.title, height).replace(/\s/g, "")).map((char, i) => (
          <span key={i} className="text-[10px] font-bold">
            {char}
          </span>
        ))}
      </span>
      {book.publisher && (
        // 출판사는 가로로 한 줄(책등 폭에 맞춰 앞 3글자)
        <span className="w-full whitespace-nowrap text-center text-[6.5px] font-bold leading-none opacity-80">
          {book.publisher.replace(/s/g, "").slice(0, 3)}
        </span>
      )}
    </div>
  );
}

function Bookend({ color }: { color: string }) {
  return (
    <span
      aria-hidden
      // mx-1.5: 책과 북엔드 사이를 조금 띄운다(12/01 요청)
      className="mx-1.5 h-[92px] w-3 shrink-0 self-end rounded-t-full border border-b-0 border-ink"
      style={{ backgroundColor: color }}
    />
  );
}

function ShelfBoard({ color }: { color: string }) {
  return <div className="relative z-10 h-2.5 w-full border border-ink" style={{ backgroundColor: color }} />;
}

/**
 * 책장(책 + 선반)을 화면 폭에 맞춘다.
 * 선반은 책 줄의 폭만큼(w-max) 그리고, 책이 많아 화면보다 넓으면 통째로 줄여서
 * 양 끝 북엔드 · 책이 잘리지 않게 한다(12/03 회의: 선반 끝이 잘려 보임).
 */
function FitToWidth({ children }: { children: ReactNode }) {
  const outer = useRef<HTMLDivElement>(null);
  const inner = useRef<HTMLDivElement>(null);
  const [fit, setFit] = useState<{ scale: number; height?: number }>({ scale: 1 });

  useEffect(() => {
    const o = outer.current;
    const i = inner.current;
    if (!o || !i) return;
    const update = () => {
      // offsetWidth/Height는 transform(scale) 전 크기
      const w = i.offsetWidth;
      const scale = w > 0 ? Math.min(1, o.clientWidth / w) : 1;
      setFit({ scale, height: scale < 1 ? i.offsetHeight * scale : undefined });
    };
    update();
    if (typeof ResizeObserver === "undefined") return;
    const ro = new ResizeObserver(update);
    ro.observe(o);
    ro.observe(i);
    return () => ro.disconnect();
  }, []);

  return (
    <div ref={outer} className="w-full" style={{ height: fit.height }}>
      <div
        ref={inner}
        className="mx-auto w-max origin-top-left"
        style={{ transform: fit.scale < 1 ? `scale(${fit.scale})` : undefined }}
      >
        {children}
      </div>
    </div>
  );
}

/* ---------- 가로쌓기(책꽂이) ---------- */
export function ShelfView({ books, theme }: { books: ShelfEntry[]; theme: Theme }) {
  return (
    <FitToWidth>
      {/* px-2: 선반이 북엔드보다 조금 더 나오게 */}
      <div className="flex items-end gap-0.5 px-2">
        <Bookend color={theme.bookend} />
        {books.map((book, i) => (
          <BookSpine
            key={book.key}
            book={book}
            color={theme.spines[i % theme.spines.length]}
            tilt={isTilted(i, books.length)}
            photo={theme.photo}
          />
        ))}
        <Bookend color={theme.bookend} />
      </div>
      <ShelfBoard color={theme.shelf} />
    </FitToWidth>
  );
}

/* ---------- 세로쌓기(눕혀 쌓기) ---------- */
const STACK_OFFSETS = [0, 0, -6, 8, 0, -10, 5, 0, 10, -4];
/** 눕혀 쌓은 책의 좌우 어긋남(px). 공유 이미지도 같은 값을 쓴다. */
export function stackOffset(book: ShelfEntry) {
  return STACK_OFFSETS[hashSeed(`${book.key}-off`) % STACK_OFFSETS.length];
}

function FlatBook({ book, color, photo }: { book: ShelfEntry; color: string; photo?: boolean }) {
  // 모든 색감에서 실사와 같은 비율: 두께 PHOTO_SPINE_WIDTH, 길이는 세운 책등 높이와 같게.
  const width = flatBookLength(book.title); // 196~237
  const offset = stackOffset(book);
  const ratio = useSpineRatio(book.sideCoverUrl, !!photo);

  if (ratio != null && book.sideCoverUrl) {
    // 세로 책등 사진을 -90° 돌려 눕힌다(위쪽 제목이 왼쪽으로 와 왼→오로 읽힌다).
    const thick = PHOTO_SPINE_WIDTH;
    return (
      <div
        title={book.title}
        className="relative overflow-hidden rounded-[2px] shadow-[0_0_0_1px_rgba(0,0,0,0.15)]"
        style={{ width, height: thick, transform: offset ? `translateX(${offset}px)` : undefined }}
      >
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src={hiResSpineUrl(book.sideCoverUrl)}
          crossOrigin="anonymous"
          alt={book.title}
          className="absolute max-w-none object-fill"
          style={{
            width: thick,
            height: width,
            left: (width - thick) / 2,
            top: (thick - width) / 2,
            transform: "rotate(-90deg)",
          }}
        />
      </div>
    );
  }

  return (
    <div
      title={book.title}
      className="flex items-center rounded-[3px] border border-ink px-2.5"
      style={{
        width,
        height: PHOTO_SPINE_WIDTH,
        backgroundColor: color,
        color: spineTextColor(color),
        transform: offset ? `translateX(${offset}px)` : undefined,
      }}
    >
      <span className="truncate text-[11px] font-bold">{book.title}</span>
      <span className="ml-auto flex shrink-0 items-center gap-2 pl-2 text-[7px] font-bold opacity-80">
        {book.author && <span className="max-w-[48px] truncate">{book.author}</span>}
        {book.publisher && <span className="max-w-[40px] truncate">{book.publisher}</span>}
      </span>
    </div>
  );
}

export function StackView({ books, theme }: { books: ShelfEntry[]; theme: Theme }) {
  return (
    <FitToWidth>
      {/* 먼저 읽은 책이 맨 아래에 깔리도록 역순으로 쌓는다. px-5: 좌우로 어긋난 책보다 선반이 조금 더 길게 */}
      <div className="mb-1 flex flex-col-reverse items-center gap-1 px-5">
        {books.map((book, i) => (
          <FlatBook key={book.key} book={book} color={theme.spines[i % theme.spines.length]} photo={theme.photo} />
        ))}
      </div>
      <ShelfBoard color={theme.shelf} />
    </FitToWidth>
  );
}

/* ---------- 펼치기(표지) — 삐뚤빼뚤한 느낌으로 배치 ---------- */
export const GRID_TILTS = [-3, 2, 4, -2, 1, -4, 3, -1, 2, -3];
export const GRID_SHIFTS = [0, 6, -4, 8, -6, 2, -2, 6, 0, -5];

export function GridView({ books, theme }: { books: ShelfEntry[]; theme: Theme }) {
  return (
    <div className={`grid gap-x-3 gap-y-4 py-2 ${books.length > 6 ? "grid-cols-4" : "grid-cols-3"}`}>
      {books.map((book, i) => {
        const style = {
          transform: `translateY(${GRID_SHIFTS[i % GRID_SHIFTS.length]}px) rotate(${GRID_TILTS[i % GRID_TILTS.length]}deg)`,
        };
        const cls = "aspect-[3/4] w-full rounded-[3px] border border-ink";
        return (
          <div key={book.key} style={style}>
            {book.coverImageUrl ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={book.coverImageUrl} alt={book.title} title={book.title} className={`${cls} object-cover`} />
            ) : (
              <div
                title={book.title}
                className={`${cls} flex items-center justify-center p-2 text-center`}
                style={{ backgroundColor: theme.spines[i % theme.spines.length], color: spineTextColor(theme.spines[i % theme.spines.length]) }}
              >
                <span className="line-clamp-4 text-[11px] font-bold leading-tight">{book.title}</span>
              </div>
            )}
          </div>
        );
      })}
    </div>
  );
}
