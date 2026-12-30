(function () {
  var DATA = window.TERMINE || [];
  var LEHRER = window.LEHRER || [];
  var $ = function (id) { return document.getElementById(id); };
  var MONATE = ['Januar', 'Februar', 'März', 'April', 'Mai', 'Juni', 'Juli', 'August', 'September', 'Oktober', 'November', 'Dezember'];
  var MON = ['Jan', 'Feb', 'Mär', 'Apr', 'Mai', 'Jun', 'Jul', 'Aug', 'Sep', 'Okt', 'Nov', 'Dez'];
  var CATS = [['', 'Alle'], ['workshop', 'Workshops'], ['marathon', 'Marathons'], ['encuentro', 'Encuentros'], ['wettbewerb', 'Wettbewerb/Festival'], ['doppelrolle', 'Double / Open Role'], ['queer', 'Queer Tango']];
  // Double / Open Role und Queer sind Kennzeichen (Felder dr, qu) und gelten unabhängig vom Typ
  function catOk(d, c) { return !c || (c === 'doppelrolle' ? !!d.dr : c === 'queer' ? !!d.qu : d.c === c); }
  var STATUS = { b: ['bestätigt', 'sicher'], a: ['angekündigt', 'Sammelkalender'], u: ['unbestätigt', 'unsicher'] };
  var TEXT_ANK = 'Angekündigt – Der Veranstalter hat diesen Termin als ‚Save the date‘ veröffentlicht. Die Planung ist möglicherweise noch nicht ganz abgeschlossen; Programm und Lehrende können sich noch ändern.';
  var FACETS = {
    lehrer: { label: 'Lehrende', all: 'Alle Lehrenden', hint: 'Einfach anhaken, wen du sehen willst. „Alle“ hebt die Auswahl auf. Unter dem Namen steht, mit wem gemeinsam unterrichtet wird.', search: 'Vorname oder Nachname …' },
    land: { label: 'Länder', all: 'Alle Länder', hint: 'Einfach anhaken, was du sehen willst. „Alle“ hebt die Auswahl auf. Die Zahl zeigt die Termine.', search: 'Land suchen …' },
    bl: { label: 'Bundesländer', all: 'Alle Bundesländer', hint: 'Einfach anhaken, was du sehen willst; Deutschland wird dann automatisch mit ausgewählt. Weitere Länder kannst du bei „Länder“ dazuwählen. „Alle“ hebt die Auswahl auf.', search: 'Bundesland suchen …' }
  };
  var PAGE = 100, shown = PAGE, cat = '', facet = 'lehrer';
  var collator = new Intl.Collator('de');
  var heute = new Date(); heute.setHours(0, 0, 0, 0);
  var heuteIso = heute.getFullYear() + '-' + String(heute.getMonth() + 1).padStart(2, '0') + '-' + String(heute.getDate()).padStart(2, '0');
  var sel = { land: { mode: 'einzel', set: {} }, bl: { mode: 'einzel', set: {} }, lehrer: { mode: 'einzel', set: {} } };
  var qApplied = '';
  var view = 'liste', calMonth = heuteIso.slice(0, 7), selDay = '';

  function norm(s) { return (s || '').toLowerCase(); }
  function nn(s) { return (s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/\s+/g, ' ').trim(); }
  function el(tag, cls, text) { var e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; }
  function monthKey(d) { return d.s.slice(0, 7); }
  function monthLabel(k) { return MONATE[+k.slice(5, 7) - 1] + ' ' + k.slice(0, 4); }
  function uniq(a) { return a.filter(function (v, i) { return v && a.indexOf(v) === i; }).sort(collator.compare); }
  function pad(n) { return String(n).padStart(2, '0'); }
  function dateText(d) {
    var a = d.s.split('-'), b = d.e.split('-');
    var s = +a[2] + '.' + (+a[1]) + '.', e = +b[2] + '.' + (+b[1]) + '.' + b[0];
    if (d.s === d.e) return e;
    if (a[0] === b[0] && a[1] === b[1]) return +a[2] + '.–' + e;
    return s + '–' + e;
  }

  // Lehrende: Anzeigename je normalisiertem Namen, Partner aus der Lehrerliste oder aus gemeinsamen Terminen
  var tName = {}, tPartner = {};
  LEHRER.forEach(function (t) { tName[nn(t.n)] = t.n; if (t.p && t.p.length) tPartner[nn(t.n)] = t.p.join(' · '); });
  DATA.forEach(function (d) {
    (d.te || []).forEach(function (n) {
      var k = nn(n); if (!tName[k]) tName[k] = n;
      if (!tPartner[k] && d.te.length > 1) tPartner[k] = d.te.filter(function (x) { return nn(x) !== k; }).slice(0, 2).join(' · ');
    });
  });
  // Jedes getippte Wort muss am Anfang eines Namenswortes stehen (Klammerzusätze zählen nicht): "sa" → Sandra, Sánchez, nicht Elisabeth
  function wordStarts(name, words) {
    var ws = nn((name || '').replace(/\([^)]*\)/g, ' ')).split(/[\s\-'.]+/).filter(Boolean);
    return words.every(function (w) { return ws.some(function (x) { return x.indexOf(w) === 0; }); });
  }
  function teacherKeys(d) { return (d.te || []).map(nn); }

  function facetValues(d, f) {
    if (f === 'land') return d.co ? [d.co] : [];
    if (f === 'bl') return d.co === 'Deutschland' && d.r && d.r !== 'Ausland' && d.r !== 'Europa' ? [d.r] : [];
    return teacherKeys(d);
  }
  function facetOk(d, f, lenient) {
    // Bundesländer schränken nur Termine in Deutschland ein, andere Länder bleiben davon unberührt
    if (f === 'bl' && d.co !== 'Deutschland') return true;
    var s = sel[f]; if (s.mode === 'alle') return true;
    var vals = facetValues(d, f);
    if (s.mode === 'keine') return !!lenient; // für die Auswahllisten zählt "Keine" nicht, damit sie nie leer werden
    var keys = Object.keys(s.set); if (!keys.length) return true;
    return vals.some(function (v) { return s.set[v]; });
  }

  function baseMatch(d, skip) {
    if ($('kommend').checked && d.e < heuteIso) return false;
    if (!catOk(d, cat)) return false;
    if (skip !== 'monat' && $('monat').value && monthKey(d) !== $('monat').value) return false;
    if (skip !== 'land' && !facetOk(d, 'land', !!skip)) return false;
    if (skip !== 'bl' && !facetOk(d, 'bl', !!skip)) return false;
    if (skip !== 'lehrer' && !facetOk(d, 'lehrer', !!skip)) return false;
    // Termine werden nur nach "Suchen" (Enter) nach dem Suchwort gefiltert; beim Tippen schrumpft nur die Namensliste
    var q = norm(qApplied).trim();
    if (q) {
      var hay = norm([d.t, (d.te || []).join(' '), d.ci, d.co, d.r, d.l, d.h].join(' '));
      if (!q.split(/\s+/).every(function (w) { return hay.indexOf(w) >= 0; })) return false;
    }
    return true;
  }

  function summaryText() {
    // Eine Zeile je Bereich, mit den gewählten Namen (ab 8 Namen: die ersten und "+ n weitere")
    var out = [];
    Object.keys(FACETS).forEach(function (f) {
      var s = sel[f], txt;
      if (s.mode === 'alle') txt = FACETS[f].all;
      else if (s.mode === 'keine') txt = 'Keine ' + FACETS[f].label;
      else {
        var names = Object.keys(s.set).map(function (k) { return f === 'lehrer' ? (tName[k] || k) : k; }).sort(collator.compare);
        if (!names.length) txt = FACETS[f].all;
        else txt = FACETS[f].label + ': ' + (names.length > 8 ? names.slice(0, 8).join(', ') + ' und ' + (names.length - 8) + ' weitere' : names.join(', '));
      }
      out.push(txt);
    });
    return out;
  }

  var facetSearch = '';
  function renderFacet() {
    var f = facet, box = $('facetbox');
    // Position merken, damit die Seite beim Neuaufbau nicht nach oben springt
    var oldGrid = box.querySelector('.facetgrid'), keepGrid = oldGrid ? oldGrid.scrollTop : 0, keepY = window.pageYOffset;
    var keepH = box.offsetHeight; if (keepH) box.style.minHeight = keepH + 'px';
    box.innerHTML = '';
    [].forEach.call($('facetbtns').children, function (b) { b.setAttribute('aria-pressed', b.dataset.f === f ? 'true' : 'false'); });
    box.appendChild(el('h3', 'facettitle', FACETS[f].label));
    box.appendChild(el('p', 'facethint', FACETS[f].hint + ' Tippst du oben Anfangsbuchstaben ein, zeigt die Liste nur passende Namen.'));
    var bar = el('div', 'chips');
    [['keine', 'Keine'], ['einzel', 'Einzelauswahl'], ['alle', 'Alle']].forEach(function (m) {
      var b = el('button', 'chip', m[1]); b.type = 'button'; b.setAttribute('aria-pressed', sel[f].mode === m[0] ? 'true' : 'false');
      b.addEventListener('click', function () { sel[f] = { mode: m[0], set: {} }; shown = PAGE; selDay = ''; render(); });
      bar.appendChild(b);
    });
    box.appendChild(bar);
    var rows = DATA.filter(function (d) { return baseMatch(d, f); });
    var cnt = {}, names = {};
    rows.forEach(function (d) {
      var vals = facetValues(d, f), seen = {};
      vals.forEach(function (v) { if (seen[v]) return; seen[v] = 1; cnt[v] = (cnt[v] || 0) + 1; names[v] = f === 'lehrer' ? (tName[v] || v) : v; });
    });
    Object.keys(sel[f].set).forEach(function (v) { if (!cnt[v]) { cnt[v] = 0; names[v] = f === 'lehrer' ? (tName[v] || v) : v; } });
    // Suchfeld oben: nur Namen zeigen, deren Wörter mit den getippten Buchstaben beginnen ("s" → Sandra, Sanchez …)
    var qw = nn(facetQ[f] || '').split(' ').filter(Boolean);
    function startsOk(name) { return wordStarts(name, qw); }
    var keys = Object.keys(cnt).filter(function (v) { return !qw.length || startsOk(names[v]); }).sort(function (a, b) { return collator.compare(names[a], names[b]); });
    var grid = el('div', 'facetgrid');
    if (!keys.length) grid.appendChild(el('div', 'empty', 'Keine Treffer in der Liste.'));
    keys.forEach(function (v) {
      var l = el('label', 'opt'); var cb = el('input'); cb.type = 'checkbox'; cb.value = v;
      cb.checked = sel[f].mode === 'alle' || (sel[f].mode === 'einzel' && !!sel[f].set[v]);
      var txt = el('span', 'optname'); txt.appendChild(el('span', null, names[v]));
      if (f === 'lehrer' && tPartner[v]) txt.appendChild(el('small', null, 'Gemeinsame Termine mit ' + tPartner[v]));
      l.appendChild(cb); l.appendChild(txt); l.appendChild(el('em', null, String(cnt[v])));
      grid.appendChild(l);
    });
    grid.addEventListener('change', function (e) {
      var cb = e.target; if (!cb || cb.type !== 'checkbox') return;
      var s = sel[f];
      if (s.mode !== 'einzel') {
        // aus "Alle" oder "Keine" heraus: direkt nur den angeklickten Eintrag auswählen
        s = sel[f] = { mode: 'einzel', set: {} };
        s.set[cb.value] = 1;
      } else if (cb.checked) s.set[cb.value] = 1; else delete s.set[cb.value];
      // Bundesland gewählt: Deutschland wird automatisch mit ausgewählt
      if (f === 'bl' && Object.keys(sel.bl.set).length) {
        if (sel.land.mode !== 'einzel' || !Object.keys(sel.land.set).length) sel.land = { mode: 'einzel', set: { 'Deutschland': 1 } };
        else sel.land.set['Deutschland'] = 1;
      }
      // Deutschland aus den Ländern abgewählt: die Bundesländer-Auswahl entfällt
      if (f === 'land' && sel.land.mode === 'einzel' && Object.keys(sel.land.set).length && !sel.land.set['Deutschland']) sel.bl = { mode: 'einzel', set: {} };
      if (f === 'land' && sel.land.mode === 'keine') sel.bl = { mode: 'einzel', set: {} };
      // Deutschland gewählt: die Bundesländer stehen sofort auf Einzelauswahl (keine Haken, es werden weiter alle gezeigt)
      if (f === 'land' && sel.land.mode === 'einzel' && sel.land.set['Deutschland'] && sel.bl.mode === 'alle') sel.bl = { mode: 'einzel', set: {} };
      shown = PAGE; selDay = ''; render();
    });
    box.appendChild(grid);
    grid.scrollTop = keepGrid; window.scrollTo(0, keepY); box.style.minHeight = '';
    window.scrollTo(0, keepY);
  }

  var landList = uniq(DATA.map(function (d) { return d.co; }));
  var blList = uniq(DATA.filter(function (d) { return d.co === 'Deutschland' && d.r && d.r !== 'Ausland' && d.r !== 'Europa'; }).map(function (d) { return d.r; }));
  var tKeys = Object.keys(tName);
  // Suchfelder je Bereich (Lehrende, Land, Bundesland): jede Auswahl bleibt in ihrem Feld stehen, "+ weiteres" öffnet ein neues Feld
  var slots = { lehrer: [], land: [], bl: [] }, facetQ = { lehrer: '', land: '', bl: '' };
  var SLOTLAB = { lehrer: '+ weitere Person', land: '+ weiteres Land', bl: '+ weiteres Bundesland' };
  function disp(f, k) { return f === 'lehrer' ? (tName[k] || k) : k; }
  function syncSlots(f) {
    var s = sel[f], keys = s.mode === 'einzel' ? Object.keys(s.set) : [];
    var cur = slots[f].filter(function (x) { return !x.key || keys.indexOf(x.key) >= 0; });
    keys.forEach(function (k) {
      if (cur.some(function (x) { return x.key === k; })) return;
      var e = cur.filter(function (x) { return !x.key && !x.text; })[0];
      if (e) e.key = k; else cur.push({ key: k, text: '' });
    });
    if (!cur.length) cur.push({ key: null, text: '' });
    slots[f] = cur;
  }
  // Auswahl per Klick auf einen Vorschlag: gleiche Regeln wie die Haken in den Listen
  function pick(f, i, k) {
    var s = sel[f];
    if (s.mode !== 'einzel') s = sel[f] = { mode: 'einzel', set: {} };
    s.set[k] = 1;
    var sl = slots[f][i]; if (sl) { sl.key = k; sl.text = ''; }
    facetQ[f] = '';
    if (f === 'bl') {
      if (sel.land.mode !== 'einzel' || !Object.keys(sel.land.set).length) sel.land = { mode: 'einzel', set: { 'Deutschland': 1 } };
      else sel.land.set['Deutschland'] = 1;
    }
    shown = PAGE; selDay = ''; render();
  }
  function removeSlot(f, i) {
    var sl = slots[f][i]; if (!sl) return;
    if (sl.key) removeSel(f, sl.key); else { slots[f].splice(i, 1); facetQ[f] = ''; render(); }
  }
  // Vorschläge: nur Namen, deren Wort mit den getippten Buchstaben beginnt
  function fillSugg(f, i, box) {
    box.innerHTML = '';
    var words = nn(slots[f][i].text).split(' ').filter(Boolean); if (!words.length) return;
    var items = (f === 'lehrer' ? tKeys : f === 'land' ? landList : blList)
      .filter(function (k) { return wordStarts(disp(f, k), words); })
      .sort(function (a, b) { return collator.compare(disp(f, a), disp(f, b)); });
    if (!items.length) { box.appendChild(el('span', 'facethint', 'Keine Treffer')); return; }
    items.slice(0, 8).forEach(function (k) {
      var b = el('button', 'chip', disp(f, k)); b.type = 'button';
      b.addEventListener('click', function () { pick(f, i, k); });
      box.appendChild(b);
    });
    if (items.length > 8) box.appendChild(el('span', 'facethint', 'und ' + (items.length - 8) + ' weitere, weiter tippen oder unten in der Liste wählen'));
  }
  function renderSlots(f) {
    syncSlots(f);
    var box = $('slots-' + f), ins0 = [].slice.call(box.querySelectorAll('input'));
    var focusI = ins0.indexOf(document.activeElement);
    box.innerHTML = '';
    slots[f].forEach(function (sl, i) {
      var w = el('div', 'slot'), row = el('div', 'slotrow'), sb = el('div', 'sugg');
      var inp = el('input'); inp.type = 'search'; inp.autocomplete = 'off';
      inp.setAttribute('aria-label', FACETS[f].label + (i ? ' ' + (i + 1) : ''));
      if (sl.key) { inp.value = disp(f, sl.key); inp.readOnly = true; inp.className = 'picked'; }
      else { inp.value = sl.text; inp.placeholder = 'Anfangsbuchstaben eintippen …'; }
      row.appendChild(inp);
      if (sl.key || slots[f].length > 1) {
        var x = el('button', 'selx', '×'); x.type = 'button';
        x.setAttribute('aria-label', (sl.key ? disp(f, sl.key) : FACETS[f].label) + ' entfernen');
        x.addEventListener('click', function () { removeSlot(f, i); });
        row.appendChild(x);
      }
      w.appendChild(row); w.appendChild(sb); box.appendChild(w);
      if (!sl.key) {
        inp.addEventListener('input', function () { sl.text = inp.value; facetQ[f] = inp.value; facet = f; fillSugg(f, i, sb); renderFacet(); });
        inp.addEventListener('keydown', function (e) {
          if (e.key !== 'Enter') return;
          e.preventDefault(); var b = sb.querySelector('button'); if (b) b.click();
        });
        if (sl.text) fillSugg(f, i, sb);
      }
    });
    if (focusI >= 0) { var ins = box.querySelectorAll('input'); if (ins[focusI]) ins[focusI].focus(); }
  }
  function removeSel(f, k) {
    delete sel[f].set[k];
    if (f === 'land' && k === 'Deutschland') sel.bl = { mode: 'einzel', set: {} };
    shown = PAGE; selDay = ''; render();
  }
  function renderSummary() {
    var sm = $('summary'); sm.innerHTML = '';
    Object.keys(FACETS).forEach(function (f) {
      var s = sel[f], line = el('span'); line.style.cssText = 'display:block;overflow-wrap:anywhere';
      var keys = s.mode === 'einzel' ? Object.keys(s.set) : [];
      if (!keys.length) { line.textContent = s.mode === 'keine' ? 'Keine ' + FACETS[f].label : FACETS[f].all; sm.appendChild(line); return; }
      line.appendChild(document.createTextNode(FACETS[f].label + ': '));
      var names = keys.map(function (k) { return [k, f === 'lehrer' ? (tName[k] || k) : k]; }).sort(function (a, b) { return collator.compare(a[1], b[1]); });
      names.slice(0, 12).forEach(function (n) {
        var c = el('span', 'selchip'); c.appendChild(document.createTextNode(n[1]));
        var x = el('button', null, '×'); x.type = 'button'; x.setAttribute('aria-label', n[1] + ' entfernen');
        x.addEventListener('click', function () { removeSel(f, n[0]); });
        c.appendChild(x); line.appendChild(c);
      });
      if (names.length > 12) line.appendChild(document.createTextNode(' und ' + (names.length - 12) + ' weitere'));
      sm.appendChild(line);
    });
  }

  function refreshMonths() {
    var forM = DATA.filter(function (d) { return baseMatch(d, 'monat'); });
    var keys = uniq(forM.map(monthKey));
    var s = $('monat'), keep = s.value; s.innerHTML = '';
    var o = el('option', null, 'Alle Monate'); o.value = ''; s.appendChild(o);
    keys.forEach(function (k) { var x = el('option', null, monthLabel(k)); x.value = k; s.appendChild(x); });
    if (keys.indexOf(keep) >= 0) s.value = keep;
  }

  function shiftMonth(k, delta) { var y = +k.slice(0, 4), m = +k.slice(5, 7) - 1 + delta; y += Math.floor(m / 12); m = ((m % 12) + 12) % 12; return y + '-' + pad(m + 1); }
  function renderCalendar(rows) {
    var box = $('cal'); box.innerHTML = '';
    var y = +calMonth.slice(0, 4), m = +calMonth.slice(5, 7) - 1;
    var head = el('div', 'calhead');
    var prev = el('button', 'chip', '‹ ' + MON[(m + 11) % 12]); prev.type = 'button';
    var next = el('button', 'chip', MON[(m + 1) % 12] + ' ›'); next.type = 'button';
    prev.addEventListener('click', function () { calMonth = shiftMonth(calMonth, -1); selDay = ''; render(); });
    next.addEventListener('click', function () { calMonth = shiftMonth(calMonth, 1); selDay = ''; render(); });
    head.appendChild(prev); head.appendChild(el('strong', 'calmonth', MONATE[m] + ' ' + y)); head.appendChild(next);
    box.appendChild(head);
    var grid = el('div', 'calgrid');
    ['Mo', 'Di', 'Mi', 'Do', 'Fr', 'Sa', 'So'].forEach(function (d) { grid.appendChild(el('div', 'calwd', d)); });
    var first = new Date(y, m, 1), lead = (first.getDay() + 6) % 7, days = new Date(y, m + 1, 0).getDate();
    var perDay = {};
    rows.forEach(function (d) {
      for (var i = 1; i <= days; i++) { var iso = y + '-' + pad(m + 1) + '-' + pad(i); if (d.s <= iso && iso <= d.e) perDay[iso] = (perDay[iso] || 0) + 1; }
    });
    for (var i = 0; i < lead; i++) grid.appendChild(el('div', 'calcell empty'));
    for (var day = 1; day <= days; day++) {
      (function (day) {
        var iso = y + '-' + pad(m + 1) + '-' + pad(day), n = perDay[iso] || 0;
        var c = el(n ? 'button' : 'div', 'calcell' + (n ? ' has' : '') + (iso === selDay ? ' sel' : '') + (iso === heuteIso ? ' today' : ''));
        c.appendChild(el('span', 'caln', String(day)));
        if (n) { c.appendChild(el('span', 'calc', String(n))); c.type = 'button'; c.setAttribute('aria-label', day + '. ' + MONATE[m] + ', ' + n + ' Termine'); c.addEventListener('click', function () { selDay = selDay === iso ? '' : iso; render(); }); }
        grid.appendChild(c);
      })(day);
    }
    box.appendChild(grid);
  }

  DATA.forEach(function (d, i) { d._i = i; });
  var allRows = [];
  function gotoCard(d) {
    var idx = allRows.indexOf(d);
    if (view === 'liste' && idx >= shown) { shown = idx + 1; render(); }
    var c = document.getElementById('t-' + d._i);
    if (c) { c.scrollIntoView({ behavior: 'smooth', block: 'center' }); c.classList.add('flash'); setTimeout(function () { c.classList.remove('flash'); }, 1800); }
  }
  function renderAside(rows) {
    var box = $('aside'), keepA = box.scrollTop; box.innerHTML = '';
    box.appendChild(el('p', 'aeyebrow', 'Deine Auswahl auf einen Blick'));
    box.appendChild(el('h2', 'atitle', 'Terminübersicht'));
    box.appendChild(el('p', 'asub', 'Dieselben Suchergebnisse, kompakt nach Jahr und Monat.'));
    box.appendChild(el('p', 'acount', rows.length + ' Termine'));
    var body = el('div', 'abody'), y = '', m = '';
    rows.forEach(function (d) {
      var yy = d.s.slice(0, 4), mm = d.s.slice(0, 7);
      if (yy !== y) { y = yy; m = ''; body.appendChild(el('div', 'ayear', yy)); }
      if (mm !== m) { m = mm; body.appendChild(el('div', 'amonth', MONATE[+mm.slice(5, 7) - 1])); }
      var a = el('a', 'aitem'); a.href = '#t-' + d._i;
      var a1 = d.s.split('-'), a2 = d.e.split('-');
      var dt = +a1[2] + '.' + (+a1[1]) + '.' + (d.s === d.e ? '' : '–' + (+a2[2]) + '.' + (+a2[1]) + '.');
      var ort = [d.ci, d.co].filter(Boolean).join(', ') || d.t;
      var who = (d.te || []).slice(0, 3).join(' & ') + ((d.te || []).length > 3 ? ' u. a.' : '');
      if (who) { var wn = el('span', null, who); wn.style.cssText = 'display:block;font-weight:700;text-decoration:none;margin-bottom:1px'; a.appendChild(wn); }
      var dl = el('span', null, dt + ' | ' + ort); a.appendChild(dl);
      if (d.st === 'u' || d.st === 'a') a.appendChild(el('small', null, d.st === 'u' ? 'unbestätigt' : 'angekündigt'));
      a.addEventListener('click', function (e) { e.preventDefault(); gotoCard(d); });
      body.appendChild(a);
    });
    if (!rows.length) body.appendChild(el('p', 'asub', 'Keine Termine in der Auswahl.'));
    box.appendChild(body); box.scrollTop = keepA;
  }

  function render() {
    refreshMonths();
    renderFacet();
    renderSummary();
    Object.keys(FACETS).forEach(renderSlots);
    var rows = DATA.filter(function (d) { return baseMatch(d); });
    allRows = rows; renderAside(rows);
    var inCal = view === 'kalender';
    $('cal').hidden = !inCal;
    if (inCal) {
      renderCalendar(rows);
      var ms = calMonth + '-01', me = calMonth + '-31';
      rows = rows.filter(function (d) { return selDay ? (d.s <= selDay && selDay <= d.e) : (d.s <= me && d.e >= ms); });
    }
    $('count').innerHTML = inCal
      ? '<strong>' + rows.length + '</strong> Termine ' + (selDay ? 'am ' + +selDay.slice(8) + '. ' + MONATE[+selDay.slice(5, 7) - 1] : 'im ' + MONATE[+calMonth.slice(5, 7) - 1]) + (selDay ? ' <button type="button" class="chip" id="alltag">ganzen Monat zeigen</button>' : '')
      : '<strong>' + rows.length + '</strong> Termine';
    if (inCal && selDay) { var bt = $('alltag'); if (bt) bt.addEventListener('click', function () { selDay = ''; render(); }); }
    var qr = $('qres'); qr.textContent = '';
    if (qApplied) { qr.appendChild(el('strong', null, String(rows.length))); qr.appendChild(document.createTextNode(' Termine für „' + qApplied + '“')); }
    var list = $('list'); list.innerHTML = '';
    if (!rows.length) { list.appendChild(el('div', 'empty', 'Nichts gefunden. Probiere weniger Filter oder einen anderen Suchbegriff.')); return; }
    var frag = document.createDocumentFragment(), last = '';
    rows.slice(0, shown).forEach(function (d) {
      var k = monthKey(d);
      if (!inCal && k !== last) { frag.appendChild(el('h2', 'month', monthLabel(k))); last = k; }
      var c = el('article', 'card'); c.id = 't-' + d._i;
      var s = STATUS[d.st] || STATUS.u;
      var top = el('div', 'top');
      top.appendChild(el('span', 'date', dateText(d)));
      var cl = (CATS.filter(function (x) { return x[0] === d.c; })[0] || [])[1];
      if (d.c !== 'workshop' && cl) top.appendChild(el('span', 'badge', cl));
      if (d.dr) top.appendChild(el('span', 'badge kenn', 'Double / Open Role'));
      if (d.qu) top.appendChild(el('span', 'badge kenn', 'Queer'));
      c.appendChild(top);
      c.appendChild(el('div', 'name', d.t));
      var where = [d.ci, d.co].filter(Boolean).join(', ');
      if (d.r && d.r !== 'Ausland' && d.r !== 'Europa' && d.co === 'Deutschland') where += ' (' + d.r + ')';
      if (where || d.l) c.appendChild(el('div', 'where', [where, d.l].filter(Boolean).join(' · ')));
      if (d.te && d.te.length) c.appendChild(el('div', 'meta', 'Lehrende: ' + d.te.join(' · ')));
      if (d.x) c.appendChild(el('div', 'meta', 'Abgesagt'));
      // Die Einordnung steht im Vordergrund; der Status ist nur eine kleine Lesehilfe dahinter
      if (d.h) c.appendChild(el('div', 'einordnung', d.h));
      if (d.st === 'a') c.appendChild(el('div', 'hinweis-ank', TEXT_ANK));
      if (d.w && d.ws) c.appendChild(el('div', 'meta', 'Die weitere Quelle sagt: ' + d.ws));
      var m = el('div', 'meta');
      var beleg = d.b || d.u;
      function link(txt, url) { var a = el('a', null, txt); a.href = url; a.target = '_blank'; a.rel = 'noopener noreferrer'; m.appendChild(a); }
      if (beleg) link('Quelle', beleg);
      if (d.w) link('Weitere Quelle', d.w);
      if (d.u && d.u !== beleg && d.u !== d.w) link('Veranstaltungsseite', d.u);
      m.appendChild(el('span', 'lesehilfe ' + s[1], s[0]));
      c.appendChild(m);
      frag.appendChild(c);
    });
    list.appendChild(frag);
    if (rows.length > shown) {
      var b = el('button', 'more', 'Mehr anzeigen (' + (rows.length - shown) + ' weitere)'); b.type = 'button';
      b.addEventListener('click', function () { shown += PAGE; render(); });
      list.appendChild(b);
    }
  }

  var tabs = $('tabs');
  CATS.forEach(function (c) {
    var n = DATA.filter(function (d) { return catOk(d, c[0]) && d.e >= heuteIso; }).length;
    if (c[0] && !n) return;
    var b = el('button', 'chip', c[1] + ' (' + n + ')'); b.type = 'button'; b.setAttribute('aria-pressed', c[0] === '' ? 'true' : 'false');
    b.addEventListener('click', function () {
      cat = c[0]; shown = PAGE;
      [].forEach.call(tabs.children, function (x) { x.setAttribute('aria-pressed', x === b ? 'true' : 'false'); });
      render();
    });
    tabs.appendChild(b);
  });
  Object.keys(FACETS).forEach(function (f) {
    var b = el('button', 'chip big', FACETS[f].label); b.type = 'button'; b.dataset.f = f;
    b.addEventListener('click', function () {
      facet = f; facetSearch = '';
      renderFacet();
    });
    $('facetbtns').appendChild(b);
  });
  ['q', 'monat', 'kommend'].forEach(function (id) {
    $(id).addEventListener('input', function () { shown = PAGE; selDay = ''; if (id === 'monat' && $('monat').value) calMonth = $('monat').value; if (id === 'q' && !$('q').value.trim()) qApplied = ''; render(); });
  });
  $('facettoggle').addEventListener('click', function () {
    var w = $('facetwrap'), open = w.hidden;
    w.hidden = !open; this.setAttribute('aria-expanded', open ? 'true' : 'false');
    this.textContent = 'Genauer auswählen: Lehrende, Länder, Bundesländer ' + (open ? '▴' : '▾');
    if (open) renderFacet();
  });
  // Am Handy ist die Auswahlliste zunächst eingeklappt
  if (window.matchMedia && window.matchMedia('(max-width: 640px)').matches) {
    $('facetwrap').hidden = true; $('facettoggle').setAttribute('aria-expanded', 'false');
    $('facettoggle').textContent = 'Genauer auswählen: Lehrende, Länder, Bundesländer ▾';
  }
  function toResults() { var t = $('count'); if (t && t.scrollIntoView) t.scrollIntoView({ behavior: 'smooth', block: 'start' }); }
  function applyQ() { qApplied = $('q').value.trim(); shown = PAGE; selDay = ''; render(); toResults(); }
  $('qgo').addEventListener('click', applyQ);
  $('q').addEventListener('keydown', function (e) { if (e.key === 'Enter') { e.preventDefault(); applyQ(); } });
  ['liste', 'kalender'].forEach(function (v) {
    $('v-' + v).addEventListener('click', function () {
      view = v; shown = PAGE; selDay = '';
      $('v-liste').setAttribute('aria-pressed', v === 'liste' ? 'true' : 'false');
      $('v-kalender').setAttribute('aria-pressed', v === 'kalender' ? 'true' : 'false');
      render();
    });
  });
  $('reset').addEventListener('click', function () {
    ['q', 'monat'].forEach(function (id) { $(id).value = ''; });
    sel = { land: { mode: 'einzel', set: {} }, bl: { mode: 'einzel', set: {} }, lehrer: { mode: 'einzel', set: {} } };
    qApplied = ''; facetSearch = ''; shown = PAGE; selDay = '';
    slots = { lehrer: [], land: [], bl: [] }; facetQ = { lehrer: '', land: '', bl: '' };
    render();
  });
  // "+ weiteres …": öffnet ein neues leeres Feld im selben Bereich (oder springt in das schon vorhandene leere)
  Object.keys(FACETS).forEach(function (f) {
    var add = $('add-' + f); add.textContent = SLOTLAB[f];
    add.addEventListener('click', function () {
      if (!slots[f].some(function (x) { return !x.key; })) slots[f].push({ key: null, text: '' });
      renderSlots(f);
      var idx = -1; slots[f].forEach(function (x, i) { if (!x.key && idx < 0) idx = i; });
      var ins = $('slots-' + f).querySelectorAll('input'); if (ins[idx]) ins[idx].focus();
    });
  });
  // Direktlink von der Lehrerliste: ?lehrer=Name
  try {
    var p = new URLSearchParams(location.search).get('lehrer');
    if (p) { var k = nn(p); sel.lehrer = { mode: 'einzel', set: {} }; sel.lehrer.set[k] = 1; facet = 'lehrer'; $('kommend').checked = false; }
  } catch (e) { }
  render();
})();
