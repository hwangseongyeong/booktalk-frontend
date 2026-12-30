"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { apiClient, type BlockedUser } from "@booktalk/api-client";
import { useRequireAuth } from "../../../lib/useRequireAuth";
import { Avatar } from "../../../components/ui";

/** 내정보 > 차단한 사용자. 해제하면 그 사람의 대화가 다시 보인다. */
export default function BlockedUsersPage() {
  const ready = useRequireAuth();
  const [users, setUsers] = useState<BlockedUser[] | null>(null);
  const [busyId, setBusyId] = useState<number | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!ready) return;
    apiClient
      .getBlockedUsers()
      .then(setUsers)
      .catch((e) => setError(e instanceof Error ? e.message : "목록을 불러오지 못했어요."));
  }, [ready]);

  async function unblock(userId: number) {
    if (busyId != null) return;
    setBusyId(userId);
    setError(null);
    try {
      await apiClient.unblockUser(userId);
      setUsers((prev) => prev?.filter((u) => u.userId !== userId) ?? prev);
    } catch (e) {
      setError(e instanceof Error ? e.message : "차단을 해제하지 못했어요.");
    } finally {
      setBusyId(null);
    }
  }

  if (!ready) return null;

  return (
    <main className="app-shell px-6 pb-10 pt-8">
      <Link href="/my" className="text-sm font-bold text-muted hover:text-ink">
        ← 내정보
      </Link>
      <h1 className="mt-3 text-[24px] font-bold leading-tight tracking-tight text-ink">차단한 사용자</h1>
      <p className="mt-2 text-sm font-medium text-muted">차단한 사용자의 대화와 알림은 보이지 않아요.</p>

      {error && <p className="mt-4 text-sm font-medium text-red-600">{error}</p>}
      {!users && !error && <p className="mt-6 text-sm text-muted">불러오는 중...</p>}
      {users?.length === 0 && <p className="mt-10 text-center text-sm text-muted">차단한 사용자가 없어요.</p>}
      {users && users.length > 0 && (
        <ul className="mt-6 flex flex-col gap-4">
          {users.map((u) => (
            <li key={u.userId} className="flex items-center gap-3">
              <Avatar nickname={u.nickname} src={u.profileImageUrl} color={u.profileColor ?? undefined} size={40} border="thin" />
              <span className="min-w-0 flex-1 truncate text-[15px] font-medium text-ink">{u.nickname}</span>
              <button
                type="button"
                onClick={() => unblock(u.userId)}
                disabled={busyId != null}
                className="shrink-0 rounded-full border border-ink px-4 py-1.5 text-xs font-bold text-ink disabled:opacity-40"
              >
                {busyId === u.userId ? "해제 중..." : "차단 해제"}
              </button>
            </li>
          ))}
        </ul>
      )}
    </main>
  );
}
