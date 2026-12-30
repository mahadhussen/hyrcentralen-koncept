/* Kör: node --test test/   Facit är hyrcentralen.com/priser, avläst 2026-12-30. */
const test = require('node:test'), assert = require('node:assert'), fs = require('fs'), vm = require('vm'), path = require('path');
const rot = path.join(__dirname, '..', 'assets');
const las = f => fs.readFileSync(path.join(rot, f), 'utf8');
function varld(lager = {}) {
  const w = { localStorage: { getItem: k => (k in lager ? lager[k] : null), setItem: (k, v) => { lager[k] = String(v); } }, addEventListener() {} };
  w.window = w; w.self = w; vm.createContext(w);
  ['data.js', 'pris.js', 'store.js'].forEach(f => vm.runInContext(las(f), w));
  return w;
}
const w = varld(), P = w.HCPris;
const FACIT = { A: [530, 1.85, 750, 600, 2495, 2595, 950, 60], B: [630, 2.2, 850, 700, 2695, 2795, 1100, 60], C: [690, 2.7, 1100, 790, 3395, 3495, 1595, 60],
  D: [850, 2.8, 1395, 1050, 3995, 5200, 1895, 60], E: [995, 3, 1795, 1300, 4995, 6895, 3200, 100], F: [1450, 3.5, 2595, 1900, 6700, 8995, 4295, 150], G: [1895, 4, 2995, 2200, 7700, 9995, 4795, 150] };
const q = o => P.quote({ km: 0, ...o });

test('prislistan stämmer mot kundens sida', () => {
  for (const g in FACIT) { const d = w.HC_DATA[g]; assert.deepEqual([d.d100, d.exkm, d.dfri, d.exdygn, d.v700, d.vfri, d.weekend, d.selfRed], FACIT[g]); }
});
test('handräknade priser i ören', () => {
  assert.equal(q({ group: 'A', days: 1 }).total, 53000);
  assert.equal(q({ group: 'A', days: 4 }).total, 212000);
  assert.equal(q({ group: 'A', days: 5 }).total, 249500, '5 dygn: veckan 2 495 slår 2 650');
  assert.equal(q({ group: 'A', days: 8 }).total, 309500, 'vecka 2 495 + extra dygn 600');
  assert.equal(q({ group: 'A', days: 14 }).total, 499000);
  assert.equal(q({ group: 'A', days: 2, km: 350 }).total, 133750, '1 060 + 150 × 1,85');
  assert.equal(q({ group: 'A', days: 4, km: 700 }).total, 249500, 'vecka 700 km slår 4 dygn + 300 extra km');
  assert.equal(q({ group: 'E', days: 3, self: true }).total, 328500, '2 985 + 3 × 100');
  assert.equal(q({ group: 'A', days: 3, fri: true, km: 5000 }).total, 225000);
  assert.equal(q({ group: 'A', days: 4, fri: true }).total, 259500, 'vecka fria km slår 4 × 750');
});
test('helgpaket bara från fredag, högst tre dygn', () => {
  assert.equal(q({ group: 'A', from: '2027-01-08', to: '2027-01-11' }).total, 95000);
  assert.equal(q({ group: 'A', from: '2027-01-07', to: '2027-01-10' }).total, 159000);
  assert.equal(q({ group: 'A', from: '2027-01-08', to: '2027-01-12' }).total, 212000);
  assert.equal(q({ group: 'E', from: '2027-01-08', to: '2027-01-11' }).total, 298500, 'tre dygn billigare än helg');
});
test('oberoende räkning: aldrig dyrare än något alternativ, 1 till 60 dygn', () => {
  let fall = 0;
  for (const g in FACIT) for (let n = 1; n <= 60; n++) for (const km of [0, 90, 333, 700, 1500, 6000]) for (const fri of [false, true]) {
    const [d, ex, df, exd, v, vf] = FACIT[g].map(x => Math.round(x * 100));
    const h = Math.floor(n / 7), r = n % 7, u = Math.ceil(n / 7), o = i => Math.max(0, km - i) * ex;
    const alt = fri ? [df * n, vf * u] : [d * n + o(100 * n), v * u + o(700 * u)];
    if (h) alt.push(fri ? vf * h + df * r : v * h + exd * r + o(700 * h + 100 * r));
    const r2 = q({ group: g, days: n, km, fri });
    assert.equal(r2.total, Math.min(...alt), `${g} ${n} ${km} ${fri}`);
    assert.equal(r2.total, r2.rader.reduce((a, x) => a + x.v, 0)); assert.ok(Number.isInteger(r2.total)); fall++;
  }
  assert.equal(fall, 5040);
});
test('datum: skottår, årsskifte, sommartid, ogiltigt', () => {
  assert.equal(P.days('2026-12-30', '2027-01-02'), 3); assert.equal(P.days('2027-03-27', '2027-03-29'), 2);
  assert.equal(P.days('2028-02-28', '2028-03-01'), 2); assert.equal(P.days('2027-01-05', '2027-01-04'), 0);
  assert.equal(P.days('2027-02-30', '2027-03-02'), 0); assert.equal(P.addDays('2026-12-31', 1), '2027-01-01');
});
test('slutpris: faktisk sträcka, försening och tidig retur', () => {
  const b = { group: 'A', from: '2027-01-04', to: '2027-01-06', km: 0, km_out: 1000 };
  assert.equal(P.settle(b, 1150, '2027-01-06').total, 106000);
  assert.equal(P.settle(b, 1350, '2027-01-06').total, 133750);
  assert.equal(P.settle(b, 1150, '2027-01-07').total, 159000);
  assert.equal(P.settle(b, 1150, '2027-01-05').total, 106000);
  assert.equal(P.settle(b, 999, '2027-01-06'), null);
});
test('moms och format', () => {
  const m = P.moms(249500); assert.equal(m.netto, 199600); assert.equal(m.moms, 49900);
  for (let t = 1; t < 5000; t++) { const x = P.moms(t); assert.equal(x.netto + x.moms, t); }
  assert.equal(P.kr(133750), '1\u00a0337,50\u00a0kr'); assert.equal(P.kr(5), '0,05\u00a0kr'); assert.equal(P.kr(249500), '2\u00a0495\u00a0kr');
});

