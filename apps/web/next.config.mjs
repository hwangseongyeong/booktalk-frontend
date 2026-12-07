/** @type {import('next').NextConfig} */
const nextConfig = {
  // 구 도메인(booktalk.io.kr) 접속은 경로·쿼리 그대로 새 도메인(text42.app)으로 영구 이동.
  // 초대 링크는 window.location.origin으로 만들어지므로, 구 도메인에서 공유하면 구 도메인 링크가 나가고
  // 받은 사람은 로그인 정보(localStorage, 출처별)가 없는 구 도메인으로 들어가 참여가 끊긴다.
  async redirects() {
    return [
      {
        source: "/:path*",
        has: [{ type: "host", value: "(?:www\\.)?booktalk\\.io\\.kr" }],
        destination: "https://text42.app/:path*",
        permanent: true,
      },
    ];
  },
  async rewrites() {
    return [
      // 카카오 JS SDK를 같은 출처로 프록시한다. 실제 다운로드는 서버가 수행.
      // 경로에 'kakao'/'sdk' 등 키워드를 넣지 않는다 — 광고/추적 차단기(특히 한국 List-KR)는
      // 도메인뿐 아니라 URL 경로 키워드로도 차단(ERR_BLOCKED_BY_CLIENT)하기 때문.
      {
        source: "/assets/bt-client.js",
        destination: "https://t1.kakaocdn.net/kakao_js_sdk/2.7.9/kakao.min.js",
      },
    ];
  },
};

export default nextConfig;
