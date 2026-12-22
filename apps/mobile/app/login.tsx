import { useEffect, useState } from "react";
import * as SecureStore from "expo-secure-store";
import { router } from "expo-router";
import {
  ActivityIndicator,
  Image,
  Pressable,
  StyleSheet,
  Text,
  View,
  useWindowDimensions,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { login as kakaoLogin } from "@react-native-kakao/user";
import { apiClient, authStorage } from "@booktalk/api-client";
import { startWebOAuthLogin, type WebOAuthProvider } from "../lib/webOAuth";

type Provider = "kakao" | WebOAuthProvider;

/**
 * 웹 apps/web/app/login/page.tsx 와 같은 흐름:
 * 처음 실행이면 스플래시(로고+캐릭터) → 소개 → 기록 → 소통 → 공유 → 로그인.
 * 한 번 끝까지 보면 이후에는 바로 로그인 화면을 보여준다(웹 localStorage 대신 SecureStore).
 */
const ONBOARDING_KEY = "booktalk_onboarding_done";

const SLIDES = [
  { img: require("../assets/onboarding/intro.png"), ratio: 840 / 792, title: null, desc: "읽는 순간을 담다!\n나의 독서기록을 담고\n함께 나누는 공간" },
  { img: require("../assets/onboarding/record.png"), ratio: 1, title: "기록", desc: "읽은 책을 정리하고\n나만의 책장을 완성해요" },
  { img: require("../assets/onboarding/talk.png"), ratio: 1, title: "소통", desc: "친구와 책을 읽고\n함께 이야기 나눠요" },
  { img: require("../assets/onboarding/share.png"), ratio: 1, title: "공유", desc: "나의 독서 기록을\n시각적으로 공유해요" },
] as const;

// step: 0 = 스플래시, 1..SLIDES.length = 소개 슬라이드, 그 이후 = 로그인
const LOGIN_STEP = SLIDES.length + 1;

export default function Login() {
  const [step, setStep] = useState<number | null>(null);

  useEffect(() => {
    SecureStore.getItemAsync(ONBOARDING_KEY)
      .then((done) => setStep(done ? LOGIN_STEP : 0))
      .catch(() => setStep(0));
  }, []);

  function nextStep() {
    setStep((prev) => {
      const next = Math.min((prev ?? 0) + 1, LOGIN_STEP);
      if (next === LOGIN_STEP) SecureStore.setItemAsync(ONBOARDING_KEY, "1").catch(() => {});
      return next;
    });
  }

  if (step === null) return <View style={styles.blank} />;
  if (step === 0) return <SplashScreen onNext={nextStep} />;
  if (step < LOGIN_STEP) return <IntroSlide slide={SLIDES[step - 1]} onNext={nextStep} />;
  return <LoginScreen />;
}

/** 스플래시: 상단 워드마크 + 하단에 크게 잘린 캐릭터. 1.8초 뒤(또는 탭하면) 다음으로. */
function SplashScreen({ onNext }: { onNext: () => void }) {
  const { height } = useWindowDimensions();

  useEffect(() => {
    const t = setTimeout(onNext, 1800);
    return () => clearTimeout(t);
    // 스플래시는 한 번만 마운트되므로 타이머도 한 번만 건다.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // 캐릭터는 화면 아래 58% 높이로 깔고, 폭이 넘치면 양옆이 잘리게 둔다(웹과 동일).
  const readerHeight = height * 0.58;
  const readerWidth = readerHeight * (478 / 537);

  return (
    <Pressable onPress={onNext} style={styles.splash} accessibilityRole="button" accessibilityLabel="시작하기">
      <Image
        source={require("../assets/onboarding/wordmark.png")}
        accessibilityLabel="TEXT42"
        style={{ marginTop: height * 0.18, width: 176, height: 176 * (220 / 380) }}
      />
      <Image
        source={require("../assets/onboarding/splash-reader.png")}
        style={[styles.splashReader, { height: readerHeight, width: readerWidth, marginLeft: -readerWidth / 2 }]}
      />
    </Pressable>
  );
}

function IntroSlide({ slide, onNext }: { slide: (typeof SLIDES)[number]; onNext: () => void }) {
  const insets = useSafeAreaInsets();
  return (
    <View style={[styles.screen, { paddingTop: insets.top + 40, paddingBottom: insets.bottom + 32 }]}>
      <View style={styles.shell}>
        <View style={styles.slideBody}>
          <Text style={styles.slideTitle}>{slide.title ?? ""}</Text>
          <Image source={slide.img} style={{ width: 224, height: 224 / slide.ratio }} />
          <Text style={styles.slideDesc}>{slide.desc}</Text>
        </View>
        <View style={styles.footer}>
          <Pressable
            onPress={onNext}
            style={({ pressed }) => [styles.pill, styles.pointPill, pressed && styles.pointPillPressed]}
          >
            <Text style={styles.pillText}>다음</Text>
          </Pressable>
        </View>
      </View>
    </View>
  );
}

function LoginScreen() {
  const [loading, setLoading] = useState<Provider | null>(null);
  const [error, setError] = useState<string | null>(null);
  const insets = useSafeAreaInsets();

  async function handleKakaoLogin() {
    setError(null);
    setLoading("kakao");
    try {
      // 1) 네이티브 카카오 로그인(카카오톡 앱 또는 카카오 계정) → 카카오 access token
      const token = await kakaoLogin();
      // 2) 카카오 토큰을 백엔드로 보내 BookTalk JWT 발급
      const pair = await apiClient.loginWithKakaoToken(token.accessToken);
      // 3) JWT 저장(SecureStore) 후 홈으로
      authStorage.setTokens(pair.accessToken, pair.refreshToken);
      router.replace("/");
    } catch (e) {
      setError(e instanceof Error ? e.message : "로그인에 실패했어요.");
    } finally {
      setLoading(null);
    }
  }

  // 네이버·구글: 시스템 브라우저로 로그인 후 웹 콜백 → 앱 딥링크로 돌아온다(lib/webOAuth.ts).
  async function handleWebLogin(provider: WebOAuthProvider) {
    setError(null);
    setLoading(provider);
    try {
      const done = await startWebOAuthLogin(provider);
      if (done) router.replace("/");
    } catch (e) {
      setError(e instanceof Error ? e.message : "로그인에 실패했어요.");
    } finally {
      setLoading(null);
    }
  }

  const buttons: { provider: Provider; label: string; onPress: () => void }[] = [
    { provider: "kakao", label: "카카오로 로그인", onPress: handleKakaoLogin },
    { provider: "naver", label: "네이버로 로그인", onPress: () => handleWebLogin("naver") },
    { provider: "google", label: "구글로 로그인", onPress: () => handleWebLogin("google") },
  ];

  // 웹 /login 의 LoginScreen(ScreenShell + outline PillButton)과 같은 구성·토큰을 쓴다.
  return (
    <View style={[styles.screen, { paddingTop: insets.top + 40, paddingBottom: insets.bottom + 32 }]}>
      <View style={styles.shell}>
        <View style={styles.body}>
          <Image source={require("../assets/reader-character.png")} style={styles.character} />
          <Text style={styles.desc}>
            소셜 계정으로 로그인하고{"\n"}내 서재를 만들어보세요
          </Text>
        </View>

        <View style={styles.footer}>
          {buttons.map(({ provider, label, onPress }) => {
            const disabled = loading != null;
            return (
              <Pressable
                key={provider}
                onPress={onPress}
                disabled={disabled}
                style={({ pressed }) => [
                  styles.pill,
                  pressed && styles.pillPressed,
                  disabled && loading !== provider && styles.pillDisabled,
                ]}
              >
                {loading === provider ? (
                  <ActivityIndicator color={INK} />
                ) : (
                  <Text style={styles.pillText}>{label}</Text>
                )}
              </Pressable>
            );
          })}
          {error ? <Text style={styles.error}>{error}</Text> : null}
        </View>
      </View>
    </View>
  );
}

// apps/web/tailwind.config.ts 디자인 토큰
const INK = "#111111";
const LINE = "#111111";
const MUTED = "#9A9A9A";
const FILL = "#F1F0EB";
const PAPER = "#FFFFFF";
const POINT = "#F7EF82";

const styles = StyleSheet.create({
  blank: { flex: 1, backgroundColor: PAPER },
  splash: { flex: 1, alignItems: "center", overflow: "hidden", backgroundColor: PAPER },
  splashReader: { position: "absolute", bottom: 0, left: "50%" },
  slideBody: { flex: 1, alignItems: "center", justifyContent: "center" },
  slideTitle: { height: 28, marginBottom: 12, fontSize: 18, lineHeight: 28, fontWeight: "700", color: INK, textAlign: "center" },
  slideDesc: { marginTop: 24, fontSize: 14, lineHeight: 22.75, fontWeight: "500", color: INK, textAlign: "center" },
  // point 변형: 노란 배경 + 얇은 검정 외곽선, mx-auto max-w-[220px]
  pointPill: { maxWidth: 220, alignSelf: "center", backgroundColor: POINT, borderColor: INK },
  pointPillPressed: { opacity: 0.9 }, // hover:brightness-95
  screen: { flex: 1, backgroundColor: PAPER, paddingHorizontal: 24 }, // px-6 pt-10 pb-8
  shell: { flex: 1, width: "100%", maxWidth: 416, alignSelf: "center" }, // max-w-app(26rem)
  body: { flex: 1, alignItems: "center", justifyContent: "center", gap: 36 }, // gap-9
  character: { width: 200, height: 200 },
  desc: { fontSize: 14, lineHeight: 22.75, fontWeight: "500", color: MUTED, textAlign: "center" },
  footer: { marginTop: 32, gap: 12 }, // mt-8 gap-3
  pill: {
    width: "100%",
    minHeight: 56, // py-4 + text-base
    paddingHorizontal: 24,
    borderRadius: 9999,
    borderWidth: 1,
    borderColor: LINE,
    backgroundColor: PAPER,
    alignItems: "center",
    justifyContent: "center",
  },
  pillPressed: { backgroundColor: FILL }, // hover:bg-fill
  pillDisabled: { opacity: 0.4 }, // disabled:opacity-40
  pillText: { fontSize: 16, lineHeight: 24, fontWeight: "700", color: INK },
  error: { marginTop: 4, color: "#dc2626", fontSize: 13, textAlign: "center" },
});
