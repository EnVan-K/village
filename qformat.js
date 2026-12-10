/*
 * 문제 형식 — 선생님 문제 화면 · 레이싱 · 수업 진행 화면이 함께 씀
 *
 *  문항 한 개 = { id, q, c: [보기1~5], ok: [맞는 보기 번호(0부터)], e: 해설, ans: 빈칸 정답("서울 / 서울특별시"), legacy }
 *   - 보기를 모두 비우면 빈칸 채우기 문항 (ans 사용)
 *   - 문제가 ?로 끝나면 '답 고르기형'(옳은 것 고르기로만), ?가 없으면 '설명형'(옳은 것 / 옳지 않은 것 둘 다), 보기가 O·X뿐이면 O/X
 *   - 규칙: 화면에 나온 보기 중 답은 언제나 딱 하나
 *  예전 형식 { q, a: 정답 글자, w: [오답] } 과 기본 문제은행 { q, c, a: 정답 번호 } 도 그대로 읽음 (legacy → 답 고르기형으로만)
 */
(function () {
  const LIM = { q: 120, c: 30, e: 120, n: 200, ans: 60 };
  const T = x => String(x ?? "").trim();
  const shuffle = a => { a = a.slice(); for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
  const pickOne = a => a[Math.floor(Math.random() * a.length)];

  function norm(q) {
    q = q || {};
    const o = { id: q.id, q: T(q.q), c: ["", "", "", "", ""], ok: [], e: T(q.e), ans: T(q.ans) };
    if (Array.isArray(q.ok)) {                                   // 새 형식
      (q.c || []).slice(0, 5).forEach((x, i) => o.c[i] = T(x));
      o.ok = [...new Set(q.ok.map(Number).filter(i => i >= 0 && i < 5))].sort();
      if (q.legacy) o.legacy = true;
      if (q.blankUI) o.blankUI = true;
    } else if (Array.isArray(q.c) && typeof q.a === "number") {  // 기본 문제은행
      q.c.slice(0, 5).forEach((x, i) => o.c[i] = T(x)); o.ok = [q.a]; o.legacy = true;
    } else if (q.a != null || q.w) {                             // 예전 선생님 세트 (정답 + 오답)
      const w = (q.w || []).map(T); o.c = [T(q.a), w[0] || "", w[1] || "", w[2] || "", w[3] || ""]; o.ok = T(q.a) ? [0] : []; o.legacy = true;
    }
    if (q.s) o.s = q.s;
    return o;
  }
  const filled = q => q.c.map((x, i) => x ? i : -1).filter(i => i >= 0);
  const isOX = q => { const f = filled(q); if (f.length !== 2) return false; const s = f.map(i => q.c[i].toUpperCase()).sort().join(""); return s === "OX"; };
  function kind(q) {
    if (!filled(q).length) return "blank";
    if (isOX(q)) return "ox";
    if (q.legacy || /[?？]$/.test(q.q)) return "pick";
    return "stmt";
  }
  function counts(q) { const f = filled(q), okF = f.filter(i => q.ok.includes(i)); return { n: f.length, ok: okF.length, wrong: f.length - okF.length }; }
  // 문항 검사: 고칠 곳이 있으면 안내 글, 없으면 ""
  function check(q) {
    if (!q.q) return "문제를 적어 주세요";
    if (q.q.length > LIM.q) return `문제는 ${LIM.q}자까지예요`;
    if (q.e.length > LIM.e) return `해설은 ${LIM.e}자까지예요`;
    const f = filled(q);
    if (!f.length) return answers(q).length ? "" : "빈칸 문항이면 정답(답 글자)을 적어 주세요";
    if (f.length === 1) return "보기는 2개 이상 적어요 (빈칸 문항이면 보기를 모두 비워요)";
    if (f.some(i => q.c[i].length > LIM.c)) return `보기는 ${LIM.c}자까지예요`;
    if (new Set(f.map(i => q.c[i])).size !== f.length) return "같은 보기가 두 번 있어요";
    if (!q.ok.length) return "맞는 보기를 하나 이상 표시해 주세요";
    if (q.ok.some(i => !q.c[i])) return "정답 번호에 해당하는 보기 칸이 비어 있어요";
    const k = counts(q);
    if (!k.wrong) return "보기가 모두 정답이에요 → 틀린 보기를 하나 이상 넣어 주세요";
    return "";
  }
  // 몇 지선다까지 낼 수 있나: pos = '옳은 것은?', neg = '옳지 않은 것은?'(설명형만)
  function cap(q) { const k = counts(q); return { pos: Math.min(k.n, k.wrong + 1), neg: kind(q) === "stmt" ? Math.min(k.n, k.ok + 1) : 0 }; }
  const rng = m => m <= 2 ? "2지" : `2~${m}지`;
  function capText(q) {
    const kd = kind(q);
    if (kd === "blank") return "✏️ 빈칸 채우기 문항";
    if (kd === "ox") return "✅ O/X 문항";
    const c = cap(q);
    return kd === "pick" ? `✅ 답 고르기형 · ${rng(c.pos)}선다로 나와요` : `✅ 설명형 · 옳은 것 ${rng(c.pos)} / 옳지 않은 것 ${rng(c.neg)}`;
  }
  // 화면에 낼 보기 고르기: want = 바라는 보기 수, allowNeg = '옳지 않은 것은?' 허용
  // → { opts: [보기 번호...], ans: 답 보기 번호, neg, stem }
  function build(q, want, allowNeg) {
    const kd = kind(q), f = filled(q), okI = f.filter(i => q.ok.includes(i)), wrI = f.filter(i => !q.ok.includes(i)), c = cap(q);
    const neg = !!allowNeg && kd === "stmt" && c.neg >= 2 && Math.random() < 0.35;
    const k = Math.max(2, Math.min(want || 3, neg ? c.neg : c.pos));
    let ans, others;
    if (kd === "ox") { ans = okI[0]; others = wrI; }
    else if (neg) { ans = pickOne(wrI); others = shuffle(okI).slice(0, k - 1); }
    else { ans = pickOne(okI); others = shuffle(wrI).slice(0, k - 1); }
    let opts = kd === "ox" ? f.slice().sort((a, b) => q.c[a].toUpperCase() === "O" ? -1 : 1) : shuffle([ans, ...others]);
    if (opts.every(i => /^-?\d+(\.\d+)?$/.test(q.c[i].replace(/,/g, "")))) opts.sort((a, b) => parseFloat(q.c[a].replace(/,/g, "")) - parseFloat(q.c[b].replace(/,/g, "")));   // 숫자 보기는 작은 수부터
    return { opts, ans, neg, stem: stem(q, neg) };
  }
  function stem(q, neg) { return kind(q) === "stmt" ? `${q.q} ${neg ? "옳지 않은 것은?" : "옳은 것은?"}` : q.q; }
  // 빈칸 채점: 띄어쓰기·문장부호는 무시, '/'로 적은 다른 답도 인정
  const squash = s => T(s).toLowerCase().replace(/[\s.,!?·'"‘’“”()\[\]{}~\-_:;。、，]/g, "");
  const answers = q => T(q.ans).split("/").map(T).filter(Boolean);
  const grade = (q, input) => { const x = squash(input); return !!x && answers(q).some(a => squash(a) === x); };

  // 엑셀·구글 시트에서 복사한 표 읽기
  //  새 양식(8칸): 문제 · 보기1~5 · 정답(번호, 여러 개면 1,3 / 빈칸 문항은 답 글자) · 해설
  //  예전 양식(6칸 이하): 문제 · 정답 · 오답1~3 · 해설
  function parse(text) {
    const out = [];
    String(text || "").split(/\r?\n/).forEach(line => {
      if (!line.trim()) return;
      const p = (line.includes("\t") ? line.split("\t") : line.split("|")).map(T);
      const q0 = p[0] || "";
      if (!q0 || q0 === "문제" || /^예\)/.test(q0)) return;   // 머리글·예시 줄은 건너뜀
      if (p.length >= 7) {
        const c = p.slice(1, 6), g = p[6] || "", e = p[7] || "";
        if (c.every(x => !x)) out.push(norm({ q: q0, c, ok: [], ans: g, e }));
        else {
          const tok = g.split(/[,，、\s]+/).filter(Boolean), nums = tok.map(Number);
          const good = tok.length && nums.every(n => Number.isInteger(n) && n >= 1 && n <= 5);
          out.push(norm({ q: q0, c, ok: good ? nums.map(n => n - 1) : [], e }));
        }
      } else out.push(norm({ q: q0, a: p[1] || "", w: p.slice(2, 5), e: p[5] || "" }));
    });
    return out;
  }
  // 저장·전송용(빈 값은 줄임)
  const pack = q => { const o = { id: q.id, q: q.q, c: q.c.slice(), ok: q.ok.slice(), e: q.e, ans: q.ans }; if (q.legacy) o.legacy = true; if (q.blankUI) o.blankUI = true; return o; };

  window.QF = { LIM, norm, kind, check, cap, capText, build, stem, grade, answers, parse, pack, filled, counts, shuffle };
})();
