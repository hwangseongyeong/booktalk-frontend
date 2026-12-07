/**
 * 로그인 후 돌아갈 경로를 보존한다(초대 링크 등 딥링크 대응).
 *
 * localStorage에 저장 시각과 함께 둔다. 모바일에서 카카오 로그인이 카카오톡 앱으로 넘어갔다
 * 돌아오면 다른 탭으로 열릴 수 있어 sessionStorage(탭 단위)로는 경로를 잃는다.
 * 오래된 값으로 엉뚱한 곳에 가지 않도록 TTL이 지나면 버린다.
 * 신규 가입자는 로그인 → 온보딩을 거친 뒤 온보딩 완료 시점에 꺼내 쓴다.
 */
const KEY = "booktalk.returnTo";
const TTL_MS = 30 * 60 * 1000;

export function saveReturnTo(path: string): void {
  try {
    // 로그인/콜백/온보딩 자체로는 되돌아가지 않는다.
    if (!path || path.startsWith("/login") || path.startsWith("/oauth") || path.startsWith("/onboarding")) return;
    localStorage.setItem(KEY, JSON.stringify({ path, savedAt: Date.now() }));
  } catch {
    // storage 미지원 환경 방어
  }
}

/** 저장된 복귀 경로를 꺼내고 제거한다(일회성). 만료됐거나 형식이 이상하면 null. */
export function takeReturnTo(): string | null {
  try {
    const raw = localStorage.getItem(KEY);
    if (!raw) return null;
    localStorage.removeItem(KEY);
    const { path, savedAt } = JSON.parse(raw) as { path?: unknown; savedAt?: unknown };
    if (typeof path !== "string" || !path.startsWith("/")) return null;
    if (typeof savedAt !== "number" || Date.now() - savedAt > TTL_MS) return null;
    return path;
  } catch {
    return null;
  }
}
