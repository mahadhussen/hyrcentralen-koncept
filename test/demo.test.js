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
  assert.equal(q({ group: 'A', from: '2027-01-08', to: '2027-01-11', helg: true }).total, 95000);
  assert.equal(q({ group: 'A', from: '2027-01-07', to: '2027-01-10', helg: true }).total, 159000);
  assert.equal(q({ group: 'A', from: '2027-01-08', to: '2027-01-12', helg: true }).total, 212000);
  assert.equal(q({ group: 'E', from: '2027-01-08', to: '2027-01-11', helg: true }).total, 298500, 'tre dygn billigare än helg');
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
  for (let i = 0; i < 400; i++) { const a = r(40), g = 'ABCDEFG'[r(7)], typ = g === 'E' ? ['9-sits', 'Skåp'][i % 2] : undefined; await H.book({ ...kund, group: g, typ, from: P.addDays(t, a), to: P.addDays(t, a + r(9)) }).catch(e => assert.equal(e.kod, 'full')); }
  const s = H.state(), upptagen = {};
  s.bokningar.filter(b => ['bokad', 'ute'].includes(b.status)).forEach(b => { for (let d = b.from; d <= b.to; d = P.addDays(d, 1)) { const k = b.bil + d; assert.ok(!upptagen[k], k); upptagen[k] = 1; } });
  assert.ok(s.bokningar.every(b => H.bil(s, b.bil).group === b.group && H.bil(s, b.bil).typ === b.typ)); assert.ok(!s.bokningar.some(b => H.bil(s, b.bil).verkstad));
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
  const m0 = H.bil(H.state(), b.bil).matare;
  await assert.rejects(H.takeBack(b.id, { km: 9e5 }), e => e.kod === 'status');
  await assert.rejects(H.handOut(b.id, { km: m0 }), e => e.kod === 'sign');
  await H.handOut(b.id, { km: m0, sign: { namn: 'Test' } });
  await assert.rejects(H.cancel(b.id), e => e.kod === 'status');
  await assert.rejects(H.takeBack(b.id, { km: m0 - 100 }), e => e.kod === 'km');
  const f = await H.takeBack(b.id, { km: m0 + 350, ovrigt: { t: 'Drivmedel', ore: 30000 } });
  const vantat = P.quote({ group: 'A', from: b.from, to: b.to, km: 350 }).total + 30000;
  assert.equal(f.total, vantat); assert.equal(f.netto + f.moms, f.total); assert.equal(f.status, 'utkast');
  await assert.rejects(H.takeBack(b.id, { km: m0 + 350 }), e => e.kod === 'status');
  assert.equal(H.state().fakturor.filter(x => x.bokning === b.id).length, 1);
});
test('stoppar fel indata och sparar inget då', async () => {
  const lager = {}, H = varld(lager).HC, t = H.idag(); H.state(); const fore = lager.hc_demo_v3; assert.ok(fore);
  for (const [o, kod] of [[{ group: 'X' }, 'bil'], [{ from: P.addDays(t, -1) }, 'datum'], [{ to: P.addDays(t, -1) }, 'datum'], [{ to: P.addDays(t, 90) }, 'datum'], [{ namn: ' ' }, 'namn'], [{ tel: '12' }, 'tel']])
    await assert.rejects(H.book({ ...kund, group: 'A', from: t, to: t, ...o }), e => e.kod === kod);
  assert.equal(lager.hc_demo_v3, fore);
});
test('demodatan är rimlig: skåpbil F full i dag, inga dubbla', () => {
  const H = varld().HC, t = H.idag(); assert.equal(H.lediga('F', t, P.addDays(t, 1)).length, 0);
  'ABCDEG'.split('').forEach(g => assert.ok(H.lediga(g, t, P.addDays(t, 1)).length > 0, g));
});

