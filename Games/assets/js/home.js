/* ==========================================================================
   하루이음 — assets/js/home.js
   허브 홈: 오늘 진행 상황 요약 + 결과 복사
   ========================================================================== */
(function () {
  "use strict";

  var GAMES = [["word", "낱말"], ["math", "숫자"], ["link", "연결"]];
  var REC_LABEL = "오늘의 추천";

  /* 날짜 번호에 따라 '오늘의 추천' 게임을 매일 바꿔 붙입니다(같은 날은 누구나 같은 추천). */
  function markRecommendation() {
    var t = HK.today();
    var pick = GAMES[t.number % GAMES.length][0];
    var cards = document.querySelectorAll("[data-game-card]");
    Array.prototype.forEach.call(cards, function (card) {
      var top = card.querySelector(".card-top");
      if (!top) return;
      var badge = top.querySelector(".rec-badge");
      if (card.getAttribute("data-game-card") === pick) {
        if (!badge) {
          badge = document.createElement("span");
          badge.className = "rec-badge";
          badge.textContent = REC_LABEL;
          var num = top.querySelector(".game-num");
          if (num && num.nextSibling) top.insertBefore(badge, num.nextSibling);
          else top.appendChild(badge);
        }
        card.classList.add("is-rec");
      } else {
        if (badge) badge.parentNode.removeChild(badge);
        card.classList.remove("is-rec");
      }
    });
  }

  function currentStats() {
    return HK.stats(HK.today().key);
  }

  function previewText(s) {
    return GAMES.map(function (g) {
      return g[1] + " " + (s.games.indexOf(g[0]) !== -1 ? "✅" : "⬜");
    }).join("    ");
  }

  function shareText(s) {
    var t = HK.today();
    return "하루이음 #" + t.number + " — " + s.doneToday + "/3 완료\n" +
      previewText(s) + "\n" +
      "연속 " + s.streak + "일\n" +
      "https://prize7777777.github.io/Games/";
  }

  function render() {
    markRecommendation();
    var s = currentStats();
    var box = document.getElementById("homeResult");
    if (box) box.textContent = s.doneToday ? previewText(s) : "아직 푼 퍼즐이 없어요";
  }

  function init() {
    render();
    var btn = document.getElementById("homeShare");
    if (!btn) return;
    btn.addEventListener("click", function () {
      var s = currentStats();
      if (!s.doneToday) {
        HK.toast("먼저 오늘의 퍼즐을 하나 풀어 주세요");
        return;
      }
      HK.copy(shareText(s)).then(function (ok) {
        HK.toast(ok ? "오늘 결과를 복사했어요" : "복사가 막혔어요. 길게 눌러 복사해 주세요");
      });
    });
  }

  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", init);
  else init();
})();
