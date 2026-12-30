"use client";

import Link from "next/link";
import { useEffect, useState, type ReactNode } from "react";
import { apiClient, type AuthUser } from "@booktalk/api-client";
import { useRequireAuth } from "../../lib/useRequireAuth";
import { BottomNav } from "../../components/bottom-nav";
import { Avatar, PillButton, TextField } from "../../components/ui";
import { ChevronRightIcon, PencilIcon } from "../../components/icons";

/**
 * 스토어 평가 페이지. 출시 전이라 비워 두고, 누르면 '출시 후' 안내만 한다.
 * 출시 후 값을 채우면 별을 눌렀을 때 해당 스토어로 이동한다(앱 WebView에서는 외부로 열림).
 * - iOS: https://apps.apple.com/app/id<앱 ID>?action=write-review
 * - Android: https://play.google.com/store/apps/details?id=com.booktalk.app
 */
const STORE_REVIEW_URL: { ios: string | null; android: string | null } = { ios: null, android: null };

function storeReviewUrl(): string | null {
  if (typeof navigator === "undefined") return null;
  const ua = navigator.userAgent;
  if (/iPhone|iPad|iPod/i.test(ua)) return STORE_REVIEW_URL.ios;
  if (/Android/i.test(ua)) return STORE_REVIEW_URL.android;
  return STORE_REVIEW_URL.ios ?? STORE_REVIEW_URL.android;
}

export default function MyPage() {
  const ready = useRequireAuth();
  const [profile, setProfile] = useState<AuthUser | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [savingNotif, setSavingNotif] = useState(false);
  const [confirmWithdraw, setConfirmWithdraw] = useState(false);
  const [editingNickname, setEditingNickname] = useState(false);

  useEffect(() => {
    if (!ready) return;
    (async () => {
      setLoading(true);
      setError(null);
      try {
        setProfile(await apiClient.getMyProfile());
      } catch (e) {
        setError(e instanceof Error ? e.message : "프로필을 불러오지 못했습니다.");
      } finally {
        setLoading(false);
      }
    })();
  }, [ready]);

  // 알림 켬/끔: 화면을 먼저 바꾸고(낙관적), 실패하면 되돌린다.
  async function toggleNotification() {
    if (!profile || savingNotif) return;
    const next = !profile.notificationEnabled;
    setProfile({ ...profile, notificationEnabled: next });
    setSavingNotif(true);
    try {
      setProfile(await apiClient.updateMySettings({ notificationEnabled: next }));
    } catch (e) {
      setProfile((p) => (p ? { ...p, notificationEnabled: !next } : p));
      setError(e instanceof Error ? e.message : "알림 설정을 바꾸지 못했어요.");
    } finally {
      setSavingNotif(false);
    }
  }

  function handleRate() {
    const url = storeReviewUrl();
    if (url) {
      window.location.href = url;
    } else {
      setNotice("앱 출시 후 스토어에서 평가할 수 있어요.");
    }
  }

  function handleLogout() {
    apiClient.logout();
    window.location.href = "/login";
  }

  if (!ready) return null;

  return (
    <main className="app-shell px-6 pb-24 pt-8">
      <h1 className="text-[28px] font-bold leading-tight tracking-tight text-ink">내정보</h1>

      {error && <p className="mt-3 text-sm font-medium text-red-600">{error}</p>}
      {loading && <p className="mt-4 text-sm text-muted">불러오는 중...</p>}

      {profile && (
        <section className="mt-6 flex items-center gap-4">
          <Avatar
            nickname={profile.nickname}
            src={profile.profileImageUrl}
            color={profile.profileImageUrl ? undefined : profile.profileColor ?? "#9ca3af"}
            size={64}
            border="none"
          />
          <div className="min-w-0 flex-1">
            {/* 이름 바꾸기: 이름 옆 연필 → 시트에서 수정(PATCH /users/me) */}
            <button
              type="button"
              onClick={() => setEditingNickname(true)}
              aria-label="이름 바꾸기"
              className="flex max-w-full items-center gap-1.5 text-left"
            >
              <span className="truncate text-lg font-bold text-ink">{profile.nickname}</span>
              <PencilIcon size={16} className="shrink-0 text-ink-soft" />
            </button>
            {profile.email && <p className="truncate text-sm text-muted">{profile.email}</p>}
          </div>
        </section>
      )}

      <ul className="mt-8 border-t border-neutral-200">
        <MenuRow
          label="알림"
          right={
            <Switch
              checked={profile?.notificationEnabled ?? true}
              disabled={!profile || savingNotif}
              onChange={toggleNotification}
              label="알림"
            />
          }
        />
        <MenuRow
          href="/my/feedback"
          label="텍스트사이 피드백 보내기"
          description="TEXT42를 이용하면서 느낀 개선점이나 문제점을 알려주세요."
        />
        <MenuRow
          label="텍스트사이 평가하기"
          onClick={handleRate}
          right={<Stars />}
          description={notice ?? undefined}
        />
        <MenuRow href="/my/blocks" label="차단한 사용자" />
        <MenuRow href="/terms" label="이용약관" />
        <MenuRow href="/privacy" label="개인정보처리방침" />
        <MenuRow label="로그아웃" onClick={handleLogout} chevron={false} />
        <MenuRow label="회원탈퇴" onClick={() => setConfirmWithdraw(true)} chevron={false} muted />
      </ul>

      {confirmWithdraw && <WithdrawDialog onClose={() => setConfirmWithdraw(false)} />}
      {editingNickname && profile && (
        <NicknameDialog
          current={profile.nickname}
          onClose={() => setEditingNickname(false)}
          onSaved={(updated) => {
            setProfile(updated);
            setEditingNickname(false);
          }}
        />
      )}

      <BottomNav />
    </main>
  );
}