const kund = { namn: 'Test Person', tel: '070-174 06 40', km: 100 };
test('samma bil bokas aldrig två gånger, gruppen tar slut', async () => {
  const H = varld().HC, t = H.idag(), from = P.addDays(t, 20), to = P.addDays(t, 22), tagna = [];
  for (let i = 0; i < 5; i++) tagna.push((await H.book({ ...kund, group: 'A', from, to })).bil);
  assert.equal(new Set(tagna).size, 5);
  await assert.rejects(H.book({ ...kund, group: 'A', from, to }), e => e.kod === 'full');
  await assert.rejects(H.book({ ...kund, group: 'A', from: to, to: P.addDays(t, 24) }), e => e.kod === 'full', 'samma dag som retur');
  assert.ok(await H.book({ ...kund, group: 'A', from: P.addDays(t, 23), to: P.addDays(t, 24) }));
});
test('slumpade bokningar ger aldrig två hyror på samma bil och dag', async () => {
  const H = varld().HC, t = H.idag(); let x = 7; const r = n => (x = (x * 48271) % 2147483647) % n;
  for (let i = 0; i < 400; i++) { const a = r(40), g = 'ABCDEFG'[r(7)]; await H.book({ ...kund, group: g, from: P.addDays(t, a), to: P.addDays(t, a + r(9)) }).catch(e => assert.equal(e.kod, 'full')); }
  const s = H.state(), upptagen = {};
  s.bokningar.filter(b => ['bokad', 'ute'].includes(b.status)).forEach(b => { for (let d = b.from; d <= b.to; d = P.addDays(d, 1)) { const k = b.bil + d; assert.ok(!upptagen[k], k); upptagen[k] = 1; } });
  assert.ok(s.bokningar.every(b => H.bil(s, b.bil).group === b.group)); assert.ok(!s.bokningar.some(b => H.bil(s, b.bil).verkstad));
});
test('försenad bil spärrar tills den är tillbaka, avbokning släpper', async () => {
  const H = varld().HC, t = H.idag(), s = H.state(), sen = s.bokningar.find(b => b.status === 'ute' && b.to < t);
  assert.ok(!H.lediga('C', t, t).some(v => v.id === sen.bil));
  await H.takeBack(sen.id, { km: sen.km_out + 380 });
  assert.ok(H.lediga('C', t, t).some(v => v.id === sen.bil));
  const b = await H.book({ ...kund, group: 'G', from: P.addDays(t, 5), to: P.addDays(t, 6) }), fore = H.lediga('G', b.from, b.to).length;
  await H.cancel(b.id); assert.equal(H.lediga('G', b.from, b.to).length, fore + 1);
});
test('hela flödet: boka, lämna ut, ta emot, ett enda fakturautkast', async () => {
  const H = varld().HC, t = H.idag(), b = await H.book({ ...kund, group: 'A', from: t, to: P.addDays(t, 2) });
  await assert.rejects(H.takeBack(b.id, { km: 9e5 }), e => e.kod === 'status');
  await assert.rejects(H.handOut(b.id, { km: 1000 }), e => e.kod === 'sign');
  await H.handOut(b.id, { km: 1000, sign: { namn: 'Test' } });
  await assert.rejects(H.cancel(b.id), e => e.kod === 'status');
  await assert.rejects(H.takeBack(b.id, { km: 900 }), e => e.kod === 'km');
  const f = await H.takeBack(b.id, { km: 1350, ovrigt: { t: 'Drivmedel', ore: 30000 } });
  const vantat = P.quote({ group: 'A', from: b.from, to: b.to, km: 350 }).total + 30000;
  assert.equal(f.total, vantat); assert.equal(f.netto + f.moms, f.total); assert.equal(f.status, 'utkast');
  await assert.rejects(H.takeBack(b.id, { km: 1350 }), e => e.kod === 'status');
  assert.equal(H.state().fakturor.filter(x => x.bokning === b.id).length, 1);
});
test('stoppar fel indata och sparar inget då', async () => {
  const lager = {}, H = varld(lager).HC, t = H.idag(); H.state(); const fore = lager.hc_demo_v2;
  for (const [o, kod] of [[{ group: 'X' }, 'bil'], [{ from: P.addDays(t, -1) }, 'datum'], [{ to: P.addDays(t, -1) }, 'datum'], [{ to: P.addDays(t, 90) }, 'datum'], [{ namn: ' ' }, 'namn'], [{ tel: '12' }, 'tel']])
    await assert.rejects(H.book({ ...kund, group: 'A', from: t, to: t, ...o }), e => e.kod === kod);
  assert.equal(lager.hc_demo_v2, fore);
});
test('demodatan är rimlig: skåpbil F full i dag, inga dubbla', () => {
  const H = varld().HC, t = H.idag(); assert.equal(H.lediga('F', t, P.addDays(t, 1)).length, 0);
  'ABCDEG'.split('').forEach(g => assert.ok(H.lediga(g, t, P.addDays(t, 1)).length > 0, g));
});
