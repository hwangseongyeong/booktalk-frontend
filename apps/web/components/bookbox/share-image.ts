/**
 * 북박스 공유 템플릿 이미지(1080×1920, 인스타 스토리 비율)를 canvas로 그린다.
 * 외부 라이브러리 없이 그리기 때문에 미리보기(dataURL)와 저장/공유 파일이 항상 같다.
 * 디자인: 북박스.svg '리딩 데이터 템플릿'(나의 책장 / 많이 읽은 분야).
 */
import {
  SPINE_WIDTH,
  TILT_DEG,
  isTilted,
  loadSpineImage,
  PHOTO_SPINE_WIDTH,
  photoSpineHeight,
  spineHeight,
  spineTextColor,
  spineTitle,
  type ShelfEntry,
} from "./shelf";

export type TemplateKind = "shelf" | "genre";

export type TemplateData = {
  nickname: string;
  periodLabel: string;
  books: ShelfEntry[];
  theme: { spines: string[]; bookend: string; shelf: string; photo?: boolean };
};

/** 실사 모드에서 책 key → 쓸 수 있는 책등 사진. */
type SpinePhotos = Map<string, HTMLImageElement>;

const W = 1080;
const H = 1920;
const PAD = 120;
const INK = "#111111";

function fontFamily() {
  if (typeof document === "undefined") return "sans-serif";
  return getComputedStyle(document.body).fontFamily || "sans-serif";
}

/** 받침 유무에 따라 '이었어요/였어요' */
function eosseoyo(word: string) {
  const code = word.charCodeAt(word.length - 1) - 0xac00;
  const hasFinal = code < 0 || code > 11171 ? true : code % 28 !== 0;
  return `${word}${hasFinal ? "이었어요" : "였어요"}`;
}

/** 많이 읽은 분야 집계(책 한 권이 여러 분야면 각각 센다) */
export function genreRanking(books: ShelfEntry[]) {
  const counts = new Map<string, number>();
  for (const b of books) for (const g of new Set(b.genres)) counts.set(g, (counts.get(g) ?? 0) + 1);
  return [...counts.entries()]
    .map(([genre, count]) => ({ genre, count }))
    .sort((a, b) => b.count - a.count || a.genre.localeCompare(b.genre, "ko"));
}

/** 이 데이터로 그릴 수 있는 템플릿 목록 */
export function availableTemplates(data: TemplateData): TemplateKind[] {
  const kinds: TemplateKind[] = ["shelf"];
  if (genreRanking(data.books).length > 0) kinds.push("genre");
  return kinds;
}

function roundRect(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.lineTo(x + w - r, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + r);
  ctx.lineTo(x + w, y + h - r);
  ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
  ctx.lineTo(x + r, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - r);
  ctx.lineTo(x, y + r);
  ctx.quadraticCurveTo(x, y, x + r, y);
  ctx.closePath();
}

function drawHeading(ctx: CanvasRenderingContext2D, eyebrow: string, lines: string[], family: string) {
  ctx.fillStyle = INK;
  ctx.textBaseline = "top";
  ctx.font = `700 46px ${family}`;
  ctx.fillText(eyebrow, PAD, 220);
  ctx.font = `800 104px ${family}`;
  lines.forEach((line, i) => ctx.fillText(line, PAD, 330 + i * 140));
}

