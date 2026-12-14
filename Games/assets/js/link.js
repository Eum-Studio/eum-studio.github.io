/* ==========================================================================
   하루이음 — assets/js/link.js
   연결 퍼즐: 16개 항목을 4개 그룹으로 나누기 (4번의 실수 허용)
   - 하루 문제: 날짜 시드로 분류 4개 선택 → 항목 4개씩 → 16칸 섞기
   - 지난 문제와 같은 분류 조합이 나오지 않도록 이전 날짜를 모두 확인합니다.
   ========================================================================== */
(function () {
  "use strict";

  var CATS = window.HK_LINKS || [];
  var MAX_MISTAKES = 4;
  var COLORS = ["blue", "green", "amber", "violet"];
  var EMOJI = { blue: "🟦", green: "🟩", amber: "🟨", violet: "🟪" };

  var params = new URLSearchParams(window.location.search);
  var practice = params.get("mode") === "practice";
  var today = HK.today();

  var storageKey = "hk.link.state.v1";
  var puzzle = null;          // {groups:[{id,name,items,color}], tiles:[{word,catId}], order:[catId...]}
  var solved = [];            // {id,name,items,color}
  var selected = [];          // tile index
  var mistakes = 0;
  var finished = false;
  var won = false;
  var puzzleNumber = today.number;

  var els = {
    groups: document.getElementById("solvedGroups"),
    tiles: document.getElementById("linkTiles"),
    status: document.getElementById("linkStatus"),
    check: document.getElementById("linkCheck"),
    shuffleBtn: document.getElementById("linkShuffle"),
    mistakes: document.getElementById("linkMistakes"),
    modal: document.getElementById("resultModal"),
    modalEyebrow: document.getElementById("resultEyebrow"),
    modalTitle: document.getElementById("resultTitle"),
    modalEmoji: document.getElementById("resultEmoji"),
    modalLine: document.getElementById("resultLine"),
    shareBtn: document.getElementById("shareBtn")
  };

  /* ------------------------------------------------------- 문제 생성 */
  function buildUpTo(day) {
    var seen = {};
    var lastUsed = {};
    var map = {};
    for (var d = 0; d <= day; d++) {
      var rnd = HK.rng(HK.seedOf(d, 23));
      var chosen = null;
      for (var attempt = 0; attempt < 600; attempt++) {
        var order = HK.shuffle(CATS, rnd).slice(0, 4);
        var ids = order.map(function (c) { return c.id; });
        var key = ids.slice().sort().join(",");
        if (seen[key]) continue;
        var recent = false;
        for (var q = 0; q < ids.length; q++) {
          if (lastUsed[ids[q]] !== undefined && d - lastUsed[ids[q]] < 3) { recent = true; break; }
        }
        if (recent) continue;
        /* 같은 항목이 두 그룹에 겹치면 출제하지 않음 */
        var words = {};
        var dup = false;
        for (var g = 0; g < order.length; g++) {
          for (var it = 0; it < order[g].items.length; it++) {
            if (words[order[g].items[it]]) { dup = true; break; }
            words[order[g].items[it]] = 1;
          }
          if (dup) break;
        }
        if (dup) continue;
        chosen = { order: order, key: key };
        break;
      }
      if (!chosen) chosen = { order: CATS.slice(0, 4), key: CATS.slice(0, 4).map(function (c) { return c.id; }).sort().join(",") };
      chosen.order.forEach(function (c) { lastUsed[c.id] = d; });
      seen[chosen.key] = 1;
      map[d] = chosen;
    }
    return map;
  }

  function makePuzzle(dayChoice, dayIndex, salt) {
    var rnd = HK.rng(HK.seedOf(dayIndex, salt || 31));
    var groups = [];
    var tiles = [];
    for (var i = 0; i < dayChoice.order.length; i++) {
      var cat = dayChoice.order[i];
      var picked = HK.shuffle(cat.items, rnd).slice(0, 4);
      groups.push({ id: cat.id, name: cat.name, items: picked, color: COLORS[i] });
      for (var k = 0; k < picked.length; k++) tiles.push({ word: picked[k], catId: cat.id });
    }
    var shuffled = HK.shuffle(tiles, rnd);
    return { groups: groups, tiles: shuffled };
  }

  function dailyPuzzle() {
    var choice = buildUpTo(today.dayIndex)[today.dayIndex];
    return makePuzzle(choice, today.dayIndex, 31);
  }

  function practicePuzzle() {
    for (var t = 0; t < 200; t++) {
      var order = HK.shuffle(CATS, Math.random).slice(0, 4);
      var words = {}, dup = false;
      for (var g = 0; g < order.length; g++) {
        for (var i = 0; i < order[g].items.length; i++) {
          if (words[order[g].items[i]]) { dup = true; break; }
          words[order[g].items[i]] = 1;
        }
        if (dup) break;
      }
      if (dup) continue;
      return makePuzzle({ order: order }, Math.floor(Math.random() * 9999), Math.floor(Math.random() * 9999));
    }
    return makePuzzle({ order: CATS.slice(0, 4) }, 0, 31);
  }

  /* ----------------------------------------------------------- 화면 */
  function renderGroups() {
    if (!solved.length) {
      els.groups.innerHTML = '<p class="group-empty">네 개가 모이면 위에 그룹으로 쌓입니다.</p>';
      return;
    }
    els.groups.innerHTML = solved.map(function (g) {
      return '<div class="group-band g-' + g.color + '">' +
        '<p class="group-name">' + g.name + "</p>" +
        '<p class="group-items">' + g.items.join(" · ") + "</p></div>";
    }).join("");
  }

  function renderTiles() {
    var solvedIds = solved.map(function (g) { return g.id; });
    var html = "";
    for (var i = 0; i < puzzle.tiles.length; i++) {
      var t = puzzle.tiles[i];
      if (solvedIds.indexOf(t.catId) !== -1) continue;
      var isSel = selected.indexOf(i) !== -1;
      html += '<button type="button" class="tile' + (isSel ? " is-selected" : "") +
        (t.word.length >= 5 ? " is-long" : "") + '" data-idx="' + i + '"' +
        ' aria-pressed="' + (isSel ? "true" : "false") + '"' + (finished ? " disabled" : "") + ">" +
        t.word + "</button>";
    }
    els.tiles.innerHTML = html;

    var left = MAX_MISTAKES - mistakes;
    els.mistakes.innerHTML = "";
    for (var m = 0; m < MAX_MISTAKES; m++) {
      els.mistakes.innerHTML += '<span class="heart' + (m < left ? " is-on" : "") + '" aria-hidden="true">●</span>';
    }
    els.mistakes.setAttribute("aria-label", "남은 기회 " + left + "번");

    els.check.disabled = finished || selected.length !== 4;
    els.status.textContent = finished
      ? (won ? "네 그룹을 모두 찾았어요" : "기회를 모두 썼어요")
      : "선택 " + selected.length + "/4 · 남은 기회 " + left + "번";
    els.status.className = "link-status" + (finished ? (won ? " is-win" : " is-lose") : "");
  }

  function render() { renderGroups(); renderTiles(); }

  function toggleTile(idx) {
    if (finished) return;
    var at = selected.indexOf(idx);
    if (at !== -1) selected.splice(at, 1);
    else {
      if (selected.length >= 4) selected.shift();
      selected.push(idx);
    }
    HK.sound.play("tap");
    renderTiles();
  }

  function checkGroup() {
    if (finished || selected.length !== 4) return;
    var ids = selected.map(function (i) { return puzzle.tiles[i].catId; });
    var first = ids[0];
    var allSame = ids.every(function (x) { return x === first; });

    if (allSame) {
      var group = puzzle.groups.filter(function (g) { return g.id === first; })[0];
      if (!group) return;
      solved.push(group);
      selected = [];
      HK.sound.play("ok");
      render();
      save();
      if (solved.length === 4) {
        finished = true; won = true;
        HK.sound.play("win");
        render();
        var res = HK.markDone("link", today.key);
        save();
        HK.toast("완성! 연속 " + res.streak + "일째예요");
        setTimeout(showResult, 520);
      }
      return;
    }

    mistakes++;
    HK.sound.play("wrong");
    els.tiles.classList.add("is-shake");
    setTimeout(function () { els.tiles.classList.remove("is-shake"); }, 450);
    selected = [];
    render();
    save();

    if (mistakes >= MAX_MISTAKES) {
      finished = true; won = false;
      revealAll();
      save();
      var res2 = HK.markDone("link", today.key);
      HK.toast("아쉬워요 · 연속 " + res2.streak + "일째");
      setTimeout(showResult, 620);
    } else {
      HK.toast("네 개가 한 그룹이 아니에요 · " + (MAX_MISTAKES - mistakes) + "번 남았어요");
    }
  }

  function revealAll() {
    if (!puzzle) return;
    for (var i = 0; i < puzzle.groups.length; i++) {
      var g = puzzle.groups[i];
      var has = solved.some(function (s) { return s.id === g.id; });
      if (!has) solved.push(g);
    }
    renderGroups();
  }

  function shuffleTiles() {
    if (finished) return;
    puzzle.tiles = HK.shuffle(puzzle.tiles, Math.random);
    selected = [];
    HK.sound.play("tap");
    renderTiles();
  }

  /* ------------------------------------------------------- 결과/공유 */
  function shareText() {
    var order = puzzle.groups.map(function (g) {
      var found = solved.some(function (s) { return s.id === g.id; });
      return found ? EMOJI[g.color] : "⬛";
    }).join("");
    if (finished && !won) order = "⬛⬛⬛⬛";
    var head = "하루이음 연결 " + (practice ? "(연습)" : "#" + puzzleNumber) + " — " +
      (won ? solved.length + "/4" : "X/4") + " · 실수 " + mistakes;
    return head + "\n" + order + "\nhttps://prize7777777.github.io/Games/link.html";
  }

  function showResult() {
    els.modalEyebrow.textContent = practice ? "자유 연습" : "연결 퍼즐 #" + puzzleNumber;
    els.modalTitle.textContent = won ? (mistakes === 0 ? "완벽해요!" : "완성했어요!") : "아쉬워요";
    els.modalEmoji.textContent = "🟦🟩🟨🟪";
    els.modalLine.textContent = won
      ? "실수 " + mistakes + "번 · 네 그룹을 모두 찾았어요"
      : "정답은 위에 표시했어요 · 내일 다시 도전해요";
    HK.modal.open(els.modal);
  }

  /* --------------------------------------------------------- 저장 */
  function save() {
    if (practice) return;
    try {
      window.localStorage.setItem(storageKey, JSON.stringify({
        puzzle: today.dayIndex,
        solved: solved.map(function (g) { return g.id; }),
        mistakes: mistakes,
        finished: finished,
        won: won
      }));
    } catch (e) {}
  }

  function restore() {
    if (practice) return;
    try {
      var raw = window.localStorage.getItem(storageKey);
      if (!raw) return;
      var st = JSON.parse(raw);
      if (!st || st.puzzle !== today.dayIndex) return;
      mistakes = st.mistakes || 0;
      finished = !!st.finished;
      won = !!st.won;
      solved = (st.solved || []).map(function (id) {
        return puzzle.groups.filter(function (g) { return g.id === id; })[0];
      }).filter(Boolean);
    } catch (e) {}
  }

  /* --------------------------------------------------------- 초기화 */
  function init() {
    if (!els.tiles) return;
    puzzle = practice ? practicePuzzle() : dailyPuzzle();
    restore();

    if (practice) {
      var h = document.querySelector("[data-mode-label]");
      if (h) h.textContent = "자유 연습";
      var note = document.getElementById("practiceNote");
      if (note) note.hidden = false;
    }

    els.tiles.addEventListener("click", function (e) {
      var btn = e.target.closest("[data-idx]");
      if (!btn || btn.disabled) return;
      toggleTile(Number(btn.getAttribute("data-idx")));
    });
    els.check.addEventListener("click", checkGroup);
    els.shuffleBtn.addEventListener("click", shuffleTiles);
    if (els.shareBtn) {
      els.shareBtn.addEventListener("click", function () {
        HK.copy(shareText()).then(function (ok) {
          HK.toast(ok ? "결과를 복사했어요" : "복사가 막혔어요. 길게 눌러 복사해 주세요");
        });
      });
    }
    var reopen = document.getElementById("reopenResult");
    if (reopen) reopen.addEventListener("click", function () {
      if (!finished) { HK.toast("아직 진행 중이에요 · 네 그룹을 찾으면 결과가 열립니다"); return; }
      showResult();
    });

    render();
  }

  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", init);
  else init();
})();
