import { useCallback, useMemo, useRef, useState } from "react";
import {
  ActivityIndicator,
  BackHandler,
  Linking,
  Platform,
  StyleSheet,
  View,
} from "react-native";
import { useFocusEffect, router } from "expo-router";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { WebView, type WebViewNavigation } from "react-native-webview";
import type { ShouldStartLoadRequest } from "react-native-webview/lib/WebViewTypes";
import { apiClient, authStorage } from "@booktalk/api-client";

// 웹(Next.js) 기본 주소. 실기기에서는 localhost가 안 잡히므로 개발 PC LAN IP로 바꾼다.
// 예) EXPO_PUBLIC_WEB_BASE_URL=http://192.168.0.10:3000
const WEB_BASE_URL =
  process.env.EXPO_PUBLIC_WEB_BASE_URL ?? "http://localhost:3000";

// 예스24 상품 링크(약관상 제공)와 스토어 평가 링크(내정보 > 평가하기)는 앱 안이 아니라 외부로 연다.
// (RN의 URL 폴리필은 hostname을 지원하지 않는 버전이 있어 정규식으로 호스트를 본다)
const EXTERNAL_LINK =
  /^https?:\/\/(([a-z0-9-]+\.)*yes24\.com|apps\.apple\.com|play\.google\.com)(?=[/:?#]|$)/i;

function isExternalLink(url: string): boolean {
  return EXTERNAL_LINK.test(url);
}

// 웹 api-client가 localStorage에서 읽는 토큰 키와 동일해야 한다.
// (packages/api-client/src/index.ts의 ACCESS/REFRESH_TOKEN_KEY)
const ACCESS_KEY = "booktalk_access_token";
const REFRESH_KEY = "booktalk_refresh_token";

// 웹 하단바(data-bottom-nav)와 하단 여백(pb-24)을 숨기는 <style>을 head에 심는 스크립트.
// head가 생기는 대로(없으면 observer로 대기) 1회 삽입하고, SPA 이동에도 head에 남아 유지된다.
// 콘텐츠 로드 전/후 양쪽에서 호출해도 getElementById 가드로 중복 삽입되지 않는다.
const HIDE_WEB_NAV_SCRIPT = `
  (function () {
    try {
      var id = "bt-embedded-style";
      function inject() {
        if (document.getElementById(id)) return true;
        var head = document.head || document.getElementsByTagName("head")[0];
        if (!head) return false;
        var s = document.createElement("style");
        s.id = id;
        s.textContent =
          "nav[data-bottom-nav]{display:none !important;}" +
          ".pb-24{padding-bottom:0 !important;}";
        head.appendChild(s);
        return true;
      }
      if (!inject()) {
        var obs = new MutationObserver(function () { if (inject()) obs.disconnect(); });
        obs.observe(document.documentElement, { childList: true, subtree: true });
      }
    } catch (e) {}
  })();
  true;
`;

/**
 * 콘텐츠 로드 전에 실행할 주입 스크립트: 네이티브 JWT를 localStorage에 심어 웹 로그인 상태를 공유한다.
 * (하단바 숨김은 HIDE_WEB_NAV_SCRIPT가 로드 전/후 양쪽에서 담당)
 */
function buildInjection(): string {
  const access = JSON.stringify(authStorage.getAccessToken());
  const refresh = JSON.stringify(authStorage.getRefreshToken?.() ?? null);
  return `
    (function () {
      try {
        if (${access} != null) localStorage.setItem(${JSON.stringify(ACCESS_KEY)}, ${access});
        if (${refresh} != null) localStorage.setItem(${JSON.stringify(REFRESH_KEY)}, ${refresh});
      } catch (e) {}
    })();
    ${HIDE_WEB_NAV_SCRIPT}
  `;
}

type Props = {
  /** 웹 라우트 경로. 예) "/shelf", "/community" */
  path: string;
};

/**
 * 특정 웹 화면을 WebView로 띄우는 탭. 홈·북로그·북메이트·북박스·내정보에 재사용한다.
 * - 네이티브 JWT를 주입해 로그인 공유
 * - 웹 하단바를 숨김(네이티브 탭바가 네비게이션을 담당)
 * - 웹에서 로그아웃/만료로 /login 이동 시 네이티브 토큰도 정리하고 로그인 화면으로
 * - Android 하드웨어 뒤로가기 → WebView 히스토리 뒤로
 */
export default function WebTab({ path }: Props) {
  const insets = useSafeAreaInsets();
  const webRef = useRef<WebView>(null);
  const [loading, setLoading] = useState(true);
  const canGoBack = useRef(false);

  const source = useMemo(() => ({ uri: `${WEB_BASE_URL}${path}` }), [path]);
  const injected = useMemo(() => buildInjection(), []);

  // Android 물리 뒤로가기: WebView 내부 히스토리를 우선 소비한다.
  useFocusEffect(
    useCallback(() => {
      if (Platform.OS !== "android") return;
      const sub = BackHandler.addEventListener("hardwareBackPress", () => {
        if (canGoBack.current) {
          webRef.current?.goBack();
          return true;
        }
        return false;
      });
      return () => sub.remove();
    }, []),
  );

  function handleNavChange(nav: WebViewNavigation) {
    canGoBack.current = nav.canGoBack;
    // SPA 내부 이동(예: '/' → '/books')에서는 onLoadEnd가 호출되지 않아
    // onLoadStart로 켜둔 스피너가 그대로 남는다. 네비게이션 상태의 loading 플래그로
    // 스피너를 내려, 책 등록 등 Link 이동 화면이 스피너에 가려지지 않게 한다.
    setLoading(nav.loading);
    // 웹에서 로그아웃/세션만료로 /login으로 가면 네이티브 토큰도 비우고 로그인 화면으로.
    if (nav.url.includes("/login")) {
      apiClient.logout();
      router.replace("/login");
    }
  }

  // 같은 창 이동(iOS의 target=_blank 포함)으로 예스24에 가려 하면 막고 외부 브라우저로 연다.
  function handleShouldStartLoad(req: ShouldStartLoadRequest): boolean {
    if (isExternalLink(req.url)) {
      Linking.openURL(req.url);
      return false;
    }
    return true;
  }

  return (
    // 상태 표시줄(시계·와이파이·배터리)만큼 웹 화면을 내려 헤더와 겹치지 않게 한다.
    <View style={[styles.container, { paddingTop: insets.top }]}>
      <WebView
        ref={webRef}
        source={source}
        injectedJavaScriptBeforeContentLoaded={injected}
        injectedJavaScript={HIDE_WEB_NAV_SCRIPT}
        onNavigationStateChange={handleNavChange}
        onShouldStartLoadWithRequest={handleShouldStartLoad}
        // Android: target=_blank는 새 창 요청으로 온다
        onOpenWindow={(e) => {
          if (isExternalLink(e.nativeEvent.targetUrl)) Linking.openURL(e.nativeEvent.targetUrl);
        }}
        onLoadStart={() => setLoading(true)}
        onLoadEnd={() => setLoading(false)}
        originWhitelist={["*"]}
        sharedCookiesEnabled
        domStorageEnabled
        // 북톡 카메라(웹 getUserMedia): 앱이 이미 받은 카메라 권한을 웹 페이지에 그대로 허용(iOS 15+),
        // 미리보기 <video>가 전체화면으로 튀지 않고 화면 안에서 재생되게 한다.
        mediaCapturePermissionGrantType="grant"
        allowsInlineMediaPlayback
        mediaPlaybackRequiresUserAction={false}
        startInLoadingState
      />
      {loading ? (
        <View style={styles.loading} pointerEvents="none">
          <ActivityIndicator size="large" color="#111827" />
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: "#ffffff" }, // 상태 표시줄 영역 배경(웹 헤더와 같은 흰색)
  loading: {
    ...StyleSheet.absoluteFillObject,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: "#eef1f6",
  },
});
