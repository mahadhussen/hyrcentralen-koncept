/* Demons lager. En låda med bilar, bokningar och fakturautkast i webbläsaren.
   All ändring går genom tx() så att två flikar aldrig kan ta samma bil.
   I skarp drift byts den här filen mot en databas med samma regler. */
(function (w) {
  'use strict';
  var KEY = 'hc_demo_v3', P = w.HCPris, D = w.HC_DATA;

  /* Q används inte i svenska registreringsnummer, så numren kan inte tillhöra någon. */
  var FLOTTA = {
    A: ['Kia Rio', 'Peugeot 208', 'Seat Ibiza', 'Kia Rio', 'Peugeot 208'],
    B: ['Kia Ceed', 'Peugeot 308', 'Audi Q2', 'Kia Ceed', 'Peugeot 308'],
    C: ['Skoda Octavia', 'Peugeot 3008', 'Audi A4', 'Skoda Octavia'],
    D: ['Peugeot 5008', 'Kia Sorento', 'Peugeot 5008'],
    E: ['Ford Custom', 'Peugeot Expert', 'Fiat Jumpy'],
    F: ['Fiat Ducato', 'Mercedes Sprinter', 'Fiat Ducato'],
    G: ['Ford Transit', 'VW Crafter']
  };

  /* Grupp E säljs som två olika saker. En kund som bokar 9-sits får aldrig en skåpbil. */
  var TYP = { 'Ford Custom': '9-sits', 'Peugeot Expert': 'Skåp', 'Fiat Jumpy': 'Skåp' };
  function modeller(g, typ) { return FLOTTA[g].filter(function (m, i, a) { return TYP[m] === typ && a.indexOf(m) === i; }).join(' · '); }

  /* Raderna kunden väljer mellan. */
  var VAL = [];
  Object.keys(D).forEach(function (g) {
    var c = D[g];
    if (g === 'E') {
      VAL.push({ key: 'E9', group: g, typ: '9-sits', namn: '9-sits', modell: modeller(g, '9-sits'), platser: c.seats },
        { key: 'ES', group: g, typ: 'Skåp', namn: 'Skåpbil 6 till 9 m³', modell: modeller(g, 'Skåp'), platser: '' });
      return;
    }
    /* D i demon har bara 7-sitsar, så raden lovar varken skåp eller en bil som inte finns i flottan. */
    var d = g === 'D';
    VAL.push({ key: g, group: g, typ: null, namn: d ? c.name.split(' · ')[0] : c.name,
      modell: d ? c.model.split(' · ').filter(function (m) { return FLOTTA[g].indexOf(m) >= 0; }).join(' · ') : c.model, platser: c.seats });
  });

  function idag() { return P.iso(new Date()); }
  function read() { try { return JSON.parse(w.localStorage.getItem(KEY)); } catch (e) { return null; } }
  function write(s) { w.localStorage.setItem(KEY, JSON.stringify(s)); }
  function fel(kod, text) { var e = new Error(text); e.kod = kod; return e; }

  function spara(s) { try { write(s); } catch (e) { /* sidan ritas ur minnet, tx() säger ifrån */ } }
  function lista(l, falt) { return Array.isArray(l) && l.every(function (x) { return x && falt.every(function (f) { return typeof x[f] === 'string'; }); }); }
  function helt(s) {
    return !!s && s.v === 3 && P.giltigt(s.dag) && s.nr > 0 && s.fnr > 0 &&
      lista(s.bilar, ['id', 'group', 'modell']) && s.bilar.length > 0 &&
      lista(s.bokningar, ['id', 'bil', 'group', 'from', 'to', 'namn', 'tel', 'status']) &&
      s.bokningar.every(function (b) { return P.giltigt(b.from) && P.giltigt(b.to) && s.bilar.some(function (v) { return v.id === b.bil; }); }) &&
      lista(s.fakturor, ['id', 'bokning', 'namn', 'dag']) && s.fakturor.every(function (f) { return Array.isArray(f.rader); });
  }
  function aktiv(b) { return b.status === 'bokad' || b.status === 'ute'; }
  /* Orörda demobokningar följer med kalendern. Krockar en med en riktig bokning får den ge vika. */
  function aldra(s) {
    var dag = idag(), n = Math.round((P.parse(dag) - P.parse(s.dag)) / 86400000);
    function demo(b) { return b.demo && aktiv(b); }
    s.bokningar.filter(demo).forEach(function (b) { b.from = P.addDays(b.from, n); b.to = P.addDays(b.to, n); });
    s.bokningar = s.bokningar.filter(function (d) {
      return !demo(d) || !s.bokningar.some(function (r) {
        return !r.demo && aktiv(r) && r.bil === d.bil && d.from <= sparrTill(r, dag) && r.from <= sparrTill(d, dag);
      });
    });
    s.dag = dag;
  }
  function state() {
    var s = read();
    if (!helt(s) || (!s.rord && s.dag !== idag())) { s = seed(); spara(s); }
    else if (s.dag < idag()) { aldra(s); spara(s); }
    return s;
  }

  /* Läs, ändra och skriv som ett enda steg, låst mellan flikar. Kastar fn sparas inget. */
  function tx(fn) {
    function run() { var s = state(), r = fn(s); s.rord = true; write(s); return r; }
    if (w.navigator && w.navigator.locks) return w.navigator.locks.request(KEY, run);
    return new Promise(function (ok) { ok(run()); });
  }

  /* En bil som är ute spärrar tills den är tillbaka, även om den är försenad. */
  function sparrTill(b, dag) { return b.status === 'ute' && b.to < dag ? dag : b.to; }
  function krock(s, bilId, from, to, utom) {
    var dag = idag();
    return s.bokningar.some(function (b) {
      return b.bil === bilId && b.id !== utom && aktiv(b) &&
        b.from <= to && from <= sparrTill(b, dag);
    });
  }
  function lediga(s, group, from, to, utom, typ) {
    return s.bilar.filter(function (v) { return v.group === group && (!typ || v.typ === typ) && !v.verkstad && !krock(s, v.id, from, to, utom); });
  }
  /* Hellre en bil som inte just nu är försenad hos någon annan. */
  function valjBil(s, fria) {
    var dag = idag();
    return fria.filter(function (v) { return !s.bokningar.some(function (b) { return b.bil === v.id && b.status === 'ute' && b.to < dag; }); })[0] || fria[0];
  }
  function bilen(s, id) { return s.bilar.filter(function (v) { return v.id === id; })[0]; }
  function hitta(s, id) {
    var b = s.bokningar.filter(function (x) { return x.id === id; })[0];
    if (!b) throw fel('saknas', 'Bokningen finns inte längre.');
    return b;
  }
  function kravStatus(b, status, text) { if (b.status !== status) throw fel('status', text); }

  function kontrollera(o) {
    if (!Object.prototype.hasOwnProperty.call(D, o.group)) throw fel('bil', 'Välj en bil.');
    var typer = VAL.filter(function (x) { return x.group === o.group && x.typ; }).map(function (x) { return x.typ; });
    if (typer.length && typer.indexOf(o.typ) < 0) throw fel('bil', 'Välj ' + typer.join(' eller ').toLowerCase() + '.');
    if (!P.giltigt(o.from) || !P.giltigt(o.to) || o.to < o.from) throw fel('datum', 'Välj giltiga datum.');
    if (o.from < idag()) throw fel('datum', 'Hämtdagen har redan varit.');
    if (P.days(o.from, o.to) > 60) throw fel('datum', 'Välj högst 60 dygn.');
    if (!String(o.namn || '').trim()) throw fel('namn', 'Skriv ditt namn.');
    if (String(o.tel || '').replace(/\D/g, '').length < 7) throw fel('tel', 'Skriv ett telefonnummer vi kan nå dig på.');
    var epost = String(o.epost || '').trim();
    if (epost && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(epost)) throw fel('epost', 'Kontrollera e-postadressen, eller lämna rutan tom.');
  }

  function laggTill(s, o, bil) {
    var b = { id: 'HC-' + (s.nr++), bil: bil.id, group: o.group, from: o.from, to: o.to, km: Math.max(0, Math.round(+o.km || 0)),
      fri: !!o.fri, self: !!o.self, namn: String(o.namn).trim(), tel: String(o.tel).trim(), epost: String(o.epost || '').trim(),
      helg: o.helg === true, status: 'bokad', kanal: o.kanal || 'webb', ny: o.ny !== false, skapad: Date.now() };
    if (bil.typ) b.typ = bil.typ;
    var q = P.quote(b);
    /* Valet består även om kunden gissat många km: slutpriset räknas på faktisk sträcka. */
    b.helg = b.helg && P.quote({ group: b.group, from: b.from, to: b.to, km: 0, fri: b.fri, helg: true }).plan === 'helg';
    b.pris = q.total;
    s.bokningar.push(b);
    return b;
  }

  function book(o) {
    return tx(function (s) {
      kontrollera(o);
      var typ = VAL.some(function (x) { return x.group === o.group && x.typ; }) ? o.typ : null;
      var fria = lediga(s, o.group, o.from, o.to, null, typ);
      if (!fria.length) throw fel('full', 'Grupp ' + o.group + (typ ? ', ' + typ.toLowerCase() + ',' : '') + ' är fullbokad de dagarna. Välj en annan bil eller ändra datum.');
      return laggTill(s, o, valjBil(s, fria));
    });
  }
  function cancel(id) {
    return tx(function (s) { var b = hitta(s, id); kravStatus(b, 'bokad', 'Bara en bokning som inte är utlämnad kan avbokas.'); b.status = 'avbokad'; b.ny = false; delete b.demo; return b; });
  }
  function seen(id) { return tx(function (s) { var b = hitta(s, id); b.ny = false; delete b.demo; return b; }); }

  function handOut(id, p) {
    return tx(function (s) {
      var b = hitta(s, id), dag = idag();
      kravStatus(b, 'bokad', 'Bokningen är redan utlämnad eller avbokad.');
      if (b.from > dag) throw fel('datum', 'Hyran börjar först ' + b.from + '.');
      var till = p.to || b.to;
      if (!P.giltigt(till) || till < dag) throw fel('datum', p.to ? 'Välj en återlämningsdag från och med i dag.' : 'Återlämningsdagen har passerat. Välj en ny.');
      if (P.days(dag, till) > 60) throw fel('datum', 'Välj högst 60 dygn.');
      var bil = p.bil || b.bil;
      if (!lediga(s, b.group, dag, till, b.id, b.typ).some(function (v) { return v.id === bil; })) throw fel('bil', 'Bilen är upptagen de dagarna. Välj en annan i listan.');
      var v = bilen(s, bil), km = Math.round(p.km);
      if (!(km > 0)) throw fel('km', 'Fyll i mätarställningen.');
      if (km < v.matare) throw fel('km', 'Mätaren visade senast ' + v.matare + ' km. Den kan inte visa mindre.');
      if (km - v.matare > 1000 && !p.saker) throw fel('rimlig', 'Mätaren visade senast ' + v.matare + ' km. Stämmer ' + km + '? Tryck en gång till för att godta.');
      if (!p.sign) throw fel('sign', 'Kunden behöver skriva under eller skriva sitt namn.');
      if (b.from < dag && P.REGLER.senHamtning === 'fran_hamtning') b.from = dag;
      b.to = till; b.pris = P.quote(b).total;
      b.bil = bil; b.status = 'ute'; b.ny = false; b.matare_fore = v.matare; b.km_out = km; v.matare = km;
      b.bransle_ut = p.bransle; b.skador_ut = p.skador || []; b.not_ut = p.not || ''; b.sign = p.sign;
      delete b.demo;
      return b;
    });
  }

  function fakturera(s, b, q, ovrigt, dag) {
    var rader = q.rader.slice();
    if (ovrigt && ovrigt.ore > 0) rader.push({ t: ovrigt.t || 'Övrigt', antal: 1, apris: ovrigt.ore, v: ovrigt.ore });
    var total = rader.reduce(function (a, r) { return a + r.v; }, 0), m = P.moms(total);
    var f = { id: 'U-' + (s.fnr++), bokning: b.id, namn: b.namn, dag: dag, rader: rader, total: total, netto: m.netto, moms: m.moms, status: 'utkast' };
    s.fakturor.push(f);
    b.slutpris = total;
    return f;
  }
  function takeBack(id, p) {
    return tx(function (s) {
      var b = hitta(s, id);
      kravStatus(b, 'ute', 'Bilen är redan återlämnad.');
      /* Skrevs fel mätarställning vid utlämningen kan personalen rätta den här. */
      if (p.kmUt != null && Math.round(p.kmUt) !== b.km_out) {
        if (!(p.kmUt > 0) || p.kmUt < (b.matare_fore || 0)) throw fel('kmUt', 'Mätaren vid utlämningen kan inte vara lägre än ' + (b.matare_fore || 1) + ' km.');
        b.km_out = Math.round(p.kmUt);
      }
      if (!(p.km >= b.km_out)) throw fel('km', 'Mätaren kan inte visa mindre än vid utlämningen (' + b.km_out + ' km).');
      if (p.ovrigt && p.ovrigt.ore > 0 && !p.ovrigt.t) throw fel('ovrigt', 'Skriv vad tillägget gäller.');
      var km = Math.round(p.km), korda = km - b.km_out, dygn = P.days(b.from, idag()) || 1;
      if (korda > 1000 * dygn && !p.saker) throw fel('rimlig', korda + ' km på ' + dygn + ' dygn. Stämmer mätaren? Tryck en gång till för att godta.');
      var q = P.settle(b, km, idag(), p.helgSen);
      b.status = 'klar'; b.km_in = km; b.inlamnad = idag(); bilen(s, b.bil).matare = km; delete b.demo;
      b.bransle_in = p.bransle; b.skador_in = p.skador || []; b.not_in = p.not || '';
      return fakturera(s, b, q, p.ovrigt, idag());
    });
  }
  function approve(fid) {
    return tx(function (s) {
      var f = s.fakturor.filter(function (x) { return x.id === fid; })[0];
      if (!f) throw fel('saknas', 'Utkastet finns inte.');
      f.status = 'godkand';
      return f;
    });
  }
  /* Tas bilen ur drift flyttas kommande bokningar till en annan bil av samma slag, om det finns en. */
  function workshop(bilId, on) {
    return tx(function (s) {
      var v = bilen(s, bilId), flyttade = [], kvar = [];
      if (!v) throw fel('saknas', 'Bilen finns inte.');
      if (on && s.bokningar.some(function (b) { return b.bil === bilId && b.status === 'ute'; })) throw fel('ute', 'Bilen är ute hos en kund.');
      v.verkstad = !!on;
      if (on) s.bokningar.filter(function (b) { return b.bil === bilId && b.status === 'bokad'; })
        .sort(function (a, b) { return a.from < b.from ? -1 : 1; })
        .forEach(function (b) {
          var ny = valjBil(s, lediga(s, b.group, b.from, b.to, b.id, b.typ));
          delete b.demo;
          if (ny) { b.bil = ny.id; flyttade.push(b); } else kvar.push(b);
        });
      return { bil: v, flyttade: flyttade, kvar: kvar };
    });
  }
  function reset() { var s = seed(); spara(s); return s; }

  /* Påhittade kunder. Telefonnumren ligger i PTS serie för påhittade nummer. */
  function seed() {
    var t = idag(), d = function (n) { return P.addDays(t, n); };
    var s = { v: 3, dag: t, rord: false, nr: 1041, fnr: 1, bilar: [], bokningar: [], fakturor: [] }, i = 101;
    Object.keys(FLOTTA).forEach(function (g) {
      FLOTTA[g].forEach(function (m) {
        var v = { id: 'QAA ' + i, group: g, modell: m, matare: 12000 + (i * 7919) % 60000, verkstad: false };
        if (TYP[m]) v.typ = TYP[m];
        s.bilar.push(v); i++;
      });
    });
    var bil = function (g, n) { return s.bilar.filter(function (v) { return v.group === g; })[n]; };
    bil('B', 4).verkstad = true;
    [ ['A', 0, -2, 1, 'Anna Lind', 'ute', 350], ['A', 1, 0, 2, 'Omar Said', 'bokad', 180], ['A', 2, 3, 6, 'Erik Sund', 'bokad', 250],
      ['B', 0, -3, 0, 'Maja Ek', 'ute', 420], ['B', 1, 0, 1, 'Sofia Berg', 'bokad', 90], ['B', 2, 1, 4, 'Nils Åberg', 'bokad', 300],
      ['C', 0, -5, -1, 'Leila Karimi', 'ute', 380], ['C', 1, 2, 9, 'Johan Falk', 'bokad', 700],
      ['D', 0, -1, 6, 'Familjen Holm', 'ute', 650], ['D', 1, 0, 3, 'Petra Nyman', 'bokad', 280],
      ['E', 0, -4, -1, 'IK Exempel', 'klar', 385], ['E', 1, 4, 6, 'Kör & Co', 'bokad', 200],
      ['F', 0, 0, 0, 'Bygg Exempel AB', 'ute', 80], ['F', 1, 0, 1, 'Flytt Exempel AB', 'bokad', 120], ['F', 2, 1, 2, 'Karin Öst', 'bokad', 60],
      ['G', 0, -1, 0, 'Möbel Exempel AB', 'ute', 140], ['G', 1, -3, -2, 'Ali Hassan', 'klar', 95]
    ].forEach(function (r, n) {
      var v = bil(r[0], r[1]);
      var b = laggTill(s, { group: r[0], from: d(r[2]), to: d(r[3]), km: r[6], fri: false, self: n % 3 === 0, namn: r[4],
        tel: '070-174 06 ' + (10 + n), epost: '', kanal: n % 2 ? 'disk' : 'webb', ny: false }, v);
      b.demo = true;
      if (r[5] === 'bokad') return;
      b.status = r[5]; b.km_out = b.matare_fore = v.matare; b.bransle_ut = 'Full'; b.skador_ut = []; b.sign = { namn: r[4] };
      if (r[5] === 'klar') {
        b.km_in = v.matare = b.km_out + r[6]; b.inlamnad = b.to; b.bransle_in = 'Full'; b.skador_in = [];
        fakturera(s, b, P.settle(b, b.km_in, b.to), null, b.to).status = n === 16 ? 'godkand' : 'utkast';
      }
    });
    return s;
  }

  w.HC = {
    state: state, idag: idag, book: book, cancel: cancel, seen: seen, handOut: handOut, takeBack: takeBack, approve: approve, workshop: workshop, reset: reset,
    VAL: VAL,
    lediga: function (g, from, to, utom, typ) { return lediga(state(), g, from, to, utom, typ); },
    bil: bilen,
    sparrTill: sparrTill,
    onChange: function (fn) { w.addEventListener('storage', function (e) { if (e.key === KEY || e.key === null) fn(); }); },
    esc: function (x) { return String(x == null ? '' : x).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); },
    datum: function (x) {
      var dt = P.parse(x);
      return ['sön', 'mån', 'tis', 'ons', 'tor', 'fre', 'lör'][dt.getDay()] + ' ' + dt.getDate() + ' ' + ['jan', 'feb', 'mars', 'apr', 'maj', 'juni', 'juli', 'aug', 'sep', 'okt', 'nov', 'dec'][dt.getMonth()];
    }
  };
})(window);
