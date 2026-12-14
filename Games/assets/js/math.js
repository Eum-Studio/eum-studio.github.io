/* ==========================================================================
   하루이음 — assets/js/math.js
   숫자 퍼즐: 주어진 숫자 4개로 24 만들기
   - 정답 생성: 날짜 시드 → 4개 숫자 → (1) 중복 없는 조합 (2) 풀이 가능 검증 후 출제
   - 계산은 유리수(분수)로 정확하게 처리합니다. 나눗셈도 정확한 값으로만 판정합니다.
   ========================================================================== */
(function () {
  "use strict";

  var params = new URLSearchParams(window.location.search);
  var practice = params.get("mode") === "practice";
  var today = HK.today();
  var TARGET = 24;
  var storageKey = "hk.math.state.v1";

  var tiles = [];        // [{n,d}]
  var selected = [];     // index 배열 (최대 2)
  var history = [];      // 문자열
  var undoStack = [];
  var finished = false;
  var won = false;
  var puzzleNumber = today.number;
  var solution = "";

  var els = {
    numbers: document.getElementById("mathNumbers"),
    ops: document.getElementById("mathOps"),
    history: document.getElementById("mathHistory"),
    status: document.getElementById("mathStatus"),
    undo: document.getElementById("mathUndo"),
    reset: document.getElementById("mathReset"),
    panel: document.getElementById("mathPanel"),
    modal: document.getElementById("resultModal"),
    modalEyebrow: document.getElementById("resultEyebrow"),
    modalTitle: document.getElementById("resultTitle"),
    modalEmoji: document.getElementById("resultEmoji"),
    modalLine: document.getElementById("resultLine"),
    shareBtn: document.getElementById("shareBtn")
  };

  /* --------------------------------------------------------- 유리수 */
  function gcd(a, b) { while (b) { var t = a % b; a = b; b = t; } return a || 1; }
  function rat(n, d) {
    if (d === 0) return null;
    if (d < 0) { n = -n; d = -d; }
    var g = gcd(Math.abs(n), Math.abs(d));
    return { n: n / g, d: d / g };
  }
  function isTarget(r) { return r.n === TARGET * r.d; }
  function fmt(r) { return r.d === 1 ? String(r.n) : r.n + "/" + r.d; }

  /* --------------------------------------------------------- 풀이 탐색 */
  function combine(a, b, op) {
    if (op === "+") return rat(a.n * b.d + b.n * a.d, a.d * b.d);
    if (op === "-") return rat(a.n * b.d - b.n * a.d, a.d * b.d);
    if (op === "*") return rat(a.n * b.n, a.d * b.d);
    if (op === "/") return b.n === 0 ? null : rat(a.n * b.d, a.d * b.n);
    return null;
  }

  function solveExpr(list) {
    if (list.length === 1) return isTarget(list[0].v) ? list[0].e : null;
    for (var i = 0; i < list.length; i++) {
      for (var j = i + 1; j < list.length; j++) {
        var rest = [];
        for (var k = 0; k < list.length; k++) if (k !== i && k !== j) rest.push(list[k]);
        var a = list[i], b = list[j];
        var combos = [
          { v: combine(a.v, b.v, "+"), e: "(" + a.e + " + " + b.e + ")" },
          { v: combine(a.v, b.v, "-"), e: "(" + a.e + " − " + b.e + ")" },
          { v: combine(b.v, a.v, "-"), e: "(" + b.e + " − " + a.e + ")" },
          { v: combine(a.v, b.v, "*"), e: "(" + a.e + " × " + b.e + ")" },
          { v: combine(a.v, b.v, "/"), e: "(" + a.e + " ÷ " + b.e + ")" },
          { v: combine(b.v, a.v, "/"), e: "(" + b.e + " ÷ " + a.e + ")" }
        ];
        for (var c = 0; c < combos.length; c++) {
          if (!combos[c].v) continue;
          var next = rest.concat([{ v: combos[c].v, e: combos[c].e }]);
          var found = solveExpr(next);
          if (found) return found;
        }
      }
    }
    return null;
  }

  function solvable(nums) {
    var list = nums.map(function (x) { return { v: rat(x, 1), e: String(x) }; });
    return !!solveExpr(list);
  }

  /* --------------------------------------------- 날짜 시드 문제 생성 */
  function buildUpTo(day) {
    var used = {};
    var map = {};
    for (var d = 0; d <= day; d++) {
      var rnd = HK.rng(HK.seedOf(d, 11));
      var nums = null, key = null;
      for (var attempt = 0; attempt < 400; attempt++) {
        var cand = [1 + Math.floor(rnd() * 10), 1 + Math.floor(rnd() * 10),
          1 + Math.floor(rnd() * 10), 1 + Math.floor(rnd() * 10)];
        var k = cand.slice().sort(function (a, b) { return a - b; }).join("-");
        if (used[k]) continue;
        if (!solvable(cand)) continue;
        nums = cand; key = k;
        break;
      }
      if (!nums) { nums = [1, 2, 3, 4]; key = "1-2-3-4"; }
      used[key] = true;
      map[d] = { nums: nums, key: key };
    }
    return map;
  }

  function dailyPuzzle() {
    return buildUpTo(today.dayIndex)[today.dayIndex];
  }

  function practicePuzzle() {
    for (var i = 0; i < 200; i++) {
      var n = [1 + Math.floor(Math.random() * 10), 1 + Math.floor(Math.random() * 10),
        1 + Math.floor(Math.random() * 10), 1 + Math.floor(Math.random() * 10)];
      if (solvable(n)) return { nums: n };
    }
    return { nums: [3, 3, 8, 8] };
  }

  /* ----------------------------------------------------------- 화면 */
  function render() {
    var html = "";
    for (var i = 0; i < tiles.length; i++) {
      var isSel = selected.indexOf(i) !== -1;
      html += '<button type="button" class="mtile' + (isSel ? " is-selected" : "") +
        (tiles[i].d === 1 ? "" : " is-fraction") + '" data-idx="' + i + '"' +
        (finished ? " disabled" : "") + ' aria-pressed="' + (isSel ? "true" : "false") + '">' +
        fmt(tiles[i]) + "</button>";
    }
    els.numbers.innerHTML = html;

    var ops = [["+", "+"], ["-", "−"], ["*", "×"], ["/", "÷"]];
    var opHtml = "";
    for (var o = 0; o < ops.length; o++) {
      var disabled = selected.length !== 2 || finished;
      opHtml += '<button type="button" class="mop" data-op="' + ops[o][0] + '"' +
        (disabled ? " disabled" : "") + ' aria-label="' + ops[o][1] + '">' + ops[o][1] + "</button>";
    }
    els.ops.innerHTML = opHtml;

    els.history.innerHTML = history.map(function (h) { return "<li>" + h + "</li>"; }).join("");

    if (finished) {
      els.status.textContent = won ? "24를 만들었어요!" : "24가 아니에요 · 되돌리거나 다시 풀어 보세요";
      els.status.className = "math-status " + (won ? "is-win" : "is-lose");
    } else {
      els.status.textContent = "숫자 " + tiles.length + "개 · 두 개를 골라 계산하세요";
      els.status.className = "math-status";
    }
    els.undo.disabled = undoStack.length === 0;
    els.reset.disabled = false;
  }

  function snapshot() {
    return {
      tiles: tiles.map(function (t) { return { n: t.n, d: t.d }; }),
      history: history.slice()
    };
  }

  function pushUndo() {
    undoStack.push(snapshot());
    if (undoStack.length > 30) undoStack.shift();
  }

  function restoreSnapshot(s) {
    tiles = s.tiles.map(function (t) { return { n: t.n, d: t.d }; });
    history = s.history.slice();
    selected = [];
    finished = false;
    won = false;
  }

  function checkEnd() {
    if (tiles.length !== 1) return false;
    if (isTarget(tiles[0])) {
      finished = true; won = true;
      HK.sound.play("win");
      render();
      var res = HK.markDone("math", today.key);
      save();
      HK.toast("성공! 연속 " + res.streak + "일째예요");
      setTimeout(showResult, 520);
      return true;
    }
    finished = true; won = false;
    HK.sound.play("wrong");
    render();
    return true;
  }

  function doOp(op) {
    if (finished || selected.length !== 2) return;
    var i = Math.min(selected[0], selected[1]);
    var j = Math.max(selected[0], selected[1]);
    var a = tiles[i], b = tiles[j];
    var value = combine(a, b, op);
    if (!value) { HK.toast("0으로 나눌 수는 없어요"); return; }

    pushUndo();
    var symbol = op === "+" ? "+" : op === "-" ? "−" : op === "*" ? "×" : "÷";
    history.push(fmt(a) + " " + symbol + " " + fmt(b) + " = " + fmt(value));

    var next = [];
    for (var k = 0; k < tiles.length; k++) {
      if (k === i) next.push(value);
      else if (k === j) continue;
      else next.push(tiles[k]);
    }
    tiles = next;
    selected = [];
    HK.sound.play("ok");
    render();
    save();
    checkEnd();
  }

  function toggleTile(idx) {
    if (finished) return;
    var at = selected.indexOf(idx);
    if (at !== -1) {
      selected.splice(at, 1);
    } else {
      if (selected.length >= 2) selected.shift();
      selected.push(idx);
    }
    HK.sound.play("tap");
    render();
  }

  function undo() {
    if (!undoStack.length) return;
    restoreSnapshot(undoStack.pop());
    HK.sound.play("tap");
    render();
    save();
  }

  function reset() {
    if (!tiles.length) return;
    pushUndo();
    var start = currentStart;
    tiles = start.map(function (x) { return rat(x, 1); });
    history = [];
    selected = [];
    finished = false; won = false;
    HK.sound.play("tap");
    render();
    save();
  }

  var currentStart = [];

  /* ------------------------------------------------------- 결과/공유 */
  function shareText() {
    var nums = currentStart.join(" ");
    var head = "하루이음 숫자 " + (practice ? "(연습)" : "#" + puzzleNumber) + " — " +
      (won ? "성공 " + history.length + "수" : "미완");
    return head + "\n" + nums + "\nhttps://prize7777777.github.io/Games/math.html";
  }

  function showResult() {
    els.modalEyebrow.textContent = practice ? "자유 연습" : "숫자 퍼즐 #" + puzzleNumber;
    els.modalTitle.textContent = won ? "24 완성!" : "아직 24가 아니에요";
    els.modalEmoji.textContent = won ? "🟦🟦🟦🟦" : "⬜⬜⬜⬜";
    els.modalLine.textContent = won
      ? currentStart.join(" ") + " → 24 · " + history.length + "번의 계산"
      : "정답 예시: " + (solution || "다시 도전해 보세요");
    HK.modal.open(els.modal);
  }

  /* --------------------------------------------------------- 저장 */
  function save() {
    if (practice) return;
    try {
      window.localStorage.setItem(storageKey, JSON.stringify({
        puzzle: today.dayIndex,
        tiles: tiles.map(function (t) { return [t.n, t.d]; }),
        history: history,
        finished: finished,
        won: won
      }));
    } catch (e) {}
  }

  function restore() {
    if (practice) return false;
    try {
      var raw = window.localStorage.getItem(storageKey);
      if (!raw) return false;
      var st = JSON.parse(raw);
      if (!st || st.puzzle !== today.dayIndex) return false;
      if (Array.isArray(st.tiles) && st.tiles.length) {
        tiles = st.tiles.map(function (p) { return rat(p[0], p[1]); });
        history = Array.isArray(st.history) ? st.history : [];
        finished = !!st.finished;
        won = !!st.won;
        return true;
      }
      return false;
    } catch (e) { return false; }
  }

  /* --------------------------------------------------------- 초기화 */
  function init() {
    if (!els.numbers) return;
    var puzzle = practice ? practicePuzzle() : dailyPuzzle();
    currentStart = puzzle.nums.slice();
    solution = solveExpr(currentStart.map(function (x) { return { v: rat(x, 1), e: String(x) }; })) || "";

    tiles = currentStart.map(function (x) { return rat(x, 1); });
    if (!practice) restore();

    if (practice) {
      var h = document.querySelector("[data-mode-label]");
      if (h) h.textContent = "자유 연습";
      var note = document.getElementById("practiceNote");
      if (note) note.hidden = false;
    }

    els.numbers.addEventListener("click", function (e) {
      var btn = e.target.closest("[data-idx]");
      if (!btn) return;
      toggleTile(Number(btn.getAttribute("data-idx")));
    });
    els.ops.addEventListener("click", function (e) {
      var btn = e.target.closest("[data-op]");
      if (!btn || btn.disabled) return;
      doOp(btn.getAttribute("data-op"));
    });
    els.undo.addEventListener("click", undo);
    els.reset.addEventListener("click", reset);

    if (els.shareBtn) {
      els.shareBtn.addEventListener("click", function () {
        HK.copy(shareText()).then(function (ok) {
          HK.toast(ok ? "결과를 복사했어요" : "복사가 막혔어요. 길게 눌러 복사해 주세요");
        });
      });
    }
    var reveal = document.getElementById("revealSolution");
    if (reveal) {
      reveal.addEventListener("click", function () {
        if (!solution) { HK.toast("풀이를 찾지 못했어요"); return; }
        HK.toast("예시: " + solution);
      });
    }
    var reopen = document.getElementById("reopenResult");
    if (reopen) reopen.addEventListener("click", function () {
      if (!finished) { HK.toast("아직 진행 중이에요 · 24를 만들면 결과 카드가 열립니다"); return; }
      showResult();
    });

    render();
    if (finished && won) {
      var d = document.getElementById("todayDone");
      if (d) d.hidden = false;
    }
  }

  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", init);
  else init();
})();