function drawShelf(
  ctx: CanvasRenderingContext2D,
  data: TemplateData,
  family: string,
  baseY: number,
  photos: SpinePhotos,
) {
  const books = data.books.slice(-10); // 책장 화면과 같이 최근 10권
  const s = 2.9; // 화면 px → 이미지 px
  const gap = 2 * s;
  const endW = 12 * s;
  // 북엔드와 책 사이 여백(화면 Bookend의 mx-1.5와 같은 비율)
  const endGap = 6 * s;
  // 실사는 화면과 같이 두께를 같게, 길이는 더 길게(사진이 없는 책도 같은 크기)
  const photoMode = !!data.theme.photo;
  const heightOf = (b: ShelfEntry) => (photoMode ? photoSpineHeight(b.title) : spineHeight(b.title));
  const leans = books.map((b, i) =>
    isTilted(i, books.length) ? Math.ceil(heightOf(b) * Math.sin((TILT_DEG * Math.PI) / 180)) * s : 0,
  );
  const widths = books.map(() => (photoMode ? PHOTO_SPINE_WIDTH : SPINE_WIDTH) * s);
  const total =
    endW * 2 + endGap * 2 + gap * (books.length + 1) + widths.reduce((a, b) => a + b, 0) + leans.reduce((a, b) => a + b, 0);
  let x = (W - total) / 2;
  const lw = 3;
  ctx.lineWidth = lw;
  ctx.strokeStyle = INK;

  const bookend = (bx: number) => {
    const h = 92 * s;
    ctx.beginPath();
    ctx.moveTo(bx, baseY);
    ctx.lineTo(bx, baseY - h + endW / 2);
    ctx.arc(bx + endW / 2, baseY - h + endW / 2, endW / 2, Math.PI, 0);
    ctx.lineTo(bx + endW, baseY);
    ctx.fillStyle = data.theme.bookend;
    ctx.fill();
    ctx.stroke();
  };

  bookend(x);
  x += endW + endGap + gap;
  books.forEach((book, i) => {
    const h = heightOf(book) * s;
    const w = widths[i];
    const color = data.theme.spines[i % data.theme.spines.length];
    ctx.save();
    ctx.translate(x, baseY);
    if (leans[i]) ctx.rotate((TILT_DEG * Math.PI) / 180);
    const photo = photos.get(book.key);
    if (photo) {
      ctx.drawImage(photo, 0, -h, w, h);
      ctx.restore();
      x += w + leans[i] + gap;
      return;
    }
    roundRect(ctx, 0, -h, w, h, 3 * s);
    ctx.fillStyle = color;
    ctx.fill();
    ctx.stroke();
    // 세로 제목
    ctx.fillStyle = spineTextColor(color);
    ctx.textAlign = "center";
    ctx.textBaseline = "top";
    ctx.font = `700 ${10 * s}px ${family}`;
    // 화면 책등처럼 공백은 빼고 글자만 세로로 쌓는다
    Array.from(spineTitle(book.title, h / s).replace(/\s/g, "")).forEach((ch, ci) => {
      ctx.fillText(ch, w / 2, -h + 8 * s + ci * 10 * s);
    });
    if (book.publisher) {
      ctx.globalAlpha = 0.8;
      // 출판사는 화면처럼 가로 한 줄(앞 3글자)
      ctx.font = `700 ${6.5 * s}px ${family}`;
      ctx.textBaseline = "bottom";
      ctx.fillText(book.publisher.replace(/s/g, "").slice(0, 3), w / 2, -8 * s, w - 2 * s);
      ctx.globalAlpha = 1;
    }
    ctx.restore();
    x += w + leans[i] + gap;
  });
  x += endGap;
  bookend(x);

  // 선반
  ctx.fillStyle = data.theme.shelf;
  ctx.fillRect(PAD - 40, baseY, W - (PAD - 40) * 2, 10 * s);
  ctx.strokeRect(PAD - 40, baseY, W - (PAD - 40) * 2, 10 * s);
  ctx.textAlign = "left";
}

function drawShelfTemplate(ctx: CanvasRenderingContext2D, data: TemplateData, family: string, photos: SpinePhotos) {
  drawHeading(
    ctx,
    "나의 책장",
    [`${data.nickname}님의`, `${data.periodLabel}은`, `책 ${data.books.length}권으로`, "채워졌어요"],
    family,
  );
  // 실사는 책등이 길어(최대 242×2.9px) 제목과 겹치지 않도록 선반을 아래로 내린다.
  if (data.books.length > 0) drawShelf(ctx, data, family, data.theme.photo ? 1640 : 1480, photos);
}

