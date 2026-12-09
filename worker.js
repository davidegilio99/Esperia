// Esperia — Worker di Cloudflare: serve il gioco e fa da ponte con gli occhiali Even G2.
//   POST /api/g2/push            il gioco manda un'istantanea dello stato  {code, snap}
//   GET  /api/g2/widget?code=…   il telefono (widget della Dashboard) chiede il testo da mostrare
// L'istantanea contiene valori e velocità: qui si stima lo stato attuale anche a gioco chiuso.
const CORS = { 'access-control-allow-origin': '*', 'access-control-allow-methods': 'GET,POST,OPTIONS', 'access-control-allow-headers': 'content-type' };
const json = (o, st = 200) => new Response(JSON.stringify(o), { status: st, headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store', ...CORS } });
const CODE = /^[A-Z2-9]{6}$/;

export default {
  async fetch(req, env) {
    const u = new URL(req.url);
    // il vecchio prototipo ora è il gioco principale
    if (u.pathname === '/prototipo' || u.pathname.startsWith('/prototipo/')) return Response.redirect(new URL('/', u).toString(), 301);
    if (!u.pathname.startsWith('/api/g2/')) return env.ASSETS.fetch(req);
    if (req.method === 'OPTIONS') return new Response(null, { status: 204, headers: CORS });

    if (u.pathname === '/api/g2/push' && req.method === 'POST') {
      const txt = await req.text();
      if (txt.length > 16000) return json({ ok: false, error: 'troppo grande' }, 413);
      let b; try { b = JSON.parse(txt); } catch { return json({ ok: false }, 400); }
      if (!CODE.test(b?.code || '') || typeof b.snap !== 'object') return json({ ok: false }, 400);
      await env.G2.put('g2:' + b.code, JSON.stringify(b.snap), { expirationTtl: 60 * 60 * 24 * 60 });
      return json({ ok: true });
    }

    if (u.pathname === '/api/g2/widget' && req.method === 'GET') {
      const code = (u.searchParams.get('code') || '').trim().toUpperCase();
      if (!CODE.test(code)) return json(msg('Inserisci il codice', "Nel gioco: Menu > Impostazioni >", 'Occhiali Even G2'));
      const raw = await env.G2.get('g2:' + code);
      if (!raw) return json(msg('Codice non trovato', 'Controlla il codice nel gioco:', 'Impostazioni > Occhiali Even G2'));
      return json(render(JSON.parse(raw), Date.now()));
    }
    return json({ ok: false }, 404);
  },
};

function msg(a, b, c) { const t = `ESPERIA\n${a}\n${b}\n${c}`; return { card: t, exp: t, title: 'Esperia' }; }

const f1 = v => (Math.round(v * 10) / 10).toFixed(1).replace('.', ',');
const hhmm = h => String(Math.floor(h)).padStart(2, '0') + ':' + String(Math.floor((h % 1) * 60)).padStart(2, '0');
const bar = (p, n = 8) => { const k = Math.max(0, Math.min(n, Math.round(p * n))); return '━'.repeat(k) + '─'.repeat(n - k); };
const ago = ms => ms < 90e3 ? 'adesso' : ms < 3600e3 ? Math.round(ms / 60e3) + ' min fa' : Math.round(ms / 3600e3) + ' h fa';
const mins = ms => ms < 60e3 ? '<1 min' : ms < 3600e3 ? Math.round(ms / 60e3) + ' min' : (ms / 3600e3).toFixed(1).replace('.', ',') + ' h';

function render(s, now) {
  const dt = Math.max(0, now - s.t), gh = s.gh || 1 / 292000, dH = dt * gh;   // ore di gioco passate
  const est = (v, r) => Math.max(0, v + (r || 0) * dH);
  const SOL = 24.66, hAbs = s.h + dH, sol = s.sol + Math.floor(hAbs / SOL), h = hAbs % SOL;
  const o2 = est(s.o2, s.rt?.o2), h2o = est(s.h2o, s.rt?.h2o), food = est(s.food, s.rt?.food);
  const ready = [], wait = [];
  for (const it of s.items || []) {
    if (it.k === 'serra') { const ok = it.ready || (it.at && now >= it.at); (ok ? ready : wait).push(ok ? 'serra' : `serra tra ${mins(it.at - now)}`); continue; }
    const b = Math.min(it.c, it.b + (it.f || 0) * dt), p = b / it.c;
    if (p >= .5) ready.push(it.k); else if (it.f) wait.push(`${it.k} tra ${mins((it.c * .5 - b) / it.f)}`);
  }
  const cnt = {}; ready.forEach(k => cnt[k] = (cnt[k] || 0) + 1);
  const pronti = Object.entries(cnt).map(([k, n]) => n > 1 ? `${k} x${n}` : k).join(', ') || 'niente';
  const stale = dt > 10 * 60e3;
  if (s.dead) { const t = `ESPERIA  Sol ${s.sol}\nMissione fallita.\nApri il gioco per ricominciare.`; return { card: t, exp: t, title: 'Esperia' }; }

  const card = [
    `ESPERIA  Sol ${sol} ${hhmm(h)}`,
    `Salute ${s.hp}%  Morale ${s.mood}%`,
    `Acqua ${f1(h2o)} L  Cibo ${Math.round(food)}`,
    `O2 ${f1(o2)} kg  Tuta ${f1(s.suit)} h`,
    `Pronti: ${pronti}`,
    s.warn ? `! ${s.warn}` : s.faults?.length ? `Guasto: ${s.faults.join(', ')}` : `${s.task}`,
    stale ? `(stima, gioco ${ago(dt)})` : `agg. ${ago(dt)}`,
  ].join('\n');

  const lines = (s.items || []).filter(it => it.k !== 'serra').slice(0, 3).map(it => {
    const b = Math.min(it.c, it.b + (it.f || 0) * dt); return `${it.n.padEnd(14).slice(0, 14)} ${bar(b / it.c)} ${Math.round(b / it.c * 100)}%`;
  });
  const exp = [
    `ESPERIA  Sol ${sol} ${hhmm(h)}   Salute ${s.hp}%  Morale ${s.mood}%`,
    `Acqua ${f1(h2o)} L  Cibo ${Math.round(food)}  O2 ${f1(o2)} kg  En. ${Math.round(s.bat)}/${s.cap}`,
    `Da raccogliere: ${pronti}`,
    wait.length ? `In arrivo: ${wait.slice(0, 3).join(', ')}` : '',
    ...lines,
    `Astronauta: ${s.task}${s.en != null ? ` (forze ${s.en}%)` : ''}`,
    s.faults?.length ? `Guasti: ${s.faults.join(', ')}` : '',
    s.warn ? `Attenzione: ${s.warn}` : (stale ? `Stima: il gioco è chiuso da ${ago(dt).replace(' fa', '')}` : `Aggiornato ${ago(dt)}`),
  ].filter(Boolean).slice(0, 9).join('\n');
  return { card: trim(card), exp: trim(exp), title: 'Esperia' };
}
// il widget accetta al massimo 512 byte per contenitore
function trim(t) { const e = new TextEncoder(); while (e.encode(t).length > 500) t = t.slice(0, -1); return t; }
