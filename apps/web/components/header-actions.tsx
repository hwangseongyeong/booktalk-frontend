"use client";

/**
 * 탭 화면(홈·북로그·북박스) 헤더 우상단 아이콘 버튼.
 * 디자인: 아이콘 아래 작은 라벨(#757272 회색), 알림·책등록 아이콘은 같은 높이(28px).
 */
import Link from "next/link";
import { useEffect, useState, type ReactNode } from "react";
import { apiClient, authStorage } from "@booktalk/api-client";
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

/**
 * 안 읽은 알림 개수. 화면에 들어올 때와 앱/탭으로 돌아올 때 다시 읽는다.
 * 로그인 전이거나 실패하면 0(배지 숨김).
 */
function useUnreadNotificationCount() {
  const [count, setCount] = useState(0);
  useEffect(() => {
    let cancelled = false;
    function load() {
      if (!authStorage.getAccessToken()) return;
      apiClient
        .getUnreadNotificationCount()
        .then((r) => {
          if (!cancelled) setCount(r.unreadCount);
        })
        .catch(() => {});
    }
    load();
    const onVisible = () => document.visibilityState === "visible" && load();
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      cancelled = true;
      document.removeEventListener("visibilitychange", onVisible);
    };
  }, []);
  return count;
}

/** 종 아이콘 + 안 읽은 개수 배지 */
function BellWithBadge({ size, unread }: { size?: number; unread: number }) {
  return (
    <span className="relative inline-flex">
      <BellIcon size={size} />
      {unread > 0 && (
        <span
          aria-label={`안 읽은 알림 ${unread}개`}
          className="absolute -right-1.5 -top-1 flex h-[18px] min-w-[18px] items-center justify-center rounded-full bg-red-500 px-1 text-[10px] font-bold leading-none text-white"
        >
          {unread > 99 ? "99+" : unread}
        </span>
      )}
    </span>
  );
}

/** 라벨 없는 알림 아이콘(상세 화면 헤더용). 누르면 알림 화면. */
export function NotificationBell({ className = "" }: { className?: string }) {
  const unread = useUnreadNotificationCount();
  return (
    <Link href="/notifications" aria-label="알림" className={className}>
      <BellWithBadge unread={unread} />
    </Link>
  );
}

/** 알림 + 책등록 — 탭 화면 공통 헤더 아이콘 묶음. 알림에는 안 읽은 개수 배지. */
export function NotifyAndAddBookActions() {
  const unread = useUnreadNotificationCount();
  return (
    <>
      <HeaderAction label="알림" href="/notifications">
        <BellWithBadge size={HEADER_ICON_SIZE} unread={unread} />
      </HeaderAction>
      <HeaderAction label="책등록" href="/books">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src="/images/book-add.png" alt="" style={{ height: HEADER_ICON_SIZE }} className="w-auto" />
      </HeaderAction>
    </>
  );
}
