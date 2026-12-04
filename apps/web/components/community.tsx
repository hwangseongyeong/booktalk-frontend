"use client";

/**
 * 북메이트(독서 모임) 화면 공용 조각.
 * - ReadingModeBadge: 함께 읽기(화이트·검정 테두리) / 각자 읽기(노랑) 알약 배지
 * - MeetingCover: 책 표지. 표지 URL이 없으면 primaryColor + 제목 폴백
 */
import { resolveAssetUrl, type ReadingMode } from "@booktalk/api-client";
import { READING_MODE_LABEL } from "../lib/meetings";

const MODE_BADGE: Record<ReadingMode, string> = {
  TOGETHER: "border border-ink bg-white text-ink", // 12/01 요청: 화이트 + 검정 테두리
  SOLO: "border border-ink bg-point text-ink", // 노랑은 홈과 같은 point 토큰으로 통일
};

export function ReadingModeBadge({
  mode,
  className = "",
}: {
  mode: ReadingMode;
  className?: string;
}) {
  return (
    <span
      className={`inline-flex items-center rounded-full px-2.5 py-1 text-xs font-bold ${MODE_BADGE[mode]} ${className}`}
    >
      {READING_MODE_LABEL[mode]}
    </span>
  );
}

export function MeetingCover({
  title,
  coverImageUrl,
  primaryColor,
  className = "h-16 w-12",
}: {
  title: string;
  coverImageUrl: string | null;
  primaryColor?: string | null;
  className?: string;
}) {
  const box = `${className} shrink-0 overflow-hidden rounded-md`;
  // 표지가 없어 책등(상대 경로 /api/v1/...)이 넘어온 경우 API origin을 붙여 절대 URL로.
  const src = resolveAssetUrl(coverImageUrl);

  if (src) {
    return (
      // eslint-disable-next-line @next/next/no-img-element
      <img src={src} alt={title} className={`${box} object-cover`} />
    );
  }
  return (
    <div
      className={`${box} flex items-center justify-center p-1.5 text-center`}
      style={{ backgroundColor: primaryColor ?? "#8B5E3C" }}
    >
      <span className="line-clamp-3 text-[10px] font-bold leading-tight text-white">{title}</span>
    </div>
  );
}
