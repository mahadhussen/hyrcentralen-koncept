/* Prismotorn. Den enda platsen där ett pris räknas ut.
   Alla belopp är heltal i ören. Priserna kommer ur data.js (hyrcentralen.com/priser).
   Väljer det billigaste av de alternativ som finns i listan: dygn, vecka, vecka med extra dygn,
   och helgpaketet bara när kunden själv valt det. */
(function (w) {
  'use strict';
  var D = w.HC_DATA;

  /* Tolkningar som kundens prislista inte förklarar. Bekräfta med Hyrcentralen.
     Valda så att vi hellre visar för högt än för lågt pris. */
  var REGLER = {
    kmPerDygn: 100,
    kmPerVecka: 700,
    kmHelg: 300,            /* antagande: 100 km per dygn även på helgen */
    dygnEfterVecka: 'exdygn', /* antagande: kolumnen "Extra dygn" gäller dygn utöver full vecka */
    tidigRetur: 'bokad',    /* antagande: tidig återlämning ger ingen återbetalning */
    helgPlusDygn: false,    /* antagande: helgpaketet kan inte kombineras med extra dygn */
    senHamtning: 'fran_hamtning' /* antagande: hämtas bilen senare än bokat räknas hyran från hämtningen */
  };

  function ore(kr) { return Math.round(kr * 100); }
  function pad(n) { return (n < 10 ? '0' : '') + n; }
  /* Lokalt datum, aldrig toISOString: den räknar i UTC och kan tappa ett dygn. */
  function iso(d) { return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate()); }
  function giltigt(s) {
    var m = /^(\d{4})-(\d\d)-(\d\d)$/.exec(String(s || ''));
    if (!m) return false;
    return iso(new Date(+m[1], +m[2] - 1, +m[3])) === s;
  }
  function parse(s) { var p = String(s).split('-'); return new Date(+p[0], +p[1] - 1, +p[2]); }
  function addDays(s, n) { var d = parse(s); d.setDate(d.getDate() + n); return iso(d); }
  /* Hämta och lämna samma dag räknas som ett dygn. 0 betyder ogiltig period. */
  function days(from, to) {
    if (!giltigt(from) || !giltigt(to)) return 0;
    var n = Math.round((parse(to) - parse(from)) / 86400000);
    return n < 0 ? 0 : Math.max(1, n);
  }

  /* Måndagen som helgpaketet slutar, för hämtning fredag, lördag eller söndag. Annars ''. */
  function helgMandag(from) {
    if (!giltigt(from)) return '';
    var n = { 5: 3, 6: 2, 0: 1 }[parse(from).getDay()];
    return n ? addDays(from, n) : '';
  }
  function helgOk(from, to) { var m = helgMandag(from); return !!m && giltigt(to) && to >= from && to <= m; }

  function rad(t, antal, apris) { return { t: t, antal: antal, apris: apris, v: antal * apris }; }
  function plural(n, en, fler) { return n + ' ' + (n === 1 ? en : fler); }

  function forslag(c, n, fri, helg) {
    var ut = [], dygn = ore(fri ? c.dfri : c.d100), vecka = ore(fri ? c.vfri : c.v700);
    var km = function (x) { return fri ? Infinity : x; };
    ut.push({ plan: 'dygn', rader: [rad(fri ? 'Dygn, fria km' : 'Dygn, 100 km ingår', n, dygn)], ingar: km(REGLER.kmPerDygn * n) });
    if (helg && !fri) {
      ut.push({ plan: 'helg', rader: [rad('Helgpaket, fredag till måndag 07:00', 1, ore(c.weekend))], ingar: REGLER.kmHelg });
    }
    var hela = Math.floor(n / 7), rest = n % 7;
    if (hela > 0 && rest > 0) {
      ut.push({
        plan: 'vecka',
        rader: [rad(fri ? 'Vecka, fria km' : 'Vecka, 700 km ingår', hela, vecka),
                rad('Extra dygn', rest, ore(fri ? c.dfri : c[REGLER.dygnEfterVecka]))],
        ingar: km(REGLER.kmPerVecka * hela + REGLER.kmPerDygn * rest)
      });
    }
    var upp = Math.ceil(n / 7);
    ut.push({ plan: 'vecka', rader: [rad(fri ? 'Vecka, fria km' : 'Vecka, 700 km ingår', upp, vecka)], ingar: km(REGLER.kmPerVecka * upp) });
    return ut;
  }

  function summa(rader) { return rader.reduce(function (a, r) { return a + r.v; }, 0); }

  function billigast(c, n, fri, km, helg) {
    var bast = null;
    forslag(c, n, fri, helg).forEach(function (f) {
      var over = Math.max(0, km - f.ingar), rader = f.rader.slice();
      if (over > 0) rader.push(rad('Extra km', over, ore(c.exkm)));
      var k = { plan: f.plan, rader: rader, ingar: f.ingar, over: over, total: summa(rader) };
      if (!bast || k.total < bast.total) bast = k;
    });
    return bast;
  }

  /* o: { group, from, to | days, km, fri, self, helg } */
  function quote(o) {
    var c = Object.prototype.hasOwnProperty.call(D, o.group) ? D[o.group] : null;
    if (!c) return { valid: false, error: 'Välj en bil.', rader: [], total: 0, days: 0 };
    var n = o.days ? Math.max(1, Math.floor(o.days)) : days(o.from, o.to);
    if (!n) return { valid: false, error: 'Välj giltiga datum.', rader: [], total: 0, days: 0 };
    var km = Math.max(0, Math.round(+o.km || 0));
    var till = o.days && giltigt(o.from) ? addDays(o.from, n) : o.to;
    var kanHelg = !o.fri && helgOk(o.from, till);
    var b = billigast(c, n, !!o.fri, km, kanHelg && o.helg === true);
    var res = { valid: true, error: null, days: n, plan: b.plan, rader: b.rader, ingar: b.ingar, over: b.over, km: km };
    var dygnspris = ore(o.fri ? c.dfri : c.d100) * n;
    if (!o.fri) dygnspris += Math.max(0, km - REGLER.kmPerDygn * n) * ore(c.exkm);
    res.sparat = dygnspris - b.total;
    if (!o.fri) {
      var f = billigast(c, n, true, km, false);
      if (f.total < b.total) res.friBilligare = b.total - f.total;
    }
    if (o.self) res.rader = res.rader.concat([rad('Självriskreducering, dygn', n, ore(c.selfRed))]);
    res.total = summa(res.rader);
    if (kanHelg && o.helg !== true && parse(o.from).getDay() === 5) {
      var h = billigast(c, n, false, km, true);
      var helgpris = h.total + (o.self ? n * ore(c.selfRed) : 0);
      if (h.plan === 'helg' && helgpris < res.total) res.helgpris = helgpris;
    }
    return res;
  }

  /* Slutpris: samma motor, men med faktisk sträcka och faktisk återlämningsdag. */
  function settle(b, kmIn, returDag, helgSen) {
    if (b.km_out == null || !(kmIn >= b.km_out)) return null;
    var till = returDag && returDag > b.to ? returDag : b.to;
    var q = quote({ group: b.group, from: b.from, to: till, km: kmIn - b.km_out, fri: b.fri, self: b.self, helg: !!b.helg && !helgSen });
    if (!q.valid) return null;
    q.korda = kmIn - b.km_out;
    q.till = till;
    q.forsenad = till > b.to ? days(b.to, till) : 0;
    return q;
  }

  /* Priserna är inklusive 25 % moms. */
  function moms(total) { var netto = Math.round(total / 1.25); return { netto: netto, moms: total - netto }; }

  function sjalvrisk(group, red) {
    var liten = 'ABCD'.indexOf(group) >= 0;
    return ore(red ? (liten ? 2500 : 5000) : (liten ? 10000 : 15000));
  }

  /* 249500 -> "2 495 kr", 9250 -> "92,50 kr" */
  function kr(o) {
    var neg = o < 0 ? '−' : '', a = Math.abs(o), hel = Math.floor(a / 100), rest = a % 100;
    return neg + String(hel).replace(/\B(?=(\d{3})+(?!\d))/g, '\u00a0') + (rest ? ',' + pad(rest) : '') + '\u00a0kr';
  }

  w.HCPris = { REGLER: REGLER, data: D, ore: ore, iso: iso, giltigt: giltigt, parse: parse, addDays: addDays, days: days,
    helgMandag: helgMandag, quote: quote, settle: settle, moms: moms, sjalvrisk: sjalvrisk, kr: kr, plural: plural };
})(window);
