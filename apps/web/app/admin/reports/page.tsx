"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { apiClient, resolveAssetUrl, type AdminReportItem } from "@booktalk/api-client";
import { reportReasonLabel } from "../../../lib/report";

/** 신고 목록. 메시지 삭제·회원 정지로 조치한 뒤 '처리 완료'로 닫는다. */
export default function AdminReportsPage() {
  const [items, setItems] = useState<AdminReportItem[]>([]);
  const [includeResolved, setIncludeResolved] = useState(false);
  const [page, setPage] = useState(0);
  const [totalPages, setTotalPages] = useState(1);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState<number | null>(null);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(
    async (p: number) => {
      setLoading(true);
      setError(null);
      try {
        const res = await apiClient.getAdminReports(includeResolved, p, 20);
        setItems(res.content);
        setTotalPages(res.totalPages);
        setTotal(res.totalElements);
        setPage(res.page);
      } catch (e) {
        setError(e instanceof Error ? e.message : "신고를 불러오지 못했어요.");
      } finally {
        setLoading(false);
      }
    },
    [includeResolved],
  );

  useEffect(() => {
    load(0);
  }, [load]);

  async function act(id: number, fn: () => Promise<void>) {
    setBusy(id);
    setError(null);
    try {
      await fn();
      await load(page);
    } catch (e) {
      setError(e instanceof Error ? e.message : "처리하지 못했어요.");
    } finally {
      setBusy(null);
    }
  }

  const btn = "rounded border px-3 py-1.5 text-xs font-medium disabled:opacity-40";

  return (
    <section>
      <div className="flex items-center justify-between">
        <h1 className="text-xl font-bold">
          신고 <span className="text-base font-medium text-gray-400">{total}</span>
        </h1>
        <label className="flex items-center gap-2 text-sm text-gray-500">
          <input type="checkbox" checked={includeResolved} onChange={(e) => setIncludeResolved(e.target.checked)} />
          처리한 신고도 보기
        </label>
      </div>
      {error && <p className="mt-3 text-sm text-red-600">{error}</p>}
      <div className="mt-5 space-y-3">
        {loading ? (
          <p className="text-sm text-gray-400">불러오는 중...</p>
        ) : items.length === 0 ? (
          <p className="text-sm text-gray-400">확인할 신고가 없어요.</p>
        ) : (
          items.map((r) => {
            const attachment = resolveAssetUrl(r.attachmentUrl);
            return (
              <div key={r.id} className={`rounded-xl border border-gray-200 bg-white p-4 ${r.resolvedAt ? "opacity-60" : ""}`}>
                <div className="text-xs text-gray-400">
                  {new Date(r.createdAt).toLocaleString()} · 신고한 사람 {r.reporterNickname} (#{r.reporterId})
                  {r.resolvedAt && " · 처리 완료"}
                </div>
                <p className="mt-1 text-sm font-bold">
                  [{reportReasonLabel(r.reason)}]{" "}
                  <Link href={`/admin/users/${r.targetUserId}`} className="underline">
                    {r.targetNickname} (#{r.targetUserId})
                  </Link>{" "}
                  {r.messageId != null ? `메시지 신고 · 모임 #${r.meetingId}` : "사용자 신고"}
                </p>
                {r.content && <p className="mt-2 whitespace-pre-wrap break-words rounded-lg bg-gray-50 p-3 text-sm">{r.content}</p>}
                {attachment && (
                  <a href={attachment} target="_blank" rel="noreferrer" className="mt-2 inline-block text-sm underline">
                    첨부 보기
                  </a>
                )}
                {r.detail && <p className="mt-2 whitespace-pre-wrap break-words text-sm text-gray-600">신고 내용: {r.detail}</p>}
                {!r.resolvedAt && (
                  <div className="mt-3 flex gap-2">
                    {r.messageId != null && (
                      <button
                        disabled={busy === r.id}
                        onClick={() => {
                          if (!window.confirm("메시지를 삭제하고 신고를 처리 완료로 바꿀까요?")) return;
                          act(r.id, async () => {
                            await apiClient.deleteAdminChatMessage(r.messageId!);
                            await apiClient.resolveAdminReport(r.id);
                          });
                        }}
                        className={`${btn} border-red-300 text-red-600 hover:bg-red-50`}
                      >
                        메시지 삭제 후 완료
                      </button>
                    )}
                    <button
                      disabled={busy === r.id}
                      onClick={() => act(r.id, () => apiClient.resolveAdminReport(r.id))}
                      className={`${btn} border-gray-300 text-gray-700 hover:bg-gray-50`}
                    >
                      처리 완료
                    </button>
                  </div>
                )}
              </div>
            );
          })
        )}
      </div>
      {totalPages > 1 && (
        <div className="mt-4 flex items-center justify-center gap-4 text-sm">
          <button disabled={page <= 0} onClick={() => load(page - 1)} className="text-gray-500 disabled:opacity-30">
            ← 이전
          </button>
          <span className="text-gray-500">{page + 1} / {totalPages}</span>
          <button disabled={page >= totalPages - 1} onClick={() => load(page + 1)} className="text-gray-500 disabled:opacity-30">
            다음 →
          </button>
        </div>
      )}
    </section>
  );
}