/** 내정보 메뉴 한 줄. href면 링크, onClick이면 버튼, 둘 다 없으면 오른쪽 요소(토글 등)만 둔다. */
function MenuRow({
  label,
  description,
  href,
  onClick,
  right,
  chevron = true,
  muted = false,
}: {
  label: string;
  description?: string;
  href?: string;
  onClick?: () => void;
  right?: ReactNode;
  chevron?: boolean;
  muted?: boolean;
}) {
  const body = (
    <>
      <span className="min-w-0 flex-1">
        <span className={`block text-base font-bold ${muted ? "text-muted" : "text-ink"}`}>{label}</span>
        {description && <span className="mt-1 block text-[13px] font-medium text-muted">{description}</span>}
      </span>
      {right ?? (chevron && (href || onClick) ? <ChevronRightIcon size={18} className="shrink-0 text-muted-light" /> : null)}
    </>
  );
  const cls = "flex w-full items-center gap-3 py-4 text-left";

  return (
    <li className="border-b border-neutral-200">
      {href ? (
        <Link href={href} className={cls}>
          {body}
        </Link>
      ) : onClick ? (
        <button type="button" onClick={onClick} className={cls}>
          {body}
        </button>
      ) : (
        <div className={cls}>{body}</div>
      )}
    </li>
  );
}

function Switch({
  checked,
  disabled,
  onChange,
  label,
}: {
  checked: boolean;
  disabled?: boolean;
  onChange: () => void;
  label: string;
}) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={`${label} ${checked ? "켬" : "끔"}`}
      disabled={disabled}
      onClick={onChange}
      className={`relative h-7 w-12 shrink-0 rounded-full border transition-colors disabled:opacity-60 ${
        checked ? "border-ink bg-point" : "border-neutral-200 bg-neutral-200"
      }`}
    >
      <span
        className={`absolute top-0.5 h-6 w-6 rounded-full bg-white shadow transition-all ${
          checked ? "left-[20px]" : "left-0.5"
        }`}
      />
    </button>
  );
}

/** 평가하기 옆 별 5개(장식). 누르면 행 전체 동작(스토어 이동/안내)을 따른다. */
function Stars() {
  return (
    <span className="flex shrink-0 gap-0.5" aria-hidden>
      {Array.from({ length: 5 }).map((_, i) => (
        <svg key={i} width={18} height={18} viewBox="0 0 24 24" className="text-point">
          <path
            d="M12 2.8l2.8 5.7 6.3.9-4.6 4.4 1.1 6.2L12 17.1 6.4 20l1.1-6.2L2.9 9.4l6.3-.9z"
            fill="currentColor"
            stroke="#111111"
            strokeWidth={1}
            strokeLinejoin="round"
          />
        </svg>
      ))}
    </span>
  );
}

const NICK_MIN = 2;
const NICK_MAX = 50;

