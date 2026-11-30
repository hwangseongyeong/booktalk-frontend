"use client";

import { useCallback, useEffect, useState } from "react";
import { apiClient, type AdminFeedbackItem } from "@booktalk/api-client";

/** 내정보 > '텍스트사이 피드백 보내기'로 들어온 의견 목록(최신순). */
export default function AdminFeedbackPage() {
  const [items, setItems] = useState<AdminFeedbackItem[]>([]);
  const [page, setPage] = useState(0);
  const [totalPages, setTotalPages] = useState(1);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(true);

  const load = useCallback(async (p: number) => {
    setLoading(true);
    try {
      const res = await apiClient.getAdminFeedbacks(p, 20);
      setItems(res.content);
      setTotalPages(res.totalPages);
      setTotal(res.totalElements);
      setPage(res.page);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load(0);
  }, [load]);

  return (
    <section>
      <h1 className="text-xl font-bold">
        피드백 <span className="text-base font-medium text-gray-400">{total}</span>
      </h1>
      <div className="mt-5 space-y-3">
        {loading ? (
          <p className="text-sm text-gray-400">불러오는 중...</p>
        ) : items.length === 0 ? (
          <p className="text-sm text-gray-400">아직 받은 피드백이 없어요.</p>
        ) : (
          items.map((f) => (
            <div key={f.id} className="rounded-xl border border-gray-200 bg-white p-4">
              <div className="text-xs text-gray-400">
                {f.nickname} (#{f.userId}) · {new Date(f.createdAt).toLocaleString()}
              </div>
              <p className="mt-1 whitespace-pre-wrap break-words text-sm">{f.content}</p>
            </div>
          ))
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
