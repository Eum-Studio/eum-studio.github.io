/* ==========================================================================
   하루이음 — data/games.js
   전체 게임 목록(카탈로그). 홈의 '오늘의 세 칸'과 '전체 게임'이 이 목록을 읽습니다.
   --------------------------------------------------------------------------
   * kind: "arcade"(동적 아케이드) / "puzzle"(날짜 퍼즐)
   * added: 그 게임이 사이트에 올라온 날(KST). 홈은 '오늘 이전 가장 최근 날짜'에
            올라온 동적 게임 3개를 오늘의 추천으로 보여 줍니다.
   * mode: 최고 기록 비교 방식 — "min"(작을수록 좋음, 예: 반응속도) / "max"(클수록 좋음)
   * 매일 3종을 새로 올릴 때: 아래 배열 맨 앞에 항목을 추가하고,
     index.html의 추천 카드 3개와 '전체 게임' 목록, sitemap.xml,
     verify.py의 PAGES·SITEMAP_PAGES를 함께 갱신합니다.
   ========================================================================== */
window.HK_GAMES = [
  /* ---- 동적 아케이드 (2026-12-16 두 번째 3종) ---- */
  {
    id: "catch", title: "한 줄 받기", file: "catch.html",
    kind: "arcade", mechanism: "받기", unit: "개", mode: "max",
    added: "2026-12-16", accent: "g-catch",
    tagline: "떨어지는 공을 받침대로",
    desc: "좌우로 움직이는 받침대로 떨어지는 공을 튕겨 올립니다. 받침대에 맞은 위치에 따라 각도가 달라집니다."
  },
  {
    id: "dodge", title: "세 길 피하기", file: "dodge.html",
    kind: "arcade", mechanism: "회피", unit: "m", mode: "max",
    added: "2026-12-16", accent: "g-dodge",
    tagline: "세 갈래 길에서 벽 피하기",
    desc: "세 갈래 길로 내려오는 벽을 좌우로 자리를 옮겨 피합니다. 버틴 거리가 기록이 됩니다."
  },
  {
    id: "orbit", title: "한 바퀴 도약", file: "orbit.html",
    kind: "arcade", mechanism: "도약", unit: "개", mode: "max",
    added: "2026-12-16", accent: "g-orbit",
    tagline: "궤도에서 벽 넘어 도약",
    desc: "중심핵 둘레를 도는 별을 탭으로 바깥 궤도에 띄워 벽을 넘습니다. 넘어간 벽의 수가 기록입니다."
  },

  /* ---- 동적 아케이드 (2026-12-15 첫 3종) ---- */
  {
    id: "reflex", title: "눈치 반응", file: "reflex.html",
    kind: "arcade", mechanism: "반응", unit: "ms", mode: "min",
    added: "2026-12-15", accent: "g-reflex",
    tagline: "신호가 켜진 순간을 노리세요",
    desc: "무작위로 켜지는 신호에 최대한 빠르게 반응합니다. 다섯 번의 평균이 오늘의 기록입니다."
  },
  {
    id: "timing", title: "한 칸 멈춤", file: "timing.html",
    kind: "arcade", mechanism: "타이밍", unit: "점", mode: "max",
    added: "2026-12-15", accent: "g-timing",
    tagline: "움직이는 막대를 가운데에",
    desc: "좌우로 오가는 막대를 목표 구간에서 멈춥니다. 회차마다 빨라지고 구간은 좁아집니다."
  },
  {
    id: "jump", title: "한 칸 점프", file: "jump.html",
    kind: "arcade", mechanism: "점프", unit: "m", mode: "max",
    added: "2026-12-15", accent: "g-jump",
    tagline: "장애물을 넘어 멀리",
    desc: "다가오는 장애물을 타이밍에 맞춰 뛰어넘습니다. 버틴 거리가 기록이 됩니다."
  },

  /* ---- 날짜 퍼즐 (2026-12-14 공개) ---- */
  {
    id: "word", title: "낱말 추론", file: "word.html",
    kind: "puzzle", mechanism: "낱말", mode: "none",
    added: "2026-12-14", accent: "g-word",
    tagline: "3음절 낱말을 여섯 번 안에",
    desc: "자모 하나하나가 힌트가 됩니다. 오늘의 낱말은 모두에게 같습니다."
  },
  {
    id: "math", title: "숫자 24", file: "math.html",
    kind: "puzzle", mechanism: "숫자", mode: "none",
    added: "2026-12-14", accent: "g-math",
    tagline: "네 숫자로 24 만들기",
    desc: "사칙연산과 괄호를 조합합니다. 나눗셈은 정확한 분수로만 판정합니다."
  },
  {
    id: "link", title: "연결 찾기", file: "link.html",
    kind: "puzzle", mechanism: "연결", mode: "none",
    added: "2026-12-14", accent: "g-link",
    tagline: "16개를 넷씩 묶기",
    desc: "같은 분류 네 개를 찾아 묶습니다. 실수는 네 번까지 허용됩니다."
  }
];
