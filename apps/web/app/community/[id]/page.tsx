"use client";

/**
 * 책모임 정보 (북메이트.svg「함께 북톡 - 친구초대」 시안)
 * 요약(표지·모임 이름·책·읽는 방식·인원) / 모임 소개 / 멤버(모임장 표시·초대하기) / 함께 읽은 책
 * 모임장: 이름·소개 수정, 모임장 넘기기, 모임 끝내기 · 멤버: 책모임 나가기
 */
import { useEffect, useRef, useState } from "react";
import { useParams, useRouter } from "next/navigation";
import { apiClient, type MeetingDetail, type MeetingMember } from "@booktalk/api-client";
import { useRequireAuth } from "../../../lib/useRequireAuth";
import { MeetingCover } from "../../../components/community";
import { Avatar } from "../../../components/ui";
import { PencilIcon } from "../../../components/icons";
import {
  BottomSheet,
  ConfirmDialog,
  InviteSheet,
  YellowCheckIcon,
  formatDot,
} from "../../../components/bookmate-sheets";

import { ReportSheet, type ReportTarget } from "../../../components/report-sheet";

const VISIBLE_MEMBERS = 3;
const GRAY_BAND = <div className="h-2 bg-[#F4F4F4]" />;

/** 사람+ (초대하기) 아이콘 */
function PersonAddIcon() {
  return (
    <svg width="20" height="20" viewBox="0 0 24 24" fill="none" aria-hidden>
      <circle cx="9" cy="8" r="3.2" stroke="currentColor" strokeWidth="1.8" />
      <path d="M3.5 19c0-3 2.5-5 5.5-5s5.5 2 5.5 5" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
      <path d="M18.5 9v6M15.5 12h6" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
    </svg>
  );
}

function HostBadge() {
  return (
    <span className="rounded-full border border-ink bg-point px-2.5 py-0.5 text-[11px] font-bold text-ink">모임장</span>
  );
}

function MemberRow({ member, isHost, extra }: { member: MeetingMember; isHost: boolean; extra?: React.ReactNode }) {
  return (
    <div className="flex items-center gap-3">
      <Avatar nickname={member.nickname} src={member.profileImageUrl} color={member.profileColor ?? undefined} size={40} border="thin" />
      <span className="truncate text-[15px] font-medium text-gray-700">{member.nickname}</span>
      {isHost && <HostBadge />}
      {extra}
    </div>
  );
}

