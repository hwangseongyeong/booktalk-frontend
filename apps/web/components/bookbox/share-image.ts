/**
 * 북박스 책장 공유 이미지를 canvas로 그린다.
 * 외부 라이브러리 없이 그리기 때문에 미리보기(dataURL)와 저장/공유 파일이 항상 같다.
 *
 * - story(1080×1920): 인스타 스토리 · 이미지 저장. 인스타 상단/하단 UI와 4:5 피드 잘림을 피하도록
 *   글자 · 책장을 가운데 안전 영역(y 300~1620, 좌우 110px 안쪽)에만 그린다(12/03 회의: 맨 윗줄 잘림).
 * - square(1080×1080): 카카오톡 공유 카드용(세로로 긴 이미지는 카톡 카드에서 잘린다).
 * - 쌓기 방식(가로 쌓기 · 세로 쌓기 · 펼치기)을 화면과 같은 치수로 그리고, 안전 영역에 맞게 통째로 줄인다.
 * 리딩 데이터는 나만 보는 화면이라 공유 이미지는 책장만 만든다(12/03 회의).
 */
import { resolveAssetUrl } from "@booktalk/api-client";
import {
  GRID_SHIFTS,
  GRID_TILTS,
  PHOTO_SPINE_WIDTH,
  SPINE_WIDTH,
  TILT_DEG,
  flatBookLength,
  isTilted,
  loadSpineImage,
  spineHeight,
  spineTextColor,
  spineTitle,
  stackOffset,
  type ShelfEntry,
  type ViewMode,
} from "./shelf";

export type ShareFormat = "story" | "square";

export type TemplateData = {
  nickname: string;
  periodLabel: string;
  /** 화면 책장 위 문구(문구 바꾸기로 고른 것). 없으면 기본 문구 */
  headline?: string;
  books: ShelfEntry[];
  theme: { spines: string[]; bookend: string; shelf: string; photo?: boolean };
};

/** 책 key → 그릴 사진(실사 책등 또는 펼치기 표지). */
type Photos = Map<string, HTMLImageElement>;

const INK = "#111111";
const W = 1080;

type Layout = {
  height: number;
  padX: number;
  eyebrowY: number;
  eyebrowSize: number;
  headlineY: number;
  headlineSize: number;
  headlineMinSize: number;
  headlineMaxLines: number;
  /** 제목 아래 ~ 책장 사이 */
  gapAfterHeading: number;
  /** 책장 영역 아래 끝 */
  boxBottom: number;
  watermarkY: number;
  watermarkSize: number;
};

const LAYOUTS: Record<ShareFormat, Layout> = {
  story: {
    height: 1920,
    padX: 110,
    eyebrowY: 300,
    eyebrowSize: 34,
    headlineY: 356,
    headlineSize: 60,
    headlineMinSize: 44,
    headlineMaxLines: 4,
    gapAfterHeading: 80,
    boxBottom: 1530,
    watermarkY: 1610,
    watermarkSize: 30,
  },
  square: {
    height: 1080,
    padX: 90,
    eyebrowY: 70,
    eyebrowSize: 30,
    headlineY: 116,
    headlineSize: 48,
    headlineMinSize: 36,
    headlineMaxLines: 3,
    gapAfterHeading: 50,
    boxBottom: 960,
    watermarkY: 1030,
    watermarkSize: 26,
  },
};

/** 화면 px → 이미지 px 최대 배율(책이 적을 때 너무 커지지 않게) */
const MAX_SCALE = 2.9;
/** 화면과 같이 최근 10권 */
const MAX_BOOKS = 10;

function fontFamily() {
  if (typeof document === "undefined") return "sans-serif";
  return getComputedStyle(document.body).fontFamily || "sans-serif";
}

