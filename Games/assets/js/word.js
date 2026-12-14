/* ==========================================================================
   하루이음 — assets/js/word.js
   낱말 퍼즐: 3음절 낱말을 6번 안에 맞히기, 자모 단위 색 피드백 (자체 구현)
   ========================================================================== */
(function () {
  "use strict";

  var WORDS = window.HK_WORDS || [];
  var Tries = 6;
  var CHO = "ㄱㄲㄴㄷㄸㄹㅁㅂㅃㅅㅆㅇㅈㅉㅊㅋㅌㅍㅎ";
  var JUNG = "ㅏㅐㅑㅒㅓㅔㅕㅖㅗㅘㅙㅚㅛㅜㅝㅞㅟㅠㅡㅢㅣ";
  var JONG = ["", "ㄱ", "ㄲ", "ㄳ", "ㄴ", "ㄵ", "ㄶ", "ㄷ", "ㄹ", "ㄺ", "ㄻ", "ㄼ", "ㄽ", "ㄾ", "ㄿ", "ㅀ",
    "ㅁ", "ㅂ", "ㅄ", "ㅅ", "ㅆ", "ㅇ", "ㅈ", "ㅊ", "ㅋ", "ㅌ", "ㅍ", "ㅎ"];

  var params = new URLSearchParams(window.location.search);
  var practice = params.get("mode") === "practice";
  var today = HK.today();

  var storageKey = "hk.word.state.v1";
  var answer = "";
  var answerCat = "";
  var puzzleNumber = today.number;
  var guesses = [];
  var finished = false;
  var won = false;

  var els = {
    grid: document.getElementById("wordGrid"),
    form: document.getElementById("guessForm"),
    input: document.getElementById("guessInput"),
    submit: document.getElementById("guessSubmit"),
    status: document.getElementById("wordStatus"),
    hint: document.getElementById("wordHint"),
    panel: document.getElementById("wordPanel"),
    modal: document.getElementById("resultModal"),
    modalTitle: document.getElementById("resultTitle"),
    modalEyebrow: document.getElementById("resultEyebrow"),
    modalEmoji: document.getElementById("resultEmoji"),
    modalLine: document.getElementById("resultLine"),
    shareBtn: document.getElementById("shareBtn"),
    newBtn: document.getElementById("newPuzzleBtn")
  };

  /* ------------------------------------------------------- 낱말 선택 */
  function dailyWord() {
    /* 고정 시드로 만든 순열 → 풀이 소진 전까지 같은 낱말이 다시 나오지 않습니다. */
    var n = WORDS.length;
    if (!n) return null;
    var perm = HK.shuffle(range(n), HK.rng(20260101));
    var entry = WORDS[perm[today.dayIndex % n]];
    return { w: entry[0], cat: entry[1] };
  }

  function range(n) { var a = []; for (var i = 0; i < n; i++) a.push(i); return a; }

  function practiceWord() {
    var idx = Math.floor(Math.random() * WORDS.length);
    return { w: WORDS[idx][0], cat: WORDS[idx][1] };
  }

  /* ---------------------------------------------------- 한글 분해 */
  function decompose(syllable) {
    var code = syllable.charCodeAt(0) - 0xAC00;
    if (code < 0 || code > 11171) return null;
    return {
      cho: CHO.charAt(Math.floor(code / 588)),
      jung: JUNG.charAt(Math.floor((code % 588) / 28)),
      jong: JONG[code % 28]
    };
  }

  function isHangulSyllable(ch) {
    var c = ch.charCodeAt(0);
    return c >= 0xAC00 && c <= 0xD7A3;
  }

  function normalize(raw) {
    return (raw || "").replace(/\s+/g, "").trim();
  }

  function validGuess(word) {
    if (word.length !== 3) return false;
    for (var i = 0; i < word.length; i++) if (!isHangulSyllable(word.charAt(i))) return false;
    return true;
  }

  /* --------------------------------------------- 자모 단위 피드백 계산 */
  function evaluate(guessWord, answerWord) {
    var g = [], a = [];
    for (var i = 0; i < 3; i++) { g.push(decompose(guessWord.charAt(i))); a.push(decompose(answerWord.charAt(i))); }

    var slots = ["cho", "jung", "jong"];
    var result = [];
    for (var r = 0; r < 3; r++) {
      result.push({
        cho: "none", jung: "none", jong: "none",
        exact: guessWord.charAt(r) === answerWord.charAt(r)
      });
    }

    for (var s = 0; s < slots.length; s++) {
      var slot = slots[s];
      var pool = [];
      for (var p = 0; p < 3; p++) pool.push(g[p][slot]);
      var answerPool = [];
      for (var p2 = 0; p2 < 3; p2++) answerPool.push(a[p2][slot]);

      /* 1) 정확한 자리 (받침이 없는 경우는 중립 표시) */
      for (var k = 0; k < 3; k++) {
        var gv = g[k][slot], av = a[k][slot];
        if (!gv) { result[k][slot] = "empty"; pool[k] = null; continue; }
        if (gv === av) {
          result[k][slot] = "ok";
          pool[k] = null;
          for (var z = 0; z < answerPool.length; z++) {
            if (answerPool[z] === gv) { answerPool[z] = null; break; }
          }
        }
      }
      /* 2) 다른 자리에 존재 */
      for (var m = 0; m < 3; m++) {
        if (result[m][slot] !== "none") continue;
        var target = g[m][slot];
        if (!target) { result[m][slot] = "empty"; continue; }
        for (var q = 0; q < answerPool.length; q++) {
          if (answerPool[q] !== null && answerPool[q] === target) {
            result[m][slot] = "near";
            answerPool[q] = null;
            break;
          }
        }
      }
    }
    return result;
  }

  function syllableMark(cell) {
    if (cell.exact) return "🟩";
    if (cell.cho === "none" && cell.jung === "none" && cell.jong === "none") return "⬜";
    if (cell.cho === "none" && cell.jung === "none" && cell.jong === "empty") return "⬜";
    return "🟨";
  }

  /* ----------------------------------------------------------- 화면 */
  function renderGrid() {
    var html = "";
    for (var r = 0; r < Tries; r++) {
      html += '<div class="wrow">';
      for (var c = 0; c < 3; c++) {
        if (r < guesses.length) {
          var g = guesses[r];
          var ev = evaluate(g, answer);
          var parts = decompose(g.charAt(c));
          html += '<div class="cell is-filled">' +
            '<div class="syl">' + g.charAt(c) + "</div>" +
            '<div class="jamo">' +
            '<span class="j j-cho ' + ev[c].cho + '">' + parts.cho + "</span>" +
            '<span class="j j-jung ' + ev[c].jung + '">' + parts.jung + "</span>" +
            '<span class="j j-jong ' + ev[c].jong + '">' + (parts.jong || "·") + "</span>" +
            "</div></div>";
        } else if (r === guesses.length && !finished) {
          html += '<div class="cell is-active"><div class="syl muted">·</div></div>';
        } else {
          html += '<div class="cell"><div class="syl muted">·</div></div>';
        }
      }
      html += "</div>";
    }
    els.grid.innerHTML = html;
  }

  function updateStatus() {
    if (finished) {
      els.status.textContent = won ? "정답을 맞혔어요 · 남은 시도 " + (Tries - guesses.length) + "회" : "정답은 " + answer + " 였어요";
      els.status.className = "word-status " + (won ? "is-win" : "is-lose");
    } else {
      els.status.textContent = "남은 시도 " + (Tries - guesses.length) + "회 · 3음절 낱말";
      els.status.className = "word-status";
    }
    els.hint.textContent = "힌트: " + answerCat;
  }

  function setInputEnabled(on) {
    els.input.disabled = !on;
    els.submit.disabled = !on;
    if (on) { try { els.input.focus({ preventScroll: true }); } catch (e) { els.input.focus(); } }
  }

  function renderEmoji() {
    var rows = [];
    for (var i = 0; i < guesses.length; i++) {
      var ev = evaluate(guesses[i], answer);
      var line = "";
      for (var c = 0; c < 3; c++) line += syllableMark(ev[c]);
      rows.push(line);
    }
    return rows.join("\n");
  }

  function shareText() {
    var head = "하루이음 낱말 " + (practice ? "(연습)" : "#" + puzzleNumber) + " " +
      (won ? guesses.length + "/" + Tries : "X/" + Tries);
    return head + "\n" + renderEmoji() + "\n" + "https://prize7777777.github.io/Games/word.html";
  }

  function showResult() {
    els.modalEyebrow.textContent = practice ? "자유 연습" : "낱말 퍼즐 #" + puzzleNumber;
    els.modalTitle.textContent = won ? (guesses.length <= 2 ? "번쩍이네요!" : "정답이에요!") : "아쉬워요";
    els.modalEmoji.textContent = renderEmoji();
    els.modalLine.textContent = won
      ? answer + " · " + guesses.length + "번 만에 맞혔어요"
      : "정답은 " + answer + " · 내일 새 낱말로 다시 만나요";
    HK.modal.open(els.modal);
  }

  /* --------------------------------------------------------- 저장/복원 */
  function save() {
    if (practice) return;
    try {
      window.localStorage.setItem(storageKey, JSON.stringify({
        key: today.key, puzzle: today.dayIndex, guesses: guesses, won: won, finished: finished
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
      guesses = Array.isArray(st.guesses) ? st.guesses : [];
      finished = !!st.finished;
      won = !!st.won;
      return true;
    } catch (e) { return false; }
  }

  /* ----------------------------------------------------------- 제출 */
  function submitGuess() {
    if (finished) return;
    var word = normalize(els.input.value);
    if (!validGuess(word)) {
      HK.sound.play("wrong");
      els.input.classList.add("is-shake");
      setTimeout(function () { els.input.classList.remove("is-shake"); }, 420);
      HK.toast("한글 3음절 낱말을 입력해 주세요");
      return;
    }
    if (guesses.indexOf(word) !== -1) {
      HK.toast("이미 넣은 낱말이에요");
      return;
    }
    guesses.push(word);
    els.input.value = "";

    var ev = evaluate(word, answer);
    var exact = 0, near = 0;
    for (var c = 0; c < 3; c++) {
      if (ev[c].exact) exact++;
      else if (ev[c].cho !== "none" || ev[c].jung !== "none" ||
               (ev[c].jong !== "none" && ev[c].jong !== "empty")) near++;
    }

    if (word === answer) {
      finished = true; won = true;
      HK.sound.play("win");
    } else if (guesses.length >= Tries) {
      finished = true; won = false;
      HK.sound.play("wrong");
    } else {
      HK.sound.play(exact > 0 ? "ok" : near > 0 ? "near" : "tap");
    }

    renderGrid();
    updateStatus();
    save();

    if (finished) {
      setInputEnabled(false);
      var res = HK.markDone("word", today.key);
      HK.toast(won ? "정답! 연속 " + res.streak + "일째예요" : "오늘의 낱말은 " + answer);
      setTimeout(showResult, 520);
    } else {
      setInputEnabled(true);
    }
  }

  function startNewPractice() {
    var p = practiceWord();
    answer = p.w; answerCat = p.cat;
    guesses = []; finished = false; won = false;
    puzzleNumber = 0;
    els.input.value = "";
    renderGrid(); updateStatus(); setInputEnabled(true);
    HK.modal.close(els.modal);
  }

  /* ----------------------------------------------------------- 초기화 */
  function init() {
    if (!els.grid) return;
    if (practice) {
      var p = practiceWord();
      answer = p.w; answerCat = p.cat;
      var h = document.querySelector("[data-mode-label]");
      if (h) h.textContent = "자유 연습";
      var note = document.getElementById("practiceNote");
      if (note) note.hidden = false;
    } else {
      var d = dailyWord();
      answer = d.w; answerCat = d.cat;
      restore();
    }

    renderGrid();
    updateStatus();
    setInputEnabled(!finished);

    els.form.addEventListener("submit", function (e) { e.preventDefault(); submitGuess(); });
    els.input.addEventListener("input", function () {
      if (this.value.length > 6) this.value = this.value.slice(0, 6);
    });
    els.input.addEventListener("keydown", function (e) {
      if (e.key === "Enter") { e.preventDefault(); submitGuess(); }
    });

    if (els.shareBtn) {
      els.shareBtn.addEventListener("click", function () {
        HK.copy(shareText()).then(function (ok) {
          HK.toast(ok ? "결과를 복사했어요" : "복사가 막혔어요. 길게 눌러 복사해 주세요");
        });
      });
    }
    if (els.newBtn) els.newBtn.addEventListener("click", startNewPractice);

    var reopen = document.getElementById("reopenResult");
    if (reopen) reopen.addEventListener("click", function () {
      if (!finished) { HK.toast("아직 진행 중이에요 · 여섯 번의 기회를 다 쓰면 결과가 열립니다"); return; }
      showResult();
    });

    if (finished) {
      var p2 = document.getElementById("todayDone");
      if (p2) p2.hidden = false;
    }
  }

  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", init);
  else init();
})();
