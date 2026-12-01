"use client";

import { useEffect, useState } from "react";
import { buildAuthorizeUrl, OAUTH_LABELS, type OAuthProviderKey } from "../../lib/oauthProviders";
import { PillButton, ScreenShell } from "../../components/ui";

const ONBOARDING_KEY = "booktalk_onboarding_done";
const PROVIDERS: OAuthProviderKey[] = ["kakao", "naver", "google"];

/**
 * 처음 방문(가입)하는 사람에게 보여주는 소개 화면.
 * 디자인: 요청사항 26.12.01 — 스플래시(로고+캐릭터) → 소개 → 기록 → 소통 → 공유 → 로그인.
 * 일러스트는 public/images/onboarding/*.png (Figma 추출).
 */
const SLIDES = [
  { img: "intro", title: null, desc: "읽는 순간을 담다!\n나의 독서기록을 담고\n함께 나누는 공간" },
  { img: "record", title: "기록", desc: "읽은 책을 정리하고\n나만의 책장을 완성해요" },
  { img: "talk", title: "소통", desc: "친구와 책을 읽고\n함께 이야기 나눠요" },
  { img: "share", title: "공유", desc: "나의 독서 기록을\n시각적으로 공유해요" },
] as const;

/** 스플래시: 상단 워드마크 + 하단에 크게 잘린 캐릭터. 잠시 뒤(또는 탭하면) 다음으로. */
function SplashScreen({ onNext }: { onNext: () => void }) {
  useEffect(() => {
    const t = setTimeout(onNext, 1800);
    return () => clearTimeout(t);
    // 스플래시는 한 번만 마운트되므로 타이머도 한 번만 건다.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return (
    <button
      type="button"
      onClick={onNext}
      className="app-shell relative flex flex-col items-center overflow-hidden bg-paper-pure"
      aria-label="시작하기"
    >
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src="/images/onboarding/wordmark.png" alt="TEXT42" className="mt-[18vh] w-44" />
      {/* 캐릭터는 화면 아래 58% 높이로 깔고, 폭이 넘치면 양옆이 잘리게 둔다(시안). */}
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        src="/images/onboarding/splash-reader.png"
        alt=""
        className="absolute bottom-0 left-1/2 h-[58vh] w-auto max-w-none -translate-x-1/2"
      />
    </button>
  );
}

function IntroSlide({ slide, onNext }: { slide: (typeof SLIDES)[number]; onNext: () => void }) {
  return (
    <ScreenShell
      className="items-center justify-center text-center"
      footer={
        <PillButton variant="point" onClick={onNext} className="mx-auto max-w-[220px]">
          다음
        </PillButton>
      }
    >
      <p className="mb-3 h-7 text-lg font-bold text-ink">{slide.title ?? ""}</p>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={`/images/onboarding/${slide.img}.png`} alt="" className="w-56 mix-blend-multiply" />
      <p className="mt-6 whitespace-pre-line text-sm font-medium leading-relaxed text-ink">
        {slide.desc}
      </p>
    </ScreenShell>
  );
}

function LoginScreen() {
  return (
    <ScreenShell
      className="items-center justify-center gap-9 text-center"
      footer={
        <>
          {PROVIDERS.map((provider) => (
            <PillButton key={provider} variant="outline" href={buildAuthorizeUrl(provider)}>
              {OAUTH_LABELS[provider]}로 로그인
            </PillButton>
          ))}
        </>
      }
    >
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        src="/images/reader-character.png"
        alt=""
        width={200}
        style={{ width: 200 }}
        className="h-auto"
      />
      <p className="text-sm font-medium leading-relaxed text-muted">
        소셜 계정으로 로그인하고
        <br />내 서재를 만들어보세요
      </p>
    </ScreenShell>
  );
}

// step: 0 = 스플래시, 1..SLIDES.length = 소개 슬라이드, 그 이후 = 로그인
const LOGIN_STEP = SLIDES.length + 1;

export default function LoginPage() {
  const [step, setStep] = useState<number | null>(null);

  useEffect(() => {
    const done = localStorage.getItem(ONBOARDING_KEY);
    setStep(done ? LOGIN_STEP : 0);
  }, []);

  function nextStep() {
    setStep((prev) => {
      const next = Math.min((prev ?? 0) + 1, LOGIN_STEP);
      if (next === LOGIN_STEP) localStorage.setItem(ONBOARDING_KEY, "1");
      return next;
    });
  }

  if (step === null) return null;
  if (step === 0) return <SplashScreen onNext={nextStep} />;
  if (step < LOGIN_STEP) return <IntroSlide slide={SLIDES[step - 1]} onNext={nextStep} />;
  return <LoginScreen />;
}
