#!/usr/bin/env node
/**
 * 서비스워커 「미니앱 문서 1.5초 규칙」 검사 (2026-12-12 속도 개선 1차)
 *
 * sw.js 를 가짜 브라우저(캐시·fetch·응답) 위에 올려, 미니앱 iframe 요청이 아래처럼 처리되는지 본다.
 *   ① 캐시 있음 + 인터넷 느림(3초)   → 1.5초 무렵 캐시를 내주고, 새 판은 뒤에서 캐시에 들어간다
 *   ② 캐시 있음 + 인터넷 빠름(0.2초) → 새 판
 *   ③ 캐시 없음 + 인터넷 느림         → 기다려서 새 판(지금과 같다)
 *   ④ 캐시 있음 + 인터넷 끊김         → 캐시
 *   ⑤ 캐시 없음 + 인터넷 끊김         → 오류 응답(지금과 같다)
 *   ⑥ 딥링크(?q=…)                   → 쿼리 없는 캐시를 찾아 쓴다
 *   ⑦ 앱 바깥 틀(Next 페이지)         → 지금처럼 네트워크 우선(1.5초 규칙 안 탐)
 */
import fs from 'node:fs';
import vm from 'node:vm';

const SRC = fs.readFileSync(new URL('../public/sw.js', import.meta.url), 'utf8');
let failed = 0;
const pass = (m) => console.log('  ✅ ' + m);
const fail = (m) => { failed++; console.log('  ❌ ' + m); };

class Res {
  constructor(body, ok = true) { this.body = body; this.ok = ok; this.used = false; this.headers = new Map([['content-type', 'text/html']]); }
  clone() { if (this.used) throw new Error('body used'); return new Res(this.body, this.ok); }
  text() { this.used = true; return Promise.resolve(this.body); }
  static error() { const r = new Res('', false); r.isError = true; return r; }
}

function world({ cached, netMs, netFail }) {
  const store = new Map();
  if (cached) store.set('/finder-app.html', new Res(cached));
  const waits = [];
  const keyOf = (r, ignore) => { const u = new URL(typeof r === 'string' ? 'https://x' + r : r.url); return ignore ? u.pathname : u.pathname + u.search; };
  const cache = {
    match: (r, o) => Promise.resolve(store.get(keyOf(r, o && o.ignoreSearch)) || [...store.entries()].find(([k]) => k === keyOf(r, false))?.[1]),
    put: (r, res) => { store.set(keyOf(r, false), res); return Promise.resolve(); },
  };
  const listeners = {};
  const self = {
    addEventListener: (n, f) => { listeners[n] = f; },
    skipWaiting() {}, clients: { claim: () => Promise.resolve(), matchAll: () => Promise.resolve([]) },
    location: { origin: 'https://x' },
  };
  const ctx = {
    self, URL, Promise, console, setTimeout, Request: class { constructor(u) { this.url = 'https://x' + u; } },
    Response: Res,
    caches: { open: () => Promise.resolve(cache), keys: () => Promise.resolve([]), delete: () => Promise.resolve(true) },
    fetch: (r) => new Promise((ok, no) => setTimeout(() => netFail ? no(new Error('offline')) : ok(new Res('NEW')), netMs ?? 10)),
  };
  vm.createContext(ctx);
  vm.runInContext(SRC, ctx);
  const go = (path, destination = 'iframe') => new Promise((done) => {
    const t0 = Date.now();
    const e = {
      request: { method: 'GET', mode: 'navigate', destination, url: 'https://x' + path },
      respondWith: (p) => Promise.resolve(p).then((res) => done({ res, ms: Date.now() - t0 })),
      waitUntil: (p) => waits.push(p),
    };
    listeners.fetch(e);
  });
  return { go, store, settle: () => Promise.all(waits) };
}

console.log('서비스워커 미니앱 1.5초 규칙');
{
  const w = world({ cached: 'OLD', netMs: 3000 });
  const { res, ms } = await w.go('/finder-app.html');
  if (res.body === 'OLD' && ms >= 1400 && ms < 2200) pass(`① 캐시 있음·인터넷 느림 → ${ms}ms 에 캐시를 보여줌`);
  else fail(`① 기대: 약 1500ms 에 OLD / 실제: ${ms}ms 에 ${res.body}`);
  await w.settle();
  const after = w.store.get('/finder-app.html');
  if (after && after.body === 'NEW') pass('① 새 판은 뒤에서 받아 캐시에 넣음');
  else fail('① 새 판이 캐시에 안 들어감');
}
{
  const w = world({ cached: 'OLD', netMs: 200 });
  const { res, ms } = await w.go('/finder-app.html');
  if (res.body === 'NEW') pass(`② 캐시 있음·인터넷 빠름 → ${ms}ms 에 새 판`); else fail(`② 기대 NEW / 실제 ${res.body}`);
}
{
  const w = world({ cached: null, netMs: 2500 });
  const { res, ms } = await w.go('/finder-app.html');
  if (res.body === 'NEW' && ms >= 2400) pass(`③ 캐시 없음·인터넷 느림 → ${ms}ms 기다려 새 판`); else fail(`③ 기대 2500ms NEW / 실제 ${ms}ms ${res.body}`);
}
{
  const w = world({ cached: 'OLD', netFail: true, netMs: 50 });
  const { res } = await w.go('/finder-app.html');
  if (res.body === 'OLD') pass('④ 캐시 있음·인터넷 끊김 → 캐시'); else fail(`④ 기대 OLD / 실제 ${res.body}`);
}
{
  const w = world({ cached: null, netFail: true, netMs: 50 });
  const { res } = await w.go('/finder-app.html');
  if (res.isError) pass('⑤ 캐시 없음·인터넷 끊김 → 오류 응답(지금과 같음)'); else fail('⑤ 오류 응답이 아님');
}
{
  const w = world({ cached: 'OLD', netMs: 3000 });
  const { res } = await w.go('/finder-app.html?q=비스포크');
  if (res.body === 'OLD') pass('⑥ 딥링크(?q=…)도 쿼리 없는 캐시를 찾아 1.5초 뒤 보여줌'); else fail(`⑥ 기대 OLD / 실제 ${res.body}`);
}
{
  const w = world({ cached: 'OLD', netMs: 2500 });
  const { res, ms } = await w.go('/finder-app.html', 'document');
  if (res.body === 'NEW' && ms >= 2400) pass('⑦ 앱 바깥 틀(최상위 문서)은 지금처럼 네트워크 우선'); else fail(`⑦ 기대 NEW 2500ms / 실제 ${res.body} ${ms}ms`);
}
console.log(failed ? `\n실패 ${failed}건` : '\n모두 통과');
process.exit(failed ? 1 : 0);