export default function MeetingDetailPage() {
  const ready = useRequireAuth();
  const router = useRouter();
  const params = useParams<{ id: string }>();
  const meetingId = Number(params.id);

  const [meeting, setMeeting] = useState<MeetingDetail | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [action, setAction] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [showAllMembers, setShowAllMembers] = useState(false);
  const [showAllBooks, setShowAllBooks] = useState(false);
  // 팝업에서 실패 메시지를 바로 알리기 위한 최신 에러(상태 반영 전에 읽어야 해서 ref)
  const actionErrorRef = useRef<string | null>(null);

  // 시트/팝업
  const [inviteOpen, setInviteOpen] = useState(false);
  const [editOpen, setEditOpen] = useState(false);
  const [editName, setEditName] = useState("");
  const [editIntro, setEditIntro] = useState("");
  const [hostPickOpen, setHostPickOpen] = useState(false);
  const [pickedHostId, setPickedHostId] = useState<number | null>(null);
  const [hostConfirmOpen, setHostConfirmOpen] = useState(false);
  const [closeConfirmOpen, setCloseConfirmOpen] = useState(false);
  const [leaveConfirmOpen, setLeaveConfirmOpen] = useState(false);
  // 신고 · 차단: 나를 뺀 멤버에게만 버튼을 보인다
  const [myUserId, setMyUserId] = useState<number | null>(null);
  const [reportTarget, setReportTarget] = useState<ReportTarget | null>(null);
  const [blockedIds, setBlockedIds] = useState<Set<number>>(new Set());

  useEffect(() => {
    if (!ready) return;
    let cancelled = false;
    apiClient.getMyProfile().then((me) => { if (!cancelled) setMyUserId(me.id); }, () => {});
    apiClient.getBlockedUsers().then(
      (list) => { if (!cancelled) setBlockedIds(new Set(list.map((u) => u.userId))); },
      () => {},
    );
    return () => { cancelled = true; };
  }, [ready]);

  useEffect(() => {
    if (!ready) return;
    if (!Number.isFinite(meetingId)) {
      setError("잘못된 모임이에요.");
      setLoading(false);
      return;
    }
    let cancelled = false;
    setLoading(true);
    setError(null);
    apiClient
      .getMeeting(meetingId)
      .then((m) => { if (!cancelled) setMeeting(m); })
      .catch((e) => {
        if (!cancelled) setError(e instanceof Error ? e.message : "모임을 불러오지 못했어요.");
      })
      .finally(() => { if (!cancelled) setLoading(false); });
    return () => { cancelled = true; };
  }, [ready, meetingId]);

  if (!ready) return null;

  /** 액션 실행 후 상세를 다시 불러온다. 성공하면 true. */
  async function run(key: string, fn: () => Promise<unknown>, { backOnDone = false } = {}): Promise<boolean> {
    if (action) return false;
    setAction(key);
    setActionError(null);
    actionErrorRef.current = null;
    try {
      await fn();
      if (backOnDone) {
        router.push("/community");
        return true;
      }
      setMeeting(await apiClient.getMeeting(meetingId));
      return true;
    } catch (e) {
      const msg = e instanceof Error ? e.message : "처리에 실패했어요.";
      actionErrorRef.current = msg;
      setActionError(msg);
      return false;
    } finally {
      setAction(null);
    }
  }

  const isMember = !!meeting && (meeting.isHost || meeting.joined);
  const closed = meeting?.status === "CLOSED";
  const members = meeting?.members ?? [];
  const hostId = meeting?.hostId;
  // 모임장을 맨 위로
  const sortedMembers = [...members].sort((a, b) => Number(b.userId === hostId) - Number(a.userId === hostId));
  const visibleMembers = showAllMembers ? sortedMembers : sortedMembers.slice(0, VISIBLE_MEMBERS);
  const books = meeting?.books?.length ? meeting.books.map((b) => b.book) : meeting ? [meeting.book] : [];
  const pickedHost = members.find((m) => m.userId === pickedHostId) ?? null;

  function openEdit() {
    if (!meeting) return;
    setEditName(meeting.name);
    setEditIntro(meeting.description ?? "");
    setEditOpen(true);
  }

  return (
    <main className="mx-auto min-h-screen max-w-md bg-white pb-28">
      {/* 요약(회색 배경) */}
      <div className="border-b border-ink bg-[#F4F4F4] px-5 pb-5 pt-[max(2rem,env(safe-area-inset-top))]">
        <header className="relative flex items-center justify-center pb-4">
          <button onClick={() => router.back()} aria-label="뒤로" className="absolute left-0 text-2xl text-gray-900">
            ←
          </button>
          <h1 className="text-base font-bold text-gray-900">책모임 정보</h1>
        </header>

        {meeting && (
          <section className="flex items-start gap-4">
            <MeetingCover
              title={meeting.book.title}
              coverImageUrl={meeting.book.coverImageUrl ?? meeting.book.spineImageUrl}
              primaryColor={meeting.book.primaryColor}
              className="h-20 w-14 shrink-0"
            />
            <div className="min-w-0 flex-1">
              <p className="text-base font-bold leading-snug text-gray-900">{meeting.name}</p>
              <p className="mt-0.5 flex items-center gap-1.5 truncate text-base font-bold text-gray-900">
                <span className="truncate">{meeting.book.title}</span>
                {closed && (
                  <span className="shrink-0 rounded-full bg-gray-900 px-2 py-0.5 text-[10px] font-bold text-white">종료</span>
                )}
              </p>
              <p className="mt-1 text-xs text-gray-500">{meeting.readingMode === "SOLO" ? "따로 읽기" : "같이 읽기"}</p>
              <p className="text-xs text-gray-500">
                {closed
                  ? `${meeting.currentMemberCount}명이 함께 읽었어요${meeting.closedAt ? ` · ${formatDot(meeting.closedAt)} 종료` : ""}`
                  : `${meeting.currentMemberCount}명 참여중`}
              </p>
            </div>
            {meeting.isHost && !closed && (
              <button onClick={openEdit} aria-label="모임 이름·소개 수정" className="shrink-0 rounded-md bg-white p-1.5 text-gray-700">
                <PencilIcon size={16} />
              </button>
            )}
          </section>
        )}
      </div>

      {loading ? (
        <p className="py-16 text-center text-sm text-gray-400">불러오는 중...</p>
      ) : error ? (
        <p className="py-16 text-center text-sm text-red-600">{error}</p>
      ) : meeting ? (
        <>
          {actionError && <p className="px-5 pt-3 text-center text-sm text-red-600">{actionError}</p>}

          {/* 모임 소개 */}
          <section className="px-5 py-6">
            <div className="flex items-center justify-between">
              <h2 className="text-lg font-bold text-gray-900">모임 소개</h2>
              {meeting.isHost && !closed && (
                <button aria-label="모임 소개 수정" onClick={openEdit} className="text-gray-500">
                  <PencilIcon size={16} />
                </button>
              )}
            </div>
            <p className="mt-3 whitespace-pre-line text-[15px] text-gray-700">{meeting.description || meeting.name}</p>
          </section>

          {GRAY_BAND}

          {/* 멤버 */}
          <section className="px-5 py-6">
            <div className="flex items-center justify-between">
              <h2 className="text-lg font-bold text-gray-900">멤버 {members.length}</h2>
              {isMember && !closed && (
                <button onClick={() => setInviteOpen(true)} className="flex items-center gap-1.5 text-sm font-medium text-gray-900">
                  <PersonAddIcon />
                  초대하기
                </button>
              )}
            </div>
            <div className="mt-4 flex flex-col gap-3">
              {visibleMembers.map((m) => (
                <MemberRow
                  key={m.userId}
                  member={m}
                  isHost={m.userId === hostId}
                  extra={
                    myUserId != null && m.userId !== myUserId ? (
                      <button
                        type="button"
                        onClick={() => setReportTarget({ userId: m.userId, nickname: m.nickname })}
                        className="ml-auto shrink-0 whitespace-nowrap text-xs text-gray-400"
                      >
                        {blockedIds.has(m.userId) ? "차단함 · 신고" : "신고 · 차단"}
                      </button>
                    ) : undefined
                  }
                />
              ))}
            </div>
            {members.length > VISIBLE_MEMBERS && (
              <button onClick={() => setShowAllMembers((v) => !v)} className="mt-4 text-sm text-gray-400">
                {showAllMembers ? "접기" : `멤버 ${members.length - VISIBLE_MEMBERS}명 더 보기 >`}
              </button>
            )}
          </section>

          {GRAY_BAND}

          {/* 함께 읽은 책 */}
          <section className="px-5 py-6">
            <div className="flex items-center justify-between">
              <h2 className="text-lg font-bold text-gray-900">함께 읽은 책</h2>
              {books.length > 3 && (
                <button onClick={() => setShowAllBooks((v) => !v)} className="text-sm text-gray-400">
                  {showAllBooks ? "접기" : "전체보기>"}
                </button>
              )}
            </div>
            <div className={`mt-4 ${showAllBooks ? "grid grid-cols-3 gap-3" : "flex gap-3 overflow-x-auto pb-1"}`}>
              {books.map((b, i) => (
                <div key={`${b.id}-${i}`} className={`flex flex-col gap-1.5 ${showAllBooks ? "" : "w-24 shrink-0"}`}>
                  <MeetingCover
                    title={b.title}
                    coverImageUrl={b.coverImageUrl ?? b.spineImageUrl}
                    primaryColor={b.primaryColor}
                    className="aspect-[2/3] w-full rounded-md border border-ink"
                  />
                  <span className="truncate text-xs text-gray-700">{b.title}</span>
                </div>
              ))}
            </div>
          </section>

          {/* 하단 링크 / 참여 버튼 */}
          {isMember ? (
            !closed && (
              <div className="flex items-center justify-center gap-3 py-6 text-sm text-gray-500">
                {meeting.isHost ? (
                  <>
                    <button
                      onClick={() => {
                        if (members.length < 2) {
                          window.alert("모임장을 넘길 다른 멤버가 없어요.");
                          return;
                        }
                        setPickedHostId(null);
                        setHostPickOpen(true);
                      }}
                    >
                      모임장 넘기기
                    </button>
                    <span aria-hidden>|</span>
                    <button onClick={() => setCloseConfirmOpen(true)}>모임 끝내기</button>
                  </>
                ) : (
                  <button onClick={() => setLeaveConfirmOpen(true)}>책모임 나가기</button>
                )}
              </div>
            )
          ) : (
            <div className="fixed bottom-0 left-1/2 z-50 w-full max-w-md -translate-x-1/2 bg-white px-5 pb-6 pt-3">
              {closed ? (
                <p className="py-2 text-center text-sm text-gray-400">끝난 모임이에요.</p>
              ) : meeting.visibility === "PRIVATE" ? (
                <p className="py-2 text-center text-sm text-gray-400">초대 링크로만 참여할 수 있어요.</p>
              ) : meeting.currentMemberCount < meeting.capacity ? (
                <button
                  onClick={() => run("join", () => apiClient.joinMeeting(meeting.id))}
                  disabled={action !== null}
                  className="w-full rounded-full border border-ink bg-point py-3.5 text-[15px] font-bold text-ink disabled:opacity-40"
                >
                  {action === "join" ? "참여 중..." : "모임 참여하기"}
                </button>
              ) : (
                <p className="py-2 text-center text-sm text-gray-400">정원이 가득 찼어요.</p>
              )}
            </div>
          )}

          {/* 신고 · 차단 */}
          {reportTarget && (
            <ReportSheet
              key={reportTarget.userId}
              target={reportTarget}
              blocked={blockedIds.has(reportTarget.userId)}
              onClose={() => setReportTarget(null)}
              onBlocked={(userId) => setBlockedIds((prev) => new Set(prev).add(userId))}
            />
          )}

          {/* 친구 초대하기 */}
          <InviteSheet open={inviteOpen} meeting={meeting} onClose={() => setInviteOpen(false)} />

          {/* 모임 이름·소개 수정 */}
          <BottomSheet open={editOpen} onClose={() => setEditOpen(false)}>
            <h2 className="text-xl font-bold text-gray-900">모임 정보 수정</h2>
            <label className="mt-5 block text-sm font-bold text-gray-900">책 모임 이름</label>
            <input
              value={editName}
              onChange={(e) => setEditName(e.target.value)}
              maxLength={255}
              className="mt-2 w-full rounded-full border border-gray-300 px-5 py-3 text-[15px] outline-none focus:border-gray-900"
            />
            <label className="mt-4 block text-sm font-bold text-gray-900">모임 소개</label>
            <textarea
              value={editIntro}
              onChange={(e) => setEditIntro(e.target.value)}
              maxLength={500}
              rows={4}
              placeholder="예: 한 장씩 읽고 문장을 나눠요"
              className="mt-2 w-full resize-none rounded-3xl border border-gray-300 px-5 py-3 text-[15px] outline-none focus:border-gray-900"
            />
            <button
              disabled={!editName.trim() || action !== null}
              onClick={async () => {
                const ok = await run("edit", () =>
                  apiClient.updateMeeting(meeting.id, { name: editName.trim(), description: editIntro.trim() }),
                );
                if (ok) setEditOpen(false);
              }}
              className="mt-5 w-full rounded-full border border-ink bg-point py-3.5 text-[15px] font-bold text-ink disabled:opacity-40"
            >
              {action === "edit" ? "저장 중..." : "저장"}
            </button>
            {actionError && <p className="mt-3 text-center text-sm text-red-600">{actionError}</p>}
          </BottomSheet>

          {/* 새 모임장 고르기 */}
          <BottomSheet open={hostPickOpen} onClose={() => setHostPickOpen(false)}>
            <h2 className="text-xl font-bold text-gray-900">새 모임장을 골라주세요</h2>
            <p className="mt-2 text-xs text-gray-500">모임장은 모임 소개 수정, 다음 책 정하기, 모임 끝내기를 할 수 있어요</p>
            <div className="mt-5 flex flex-col gap-4">
              {sortedMembers.map((m) => {
                const isCurrent = m.userId === hostId;
                const checked = pickedHostId === m.userId;
                return (
                  <label key={m.userId} className={`flex items-center gap-3 ${isCurrent ? "opacity-60" : "cursor-pointer"}`}>
                    <input
                      type="radio"
                      name="new-host"
                      disabled={isCurrent}
                      checked={checked}
                      onChange={() => setPickedHostId(m.userId)}
                      className="h-4 w-4 accent-black"
                    />
                    <MemberRow
                      member={m}
                      isHost={false}
                      extra={isCurrent ? <span className="ml-3 text-xs text-gray-400">지금 모임장</span> : undefined}
                    />
                  </label>
                );
              })}
            </div>
            <button
              disabled={!pickedHost}
              onClick={() => {
                setHostPickOpen(false);
                setHostConfirmOpen(true);
              }}
              className="mt-6 w-full rounded-full border border-ink bg-point py-3.5 text-[15px] font-bold text-ink disabled:opacity-40"
            >
              다음
            </button>
          </BottomSheet>

          <ConfirmDialog
            open={hostConfirmOpen && !!pickedHost}
            title={`${pickedHost?.nickname ?? ""}님에게\n모임장을 넘길까요?`}
            description={"넘긴 뒤에는 모임 소개 수정, 다음 책 정하기,\n모임 끝내기를 할 수 없어요."}
            confirmLabel="넘기기"
            busy={action === "host"}
            onCancel={() => setHostConfirmOpen(false)}
            onConfirm={async () => {
              if (!pickedHost) return;
              const ok = await run("host", () => apiClient.transferMeetingHost(meeting.id, pickedHost.userId));
              setHostConfirmOpen(false);
              if (!ok) window.alert(actionErrorRef.current ?? "모임장을 넘기지 못했어요.");
            }}
          />

          <ConfirmDialog
            open={closeConfirmOpen}
            icon={<YellowCheckIcon />}
            title="모임을 끝낼까요?"
            description={"모임을 끝내면\n더 이상 글을 올릴 수 없어요."}
            confirmLabel="끝내기"
            busy={action === "close"}
            onCancel={() => setCloseConfirmOpen(false)}
            onConfirm={async () => {
              const ok = await run("close", () => apiClient.closeMeeting(meeting.id));
              setCloseConfirmOpen(false);
              if (!ok) window.alert(actionErrorRef.current ?? "모임을 끝내지 못했어요.");
            }}
          />

          <ConfirmDialog
            open={leaveConfirmOpen}
            title="책모임에서 나갈까요?"
            description="나가면 이 모임의 대화를 더 볼 수 없어요."
            confirmLabel="나가기"
            busy={action === "leave"}
            onCancel={() => setLeaveConfirmOpen(false)}
            onConfirm={() => run("leave", () => apiClient.leaveMeeting(meeting.id), { backOnDone: true })}
          />
        </>
      ) : null}
    </main>
  );
}
