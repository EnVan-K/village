/*
 * 🪙 공용 보상 지갑 — 모든 게임(레이싱·레이드·마을·던전, 앞으로 만들 게임)이 같은 규칙으로 코인을 주고 쓰는 곳
 *
 *  쓰는 법:  const W = Wallet(NS, "town");      // NS = 학생 기록 칸("demo-racer:p:<id>:"), 두 번째 = 게임 이름
 *            W.answer(q, { review })   → 정답 코인 (같은 문제는 하루 2번까지 다 주고, 그다음은 조금만)
 *            W.bonus("goal", 50, "오늘 목표 달성")  → 게임 특별 보상 (하루 한도는 아래 CAPS)
 *            W.spend(120, "집 키우기")  → 모자라면 false
 *            W.coins()                → 지금 코인
 *            Wallet.showLog(NS)        → 학생이 보는 '내 코인 내역' 창
 *
 *  기록 칸(예전 게임들과 그대로 호환):
 *    NS+"profile"     .coins(지금 코인) · .earned(지금까지 번 코인 — 다음 단계 '배움 레벨'에 씀) · .qdays(문제별 맞힌 날)
 *    NS+"wallet"      오늘 셈 { day, q:{문제id:오늘 맞힌 횟수}, b:{게임:보상:횟수}, e:오늘 번 코인, g:{게임:오늘 번 코인} }
 *    NS+"wallet:log"  받은·쓴 내역 [[시각, 게임, 코인, 이유], …] 최근 200개
 *    NS+"bag"         🏆 보물 가방 { id: { e:이모지, n:이름, from:얻은 게임, c:몇 번, at:처음 얻은 때 } } — 2단계
 *    NS+"ach"         📒 포트폴리오에서 받은 업적 보상 { 업적id: 받은 때 }
 *  2단계(게임을 넘나드는 보상): 던전·레이드·레이싱에서 얻은 트로피가 가방에 모이고 → 마을 집 마당에 놓고 → 포트폴리오 선반에 보여요
 *            Wallet.bag(NS).add("dgn:수학", "🐲", "분수 드래곤 트로피", "dungeon")  → 처음이면 true (Wallet.trophyToast로 알림)
 *  매번 저장된 값을 다시 읽고 고쳐 써요 → 게임 화면 두 개가 서로 코인을 덮어쓰지 않아요.
 */