export function defaultHeadline(data: TemplateData) {
  return `${data.nickname}님의 ${data.periodLabel}은\n책 ${data.books.length}권으로 채워졌어요`;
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

/**
 * 폭에 맞춰 줄바꿈한다. 어절(띄어쓰기) 단위로 끊고, 한 어절이 폭보다 길면(영문 닉네임 등) 글자 단위로 끊는다.
 * 문구의 줄바꿈(\n)은 그대로 지킨다.
 */
function wrapText(ctx: CanvasRenderingContext2D, text: string, maxW: number): string[] {
  const out: string[] = [];
  for (const para of text.split("\n")) {
    let line = "";
    for (const word of para.split(/\s+/).filter(Boolean)) {
      const candidate = line ? `${line} ${word}` : word;
      if (ctx.measureText(candidate).width <= maxW) {
        line = candidate;
        continue;
      }
      if (line) out.push(line);
      line = "";
      // 어절 하나가 너무 길면 글자 단위로
      let piece = "";
      for (const ch of Array.from(word)) {
        if (ctx.measureText(piece + ch).width > maxW && piece) {
          out.push(piece);
          piece = ch;
        } else piece += ch;
      }
      line = piece;
    }
    out.push(line);
  }
  return out;
}

/** 한 줄에 안 들어가면 말줄임 */
function fitText(ctx: CanvasRenderingContext2D, text: string, maxW: number) {
  if (maxW <= 0) return "";
  if (ctx.measureText(text).width <= maxW) return text;
  const chars = Array.from(text);
  while (chars.length > 0 && ctx.measureText(`${chars.join("")}…`).width > maxW) chars.pop();
  return chars.length ? `${chars.join("")}…` : "";
}

/** 제목 영역을 그리고 아래 끝 y를 돌려준다. 긴 문구 · 영문 닉네임은 글자를 줄여 maxLines 안에 넣는다. */
function drawHeading(ctx: CanvasRenderingContext2D, data: TemplateData, family: string, L: Layout, color = INK) {
  const maxW = W - L.padX * 2;
  ctx.fillStyle = color;
  ctx.textAlign = "left";
  ctx.textBaseline = "top";
  ctx.font = `700 ${L.eyebrowSize}px ${family}`;
  ctx.fillText("나의 책장", L.padX, L.eyebrowY);

  const text = data.headline?.trim() || defaultHeadline(data);
  let size = L.headlineSize;
  let lines: string[];
  for (;;) {
    ctx.font = `800 ${size}px ${family}`;
    lines = wrapText(ctx, text, maxW);
    if (lines.length <= L.headlineMaxLines || size <= L.headlineMinSize) break;
    size -= 4;
  }
  if (lines.length > L.headlineMaxLines) {
    lines = lines.slice(0, L.headlineMaxLines);
    lines[lines.length - 1] = fitText(ctx, `${lines[lines.length - 1]}…`, maxW);
  }
  const lineH = Math.round(size * 1.35);
  lines.forEach((line, i) => ctx.fillText(line, L.padX, L.headlineY + i * lineH));
  return L.headlineY + lines.length * lineH;
}

/* ---------- 쌓기 방식별 그림 ---------- */
/** 화면 px 기준 크기와, 배율 s · 왼쪽 위(x, y)를 받아 그리는 함수 */
type Scene = {
  width: number;
  height: number;
  draw: (ctx: CanvasRenderingContext2D, x: number, y: number, s: number) => void;
};

function shelfBoard(ctx: CanvasRenderingContext2D, color: string, x: number, y: number, w: number, h: number) {
  ctx.fillStyle = color;
  ctx.fillRect(x, y, w, h);
  ctx.strokeRect(x, y, w, h);
}

/** 가로 쌓기 — 화면 ShelfView와 같은 치수(px-2 · 북엔드 12px + mx-1.5 · gap-0.5 · 선반 10px) */
function shelfScene(data: TemplateData, books: ShelfEntry[], photos: Photos, family: string): Scene {
  const PADX = 8;
  const END_W = 12;
  const END_M = 6;
  const END_H = 92;
  const GAP = 2;
  const BOARD = 10;
  const heights = books.map((b) => spineHeight(b.title));
  const width = books.map(() => SPINE_WIDTH);
  const leans = books.map((_, i) =>
    isTilted(i, books.length) ? Math.ceil(heights[i] * Math.sin((TILT_DEG * Math.PI) / 180)) : 0,
  );
  const rowW =
    (END_W + END_M * 2) * 2 + GAP * (books.length + 1) + width.reduce((a, b) => a + b, 0) + leans.reduce((a, b) => a + b, 0);
  const rowH = Math.max(END_H, ...heights);

  return {
    width: rowW + PADX * 2,
    height: rowH + BOARD,
    draw(ctx, ox, oy, s) {
      const baseY = oy + rowH * s;
      ctx.lineWidth = 3;
      ctx.strokeStyle = INK;
      let x = ox + PADX * s;

      const bookend = () => {
        const bx = x + END_M * s;
        const w = END_W * s;
        const h = END_H * s;
        ctx.beginPath();
        ctx.moveTo(bx, baseY);
        ctx.lineTo(bx, baseY - h + w / 2);
        ctx.arc(bx + w / 2, baseY - h + w / 2, w / 2, Math.PI, 0);
        ctx.lineTo(bx + w, baseY);
        ctx.fillStyle = data.theme.bookend;
        ctx.fill();
        ctx.stroke();
        x += (END_W + END_M * 2 + GAP) * s;
      };

      bookend();
      books.forEach((book, i) => {
        const h = heights[i] * s;
        const w = width[i] * s;
        const color = data.theme.spines[i % data.theme.spines.length];
        ctx.save();
        ctx.translate(x, baseY);
        if (leans[i]) ctx.rotate((TILT_DEG * Math.PI) / 180);
        const photo = photos.get(book.key);
        if (photo) {
          ctx.drawImage(photo, 0, -h, w, h);
        } else {
          roundRect(ctx, 0, -h, w, h, 3 * s);
          ctx.fillStyle = color;
          ctx.fill();
          ctx.stroke();
          // 세로 제목 — 화면 책등처럼 공백은 빼고 글자만 쌓는다
          ctx.fillStyle = spineTextColor(color);
          ctx.textAlign = "center";
          ctx.textBaseline = "top";
          ctx.font = `700 ${10 * s}px ${family}`;
          Array.from(spineTitle(book.title, heights[i]).replace(/\s/g, "")).forEach((ch, ci) => {
            ctx.fillText(ch, w / 2, -h + 8 * s + ci * 10 * s);
          });
          if (book.publisher) {
            ctx.globalAlpha = 0.8;
            ctx.font = `700 ${6.5 * s}px ${family}`;
            ctx.textBaseline = "bottom";
            ctx.fillText(book.publisher.replace(/s/g, "").slice(0, 3), w / 2, -8 * s, w - 2 * s);
            ctx.globalAlpha = 1;
          }
        }
        ctx.restore();
        x += (width[i] + leans[i] + GAP) * s;
      });
      bookend();

      // 선반 — 책 줄 폭만큼(양 끝 북엔드보다 조금 더)
      shelfBoard(ctx, data.theme.shelf, ox, baseY, (rowW + PADX * 2) * s, BOARD * s);
      ctx.textAlign = "left";
    },
  };
}

/** 세로 쌓기 — 화면 StackView와 같은 치수(두께 24 · 간격 4 · px-5 · 먼저 읽은 책이 맨 아래) */
function stackScene(data: TemplateData, books: ShelfEntry[], photos: Photos, family: string): Scene {
  const PADX = 20;
  const THICK = PHOTO_SPINE_WIDTH;
  const GAP = 4;
  const MB = 4;
  const BOARD = 10;
  const lengths = books.map((b) => flatBookLength(b.title));
  const innerW = Math.max(...lengths);
  const stackH = books.length * THICK + (books.length - 1) * GAP;

  return {
    width: innerW + PADX * 2,
    height: stackH + MB + BOARD,
    draw(ctx, ox, oy, s) {
      ctx.lineWidth = 3;
      ctx.strokeStyle = INK;
      const centerX = ox + (PADX + innerW / 2) * s;
      const bottom = oy + stackH * s;
      books.forEach((book, i) => {
        const len = lengths[i] * s;
        const th = THICK * s;
        const x = centerX - len / 2 + stackOffset(book) * s;
        const y = bottom - (i + 1) * th - i * GAP * s;
        const photo = photos.get(book.key);
        if (photo) {
          // 세로 책등 사진을 -90° 돌려 눕힌다(사진 위쪽 = 제목이 왼쪽으로 와 왼→오로 읽힌다)
          ctx.save();
          ctx.translate(x, y + th);
          ctx.rotate(-Math.PI / 2);
          ctx.drawImage(photo, 0, 0, th, len);
          ctx.restore();
          return;
        }
        const color = data.theme.spines[i % data.theme.spines.length];
        roundRect(ctx, x, y, len, th, 3 * s);
        ctx.fillStyle = color;
        ctx.fill();
        ctx.stroke();
        const ink = spineTextColor(color);
        const padIn = 10 * s;
        const midY = y + th / 2;
        ctx.textBaseline = "middle";
        // 오른쪽: 저자 · 출판사(작게)
        ctx.font = `700 ${7 * s}px ${family}`;
        const meta = [book.author, book.publisher]
          .filter((v): v is string => !!v)
          .map((v) => fitText(ctx, v, 46 * s))
          .join("  ");
        const metaW = meta ? ctx.measureText(meta).width : 0;
        if (meta) {
          ctx.globalAlpha = 0.8;
          ctx.fillStyle = ink;
          ctx.textAlign = "right";
          ctx.fillText(meta, x + len - padIn, midY);
          ctx.globalAlpha = 1;
        }
        // 왼쪽: 제목
        ctx.font = `700 ${11 * s}px ${family}`;
        ctx.fillStyle = ink;
        ctx.textAlign = "left";
        ctx.fillText(fitText(ctx, book.title, len - padIn * 2 - (meta ? metaW + 8 * s : 0)), x + padIn, midY);
      });
      shelfBoard(ctx, data.theme.shelf, ox, bottom + MB * s, (innerW + PADX * 2) * s, BOARD * s);
      ctx.textAlign = "left";
    },
  };
}

/** 펼치기 — 화면 GridView처럼 표지를 삐뚤빼뚤하게(3열, 7권 이상이면 4열) */
function gridScene(data: TemplateData, books: ShelfEntry[], photos: Photos, family: string): Scene {
  const cols = books.length > 6 ? 4 : 3;
  const rows = Math.ceil(books.length / cols);
  const CELL_W = cols === 4 ? 72 : 100;
  const CELL_H = (CELL_W * 4) / 3;
  const GX = 12;
  const GY = 16;
  const PAD = 12; // 기울기 · 어긋남 여유
  return {
    width: cols * CELL_W + (cols - 1) * GX + PAD * 2,
    height: rows * CELL_H + (rows - 1) * GY + PAD * 2,
    draw(ctx, ox, oy, s) {
      ctx.lineWidth = 3;
      ctx.strokeStyle = INK;
      books.forEach((book, i) => {
        const col = i % cols;
        const row = Math.floor(i / cols);
        const w = CELL_W * s;
        const h = CELL_H * s;
        const cx = ox + (PAD + col * (CELL_W + GX)) * s + w / 2;
        const cy = oy + (PAD + row * (CELL_H + GY) + GRID_SHIFTS[i % GRID_SHIFTS.length]) * s + h / 2;
        ctx.save();
        ctx.translate(cx, cy);
        ctx.rotate((GRID_TILTS[i % GRID_TILTS.length] * Math.PI) / 180);
        const cover = photos.get(book.key);
        roundRect(ctx, -w / 2, -h / 2, w, h, 3 * s);
        if (cover) {
          ctx.save();
          ctx.clip();
          // object-cover
          const ratio = Math.max(w / cover.naturalWidth, h / cover.naturalHeight);
          const dw = cover.naturalWidth * ratio;
          const dh = cover.naturalHeight * ratio;
          ctx.drawImage(cover, -dw / 2, -dh / 2, dw, dh);
          ctx.restore();
          roundRect(ctx, -w / 2, -h / 2, w, h, 3 * s);
          ctx.stroke();
        } else {
          const color = data.theme.spines[i % data.theme.spines.length];
          ctx.fillStyle = color;
          ctx.fill();
          ctx.stroke();
          ctx.fillStyle = spineTextColor(color);
          ctx.textAlign = "center";
          ctx.textBaseline = "top";
          const fs = 11 * s;
          ctx.font = `700 ${fs}px ${family}`;
          const lines = wrapText(ctx, book.title, w - 16 * s).slice(0, 4);
          const lh = fs * 1.25;
          lines.forEach((line, li) => ctx.fillText(line, 0, -(lines.length * lh) / 2 + li * lh));
        }
        ctx.restore();
      });
      ctx.textAlign = "left";
    },
  };
}

function sceneFor(mode: ViewMode, data: TemplateData, books: ShelfEntry[], photos: Photos, family: string): Scene {
  if (mode === "세로") return stackScene(data, books, photos, family);
  if (mode === "펼치기") return gridScene(data, books, photos, family);
  return shelfScene(data, books, photos, family);
}

/** 배경 사진을 캔버스에 꽉 차게(cover) 깔고, 흰 글씨가 읽히도록 위·아래를 살짝 어둡게 한다. */
function drawBackground(ctx: CanvasRenderingContext2D, img: HTMLImageElement, height: number) {
  const scale = Math.max(W / img.naturalWidth, height / img.naturalHeight);
  const w = img.naturalWidth * scale;
  const h = img.naturalHeight * scale;
  ctx.drawImage(img, (W - w) / 2, (height - h) / 2, w, h);
  const top = ctx.createLinearGradient(0, 0, 0, height * 0.45);
  top.addColorStop(0, "rgba(0,0,0,0.45)");
  top.addColorStop(1, "rgba(0,0,0,0)");
  ctx.fillStyle = top;
  ctx.fillRect(0, 0, W, height * 0.45);
  const bottom = ctx.createLinearGradient(0, height * 0.8, 0, height);
  bottom.addColorStop(0, "rgba(0,0,0,0)");
  bottom.addColorStop(1, "rgba(0,0,0,0.35)");
  ctx.fillStyle = bottom;
  ctx.fillRect(0, height * 0.8, W, height * 0.2);
}

function draw(
  data: TemplateData,
  mode: ViewMode,
  format: ShareFormat,
  photos: Photos,
  background: HTMLImageElement | null,
): HTMLCanvasElement {
  const L = LAYOUTS[format];
  const canvas = document.createElement("canvas");
  canvas.width = W;
  canvas.height = L.height;
  const ctx = canvas.getContext("2d")!;
  ctx.fillStyle = "#FFFFFF";
  ctx.fillRect(0, 0, W, L.height);
  if (background) drawBackground(ctx, background, L.height);
  const family = fontFamily();
  // 내 사진 배경이면 글씨를 흰색으로(12/16 요청 시안)
  const textColor = background ? "#FFFFFF" : INK;

  const headingBottom = drawHeading(ctx, data, family, L, textColor);
  const books = data.books.slice(-MAX_BOOKS);
  if (books.length > 0) {
    const scene = sceneFor(mode, data, books, photos, family);
    const boxTop = headingBottom + L.gapAfterHeading;
    const boxW = W - L.padX * 2;
    const boxH = Math.max(0, L.boxBottom - boxTop);
    const s = Math.min(MAX_SCALE, boxW / scene.width, boxH / scene.height);
    const x = (W - scene.width * s) / 2;
    // 책장은 아래(선반)를 기준으로 붙이고, 펼치기는 가운데에 둔다
    const y = mode === "펼치기" ? boxTop + (boxH - scene.height * s) / 2 : L.boxBottom - scene.height * s;
    scene.draw(ctx, x, y, s);
  }

  // 하단 워터마크(안전 영역 안)
  ctx.fillStyle = background ? "#FFFFFF" : "#9A9A9A";
  ctx.font = `700 ${L.watermarkSize}px ${family}`;
  ctx.textBaseline = "alphabetic";
  ctx.textAlign = "center";
  ctx.fillText("TEXT42", W / 2, L.watermarkY);
  ctx.textAlign = "left";
  return canvas;
}

function loadImage(url: string): Promise<HTMLImageElement | null> {
  return new Promise((resolve) => {
    const img = new Image();
    // CORS를 허용하지 않는 표지는 로드 실패 → 색 상자로 대신 그린다(canvas 오염 방지)
    img.crossOrigin = "anonymous";
    img.onload = () => resolve(img);
    img.onerror = () => resolve(null);
    img.src = url;
  });
}

async function loadPhotos(mode: ViewMode, data: TemplateData, books: ShelfEntry[]): Promise<Photos> {
  let entries: (readonly [string, HTMLImageElement | null])[] = [];
  if (mode === "펼치기") {
    entries = await Promise.all(
      books.map(async (b) => {
        const url = resolveAssetUrl(b.coverImageUrl);
        return [b.key, url ? await loadImage(url) : null] as const;
      }),
    );
  } else if (data.theme.photo) {
    entries = await Promise.all(
      books.map(async (b) => [b.key, b.sideCoverUrl ? await loadSpineImage(b.sideCoverUrl) : null] as const),
    );
  }
  return new Map(entries.filter((e): e is readonly [string, HTMLImageElement] => e[1] != null));
}

/**
 * 책장 공유 이미지를 그린 canvas(웹폰트 로딩을 기다린 뒤 그림).
 * background: 사용자가 고른 배경 사진(같은 출처 blob URL로 읽은 이미지). 없으면 흰 배경.
 */
export async function renderShelfImage(
  data: TemplateData,
  mode: ViewMode,
  format: ShareFormat = "story",
  background: HTMLImageElement | null = null,
): Promise<HTMLCanvasElement> {
  if (typeof document !== "undefined" && document.fonts?.ready) await document.fonts.ready;
  const photos = await loadPhotos(mode, data, data.books.slice(-MAX_BOOKS));
  const canvas = draw(data, mode, format, photos, background);
  // 사진 때문에 canvas가 오염되면(CORS 실패) 저장·공유가 막히므로, 그때는 사진 없이 다시 그린다.
  if (photos.size > 0) {
    try {
      canvas.getContext("2d")!.getImageData(0, 0, 1, 1);
    } catch {
      return draw(data, mode, format, new Map(), background);
    }
  }
  return canvas;
}

export function canvasToFile(
  canvas: HTMLCanvasElement,
  name: string,
  type: "image/png" | "image/jpeg" = "image/png",
): Promise<File> {
  return new Promise((resolve, reject) => {
    canvas.toBlob(
      (blob) => {
        if (!blob) return reject(new Error("이미지를 만들지 못했어요."));
        resolve(new File([blob], name, { type }));
      },
      type,
      type === "image/jpeg" ? 0.9 : undefined,
    );
  });
}
