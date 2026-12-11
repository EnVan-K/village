/*
 * 세 데모가 함께 쓰는 엔진
 *  - QuizEngine : 라이트너(Leitner) 상자 방식 간격 반복. 틀린 문제는 1번 상자로 돌아가 곧 다시 나오고,
 *                 맞힐수록 높은 상자로 올라가 점점 드물게 나옵니다. (데모에서는 '문제 수'를 시간 단위로 사용)
 *  - showQuiz   : 문제 팝업. Promise<boolean>(정답 여부)을 돌려줍니다.
 *  - Store      : localStorage 저장 (사용 불가 환경에서도 게임이 돌아가도록 try/catch)
 */
(function () {
  const Store = {
    load(key, fallback) {
      try { const v = localStorage.getItem(key); return v ? JSON.parse(v) : fallback; } catch (e) { return fallback; }
    },
    save(key, value) { try { localStorage.setItem(key, JSON.stringify(value)); } catch (e) {} },
    clear(key) { try { localStorage.removeItem(key); } catch (e) {} }
  };

  // 상자별 다음 출제까지의 간격(문제 수). 상자 5 = 마스터
  const INTERVAL = [0, 3, 6, 10, 18, 30];

  class QuizEngine {
    constructor(key, bank) {   // bank를 주면 그 문제들로(선생님 문제 세트), 없으면 공용 문제은행
      this.key = key + ":srs";
      this.bank = (bank || window.QUESTION_BANK).map((q, i) => Object.assign({ id: i }, q));
      const saved = Store.load(this.key, null);
      this.turn = saved ? saved.turn : 0;
      this.cards = saved ? saved.cards : {};
      this.lastId = -1;
    }
    card(id) { return this.cards[id] || { box: 0, due: 0, right: 0, wrong: 0 }; }
    next(filter) {
      this.turn++;
      let pool = this.bank.filter(q => q.id !== this.lastId && (!filter || filter(q)));
      if (!pool.length) pool = this.bank.filter(q => q.id !== this.lastId);
      const rnd = a => a[Math.floor(Math.random() * a.length)];
      const due = pool.filter(q => this.card(q.id).box > 0 && this.card(q.id).due <= this.turn);
      const dueWrong = due.filter(q => this.card(q.id).box === 1);
      const fresh = pool.filter(q => this.card(q.id).box === 0);
      let pick;
      if (dueWrong.length) pick = rnd(dueWrong);                        // 1) 기한이 된 '틀린 문제'가 최우선
      else if (fresh.length && (!due.length || Math.random() < 0.6)) pick = rnd(fresh); // 2) 새 문제를 꾸준히 섞기
      else if (due.length) {                                             // 3) 기한이 된 복습 카드(낮은 상자부터)
        const minBox = Math.min(...due.map(q => this.card(q.id).box));
        pick = rnd(due.filter(q => this.card(q.id).box === minBox));
      } else pick = pool.slice().sort((x, y) => this.card(x.id).due - this.card(y.id).due)[0]; // 4) 가장 가까운 카드
      this.lastId = pick.id;
      return pick;
    }
    record(q, ok) {
      const c = this.card(q.id);
      // 처음 보자마자 맞히면 바로 3번 상자(한참 뒤 확인), 틀리면 1번 상자(곧 다시)
      c.box = ok ? (c.box === 0 ? 3 : Math.min(5, c.box + 1)) : 1;
      c.due = this.turn + INTERVAL[c.box];
      ok ? c.right++ : c.wrong++;
      this.cards[q.id] = c;
      Store.save(this.key, { turn: this.turn, cards: this.cards });
    }
    boxes() {
      const b = [0, 0, 0, 0, 0, 0];
      this.bank.forEach(q => b[this.card(q.id).box]++);
      return b; // b[0]=안 본 문제, b[1..5]
    }
    reviewList() { return this.bank.filter(q => this.card(q.id).box === 1); }
    reset() { this.turn = 0; this.cards = {}; Store.clear(this.key); }
  }

  function el(tag, cls, html) {
    const e = document.createElement(tag);
    if (cls) e.className = cls;
    if (html !== undefined) e.innerHTML = html;
    return e;
  }

  function shuffle(a) {
    a = a.slice();
    for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; }
    return a;
  }

  // 문제 팝업
  function showQuiz(q, opts) {
    opts = opts || {};
    return new Promise(resolve => {
      const back = el("div", "quiz-back");
      const box = el("div", "quiz-box");
      if (opts.title) box.appendChild(el("div", "quiz-title", opts.title));
      box.appendChild(el("div", "quiz-subject", q.s));
      box.appendChild(el("div", "quiz-q", q.q));
      const list = el("div", "quiz-choices");
      const order = shuffle(q.c.map((t, i) => i));
      let answered = false;
      order.forEach(i => {
        const b = el("button", "quiz-choice", q.c[i]);
        b.onclick = () => {
          if (answered) return;
          answered = true;
          const ok = i === q.a;
          [...list.children].forEach(x => (x.disabled = true));
          b.classList.add(ok ? "right" : "wrong");
          list.children[order.indexOf(q.a)].classList.add("right");
          const fb = el("div", "quiz-feedback " + (ok ? "ok" : "no"),
            (ok ? (opts.okText || "정답!") : (opts.noText || "아쉬워요! 이 문제는 복습 상자에 들어가요.")) +
            (q.e ? `<div class="quiz-explain">💡 ${q.e}</div>` : ""));
          box.appendChild(fb);
          const go = el("button", "btn primary quiz-next", "계속하기");
          go.onclick = () => { back.remove(); resolve(ok); };
          box.appendChild(go);
          go.focus();
        };
        list.appendChild(b);
      });
      box.appendChild(list);
      back.appendChild(box);
      document.body.appendChild(back);
    });
  }

  function toast(msg) {
    const t = el("div", "toast", msg);
    document.body.appendChild(t);
    setTimeout(() => t.classList.add("show"), 10);
    setTimeout(() => { t.classList.remove("show"); setTimeout(() => t.remove(), 300); }, 1800);
  }

  function renderBoxes(container, engine) {
    const b = engine.boxes();
    const names = ["새 문제", "📦1 복습", "📦2", "📦3", "📦4", "⭐마스터"];
    container.innerHTML = b.map((n, i) =>
      `<div class="srs-box b${i}"><div class="srs-n">${n}</div><div class="srs-l">${names[i]}</div></div>`).join("");
  }

  // 방이 열려 있는 동안 TV 컴퓨터 화면이 꺼지거나 잠들지 않게 (지원하는 브라우저만 · 탭을 다시 보면 다시 요청)
  const KeepAwake = { want: false, lock: null,
    async on() { this.want = true; try { if (!this.lock && navigator.wakeLock && document.visibilityState === "visible") { this.lock = await navigator.wakeLock.request("screen"); this.lock.addEventListener("release", () => { this.lock = null; }); } } catch (e) {} },
    off() { this.want = false; try { if (this.lock) this.lock.release(); } catch (e) {} this.lock = null; } };
  document.addEventListener("visibilitychange", () => { if (KeepAwake.want && document.visibilityState === "visible") KeepAwake.on(); });
  window.KeepAwake = KeepAwake;

  window.Game = { Store, QuizEngine, showQuiz, toast, renderBoxes, shuffle, el };
})();