(function () {
  const RULES = {
    ok: 10,          // 정답
    review: 20,      // 복습 성공(전에 틀린 문제)
    fullPerDay: 2,   // 같은 문제는 하루에 이만큼까지 위 코인을 다 줌
    after: 2,        // 그다음부터는 이만큼만 (외운 답으로 코인 모으기 막기)
  };
  // 게임 특별 보상의 하루 한도 (없는 것은 한도 없음 — 배지·미션처럼 원래 한 번뿐인 것)
  const CAPS = {
    "racer:finish": 5, "racer:first": 1, "racer:perfect": 3,
    "town:goal": 1, "town:star": 10,
    "dungeon:boss": 3, "dungeon:chest": 8,
  };
  const GAME = { racer: ["🏁", "정답 레이싱"], raid: ["🐉", "보스 레이드"], town: ["🏡", "배움 마을"], dungeon: ["⚔️", "지식 던전"], gift: ["🎁", "선물"], portfolio: ["📒", "포트폴리오"] };

  const load = (k, d) => { try { const v = JSON.parse(localStorage.getItem(k)); return v == null ? d : v; } catch (e) { return d; } };
  const save = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); return true; } catch (e) { return false; } };
  const todayStr = () => new Date().toDateString();

  function make(ns, game) {
    const PK = ns + "profile", DK = ns + "wallet", LK = ns + "wallet:log";
    const day = () => { let d = load(DK, null); if (!d || d.day !== todayStr()) d = { day: todayStr(), q: {}, b: {}, e: 0, g: {} }; return d; };
    function log(n, why) {
      const L = load(LK, []); L.push([Date.now(), game, n, String(why || "").slice(0, 40)]);
      if (L.length > 200) L.splice(0, L.length - 200); save(LK, L);
    }
    // 코인 바꾸기 (earn: 번 코인이면 오늘·평생 번 코인에도 셈)
    function change(n, why, earn, q) {
      const p = load(PK, null) || {};
      p.coins = Math.max(0, (p.coins || 0) + n);
      if (earn && n > 0) p.earned = (p.earned || 0) + n;
      if (q) { const qd = p.qdays = p.qdays || {}, dd = qd[q.id] = qd[q.id] || [], td = todayStr(); if (!dd.includes(td)) { dd.push(td); if (dd.length > 3) dd.shift(); } }
      save(PK, p);
      if (earn && n > 0) { const d = day(); d.e += n; d.g[game] = (d.g[game] || 0) + n; save(DK, d); }
      if (n) log(n, why);
      return n;
    }
    const api = {
      game, RULES,
      coins: () => (load(PK, null) || {}).coins || 0,
      // 정답 코인: 돌려주는 값 = 실제로 준 코인
      answer(q, o = {}) {
        if (!q || q.id == null) return 0;
        const d = day(), id = String(q.id), k = d.q[id] = (d.q[id] || 0) + 1; save(DK, d);
        const full = o.review ? RULES.review : RULES.ok, n = k <= RULES.fullPerDay ? full : RULES.after;
        change(n, (o.review ? "복습 성공" : "정답") + (k > RULES.fullPerDay ? " (오늘 여러 번 푼 문제)" : ""), true, q);
        return n;
      },
      // 오늘 이 문제로 코인을 다 받을 수 있는지 (화면 안내용)
      fresh: q => !q || (day().q[String(q.id)] || 0) < RULES.fullPerDay,
      bonus(key, n, why) {
        const ck = game + ":" + key, cap = CAPS[ck], d = day();
        if (cap != null && (d.b[ck] || 0) >= cap) return 0;
        d.b[ck] = (d.b[ck] || 0) + 1; save(DK, d);
        return change(Math.max(0, Math.round(n)), why || key, true);
      },
      bonusLeft: key => { const cap = CAPS[game + ":" + key]; return cap == null ? Infinity : Math.max(0, cap - (day().b[game + ":" + key] || 0)); },
      spend(n, why) { if (n <= 0) return true; if (api.coins() < n) return false; change(-n, why, false); return true; },
      refund(n, why) { if (n > 0) change(n, why, false); return n; },        // 되팔기 등 (번 코인으로 안 셈)
      gift(n, why) { const g = game; game = "gift"; change(n, why || "선물", false); game = g; return n; },
      today: () => { const d = day(); return { earned: d.e, byGame: Object.assign({}, d.g) }; },
    };
    return api;
  }

  const cache = {};
  function Wallet(ns, game) { const k = ns + "|" + game; return cache[k] || (cache[k] = make(ns, game)); }
  Wallet.RULES = RULES; Wallet.CAPS = CAPS; Wallet.GAME = GAME;

  // 선생님 화면(학급 보관함)용: 보관함에 맡겨진 기록 묶음(data)에서 코인 요약 읽기
  Wallet.summary = data => {
    const P = (() => { try { return JSON.parse((data || {}).profile || "{}") || {}; } catch (e) { return {}; } })();
    const D = (() => { try { return JSON.parse((data || {}).wallet || "null"); } catch (e) { return null; } })();
    const L = (() => { try { return JSON.parse((data || {})["wallet:log"] || "[]") || []; } catch (e) { return []; } })();
    const td = D && D.day === todayStr() ? D : null;
    return { coins: P.coins || 0, earned: P.earned || 0, today: td ? td.e : 0, byGame: td ? td.g : {}, log: L };
  };
  Wallet.logHTML = (L, max = 40) => {
    const esc = s => String(s).replace(/[&<>"]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
    if (!L.length) return `<p style="color:#6a7385">아직 내역이 없어요</p>`;
    return L.slice(-max).reverse().map(([at, g, n, why]) => { const t = new Date(at), G = GAME[g] || ["🎮", g];
      return `<div class="wl-row"><span class="wl-t">${t.getMonth() + 1}/${t.getDate()} ${String(t.getHours()).padStart(2, "0")}:${String(t.getMinutes()).padStart(2, "0")}</span><span class="wl-g" title="${esc(G[1])}">${G[0]}</span><span class="wl-w">${esc(why)}</span><b class="${n < 0 ? "wl-m" : "wl-p"}">${n > 0 ? "+" : ""}${n}</b></div>`; }).join("");
  };

  // 코인 내역 창 (학생: Wallet.showLog(NS) · 선생님 보관함: Wallet.showSummary(제목, 보관된 기록))
  function popup(title, coins, t, earned, L, note) {
    if (!document.getElementById("wl-style")) {
      const st = document.createElement("style"); st.id = "wl-style";
      st.textContent = `#wl{position:fixed;inset:0;z-index:200;background:rgba(10,15,30,.55);display:flex;align-items:center;justify-content:center;padding:12px;font-family:inherit}
#wl .wl-box{background:#fff;color:#1f2430;border-radius:20px;width:min(460px,100%);max-height:90vh;display:flex;flex-direction:column;box-shadow:0 20px 60px rgba(0,0,0,.35);overflow:hidden}
#wl .wl-hd{padding:16px 18px 10px;border-bottom:1px solid #eef1f6}#wl h3{margin:0 0 4px;font-size:1.2rem}#wl .wl-big{font-size:1.6rem;font-weight:900}
#wl .wl-g2{display:flex;flex-wrap:wrap;gap:6px;margin-top:8px}#wl .wl-chip{background:#eef3fd;border-radius:99px;padding:3px 10px;font-weight:800;font-size:.85rem}
#wl .wl-list{overflow:auto;padding:6px 14px}#wl .wl-row{display:flex;gap:8px;align-items:center;padding:6px 2px;border-bottom:1px dashed #eef1f6;font-size:.92rem}
#wl .wl-t{color:#8a93a6;font-size:.78rem;min-width:70px}#wl .wl-w{flex:1}#wl .wl-p{color:#1d8a4a}#wl .wl-m{color:#c0392b}
#wl .wl-rule{font-size:.8rem;color:#6a7385;padding:8px 18px;background:#f7f9fc;line-height:1.5}#wl .wl-x{margin:10px 18px 16px;font:inherit;font-weight:900;border:0;border-radius:14px;padding:11px;background:#2f6fdf;color:#fff;cursor:pointer}`;
      document.head.appendChild(st);
    }
    const el = document.createElement("div"); el.id = "wl";
    el.innerHTML = `<div class="wl-box"><div class="wl-hd"><h3>${title}</h3><div class="wl-big">${coins} 🪙</div>
      <div style="color:#6a7385;font-size:.88rem">오늘 번 코인 <b>${t.earned}</b> · 지금까지 번 코인 <b>${earned}</b>${note ? `<br>${note}` : ""}</div>
      <div class="wl-g2">${Object.entries(t.byGame).map(([g, n]) => `<span class="wl-chip">${(GAME[g] || ["🎮"])[0]} ${(GAME[g] || ["", g])[1]} +${n}</span>`).join("") || `<span class="wl-chip">오늘은 아직 0</span>`}</div></div>
      <div class="wl-list">${Wallet.logHTML(L)}</div>
      <div class="wl-rule">모든 게임이 같은 규칙: 정답 ${RULES.ok} · 복습 성공 ${RULES.review} · 같은 문제는 하루 ${RULES.fullPerDay}번까지 다 받고 그다음은 ${RULES.after}씩.<br>번 코인은 어느 게임에서나 함께 써요 (마을 집 꾸미기 · 레이싱 차고).</div>
      <button class="wl-x">닫기</button></div>`;
    const close = () => el.remove();
    el.querySelector(".wl-x").onclick = close; el.onclick = e => { if (e.target === el) close(); };
    document.body.appendChild(el);
  }
  Wallet.showLog = ns => {
    const W = Wallet(ns, "racer"), p = load(ns + "profile", null) || {};
    popup("🪙 내 코인 내역", W.coins(), W.today(), p.earned || 0, load(ns + "wallet:log", []));
  };
  // 🏆 보물 가방 (게임을 넘나드는 보상) — 트로피는 쓰면 없어지는 게 아니라 모아 두고 꺼내 놓는 것
  Wallet.bag = ns => {
    const K = ns + "bag", T = s => String(s == null ? "" : s).replace(/[<>|]/g, "");
    return {
      list: () => load(K, {}) || {},
      has: id => !!(load(K, {}) || {})[id],
      add(id, e, n, from, quiet) {   // 처음 얻었으면 true
        const B = load(K, {}) || {}, old = B[id];
        B[id] = { e: T(e).slice(0, 8) || "🏆", n: T(n).slice(0, 24), from: T(from).slice(0, 12), c: (old ? old.c || 1 : 0) + (quiet && old ? 0 : 1), at: old ? old.at : Date.now() };
        save(K, B); return !old;
      },
    };
  };
  // 새 보물 알림 (모든 게임 공용 · 화면 위에 잠깐)
  Wallet.trophyToast = (e, n, sub) => {
    const el = document.createElement("div");
    el.style.cssText = "position:fixed;left:50%;top:calc(14px + env(safe-area-inset-top));transform:translate(-50%,-20px);opacity:0;z-index:400;background:linear-gradient(135deg,#ffd23f,#ffb020);color:#3a2a00;border-radius:18px;padding:10px 18px;font-family:inherit;font-weight:900;box-shadow:0 10px 30px rgba(0,0,0,.3);text-align:center;transition:.35s;max-width:92vw;pointer-events:none";
    el.innerHTML = `🏆 새 보물! <span style="font-size:1.4em;vertical-align:-3px">${e}</span> ${String(n).replace(/</g, "")}<br><small style="font-weight:700">${sub || "🏡 배움 마을 내 집 마당에 놓을 수 있어요"}</small>`;
    document.body.appendChild(el); requestAnimationFrame(() => { el.style.opacity = 1; el.style.transform = "translate(-50%,0)"; });
    setTimeout(() => { el.style.opacity = 0; setTimeout(() => el.remove(), 400); }, 3800);
  };
  Wallet.showSummary = (title, data, note) => {
    const S = Wallet.summary(data);
    popup(title, S.coins, { earned: S.today, byGame: S.byGame }, S.earned, S.log, note);
  };

  window.Wallet = Wallet;
})();
