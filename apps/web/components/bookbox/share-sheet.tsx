"use client";

/**
 * 북박스 책장 공유 바텀시트.
 * 쌓기 방식(가로 쌓기 · 세로 쌓기 · 펼치기)을 고르면 미리보기 · 공유 이미지에 그대로 반영되고,
 * 인스타 스토리 / 카카오톡 / 이미지 저장 / 링크 복사로 내보낸다.
 * 리딩 데이터는 나만 보는 화면이라 공유 대상이 아니다(12/03 회의: 공유는 책장만).
 */
import { useEffect, useRef, useState, type ChangeEvent } from "react";
import { apiClient, resolveAssetUrl } from "@booktalk/api-client";
import { isKakaoShareConfigured, shareBookshelfToKakao } from "../../lib/kakao";
import type { ViewMode } from "./shelf";
import { canvasToFile, renderShelfImage, type TemplateData } from "./share-image";

function InstagramIcon() {
  return (
    <svg width={22} height={22} viewBox="0 0 24 24" fill="none" aria-hidden>
      <rect x="3.5" y="3.5" width="17" height="17" rx="5" stroke="currentColor" strokeWidth={1.8} />
      <circle cx="12" cy="12" r="4" stroke="currentColor" strokeWidth={1.8} />
      <circle cx="17" cy="7" r="1.1" fill="currentColor" />
    </svg>
  );
}
function DownloadIcon() {
  return (
    <svg width={22} height={22} viewBox="0 0 24 24" fill="none" aria-hidden>
      <g stroke="currentColor" strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round">
        <path d="M12 4 V15" />
        <path d="M7.5 10.5 L12 15 L16.5 10.5" />
        <path d="M5 19.5 H19" />
      </g>
    </svg>
  );
}
function LinkIcon() {
  return (
    <svg width={22} height={22} viewBox="0 0 24 24" fill="none" aria-hidden>
      <g stroke="currentColor" strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round">
        <path d="M10 14 a4 4 0 0 0 5.66 0 l3 -3 a4 4 0 0 0 -5.66 -5.66 l-1 1" />
        <path d="M14 10 a4 4 0 0 0 -5.66 0 l-3 3 a4 4 0 0 0 5.66 5.66 l1 -1" />
      </g>
    </svg>
  );
}
function KakaoIcon() {
  return (
    <svg width={22} height={22} viewBox="0 0 24 24" aria-hidden>
      <path
        fill="currentColor"
        d="M12 4C7.03 4 3 7.13 3 10.98c0 2.48 1.67 4.65 4.18 5.89l-.85 3.12c-.08.29.25.52.5.35l3.72-2.47c.47.05.95.08 1.45.08 4.97 0 9-3.13 9-6.97S16.97 4 12 4Z"
      />
    </svg>
  );
}
function PhotoIcon() {
  return (
    <svg width={16} height={16} viewBox="0 0 24 24" fill="none" aria-hidden>
      <g stroke="currentColor" strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round">
        <rect x="3.5" y="4.5" width="17" height="15" rx="2.5" />
        <circle cx="9" cy="10" r="1.6" />
        <path d="M4 17 L9.5 12.5 L13 15.5 L16 13 L20 16.5" />
      </g>
    </svg>
  );
}

/** 고른 사진 파일을 이미지로 읽는다(blob URL이라 canvas가 오염되지 않는다). */
function fileToImage(file: File): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      URL.revokeObjectURL(url);
      resolve(img);
    };
    img.onerror = () => {
      URL.revokeObjectURL(url);
      reject(new Error("사진을 불러오지 못했어요."));
    };
    img.src = url;
  });
}

type Background = "기본" | "내 사진";

function CloseIcon() {
  return (
    <svg width={24} height={24} viewBox="0 0 24 24" fill="none" aria-hidden>
      <path d="M6 6 L18 18 M18 6 L6 18" stroke="currentColor" strokeWidth={2} strokeLinecap="round" />
    </svg>
  );
}

