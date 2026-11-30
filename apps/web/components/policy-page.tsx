"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import type { Policy } from "../lib/policies";

/**
 * 이용약관 · 개인정보처리방침 텍스트 화면. 로그인 없이도 볼 수 있다(스토어 심사·가입 전 확인용).
 * 블록이 "- "로 시작하면 목록 항목, 아니면 문단으로 그린다.
 */
export function PolicyPage({ policy }: { policy: Policy }) {
  const router = useRouter();

  return (
    <main className="app-shell px-6 pb-16 pt-8">
      <button
        type="button"
        onClick={() => (window.history.length > 1 ? router.back() : router.push("/my"))}
        className="text-sm font-bold text-muted hover:text-ink"
      >
        ← 뒤로
      </button>
      <h1 className="mt-3 text-[24px] font-bold leading-tight tracking-tight text-ink">{policy.title}</h1>
      <p className="mt-1 text-sm font-medium text-muted">시행일: {policy.effectiveDate}</p>

      {policy.intro?.map((p) => (
        <p key={p} className="mt-6 text-[15px] leading-relaxed text-ink-soft">
          {p}
        </p>
      ))}

      {policy.sections.map((s) => (
        <section key={s.heading} className="mt-7">
          <h2 className="text-base font-bold text-ink">{s.heading}</h2>
          <Blocks blocks={s.blocks} />
        </section>
      ))}

      {policy.outro && <p className="mt-8 text-[15px] leading-relaxed text-ink-soft">{policy.outro}</p>}

      <p className="mt-10 text-xs text-muted">
        <Link href="/terms" className="underline">이용약관</Link>
        {" · "}
        <Link href="/privacy" className="underline">개인정보처리방침</Link>
      </p>
    </main>
  );
}

function Blocks({ blocks }: { blocks: string[] }) {
  // 연속된 목록 항목은 하나의 <ul>로 묶는다.
  const groups: Array<{ list: boolean; items: string[] }> = [];
  for (const b of blocks) {
    const list = b.startsWith("- ");
    const text = list ? b.slice(2) : b;
    const last = groups[groups.length - 1];
    if (list && last?.list) last.items.push(text);
    else groups.push({ list, items: [text] });
  }
  return (
    <div className="mt-2 space-y-2 text-[15px] leading-relaxed text-ink-soft">
      {groups.map((g, i) =>
        g.list ? (
          <ul key={i} className="list-disc space-y-1 pl-5">
            {g.items.map((t) => (
              <li key={t}>{t}</li>
            ))}
          </ul>
        ) : (
          <p key={i}>{g.items[0]}</p>
        )
      )}
    </div>
  );
}
