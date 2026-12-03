"use client";

import { useEffect, useState } from "react";

/**
 * 모바일 앱(react-native-webview) 안에서 열렸는지.
 * 앱에서는 웹 하단바를 숨기고 네이티브 탭바를 쓰므로, 하단 고정 요소 위치를 달리 잡을 때 쓴다.
 * react-native-webview가 window.ReactNativeWebView를 심어 주는 것으로 판별한다.
 */
export function useIsEmbeddedApp(): boolean {
  const [embedded, setEmbedded] = useState(false);
  useEffect(() => {
    setEmbedded(typeof window !== "undefined" && "ReactNativeWebView" in window);
  }, []);
  return embedded;
}