/** 이름(닉네임) 바꾸기 시트. 규칙은 온보딩 닉네임과 같다(2~50자). */
function NicknameDialog({
  current,
  onClose,
  onSaved,
}: {
  current: string;
  onClose: () => void;
  onSaved: (profile: AuthUser) => void;
}) {
  const [nickname, setNickname] = useState(current);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const trimmed = nickname.trim();
  const tooLong = trimmed.length > NICK_MAX;
  const valid = trimmed.length >= NICK_MIN && !tooLong && trimmed !== current;

  async function handleSave() {
    if (!valid || busy) return;
    setBusy(true);
    setError(null);
    try {
      onSaved(await apiClient.updateMyProfile({ nickname: trimmed }));
    } catch (e) {
      setError(e instanceof Error ? e.message : "이름을 바꾸지 못했어요. 잠시 후 다시 시도해 주세요.");
      setBusy(false);
    }
  }

  return (
    <div className="fixed inset-0 z-[60] flex items-end justify-center bg-black/40 sm:items-center" onClick={onClose}>
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="nickname-title"
        className="w-full max-w-md rounded-t-2xl bg-white p-6 pb-[max(1.5rem,env(safe-area-inset-bottom))] sm:rounded-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <h2 id="nickname-title" className="text-lg font-bold text-ink">
          이름 바꾸기
        </h2>
        <form
          className="mt-4"
          onSubmit={(e) => {
            e.preventDefault();
            handleSave();
          }}
        >
          <TextField
            label="이름"
            hideLabel
            autoFocus
            value={nickname}
            onChange={(e) => setNickname(e.target.value)}
            maxLength={NICK_MAX + 4}
            placeholder="이름을 입력해 주세요"
            hint={`${trimmed.length}/${NICK_MAX}자`}
            error={tooLong ? `${NICK_MAX}자 이하로 입력해주세요` : error}
          />
          <div className="mt-6 flex gap-3">
            <PillButton type="button" variant="ghost" onClick={onClose} disabled={busy} className="border border-neutral-300">
              취소
            </PillButton>
            <PillButton type="submit" variant="point" disabled={!valid || busy}>
              {busy ? "저장 중..." : "저장"}
            </PillButton>
          </div>
        </form>
      </div>
    </div>
  );
}

/** 회원탈퇴 확인. 브라우저 confirm 대신 화면 안 시트로 묻는다(앱 WebView에서도 같은 모양). */
function WithdrawDialog({ onClose }: { onClose: () => void }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleWithdraw() {
    setBusy(true);
    setError(null);
    try {
      await apiClient.withdraw();
      window.location.href = "/login";
    } catch (e) {
      setError(e instanceof Error ? e.message : "탈퇴하지 못했어요. 잠시 후 다시 시도해 주세요.");
      setBusy(false);
    }
  }

  return (
    <div className="fixed inset-0 z-[60] flex items-end justify-center bg-black/40 sm:items-center" onClick={onClose}>
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="withdraw-title"
        className="w-full max-w-md rounded-t-2xl bg-white p-6 pb-[max(1.5rem,env(safe-area-inset-bottom))] sm:rounded-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <h2 id="withdraw-title" className="text-lg font-bold text-ink">
          정말 탈퇴할까요?
        </h2>
        <ul className="mt-3 list-disc space-y-1 pl-5 text-sm font-medium text-ink-soft">
          <li>북로그의 독서 기록(담아둔 책·독서중·완독)이 모두 삭제돼요.</li>
          <li>북메이트 대화와 혼자 북톡 글은 남고, 이름은 &lsquo;탈퇴한 사용자&rsquo;로 바뀌어요.</li>
          <li>내가 만든 모임은 종료되고, 참여 중인 모임에서는 나가게 돼요.</li>
          <li>탈퇴 후에는 되돌릴 수 없어요.</li>
        </ul>
        {error && <p className="mt-3 text-sm font-medium text-red-600">{error}</p>}
        <div className="mt-6 flex gap-3">
          <PillButton variant="ghost" onClick={onClose} disabled={busy} className="border border-neutral-300">
            취소
          </PillButton>
          <PillButton onClick={handleWithdraw} disabled={busy} className="!bg-red-50 !text-red-600 hover:!bg-red-100">
            {busy ? "처리 중..." : "탈퇴하기"}
          </PillButton>
        </div>
      </div>
    </div>
  );
}
