"use client";

import Link from "next/link";
import { useState } from "react";
import { apiClient } from "@booktalk/api-client";
import { useRequireAuth } from "../../../lib/useRequireAuth";
import { PillButton } from "../../../components/ui";

const MAX = 2000;

/** 내정보 > 텍스트사이 피드백 보내기. 보낸 내용은 어드민 > 피드백에서 본다. */
export default function FeedbackPage() {
  const ready = useRequireAuth();
  const [content, setContent] = useState("");
  const [busy, setBusy] = useState(false);
  const [sent, setSent] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleSubmit() {
    if (!content.trim() || busy) return;
    setBusy(true);
    setError(null);
    try {
      await apiClient.sendFeedback(content.trim());
      setSent(true);
      setContent("");
    } catch (e) {
      setError(e instanceof Error ? e.message : "보내지 못했어요. 잠시 후 다시 시도해 주세요.");
    } finally {
      setBusy(false);
    }
  }

  if (!ready) return null;

  return (
    <main className="app-shell px-6 pb-10 pt-8">
      <Link href="/my" className="text-sm font-bold text-muted hover:text-ink">
        ← 내정보
      </Link>
      <h1 className="mt-3 text-[24px] font-bold leading-tight tracking-tight text-ink">텍스트사이 피드백 보내기</h1>
      <p className="mt-2 text-sm font-medium text-muted">
        TEXT42를 이용하면서 느낀 개선점이나 문제점을 알려주세요.
      </p>

      {sent ? (
        <div className="mt-8 rounded-2xl bg-surface p-6 text-center">
          <p className="text-base font-bold text-ink">소중한 의견 고마워요!</p>
          <p className="mt-1 text-sm font-medium text-muted">보내 주신 내용은 서비스 개선에 참고할게요.</p>
          <div className="mt-5 flex gap-3">
            <PillButton variant="ghost" size="sm" className="border border-neutral-300" onClick={() => setSent(false)}>
              하나 더 보내기
            </PillButton>
            <PillButton size="sm" href="/my">
              내정보로
            </PillButton>
          </div>
        </div>
      ) : (
        <>
          <textarea
            value={content}
            onChange={(e) => setContent(e.target.value.slice(0, MAX))}
            rows={8}
            placeholder="예) 책 검색 결과가 늦게 떠요, 이런 기능이 있으면 좋겠어요"
            className="mt-6 w-full resize-none rounded-field border border-neutral-300 bg-paper-pure px-5 py-4 text-base font-medium text-ink outline-none placeholder:text-muted-light focus:border-neutral-500"
          />
          <p className="mt-1 text-right text-xs font-medium text-muted">
            {content.length} / {MAX}
          </p>
          {error && <p className="mt-2 text-sm font-medium text-red-600">{error}</p>}
          <PillButton className="mt-6" onClick={handleSubmit} disabled={!content.trim() || busy}>
            {busy ? "보내는 중..." : "보내기"}
          </PillButton>
        </>
      )}
    </main>
  );
}
