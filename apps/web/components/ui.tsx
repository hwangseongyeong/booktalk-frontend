"use client";

/**
 * BookTalk 공용 UI 프리미티브.
 * 피그마 디자인 시스템(화이트/블랙 + 미색, 볼드 서체, 알약 버튼, 굵은 라인)을 코드로 고정한다.
 * 화면별 컴포넌트를 만들기 전에 여기 있는 것부터 재사용한다.
 */
import Link from "next/link";
import type { ComponentPropsWithoutRef, ReactNode } from "react";

/* ------------------------------------------------------------------ */
/*  ScreenShell — 모바일 화면 공통 셸                                   */
/* ------------------------------------------------------------------ */
export function ScreenShell({
  children,
  footer,
  className = "",
}: {
  children: ReactNode;
  /** 화면 하단에 고정되는 액션 영역(주로 PillButton) */
  footer?: ReactNode;
  className?: string;
}) {
  return (
    <div className="app-shell flex flex-col px-6 pb-8 pt-10">
      <div className={`flex flex-1 flex-col ${className}`}>{children}</div>
      {footer ? <div className="mt-8 flex flex-col gap-3">{footer}</div> : null}
    </div>
  );
}

/* ------------------------------------------------------------------ */
/*  PillButton — 알약 버튼 (버튼 / 링크 겸용)                            */
/* ------------------------------------------------------------------ */
type PillVariant = "primary" | "point" | "outline" | "ghost";
type PillSize = "md" | "sm";

const PILL_BASE =
  "inline-flex items-center justify-center rounded-full font-bold transition-colors disabled:opacity-40 disabled:pointer-events-none";

const PILL_SIZE: Record<PillSize, string> = {
  md: "px-6 py-4 text-base",
  sm: "px-4 py-2 text-sm",
};

const PILL_VARIANT: Record<PillVariant, string> = {
  /** 주 버튼은 회색(11/26 회의: 검정 버튼 → 회색 통일) */
  primary: "bg-neutral-200 text-ink hover:bg-neutral-300",
  /** 노란 포인트 버튼 + 얇은 검정 외곽선 (12/01 요청: 온보딩 다음·시작하기) */
  point: "border border-ink bg-point text-ink hover:brightness-95",
  /** 외곽선 버튼은 얇은 1px 선(12/1 요청 2: 로그인 버튼 외곽선 얇게) */
  outline: "border border-line text-ink hover:bg-fill",
  ghost: "text-ink hover:bg-fill",
};

export function pillClasses(
  variant: PillVariant = "primary",
  { size = "md", fullWidth = true, extra = "" }: { size?: PillSize; fullWidth?: boolean; extra?: string } = {}
) {
  return [PILL_BASE, PILL_SIZE[size], fullWidth ? "w-full" : "", PILL_VARIANT[variant], extra]
    .filter(Boolean)
    .join(" ");
}

type PillButtonProps = {
  variant?: PillVariant;
  size?: PillSize;
  fullWidth?: boolean;
  /** 값이 있으면 링크로 렌더. 외부(http)면 <a>, 내부면 next/link. */
  href?: string;
  external?: boolean;
  className?: string;
  children: ReactNode;
} & Omit<ComponentPropsWithoutRef<"button">, "className" | "children">;

export function PillButton({
  variant = "primary",
  size = "md",
  fullWidth = true,
  href,
  external,
  className = "",
  children,
  ...buttonProps
}: PillButtonProps) {
  const cls = pillClasses(variant, { size, fullWidth, extra: className });

  if (href) {
    const isExternal = external ?? /^https?:\/\//.test(href);
    if (isExternal) {
      return (
        <a href={href} className={cls}>
          {children}
        </a>
      );
    }
    return (
      <Link href={href} className={cls}>
        {children}
      </Link>
    );
  }

  return (
    <button type="button" className={cls} {...buttonProps}>
      {children}
    </button>
  );
}

