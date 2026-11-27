/**
 * 모임 채팅 '새 톡' 표시용: 모임별로 마지막으로 본 메시지 id를 이 기기에 저장한다.
 * 서버에 읽음 정보가 없어 기기 단위로만 판단한다(다른 기기에서 읽어도 여기선 새 톡으로 보일 수 있음).
 */
const KEY_PREFIX = "booktalk:chatSeen:";

export function getLastSeenMessageId(meetingId: number): number | null {
  try {
    const raw = window.localStorage.getItem(KEY_PREFIX + meetingId);
    const n = raw == null ? NaN : Number(raw);
    return Number.isFinite(n) ? n : null;
  } catch {
    return null;
  }
}

/** 더 큰 id일 때만 갱신한다. */
export function markMessagesSeen(meetingId: number, messageId: number) {
  try {
    const prev = getLastSeenMessageId(meetingId);
    if (prev != null && prev >= messageId) return;
    window.localStorage.setItem(KEY_PREFIX + meetingId, String(messageId));
  } catch {
    // 저장소를 쓸 수 없으면 새 톡 표시만 정확하지 않을 뿐 동작엔 문제없다.
  }
}
