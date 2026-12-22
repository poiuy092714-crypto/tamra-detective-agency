/* =====================================================================
   탐라 수사국 설정 파일 — AI 연결 설정은 이 파일 한 곳에서만 바꾼다.
   - 지금은 enabled:false (연결 안 함). 이때는 규칙 추천 결과만 보여 준다.
   - 연결하려면 enabled:true 로 바꾸고 endpoint 에 "내 서버의 중계 주소"를 적는다.
   - ★ API 키는 절대 여기(브라우저로 내려가는 파일)에 적지 않는다. 키와 시스템 프롬프트는
     중계 서버가 들고 있다가 AI 서비스로 전달한다. (그림: docs/파일-역할.html)
   ===================================================================== */
window.TAMRA_CONFIG = {
  // 계정·기록 저장(Supabase). 아래 키는 브라우저에 보여도 되는 "공개용(publishable) 키"다.
  // ★ 관리자용 키(service_role, sb_secret_...)는 어떤 파일에도 적지 않는다.
  supabase: {
    url: 'https://ztixcoiescwcebwisnlb.supabase.co',
    publishableKey: 'sb_publishable_iQ_pZVsRZJe_b2mLImidXw_Ltnjohl9',
    emailDomain: 'players.tamra-bureau.local'   // 아이디를 가입용 가짜 이메일로 만들 때 붙이는 주소(바꾸면 기존 가입자가 로그인 못 함)
  },
  ai: {
    enabled: false,                 // true: AI 추천 사용 / false: 연결 안 함(규칙 추천·규칙 대화만)
    endpoint: '',                   // 예) 'https://내서버/api/tamra-recommend'  (POST, JSON)
    chatEndpoint: '',               // 물어보기 대화창용 주소(비우면 위 endpoint를 같이 씀). 요청의 mode가 'chat'이다
    timeoutMs: 8000,                // 이 시간 안에 답이 없으면 규칙 추천으로 대신한다
    schemaVersion: 1,               // 요청·응답 형식 버전 (prompts/system-prompt.md 와 같아야 함)
    maxWords: 5,                    // 한 번에 풀이를 요청할 낯선 단어의 최대 개수
    systemPromptFile: 'prompts/system-prompt.md'  // 중계 서버가 읽어서 AI에게 고정으로 보낼 파일(참고용 표시)
  }
};
