/* ==========================================================================
   하루이음 — data/games.js
   전체 게임 목록(카탈로그). 홈의 '오늘의 세 칸'과 '전체 게임'이 이 목록을 읽습니다.
   --------------------------------------------------------------------------
   * kind: "arcade"(동적 아케이드) / "puzzle"(날짜 퍼즐)
   * added: 그 게임이 사이트에 올라온 날(KST). 홈은 '오늘 이전 가장 최근 날짜'에
            올라온 동적 게임을 먼저 추천하고, 3개가 안 되면 최근 동적 게임(카탈로그 순서)으로
            채워 오늘의 세 칸을 보여 줍니다.
   * mode: 최고 기록 비교 방식 — "min"(작을수록 좋음, 예: 반응속도) / "max"(클수록 좋음)
   * 매일 3종을 새로 올릴 때: 아래 배열 맨 앞에 항목을 추가하고,
     index.html의 추천 카드 3개와 '전체 게임' 목록, sitemap.xml,
     verify.py의 PAGES·SITEMAP_PAGES를 함께 갱신합니다.
   ========================================================================== */
window.HK_GAMES = [
  /* ---- 동적 아케이드 (2027-01-02 신규 1종) ---- */
  {
    id: "cup", title: "한 줄 컵 찾기", file: "cup.html",
    kind: "arcade", mechanism: "컵 추적", unit: "판", mode: "max",
    added: "2027-01-02", accent: "g-cup",
    tagline: "섞이는 세 컵에서 공이 든 컵 찾기",
    desc: "세 컵 가운데 하나에 공을 넣어 보여 준 뒤 컵들이 자리를 바꿉니다. 섞기가 끝나면 공이 든 컵을 탭해 맞히고, 판을 맞힐수록 섞는 횟수와 속도가 빨라집니다. 맞힌 판 수가 기록입니다."
  },

  /* ---- 동적 아케이드 (2026-12-30 신규 2종) ---- */
  {
    id: "match", title: "여섯 칸 맞추기", file: "match.html",
    kind: "arcade", mechanism: "맞바꾸기", unit: "점", mode: "max",
    added: "2026-12-30", accent: "g-match",
    tagline: "이웃한 두 알을 바꿔 세 알 이상 맞추기",
    desc: "여섯 줄 판에서 이웃한 두 알을 탭해 자리를 바꿉니다. 같은 알이 세 개 이상 이어지면 사라지고 점수가 됩니다. 60초 동안 연쇄가 이어지면 배수가 오르고, 점수가 기록입니다."
  },
  {
    id: "tug", title: "한 줄 줄다리기", file: "tug.html",
    kind: "arcade", mechanism: "줄다리기", unit: "판", mode: "max",
    added: "2026-12-30", accent: "g-tug",
    tagline: "좌우를 번갈아 눌러 줄을 당기기",
    desc: "왼쪽·오른쪽을 번갈아 탭해 줄을 당깁니다. 점점 세게 당기는 상대를 이기고 매듭을 내 쪽 끝까지 끌어오면 한 판 승리, 이긴 판 수가 기록입니다."
  },

  /* ---- 동적 아케이드 (2026-12-28 신규 2종) ---- */
  {
    id: "flip", title: "한 줄 뒤집기", file: "flip.html",
    kind: "arcade", mechanism: "뒤집기", unit: "m", mode: "max",
    added: "2026-12-28", accent: "g-flip",
    tagline: "중력을 뒤집어 천장과 바닥을 오가며 장애물 피하기",
    desc: "달려가는 공이 탭할 때마다 중력을 뒤집어 천장과 바닥 사이를 오갑니다. 위아래에서 솟은 장애물을 피해 버틴 거리가 기록이고, 별을 먹으면 +4m입니다."
  },
  {
    id: "rope", title: "한 줄 줄넘기", file: "rope.html",
    kind: "arcade", mechanism: "줄넘기", unit: "번", mode: "max",
    added: "2026-12-28", accent: "g-rope",
    tagline: "줄이 발밑을 지나는 순간 점프해 넘기",
    desc: "좌우로 도는 줄이 발밑을 지나는 순간 탭해 뛰어넘습니다. 박자를 맞출수록 빨라지고, 세 번 걸리면 한 판이 끝납니다."
  },

  /* ---- 동적 아케이드 (2026-12-26 신규 1종) ---- */
  {
    id: "drop", title: "한 줄 떨구기", file: "drop.html",
    kind: "arcade", mechanism: "핀볼", unit: "점", mode: "max",
    added: "2026-12-26", accent: "g-drop",
    tagline: "핀 사이로 공을 떨궈 점수 칸에 넣기",
    desc: "좌우로 오가는 런처를 탭해 공을 떨굽니다. 공이 핀에 튕기며 아래 다섯 점수 칸에 들어가고, 한 판에 공 12개가 주어집니다."
  },

  /* ---- 동적 아케이드 (2026-12-24 신규 1종) ---- */
  {
    id: "brick", title: "한 줄 깨기", file: "brick.html",
    kind: "arcade", mechanism: "벽돌깨기", unit: "점", mode: "max",
    added: "2026-12-24", accent: "g-brick",
    tagline: "패들로 공을 튕겨 벽돌 깨기",
    desc: "패들을 좌우로 움직여 공을 튕겨 위쪽 벽돌을 깹니다. 벽돌을 연달아 깨면 콤보 배수가 오르고, 벽돌을 다 깨면 다음 단계로 넘어갑니다."
  },

  /* ---- 동적 아케이드 (2026-12-22 신규 1종) ---- */
  {
    id: "putt", title: "한 홀 퍼팅", file: "putt.html",
    kind: "arcade", mechanism: "퍼팅", unit: "홀", mode: "max",
    added: "2026-12-22", accent: "g-putt",
    tagline: "끌어서 방향·세기를 정해 홀에 넣기",
    desc: "60초 동안 초록 위 공을 끌어 방향과 세기를 정해 홀에 넣습니다. 홀에 넣을수록 더 멀고 작아지며, 세 홀째부터 원형 기둥이 놓입니다."
  },

  /* ---- 동적 아케이드 (2026-12-20 신규 3종) ---- */
  {
    id: "snake", title: "한 칸 뱀", file: "snake.html",
    kind: "arcade", mechanism: "뱀", unit: "개", mode: "max",
    added: "2026-12-20", accent: "g-snake",
    tagline: "쓸어 방향 전환, 열매 먹고 길어지기",
    desc: "15×15 격자 위의 뱀을 쓸어 방향을 바꿔 열매까지 이끕니다. 열매를 먹으면 몸이 한 칸 길어지고 빨라지며, 벽이나 자기 몸에 부딪히면 한 판이 끝납니다."
  },
  {
    id: "mole", title: "아홉 굴 두더지", file: "mole.html",
    kind: "arcade", mechanism: "두더지", unit: "마리", mode: "max",
    added: "2026-12-20", accent: "g-mole",
    tagline: "30초 동안 두더지를 탭으로 잡기",
    desc: "3×3 아홉 굴에서 불쑥 올라오는 두더지를 30초 동안 탭해 잡습니다. 황금 두더지는 세 마리로 치고, 빈 굴을 누르면 1초가 줄어듭니다."
  },
  {
    id: "block", title: "네 칸 블록", file: "block.html",
    kind: "arcade", mechanism: "블록", unit: "줄", mode: "max",
    added: "2026-12-20", accent: "g-block",
    tagline: "조각을 옮기고 돌려 한 줄 지우기",
    desc: "네 칸짜리 조각이 위에서 내려옵니다. 좌우로 옮기고 돌려 쌓아 가득 찬 줄을 지우세요. 지운 줄이 늘수록 빨라지고, 꼭대기까지 차면 한 판이 끝납니다."
  },

  /* ---- 동적 아케이드 (2026-12-19 신규 1종) ---- */
  {
    id: "rhythm", title: "네 줄 리듬", file: "rhythm.html",
    kind: "arcade", mechanism: "리듬", unit: "점", mode: "max",
    added: "2026-12-19", accent: "g-rhythm",
    tagline: "박자에 맞춰 네 줄을 탭",
    desc: "위에서 내려오는 네 줄의 음표를 판정선에 닿는 순간 탭합니다. 박자를 놓쳐 세 번 지나치면 한 판이 끝나고, 점수가 기록입니다."
  },

  /* ---- 동적 아케이드 (2026-12-18 네 번째 3종) ---- */
  {
    id: "aim", title: "한 칸 사격", file: "aim.html",
    kind: "arcade", mechanism: "사격", unit: "개", mode: "max",
    added: "2026-12-18", accent: "g-aim",
    tagline: "움직이는 목표를 겨냥해 발사",
    desc: "아래 포대에서 움직이는 목표물을 향해 탭해 쏩니다. 탄이 날아가는 시간이 있어 앞자리를 노려야 하고, 세 번 빗나가면 한 판이 끝납니다."
  },
  {
    id: "trace", title: "한 줄 따라가기", file: "trace.html",
    kind: "arcade", mechanism: "추적", unit: "m", mode: "max",
    added: "2026-12-18", accent: "g-trace",
    tagline: "구불길을 벗어나지 않게",
    desc: "아래로 흘러내리는 구불구불한 빛의 길을 드래그해 따라갑니다. 시간이 갈수록 길이 좁아지고 굽이가 커지며, 길 벽에 닿으면 끝납니다."
  },
  {
    id: "color", title: "한 줄 색맞춤", file: "color.html",
    kind: "arcade", mechanism: "색맞춤", unit: "개", mode: "max",
    added: "2026-12-18", accent: "g-color",
    tagline: "색을 바꿔 관문 통과",
    desc: "위에서 내려오는 관문의 색과 공의 색을 탭으로 맞춰 통과합니다. 색이 어긋난 채 부딪히면 끝나고, 통과한 관문 수가 기록입니다."
  },

  /* ---- 동적 아케이드 (2026-12-17 세 번째 3종) ---- */
  {
    id: "stack", title: "한 칸 쌓기", file: "stack.html",
    kind: "arcade", mechanism: "쌓기", unit: "층", mode: "max",
    added: "2026-12-17", accent: "g-stack",
    tagline: "블록을 정확히 쌓아 올리기",
    desc: "좌우로 움직이는 블록을 탭으로 멈춰 아래 블록 위에 쌓습니다. 어긋난 만큼 잘려 나가고, 쌓은 층수가 기록입니다."
  },
  {
    id: "memory", title: "아홉 칸 기억", file: "memory.html",
    kind: "arcade", mechanism: "기억", unit: "단계", mode: "max",
    added: "2026-12-17", accent: "g-memory",
    tagline: "켜진 순서를 그대로 따라",
    desc: "3×3 격자의 칸이 켜지는 순서를 기억해 같은 순서로 누릅니다. 단계마다 한 칸씩 길어지고, 통과한 단계가 기록입니다."
  },
  {
    id: "balance", title: "한 줄 균형", file: "balance.html",
    kind: "arcade", mechanism: "균형", unit: "초", mode: "max",
    added: "2026-12-17", accent: "g-balance",
    tagline: "막대 위 공을 가운데로",
    desc: "가운데가 받쳐진 막대를 좌우로 기울여 공을 붙잡아 둡니다. 바람이 불어도 버틴 시간이 기록입니다."
  },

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
