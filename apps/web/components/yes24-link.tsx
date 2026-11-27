/**
 * 예스24 Open API 이용약관 제6조 ③-4: 예스24 도서 정보를 보여주는 화면에
 * 출처(예스24)를 표기하고, 해당 도서의 예스24 상품 상세페이지 링크를 제공해야 한다.
 * 링크가 없는 책(카카오 검색으로 등록 등)은 아무것도 그리지 않는다.
 *
 * 앱(WebView)에서는 yes24.com 링크를 외부 브라우저로 연다(apps/mobile WebTab).
 */
export function Yes24Link({ url, className = "" }: { url: string | null | undefined; className?: string }) {
  if (!url) return null;
  return (
    <a
      href={url}
      target="_blank"
      rel="noopener noreferrer"
      onClick={(e) => e.stopPropagation()}
      className={`inline-flex items-center text-xs font-medium text-muted underline-offset-2 hover:text-ink hover:underline ${className}`}
    >
      예스24에서 보기 ›
    </a>
  );
}

/** 도서 정보 출처 문구 */
export const YES24_CREDIT = "도서 정보 제공: 예스24";
