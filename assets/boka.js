/* Kundens bokning: datum, bil, uppgifter. Bilen låses i samma stund som kunden bokar. */
(function () {
  'use strict';
  var $ = function (id) { return document.getElementById(id); };
  var H = window.HC, P = window.HCPris, D = window.HC_DATA, esc = H.esc;
  var grupper = Object.keys(D), vald = null, skickar = false;
  var q = new URLSearchParams(location.search), idag = H.idag();
  var tal = function (n) { var x = parseInt(q.get(n), 10); return x >= 0 ? x : null; };

  /* ta emot val från startsidan, bilsidan och priskalkylen */
  var from = P.giltigt(q.get('from')) && q.get('from') >= idag ? q.get('from') : idag;
  var to = P.giltigt(q.get('to')) && q.get('to') >= from ? q.get('to') : P.addDays(from, Math.min(tal('dagar') || 1, 60));
  $('bFrom').value = from; $('bFrom').min = idag; $('bTo').value = to;
  if (tal('km') != null) $('bKm').value = tal('km');
  $('bFri').checked = q.get('fri') === '1';
  $('bSelf').checked = q.get('self') === '1';

  $('bList').innerHTML = grupper.map(function (g) {
    var c = D[g];
    return '<label class="bilrad" data-g="' + g + '"><input type="radio" name="grupp" value="' + g + '">' +
      '<img src="assets/car-' + g + '.jpg" alt="" width="190" height="120">' +
      '<span class="b-namn"><b>' + esc(c.name) + '</b><span>' + esc(c.model) + '</span><span>Grupp ' + g + ', ' + esc(c.seats) + '</span></span>' +
      '<span class="b-ledig"></span><span class="b-pris"><b></b><span></span></span></label>';
  }).join('');
  var rader = {};
  document.querySelectorAll('.bilrad').forEach(function (r) { rader[r.dataset.g] = r; });

  function val(g) {
    return { group: g || vald, from: $('bFrom').value, to: $('bTo').value, km: +$('bKm').value || 0, fri: $('bFri').checked, self: $('bSelf').checked,
      namn: $('bNamn').value, tel: $('bTel').value, epost: $('bEpost').value };
  }
  function felmeddelande(text, falt) {
    $('bErr').textContent = text || ''; $('bErr').hidden = !text;
    ['bNamn', 'bTel', 'bFrom', 'bTo'].forEach(function (i) { $(i).removeAttribute('aria-invalid'); });
    if (falt) { $(falt).setAttribute('aria-invalid', 'true'); $(falt).focus(); }
  }

  function render() {
    var o = val(), n = P.days(o.from, o.to), ok = n > 0 && o.from >= H.idag() && n <= 60;
    $('bTo').min = o.from || idag;
    $('kmField').classList.toggle('av', o.fri); $('bKm').disabled = o.fri;
    var fria = {};
    grupper.forEach(function (g) { fria[g] = ok ? H.lediga(g, o.from, o.to).length : 0; });
    if (!vald) vald = D[q.get('grupp')] ? q.get('grupp') : grupper.filter(function (g) { return fria[g]; })[0] || null;
    grupper.forEach(function (g) {
      var r = rader[g], p = P.quote(val(g)), full = ok && !fria[g];
      r.querySelector('input').checked = g === vald;
      r.querySelector('input').disabled = !fria[g];
      r.classList.toggle('on', g === vald); r.classList.toggle('full', full);
      var l = r.querySelector('.b-ledig');
      l.textContent = !ok ? '' : full ? 'Fullbokad' : fria[g] === 1 ? 'Sista bilen' : fria[g] + ' lediga';
      l.classList.toggle('sista', fria[g] === 1);
      r.querySelector('.b-pris b').textContent = ok && p.valid ? P.kr(p.total) : '';
      r.querySelector('.b-pris span').textContent = ok ? P.plural(n, 'dygn', 'dygn') : '';
    });
    $('bPeriod').textContent = ok ? H.datum(o.from) + ' till ' + H.datum(o.to) + ', ' + n + ' dygn' : n > 60 ? 'Välj högst 60 dygn' : 'Välj giltiga datum';
    summering(val(), ok, fria);
  }

  function summering(o, ok, fria) {
    var s = $('bSummary'), p = vald && ok ? P.quote(o) : null, gar = !!p && fria[vald] > 0;
    $('bSubmit').disabled = !gar || skickar;
    $('bBar').hidden = !gar;
    if (!p) { s.innerHTML = '<p class="sumempty">' + (vald ? 'Välj giltiga datum så räknas priset ut.' : 'Välj en bil i listan.') + '</p>'; return; }
    $('bBarPris').textContent = P.kr(p.total); $('bBarBil').textContent = D[vald].name;
    s.innerHTML = '<div class="s-topp"><b>' + esc(D[vald].name) + '</b><span>' + (gar ? H.datum(o.from) + ' till ' + H.datum(o.to) : 'Fullbokad de dagarna. Välj en annan bil.') + '</span></div>' +
      '<div class="s-tot">' + P.kr(p.total) + '</div>' +
      '<ul class="sumrows">' + p.rader.map(function (r) { return '<li><span>' + r.t + (r.antal > 1 ? ', ' + r.antal + ' × ' + P.kr(r.apris) : '') + '</span><b>' + P.kr(r.v) + '</b></li>'; }).join('') + '</ul>' +
      (p.plan !== 'dygn' && p.sparat > 0 ? '<p class="sumtip">Vi valde ' + (p.plan === 'helg' ? 'helgpaketet' : 'veckopriset') + ' åt dig. Det är ' + P.kr(p.sparat) + ' billigare än dygnspris.</p>' : '') +
      (p.friBilligare ? '<p class="sumtip">Med fria km blir det ' + P.kr(p.friBilligare) + ' billigare. <button type="button" id="bTaFri">Byt till fria km</button></p>' : '') +
      '<p class="sumfine">Moms ingår. ' + (o.fri ? 'Fri körsträcka.' : p.ingar + ' km ingår, sedan ' + P.kr(P.ore(D[vald].exkm)) + ' per km. Slutpriset räknas på den sträcka du kör.') +
      ' Självrisk vid skada: ' + P.kr(P.sjalvrisk(vald, o.self)) + '.</p>';
    if ($('bTaFri')) $('bTaFri').addEventListener('click', function () { $('bFri').checked = true; render(); $('bFri').focus(); });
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
    H.book(val()).then(klar, function (f) {
      skickar = false; render();
      felmeddelande(f.kod ? f.message : 'Bokningen kunde inte sparas i den här webbläsaren. Prova ett vanligt fönster i stället för privat läge.', { namn: 'bNamn', tel: 'bTel', datum: 'bFrom' }[f.kod]);
    });
  });

  function klar(b) {
    var bil = H.bil(H.state(), b.bil), p = P.quote(b), m = $('bokning');
    m.innerHTML = '<div class="klart"><div class="k-bild"><img src="assets/car-' + b.group + '.jpg" alt=""></div><div class="k-text">' +
      '<h1 tabindex="-1" id="kRub">Bilen är din, ' + esc(b.namn.split(' ')[0]) + '</h1>' +
      '<p class="k-ing">Bokningen är klar och bilen är reserverad. Du behöver inte ringa.</p>' +
      '<dl><dt>Bokning</dt><dd>' + b.id + '</dd><dt>Bil</dt><dd>' + esc(bil.modell) + ', ' + b.bil + '</dd>' +
      '<dt>Hämta</dt><dd>' + H.datum(b.from) + '</dd><dt>Lämna</dt><dd>' + H.datum(b.to) + (p.plan === 'helg' ? ', senast 07:00 om det är måndag' : '') + '</dd>' +
      '<dt>Beräknat pris</dt><dd>' + P.kr(b.pris) + '</dd></dl>' +
      '<div class="k-knappar"><a class="btn btn-primary" href="admin.html" target="hcpersonal">Se den i disken</a><button type="button" class="btn btn-ghost" id="kAv">Avboka</button><a class="btn btn-ghost" href="index.html">Till startsidan</a></div>' +
      '<p class="demo-not" id="kNot">Demo: bokningen sparas bara i den här webbläsaren.</p></div></div>';
    window.scrollTo(0, 0); $('kRub').focus({ preventScroll: true });
    $('kAv').addEventListener('click', function () {
      H.cancel(b.id).then(function () { $('kRub').textContent = 'Bokningen är avbokad'; m.querySelector('.k-ing').textContent = 'Bilen är ledig för nästa kund.'; $('kAv').remove(); $('kRub').focus(); },
        function (f) { $('kNot').textContent = f.message; });
    });
  }
  render();
})();
