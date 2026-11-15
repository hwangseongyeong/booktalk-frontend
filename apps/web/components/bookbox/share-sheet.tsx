"use client";

/**
 * 북박스 공유 바텀시트 — "공유할 템플릿을 골라주세요".
 * 템플릿 카드를 좌우로 넘겨 고르고, 인스타 스토리 / 이미지 저장 / 링크 복사로 내보낸다.
 */
import { useEffect, useRef, useState } from "react";
import {
  availableTemplates,
  canvasToFile,
  renderTemplate,
  type TemplateData,
  type TemplateKind,
} from "./share-image";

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

export function ShareSheet({
  data,
  initial = "shelf",
  onClose,
}: {
  data: TemplateData;
  /** 처음 보여줄 템플릿(책장 탭 → 나의 책장) */
  initial?: TemplateKind;
  onClose: () => void;
}) {
  const kinds = availableTemplates(data);
  const [previews, setPreviews] = useState<Partial<Record<TemplateKind, string>>>({});
  const [index, setIndex] = useState(Math.max(0, kinds.indexOf(initial)));
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);
  const scroller = useRef<HTMLDivElement>(null);

  // 템플릿 미리보기 생성
  useEffect(() => {
    let cancelled = false;
    (async () => {
      for (const kind of kinds) {
        const canvas = await renderTemplate(kind, data);
        if (cancelled) return;
        setPreviews((p) => ({ ...p, [kind]: canvas.toDataURL("image/png") }));
      }
    })();
    return () => {
      cancelled = true;
    };
    // data는 시트가 열릴 때 한 번 고정된다
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // 처음 템플릿 위치로 스크롤
  useEffect(() => {
    const el = scroller.current;
    if (el && index > 0) el.scrollLeft = index * el.clientWidth;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // ESC로 닫기
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  function flash(text: string) {
    setMsg(text);
    setTimeout(() => setMsg(null), 2200);
  }

  async function currentFile() {
    const kind = kinds[index];
    const canvas = await renderTemplate(kind, data);
    return canvasToFile(canvas, `text42-${kind}.png`);
  }

  async function handleInstagram() {
    setBusy(true);
    try {
      const file = await currentFile();
      if (navigator.canShare?.({ files: [file] })) {
        // 모바일 공유 시트에서 인스타그램 → 스토리를 고를 수 있다
        await navigator.share({ files: [file], title: "북박스" });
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

  async function handleSave() {
    setBusy(true);
    try {
      downloadFile(await currentFile());
      flash("이미지를 저장했어요.");
    } catch {
      flash("이미지를 저장하지 못했어요.");
    } finally {
      setBusy(false);
    }
  }

  async function handleCopyLink() {
    try {
      await navigator.clipboard.writeText(window.location.href);
      flash("링크를 복사했어요.");
    } catch {
      flash("링크를 복사하지 못했어요.");
    }
  }

  const actions = [
    { label: "인스타 스토리", icon: <InstagramIcon />, onClick: handleInstagram, primary: true },
    { label: "이미지 저장", icon: <DownloadIcon />, onClick: handleSave, primary: false },
    { label: "링크 복사", icon: <LinkIcon />, onClick: handleCopyLink, primary: false },
  ];

  return (
    <div className="fixed inset-0 z-[60] flex items-end justify-center" role="dialog" aria-modal aria-label="공유할 템플릿 고르기">
      <button type="button" aria-label="닫기" onClick={onClose} className="absolute inset-0 bg-black/60" />
      <div className="relative w-full max-w-md rounded-t-[28px] bg-paper-pure pb-8 pt-7">
        <div className="flex items-center justify-between px-6">
          <h2 className="text-lg font-bold text-ink">공유할 템플릿을 골라주세요</h2>
          <button type="button" onClick={onClose} aria-label="닫기" className="text-ink">
            <CloseIcon />
          </button>
        </div>

        {/* 템플릿 캐러셀 */}
        <div
          ref={scroller}
          onScroll={(e) => {
            const el = e.currentTarget;
            setIndex(Math.round(el.scrollLeft / el.clientWidth));
          }}
          className="mt-6 flex snap-x snap-mandatory overflow-x-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
        >
          {kinds.map((kind) => (
            <div key={kind} className="flex w-full shrink-0 snap-center justify-center">
              <div className="aspect-[9/16] w-[180px] overflow-hidden rounded-[12px] border border-ink bg-paper-pure">
                {previews[kind] ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={previews[kind]} alt="" className="h-full w-full object-cover" />
                ) : (
                  <div className="h-full w-full animate-pulse bg-fill" />
                )}
              </div>
            </div>
          ))}
        </div>

        {/* 페이지 점 */}
        {kinds.length > 1 && (
          <div className="mt-4 flex justify-center gap-1.5">
            {kinds.map((kind, i) => (
              <span key={kind} className={`h-1.5 rounded-full ${i === index ? "w-5 bg-ink" : "w-1.5 bg-fill-strong"}`} />
            ))}
          </div>
        )}

        <div className="mt-6 flex justify-center gap-8">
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

        {msg && <p className="mt-4 text-center text-xs font-medium text-emerald-600">{msg}</p>}
      </div>
    </div>
  );
}
