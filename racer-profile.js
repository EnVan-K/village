/*
 * 정답 레이싱 — "누가 달리나요?" (별명 프로필)
 *  - 실명 없이 낱말을 골라 별명을 만듦 (예: 용감한 수달 7). 학생이 글자를 직접 치지 않음
 *  - 한 기기에 여러 별명 보관, 비밀 숫자 4자리로 내 기록 지키기
 *  - (12-11) "나만 쓰는 기기(다음부터 바로 시작)"는 없앰: 학교 공용 태블릿에서 다음 학생이 앞 학생으로 시작하는 일이 생겨서.
 *    같은 탭 안에서 게임 사이를 옮겨 다닐 때만 다시 고르지 않음(sessionStorage)
 *  - 기록은 별명마다 따로: localStorage "demo-racer:p:<별명ID>:..." 아래에 저장
 */
(function () {
  const { Store } = window.Game;
  const KEY = "demo-racer:players", SOLO = "demo-racer:solo", CUR = "demo-racer:pid", MAX = 40;
  const ADJ = ["용감한", "신나는", "반짝이는", "씩씩한", "날쌘", "행복한", "똑똑한", "엉뚱한", "느긋한", "튼튼한", "다정한", "꿈꾸는", "빛나는", "재빠른", "명랑한",
    "당당한", "귀여운", "멋진", "슬기로운", "즐거운", "포근한", "상냥한", "힘찬", "노래하는", "춤추는", "웃는", "차분한", "부지런한", "씽씽한", "든든한"];
  const ANI = [["수달", "🦦"], ["토끼", "🐰"], ["거북", "🐢"], ["펭귄", "🐧"], ["여우", "🦊"], ["판다", "🐼"], ["코알라", "🐨"], ["사자", "🦁"], ["호랑이", "🐯"], ["고양이", "🐱"],
    ["강아지", "🐶"], ["다람쥐", "🐿️"], ["부엉이", "🦉"], ["돌고래", "🐬"], ["고래", "🐳"], ["기린", "🦒"], ["코끼리", "🐘"], ["하마", "🦛"], ["공룡", "🦖"], ["문어", "🐙"],
    ["병아리", "🐥"], ["오리", "🦆"], ["앵무새", "🦜"], ["고슴도치", "🦔"], ["너구리", "🦝"], ["곰", "🐻"], ["원숭이", "🐵"], ["햄스터", "🐹"], ["나비", "🦋"], ["꿀벌", "🐝"],
    ["개구리", "🐸"], ["상어", "🦈"], ["유니콘", "🦄"], ["용", "🐉"], ["알파카", "🦙"], ["물개", "🦭"], ["얼룩말", "🦓"], ["사슴", "🦌"]];
  const emojiOf = name => (ANI.find(a => a[0] === name) || ["", "🙂"])[1];
  const nick = p => `${p.adj} ${p.ani} ${p.num}`;
  const hash = (id, pin) => { let h = 2166136261; for (const c of id + "|" + pin) { h ^= c.charCodeAt(0); h = Math.imul(h, 16777619) >>> 0; } return h.toString(36); };   // 친구가 장난으로 못 쓰게 하는 잠금(보안용 비밀번호 아님)
  const pickN = (arr, n) => { const a = arr.slice(); for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a.slice(0, n); };
  const canSave = (() => { try { localStorage.setItem("demo-racer:test", "1"); localStorage.removeItem("demo-racer:test"); return true; } catch (e) { return false; } })();
  const list = () => Store.load(KEY, []);
  const saveList = l => Store.save(KEY, l);

  // 예전(별명 기능 전) 기록이 있으면 첫 별명으로 옮겨 줌
  const OLD = ["demo-racer:profile", "demo-racer:srs", "demo-racer:track", "demo-racer:set"];
  const hasOld = () => { try { return OLD.some(k => localStorage.getItem(k) != null); } catch (e) { return false; } };
  function migrate(pid) {
    try {
      const ns = `demo-racer:p:${pid}:`;
      for (const k of Object.keys(localStorage)) {
        if (k.startsWith("demo-racer:p:") || !k.startsWith("demo-racer:")) continue;
        const rest = k.slice("demo-racer:".length);
        if (rest === "profile" || rest === "srs" || rest === "track" || rest === "set" || rest.startsWith("best:") || (rest.startsWith("set:") && rest.endsWith(":srs"))) {
          localStorage.setItem(ns + rest, localStorage.getItem(k)); localStorage.removeItem(k);
        }
      }
    } catch (e) {}
  }
  const asPlayer = p => p && Object.assign({}, p, { nick: nick(p), emoji: emojiOf(p.ani), ns: `demo-racer:p:${p.id}:` });

  // ───── 화면 ─────
  const css = `
  #who { position: fixed; inset: 0; z-index: 60; display: flex; align-items: center; justify-content: center; padding: 14px; background: linear-gradient(160deg, #2b7fe0, #8fd0ff 60%, #bfe8a8); font-family: inherit; overflow: auto; }
  #who .wbox { background: #fff; color: #1f2430; border-radius: 22px; padding: 20px; width: min(560px, 100%); box-shadow: 0 20px 60px rgba(0,0,0,.3); max-height: 94vh; overflow: auto; }
  #who h1 { margin: 0 0 4px; font-size: 1.6rem; } #who .sub { color: #6b7280; margin: 0 0 12px; font-size: .92rem; }
  #who .plist { display: grid; grid-template-columns: repeat(auto-fill, minmax(150px, 1fr)); gap: 8px; margin-bottom: 12px; }
  #who .pc { position: relative; border: 2px solid #e5e1d6; background: #fff; border-radius: 16px; padding: 12px 8px; text-align: center; cursor: pointer; font: inherit; color: inherit; }
  #who .pc:hover { border-color: #2f6fdf; } #who .pc .em { font-size: 2.4rem; display: block; } #who .pc b { display: block; font-size: .95rem; } #who .pc small { color: #6b7280; }
  #who .pc .x { position: absolute; top: 4px; right: 6px; font-size: .8rem; color: #9aa1ad; padding: 4px; }
  #who .big { width: 100%; font-size: 1.15rem; padding: 14px; border-radius: 14px; border: 0; background: #2f6fdf; color: #fff; font-weight: 800; cursor: pointer; font-family: inherit; }
  #who .big:disabled { opacity: .45; cursor: default; }
  #who .ghost { background: #eef3fd; color: #1f2430; }
  #who .row2 { display: flex; gap: 8px; margin-top: 8px; } #who .row2 > * { flex: 1; }
  #who .lab { font-weight: 800; margin: 12px 0 6px; display: flex; justify-content: space-between; align-items: center; }
  #who .chips { display: flex; flex-wrap: wrap; gap: 6px; }
  #who .chip { border: 2px solid #e5e1d6; background: #fff; border-radius: 99px; padding: 8px 12px; font: inherit; font-weight: 800; cursor: pointer; color: inherit; }
  #who .chip.on { border-color: #2f6fdf; background: #2f6fdf; color: #fff; }
  #who .re { border: 0; background: #eef3fd; border-radius: 99px; padding: 6px 12px; font: inherit; font-weight: 700; cursor: pointer; color: #1f2430; }
  #who .prev { text-align: center; font-size: 1.6rem; font-weight: 900; background: #fff8e1; border-radius: 16px; padding: 12px; margin: 10px 0; }
  #who .prev .em { font-size: 2.6rem; display: block; }
  #who .grades { display: grid; grid-template-columns: repeat(6, 1fr); gap: 6px; }
  #who .dots { display: flex; justify-content: center; gap: 14px; margin: 14px 0; } #who .dots i { width: 18px; height: 18px; border-radius: 50%; border: 3px solid #2f6fdf; }
  #who .dots i.f { background: #2f6fdf; }
  #who .pad { display: grid; grid-template-columns: repeat(3, 1fr); gap: 8px; max-width: 300px; margin: 0 auto; }
  #who .pad button { font: inherit; font-size: 1.6rem; font-weight: 900; padding: 12px 0; border-radius: 14px; border: 2px solid #e5e1d6; background: #fff; cursor: pointer; color: inherit; }
  #who .pad button:active { background: #eef3fd; }
  #who .msg { text-align: center; font-weight: 800; min-height: 1.4em; color: #d64545; }
  #who .warn { background: #fff1f1; color: #b03030; border-radius: 12px; padding: 8px 10px; font-weight: 700; font-size: .85rem; margin-bottom: 10px; }
  #who .note { background: #eef3fd; border-radius: 12px; padding: 8px 10px; font-size: .85rem; margin: 8px 0; }
  #who label.chk { display: flex; gap: 8px; align-items: center; justify-content: center; font-size: .9rem; margin-top: 12px; font-weight: 700; }
  #who label.chk input { width: 20px; height: 20px; }
  @keyframes whoShake { 25% { transform: translateX(-8px); } 75% { transform: translateX(8px); } }
  #who .shake { animation: whoShake .25s 2; }
  @media (max-width: 420px) { #who .grades { grid-template-columns: repeat(3, 1fr); } }`;

  function pick(opt) {
    const TITLE = (opt && opt.title) || "🏁 누가 달릴까요?";   // 보스 레이드 화면은 "누가 참여할까요?"
    const ids = list();
    Store.clear(SOLO);   // 예전에 체크해 둔 '나만 쓰는 기기'도 지움
    const cur = sessionStorage.getItem(CUR);
    const found = ids.find(p => p.id === cur);
    if (found) { sessionStorage.setItem(CUR, found.id); return Promise.resolve(asPlayer(found)); }
    return new Promise(resolve => {
      const st = document.createElement("style"); st.textContent = css; document.head.appendChild(st);
      const root = document.createElement("div"); root.id = "who"; root.innerHTML = `<div class="wbox"></div>`; document.body.appendChild(root);
      const box = root.firstElementChild;
      const done = p => { sessionStorage.setItem(CUR, p.id); root.remove(); resolve(asPlayer(p)); };
      const warn = canSave ? "" : `<div class="warn">⚠️ 이 브라우저는 기록을 저장할 수 없어요. 시크릿(비공개) 창이라면 일반 창으로 다시 열어 주세요.</div>`;

      function home() {
        const ps = list();
        if (!ps.length) return create();
        box.innerHTML = `${warn}<h1>${TITLE}</h1><p class="sub">내 별명을 눌러요. 기록은 별명마다 따로 쌓여요.</p>
          <div class="plist">${ps.map(p => `<button class="pc" data-id="${p.id}"><span class="x" data-del="${p.id}" title="이 별명 지우기">🗑</span><span class="em">${emojiOf(p.ani)}</span><b>${nick(p)}</b><small>${p.grade ? p.grade + "학년" : ""}</small></button>`).join("")}</div>
          <button class="big ghost" id="wNew" ${ps.length >= MAX ? "disabled" : ""}>＋ 새 별명 만들기${ps.length >= MAX ? ` (이 기기는 ${MAX}명까지)` : ""}</button>
          <button class="big ghost" id="wGet" style="margin-top:8px;font-size:1rem">📥 선생님 방에서 내 별명 가져오기<br><small style="font-weight:600">다른 기기에서 쓰던 별명 · 비밀 숫자를 잊었을 때</small></button>`;
        box.querySelector("#wGet").onclick = () => restore();
        box.querySelector(".plist").onclick = e => {
          const del = e.target.closest("[data-del]"); const b = e.target.closest(".pc"); if (!b) return;
          const p = ps.find(x => x.id === b.dataset.id); if (!p) return;
          if (del) askPin(p, "이 별명을 지우려면 비밀 숫자를 눌러요", () => {
            if (!confirm(`「${nick(p)}」와 그 기록(코인·차고·배지·복습 노트)을 이 기기에서 지울까요? 되돌릴 수 없어요.`)) return home();
            saveList(list().filter(x => x.id !== p.id)); if (Store.load(SOLO, null) === p.id) Store.clear(SOLO);
            try { Object.keys(localStorage).filter(k => k.startsWith(`demo-racer:p:${p.id}:`)).forEach(k => localStorage.removeItem(k)); } catch (er) {}
            home();
          });
          else askPin(p, `${emojiOf(p.ani)} ${nick(p)}`, () => done(p), true);
        };
        box.querySelector("#wNew").onclick = create;
      }

      // 비밀 숫자 누르기 (soloBox: "나만 쓰는 기기" 칸 보이기)
      function askPin(p, title, ok, soloBox) {
        let pin = "", tries = 0;
        box.innerHTML = `<h1 style="text-align:center;font-size:1.4rem">${title}</h1><p class="sub" style="text-align:center">🔒 비밀 숫자 4자리</p>
          <div class="dots">${"<i></i>".repeat(4)}</div><div class="msg" id="wMsg"></div>
          <div class="pad">${[1, 2, 3, 4, 5, 6, 7, 8, 9].map(n => `<button data-n="${n}">${n}</button>`).join("")}<button data-n="back">⌫</button><button data-n="0">0</button><button data-n="esc" style="font-size:1rem">← 뒤로</button></div>
          ${soloBox ? `` : ""}`;
        const dots = [...box.querySelectorAll(".dots i")], msg = box.querySelector("#wMsg");
        const show = () => dots.forEach((d, i) => d.classList.toggle("f", i < pin.length));
        box.querySelector(".pad").onclick = e => {
          const n = e.target.dataset.n; if (n == null) return;
          if (n === "esc") return home();
          if (n === "back") { pin = pin.slice(0, -1); show(); return; }
          if (pin.length >= 4) return;
          pin += n; show();
          if (pin.length === 4) setTimeout(() => {
            if (hash(p.id, pin) === p.pin) { if (soloBox && false) Store.save(SOLO, p.id); ok(); return; }
            tries++; pin = ""; show(); msg.textContent = tries >= 3 ? "비밀 숫자가 달라요. 잊었으면 선생님께 말해요" : "비밀 숫자가 달라요. 다시 눌러요";
            box.querySelector(".dots").classList.remove("shake"); void box.offsetWidth; box.querySelector(".dots").classList.add("shake");
          }, 120);
        };
      }

      // 새 별명: 꾸밈말 + 동물 + 숫자를 골라서 만듦
      function create() {
        const taken = new Set(list().map(nick));
        let adjs = pickN(ADJ, 6), anis = pickN(ANI, 6), sel = { adj: adjs[0], ani: anis[0][0], num: 1 + Math.floor(Math.random() * 999), grade: 0 };
        const draw = () => {
          const dup = taken.has(nick(sel)), first = !list().length;
          box.innerHTML = `${warn}<h1>✨ 새 별명 만들기</h1><p class="sub">진짜 이름 대신 쓰는 <b>게임 별명</b>이에요. 낱말을 골라서 만들어요.</p>
            ${first && hasOld() ? `<div class="note">이 기기에 있던 기록(코인·차고·배지)은 이 별명이 이어받아요.</div>` : ""}
            <div class="lab"><span>① 꾸밈말</span><button class="re" data-re="adj">🔄 다른 말</button></div>
            <div class="chips" data-k="adj">${adjs.map(a => `<button class="chip ${a === sel.adj ? "on" : ""}" data-v="${a}">${a}</button>`).join("")}</div>
            <div class="lab"><span>② 동물</span><button class="re" data-re="ani">🔄 다른 동물</button></div>
            <div class="chips" data-k="ani">${anis.map(([a, e]) => `<button class="chip ${a === sel.ani ? "on" : ""}" data-v="${a}">${e} ${a}</button>`).join("")}</div>
            <div class="lab"><span>③ 숫자</span><button class="re" data-re="num">🔄 다른 숫자</button></div>
            <div class="prev"><span class="em">${emojiOf(sel.ani)}</span>${nick(sel)}</div>
            ${dup ? `<div class="msg">이 기기에 같은 별명이 있어요. 숫자를 바꿔 주세요</div>` : ""}
            <div class="lab"><span>④ 몇 학년이에요?</span></div>
            <div class="grades">${[1, 2, 3, 4, 5, 6].map(g => `<button class="chip ${sel.grade === g ? "on" : ""}" data-g="${g}">${g}학년</button>`).join("")}</div>
            <div class="row2" style="margin-top:14px">${list().length ? `<button class="big ghost" id="wBack">← 뒤로</button>` : ""}<button class="big" id="wNext" ${dup || !sel.grade ? "disabled" : ""}>다음: 비밀 숫자 →</button></div>
            ${list().length ? "" : `<button class="re" id="wGet" style="margin-top:12px;width:100%;padding:10px">📥 이미 별명이 있어요 (선생님 방에서 가져오기)</button>`}`;
          const get = box.querySelector("#wGet"); if (get) get.onclick = () => restore();
          box.querySelectorAll(".chips").forEach(c => c.onclick = e => { const b = e.target.closest(".chip"); if (!b || b.dataset.g) return; sel[c.dataset.k] = b.dataset.v; draw(); });
          box.querySelector(".grades").onclick = e => { const b = e.target.closest("[data-g]"); if (!b) return; sel.grade = +b.dataset.g; draw(); };
          box.querySelectorAll("[data-re]").forEach(b => b.onclick = () => {
            const k = b.dataset.re;
            if (k === "adj") { adjs = pickN(ADJ, 6); sel.adj = adjs[0]; } else if (k === "ani") { anis = pickN(ANI, 6); sel.ani = anis[0][0]; } else sel.num = 1 + Math.floor(Math.random() * 999);
            draw(); });
          const back = box.querySelector("#wBack"); if (back) back.onclick = home;
          box.querySelector("#wNext").onclick = () => newPin(sel);
        };
        draw();
      }
      function newPin(sel, onSave) {
        let first = "", pin = "";
        const ask = () => {
          box.innerHTML = `<h1 style="text-align:center;font-size:1.4rem">${emojiOf(sel.ani)} ${nick(sel)}</h1>
            <p class="sub" style="text-align:center">🔒 ${first ? "한 번 더 눌러 확인해요" : "나만 아는 <b>비밀 숫자 4자리</b>를 정해요<br><small>생일·전화번호 말고, 기억하기 쉬운 숫자로!</small>"}</p>
            <div class="dots">${"<i></i>".repeat(4)}</div><div class="msg" id="wMsg"></div>
            <div class="pad">${[1, 2, 3, 4, 5, 6, 7, 8, 9].map(n => `<button data-n="${n}">${n}</button>`).join("")}<button data-n="back">⌫</button><button data-n="0">0</button><button data-n="esc" style="font-size:1rem">← 뒤로</button></div>
            `;
          const dots = [...box.querySelectorAll(".dots i")], msg = box.querySelector("#wMsg");
          box.querySelector(".pad").onclick = e => {
            const n = e.target.dataset.n; if (n == null) return;
            if (n === "esc") return onSave ? home() : create();
            if (n === "back") pin = pin.slice(0, -1); else if (pin.length < 4) pin += n;
            dots.forEach((d, i) => d.classList.toggle("f", i < pin.length));
            if (pin.length < 4) return;
            setTimeout(() => {
              if (!first && easyPin(pin)) { pin = ""; ask(); box.querySelector("#wMsg").textContent = "너무 쉬운 숫자예요 (같은 숫자·1234 같은 차례). 친구가 맞히기 어려운 숫자로 정해요"; return; }
              if (!first) { first = pin; pin = ""; ask(); return; }
              if (pin !== first) { first = ""; pin = ""; ask(); box.querySelector("#wMsg").textContent = "두 번 누른 숫자가 달라요. 처음부터 다시 정해요"; return; }
              if (onSave) { onSave(pin, false); return; }
              const all = list(), id = Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
              const p = { id, adj: sel.adj, ani: sel.ani, num: sel.num, grade: sel.grade, pin: hash(id, pin), made: Date.now() };
              if (!all.length && hasOld()) migrate(id);
              all.push(p); saveList(all);
              if (false) Store.save(SOLO, id);
              done(p);
            }, 120);
          };
        };
        ask();
      }
      // ── 선생님 방(학급 보관함)에서 내 별명 가져오기 ──
      // 선생님 화면이 수업 방을 열어 두면, 방 번호로 연결해 보관된 별명 목록을 받고 비밀 숫자로 확인
      let link = null;
      const closeLink = () => { if (link) { try { link.peer.destroy(); } catch (e) {} link = null; } };
      function restore(err) {
        closeLink();
        const q = (new URLSearchParams(location.search).get("room") || "").replace(/\D/g, "").slice(0, 4);
        if (q.length === 4 && !err) return connect(q);
        let code = "";
        box.innerHTML = `<h1 style="text-align:center;font-size:1.4rem">📥 선생님 방 번호</h1><p class="sub" style="text-align:center">선생님 화면에 보이는 <b>방 번호 4자리</b>를 눌러요</p>
          <div class="prev" id="wCode" style="letter-spacing:.3em">____</div><div class="msg">${err || ""}</div>
          <div class="pad">${[1, 2, 3, 4, 5, 6, 7, 8, 9].map(n => `<button data-n="${n}">${n}</button>`).join("")}<button data-n="back">⌫</button><button data-n="0">0</button><button data-n="esc" style="font-size:1rem">← 뒤로</button></div>`;
        box.querySelector(".pad").onclick = e => {
          const n = e.target.dataset.n; if (n == null) return;
          if (n === "esc") return home();
          if (n === "back") code = code.slice(0, -1); else if (code.length < 4) code += n;
          box.querySelector("#wCode").textContent = (code + "____").slice(0, 4);
          if (code.length === 4) setTimeout(() => connect(code), 150);
        };
      }
      async function connect(code) {
        box.innerHTML = `<h1 style="text-align:center;font-size:1.3rem">📡 ${code}번 선생님 방에 연결하는 중…</h1><button class="big ghost" id="wX">취소</button>`;
        box.querySelector("#wX").onclick = () => { closeLink(); home(); };
        let Peer; try { Peer = (await import("https://cdn.jsdelivr.net/npm/peerjs@1.5.4/+esm")).Peer; } catch (e) { return restore("연결 도구를 불러오지 못했어요 (인터넷 확인)"); }
        const me = link = { peer: new Peer({ debug: 0 }), code };
        const fail = m => { if (link !== me) return; closeLink(); restore(m); };
        const timer = setTimeout(() => fail("연결이 너무 오래 걸려요. 방 번호를 확인해요"), 12000);
        me.peer.on("error", e => { clearTimeout(timer); fail(e.type === "peer-unavailable" ? `${code}번 방을 찾지 못했어요. 선생님이 방을 열었는지 확인해요` : "연결하지 못했어요 (인터넷 확인)"); });
        me.peer.on("open", () => {
          const c = me.conn = me.peer.connect("jdracer-kr-" + code, { reliable: true });
          c.on("open", () => c.send({ t: "vlist" }));
          c.on("data", d => { if (link !== me) return;
            if (d.t === "vlist") { clearTimeout(timer); choose(d.list || []); }
            else if (d.t === "bundle") got(d);
            else if (d.t === "denied") { me.tries = (me.tries || 0) + 1; me.retry && me.retry((d.left != null ? `숫자가 달라요 (${d.left}번 더 틀리면 잠겨요). ` : "숫자가 달라요. ") + (me.tries >= 2 ? "잊었으면 선생님께 '비밀 숫자 다시 정하기'를 부탁해요" : "다시 눌러요")); }
            else if (d.t === "locked") { me.retry && me.retry("🔒 여러 번 틀려서 이 별명이 잠겼어요. 선생님께 풀어 달라고 해요"); }
            else if (d.t === "full") fail("방이 꽉 찼어요"); });
        });
      }
      function choose(vl) {
        const ps = vl.slice().sort((a, b) => String(a.nick).localeCompare(String(b.nick), "ko"));
        box.innerHTML = `<h1>📥 내 별명을 찾아요</h1><p class="sub">선생님 보관함에 있는 별명이에요. <b>내 것</b>을 눌러요.</p>
          ${ps.length ? `<div class="plist">${ps.map((p, i) => `<button class="pc" data-i="${i}"><span class="em">${p.emoji || "🙂"}</span><b>${String(p.nick).replace(/</g, "")}</b><small>${p.grade ? p.grade + "학년" : ""}${p.reset ? " · 🔑 새 비밀 숫자" : ""}</small></button>`).join("")}</div>`
            : `<div class="note">아직 보관된 별명이 없어요. 원래 기기에서 수업 방에 한 번 들어가면 보관돼요.</div>`}
          <button class="big ghost" id="wX">← 뒤로</button>`;
        box.querySelector("#wX").onclick = () => { closeLink(); home(); };
        const pl = box.querySelector(".plist"); if (pl) pl.onclick = e => { const b = e.target.closest(".pc"); if (!b) return; const p = ps[+b.dataset.i];
          if (p.locked) { box.querySelector(".sub").innerHTML = `🔒 <b>${String(p.nick).replace(/</g, "")}</b>은(는) 비밀 숫자를 여러 번 틀려서 잠겼어요. 선생님께 풀어 달라고 해요`; return; }
          pinFor(p, !!p.reset); };
      }
      function pinFor(p, rc) {   // rc: 선생님이 '다시 정하기'를 누른 별명 → 선생님 화면의 확인 숫자를 넣음
        let pin = "";
        box.innerHTML = `<h1 style="text-align:center;font-size:1.4rem">${p.emoji || ""} ${String(p.nick).replace(/</g, "")}</h1><p class="sub" style="text-align:center">${rc ? "🔑 선생님이 알려 준 <b>확인 숫자 4자리</b><br><small>선생님 화면 학급 보관함에 있어요</small>" : "🔒 이 별명의 비밀 숫자 4자리"}</p>
          <div class="dots">${"<i></i>".repeat(4)}</div><div class="msg" id="wMsg"></div>
          <div class="pad">${[1, 2, 3, 4, 5, 6, 7, 8, 9].map(n => `<button data-n="${n}">${n}</button>`).join("")}<button data-n="back">⌫</button><button data-n="0">0</button><button data-n="esc" style="font-size:1rem">← 뒤로</button></div>`;
        const dots = [...box.querySelectorAll(".dots i")], show = () => dots.forEach((d, i) => d.classList.toggle("f", i < pin.length));
        link.want = p;
        link.retry = m => { pin = ""; show(); box.querySelector("#wMsg").textContent = m; };
        box.querySelector(".pad").onclick = e => {
          const n = e.target.dataset.n; if (n == null) return;
          if (n === "esc") { link.retry = null; return link.conn.send({ t: "vlist" }); }
          if (n === "back") { pin = pin.slice(0, -1); show(); return; }
          if (pin.length >= 4) return;
          pin += n; show();
          if (pin.length === 4) link.conn.send(rc ? { t: "restore", pid: p.pid, rc: pin } : { t: "restore", pid: p.pid, ph: hash(p.pid, pin) });
        };
      }
      // 받은 기록을 이 기기에 넣음. 이 기기에 같은 별명이 있으면 더 많이 달린 쪽 기록을 씀
      function got(d) {
        const m = d.meta; if (!m || !m.id) return;
        const save = (pinHash, solo) => {
          const ns = `demo-racer:p:${m.id}:`, all = list(), i = all.findIndex(x => x.id === m.id);
          const xpOf = v => { try { return (JSON.parse(v || "null") || {}).xp || 0; } catch (e) { return 0; } };
          const useVault = i < 0 || xpOf((d.data || {}).profile) > xpOf(localStorage.getItem(ns + "profile"));
          try { if (useVault) { Object.keys(localStorage).filter(k => k.startsWith(ns)).forEach(k => localStorage.removeItem(k)); for (const [k, v] of Object.entries(d.data || {})) localStorage.setItem(ns + k, v); } } catch (e) {}
          const p = { id: m.id, adj: m.adj, ani: m.ani, num: m.num, grade: m.grade, pin: pinHash || m.pin, made: m.made || Date.now() };
          if (i >= 0) all[i] = Object.assign(all[i], p); else all.push(p);
          saveList(all); if (solo) Store.save(SOLO, p.id);
          closeLink(); done(p);
        };
        if (d.reset) { const sel = { adj: m.adj, ani: m.ani, num: m.num }; newPin(sel, (pin, solo) => save(hash(m.id, pin), solo)); }
        else save(null, false);
      }
      home();
    });
  }
  // 너무 쉬운 비밀 숫자: 같은 숫자 4개(0000), 차례(1234·4321·0123…), 1004·1212처럼 흔한 것
  function easyPin(p) {
    if (/^(\d)\1{3}$/.test(p)) return true;
    const d = [...p].map(Number), up = d.every((x, i) => !i || x === d[i - 1] + 1), dn = d.every((x, i) => !i || x === d[i - 1] - 1);
    return up || dn || ["1004", "1212", "2580", "0852", "1122", "6969", "7777"].includes(p);
  }
  // 같은 별명이 있어서 숫자만 바꿈 (기록·고유 번호는 그대로)
  function renumber(pid, num) {
    const all = list(), p = all.find(x => x.id === pid); if (!p || !(num > 0)) return null;
    p.num = Math.round(num); saveList(all); return asPlayer(p);
  }
  // 학생 화면에 크게 알려 주는 작은 창
  function notice(html) {
    const el = document.createElement("div");
    el.style.cssText = "position:fixed;inset:0;z-index:300;background:rgba(10,15,30,.55);display:flex;align-items:center;justify-content:center;padding:16px;font-family:inherit";
    el.innerHTML = `<div style="background:#fff;color:#1f2430;border-radius:20px;padding:20px 20px 16px;width:min(420px,100%);text-align:center;line-height:1.6;box-shadow:0 20px 60px rgba(0,0,0,.35);font-size:1.05rem">${html}<button style="display:block;width:100%;margin-top:14px;font:inherit;font-weight:900;border:0;border-radius:14px;padding:12px;background:#2f6fdf;color:#fff;cursor:pointer">알겠어요</button></div>`;
    el.querySelector("button").onclick = () => el.remove(); document.body.appendChild(el);
  }
  // 학생 화면: 방장이 {t:"renum"}을 보내면 → 숫자를 바꾸고 알려 줌. 바뀐 학생 정보를 돌려줌
  function applyRenum(player, d) {
    const np = renumber(player.id, +d.num); if (!np) return null;
    player.num = np.num; player.nick = np.nick;
    notice(`${d.sync ? "🔁 다른 기기에서 바뀐<br>내 별명 숫자로 맞췄어요" : "👥 같은 별명을 쓰는 친구가 있어서<br>숫자만 바꿨어요"}<br><b style="font-size:1.3rem">${np.emoji} ${np.nick}</b><br><small style="color:#6a7385">코인·기록은 그대로예요. 새 별명을 꼭 기억해요!</small>`);
    return np;
  }
  // ── 선생님 화면(방장)이 쓰는 것: 학급 보관함 지키기 ──
  const LOCK_AT = 5;
  const host = {
    vlist: vault => Object.values(vault).filter(v => v.meta).map(v => ({ pid: v.pid, nick: nick(v.meta), emoji: emojiOf(v.meta.ani), grade: v.meta.grade, reset: !!v.reset, locked: !!v.lock })),
    // 별명 가져오기: 돌려주는 값 = 보낼 답. vault는 바뀔 수 있음(틀린 횟수) → 부른 쪽이 저장
    restore(vault, d, conn) {
      const v = vault[d.pid]; conn.bad = conn.bad || 0;
      if (!v || !v.meta) return { t: "denied" };
      if (v.lock) return { t: "locked" };
      if (conn.bad >= 8) return { t: "denied" };
      const ok = v.reset ? !!v.rcode && String(d.rc || "") === String(v.rcode) : !!d.ph && d.ph === v.meta.pin;
      if (ok) { v.bad = 0; return { t: "bundle", meta: v.meta, data: v.data || {}, reset: !!v.reset }; }
      conn.bad++; v.bad = (v.bad || 0) + 1; if (v.bad >= LOCK_AT) v.lock = true;
      return v.lock ? { t: "locked" } : { t: "denied", left: LOCK_AT - v.bad };
    },
    // 들어오는 학생 별명이 보관함·지금 방의 '다른 학생'과 같으면 → 비어 있는 숫자를 골라 줌 (없으면 null)
    clash(vault, pid, name, live) {
      const m = /^(.*) (\d+)$/.exec(String(name || "")); if (!m) return null;
      const taken = new Set();
      Object.values(vault || {}).forEach(v => { if (v && v.meta && v.pid !== pid) taken.add(nick(v.meta)); });
      (live || []).forEach(o => { if (o.pid !== pid) taken.add(String(o.name).replace(/·\d+$/, "")); });
      const own = vault && vault[pid] && vault[pid].meta, ownName = own ? nick(own) : "";
      if (own && ownName !== name && `${own.adj} ${own.ani}` === m[1] && !taken.has(ownName)) return { num: own.num, name: ownName, sync: 1 };   // 다른 기기에서 이미 숫자가 바뀐 별명 → 그 숫자로 맞춤
      if (!taken.has(name)) return null;
      for (let i = 0; i < 300; i++) { const n = 1 + Math.floor(Math.random() * 999), nm = `${m[1]} ${n}`; if (!taken.has(nm)) return { num: n, name: nm }; }
      return null;
    },
    // 보관함에 새 기록이 올 때 잠김·틀린 횟수·확인 숫자는 남김
    keep: (old, entry) => { if (old) { if (old.lock) entry.lock = true; if (old.bad) entry.bad = old.bad; if (entry.reset && old.rcode) entry.rcode = old.rcode; } return entry; },
    code: () => String(1000 + Math.floor(Math.random() * 9000)),
  };
  // 다른 별명으로 바꾸기
  function switchUser() { sessionStorage.removeItem(CUR); Store.clear(SOLO); location.reload(); }
  function setGrade(pid, g) { const all = list(), p = all.find(x => x.id === pid); if (p) { p.grade = g; saveList(all); } }
  window.RacerProfile = { hash, pick, switchUser, setGrade, nick, emojiOf, list, easyPin, renumber, notice, applyRenum, host };
})();
