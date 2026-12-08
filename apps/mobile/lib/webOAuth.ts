import * as WebBrowser from "expo-web-browser";
import { apiClient, authStorage } from "@booktalk/api-client";

/**
 * 네이버·구글 로그인(시스템 브라우저 + 웹 콜백 경유).
 *
 * 흐름:
 * 1) 시스템 브라우저(iOS ASWebAuthenticationSession / Android Custom Tab)로 제공자 인가 화면을 연다.
 *    구글은 앱 내 WebView 로그인을 막으므로(disallowed_useragent) WebView가 아니라 시스템 브라우저를 쓴다.
 * 2) redirect_uri는 웹 콜백(https://text42.app/oauth/callback/<provider>) — 콘솔에 등록된 주소를 웹과 공유.
 *    state 앞에 "app_"을 붙이면 웹 미들웨어(apps/web/middleware.ts)가 booktalk://oauth/<provider>?code&state 로 302.
 * 3) 앱이 그 code를 백엔드(/auth/<provider>/login)에 보내 JWT를 받는다.
 *    백엔드 토큰 교환의 redirect_uri는 인가 때와 같아야 하므로 웹 콜백 주소를 그대로 넘긴다.
 *
 * iOS는 openAuthSessionAsync 결과로 URL을 받고, Android는 같은 URL이 딥링크로도 들어와
 * expo-router가 app/oauth/[provider].tsx를 띄운다. 양쪽에서 불려도 code 기준으로 한 번만 처리한다.
 */

export type WebOAuthProvider = "naver" | "google";

const WEB_BASE_URL = process.env.EXPO_PUBLIC_WEB_BASE_URL ?? "http://localhost:3000";
const APP_RETURN_URL = "booktalk://oauth";
const APP_STATE_PREFIX = "app_";

let pendingState: string | null = null;
const inFlight = new Map<string, Promise<void>>();

function redirectUriFor(provider: WebOAuthProvider) {
  return `${WEB_BASE_URL}/oauth/callback/${provider}`;
}

function randomState() {
  return `${APP_STATE_PREFIX}${Math.random().toString(36).slice(2)}${Date.now().toString(36)}`;
}

function authorizeUrl(provider: WebOAuthProvider, state: string): string {
  if (provider === "naver") {
    const params = new URLSearchParams({
      client_id: process.env.EXPO_PUBLIC_NAVER_CLIENT_ID ?? "",
      redirect_uri: redirectUriFor(provider),
      response_type: "code",
      state,
    });
    return `https://nid.naver.com/oauth2.0/authorize?${params.toString()}`;
  }
  const params = new URLSearchParams({
    client_id: process.env.EXPO_PUBLIC_GOOGLE_CLIENT_ID ?? "",
    redirect_uri: redirectUriFor(provider),
    response_type: "code",
    scope: "openid email profile",
    state,
    prompt: "select_account",
  });
  return `https://accounts.google.com/o/oauth2/v2/auth?${params.toString()}`;
}

export type OAuthReturnParams = { code?: string; state?: string; error?: string };

/** booktalk://oauth/<provider>?code=..&state=.. 를 해석한다. (RN URL 폴리필은 커스텀 스킴 처리가 불안정해 직접 파싱) */
export function parseReturnUrl(
  url: string,
): { provider: WebOAuthProvider; params: OAuthReturnParams } | null {
  const m = url.match(/oauth\/(naver|google)\/?\?(.*)$/);
  if (!m) return null;
  const q = new URLSearchParams(m[2].split("#")[0]);
  return {
    provider: m[1] as WebOAuthProvider,
    params: {
      code: q.get("code") ?? undefined,
      state: q.get("state") ?? undefined,
      error: q.get("error") ?? undefined,
    },
  };
}

/** 돌아온 code로 백엔드 로그인 후 토큰을 저장한다. 같은 code는 한 번만 처리한다. */
export function completeWebOAuth(
  provider: WebOAuthProvider,
  { code, state, error }: OAuthReturnParams,
): Promise<void> {
  if (error) return Promise.reject(new Error("로그인이 취소되었어요."));
  if (!code) return Promise.reject(new Error("인증 코드가 없어요. 다시 로그인해주세요."));

  const existing = inFlight.get(code);
  if (existing) return existing;

  const task = (async () => {
    if (!state || state !== pendingState) {
      throw new Error("로그인 요청이 유효하지 않아요. 다시 시도해주세요.");
    }
    pendingState = null;
    const pair = await apiClient.loginWithOAuth(provider, {
      code,
      redirectUri: redirectUriFor(provider),
      state,
    });
    authStorage.setTokens(pair.accessToken, pair.refreshToken);
  })();
  inFlight.set(code, task);
  return task;
}

/**
 * 로그인 시작. 로그인까지 끝나면 true, 사용자가 닫으면 false.
 * (Android에서 결과가 dismiss로 와도 딥링크 화면이 로그인을 마무리할 수 있다)
 */
export async function startWebOAuthLogin(provider: WebOAuthProvider): Promise<boolean> {
  const state = randomState();
  pendingState = state;
  const result = await WebBrowser.openAuthSessionAsync(authorizeUrl(provider, state), APP_RETURN_URL);
  if (result.type !== "success") return false;

  const parsed = parseReturnUrl(result.url);
  if (!parsed) throw new Error("로그인 응답을 읽지 못했어요. 다시 시도해주세요.");
  await completeWebOAuth(parsed.provider, parsed.params);
  return true;
}