function drawGenreTemplate(ctx: CanvasRenderingContext2D, data: TemplateData, family: string) {
  const ranking = genreRanking(data.books).slice(0, 3);
  const top = ranking[0];
  drawHeading(
    ctx,
    "많이 읽은 분야",
    [`${data.books.length}권 중 ${top.count}권이`, eosseoyo(top.genre)],
    family,
  );

  // 비율 막대
  const barX = PAD;
  const barY = 680;
  const barW = W - PAD * 2;
  const barH = 120;
  const sum = ranking.reduce((a, r) => a + r.count, 0);
  const fills = ["#D9D9D9", "#E8E8E8", "#F3F3F3"];
  ctx.lineWidth = 3;
  ctx.strokeStyle = INK;
  let cx = barX;
  ranking.forEach((r, i) => {
    const w = (r.count / sum) * barW;
    ctx.fillStyle = fills[i];
    ctx.fillRect(cx, barY, w, barH);
    if (i > 0) {
      ctx.beginPath();
      ctx.moveTo(cx, barY);
      ctx.lineTo(cx, barY + barH);
      ctx.stroke();
    }
    cx += w;
  });
  roundRect(ctx, barX, barY, barW, barH, 24);
  ctx.stroke();

  // 목록
  ctx.textBaseline = "middle";
  ranking.forEach((r, i) => {
    const rowTop = barY + barH + 80 + i * 130;
    ctx.beginPath();
    ctx.moveTo(PAD, rowTop);
    ctx.lineTo(W - PAD, rowTop);
    ctx.stroke();
    const mid = rowTop + 65;
    roundRect(ctx, PAD + 10, mid - 18, 36, 36, 6);
    ctx.fillStyle = fills[i];
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = INK;
    ctx.font = `700 46px ${family}`;
    ctx.fillText(r.genre, PAD + 76, mid);
    ctx.textAlign = "right";
    ctx.fillText(`${r.count}권`, W - PAD - 20, mid);
    ctx.textAlign = "left";
    if (i === ranking.length - 1) {
      ctx.beginPath();
      ctx.moveTo(PAD, rowTop + 130);
      ctx.lineTo(W - PAD, rowTop + 130);
      ctx.stroke();
    }
  });
}

/** 템플릿을 그린 canvas를 돌려준다(웹폰트 로딩을 기다린 뒤 그림). */
export async function renderTemplate(kind: TemplateKind, data: TemplateData): Promise<HTMLCanvasElement> {
  if (typeof document !== "undefined" && document.fonts?.ready) await document.fonts.ready;
  const photos = kind === "shelf" && data.theme.photo ? await loadPhotos(data.books.slice(-10)) : new Map();
  const canvas = draw(kind, data, photos);
  // 사진 때문에 canvas가 오염되면(CORS 실패) 저장·공유가 막히므로, 그때는 사진 없이 다시 그린다.
  if (photos.size > 0) {
    try {
      canvas.getContext("2d")!.getImageData(0, 0, 1, 1);
    } catch {
      return draw(kind, data, new Map());
    }
  }
  return canvas;
}

async function loadPhotos(books: ShelfEntry[]): Promise<SpinePhotos> {
  const entries = await Promise.all(
    books.map(async (b) => [b.key, b.sideCoverUrl ? await loadSpineImage(b.sideCoverUrl) : null] as const),
  );
  return new Map(entries.filter((e): e is readonly [string, HTMLImageElement] => e[1] != null));
}

function draw(kind: TemplateKind, data: TemplateData, photos: SpinePhotos): HTMLCanvasElement {
  const canvas = document.createElement("canvas");
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext("2d")!;
  ctx.fillStyle = "#FFFFFF";
  ctx.fillRect(0, 0, W, H);
  const family = fontFamily();
  if (kind === "shelf") drawShelfTemplate(ctx, data, family, photos);
  else drawGenreTemplate(ctx, data, family);
  // 하단 워터마크
  ctx.fillStyle = "#9A9A9A";
  ctx.font = `700 34px ${family}`;
  ctx.textBaseline = "alphabetic";
  ctx.textAlign = "center";
  ctx.fillText("TEXT42", W / 2, H - 110);
  ctx.textAlign = "left";
  return canvas;
}

export function canvasToFile(canvas: HTMLCanvasElement, name: string): Promise<File> {
  return new Promise((resolve, reject) => {
    canvas.toBlob((blob) => {
      if (!blob) return reject(new Error("이미지를 만들지 못했어요."));
      resolve(new File([blob], name, { type: "image/png" }));
    }, "image/png");
  });
}
