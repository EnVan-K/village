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

  // 📊 학급 결과: 오늘 것은 class:results, 지난날은 class:history 에 하루 요약으로 쌓음 (최대 120일·약 1.2MB까지 — 넘으면 오래된 날부터 · 선생님 컴퓨터에만)
  //   학급 보관함(class:vault)이 저장 공간을 못 쓰게 되지 않도록 크기를 묶어 둠
  //   요약 = 게임별 판 수 · 학생(별명)마다 푼/맞힌 수·게임별 판·과목별·많이 틀린 문제 10개 · 문제별 합계
  const BANK_S = {};
  const qGroup = (q, set) => {
    if (!Object.keys(BANK_S).length) [].concat(window.QUESTION_BANK || [], window.BLANK_BANK || []).forEach(b => { if (b && b.q && b.s) BANK_S[String(b.q).replace(/</g, "＜").replace(/>/g, "＞").trim()] = b.s; });
    const k = String(q || "").trim();
    if (BANK_S[k]) return BANK_S[k];
    const t = String(set || "").replace(/<[^>]*>/g, "").replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&amp;/g, "&").trim();
    return t && t !== "📘 기본 문제" ? t : "기타";
  };
  const gameOf = r => r.solo ? "solo" : r.raid ? "raid" : r.town ? "town" : r.dungeon ? "dungeon" : "race";
  function summarizeDay(R, full) {
    const S = { day: R.day, t: new Date(R.day).getTime() || Date.now(), games: {}, wins: 0, kids: {}, qs: {} };
    (R.races || []).forEach(r => {
      const g = gameOf(r); S.games[g] = (S.games[g] || 0) + 1; if (r.raid && r.win) S.wins++;
      (r.rows || []).forEach(w => {
        const k = S.kids[w.pid] = S.kids[w.pid] || { name: w.name, grade: w.grade, n: 0, right: 0, g: {}, sb: {}, wr: {} };
        k.name = w.name || k.name; k.grade = w.grade || k.grade; k.g[g] = (k.g[g] || 0) + 1;
        const items = Array.isArray(w.items) ? w.items : [];
        if (items.length) items.forEach(it => {
          const q = String(it[1] || ""), a = String(it[2] || ""), ok = !!it[3], ch = String(it[4] || ""), grp = qGroup(q, r.set);
          k.n++; if (ok) k.right++;
          const b = k.sb[grp] = k.sb[grp] || [0, 0]; b[0]++; if (ok) b[1]++;
          const key = q + "‖" + a, qq = S.qs[key] = S.qs[key] || { q, a, grp, n: 0, wrong: 0, w: {} }; qq.n++;
          if (!ok) { qq.wrong++; if (ch) qq.w[ch] = (qq.w[ch] || 0) + 1; const x = k.wr[key] = k.wr[key] || [q, a, 0, "", grp]; x[2]++; if (ch) x[3] = ch; }
        });
        else { k.n += +w.n || 0; k.right += +w.right || 0; }
      });
    });
    Object.values(S.kids).forEach(k => { k.wr = Object.values(k.wr).sort((a, b) => b[2] - a[2]).slice(0, full ? 50 : 8); });
    if (!full) { const top = Object.entries(S.qs).filter(([, q]) => q.wrong > 0).sort((a, b) => b[1].wrong - a[1].wrong).slice(0, 50); S.qs = Object.fromEntries(top); }
    return S;
  }
  function archiveDay(R) {
    if (!R || !R.day || !Array.isArray(R.races) || !R.races.length) return;
    const H = Store.load("class:history", []) || [];
    if (H.some(h => h.day === R.day)) return;
    H.push(summarizeDay(R)); H.sort((a, b) => a.t - b.t);
    while (H.length > 120) H.shift();
    while (H.length > 1 && JSON.stringify(H).length > 1.2e6) H.shift();
    for (let i = 0; i < 60; i++) { try { localStorage.setItem("class:history", JSON.stringify(H)); return; } catch (e) { if (H.length <= 1) return; H.shift(); } }   // 가득 차면 오래된 날부터 버림
  }
  function classResults() {
    const today = new Date().toDateString(); let R = Store.load("class:results", null);
    if (R && R.day !== today) { archiveDay(R); R = null; }
    return R || { day: today, races: [], kids: {}, qs: {} };
  }
  // 💾 학급 백업 (선생님 컴퓨터): 보관함·지난 기록·오늘 결과·문제 세트·설정을 파일 하나로 · 불러오면 합침
  //   자동 백업(크롬·엣지): 한 번 파일을 골라 두면 기록이 바뀔 때마다 그 파일에 다시 씀 (IndexedDB에 파일 손잡이 보관)
  const Backup = (() => {
    const KEYS = ["class:vault", "class:history", "class:results", "class:cfg", "edu:sets", "raid:cfg", "town:cfg", "town:homes"];
    const AT = "class:backupAt", AUTO = "class:autoBackup";
    const raw = k => { try { return localStorage.getItem(k); } catch (e) { return null; } };
    function make() { const data = {}; KEYS.forEach(k => { const v = raw(k); if (v != null) try { data[k] = JSON.parse(v); } catch (e) {} }); return { kind: "class-backup", v: 1, saved: Date.now(), data }; }
    const sig = () => { let h = 0; const t = KEYS.map(k => raw(k) || "").join("\u0001"); for (let i = 0; i < t.length; i++) h = (h * 31 + t.charCodeAt(i)) | 0; return t.length + ":" + h; };
    function stats() {
      const V = Store.load("class:vault", {}) || {}, H = Store.load("class:history", []) || [], S = Store.load("edu:sets", []) || [];
      return { nicks: Object.values(V).filter(v => v && v.meta).length, days: H.length, sets: S.length };
    }
    function usage() {   // 이 주소(envan-k.github.io)가 쓰는 저장 공간 — 브라우저 한도는 보통 약 5MB
      let all = 0; const by = {}; try { for (let i = 0; i < localStorage.length; i++) { const k = localStorage.key(i), n = (k.length + (localStorage.getItem(k) || "").length) * 2; all += n; const g = k === "class:vault" ? "vault" : k === "class:history" ? "history" : k.startsWith("edu:") || k.startsWith("class:") || k.startsWith("raid:") || k.startsWith("town:") ? "class" : "players"; by[g] = (by[g] || 0) + n; } } catch (e) {}
      return { all, by, limit: 5 * 1024 * 1024 };
    }
    const fname = () => `학급백업-${new Date().toISOString().slice(0, 10)}.json`;
    function download(obj) {
      const a = document.createElement("a"); a.href = URL.createObjectURL(new Blob([JSON.stringify(obj || make())], { type: "application/json" })); a.download = fname();
      document.body.appendChild(a); a.click(); setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 1500);
      Store.save(AT, Date.now());
    }
    // 불러오기: 지우지 않고 합침 — 같은 별명은 더 최근 것, 지난 기록은 없는 날만, 문제 세트는 없는 것만(같으면 더 최근에 고친 것)
    function merge(d) {
      if (d && d.kind === "class-vault" && d.vault) d = { kind: "class-backup", data: { "class:vault": d.vault } };   // 예전 '보관함 파일'도 받음
      if (!d || d.kind !== "class-backup" || !d.data) throw new Error("학급 백업 파일이 아니에요");
      const D = d.data, n = { nicks: 0, days: 0, sets: 0 };
      if (D["class:vault"] && typeof D["class:vault"] === "object") { const V = Store.load("class:vault", {}) || {};
        for (const [pid, v] of Object.entries(D["class:vault"])) if (v && v.meta && v.meta.id === pid && (!V[pid] || (v.at || 0) > (V[pid].at || 0))) { V[pid] = v; n.nicks++; }
        localStorage.setItem("class:vault", JSON.stringify(V)); }
      if (Array.isArray(D["class:history"])) { const H = Store.load("class:history", []) || [];
        D["class:history"].forEach(h => { if (h && h.day && h.kids && !H.some(x => x.day === h.day)) { H.push(h); n.days++; } });
        H.sort((a, b) => (a.t || 0) - (b.t || 0)); while (H.length > 120) H.shift(); while (H.length > 1 && JSON.stringify(H).length > 1.2e6) H.shift();
        localStorage.setItem("class:history", JSON.stringify(H)); }
      if (Array.isArray(D["edu:sets"])) { const S = Store.load("edu:sets", []) || [];
        D["edu:sets"].forEach(s => { if (!s || !s.id || !Array.isArray(s.qs)) return; const i = S.findIndex(x => x.id === s.id);
          if (i < 0) { S.push(s); n.sets++; } else if ((s.updated || 0) > (S[i].updated || 0)) { S[i] = s; n.sets++; } });
        localStorage.setItem("edu:sets", JSON.stringify(S)); }
      const today = new Date().toDateString(), R = D["class:results"], L = Store.load("class:results", null);
      if (R && R.day === today && (!L || L.day !== today || !(L.races || []).length)) Store.save("class:results", R);
      ["class:cfg", "raid:cfg", "town:cfg", "town:homes"].forEach(k => { if (D[k] != null && raw(k) == null) Store.save(k, D[k]); });
      return n;
    }
    // ── 자동 백업 파일 ──
    const can = () => typeof window.showSaveFilePicker === "function" && typeof indexedDB !== "undefined";
    const idb = (mode, fn) => new Promise((res, rej) => { const o = indexedDB.open("edu-backup", 1); o.onupgradeneeded = () => o.result.createObjectStore("h"); o.onerror = () => rej(o.error);
      o.onsuccess = () => { const tx = o.result.transaction("h", mode), st = tx.objectStore("h"), r = fn(st); tx.oncomplete = () => res(r && r.result); tx.onerror = () => rej(tx.error); }; });
    let handle = null, state = "off", lastSig = "", timer = 0; const subs = new Set();
    const emit = () => subs.forEach(f => { try { f(state); } catch (e) {} });
    async function write() {
      if (!handle || state !== "on") return false;
      try { const w = await handle.createWritable(); await w.write(JSON.stringify(make())); await w.close(); lastSig = sig(); Store.save(AUTO, { at: Date.now(), name: handle.name }); return true; }
      catch (e) { state = "need"; emit(); return false; }
    }
    const loop = () => { clearInterval(timer); timer = setInterval(() => { if (state === "on" && sig() !== lastSig) write(); }, 45000); };
    async function init() {   // 페이지가 열릴 때: 전에 고른 파일이 있으면 이어서 (권한이 남아 있으면 바로, 아니면 '다시 켜기' 한 번)
      if (!can()) { state = "nosupport"; emit(); return state; }
      try { handle = await idb("readonly", st => st.get("file")); } catch (e) { handle = null; }
      if (!handle) { state = "off"; emit(); return state; }
      let p = "prompt"; try { p = await handle.queryPermission({ mode: "readwrite" }); } catch (e) {}
      state = p === "granted" ? "on" : "need"; emit(); if (state === "on") { loop(); write(); }
      return state;
    }
    async function turnOn() {   // 단추를 눌렀을 때만 (브라우저가 파일 창·권한 창을 띄움)
      if (!can()) return false;
      try {
        if (handle && state === "need") { if ((await handle.requestPermission({ mode: "readwrite" })) !== "granted") return false; }
        else { handle = await window.showSaveFilePicker({ suggestedName: "학급백업-자동.json", types: [{ description: "학급 백업", accept: { "application/json": [".json"] } }] }); await idb("readwrite", st => st.put(handle, "file")); }
        state = "on"; loop(); const ok = await write(); if (ok) Store.save(AT, Date.now()); emit(); return ok;
      } catch (e) { return false; }
    }
    async function turnOff() { clearInterval(timer); handle = null; state = "off"; try { await idb("readwrite", st => st.delete("file")); } catch (e) {} Store.clear(AUTO); emit(); }
    // 자동 백업이 켜져 있으면 쓸 때마다 '마지막 백업'도 그 시각
    const lastAt = () => Math.max(+Store.load(AT, 0) || 0, +((Store.load(AUTO, null) || {}).at) || 0);
    return { KEYS, make, merge, download, stats, usage, can, init, turnOn, turnOff, write, lastAt, get state() { return state; }, get fileName() { return handle ? handle.name : ""; }, on: f => subs.add(f) };
  })();
  window.Game = { Store, QuizEngine, showQuiz, toast, renderBoxes, shuffle, el, classResults, archiveDay, summarizeDay, qGroup, Backup };
})();
