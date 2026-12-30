import type { ReportReason } from "@booktalk/api-client";

/** 신고 사유(백엔드 ReportReason과 같은 값). 신고 시트와 어드민 목록에서 함께 쓴다. */
export const REPORT_REASONS: { value: ReportReason; label: string }[] = [
  { value: "ABUSE", label: "욕설 · 비방 · 괴롭힘" },
  { value: "SEXUAL", label: "음란하거나 선정적인 내용" },
  { value: "SPAM", label: "광고 · 도배" },
  { value: "PRIVACY", label: "개인정보 노출" },
  { value: "COPYRIGHT", label: "저작권 침해" },
  { value: "OTHER", label: "기타" },
];

export function reportReasonLabel(value: ReportReason): string {
  return REPORT_REASONS.find((r) => r.value === value)?.label ?? value;
}