/* ---------- A. Pris. 2027-01-08 är en fredag. ---------- */
const fre = '2027-01-08', lor = '2027-01-09', son = '2027-01-10', man = '2027-01-11', tis = '2027-01-12';
test('A1: helgpaket bara när kunden valt det, fredag till söndag, åter senast måndag', () => {
  assert.equal(q({ group: 'A', from: fre, to: man }).plan, 'dygn');
  assert.equal(q({ group: 'A', from: fre, to: man }).total, 159000);
  assert.equal(q({ group: 'A', from: lor, to: man, helg: true }).total, 95000);
  assert.equal(q({ group: 'A', from: son, to: man, helg: true }).total, 53000, 'billigaste alternativet även när helg är vald');
  assert.equal(q({ group: 'A', from: fre, to: tis, helg: true }).plan, 'dygn');
  assert.equal(q({ group: 'A', from: fre, to: man, helg: true, fri: true }).plan, 'dygn');
  assert.equal(q({ group: 'A', from: man, to: tis, helg: true }).plan, 'dygn');
});
test('A1: helgpris erbjuds bara från fredag och när det är billigare', () => {
  assert.equal(q({ group: 'A', from: fre, to: man }).helgpris, 95000);
  assert.equal(q({ group: 'A', from: fre, to: man, self: true }).helgpris, 113000, 'helg + 3 × 60');
  assert.equal(q({ group: 'A', from: fre, to: man, helg: true }).helgpris, undefined);
  assert.equal(q({ group: 'A', from: lor, to: man }).helgpris, undefined);
  assert.equal(q({ group: 'A', from: fre, to: fre }).helgpris, undefined);
  assert.equal(q({ group: 'E', from: fre, to: man }).helgpris, undefined);
  assert.equal(P.helgMandag(fre), man); assert.equal(P.helgMandag(son), man); assert.equal(P.helgMandag(man), '');
});
test('A2: tolkningarna står i REGLER', () => {
  assert.equal(P.REGLER.helgPlusDygn, false); assert.equal(P.REGLER.senHamtning, 'fran_hamtning');
});
test('A3: okänd grupp ger valid:false', () => {
  for (const group of ['X', 'constructor', '__proto__', 'toString', undefined]) assert.equal(q({ group, days: 1 }).valid, false, String(group));
});
test('A4: slutpris med helg, och utan när bilen kom efter 07:00', () => {
  const b = { group: 'A', from: fre, to: man, km: 100, km_out: 1000, helg: true };
  assert.equal(P.settle(b, 1200, man).total, 95000);
  assert.equal(P.settle(b, 1200, man, true).total, 159000);
  assert.equal(P.settle({ ...b, helg: false }, 1200, man).total, 159000);
});

/* ---------- B. Lager ---------- */
const sign = { namn: 'Test' };
/* Ändrar det sparade direkt, för att spela upp att tid har gått. */
function med(fn) {
  const lager = {}, v = varld(lager), H = v.HC; H.state();
  const skriv = async () => { const s = JSON.parse(lager.hc_demo_v3); await fn(s); lager.hc_demo_v3 = JSON.stringify(s); };
  return { lager, v, H, P: v.HCPris, t: H.idag(), skriv };
}
const fredag = (H, P) => { let d = P.addDays(H.idag(), 20); while (P.parse(d).getDay() !== 5) d = P.addDays(d, 1); return d; };

