/* Kundens bokning: datum, bil, uppgifter. Bilen låses i samma stund som kunden bokar.
   Med ?kanal=disk bokar personalen åt en kund vid disken. */
(function () {
  'use strict';
  var $ = function (id) { return document.getElementById(id); };
  var H = window.HC, P = window.HCPris, D = window.HC_DATA, esc = H.esc;
  var VAL = H.VAL, vald = null, skickar = false, helg = false, forraTo = '';
  var q = new URLSearchParams(location.search), idag = H.idag(), disk = q.get('kanal') === 'disk';
  var tal = function (n) { var x = parseInt(q.get(n), 10); return x >= 0 ? x : null; };
  var radFor = function (key) { return VAL.filter(function (x) { return x.key === key; })[0]; };
  var HELGVILLKOR = 'Lämna senast måndag 07:00. Lämnar du senare räknas vanligt pris.';

  /* Fotot för grupp E är en skåpbil. 9-sitsen får en skylt tills Hyrcentralens egen bild finns. */
  function bild(g, typ) {
    return typ === '9-sits' ? '<span class="skylt" aria-hidden="true"><b>9</b>platser</span>' : '<img src="assets/car-' + g + '.jpg" alt="" width="190" height="120">';
  }

  /* ta emot val från startsidan, bilsidan och priskalkylen */
  var from = P.giltigt(q.get('from')) && q.get('from') >= idag ? q.get('from') : idag;
  var to = P.giltigt(q.get('to')) && q.get('to') >= from ? q.get('to') : P.addDays(from, Math.min(tal('dagar') || 1, 60));
  $('bFrom').value = from; $('bFrom').min = idag; $('bTo').value = to;
  if (tal('km') != null) $('bKm').value = tal('km');
  $('bFri').checked = q.get('fri') === '1';
  $('bSelf').checked = q.get('self') === '1';
  if (disk) {
    document.title = 'Hyrcentralen, ny bokning i disken';
    document.querySelector('.boka h1').textContent = 'Ny bokning i disken';
    document.querySelector('.uppg h2').textContent = 'Kundens uppgifter';
    document.querySelector('.uppg .demo-not').textContent = 'Demo: hitta på ett namn.';
  }

  $('bList').innerHTML = VAL.map(function (v) {
    return '<label class="bilrad" data-g="' + v.key + '"><input type="radio" name="grupp" value="' + v.key + '">' +
      bild(v.group, v.typ) +
      '<span class="b-namn"><b>' + esc(v.namn) + '</b><span>' + esc(v.modell) + '</span><span>Grupp ' + v.group + (v.platser ? ', ' + esc(v.platser) : '') + '</span></span>' +
      '<span class="b-ledig"></span><span class="b-pris"><b></b><span></span></span></label>';
  }).join('');
  var rader = {};
  document.querySelectorAll('.bilrad').forEach(function (r) { rader[r.dataset.g] = r; });

  function val(key) {
    var v = radFor(key || vald) || {};
    return { group: v.group, typ: v.typ, from: $('bFrom').value, to: $('bTo').value, km: +$('bKm').value || 0, fri: $('bFri').checked, self: $('bSelf').checked,
      helg: helg, namn: $('bNamn').value, tel: $('bTel').value, epost: $('bEpost').value, kanal: disk ? 'disk' : 'webb', ny: !disk };
  }
  function med(o, andring) { return Object.assign({}, o, andring); }
  function felmeddelande(text, falt) {
    $('bErr').textContent = text || ''; $('bErr').hidden = !text;
    ['bNamn', 'bTel', 'bEpost', 'bFrom', 'bTo'].forEach(function (i) { $(i).removeAttribute('aria-invalid'); });
    if (falt) { $(falt).setAttribute('aria-invalid', 'true'); $(falt).focus(); }
  }

  /* Länken kan peka ut en rad (E9, ES) eller en hel grupp (E). Gruppen ger sin första rad.
     Är den full sägs det: sorten byts aldrig tyst från 9-sits till skåp. */
  function forstaVal(fria) {
    var g = q.get('grupp'), ledig = function (v) { return fria[v.key]; };
    if (radFor(g)) return g;
    var iGrupp = VAL.filter(function (v) { return v.group === g; });
    var v = iGrupp[0] || VAL.filter(ledig)[0];
    return v ? v.key : null;
  }

  function prisskillnad(o, falt, ok) {
    if (!ok || !vald) return '';
    var av = {}, pa = {}; av[falt] = false; pa[falt] = true;
    var d = P.quote(med(o, pa)).total - P.quote(med(o, av)).total;
    return ', ' + (d < 0 ? '' : '+') + P.kr(d);
  }

  function render() {
    var f = $('bFrom').value, t = $('bTo').value, n = P.days(f, t), ok = n > 0 && f >= H.idag() && n <= 60;
    /* Helgpaketet håller bilen till måndagen. Ändras det nollas valet. */
    if (helg && ($('bFri').checked || t !== P.helgMandag(f))) helg = false;
    $('bTo').min = f || idag;
    $('kmField').classList.toggle('av', $('bFri').checked); $('bKm').disabled = $('bFri').checked;
    var fria = {};
    VAL.forEach(function (v) { fria[v.key] = ok ? H.lediga(v.group, f, t, null, v.typ).length : 0; });
    if (!vald) vald = forstaVal(fria);
    VAL.forEach(function (v) {
      var r = rader[v.key], p = P.quote(val(v.key)), full = ok && !fria[v.key];
      r.querySelector('input').checked = v.key === vald;
      r.querySelector('input').disabled = !fria[v.key];
      r.classList.toggle('on', v.key === vald); r.classList.toggle('full', full);
      var l = r.querySelector('.b-ledig');
      l.textContent = !ok ? '' : full ? 'Fullbokad' : fria[v.key] === 1 ? 'Sista bilen' : fria[v.key] + ' lediga';
      l.classList.toggle('sista', fria[v.key] === 1);
      r.querySelector('.b-pris b').textContent = ok && p.valid ? P.kr(p.total) : '';
      r.querySelector('.b-pris span').textContent = ok ? P.plural(n, 'dygn', 'dygn') : '';
    });
    $('lFri').textContent = 'Fria km' + prisskillnad(val(), 'fri', ok);
    $('lSelf').textContent = 'Lägre självrisk' + prisskillnad(val(), 'self', ok);
    $('bPeriod').textContent = ok ? H.datum(f) + ' till ' + H.datum(t) + ', ' + n + ' dygn' : n > 60 ? 'Välj högst 60 dygn' : 'Välj giltiga datum';
    summering(val(), ok, fria);
  }

  function helgruta(o, p) {
    if (helg && p.plan === 'helg') {
      return '<div class="helgval"><p><b>Helgpaketet är valt.</b> ' + (P.parse(o.from).getDay() === 5 ? 'Hämta fredag eftermiddag. ' : '') + HELGVILLKOR + '</p>' +
        '<button type="button" class="mini" id="bHelgBort">Ta bort</button></div>';
    }
    if (p.helgpris == null) return '';
    var man = P.helgMandag(o.from), row = radFor(vald);
    if (!H.lediga(row.group, o.from, man, null, row.typ).length) return '';
    return '<div class="helgval"><p>Hämtar du fredag eftermiddag och lämnar senast måndag 07:00 blir det ' + P.kr(P.quote(med(o, { to: man, helg: true })).total) + '.</p>' +
      '<button type="button" class="mini" id="bHelgTa">Välj helgpaketet</button></div>';
  }

  function summering(o, ok, fria) {
    var s = $('bSummary'), p = vald && ok ? P.quote(o) : null, gar = !!p && fria[vald] > 0, row = radFor(vald);
    $('bSubmit').disabled = !gar || skickar;
    $('bBar').hidden = !gar;
    if (!p) { s.innerHTML = '<p class="sumempty">' + (vald ? 'Välj giltiga datum så räknas priset ut.' : 'Välj en bil i listan.') + '</p>'; return; }
    $('bBarPris').textContent = P.kr(p.total); $('bBarBil').textContent = row.namn;
    s.innerHTML = '<div class="s-topp"><b>' + esc(row.namn) + '</b><span>' + (gar ? H.datum(o.from) + ' till ' + H.datum(o.to) : 'Fullbokad de dagarna. Välj en annan bil.') + '</span></div>' +
      '<div class="s-tot">' + P.kr(p.total) + '</div>' +
      '<ul class="sumrows">' + p.rader.map(function (r) { return '<li><span>' + r.t + (r.antal > 1 ? ', ' + r.antal + ' × ' + P.kr(r.apris) : '') + '</span><b>' + P.kr(r.v) + '</b></li>'; }).join('') + '</ul>' +
      (gar ? helgruta(o, p) : '') +
      (p.plan === 'vecka' && p.sparat > 0 ? '<p class="sumtip">Vi valde veckopriset åt dig. Det är ' + P.kr(p.sparat) + ' billigare än dygnspris.</p>' : '') +
      (p.friBilligare ? '<p class="sumtip">Med fria km blir det ' + P.kr(p.friBilligare) + ' billigare. <button type="button" id="bTaFri">Byt till fria km</button></p>' : '') +
      '<p class="sumfine">Moms ingår. ' + (o.fri ? 'Fri körsträcka.' : p.ingar + ' km ingår, sedan ' + P.kr(P.ore(D[row.group].exkm)) + ' per km. Slutpriset räknas på den sträcka du kör.') +
      ' Självrisk vid skada: ' + P.kr(P.sjalvrisk(row.group, o.self)) + '. Förare under 24 år har 1\u00a0500\u00a0kr högre självrisk.</p>';
    if ($('bTaFri')) $('bTaFri').addEventListener('click', function () { $('bFri').checked = true; render(); $('bFri').focus(); });
    if ($('bHelgTa')) $('bHelgTa').addEventListener('click', function () {
      forraTo = $('bTo').value; $('bTo').value = P.helgMandag($('bFrom').value); helg = true; render();
      if ($('bHelgBort')) $('bHelgBort').focus();
    });
    if ($('bHelgBort')) $('bHelgBort').addEventListener('click', function () {
      helg = false; if (forraTo) $('bTo').value = forraTo; render();
      if ($('bHelgTa')) $('bHelgTa').focus();
    });
  }

  $('bList').addEventListener('change', function (e) { vald = e.target.value; felmeddelande(''); render(); });
  $('bFrom').addEventListener('change', function () { if (P.giltigt($('bFrom').value) && !($('bTo').value >= $('bFrom').value)) $('bTo').value = P.addDays($('bFrom').value, 1); });
  ['bFrom', 'bTo', 'bKm', 'bFri', 'bSelf'].forEach(function (i) { ['input', 'change'].forEach(function (ev) { $(i).addEventListener(ev, function () { felmeddelande(''); render(); }); }); });
  $('bBarKnapp').addEventListener('click', function () { $('uppgifter').scrollIntoView(); $('bNamn').focus({ preventScroll: true }); });
  H.onChange(function () { if ($('bokaForm')) render(); });

  $('bokaForm').addEventListener('submit', function (e) {
    e.preventDefault();
    if (skickar) return;
    skickar = true; $('bSubmit').disabled = true;
    H.book(val()).then(function (b) {
      history.replaceState(null, '', location.pathname + '?bokning=' + b.id + (disk ? '&kanal=disk' : ''));
      klar(b);
    }, function (f) {
      skickar = false; render();
      felmeddelande(f.kod ? f.message : 'Bokningen kunde inte sparas i den här webbläsaren. Prova ett vanligt fönster i stället för privat läge.', { namn: 'bNamn', tel: 'bTel', epost: 'bEpost', datum: 'bFrom' }[f.kod]);
    });
  });

  function klar(b) {
    var bil = H.bil(H.state(), b.bil), p = P.quote(b), m = $('bokning'), idisk = b.kanal === 'disk';
    var rubrik = { avbokad: 'Bokningen är avbokad', ute: 'Bilen är utlämnad', klar: 'Hyran är avslutad' }[b.status] ||
      (idisk ? 'Bokningen är klar' : 'Bilen är din, ' + esc(b.namn.split(' ')[0]));
    var ing = b.status === 'avbokad' ? 'Bilen är ledig för nästa kund.' : b.status !== 'bokad' ? '' :
      idisk ? 'Bilen är reserverad för ' + esc(b.namn) + '. Ge kunden bokningsnumret.' : 'Bokningen är klar och bilen är reserverad. Du behöver inte ringa.';
    var ny = 'boka.html' + (idisk ? '?kanal=disk' : '');
    document.querySelector('.nav-cta').href = ny;
    m.innerHTML = '<div class="klart"><div class="k-bild">' + bild(b.group, b.typ) + '</div><div class="k-text">' +
      '<h1 tabindex="-1" id="kRub">' + rubrik + '</h1>' +
      '<p class="k-ing">' + ing + '</p>' +
      '<dl><dt>Bokning</dt><dd>' + b.id + '</dd>' + (idisk ? '<dt>Kund</dt><dd>' + esc(b.namn) + ', ' + esc(b.tel) + '</dd>' : '') +
      '<dt>Bil</dt><dd>' + esc(bil.modell) + ', ' + b.bil + '</dd>' +
      '<dt>Hämta</dt><dd>' + H.datum(b.from) + '</dd><dt>Lämna</dt><dd>' + H.datum(b.to) + '</dd>' +
      '<dt>Beräknat pris</dt><dd>' + P.kr(b.pris) + '</dd></dl>' +
      (p.plan === 'helg' && b.status !== 'avbokad' ? '<p class="helgvillkor"><b>Helgpaket.</b> ' + HELGVILLKOR + '</p>' : '') +
      '<div class="k-knappar"><a class="btn btn-primary" href="admin.html" target="hcpersonal">' + (idisk ? 'Till personalvyn' : 'Se den i disken') + '</a>' +
      (b.status === 'bokad' ? '<button type="button" class="btn btn-ghost" id="kAv">Avboka</button>' : '') +
      '<a class="btn btn-ghost" href="' + (idisk ? ny : 'index.html') + '">' + (idisk ? 'Ny bokning' : 'Till startsidan') + '</a></div>' +
      '<p class="demo-not" id="kNot" role="status">Demo: bokningen sparas bara i den här webbläsaren.</p></div></div>';
    window.scrollTo(0, 0); $('kRub').focus({ preventScroll: true });
    if ($('kAv')) $('kAv').addEventListener('click', function () {
      if (!this.dataset.saker) { this.dataset.saker = 1; this.textContent = 'Ja, avboka'; return; }
      H.cancel(b.id).then(function (x) { klar(x); }, function (f) { $('kNot').textContent = f.message || 'Kunde inte spara i den här webbläsaren.'; });
    });
  }

  var sparad = H.state().bokningar.filter(function (b) { return b.id === q.get('bokning'); })[0];
  if (sparad) klar(sparad); else render();
})();
