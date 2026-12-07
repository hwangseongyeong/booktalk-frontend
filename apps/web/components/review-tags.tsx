"use client";

/**
 * 완독 리뷰의 '나의 감상 태그' 공용 조각.
 * - 완독 입력(records/[id]/complete)과 리뷰 수정(records/[id]/review)에서 함께 쓴다.
 */

// 감상 태그 25개(2026-11-26 회의에서 확정한 목록). 한 섹션에서 고르며 전부 emotions로 저장한다.
// 표시할 때는 emotions·moods를 합쳐 쓰므로, 예전 기록의 moods 값도 그대로 보인다.
export const EMOTIONS = [
  "감동적인", "따뜻한", "재미있는", "위로가 되는", "흥미로운",
  "유쾌한", "슬픈", "불편한", "어두운", "매혹적인",
  "신비로운", "사랑스러운", "초현실적인", "엉뚱하고 기발한", "실용적인",
  "도전적인", "역사적인", "몰입되는", "웅장한", "생각하게 하는",
  "통찰력 있는", "독창적인", "강렬한", "긴장감 있는", "미스터리한",
  "담담한", "당혹스러운", "진부한",
];
export const MOODS: string[] = [];
export const FEELINGS = [...EMOTIONS, ...MOODS];
export const MAX_FEELINGS = 3;


/** 한 섹션에서 고른 감상 태그를 저장용 emotions/moods로 분류한다. */
export function splitFeelings(feelings: string[]) {
  return {
    emotions: feelings.filter((w) => EMOTIONS.includes(w)),
    moods: feelings.filter((w) => MOODS.includes(w)),
  };
}

/** 감상 태그 토글(최대 MAX_FEELINGS). 이미 있으면 제거, 없고 한도 미만이면 추가. */
export function toggleFeeling(setter: React.Dispatch<React.SetStateAction<string[]>>) {
  return (word: string) =>
    setter((prev) => {
      if (prev.includes(word)) return prev.filter((w) => w !== word);
      if (prev.length >= MAX_FEELINGS) return prev;
      return [...prev, word];
    });
}

/**
 * 감상 태그 칩 섹션(최대 3개 다중 선택).
 * 12/01 요청: 소제목(감정·분위기) 없이 "어떤 느낌이 남았나요?!" 안내만 두고, 28개를 4열 그리드로 모두 노출.
 * 선택된 칩은 검정 대신 노란색(point).
 */
export function WordSection({
  hint,
  options,
  selected,
  onToggle,
}: {
  hint: string;
  options: string[];
  selected: string[];
  onToggle: (value: string) => void;
}) {
  const reachedMax = selected.length >= MAX_FEELINGS;

  return (
    <section className="mt-1">
      <p className="text-xs font-medium text-gray-400">
        {hint}
        <span className="ml-2">
          {selected.length}/{MAX_FEELINGS}
        </span>
      </p>
      <div className="mt-4 grid grid-cols-4 gap-2">
        {options.map((word) => {
          const active = selected.includes(word);
          const disabled = !active && reachedMax;
          return (
            <button
              key={word}
              type="button"
              onClick={() => onToggle(word)}
              disabled={disabled}
              className={`flex min-h-[36px] items-center justify-center rounded-full border px-1.5 py-1.5 text-center text-xs font-medium leading-tight break-keep transition-colors ${
                active
                  ? "border-ink bg-point text-gray-900"
                  : disabled
                    ? "cursor-not-allowed border-gray-200 bg-white text-gray-300"
                    : "border-gray-300 bg-white text-gray-700 hover:bg-gray-50"
              }`}
            >
              {word}
            </button>
          );
        })}
      </div>
    </section>
  );
}