/* ------------------------------------------------------------------ */
/*  TextField — 입력창 (pill / box)                                    */
/* ------------------------------------------------------------------ */
type TextFieldProps = {
  label?: string;
  /** 라벨을 화면에 노출하지 않고 스크린리더에만 제공 */
  hideLabel?: boolean;
  shape?: "pill" | "box";
  /** bold: 굵은 검정(기본), thin: 얇은 회색 */
  border?: "bold" | "thin";
  hint?: string;
  error?: string | null;
  className?: string;
} & Omit<ComponentPropsWithoutRef<"input">, "className">;

export function TextField({
  label,
  hideLabel = false,
  shape = "box",
  border = "bold",
  hint,
  error,
  id,
  className = "",
  ...inputProps
}: TextFieldProps) {
  const inputId = id ?? inputProps.name ?? label;
  const radius = shape === "pill" ? "rounded-full" : "rounded-field";
  const borderCls =
    border === "thin" ? "border border-neutral-300 focus:border-neutral-500" : "border-bold border-line focus:border-ink";

  return (
    <div className={`flex flex-col gap-1.5 ${className}`}>
      {label ? (
        <label
          htmlFor={inputId}
          className={hideLabel ? "sr-only" : "text-sm font-bold text-ink"}
        >
          {label}
        </label>
      ) : null}
      <input
        id={inputId}
        className={`w-full ${borderCls} bg-paper-pure px-5 py-3.5 text-base font-medium text-ink outline-none placeholder:font-medium placeholder:text-muted-light ${radius} ${
          error ? "border-red-500" : ""
        }`}
        aria-invalid={error ? true : undefined}
        {...inputProps}
      />
      {error ? (
        <p className="text-xs font-medium text-red-600">{error}</p>
      ) : hint ? (
        <p className="text-xs font-medium text-muted">{hint}</p>
      ) : null}
    </div>
  );
}

/* ------------------------------------------------------------------ */
/*  ProgressDots — 온보딩 단계 표시                                     */
/* ------------------------------------------------------------------ */
export function ProgressDots({ count, active }: { count: number; active: number }) {
  // 단계가 하나뿐이면 진행 표시는 의미가 없어 숨긴다.
  if (count <= 1) return null;
  return (
    <div className="flex items-center gap-2" aria-label={`${count}단계 중 ${active + 1}단계`}>
      {Array.from({ length: count }).map((_, i) => (
        <span
          key={i}
          className={`h-2 rounded-full transition-all ${
            i === active ? "w-6 bg-ink" : "w-2 bg-fill-strong"
          }`}
        />
      ))}
    </div>
  );
}

/* ------------------------------------------------------------------ */
/*  Avatar — 원형 프로필                                               */
/* ------------------------------------------------------------------ */
export function Avatar({
  nickname,
  size = 92,
  src,
  color,
  border = "bold",
  className = "",
}: {
  nickname?: string;
  size?: number;
  src?: string | null;
  /** 배경색을 지정하면 이니셜은 흰색으로 표시된다. */
  color?: string;
  /** 외곽선: bold(기본, 굵은 검정) · thin(얇은 회색) · none */
  border?: "bold" | "thin" | "none";
  className?: string;
}) {
  const initial = nickname?.trim()?.[0]?.toUpperCase() ?? "?";
  const borderCls =
    border === "thin" ? "border border-muted-light" : border === "none" ? "" : "border-bold border-line";
  return (
    <span
      className={`inline-flex shrink-0 items-center justify-center overflow-hidden rounded-full font-bold ${borderCls} ${
        color ? "text-paper-pure" : "bg-fill text-ink"
      } ${className}`}
      style={{
        width: size,
        height: size,
        fontSize: Math.round(size * 0.4),
        backgroundColor: color,
      }}
    >
      {src ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={src} alt={nickname ?? "프로필"} className="h-full w-full object-cover" />
      ) : (
        initial
      )}
    </span>
  );
}
