/* ==========================================================================
   하루이음 — assets/js/home.js
   허브 홈: 오늘의 세 칸(동적 게임 추천) + 진행 상황 요약 + 결과 복사
   --------------------------------------------------------------------------
   * 오늘의 추천은 data/games.js(HK_GAMES)에서 정합니다. 오늘 이전 가장 최근
     날짜(added)에 올라온 동적 게임을 최대 3개 고르고, 모자라면 다른 동적 게임을
     날짜 순서로 돌려 채웁니다. 같은 날 접속한 사람은 같은 추천을 봅니다.
   ========================================================================== */
(function () {
  "use strict";

  var REC_LABEL = "오늘 새 게임";
  var FALLBACK = ["reflex", "timing", "jump"];
  var site = "https://prize7777777.github.io/Games/";

  function catalog() {
    var list = window.HK_GAMES;
    return Object.prototype.toString.call(list) === "[object Array]" ? list : [];
  }

  function labelOf(id) {
    var list = catalog();
    for (var i = 0; i < list.length; i++) {
      if (list[i].id === id) return list[i].title;
    }
    return id;
  }

  /* 오늘의 추천 게임 id 3개 */
  function featuredIds() {
    var list = catalog();
    var today = HK.today();
    var arcade = [];
    for (var i = 0; i < list.length; i++) {
      if (list[i].kind === "arcade" && String(list[i].added) <= today.key) arcade.push(list[i]);
    }
    if (!arcade.length) return FALLBACK.slice();

    var newest = "";
    for (var j = 0; j < arcade.length; j++) {
      if (String(arcade[j].added) > newest) newest = String(arcade[j].added);
    }
    var batch = [];
    var rest = [];
    var rot = today.number % arcade.length;
    for (var k = 0; k < arcade.length; k++) {
      if (String(arcade[k].added) === newest) batch.push(arcade[k]);
      else rest.push(arcade[k]);
    }
    /* 같은 날 올라온 게 3개보다 적으면, 나머지는 날짜 번호로 돌려 채웁니다 */
    var spin = rest.length ? rest.slice(rot % rest.length).concat(rest.slice(0, rot % rest.length)) : [];
    var out = [];
    for (var b = 0; b < batch.length && out.length < 3; b++) out.push(batch[b].id);
    for (var s = 0; s < spin.length && out.length < 3; s++) out.push(spin[s].id);
    for (var f = 0; f < FALLBACK.length && out.length < 3; f++) {
      if (out.indexOf(FALLBACK[f]) === -1) out.push(FALLBACK[f]);
    }
    return out;
  }

  /* 오늘의 세 칸 카드에만 '오늘 새 게임' 배지를 붙입니다 */
  function markRecommendation() {
    var ids = featuredIds();
    var cards = document.querySelectorAll(".game-card[data-game-card]");
    for (var c = 0; c < cards.length; c++) {
      var card = cards[c];
      var id = card.getAttribute("data-game-card");
      var top = card.querySelector(".card-top");
      if (!top) continue;
      var badge = top.querySelector(".rec-badge");
      if (ids.indexOf(id) !== -1) {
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
    }
    return ids;
  }

  function currentStats() {
    return HK.stats(HK.today().key);
  }

  function previewText(s) {
    return featuredIds().map(function (id) {
      return labelOf(id) + " " + (s.games.indexOf(id) !== -1 ? "✅" : "⬜");
    }).join("    ");
  }

  function shareText(s) {
    var t = HK.today();
    return "하루이음 #" + t.number + " — " + s.doneToday + "/3 완료\n" +
      previewText(s) + "\n" +
      "연속 " + s.streak + "일\n" +
      site;
  }

  function render() {
    markRecommendation();
    var s = currentStats();
    var box = document.getElementById("homeResult");
    if (box) box.textContent = s.doneToday ? previewText(s) : "아직 즐긴 게임이 없어요";
  }

  function init() {
    render();
    var btn = document.getElementById("homeShare");
    if (!btn) return;
    btn.addEventListener("click", function () {
      var s = currentStats();
      if (!s.doneToday) {
        HK.toast("먼저 오늘의 게임을 하나 즐겨 주세요");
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
