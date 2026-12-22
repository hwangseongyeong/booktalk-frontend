/**
 * 채팅 이모티콘(12/16 요청 시안의 얼굴 이모티콘 27종, public/images/emoticons/NN.png).
 * 이미지 첨부가 아니라 메시지 내용에 토큰("[[emoticon:07]]")으로 담아 보내고, 화면에서 이미지로 바꿔 그린다.
 */
export const EMOTICON_IDS = Array.from({ length: 27 }, (_, i) => String(i + 1).padStart(2, "0"));

const TOKEN_RE = /^\[\[emoticon:(\d{2})\]\]$/;

export function emoticonToken(id: string): string {
  return `[[emoticon:${id}]]`;
}

/** 메시지 내용이 이모티콘 하나면 그 이미지 경로, 아니면 null */
export function emoticonSrc(content: string | null | undefined): string | null {
  const id = content?.trim().match(TOKEN_RE)?.[1];
  return id && EMOTICON_IDS.includes(id) ? `/images/emoticons/${id}.png` : null;
}
