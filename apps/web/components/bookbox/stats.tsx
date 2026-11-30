"use client";

/**
 * 북박스 '리딩 데이터(통계)' 탭 — 북박스 디자인(북박스.svg 하단 시안) 기준.
 *  - 요약 카드(읽은 책 / 고른 단어 / 남긴 리뷰)
 *  - 연간: 월별 완독 그래프 / 월간: 독서 달력(기록한 날·다 읽은 날)
 *  - 자주 고른 단어 TOP 5, 많이 읽은 장르(막대), 읽은 책 목록
 */
import { THEMES, type ShelfEntry } from "./shelf";

/** 완독 기록 한줄평에서 #태그 줄을 걷어낸 실제 리뷰 텍스트 */
export function reviewText(note: string | null): string {
  if (!note) return "";
  return note
    .split("\n")
    .filter((line) => !/^\s*#/.test(line))
    .join(" ")
    .trim();
}

export type ReadingStats = {
  books: number;
  words: number;
  reviews: number;
  /** 자주 고른 단어(많이 고른 순) */
  topWords: { word: string; count: number }[];
  /** 많이 읽은 장르(많은 순). 분류 정보가 없는 책은 제외 */
  genres: { genre: string; count: number }[];
  /** 장르 정보가 없는 책 수(카카오 검색으로 등록된 책 등) */
  unclassified: number;
};

export function computeStats(books: ShelfEntry[]): ReadingStats {
  const counts = new Map<string, number>();
  for (const b of books) for (const w of b.myWords) counts.set(w, (counts.get(w) ?? 0) + 1);
  const topWords = [...counts.entries()]
    .map(([word, count]) => ({ word, count }))
    .sort((a, b) => b.count - a.count || a.word.localeCompare(b.word, "ko"))
    .slice(0, 5);
  const genreCounts = new Map<string, number>();
  for (const b of books) if (b.genre) genreCounts.set(b.genre, (genreCounts.get(b.genre) ?? 0) + 1);
  const genres = [...genreCounts.entries()]
    .map(([genre, count]) => ({ genre, count }))
    .sort((a, b) => b.count - a.count || a.genre.localeCompare(b.genre, "ko"));
  return {
    books: books.length,
    words: books.reduce((sum, b) => sum + b.myWords.length, 0),
    reviews: books.filter((b) => reviewText(b.oneLineNote)).length,
    topWords,
    genres,
    unclassified: books.filter((b) => !b.genre).length,
  };
}

/**
 * 관형형 단어를 연결형으로: 따뜻한→따뜻하고, 생각하게 되는→생각하게 되고, 여운이 깊은→여운이 깊고.
 * 규칙에 안 맞는 단어는 null(호출부에서 쉼표 나열로 대체).
 */
function toConnective(word: string): string | null {
  if (word.endsWith("한")) return `${word.slice(0, -1)}하고`;
  if (word.endsWith("는") || word.endsWith("은")) return `${word.slice(0, -1)}고`;
  if (word.endsWith("인")) return `${word.slice(0, -1)}이고`;
  return null;
}

/** "나는 따뜻하고 생각하게 되는 책에 끌렸어요" */
export function attractionSentence(topWords: { word: string }[]): string | null {
  const [first, second] = topWords;
  if (!first) return null;
  if (!second) return `나는 ${first.word} 책에 끌렸어요`;
  const connective = toConnective(first.word);
  return connective
    ? `나는 ${connective} ${second.word} 책에 끌렸어요`
    : `나는 '${first.word}', '${second.word}' 책에 끌렸어요`;
}

/* ---------- 요약 카드 ---------- */
/** 읽은 책 / 고른 단어 / 남긴 리뷰 요약. 리딩 데이터와 내 책장 꾸미기 탭에서 함께 쓴다. */
export function BookSummary({ books }: { books: ShelfEntry[] }) {
  return <SummaryCard stats={computeStats(books)} />;
}

function SummaryCard({ stats }: { stats: ReadingStats }) {
  const items: [string, string][] = [
    [`${stats.books}권`, "읽은 책"],
    [`${stats.words}개`, "고른 단어"],
    [`${stats.reviews}개`, "남긴 리뷰"],
  ];
  return (
    <div className="grid grid-cols-3 rounded-[10px] border border-ink bg-shelfbg py-5">
      {items.map(([value, label]) => (
        <div key={label} className="flex flex-col items-center gap-1">
          <span className="text-2xl font-bold text-ink">{value}</span>
          <span className="text-xs font-medium text-muted">{label}</span>
        </div>
      ))}
    </div>
  );
}

/* ---------- 연간: 월별 완독 그래프 ---------- */
/**
 * 책 쌓기 그래프(11/26 회의).
 *  - 한 권 = 블록 하나, 노랑·흰색을 번갈아 쌓는다(전부 노랑이면 단조로움).
 *  - 10권 미만: 권수만큼 그대로 쌓는다(일반 사용자는 대체로 월 10권 미만).
 *  - 10권 이상: 아래 3권 + 연한 노랑 가로선(생략 표시) + 위 3권만 그리고, 맨 위에 권수를 숫자로 쓴다.
 */
const COMPRESS_FROM = 10;
const COMPRESSED_EACH_SIDE = 3;

function StackBlock({ index }: { index: number }) {
  return (
    <span
      className={`h-[9px] w-4 shrink-0 rounded-[2px] border border-ink ${index % 2 === 0 ? "bg-point" : "bg-paper-pure"}`}
    />
  );
}

function MonthStack({ count }: { count: number }) {
  // flex-col-reverse라 배열 앞쪽이 바닥이다.
  if (count < COMPRESS_FROM) {
    return (
      <div className="flex flex-1 flex-col-reverse items-center gap-[3px]">
        {Array.from({ length: count }).map((_, i) => (
          <StackBlock key={i} index={i} />
        ))}
      </div>
    );
  }
  return (
    <div className="flex flex-1 flex-col-reverse items-center gap-[3px]" aria-label={`${count}권`}>
      {Array.from({ length: COMPRESSED_EACH_SIDE }).map((_, i) => (
        <StackBlock key={`b${i}`} index={i} />
      ))}
      {/* 생략 표시: 연한 노랑 가로선 */}
      <span aria-hidden className="my-[2px] h-[3px] w-6 shrink-0 rounded-full bg-[#FBF6C2]" />
      {Array.from({ length: COMPRESSED_EACH_SIDE }).map((_, i) => (
        <StackBlock key={`t${i}`} index={COMPRESSED_EACH_SIDE + i} />
      ))}
      <span className="text-[10px] font-bold leading-none text-ink">{count}</span>
    </div>
  );
}

function MonthlyChart({ books, year }: { books: ShelfEntry[]; year: number }) {
  const perMonth = Array.from({ length: 12 }, (_, m) =>
    books.filter((b) => b.endDate?.startsWith(`${year}-${String(m + 1).padStart(2, "0")}`)).length,
  );
  // 가장 많이 읽은 달(동률이면 모두) 월 라벨을 굵게 강조한다. 0권뿐이면 강조 없음.
  const max = Math.max(...perMonth);
  return (
    <div className="mt-6">
      {/* 9권(108px)·10권 이상 압축(약 90px)이 모두 들어가는 높이 */}
      <div className="flex h-[112px] items-end border-b border-[#555] pb-1">
        {perMonth.map((count, m) => (
          <MonthStack key={m} count={count} />
        ))}
      </div>
      <div className="mt-1.5 flex">
        {perMonth.map((count, m) => (
          <span
            key={m}
            className={`flex-1 text-center text-[10px] text-ink ${max > 0 && count === max ? "font-extrabold" : "font-medium"}`}
          >
            {m + 1}월
          </span>
        ))}
      </div>
    </div>
  );
}

/* ---------- 월간: 독서 달력 ---------- */
function ReadingCalendar({
  year,
  month,
  books,
  noteDates,
}: {
  year: number;
  month: number;
  books: ShelfEntry[];
  /** 혼자 북톡을 남긴 날짜(YYYY-MM-DD) */
  noteDates: Set<string>;
}) {
  const prefix = `${year}-${String(month).padStart(2, "0")}`;
  const daysInMonth = new Date(year, month, 0).getDate();
  const firstWeekday = new Date(year, month - 1, 1).getDay();
  const doneDays = new Set(books.filter((b) => b.endDate?.startsWith(prefix)).map((b) => Number(b.endDate!.slice(8, 10))));
  const noteDays = new Set(
    [...noteDates].filter((d) => d.startsWith(prefix)).map((d) => Number(d.slice(8, 10))),
  );
  const activeCount = new Set([...doneDays, ...noteDays]).size;

  const cells: (number | null)[] = [
    ...Array.from({ length: firstWeekday }, () => null),
    ...Array.from({ length: daysInMonth }, (_, i) => i + 1),
  ];

  return (
    <section className="mt-10">
      <h3 className="text-lg font-bold text-ink">독서 달력</h3>
      <p className="mt-3 text-right text-xs font-medium text-muted">
        {daysInMonth}일 중 {activeCount}일
      </p>
      <div className="mt-2 grid grid-cols-7 gap-y-2 text-center">
        {["일", "월", "화", "수", "목", "금", "토"].map((d) => (
          <span key={d} className="pb-1 text-[11px] font-medium text-muted">
            {d}
          </span>
        ))}
        {cells.map((day, i) => {
          if (day === null) return <span key={`e${i}`} />;
          const done = doneDays.has(day);
          const noted = noteDays.has(day);
          return (
            <span key={day} className="flex justify-center">
              <span
                className={`flex h-8 w-8 items-center justify-center rounded-full text-xs ${
                  done
                    ? "border border-ink bg-[#F6EE96] font-bold text-ink"
                    : noted
                      ? "border border-ink bg-[#E9E4DA] font-bold text-ink"
                      : "text-muted"
                }`}
              >
                {day}
              </span>
            </span>
          );
        })}
      </div>
      <div className="mt-3 flex items-center gap-3 text-[11px] font-medium text-muted">
        <span className="flex items-center gap-1">
          <span className="h-3 w-3 rounded-full border border-ink bg-[#E9E4DA]" /> 기록한 날
        </span>
        <span className="flex items-center gap-1">
          <span className="h-3 w-3 rounded-full border border-ink bg-[#F6EE96]" /> 다 읽은 날
        </span>
      </div>
    </section>
  );
}

/* ---------- 자주 고른 단어 ---------- */
function TopWords({ topWords }: { topWords: ReadingStats["topWords"] }) {
  const sentence = attractionSentence(topWords);
  const max = topWords[0]?.count ?? 1;
  return (
    <section className="mt-10">
      {sentence && <h3 className="text-lg font-bold leading-snug text-ink">{sentence}</h3>}
      <p className="mt-4 text-sm font-medium text-ink-soft">자주 고른 단어</p>
      {topWords.length === 0 ? (
        <p className="mt-3 text-sm text-muted">완독할 때 고른 단어가 여기에 모여요.</p>
      ) : (
        <ol className="mt-3 flex flex-col gap-5">
          {topWords.map(({ word, count }, i) => (
            <li key={word}>
              <div className="flex items-baseline justify-between text-base text-ink">
                <span>
                  <span className="mr-2 font-bold">{i + 1}</span>
                  {word}
                </span>
                <span className="font-medium">{count}회</span>
              </div>
              <div className="mt-2 ml-6 h-[7px] rounded-full bg-[#EEEEEE]">
                <div
                  className={`h-full rounded-full ${i === 0 ? "bg-ink-pure" : "bg-[#7A7A7A]"}`}
                  style={{ width: `${(count / max) * 100}%` }}
                />
              </div>
            </li>
          ))}
        </ol>
      )}
    </section>
  );
}

/* ---------- 많이 읽은 장르 ---------- */
/** 막대로 보여줄 최대 장르 수. 나머지는 '그 외'로 합친다. */
const MAX_GENRES = 5;

function GenreBars({ genres, unclassified }: { genres: ReadingStats["genres"]; unclassified: number }) {
  const shown = genres.slice(0, MAX_GENRES);
  const rest = genres.slice(MAX_GENRES).reduce((sum, g) => sum + g.count, 0);
  const rows = rest > 0 ? [...shown, { genre: "그 외", count: rest }] : shown;
  const total = genres.reduce((sum, g) => sum + g.count, 0);
  const max = Math.max(1, ...rows.map((r) => r.count));
  return (
    <section className="mt-10">
      <h3 className="text-lg font-bold leading-snug text-ink">
        {shown[0] ? `${shown[0].genre} 책을 가장 많이 읽었어요` : "많이 읽은 장르"}
      </h3>
      <p className="mt-4 text-sm font-medium text-ink-soft">많이 읽은 장르</p>
      {rows.length === 0 ? (
        <p className="mt-3 text-sm text-muted">완독한 책의 장르가 여기에 모여요.</p>
      ) : (
        <ul className="mt-3 flex flex-col gap-4">
          {rows.map(({ genre, count }, i) => (
            <li key={genre}>
              <div className="flex items-baseline justify-between text-sm text-ink">
                <span className={i === 0 ? "font-bold" : "font-medium"}>{genre}</span>
                <span className="font-medium text-ink-soft">
                  {count}권 <span className="text-muted">· {Math.round((count / total) * 100)}%</span>
                </span>
              </div>
              <div className="mt-1.5 h-3 rounded-[3px] border border-ink bg-paper-pure">
                <div
                  className={`h-full rounded-[2px] ${i === 0 ? "bg-point" : "bg-[#D9D9D9]"}`}
                  style={{ width: `${(count / max) * 100}%` }}
                />
              </div>
            </li>
          ))}
        </ul>
      )}
      {unclassified > 0 && rows.length > 0 && (
        <p className="mt-3 text-[11px] text-muted">장르 정보가 없는 책 {unclassified}권은 빠졌어요.</p>
      )}
    </section>
  );
}

/* ---------- 읽은 책 ---------- */
function ReadBooks({ books }: { books: ShelfEntry[] }) {
  const colors = THEMES["파스텔"].spines;
  // 최근 완독이 위로
  const list = [...books].sort((a, b) => (b.endDate ?? "").localeCompare(a.endDate ?? ""));
  return (
    <section className="mt-10">
      <h3 className="text-lg font-bold text-ink">읽은 책</h3>
      <ul className="mt-3">
        {list.map((book, i) => (
          <li key={book.key} className="flex gap-3 border-b border-[#EEEEEE] py-3 last:border-b-0">
            {book.coverImageUrl ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={book.coverImageUrl} alt="" className="h-14 w-10 shrink-0 rounded-[3px] border border-[#DDD] object-cover" />
            ) : (
              <span
                aria-hidden
                className="h-14 w-10 shrink-0 rounded-[3px] border border-[#DDD]"
                style={{ backgroundColor: colors[i % colors.length] }}
              />
            )}
            <div className="min-w-0 flex-1">
              <div className="flex items-baseline justify-between gap-2">
                <p className="truncate text-sm font-bold text-ink">{book.title}</p>
                {book.endDate && (
                  <span className="shrink-0 text-[11px] font-medium text-muted">
                    {book.endDate.slice(5, 7)}.{book.endDate.slice(8, 10)} 완독
                  </span>
                )}
              </div>
              {book.myWords.length > 0 && (
                <div className="mt-1.5 flex flex-wrap gap-1">
                  {book.myWords.map((w) => (
                    <span key={w} className="rounded-full border border-neutral-300 bg-paper-pure px-2 py-0.5 text-[10px] font-medium text-ink">
                      {w}
                    </span>
                  ))}
                </div>
              )}
            </div>
          </li>
        ))}
      </ul>
    </section>
  );
}

/* ---------- 탭 본문 ---------- */
export function ReadingDataView({
  granularity,
  year,
  month,
  books,
  noteDates,
}: {
  granularity: "연간" | "월간";
  year: number;
  month: number;
  books: ShelfEntry[];
  noteDates: Set<string>;
}) {
  const stats = computeStats(books);
  return (
    <div className="mt-5">
      <SummaryCard stats={stats} />

      {granularity === "연간" ? (
        <section className="mt-10">
          <h3 className="text-lg font-bold leading-snug text-ink">
            {year}년에는
            <br />
            {stats.books > 0 ? `${stats.books}권의 책과 놀았어요!` : "아직 완독한 책이 없어요"}
          </h3>
          <MonthlyChart books={books} year={year} />
        </section>
      ) : (
        <ReadingCalendar year={year} month={month} books={books} noteDates={noteDates} />
      )}

      <TopWords topWords={stats.topWords} />
      <GenreBars genres={stats.genres} unclassified={stats.unclassified} />
      {books.length > 0 && <ReadBooks books={books} />}
    </div>
  );
}