test('B1: nyckel v3, 25 bilar, grupp E delad och D bara 7-sits', async () => {
  const { lager, H, P, t } = med(() => {}), s = H.state();
  assert.equal(JSON.parse(lager.hc_demo_v3).v, 3); assert.equal(s.bilar.length, 25);
  assert.deepEqual(Array.from(H.VAL, x => x.key), ['A', 'B', 'C', 'D', 'E9', 'ES', 'F', 'G']);
  assert.equal(H.VAL[3].modell, 'Peugeot 5008 · Kia Sorento'); assert.equal(H.VAL[5].modell, 'Peugeot Expert · Fiat Jumpy');
  assert.equal(s.bilar.filter(v => v.modell === 'Audi A6').length, 0);
  const d = P.addDays(t, 30);
  assert.equal(H.lediga('E', d, d, null, '9-sits').length, 1); assert.equal(H.lediga('E', d, d, null, 'Skåp').length, 2);
  await assert.rejects(H.book({ ...kund, group: 'E', from: d, to: d }), e => e.kod === 'bil');
  const b = await H.book({ ...kund, group: 'E', typ: '9-sits', from: d, to: d });
  assert.equal(b.typ, '9-sits'); assert.equal(H.bil(H.state(), b.bil).modell, 'Ford Custom');
  await assert.rejects(H.book({ ...kund, group: 'E', typ: '9-sits', from: d, to: d }), e => e.kod === 'full');
});
test('B2: hellre en bil som inte är försenad hos någon annan', async () => {
  const { H, P, t } = med(() => {}), sen = H.state().bokningar.find(b => b.status === 'ute' && b.to < t), d = P.addDays(t, 30);
  assert.equal(H.lediga('C', d, d)[0].id, sen.bil);
  assert.notEqual((await H.book({ ...kund, group: 'C', from: d, to: d })).bil, sen.bil);
});
test('B3: helgvalet består även när kunden gissat många km', async () => {
  const H = varld().HC, t = H.idag(); let f = P.addDays(t, 20); while (P.parse(f).getDay() !== 5) f = P.addDays(f, 1);
  const m = P.addDays(f, 3), b = await H.book({ ...kund, group: 'A', from: f, to: m, helg: true, km: 5000 });
  assert.equal(b.helg, true); assert.equal(P.settle({ ...b, km_out: 1000 }, 1100, m).total, 95000);
  assert.equal((await H.book({ ...kund, group: 'E', typ: 'Skåp', from: f, to: m, helg: true })).helg, false, 'helg dyrare än tre dygn');
});
test('B3: helg sparas på bokningen', async () => {
  const { H, P } = med(() => {}), f = fredag(H, P), m = P.addDays(f, 3);
  const b = await H.book({ ...kund, group: 'A', from: f, to: m, helg: true });
  assert.equal(b.helg, true); assert.equal(b.pris, 95000);
  assert.equal((await H.book({ ...kund, group: 'A', from: f, to: m })).helg, false);
  assert.equal((await H.book({ ...kund, group: 'A', from: f, to: m, helg: true, fri: true })).helg, false);
});
test('B4: sen hämtning flyttar from, kräver ny återlämningsdag och räknar om priset', async () => {
  let id, t, P;
  const x = med(s => { const b = s.bokningar.find(b => b.id === id); b.from = P.addDays(t, -3); b.to = P.addDays(t, -1); b.bil = s.bilar.filter(v => v.group === 'A')[3].id; });
  ({ t, P } = x); const H = x.H;
  id = (await H.book({ ...kund, group: 'A', from: P.addDays(t, 40), to: P.addDays(t, 41) })).id; await x.skriv();
  const km = H.bil(H.state(), H.state().bokningar.find(b => b.id === id).bil).matare;
  await assert.rejects(H.handOut(id, { km, sign }), e => e.kod === 'datum');
  await assert.rejects(H.handOut(id, { km, sign, to: P.addDays(t, -1) }), e => e.kod === 'datum');
  const b = await H.handOut(id, { km, sign, to: P.addDays(t, 4) });
  assert.equal(b.from, t); assert.equal(b.to, P.addDays(t, 4));
  assert.equal(b.pris, P.quote({ group: 'A', from: t, to: b.to, km: 100 }).total);
});
test('B4: ny återlämningsdag får inte krocka', async () => {
  const { H, P, t } = med(() => {}), d = P.addDays(t, 2);
  const a = await H.book({ ...kund, group: 'E', typ: '9-sits', from: t, to: t }).catch(e => e);
  assert.equal(a.kod, undefined, 'Ford Custom är ledig i dag');
  await H.book({ ...kund, group: 'E', typ: '9-sits', from: d, to: d });
  await assert.rejects(H.handOut(a.id, { km: 1e6, sign, to: d }), e => e.kod === 'bil');
});
test('B5: mätaren går aldrig bakåt och orimliga sträckor måste bekräftas', async () => {
  const { H, t } = med(() => {}), b = await H.book({ ...kund, group: 'A', from: t, to: t });
  const m = H.bil(H.state(), b.bil).matare;
  await assert.rejects(H.handOut(b.id, { km: m - 1, sign }), e => e.kod === 'km');
  await H.handOut(b.id, { km: m + 5, sign });
  assert.equal(H.bil(H.state(), b.bil).matare, m + 5);
  await assert.rejects(H.takeBack(b.id, { km: m + 5 + 1001 }), e => e.kod === 'rimlig');
  await H.takeBack(b.id, { km: m + 5 + 1001, saker: true });
  assert.equal(H.bil(H.state(), b.bil).matare, m + 1006);
  H.state().bokningar.filter(x => x.status === 'klar').forEach(x => assert.ok(H.bil(H.state(), x.bil).matare >= x.km_in));
});
test('mätaren vid utlämning: stort hopp frågas, fel värde går att rätta vid mottagning', async () => {
  const H = varld().HC, t = H.idag(), b = await H.book({ ...kund, group: 'A', from: t, to: P.addDays(t, 2) }), m = H.bil(H.state(), b.bil).matare, sign = { namn: 'T' };
  await assert.rejects(H.handOut(b.id, { km: m * 10, sign }), e => e.kod === 'rimlig');
  await H.handOut(b.id, { km: m * 10, sign, saker: true });
  await assert.rejects(H.takeBack(b.id, { km: m + 150 }), e => e.kod === 'km');
  await assert.rejects(H.takeBack(b.id, { km: m + 150, kmUt: m - 1 }), e => e.kod === 'kmUt');
  await assert.rejects(H.takeBack(b.id, { km: m + 150, kmUt: 0 }), e => e.kod === 'kmUt');
  const f = await H.takeBack(b.id, { km: m + 150, kmUt: m });
  assert.equal(f.total, 106000); assert.equal(H.bil(H.state(), b.bil).matare, m + 150);
});
test('B6: bil ur drift flyttar kommande bokningar till samma slags bil', async () => {
  const { H, P, t } = med(() => {}), d = P.addDays(t, 30);
  const a = await H.book({ ...kund, group: 'E', typ: 'Skåp', from: d, to: d });
  const r = await H.workshop(a.bil, true);
  const flytt = r.flyttade.find(x => x.id === a.id);
  assert.ok(flytt && flytt.bil !== a.bil); assert.equal(H.bil(H.state(), flytt.bil).typ, 'Skåp');
  const n = await H.book({ ...kund, group: 'E', typ: '9-sits', from: d, to: d }), r2 = await H.workshop(n.bil, true);
  assert.equal(r2.flyttade.length, 0); assert.ok(r2.kvar.some(x => x.id === n.id)); assert.equal(r2.bil.id, n.bil);
});
test('B7: e-post som är ifylld måste se ut som en adress', async () => {
  const { H, P, t } = med(() => {}), o = { ...kund, group: 'A', from: P.addDays(t, 30), to: P.addDays(t, 30) };
  for (const epost of ['hej', 'a@b', 'a b@c.se', '@c.se']) await assert.rejects(H.book({ ...o, epost }), e => e.kod === 'epost', epost);
  assert.equal((await H.book({ ...o, epost: ' test@exempel.se ' })).epost, 'test@exempel.se');
  assert.equal((await H.book(o)).epost, '');
});
test('B8: trasig data ger demodata, och fel vid sparning syns', async () => {
  for (const skrap of ['{', 'null', '5', '{"v":3}', '{"v":3,"dag":"2027-01-01","nr":1,"fnr":1,"bilar":{},"bokningar":[],"fakturor":[]}',
    '{"v":3,"dag":"2027-01-01","nr":1,"fnr":1,"bilar":[null],"bokningar":[null],"fakturor":[]}']) {
    const s = varld({ hc_demo_v3: skrap }).HC.state(); assert.equal(s.bilar.length, 25, skrap); assert.ok(s.bokningar.length > 10);
  }
  const v = varld(); v.localStorage.setItem = () => { throw new Error('full'); };
  assert.equal(v.HC.state().bilar.length, 25);
  const d = v.HCPris.addDays(v.HC.idag(), 30);
  await assert.rejects(v.HC.book({ ...kund, group: 'A', from: d, to: d }), /full/);
});
test('B9: orörda demobokningar följer med när dagen byts, riktiga flyttas inte', async () => {
  let egen, P, t, fore;
  const x = med(s => {
    s.dag = P.addDays(t, -3);
    s.bokningar.forEach(b => { if (b.demo && ['bokad', 'ute'].includes(b.status)) { b.from = P.addDays(b.from, -3); b.to = P.addDays(b.to, -3); } });
  });
  ({ P, t } = x); const H = x.H;
  egen = await H.book({ ...kund, group: 'A', from: P.addDays(t, 30), to: P.addDays(t, 31) });
  const avb = H.state().bokningar.find(b => b.namn === 'Erik Sund'); await H.cancel(avb.id);
  fore = H.state().bokningar; assert.ok(fore.filter(b => b.demo).length > 10); assert.ok(!fore.find(b => b.id === avb.id).demo);
  await x.skriv();
  const efter = H.state();
  assert.equal(efter.dag, t);
  for (const b of fore) {
    const n = efter.bokningar.find(y => y.id === b.id);
    if (b.id === avb.id) assert.equal(n.from, b.from, 'ändrad bokning flyttas aldrig');
    else assert.deepEqual([n.from, n.to], [b.from, b.to], b.namn);
  }
});
test('B9: en demobokning som krockar med en riktig tas bort', async () => {
  let P, t, demoId, egenId;
  const x = med(s => {
    const d = s.bokningar.find(b => b.id === demoId), e = s.bokningar.find(b => b.id === egenId);
    s.dag = P.addDays(t, -3); e.bil = d.bil; e.from = d.from = P.addDays(t, 10); e.to = d.to = P.addDays(t, 11);
    d.from = P.addDays(d.from, -3); d.to = P.addDays(d.to, -3);
  });
  ({ P, t } = x); const H = x.H;
  demoId = H.state().bokningar.find(b => b.namn === 'Nils Åberg').id;
  egenId = (await H.book({ ...kund, group: 'B', from: P.addDays(t, 40), to: P.addDays(t, 40) })).id;
  await x.skriv();
  const ids = H.state().bokningar.map(b => b.id);
  assert.ok(!ids.includes(demoId)); assert.ok(ids.includes(egenId));
});

test('prislistan på priser.html är samma som data.js', () => {
  const html = fs.readFileSync(path.join(__dirname, '..', 'priser.html'), 'utf8');
  const radlista = [...html.matchAll(/<tr data-g="([A-G])"[^>]*>([\s\S]*?)<\/tr>/g)];
  assert.equal(radlista.length, 7);
  for (const [, g, inre] of radlista) {
    const celler = [...inre.matchAll(/data-col="(\w+)">([^<]*)</g)];
    assert.equal(celler.length, 8);
    for (const [, kol, text] of celler) assert.equal(Number(text.replace(/kr|\s|&nbsp;/g, '').replace(',', '.')), w.HC_DATA[g][kol === 'self' ? 'selfRed' : kol], g + ' ' + kol);
  }
  const d = JSON.parse(html.match(/const DATA=(\{.*?\});const kr/)[1]);
  for (const g in w.HC_DATA) for (const k of ['d100', 'exkm', 'dfri', 'exdygn', 'v700', 'vfri', 'weekend', 'selfRed']) assert.equal(d[g][k], w.HC_DATA[g][k], g + ' ' + k);
});
