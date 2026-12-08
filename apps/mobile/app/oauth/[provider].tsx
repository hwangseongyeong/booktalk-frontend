import { useEffect, useState } from "react";
import { router, useLocalSearchParams } from "expo-router";
import { ActivityIndicator, StyleSheet, Text, TouchableOpacity, View } from "react-native";
import { completeWebOAuth, type WebOAuthProvider } from "../../lib/webOAuth";

/**
 * 네이버·구글 로그인 후 웹이 보내는 딥링크(booktalk://oauth/<provider>?code&state)를 받는 화면.
 * Android는 이 딥링크로 들어온다(iOS는 로그인 화면이 openAuthSessionAsync 결과로 처리).
 * 로그인 화면과 동시에 처리해도 completeWebOAuth가 같은 code를 한 번만 보낸다.
 */
export default function OAuthReturnScreen() {
  const { provider, code, state, error } = useLocalSearchParams<{
    provider: string;
    code?: string;
    state?: string;
    error?: string;
  }>();
  const [message, setMessage] = useState<string | null>(null);

  useEffect(() => {
    if (provider !== "naver" && provider !== "google") {
      setMessage("지원하지 않는 로그인 방식이에요.");
      return;
    }
    completeWebOAuth(provider as WebOAuthProvider, { code, state, error })
      .then(() => router.replace("/"))
      .catch((e) => setMessage(e instanceof Error ? e.message : "로그인에 실패했어요."));
    // 최초 1회만 처리
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return (
    <View style={styles.container}>
      {message ? (
        <>
          <Text style={styles.error}>{message}</Text>
          <TouchableOpacity onPress={() => router.replace("/login")}>
            <Text style={styles.link}>다시 로그인하기</Text>
          </TouchableOpacity>
        </>
      ) : (
        <ActivityIndicator size="large" color="#111827" />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: "#eef1f6",
    padding: 24,
    gap: 16,
  },
  error: { color: "#dc2626", fontSize: 14, textAlign: "center" },
  link: { fontSize: 14, color: "#111827", textDecorationLine: "underline" },
});
