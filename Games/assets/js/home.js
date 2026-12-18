/* ==========================================================================
   하루이음 — assets/js/home.js
   허브 홈: 오늘의 세 칸(동적 게임 추천) + 진행 상황 요약 + 결과 복사
   --------------------------------------------------------------------------
   * 오늘의 추천은 data/games.js(HK_GAMES)에서 정합니다. 오늘 이전 가장 최근
     날짜(added)에 올라온 동적 게임을 먼저 고르고, 3개가 모자라면 최근 동적 게임
     (카탈로그 순서)으로 채워 세 칸을 만듭니다. 같은 날 접속한 사람은 같은 추천을 봅니다.
   ========================================================================== */
(function () {
  "use strict";

  var REC_LABEL = "오늘 새 게임";
  var REC_FILL = "오늘의 추천";
  var FALLBACK = ["reflex", "timing", "jump"];
  var site = "https://eum-studio.github.io/Games/";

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

  /* 오늘의 추천 게임 id 3개 — 최신 배치를 먼저, 모자라면 최근 순(카탈로그 순서)으로 채움 */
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
    for (var k = 0; k < arcade.length; k++) {
      if (String(arcade[k].added) === newest) batch.push(arcade[k]);
      else rest.push(arcade[k]);
    }
    var out = [];
    for (var b = 0; b < batch.length && out.length < 3; b++) out.push(batch[b].id);
    for (var s = 0; s < rest.length && out.length < 3; s++) out.push(rest[s].id);
    for (var f = 0; f < FALLBACK.length && out.length < 3; f++) {
      if (out.indexOf(FALLBACK[f]) === -1) out.push(FALLBACK[f]);
    }
    return out;
  }

  /* 오늘 새로 올라온 게임 id — 추천 카드 중 배지를 '오늘 새 게임'으로 구분 */
  function newestIds() {
    var list = catalog();
    var today = HK.today();
    var newest = "";
    for (var i = 0; i < list.length; i++) {
      if (list[i].kind === "arcade" && String(list[i].added) <= today.key && String(list[i].added) > newest) {
        newest = String(list[i].added);
      }
    }
    var out = [];
    for (var j = 0; j < list.length; j++) {
      if (list[j].kind === "arcade" && String(list[j].added) === newest) out.push(list[j].id);
    }
    return out;
  }

  /* 오늘의 세 칸 카드에만 배지를 붙입니다 (새 게임 / 최근 추천) */
  function markRecommendation() {
    var ids = featuredIds();
    var fresh = newestIds();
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
          var num = top.querySelector(".game-num");
          if (num && num.nextSibling) top.insertBefore(badge, num.nextSibling);
          else top.appendChild(badge);
        }
        badge.textContent = fresh.indexOf(id) !== -1 ? REC_LABEL : REC_FILL;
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
