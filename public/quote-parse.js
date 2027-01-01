/*
 * 견적·가격표 글자 해석 (v1077~) — 화면(compare-app.html 「가격표 사진에서 모델 찾기」)과 검사(scripts/test-quote.mjs)가 같이 쓴다.
 *
 * 하는 일: 글자 인식 결과나 직접 입력한 글에서 ①개인정보 줄을 걷고 ②줄마다 제품·합계·부대비용을 가르고
 *          ③모델 코드의 오독(0/O · 1/I/L · 5/S · 8/B)을 후보로 내고 ④수량·금액을 분리하고 ⑤여러 장을 합친다.
 * 하지 않는 일: 금액을 어디에도 자동 반영하지 않는다. 확신이 낮은 줄은 사람이 확정하기 전에는 쓰지 않는다(review:true).
 * 브라우저에서는 window.QuoteParse, 노드에서는 module.exports.
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.QuoteParse = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';
  var norm = function (s) { return String(s == null ? '' : s).normalize('NFKC').toUpperCase().replace(/[‐‑–—−]/g, '-'); };
  /* 글자 인식이 헷갈리는 글자를 한쪽으로 접는다 — 같은 값이 되면 「같은 코드일 수 있다」 */
  var fold = function (c) { return c.replace(/-/g, '').replace(/O/g, '0').replace(/[IL]/g, '1').replace(/S/g, '5').replace(/B/g, '8'); };
  var isCode = function (w) { return /[A-Z]/.test(w) && /\d/.test(w) && w.replace(/-/g, '').length >= 5 && !UNIT.test(w) && !/^\d{2,4}-\d{1,2}-\d{1,2}/.test(w); };
  var UNIT = /^\d+(?:\.\d+)?(?:GB|TB|MB|KG|G|L|ML|W|KW|KWH|MM|CM|M|EA|INCH|IN|HZ|MP|MAH|V|A|DB|PA|RPM|SET|PCS|P|%)$/;
  var TOTAL = /합\s*계|총\s*액|총\s*금\s*액|소\s*계|부\s*가\s*세|결\s*제\s*금\s*액|받\s*을\s*금\s*액|할\s*인\s*합|공\s*급\s*가|\bVAT\b|\bTOTAL\b|\bSUB\s*-?\s*TOTAL\b|\bSUM\b|\bAMOUNT\s+DUE\b|\bBALANCE\b/;
  var FEE = /설\s*치\s*비|배\s*송\s*비|운\s*반\s*비|사\s*다\s*리|철\s*거|폐\s*가\s*전|수\s*거|출\s*장\s*비|\bINSTALL(?:ATION)?\b|\bDELIVERY\b|\bSHIPPING\b/;
  /* 개인정보 — 줄을 통째로 걷는 말머리와, 줄 안에서 가리는 모양 */
  var PII_LINE = /고\s*객\s*명|성\s*명|이\s*름|주\s*소|배\s*송\s*지|연\s*락\s*처|전\s*화|휴\s*대\s*폰|핸\s*드\s*폰|생\s*년\s*월\s*일|주\s*민|\bH\.?\s*P\b|\bTEL\b|\bPHONE\b|\bMOBILE\b|\bNAME\b|\bADDR(?:ESS)?\b|\bCUSTOMER\b|\bE-?MAIL\b/;
  var PII_INLINE = [
    /(?:\+82[\s-]?)?0?1[016789][\s.-]?\d{3,4}[\s.-]?\d{4}/g,          /* 휴대폰 */
    /0\d{1,2}[\s.)-]{1,2}\d{3,4}[\s.-]\d{4}/g,                          /* 유선 전화 */
    /\d{6}[\s-]?[1-4]\d{6}/g,                                            /* 주민등록번호 모양 */
    /\d{4}[\s-]\d{4}[\s-]\d{4}[\s-]\d{4}/g,                              /* 카드 번호 모양 */
    /[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/gi                            /* 전자우편 */
  ];
  function scrub(text) {
    var removed = 0, out = [];
    String(text == null ? '' : text).split(/\r?\n/).forEach(function (line) {
      if (PII_LINE.test(norm(line))) { removed++; return; }
      var l = line;
      PII_INLINE.forEach(function (re) { l = l.replace(re, function () { removed++; return ' '; }); });
      out.push(l);
    });
    return { text: out.join('\n'), removed: removed };
  }
  function buildIndex(codes) {
    var exact = new Set(), folded = new Map();
    (codes || []).forEach(function (c) {
      c = norm(c); if (!isCode(c)) return;
      exact.add(c); var k = fold(c);
      if (!folded.has(k)) folded.set(k, new Set()); folded.get(k).add(c);
    });
    return { exact: exact, folded: folded, list: Array.from(exact) };
  }
  var AMOUNT = /(?<![A-Z0-9,.])(?:\d{1,3}(?:,\d{3})+|\d{5,9})(?![A-Z0-9,.])/g;
  function amounts(line) {
    return (line.replace(/(\d),[ \t]+(?=\d{3})/g, '$1,').match(AMOUNT) || []).map(function (a) { return Number(a.replace(/,/g, '')); })
      .filter(function (n) { return n >= 1000 && n <= 999999999; });
  }
  function quantity(line, read) {
    var m = /(?:수\s*량|QTY|Q'TY)\s*[:：]?\s*(\d{1,2})(?!\d|,)/.exec(line) || /(?<![A-Z0-9,.])(\d{1,2})\s*(?:대|개|EA|SET|PCS)(?![A-Z0-9])/.exec(line) || /[X×*]\s*(\d{1,2})(?![\d,A-Z])/.exec(line);
    /* 단위 없이 코드 바로 뒤에 홀로 선 한두 자리 숫자(「RM90H91B1W 2 4,990,000」)도 수량으로 읽는다 */
    if (!m && read) { var at = line.indexOf(read); if (at >= 0) m = /^\s+(\d{1,2})(?=\s|$)/.exec(line.slice(at + read.length)); }
    var n = m ? Number(m[1]) : 1;
    return n >= 1 && n <= 99 ? n : 1;
  }
  /* 한 낱말을 등록 코드와 맞춰 본다 — exact(그대로) · corrected(헷갈리는 글자 한두 개) · prefix(앞부분만 같음) · none */
  function matchWord(word, idx) {
    if (idx.exact.has(word)) return { kind: 'exact', code: word, options: [word] };
    var same = idx.folded.get(fold(word));
    if (same) {
      var a = word.replace(/-/g, ''), near = Array.from(same).filter(function (c) {
        var b = c.replace(/-/g, ''); if (a.length !== b.length) return true;      /* 하이픈만 다른 경우 */
        var d = 0; for (var i = 0; i < a.length; i++) if (a[i] !== b[i]) d++; return d <= 2;
      });
      if (near.length) return { kind: 'corrected', code: near[0], options: near };
    }
    if (word.replace(/-/g, '').length >= 7) {
      var pre = idx.list.filter(function (c) { return c.length >= 7 && (c.indexOf(word) === 0 || word.indexOf(c) === 0); });
      if (pre.length) return { kind: 'prefix', code: pre.sort(function (x, y) { return Math.abs(x.length - word.length) - Math.abs(y.length - word.length); })[0], options: pre.slice(0, 5) };
    }
    return { kind: 'none', code: word, options: [] };
  }
  var CONF = { exact: 1, corrected: 0.7, joined: 0.65, prefix: 0.6, none: 0.4 };
  /*
   * 글 한 장을 줄 단위로 읽는다. opts.lineConf = 줄 번호별 글자 인식 신뢰도(0~100, 없으면 안 본다)
   * 돌려주는 줄: { kind:'item'|'total'|'fee', raw, read(읽힌 코드), code(제안 코드), match, options[], qty, amounts[], conf, review, page, line }
   */
  function parseText(text, idx, opts) {
    opts = opts || {};
    var clean = scrub(text), rows = [], lines = norm(clean.text).split('\n');
    lines.forEach(function (line, li) {
      if (!line.trim()) return;
      var amts = amounts(line), base = { raw: line.trim().slice(0, 200), amounts: amts, page: opts.page || 1, line: li };
      if (TOTAL.test(line)) { rows.push(Object.assign({ kind: 'total' }, base)); return; }
      var parts = line.match(/[A-Z0-9][A-Z0-9-]*/g) || [], used = new Set(), found = [];
      /* 글자 인식이 코드를 두세 토막으로 끊어 놓은 경우(RM80 F91L1A)를 먼저 이어 본다 */
      for (var n = 3; n >= 2; n--) for (var i = 0; i + n <= parts.length; i++) {
        var idxs = []; for (var k = 0; k < n; k++) idxs.push(i + k);
        if (idxs.some(function (x) { return used.has(x); })) continue;
        var joined = idxs.map(function (x) { return parts[x]; }).join('');
        if (!isCode(joined) || idxs.some(function (x) { return amounts(parts[x]).length || UNIT.test(parts[x]); })) continue;
        var mj = matchWord(joined, idx);
        if (mj.kind === 'exact' || mj.kind === 'corrected') { idxs.forEach(function (x) { used.add(x); }); found.push({ at: i, read: idxs.map(function (x) { return parts[x]; }).join(' '), m: { kind: mj.kind === 'exact' ? 'joined' : 'corrected', code: mj.code, options: mj.options } }); }
      }
      parts.forEach(function (w, i) { if (used.has(i) || !isCode(w)) return; found.push({ at: i, read: w, m: matchWord(w, idx) }); });
      found.sort(function (a, b) { return a.at - b.at; });
      if (!found.length) { if (FEE.test(line) && amts.length) rows.push(Object.assign({ kind: 'fee' }, base)); return; }
      /* 등록된 코드가 한 줄에 있으면 그 줄의 다른 미등록 낱말(색상 코드·일련번호)은 제품으로 세지 않는다 */
      var known = found.filter(function (f) { return f.m.kind !== 'none'; });
      (known.length ? known : found.slice(0, 1)).forEach(function (f) {
        var conf = CONF[f.m.kind], lc = opts.lineConf && opts.lineConf[li];
        if (typeof lc === 'number' && lc < 60) conf = Math.min(conf, 0.5);
        rows.push(Object.assign({ kind: 'item', read: f.read, code: f.m.code, match: f.m.kind, options: f.m.options, qty: quantity(line, f.read), conf: conf, review: conf < 0.8, fee: FEE.test(line) }, base));
      });
    });
    return { rows: rows, removed: clean.removed };
  }
  /*
   * 여러 장 합치기 — 앞 장의 끝과 뒷 장의 처음에 **같은 줄**(코드·수량·금액이 같음)이 겹치면 겹쳐 찍힌 것으로 보고 뒤쪽을 뺀다(dup:true).
   * 같은 모델이 떨어진 자리에 또 나오거나 금액·수량이 다르면 실제로 여러 대를 산 것으로 보고 남긴다(again:true 로 표시만).
   * dup 은 되돌릴 수 있게 지우지 않고 표시만 한다.
   */
  function mergePages(pages) {
    var all = [], key = function (r) { return [r.kind, r.code || '', r.qty || '', (r.amounts || []).join('/')].join('|'); };
    pages.forEach(function (rows, pi) {
      var cur = rows.map(function (r) { return Object.assign({}, r, { page: pi + 1 }); });
      if (pi > 0) {
        var prev = pages[pi - 1].filter(function (r) { return r.kind === 'item'; }), next = cur.filter(function (r) { return r.kind === 'item'; });
        var max = Math.min(prev.length, next.length, 5), overlap = 0;
        for (var n = max; n >= 1; n--) {
          var okAll = true; for (var i = 0; i < n; i++) if (key(prev[prev.length - n + i]) !== key(next[i])) { okAll = false; break; }
          if (okAll) { overlap = n; break; }
        }
        for (var j = 0; j < overlap; j++) next[j].dup = true;
      }
      all = all.concat(cur);
    });
    var seen = new Map();
    all.forEach(function (r) { if (r.kind !== 'item' || r.dup) return; if (seen.has(r.code)) r.again = true; else seen.set(r.code, 1); });
    return all;
  }
  /* 비교·집계에 넘길 수 있는 줄 — 제품이고, 겹침이 아니고, 확신이 높거나 사람이 확정한 것만 */
  function confirmed(rows) { return rows.filter(function (r) { return r.kind === 'item' && !r.dup && !r.skip && (r.ok === true || (r.ok !== false && !r.review)); }); }
  /*
   * 사진 상태 — 회색조 픽셀(0~255, 가로 w × 세로 h)로 흐림·반사·잘림·크기를 어림한다. 숫자는 「다시 찍으라고 권할지」를 정할 뿐이다.
   */
  function imageQuality(gray, w, h, srcW, srcH) {
    var n = w * h, lap = 0, cnt = 0, bright = 0, edgeInk = 0, edgeN = 0, ink = 0;
    for (var y = 1; y < h - 1; y++) for (var x = 1; x < w - 1; x++) {
      var i = y * w + x, v = 4 * gray[i] - gray[i - 1] - gray[i + 1] - gray[i - w] - gray[i + w];
      lap += v * v; cnt++;
    }
    for (var p = 0; p < n; p++) { if (gray[p] >= 250) bright++; if (gray[p] < 110) ink++; }
    var band = Math.max(2, Math.round(Math.min(w, h) * 0.02));
    for (var yy = 0; yy < h; yy++) for (var xx = 0; xx < w; xx++) {
      if (xx < band || yy < band || xx >= w - band || yy >= h - band) { edgeN++; if (gray[yy * w + xx] < 110) edgeInk++; }
    }
    var sharp = cnt ? lap / cnt : 0, glare = n ? bright / n : 0, inkAll = n ? ink / n : 0, inkEdge = edgeN ? edgeInk / edgeN : 0;
    var issues = [];
    /* 가격표 띠는 한쪽이 짧은 것이 정상이라 긴 변으로 본다 */
    if (Math.max(srcW || w, srcH || h) < 700) issues.push('small');
    if (sharp < 60) issues.push('blur');
    /* 흰 종이는 원래 밝다 — 밝기만으로는 반사를 못 가른다. 하얗게 날아가 글자가 거의 안 남았을 때만 말한다 */
    if (glare > 0.45 && inkAll < 0.004) issues.push('glare');
    if (inkEdge > 0.12 && inkEdge > inkAll * 1.5) issues.push('cut');
    return { sharp: Math.round(sharp), glare: Math.round(glare * 100) / 100, edge: Math.round(inkEdge * 100) / 100, issues: issues };
  }
  var ISSUE_TEXT = { small: '사진이 작습니다. 가격표에 더 가까이 대고 찍어 주세요.', blur: '글자가 흐립니다. 초점을 맞춰 다시 찍어 주세요.',
    glare: '하얗게 날아가 글자가 거의 보이지 않습니다. 반사를 피해 각도를 바꿔 다시 찍어 주세요.', cut: '가장자리에서 글자가 잘린 것 같습니다. 가격표 전체가 들어오게 찍어 주세요.' };
  function qualityAdvice(q) { return q.issues.map(function (k) { return ISSUE_TEXT[k]; }); }
  return { norm: norm, fold: fold, isCode: isCode, scrub: scrub, buildIndex: buildIndex, amounts: amounts, quantity: quantity, matchWord: matchWord,
    parseText: parseText, mergePages: mergePages, confirmed: confirmed, imageQuality: imageQuality, qualityAdvice: qualityAdvice, PAGE_BREAK: '\n--- 다음 장 ---\n' };
});
