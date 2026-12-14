/* ==========================================================================
   하루이음 — assets/js/home.js
   허브 홈: 오늘 진행 상황 요약 + 결과 복사
   ========================================================================== */
(function () {
  "use strict";

  var GAMES = [["word", "낱말"], ["math", "숫자"], ["link", "연결"]];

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