function downloadFile(file: File) {
  const url = URL.createObjectURL(file);
  const a = document.createElement("a");
  a.href = url;
  a.download = file.name;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

const MODES: { value: ViewMode; label: string }[] = [
  { value: "가로", label: "가로쌓기" },
  { value: "세로", label: "세로쌓기" },
  { value: "펼치기", label: "펼치기" },
];

export function ShareSheet({
  data,
  initialMode = "가로",
  onClose,
}: {
  data: TemplateData;
  /** 처음 고를 쌓기 방식(책장 화면에서 보던 방식) */
  initialMode?: ViewMode;
  onClose: () => void;
}) {
  const [mode, setMode] = useState<ViewMode>(initialMode);
  // 배경(12/16 요청): 기본(흰색) / 내 사진. 사진을 바꿀 때마다 photoVersion을 올려 미리보기·카카오 캐시를 새로 만든다.
  const [background, setBackground] = useState<Background>("기본");
  const [photo, setPhoto] = useState<HTMLImageElement | null>(null);
  const [photoVersion, setPhotoVersion] = useState(0);
  const fileInput = useRef<HTMLInputElement>(null);
  const bgImage = background === "내 사진" ? photo : null;
  const cacheKey = `${mode}:${bgImage ? photoVersion : "basic"}`;
  const [previews, setPreviews] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ text: string; error?: boolean } | null>(null);
  // 카카오 공유용으로 올린 이미지 주소(같은 방식은 다시 올리지 않는다)
  const kakaoUrls = useRef<Record<string, string>>({});
  const msgTimer = useRef<ReturnType<typeof setTimeout>>();

  // 고른 쌓기 방식의 미리보기 생성(한 번 만든 건 기억)
  useEffect(() => {
    if (previews[cacheKey]) return;
    let cancelled = false;
    renderShelfImage(data, mode, "story", bgImage)
      .then((canvas) => {
        if (!cancelled) setPreviews((p) => ({ ...p, [cacheKey]: canvas.toDataURL("image/png") }));
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
    // data는 시트가 열릴 때 한 번 고정된다. bgImage는 cacheKey(photoVersion)로 바뀜을 안다.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [cacheKey]);

  async function handlePhotoPicked(e: ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    e.target.value = ""; // 같은 사진을 다시 골라도 change가 나도록
    if (!file) return;
    try {
      const img = await fileToImage(file);
      setPhoto(img);
      setPhotoVersion((v) => v + 1);
      setBackground("내 사진");
    } catch (err) {
      flash(err instanceof Error ? err.message : "사진을 불러오지 못했어요.", true);
    }
  }

  function chooseBackground(next: Background) {
    // 아직 고른 사진이 없으면 사진부터 고르게 한다
    if (next === "내 사진" && !photo) {
      fileInput.current?.click();
      return;
    }
    setBackground(next);
  }

  // ESC로 닫기
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  useEffect(() => () => clearTimeout(msgTimer.current), []);

  function flash(text: string, error = false) {
    clearTimeout(msgTimer.current);
    setMsg({ text, error });
    msgTimer.current = setTimeout(() => setMsg(null), 2400);
  }

  async function storyFile() {
    const canvas = await renderShelfImage(data, mode, "story", bgImage);
    return canvasToFile(canvas, `text42-bookshelf.png`);
  }

  async function handleInstagram() {
    setBusy(true);
    try {
      const file = await storyFile();
      if (navigator.canShare?.({ files: [file] })) {
        // 모바일 공유 시트에서 인스타그램 → 스토리를 고를 수 있다
        await navigator.share({ files: [file], title: "나의 책장" });
      } else {
        downloadFile(file);
        flash("이미지를 저장했어요. 인스타그램 스토리에 올려주세요.");
      }
    } catch {
      /* 사용자가 공유를 취소한 경우 등 */
    } finally {
      setBusy(false);
    }
  }

  async function handleKakao() {
    setBusy(true);
    try {
      // 카카오 카드는 세로로 긴 이미지를 잘라 보여 주므로 정사각형으로 따로 그려 올린다.
      let imageUrl: string | undefined = kakaoUrls.current[cacheKey];
      if (!imageUrl) {
        const canvas = await renderShelfImage(data, mode, "square", bgImage);
        const file = await canvasToFile(canvas, "text42-bookshelf.jpg", "image/jpeg");
        const { url } = await apiClient.uploadImage(file);
        imageUrl = resolveAssetUrl(url) ?? undefined;
        if (!imageUrl) throw new Error("이미지를 올리지 못했어요.");
        kakaoUrls.current[cacheKey] = imageUrl;
      }
      await shareBookshelfToKakao({
        imageUrl,
        title: `${data.nickname}님의 책장`,
        description: `${data.periodLabel} · 책 ${data.books.length}권`,
        url: "https://text42.app",
      });
    } catch (e) {
      flash(e instanceof Error && e.message ? e.message : "카카오톡으로 공유하지 못했어요.", true);
    } finally {
      setBusy(false);
    }
  }

  async function handleSave() {
    setBusy(true);
    try {
      downloadFile(await storyFile());
      flash("이미지를 저장했어요.");
    } catch {
      flash("이미지를 저장하지 못했어요.", true);
    } finally {
      setBusy(false);
    }
  }

  async function handleCopyLink() {
    try {
      await navigator.clipboard.writeText(window.location.href);
      flash("링크를 복사했어요.");
    } catch {
      flash("링크를 복사하지 못했어요.", true);
    }
  }

  const actions = [
    { label: "인스타 스토리", icon: <InstagramIcon />, onClick: handleInstagram, primary: true },
    ...(isKakaoShareConfigured()
      ? [{ label: "카카오톡", icon: <KakaoIcon />, onClick: handleKakao, primary: false }]
      : []),
    { label: "이미지 저장", icon: <DownloadIcon />, onClick: handleSave, primary: false },
    { label: "링크 복사", icon: <LinkIcon />, onClick: handleCopyLink, primary: false },
  ];

  return (
    <div className="fixed inset-0 z-[60] flex items-end justify-center" role="dialog" aria-modal aria-label="책장 공유하기">
      <button type="button" aria-label="닫기" onClick={onClose} className="absolute inset-0 bg-black/60" />
      <div className="relative w-full max-w-md rounded-t-[28px] bg-paper-pure pb-8 pt-7">
        <div className="flex items-center justify-between px-6">
          <h2 className="text-lg font-bold text-ink">책장 공유하기</h2>
          <button type="button" onClick={onClose} aria-label="닫기" className="text-ink">
            <CloseIcon />
          </button>
        </div>

        {/* 쌓기 방식 고르기 — 고른 방식이 공유 이미지에 그대로 들어간다 */}
        <div className="mt-4 flex justify-center">
          <div role="radiogroup" aria-label="쌓기 방식" className="inline-flex rounded-full bg-[#ECECEC] p-0.5">
            {MODES.map((o) => {
              const active = o.value === mode;
              return (
                <button
                  key={o.value}
                  type="button"
                  role="radio"
                  aria-checked={active}
                  onClick={() => setMode(o.value)}
                  className={`rounded-full px-3 py-1.5 text-[11px] font-bold transition-colors ${
                    active ? "bg-paper-pure text-ink shadow-[0_1px_3px_rgba(0,0,0,0.12)]" : "text-ink-soft"
                  }`}
                >
                  {o.label}
                </button>
              );
            })}
          </div>
        </div>

        {/* 미리보기 */}
        <div className="mt-5 flex justify-center">
          <div className="aspect-[9/16] w-[180px] overflow-hidden rounded-[12px] border border-ink bg-paper-pure">
            {previews[cacheKey] ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={previews[cacheKey]} alt="공유 이미지 미리보기" className="h-full w-full object-cover" />
            ) : (
              <div className="h-full w-full animate-pulse bg-fill" />
            )}
          </div>
        </div>

        {/* 배경: 기본 / 내 사진 + 사진 변경 */}
        <div className="mt-5 flex items-center justify-between gap-3 px-6">
          <div className="flex items-center gap-3">
            <span className="text-sm font-bold text-ink">배경</span>
            <div role="radiogroup" aria-label="배경" className="inline-flex rounded-full bg-[#ECECEC] p-0.5">
              {(["기본", "내 사진"] as const).map((b) => {
                const active = b === background;
                return (
                  <button
                    key={b}
                    type="button"
                    role="radio"
                    aria-checked={active}
                    onClick={() => chooseBackground(b)}
                    className={`rounded-full px-3 py-1.5 text-xs font-bold transition-colors ${
                      active ? "bg-paper-pure text-ink shadow-[0_1px_3px_rgba(0,0,0,0.12)]" : "text-ink-soft"
                    }`}
                  >
                    {b}
                  </button>
                );
              })}
            </div>
          </div>
          {background === "내 사진" && (
            <button
              type="button"
              onClick={() => fileInput.current?.click()}
              className="flex items-center gap-1.5 rounded-full border border-neutral-300 px-3 py-1.5 text-xs font-bold text-ink"
            >
              <PhotoIcon />
              사진 변경
            </button>
          )}
          <input ref={fileInput} type="file" accept="image/*" hidden onChange={handlePhotoPicked} />
        </div>

        <div className="mt-6 flex justify-center gap-6">
          {actions.map((a) => (
            <button
              key={a.label}
              type="button"
              onClick={a.onClick}
              disabled={busy}
              className="flex flex-col items-center gap-1.5 disabled:opacity-50"
            >
              <span
                className={`flex h-12 w-12 items-center justify-center rounded-full border border-ink text-ink ${
                  a.primary ? "bg-point" : "bg-paper-pure"
                }`}
              >
                {a.icon}
              </span>
              <span className="text-[11px] font-medium text-ink-soft">{a.label}</span>
            </button>
          ))}
        </div>

        {msg && (
          <p className={`mt-4 px-6 text-center text-xs font-medium ${msg.error ? "text-red-500" : "text-emerald-600"}`}>
            {msg.text}
          </p>
        )}
      </div>
    </div>
  );
}
