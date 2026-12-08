import { writeFileSync } from 'node:fs';

const out = [];
const log = (...a) => { out.push(a.map(String).join(' ')); };

async function j(p, o={}) {
  o.signal = AbortSignal.timeout(6000);
  const r = await fetch(p, o);
  let body = {};
  try { body = await r.json(); } catch {}
  return { status: r.status, body };
}

try {
  const B = 'http://localhost:3200';
  log('start');
  const login = await j(B + '/auth/login', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email: 'demo@example.com', password: 'demo1234' }),
  });
  log('LOGIN', login.status, !!login.body.token);
  const tok = login.body.token;
  const H = { Authorization: 'Bearer ' + tok, 'Content-Type': 'application/json' };

  const hh = await j(B + '/households', { headers: H });
  log('HOUSEHOLDS', hh.status, JSON.stringify(hh.body.households));
  const hhid = hh.body.households?.[0]?.id || 'seed-household';

  const cur = await j(`${B}/list/current?householdId=${hhid}`, { headers: H });
  log('CURRENT_LIST', cur.status, 'entries=', cur.body.entries?.length, 'first=', cur.body.entries?.[0]?.name);

  const ov = await j(`${B}/inventory/overview?householdId=${hhid}`, { headers: H });
  log('OVERVIEW', ov.status, 'lots=', ov.body.lots?.length, 'sample=', JSON.stringify(ov.body.lots?.[0]));

  const sug = await j(`${B}/suggest/restock`, { method: 'POST', headers: H, body: JSON.stringify({ householdId: hhid }) });
  log('SUGGEST', sug.status, 'suggestions=', sug.body.suggestions?.length, 'notif=', sug.body.notificationsCreated);

  const items = await j(`${B}/inventory/items?householdId=${hhid}`, { headers: H });
  const milk = items.body.items?.find(i => i.name.includes('Milk'));
  const pr = await j(`${B}/prices/item/${milk?.id}/history`, { headers: H });
  log('PRICES', pr.status, 'count=', pr.body.history?.length);

  const ais = await j(`${B}/list/aisles?householdId=${hhid}`, { headers: H });
  log('AISLES', ais.status, 'groups=', Object.keys(ais.body.aisles || {}));

  const rec = await j(`${B}/recipes?householdId=${hhid}`, { headers: H });
  log('RECIPES', rec.status, 'count=', rec.body.recipes?.length);

  // Authorization: a user who is NOT a member must get 403 on household data.
  const alt = await j(`${B}/auth/register`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email: `alt${Date.now()}@example.com`, password: 'secret1234', name: 'Alt' }),
  });
  log('ALT_REGISTER', alt.status, !!alt.body.token);
  if (alt.body.token) {
    const H2 = { Authorization: 'Bearer ' + alt.body.token, 'Content-Type': 'application/json' };
    const deniedList = await j(`${B}/list/current?householdId=${hhid}`, { headers: H2 });
    log('NON_MEMBER_LIST', deniedList.status, '(expected 403)');
    const deniedInv = await j(`${B}/inventory/items?householdId=${hhid}`, { headers: H2 });
    log('NON_MEMBER_INV', deniedInv.status, '(expected 403)');
    const deniedP = await j(`${B}/prices/item/${milk?.id}/history`, { headers: H2 });
    log('NON_MEMBER_PRICE', deniedP.status, '(expected 403)');
  }

  const four = await j(`${B}/no/such/route`, { headers: H });
  log('UNKNOWN_ROUTE', four.status, '(expected 404)');

  log('SMOKE_OK');
} catch (e) {
  log('SMOKE_ERROR', e.message);
}

writeFileSync('scripts/smoke.log', out.join('\n') + '\n');
console.log('wrote log');
