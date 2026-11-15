"use client";

/**
 * 탭 화면(홈·북로그·북박스) 헤더 우상단 아이콘 버튼.
 * 디자인: 아이콘 아래 작은 라벨(#757272 회색), 알림·책등록 아이콘은 같은 높이(28px).
 */
import Link from "next/link";
import type { ReactNode } from "react";
import { BellIcon } from "./icons";

/** 헤더 아이콘 공통 높이 — 알림/책등록/공유 아이콘 크기를 맞춘다. */
export const HEADER_ICON_SIZE = 28;

/** 아이콘 + 작은 라벨. href/onClick 둘 다 없으면 준비 중(비활성). */
export function HeaderAction({
  label,
  href,
  onClick,
  children,
}: {
  label: string;
  href?: string;
  onClick?: () => void;
  children: ReactNode;
}) {
  const inner = (
    <>
      {children}
      <span className="text-[10px] font-bold leading-none text-label">{label}</span>
    </>
  );
  const cls = "flex flex-col items-center gap-1 text-ink";
  if (href) {
    return (
      <Link href={href} aria-label={label} className={cls}>
        {inner}
      </Link>
    );
  }
  return (
    <button
      type="button"
      aria-label={label}
      onClick={onClick}
      disabled={!onClick}
      className={`${cls} disabled:cursor-default`}
    >
      {inner}
    </button>
  );
}

/** 알림(준비 중) + 책등록 — 탭 화면 공통 헤더 아이콘 묶음. */
export function NotifyAndAddBookActions() {
  return (
    <>
      {/* 알림 화면은 준비 중 — 디자인상 자리만 둔다 */}
      <HeaderAction label="알림">
        <BellIcon size={HEADER_ICON_SIZE} />
      </HeaderAction>
      <HeaderAction label="책등록" href="/books">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src="/images/book-add.png" alt="" style={{ height: HEADER_ICON_SIZE }} className="w-auto" />
      </HeaderAction>
    </>
  );
}
