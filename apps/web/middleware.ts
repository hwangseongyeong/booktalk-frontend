import { NextResponse, type NextRequest } from "next/server";

/**
 * 모바일 앱(apps/mobile)에서 시작한 소셜 로그인(네이버·구글)을 앱으로 되돌려 보낸다.
 *
 * 앱은 시스템 브라우저로 제공자 인가 화면을 열면서 redirect_uri를 웹 콜백
 * (https://text42.app/oauth/callback/<provider>)으로 두고, state 앞에 "app_"을 붙인다.
 * 콘솔에 등록된 콜백 주소를 웹과 같이 쓰기 위해서다.
 * 이 요청이 오면 웹 화면을 그리지 않고 쿼리(code·state·error)를 그대로 붙여
 * 앱 스킴(booktalk://oauth/<provider>)으로 302 이동시킨다.
 * JS(location.replace)로 앱 스킴을 열면 안드로이드 크롬이 사용자 동작 없는 외부 이동으로 막을 수 있어
 * 서버 리다이렉트로 처리한다. 토큰 교환은 앱이 백엔드에 직접 요청한다.
 */
const APP_SCHEME = "booktalk";
const APP_STATE_PREFIX = "app_";

export function middleware(req: NextRequest) {
  const state = req.nextUrl.searchParams.get("state");
  if (!state?.startsWith(APP_STATE_PREFIX)) return NextResponse.next();

  const provider = req.nextUrl.pathname.split("/").pop();
  const target = `${APP_SCHEME}://oauth/${provider}?${req.nextUrl.searchParams.toString()}`;
  return new NextResponse(null, { status: 302, headers: { Location: target } });
}

export const config = {
  matcher: "/oauth/callback/:path*",
};
