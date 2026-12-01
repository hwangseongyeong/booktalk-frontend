"use client";

/**
 * 북박스 '내 책장 꾸미기' 상단 문구 + 문구 바꾸기 바텀시트.
 * 디자인: 요청사항 26.12.01 — 추천 문구(기본·책장·기록) 3개 중 고르거나 직접 쓰기.
 * 이름·기간·권수는 내 기록에 맞춰 채운다. 고른 문구는 이 기기(localStorage)에 기억한다.
 */
import { useEffect, useState } from "react";

export type HeadlineChoice =
  | { mode: "preset"; preset: PresetKey }
  | { mode: "custom"; text: string };

type PresetKey = "default" | "shelf" | "record";

type HeadlineVars = { name: string; period: string; count: number };

const PRESETS: { key: PresetKey; label: string; render: (v: HeadlineVars) => string }[] = [
  { key: "default", label: "기본", render: (v) => `${v.name}님의 ${v.period}은\n${v.count}권의 책으로 채워졌어요` },
  { key: "shelf", label: "책장", render: (v) => `올해 나의 책장에\n책 ${v.count}권이 모였어요` },
  { key: "record", label: "기록", render: (v) => `${v.period}의 독서 기록,\n책 ${v.count}권과 함께했어요` },
];

const STORAGE_KEY = "bookbox_headline";
const CUSTOM_MAX = 40;
const DEFAULT_CHOICE: HeadlineChoice = { mode: "preset", preset: "default" };

export function renderHeadline(choice: HeadlineChoice, vars: HeadlineVars): string {
  if (choice.mode === "custom" && choice.text.trim()) return choice.text.trim();
  const key = choice.mode === "preset" ? choice.preset : "default";
  return (PRESETS.find((p) => p.key === key) ?? PRESETS[0]).render(vars);
}

/** 저장해 둔 문구 선택을 읽고 쓴다(저장소를 못 쓰면 기본 문구로 동작). */
export function useHeadlineChoice() {
  const [choice, setChoice] = useState<HeadlineChoice>(DEFAULT_CHOICE);

  useEffect(() => {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (raw) setChoice(JSON.parse(raw) as HeadlineChoice);
    } catch {
      /* 저장소 사용 불가 — 기본 문구 */
    }
  }, []);

  function save(next: HeadlineChoice) {
    setChoice(next);
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
    } catch {
      /* 저장 실패해도 이번 화면에는 적용 */
    }
  }

  return [choice, save] as const;
}

export function HeadlineSheet({
  initial,
  vars,
  onApply,
  onClose,
}: {
  initial: HeadlineChoice;
  vars: HeadlineVars;
  onApply: (choice: HeadlineChoice) => void;
  onClose: () => void;
}) {
  const [tab, setTab] = useState<"preset" | "custom">(initial.mode);
  const [preset, setPreset] = useState<PresetKey>(initial.mode === "preset" ? initial.preset : "default");
  const [custom, setCustom] = useState(initial.mode === "custom" ? initial.text : "");

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  const canApply = tab === "preset" || custom.trim().length > 0;

  function apply() {
    if (!canApply) return;
    onApply(tab === "preset" ? { mode: "preset", preset } : { mode: "custom", text: custom.trim() });
  }

  return (
    <div className="fixed inset-0 z-[60] flex items-end justify-center" role="dialog" aria-modal aria-label="문구 바꾸기">
      <button type="button" aria-label="닫기" onClick={onClose} className="absolute inset-0 bg-black/50" />
      <div className="relative w-full max-w-md rounded-t-[28px] bg-paper-pure px-5 pb-8 pt-3">
        <div className="mx-auto mb-4 h-1 w-10 rounded-full bg-neutral-300" />
        <div className="flex items-center justify-between">
          <h2 className="text-xl font-bold text-ink">문구 바꾸기</h2>
          <button type="button" onClick={onClose} className="text-sm font-medium text-muted">
            닫기
          </button>
        </div>
        <p className="mt-1 text-xs text-muted">내 책장에 어울리는 문구를 골라보세요.</p>

        {/* 추천 문구 / 직접 쓰기 */}
        <div className="mt-4 grid grid-cols-2 rounded-full bg-[#ECECEC] p-0.5">
          {(["preset", "custom"] as const).map((t) => (
            <button
              key={t}
              type="button"
              onClick={() => setTab(t)}
              className={`rounded-full py-2 text-xs font-bold transition-colors ${
                tab === t ? "bg-paper-pure text-ink shadow-[0_1px_3px_rgba(0,0,0,0.12)]" : "text-ink-soft"
              }`}
            >
              {t === "preset" ? "추천 문구" : "직접 쓰기"}
            </button>
          ))}
        </div>

        {tab === "preset" ? (
          <div role="radiogroup" className="mt-4 flex flex-col gap-2.5">
            {PRESETS.map((p) => {
              const active = preset === p.key;
              return (
                <button
                  key={p.key}
                  type="button"
                  role="radio"
                  aria-checked={active}
                  onClick={() => setPreset(p.key)}
                  className={`flex items-center gap-3 rounded-xl border px-4 py-3 text-left transition-colors ${
                    active ? "border-ink bg-[#FFFDE8]" : "border-neutral-200 bg-paper-pure"
                  }`}
                >
                  <span
                    className={`flex h-4 w-4 shrink-0 items-center justify-center rounded-full border ${
                      active ? "border-ink" : "border-neutral-400"
                    }`}
                  >
                    {active && <span className="h-2 w-2 rounded-full bg-ink" />}
                  </span>
                  <span>
                    <span className="block text-[10px] text-muted">{p.label}</span>
                    <span className="block whitespace-pre-line text-sm font-medium leading-snug text-ink">
                      {p.render(vars)}
                    </span>
                  </span>
                </button>
              );
            })}
          </div>
        ) : (
          <div className="mt-4">
            <textarea
              value={custom}
              onChange={(e) => setCustom(e.target.value.slice(0, CUSTOM_MAX))}
              rows={3}
              placeholder={"나만의 문구를 적어보세요\n(줄바꿈도 그대로 보여요)"}
              className="w-full resize-none rounded-xl border border-neutral-300 px-4 py-3 text-sm leading-snug text-ink outline-none placeholder:text-muted-light focus:border-neutral-500"
            />
            <p className="mt-1 text-right text-[11px] text-muted">
              {custom.length}/{CUSTOM_MAX}
            </p>
          </div>
        )}

        <p className="mt-3 text-[11px] text-muted">이름 · 연도 · 권수는 내 기록에 맞춰 표시돼요.</p>

        <button
          type="button"
          onClick={apply}
          disabled={!canApply}
          className="mt-5 w-full rounded-full border border-ink bg-point py-4 text-base font-bold text-ink disabled:opacity-40"
        >
          이 문구로 적용하기
        </button>
      </div>
    </div>
  );
}
