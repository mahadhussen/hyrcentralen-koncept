/* Personalens sida. Läser samma lager som hemsidan, så en bokning syns här direkt. */
(function () {
  'use strict';
  var $ = function (id) { return document.getElementById(id); };
  var H = window.HC, P = window.HCPris, D = window.HC_DATA, esc = H.esc;
  var flik = 'idag', sok = '', kanda = null;
  var STATUS = { bokad: 'Bokad', ute: 'Ute', klar: 'Klar', avbokad: 'Avbokad' };
  var FLIKAR = [['idag', 'I dag'], ['bok', 'Bokningar'], ['bilar', 'Bilar'], ['fakt', 'Fakturor']];

  /* Demokod, inget skydd. I skarp drift får varje anställd egen inloggning med tvåfaktor. */
  function inloggad(satt) {
    try { if (satt) sessionStorage.setItem('hc_admin', '1'); return sessionStorage.getItem('hc_admin') === '1'; } catch (e) { return false; }
  }
  $('pinForm').addEventListener('submit', function (e) {
    e.preventDefault();
    if ($('pin').value === '1234') { inloggad(true); start(); }
    else { $('pinerr').hidden = false; $('pin').value = ''; $('pin').focus(); }
  });
  function start() {
    $('pinbox').hidden = true; $('app').hidden = false;
    kanda = ids(); render();
    H.onChange(function () {
      var s = H.state(), nya = s.bokningar.filter(function (b) { return kanda.indexOf(b.id) < 0 && b.kanal === 'webb'; });
      kanda = ids(); render();
      nya.forEach(function (b) { toast('Ny bokning från hemsidan: ' + b.namn + ', ' + H.bil(s, b.bil).modell + ' ' + b.bil); });
    });
  }
  function ids() { return H.state().bokningar.map(function (b) { return b.id; }); }
  function toast(t) {
    var d = document.createElement('div'); d.className = 'toast'; d.textContent = t; $('toasts').appendChild(d);
    setTimeout(function () { d.remove(); }, 7000);
  }

  /* ---------- listor ---------- */
  function knapp(b, dag) {
    if (b.status === 'bokad' && b.from <= dag) return '<button class="mini go" data-gor="ut" data-id="' + b.id + '">Lämna ut</button>';
    if (b.status === 'ute') return '<button class="mini go" data-gor="in" data-id="' + b.id + '">Ta emot</button>';
    return '<button class="mini" data-gor="visa" data-id="' + b.id + '">Visa</button>';
  }
  function grupp(x) { return x.group + (x.typ ? ', ' + x.typ : ''); }
  function lista(s, l, tom) {
    if (!l.length) return '<p class="aempty">' + tom + '</p>';
    var dag = H.idag();
    return '<ul class="blista">' + l.map(function (b) {
      var v = H.bil(s, b.bil), sen = b.status === 'ute' && b.to < dag, ej = b.status === 'bokad' && b.from < dag;
      return '<li class="' + (b.ny ? 'nyrad' : '') + '"><button class="b-oppna" data-gor="visa" data-id="' + b.id + '"><b>' + esc(b.namn) + '</b><span>' + b.id + (b.ny ? ', ny från hemsidan' : '') + '</span></button>' +
        '<div><b class="plat">' + v.id + '</b><span>' + esc(v.modell) + ', grupp ' + grupp(b) + '</span></div>' +
        '<div><b>' + H.datum(b.from) + '</b><span>till ' + H.datum(b.to) + '</span></div>' +
        '<div class="hoger"><b>' + P.kr(b.slutpris != null ? b.slutpris : b.pris) + '</b><span>' + (b.slutpris != null ? 'slutpris' : 'beräknat') + '</span></div>' +
        '<div><span class="pill ' + (sen || ej ? 'p-sen' : 'p-' + b.status) + '">' + (sen ? 'Försenad' : ej ? 'Ej hämtad' : STATUS[b.status]) + '</span></div>' +
        '<div class="hoger">' + knapp(b, dag) + '</div></li>';
    }).join('') + '</ul>';
  }
  function del(rub, n, inner) { return '<section class="adel"><h2>' + rub + (n == null ? '' : ' <span class="cnt">' + n + '</span>') + '</h2>' + inner + '</section>'; }

  function vyIdag(s) {
    var dag = H.idag(), b = s.bokningar;
    var nya = b.filter(function (x) { return x.ny && x.status === 'bokad' && x.from > dag; });
    var ut = b.filter(function (x) { return x.status === 'bokad' && x.from <= dag; }).sort(function (x, y) { return (y.ny ? 1 : 0) - (x.ny ? 1 : 0); });
    var in_ = b.filter(function (x) { return x.status === 'ute' && x.to <= dag; }).sort(function (x, y) { return x.to < y.to ? -1 : 1; });
    var ute = b.filter(function (x) { return x.status === 'ute'; }).length, utk = s.fakturor.filter(function (f) { return f.status === 'utkast'; }).length;
    var ledig = s.bilar.filter(function (v) { return !v.verkstad && !b.some(function (x) { return x.bil === v.id && (x.status === 'ute' || x.status === 'bokad' && x.from <= dag && x.to >= dag); }); }).length;
    return '<p class="alage"><b>' + ut.length + '</b> ska ut, <b>' + in_.length + '</b> ska in, <b>' + ute + '</b> är ute, <b>' + ledig + '</b> av ' + s.bilar.length + ' bilar är lediga' + (utk ? ', <button data-flik="fakt"><b>' + utk + '</b> fakturautkast väntar</button>' : '') + '.</p>' +
      del('Ska ut', ut.length, lista(s, ut, 'Inga fler utlämningar i dag.')) +
      del('Ska in', in_.length, lista(s, in_, 'Inga fler återlämningar i dag.')) +
      (nya.length ? del('Nya från hemsidan, senare dagar', nya.length, lista(s, nya, '')) : '');
  }

  function vyBok(s) {
    var t = sok.toLowerCase(), l = s.bokningar.filter(function (b) { return !t || (b.namn + ' ' + b.id + ' ' + b.bil + ' ' + b.bil.replace(' ', '') + ' ' + b.tel).toLowerCase().indexOf(t) >= 0; })
      .sort(function (a, b) { return a.from < b.from ? 1 : a.from > b.from ? -1 : a.id < b.id ? 1 : -1; });
    return del('Alla bokningar', l.length, '<div class="asok"><label class="dold" for="aSok">Sök</label><input type="search" id="aSok" placeholder="Sök namn, regnummer eller bokning" value="' + esc(sok) + '"></div>' + lista(s, l, 'Inget hittat.'));
  }

  function vyBilar(s) {
    var N = 14, dag = H.idag(), start = P.addDays(dag, -1), slut = P.addDays(start, N - 1), dagar = [];
    for (var i = 0; i < N; i++) dagar.push(P.addDays(start, i));
    var idx = function (d) { return P.giltigt(d) ? Math.round((P.parse(d) - P.parse(start)) / 86400000) : 0; };
    return del('Bilar, två veckor', s.bilar.length, '<div class="kalscroll" tabindex="0" role="region" aria-label="Kalender per bil"><div class="kal"><div class="kalrad kalhuvud"><div class="kalbil">Bil</div><div class="kaldagar">' +
      dagar.map(function (d) { var x = H.datum(d).split(' '); return '<span class="' + (d === dag ? 'nu' : '') + '">' + x[0] + '<b>' + x[1] + '</b></span>'; }).join('') + '</div></div>' +
      Object.keys(D).map(function (g) {
        var bilar = s.bilar.filter(function (v) { return v.group === g; });
        return '<div class="kalgrupp">Grupp ' + g + ', ' + esc(D[g].name) + '. ' + H.lediga(g, dag, dag).length + ' av ' + bilar.length + ' lediga i dag</div>' + bilar.map(function (v) {
          var barer = s.bokningar.filter(function (b) { return b.bil === v.id && b.status !== 'avbokad'; }).map(function (b) {
            var till = b.status === 'klar' ? b.inlamnad : H.sparrTill(b, dag);
            if (till < start || b.from > slut) return '';
            var a = Math.max(0, idx(b.from)), z = Math.min(N - 1, idx(till));
            return '<button class="bar b-' + b.status + (b.status === 'ute' && b.to < dag ? ' b-sen' : '') + '" style="left:' + (a / N * 100) + '%;width:' + ((z - a + 1) / N * 100) + '%" data-gor="visa" data-id="' + b.id + '" title="' + esc(b.namn) + ', ' + H.datum(b.from) + ' till ' + H.datum(b.to) + '">' + esc(b.namn) + '</button>';
          }).join('');
          return '<div class="kalrad' + (v.verkstad ? ' verkstad' : '') + '"><button class="kalbil" data-gor="bil" data-id="' + v.id + '"><b>' + v.id + '</b><span>' + esc(v.modell) + '</span></button><div class="kaldagar spar">' + (v.verkstad ? '<em>Ur drift</em>' : '') + barer + '</div></div>';
        }).join('');
      }).join('') + '</div></div>');
  }

  function vyFakt(s) {
    var l = s.fakturor.slice().reverse();
    return del('Fakturor', l.length, l.length ? '<ul class="blista flista">' + l.map(function (f) {
      return '<li><button class="b-oppna" data-gor="faktura" data-id="' + f.id + '"><b>' + esc(f.namn) + '</b><span>' + f.id + ', ' + f.bokning + '</span></button><div><b>' + H.datum(f.dag) + '</b><span>återlämnad</span></div>' +
        '<div class="hoger"><b>' + P.kr(f.total) + '</b><span>varav moms ' + P.kr(f.moms) + '</span></div><div><span class="pill p-' + f.status + '">' + (f.status === 'utkast' ? 'Utkast' : 'Godkänd') + '</span></div>' +
        '<div class="hoger"><button class="mini' + (f.status === 'utkast' ? ' go' : '') + '" data-gor="faktura" data-id="' + f.id + '">' + (f.status === 'utkast' ? 'Granska' : 'Visa') + '</button></div></li>';
    }).join('') + '</ul>' : '<p class="aempty">Inga fakturor än. De skapas när en bil tas emot.</p>');
  }

  /* Omritning byter ut knapparna. Fokus går tillbaka till motsvarande knapp, annars till fliken. */
  var sist = null;
  function nyckel(el) {
    var k = el && el.closest && el.closest('#app [data-gor], #app [data-flik]');
    if (!k) return null;
    var sel = k.dataset.gor ? '[data-gor="' + k.dataset.gor + '"][data-id="' + k.dataset.id + '"]' : '#flikar [data-flik="' + k.dataset.flik + '"]';
    return { sel: sel, i: [].indexOf.call($('app').querySelectorAll(sel), k) };
  }
  function tillbaka(n) {
    if (!n || $('dlg')) return;
    var l = $('app').querySelectorAll(n.sel), el = l[n.i] || l[0] || $('flikar').querySelector('[data-flik="' + flik + '"]');
    if (el) el.focus({ preventScroll: true });
  }

  function render() {
    var haft = nyckel(document.activeElement);
    var s = H.state(), fokus = document.activeElement && document.activeElement.id === 'aSok' ? document.activeElement.selectionStart : null;
    $('flikar').innerHTML = FLIKAR.map(function (f) { return '<button class="atab' + (flik === f[0] ? ' on' : '') + '" data-flik="' + f[0] + '"' + (flik === f[0] ? ' aria-current="page"' : '') + '>' + f[1] + '</button>'; }).join('');
    $('vy').innerHTML = { idag: vyIdag, bok: vyBok, bilar: vyBilar, fakt: vyFakt }[flik](s);
    if (fokus != null && $('aSok')) { $('aSok').focus(); $('aSok').setSelectionRange(fokus, fokus); }
    tillbaka(haft);
  }
  $('app').addEventListener('input', function (e) { if (e.target.id === 'aSok') { sok = e.target.value; render(); } });
  document.addEventListener('click', function (e) {
    var k = e.target.closest('[data-flik],[data-gor]'); if (!k) return;
    if (k.closest('#app')) sist = nyckel(k);
    if (k.dataset.flik) { flik = k.dataset.flik; render(); tillbaka(sist); window.scrollTo(0, 0); return; }
    var s = H.state(), id = k.dataset.id, b = s.bokningar.filter(function (x) { return x.id === id; })[0];
    ({ visa: visa, ut: lamnaUt, in: taEmot, bil: visaBil, faktura: visaFaktura })[k.dataset.gor](b || id, s);
  });

  /* ---------- dialog ---------- */
  function dialog(rub, under, inner) {
    var gammal = $('dlg'); if (gammal) { gammal.close(); gammal.remove(); }
    var d = document.createElement('dialog'); d.id = 'dlg'; d.setAttribute('aria-labelledby', 'dRub');
    d.innerHTML = '<div class="d-topp"><div><h2 id="dRub">' + rub + '</h2><p>' + under + '</p></div><button type="button" class="d-stang" aria-label="Stäng">×</button></div>' + inner + '<p class="fel" id="dFel" role="alert" hidden></p>';
    document.body.appendChild(d); d.showModal();
    d.querySelector('.d-stang').addEventListener('click', function () { d.close(); });
    d.addEventListener('close', function () {
      d.remove();
      if ($('dlg')) return;   /* en ny dialog har tagit över */
      render(); tillbaka(sist);
    });
    return d;
  }
  function fel(f) { var p = $('dFel'); if (!p) return; p.textContent = f.kod ? f.message : 'Kunde inte spara i den här webbläsaren.'; p.hidden = false; p.scrollIntoView({ block: 'nearest' }); }
  function rader(l) { return '<ul class="sumrows">' + l.map(function (r) { return '<li><span>' + esc(r.t) + (r.antal > 1 ? ', ' + r.antal + ' × ' + P.kr(r.apris) : '') + '</span><b>' + P.kr(r.v) + '</b></li>'; }).join('') + '</ul>'; }
  function under(b) { return b.id + ', ' + H.datum(b.from) + ' till ' + H.datum(b.to); }

  function visa(b, s) {
    if (b.ny) H.seen(b.id).catch(function () { /* går inte att spara, kortet visas ändå */ });
    var v = H.bil(s, b.bil), dag = H.idag(), f = s.fakturor.filter(function (x) { return x.bokning === b.id; })[0];
    var d = dialog(esc(b.namn), under(b), '<dl class="fakta"><dt>Telefon</dt><dd><a href="tel:' + esc(b.tel.replace(/[^\d+]/g, '')) + '">' + esc(b.tel) + '</a></dd>' + (b.epost ? '<dt>E-post</dt><dd>' + esc(b.epost) + '</dd>' : '') +
      '<dt>Bil</dt><dd>' + v.id + ', ' + esc(v.modell) + '</dd><dt>Bokad via</dt><dd>' + (b.kanal === 'webb' ? 'Hemsidan' : 'Disken') + '</dd>' +
      (b.km_out != null ? '<dt>Mätare ut</dt><dd>' + b.km_out + ' km</dd>' : '') + (b.km_in != null ? '<dt>Mätare in</dt><dd>' + b.km_in + ' km</dd>' : '') +
      (b.bransle_ut ? '<dt>Bränsle ut</dt><dd>' + esc(b.bransle_ut) + '</dd>' : '') + (b.bransle_in ? '<dt>Bränsle in</dt><dd>' + esc(b.bransle_in) + '</dd>' : '') +
      (b.sign ? '<dt>Underskrift</dt><dd>' + (b.sign.bild ? '<img class="signbild" src="' + esc(b.sign.bild) + '" alt="Kundens underskrift">' : esc(b.sign.namn)) + '</dd>' : '') +
      ((b.skador_ut || []).length || b.not_ut ? '<dt>Skador ut</dt><dd>' + esc((b.skador_ut || []).concat(b.not_ut || []).join(', ')) + '</dd>' : '') +
      ((b.skador_in || []).length || b.not_in ? '<dt>Skador in</dt><dd>' + esc((b.skador_in || []).concat(b.not_in || []).join(', ')) + '</dd>' : '') + '</dl>' +
      (f ? '' : rader(P.quote(b).rader) + '<p class="d-tot"><span>Beräknat pris</span><b>' + P.kr(b.pris) + '</b></p>') +
      '<div class="d-knappar">' + (f ? '<button class="btn btn-primary" data-gor="faktura" data-id="' + f.id + '">Visa faktura</button>' : '') +
      (b.status === 'bokad' && b.from <= dag ? '<button class="btn btn-primary" data-gor="ut" data-id="' + b.id + '">Lämna ut</button>' : '') + (b.status === 'ute' ? '<button class="btn btn-primary" data-gor="in" data-id="' + b.id + '">Ta emot</button>' : '') +
      (b.status === 'bokad' ? '<button class="btn btn-ghost" id="dAv">Avboka</button>' : '') + '</div>');
    if ($('dAv')) $('dAv').addEventListener('click', function () {
      if (!this.dataset.saker) { this.dataset.saker = 1; this.textContent = 'Ja, avboka och släpp bilen'; return; }
      H.cancel(b.id).then(function () { d.close(); toast('Avbokad. Bilen är ledig igen.'); }, fel);
    });
  }

  var SKADOR = ['Fram', 'Höger sida', 'Bak', 'Vänster sida', 'Tak', 'Vindruta', 'Fälgar', 'Insida'];
  function skick(forra) {
    return '<fieldset class="skador"><legend>Skador' + (forra && forra.length ? '. Fanns vid utlämning: ' + esc(forra.join(', ')) : '') + '</legend>' + SKADOR.map(function (x) { return '<label><input type="checkbox" value="' + x + '"><span>' + x + '</span></label>'; }).join('') + '</fieldset>' +
      '<div class="field"><label for="dNot">Anteckning</label><input id="dNot" type="text" maxlength="200"></div>';
  }
  var NIVAER = ['Full', '3/4', '1/2', '1/4', 'Nästan tom'];
  function bransle(forval) {
    return '<div class="field"><label for="dBr">Bränsle eller laddning</label><select id="dBr">' +
      NIVAER.map(function (x) { return '<option' + (x === forval ? ' selected' : '') + '>' + x + '</option>'; }).join('') + '</select></div>';
  }
  function las(d) { return { km: +$('dKm').value || 0, bransle: $('dBr').value, not: $('dNot').value.trim(), skador: [].map.call(d.querySelectorAll('.skador input:checked'), function (x) { return x.value; }) }; }

  function lamnaUt(b) {
    var dag = H.idag(), s = H.state(), passerad = b.to < dag, forraBil = null, sakerKm = null;
    var d = dialog('Lämna ut till ' + esc(b.namn), under(b), '<form id="dForm">' +
      (b.from < dag ? '<p class="varning">Hämtningen är senare än bokat (' + H.datum(b.from) + '). Hyran räknas från i dag.</p>' : '') +
      '<div id="dBilVarn"></div>' +
      '<div class="fieldrow2"><div class="field"><label for="dBil">Bil</label><select id="dBil"></select></div>' +
      '<div class="field"><label for="dAter">Åter</label><input id="dAter" type="date" min="' + dag + '" value="' + (passerad ? '' : b.to) + '" required></div></div>' +
      '<div id="dVillkor" class="korda" aria-live="polite"></div>' +
      '<div class="fieldrow2"><div class="field"><label for="dKm">Mätarställning, km</label><input id="dKm" type="number" inputmode="numeric" min="1" required></div>' + bransle('Full') + '</div>' + skick() +
      '<div class="field"><span class="etikett" id="sLab">Kundens underskrift</span><canvas id="sign" width="900" height="260" aria-labelledby="sLab"></canvas><div class="signrad"><button type="button" class="mini" id="sRensa">Rensa</button><label for="sNamn">eller skriv namn</label><input id="sNamn" type="text" autocomplete="off"></div></div>' +
      '<button class="btn btn-primary" type="submit" id="dUt">Lämna ut bilen</button></form>');
    var c = $('sign'), x = c.getContext('2d'), ritat = false, ner = false;
    x.lineWidth = 5; x.lineCap = x.lineJoin = 'round'; x.strokeStyle = '#1b1712';
    function pos(e) { var r = c.getBoundingClientRect(); return [(e.clientX - r.left) * c.width / r.width, (e.clientY - r.top) * c.height / r.height]; }
    c.addEventListener('pointerdown', function (e) { ner = true; c.setPointerCapture(e.pointerId); x.beginPath(); x.moveTo.apply(x, pos(e)); });
    c.addEventListener('pointermove', function (e) { if (!ner) return; x.lineTo.apply(x, pos(e)); x.stroke(); ritat = true; });
    ['pointerup', 'pointercancel'].forEach(function (n) { c.addEventListener(n, function () { ner = false; }); });
    $('sRensa').addEventListener('click', function () { x.clearRect(0, 0, c.width, c.height); ritat = false; });

    function matare() {
      if ($('dBil').value === forraBil) return;
      forraBil = $('dBil').value;
      var v = H.bil(s, forraBil); $('dKm').value = v ? v.matare : '';
    }
    /* Vilka bilar som går att ta, och vad det kostar, beror på när bilen ska vara åter. */
    function period() {
      var a = $('dAter').value, ok = P.giltigt(a) && a >= dag, till = ok ? a : dag;
      var fria = H.lediga(b.group, dag, till, b.id, b.typ), vill = $('dBil').value || b.bil;
      var egen = fria.some(function (v) { return v.id === b.bil; });
      $('dBil').innerHTML = fria.map(function (v) { return '<option value="' + v.id + '"' + (v.id === vill ? ' selected' : '') + '>' + v.id + ', ' + esc(v.modell) + '</option>'; }).join('');
      $('dBilVarn').innerHTML = egen ? '' : '<p class="varning">' + b.bil + ' är upptagen eller ur drift. ' + (fria.length ? 'Välj en annan bil.' : 'Ingen annan bil av samma slag är ledig.') + '</p>';
      $('dUt').disabled = !fria.length;
      var q = ok ? P.quote(Object.assign({}, b, { from: dag, to: a })) : null;
      $('dVillkor').innerHTML = !q || !q.valid ? 'Välj när bilen ska vara åter.' : 'Beräknat pris <b>' + P.kr(q.total) + '</b>' +
        (q.plan === 'helg' ? '. Helgpaket: lämnas senast måndag 07:00, annars vanligt pris.' : b.helg ? '. Helgpaketet gäller inte den perioden.' : '.');
      matare();
    }
    $('dBil').addEventListener('change', matare);
    $('dAter').addEventListener('input', period); $('dAter').addEventListener('change', period);
    period();
    $('dForm').addEventListener('submit', function (e) {
      e.preventDefault(); var p = las(d), n = $('sNamn').value.trim();
      p.bil = $('dBil').value; p.to = $('dAter').value; p.sign = ritat ? { bild: c.toDataURL('image/png') } : n ? { namn: n } : null; p.saker = p.km === sakerKm;
      H.handOut(b.id, p).then(function () { d.close(); toast(p.bil + ' är utlämnad till ' + b.namn + '.'); }, function (f) { if (f.kod === 'rimlig') sakerKm = p.km; fel(f); });
    });
  }

  function taEmot(b) {
    var dag = H.idag(), ut = b.bransle_ut || 'Full', sakerKm = null, autoText = false;
    var kanSen = b.helg && P.parse(dag).getDay() === 1 && P.helgMandag(b.from) === dag;
    var skadorUt = (b.skador_ut || []).join(', ');
    var d = dialog('Ta emot från ' + esc(b.namn), under(b) + ', ' + b.bil, '<form id="dForm">' +
      '<dl class="fakta"><dt>Bränsle vid utlämning</dt><dd>' + esc(ut) + '</dd><dt>Skador vid utlämning</dt><dd>' + esc(skadorUt || 'Inga noterade') + '</dd>' +
      (b.not_ut ? '<dt>Anteckning vid utlämning</dt><dd>' + esc(b.not_ut) + '</dd>' : '') + '</dl>' +
      '<div class="fieldrow2"><div class="field"><label for="dKm">Mätarställning, km</label><input id="dKm" type="number" inputmode="numeric" min="1" required></div>' + bransle(ut) + '</div>' +
      '<p class="korda" id="dUtRad">Vid utlämningen: ' + b.km_out + ' km. <button type="button" class="mini" id="dRatta">Rätta</button></p>' +
      '<div class="field" id="dUtFalt" hidden><label for="dKmUt">Mätarställning vid utlämningen, km</label><input id="dKmUt" type="number" inputmode="numeric" min="1" value="' + b.km_out + '"></div>' +
      '<p class="varning" id="dBrVarn" role="status" hidden>Mindre bränsle än vid utlämningen. Skriv in tillägget.</p>' + skick(b.skador_ut) +
      '<div class="fieldrow2"><div class="field"><label for="dOt">Tillägg, till exempel drivmedel</label><input id="dOt" type="text" maxlength="60"></div><div class="field"><label for="dOk">Belopp med moms, kr</label><input id="dOk" type="number" inputmode="decimal" min="0" step="0.01"></div></div>' +
      (kanSen ? '<label class="switch"><input type="checkbox" id="dSen"> Kom efter 07:00</label>' : '') +
      '<div id="dPris" aria-live="polite"></div><button class="btn btn-primary" type="submit">Ta emot och skapa fakturautkast</button></form>');
    function tillagg() { return { t: $('dOt').value.trim(), ore: Math.max(0, P.ore(+$('dOk').value || 0)) }; }
    function kmUt() { return +$('dKmUt').value || 0; }
    function sen() { return !!$('dSen') && $('dSen').checked; }
    function visaPris() {
      $('dFel').hidden = true;
      var utOk = kmUt() > 0 && kmUt() >= (b.matare_fore || 0);
      var q = utOk ? P.settle(Object.assign({}, b, { km_out: kmUt() }), +$('dKm').value || 0, dag, sen()) : null, t = tillagg();
      $('dPris').innerHTML = !q ? '<p class="aempty">' + (!utOk ? 'Fyll i mätarställningen vid utlämningen' + (b.matare_fore ? ', lägst ' + b.matare_fore + ' km.' : '.') : +$('dKm').value > 0 ? 'Mätaren är lägre än vid utlämningen. Rätta det värde som är fel.' : 'Fyll i mätarställningen så räknas slutpriset ut.') + '</p>' :
        '<p class="korda">' + q.korda + ' km körda, ' + (q.ingar === Infinity ? 'fri körsträcka' : q.ingar + ' km ingår') + (q.forsenad ? '. Försenad ' + q.forsenad + ' dygn, räknas till i dag' : '') + (q.plan === 'helg' ? '. Helgpaketet gäller till måndag 07:00' : '') + '.</p>' +
        rader(q.rader.concat(t.ore ? [{ t: t.t || 'Tillägg', antal: 1, apris: t.ore, v: t.ore }] : [])) + '<p class="d-tot"><span>Slutpris</span><b>' + P.kr(q.total + t.ore) + '</b></p>';
    }
    $('dBr').addEventListener('change', function () {
      var lagre = NIVAER.indexOf(this.value) > NIVAER.indexOf(ut);
      $('dBrVarn').hidden = !lagre;
      if (lagre && !$('dOt').value) { $('dOt').value = 'Drivmedel'; autoText = true; }
      else if (!lagre && autoText && $('dOt').value === 'Drivmedel' && !$('dOk').value) { $('dOt').value = ''; autoText = false; }
      visaPris();
    });
    $('dRatta').addEventListener('click', function () { $('dUtRad').hidden = true; $('dUtFalt').hidden = false; $('dKmUt').focus(); $('dKmUt').select(); });
    if ($('dSen')) $('dSen').addEventListener('change', visaPris);
    ['dKm', 'dKmUt', 'dOt', 'dOk'].forEach(function (i) { $(i).addEventListener('input', visaPris); }); visaPris();
    $('dForm').addEventListener('submit', function (e) {
      e.preventDefault(); var p = las(d); p.ovrigt = tillagg(); p.helgSen = sen(); p.kmUt = kmUt(); p.saker = p.km + ':' + p.kmUt === sakerKm;
      H.takeBack(b.id, p).then(function (f) { toast(b.bil + ' är tillbaka och ledig.'); visaFaktura(f.id, H.state()); },
        function (f) { if (f.kod === 'rimlig') sakerKm = p.km + ':' + p.kmUt; fel(f); });
    });
  }

  function visaFaktura(id, s) {
    var f = s.fakturor.filter(function (x) { return x.id === id; })[0]; if (!f) return;
    var d = dialog(f.status === 'utkast' ? 'Fakturautkast ' + f.id : 'Faktura ' + f.id, esc(f.namn) + ', ' + f.bokning, rader(f.rader) +
      '<dl class="fakta moms"><dt>Exklusive moms</dt><dd>' + P.kr(f.netto) + '</dd><dt>Moms 25 %</dt><dd>' + P.kr(f.moms) + '</dd></dl><p class="d-tot"><span>Att betala</span><b>' + P.kr(f.total) + '</b></p>' +
      (f.status === 'utkast' ? '<div class="d-knappar"><button class="btn btn-primary" id="dOkF">Godkänn utkastet</button></div><p class="demo-not">Demon är inte kopplad till Fortnox.</p>' : '<p class="varning ok">Godkänd. I skarp drift skapas fakturan nu i ert Fortnox. Demon skickar inget.</p>'));
    if ($('dOkF')) $('dOkF').addEventListener('click', function () { H.approve(f.id).then(function () { visaFaktura(f.id, H.state()); }, fel); });
    return d;
  }

  function visaBil(id, s) {
    var v = H.bil(s, id), l = s.bokningar.filter(function (b) { return b.bil === id && (b.status === 'ute' || b.status === 'bokad'); }).sort(function (a, b) { return a.from < b.from ? -1 : 1; }), ute = l.some(function (b) { return b.status === 'ute'; });
    var n = l.filter(function (b) { return b.status === 'bokad'; }).length;
    var d = dialog(v.id, esc(v.modell) + ', grupp ' + grupp(v) + ', ' + v.matare + ' km', (v.verkstad ? '<p class="varning">Bilen är ur drift och går inte att boka på hemsidan.</p>' : '') + (l.length ? '<ul class="sumrows">' + l.map(function (b) { return '<li><span>' + esc(b.namn) + '</span><b>' + H.datum(b.from) + ' till ' + H.datum(b.to) + '</b></li>'; }).join('') + '</ul>' : '<p class="aempty">Inga bokningar framåt.</p>') +
      (!v.verkstad && !ute && n ? '<p class="korda">Tas bilen ur drift flyttas ' + P.plural(n, 'kommande bokning', 'kommande bokningar') + ' till en annan bil om det går.</p>' : '') +
      '<div class="d-knappar"><button class="btn btn-ghost" id="dV"' + (ute ? ' disabled' : '') + '>' + (v.verkstad ? 'Sätt i drift' : ute ? 'Ute hos kund' : 'Ta ur drift') + '</button></div>');
    $('dV').addEventListener('click', function () {
      H.workshop(id, !v.verkstad).then(function (r) {
        if (!r.flyttade.length && !r.kvar.length) { d.close(); return; }
        render(); flyttade(r);
      }, fel);
    });
  }
  function flyttade(r) {
    var s = H.state();
    function lista(rub, l, hoger) {
      return l.length ? '<h3 class="d-rub">' + rub + '</h3><ul class="sumrows">' + l.map(function (b) {
        return '<li><span>' + esc(b.namn) + ', ' + b.id + ', ' + H.datum(b.from) + '</span><b>' + hoger(b) + '</b></li>';
      }).join('') + '</ul>' : '';
    }
    dialog(r.bil.id + ' är ur drift', esc(r.bil.modell) + ', grupp ' + grupp(r.bil),
      lista('Flyttade', r.flyttade, function (b) { return 'till ' + b.bil + ', ' + esc(H.bil(s, b.bil).modell); }) +
      lista('Måste lösas för hand', r.kvar, function (b) { return '<a href="tel:' + esc(b.tel.replace(/[^\d+]/g, '')) + '">' + esc(b.tel) + '</a>'; }) +
      (r.kvar.length ? '<p class="varning">Ingen annan bil av samma slag är ledig de dagarna.</p>' : ''));
  }

  $('aterstall').addEventListener('click', function () {
    var k = this;
    if (!k.dataset.saker) { k.dataset.saker = 1; k.textContent = 'Säker? Tryck igen'; setTimeout(function () { delete k.dataset.saker; k.textContent = 'Börja om demon'; }, 4000); return; }
    delete k.dataset.saker; k.textContent = 'Börja om demon'; H.reset(); kanda = ids(); sok = ''; flik = 'idag'; render(); toast('Demon är återställd.');
  });
  if (inloggad()) start();
})();
