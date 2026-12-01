const https = require('https');

const API_KEY = 'AIzaSyAsgkKWXr-L3fDHQODxioVssvIGL9SQePk';
const PROJECT_ID = 'makole-85f32';

const SKROTY_DNI = ['Nd', 'Pn', 'Wt', 'Śr', 'Cz', 'Pt', 'Sb'];

const PROFIL_STOPIEN_BAZA = {
  'maks erich': { stopien: 'Animator', ranga: 5 },
  'mateusz pierścieński': { stopien: 'Starszy ministrant', ranga: 3 },
  'wiktor kowalski': { stopien: 'Starszy ministrant', ranga: 3 },
  'jan radliński': { stopien: 'Młodszy ministrant', ranga: 2 },
  'maciej erich': { stopien: 'Animator', ranga: 5 },
  'mikołaj erich': { stopien: 'Lektor', ranga: 4 },
  'ksawery skrzypek': { stopien: 'Starszy ministrant', ranga: 3 },
  'rafał danielczok': { stopien: 'Młodszy ministrant', ranga: 2 },
  'michał kupiec': { stopien: 'Animator', ranga: 5 },
  'paweł głaz': { stopien: 'Starszy ministrant', ranga: 3 },
  'jakub brytner': { stopien: 'Młodszy ministrant', ranga: 2 },
  'franek kik': { stopien: 'Kandydat', ranga: 1 },
  'michał danielczok': { stopien: 'Animator', ranga: 5 },
  'emil czech': { stopien: 'Lektor', ranga: 4 },
  'bartosz rozik': { stopien: 'Młodszy ministrant', ranga: 2 },
  'marcel mazurkiewicz': { stopien: 'Młodszy ministrant', ranga: 2 }
};

function toFirestoreValue(val) {
  if (val === null || val === undefined) return { nullValue: null };
  if (typeof val === 'boolean') return { booleanValue: val };
  if (typeof val === 'number') {
    if (Number.isInteger(val)) return { integerValue: val.toString() };
    return { doubleValue: val };
  }
  if (typeof val === 'string') return { stringValue: val };
  if (Array.isArray(val)) return { arrayValue: { values: val.map(toFirestoreValue) } };
  if (typeof val === 'object') {
    const fields = {};
    for (const k in val) {
      if (Object.prototype.hasOwnProperty.call(val, k) && val[k] !== undefined) {
        fields[k] = toFirestoreValue(val[k]);
      }
    }
    return { mapValue: { fields } };
  }
  return { stringValue: String(val) };
}

function fromFirestoreValue(val) {
  if (!val) return null;
  if ('nullValue' in val) return null;
  if ('booleanValue' in val) return val.booleanValue;
  if ('integerValue' in val) return parseInt(val.integerValue, 10);
  if ('doubleValue' in val) return parseFloat(val.doubleValue);
  if ('stringValue' in val) return val.stringValue;
  if ('arrayValue' in val) return (val.arrayValue.values || []).map(fromFirestoreValue);
  if ('mapValue' in val) {
    const res = {};
    const fields = val.mapValue.fields || {};
    for (const k in fields) res[k] = fromFirestoreValue(fields[k]);
    return res;
  }
  return null;
}

function getDoc(col, id) {
  return new Promise((resolve, reject) => {
    const url = `https://firestore.googleapis.com/v1/projects/${PROJECT_ID}/databases/(default)/documents/${encodeURIComponent(col)}/${encodeURIComponent(id)}?key=${API_KEY}`;
    https.get(url, (res) => {
      let data = '';
      res.on('data', c => data += c);
      res.on('end', () => {
        if (res.statusCode !== 200) return reject(new Error(`GET ${col}/${id} -> HTTP ${res.statusCode}: ${data}`));
        const json = JSON.parse(data);
        const out = {};
        for (const k in (json.fields || {})) out[k] = fromFirestoreValue(json.fields[k]);
        resolve(out);
      });
    }).on('error', reject);
  });
}

function patchDoc(col, id, payload, fieldPaths) {
  return new Promise((resolve, reject) => {
    const mask = (fieldPaths && fieldPaths.length)
      ? fieldPaths.map(f => 'updateMask.fieldPaths=' + encodeURIComponent(f)).join('&') + '&'
      : '';
    const url = `https://firestore.googleapis.com/v1/projects/${PROJECT_ID}/databases/(default)/documents/${encodeURIComponent(col)}/${encodeURIComponent(id)}?${mask}key=${API_KEY}`;
    const parsed = new URL(url);
    const bodyFields = {};
    const keys = (fieldPaths && fieldPaths.length) ? fieldPaths : Object.keys(payload);
    for (const k of keys) {
      if (Object.prototype.hasOwnProperty.call(payload, k) && payload[k] !== undefined) {
        bodyFields[k] = toFirestoreValue(payload[k]);
      }
    }
    const bodyStr = JSON.stringify({ fields: bodyFields });

    const req = https.request({
      hostname: parsed.hostname,
      port: 443,
      path: parsed.pathname + parsed.search,
      method: 'PATCH',
      headers: {
        'Content-Type': 'application/json',
        'Content-Length': Buffer.byteLength(bodyStr)
      }
    }, (res) => {
      let d = '';
      res.on('data', c => d += c);
      res.on('end', () => {
        if (res.statusCode !== 200) return reject(new Error(`PATCH ${col}/${id} -> HTTP ${res.statusCode}: ${d}`));
        resolve(JSON.parse(d));
      });
    });
    req.on('error', reject);
    req.write(bodyStr);
    req.end();
  });
}

function normName(s) {
  return String(s || '').toLowerCase().trim()
    .replace(/ł/g, 'l').replace(/ą/g, 'a').replace(/ę/g, 'e')
    .replace(/ś/g, 's').replace(/ć/g, 'c').replace(/ż/g, 'z')
    .replace(/ź/g, 'z').replace(/ń/g, 'n').replace(/ó/g, 'o');
}

function findStaleEntry(staleDni, nazwisko) {
  const n = normName(nazwisko);
  for (const k in staleDni) {
    if (Object.prototype.hasOwnProperty.call(staleDni, k) && normName(k) === n) {
      return staleDni[k];
    }
  }
  return null;
}

async function run() {
  console.log('1. Pobieranie Październik_2026, Listopad_2026, Grudzień_2026, konfiguracja/stale_dni...');
  const oct = await getDoc('stan_grafiku', 'Październik_2026');
  const nov = await getDoc('stan_grafiku', 'Listopad_2026');
  const decOld = await getDoc('stan_grafiku', 'Grudzień_2026');
  const staleDni = await getDoc('konfiguracja', 'stale_dni');

  // 2. Finalny ranking Listopada z aktualnych wierszy Listopad_2026
  const novActive = (nov.wiersze || []).filter(w => {
    const n = (w.nazwisko || '').toLowerCase().trim();
    return n && n !== 'kościelny' && n !== 'koscielny' && !n.includes('pokojsk') && !n.includes('proboszcz');
  });

  const novRankSorted = novActive.map(w => ({
    nazwisko: w.nazwisko,
    normName: w.nazwisko.toLowerCase().trim(),
    punkty: typeof w.suma === 'number' ? w.suma : 0,
    suma: typeof w.suma === 'number' ? w.suma : 0,
    grupa: w.grupa || ''
  })).sort((a, b) => (b.punkty - a.punkty) || a.nazwisko.localeCompare(b.nazwisko, 'pl'));

  let posNov = 1;
  novRankSorted.forEach((r, idx) => {
    if (idx > 0 && r.punkty < novRankSorted[idx - 1].punkty) posNov = idx + 1;
    r.pozycja = posNov;
    r.miejsce = posNov;
  });

  // 3. Dokładny skumulowany rankingRok po 11 miesiącach (Styczeń - Listopad 2026)
  const rankingRok11 = novActive.map(w => {
    const nk = normName(w.nazwisko);
    const octRR = (oct.rankingRok || []).find(r => normName(r.nazwisko) === nk);
    const novRItem = novRankSorted.find(r => normName(r.nazwisko) === nk);
    const pmHist = (octRR && Array.isArray(octRR.punktyPoMiesiacach))
      ? JSON.parse(JSON.stringify(octRR.punktyPoMiesiacach)).filter(pm => pm.miesiac !== 'Listopad' && pm.miesiacIdx !== 10)
      : [];

    const novPts = typeof w.suma === 'number' ? w.suma : 0;
    pmHist.push({
      miesiac: 'Listopad',
      miesiacIdx: 10,
      rok: 2026,
      punkty: novPts,
      pozycja: novRItem ? novRItem.pozycja : 1
    });

    const total11 = Math.round(pmHist.reduce((acc, p) => acc + (typeof p.punkty === 'number' ? p.punkty : 0), 0) * 10) / 10;
    return {
      nazwisko: w.nazwisko,
      normName: w.nazwisko.toLowerCase().trim(),
      grupa: w.grupa || '',
      punkty: total11,
      suma: total11,
      punktyPoMiesiacach: pmHist
    };
  }).sort((a, b) => (b.punkty - a.punkty) || a.nazwisko.localeCompare(b.nazwisko, 'pl'));

  let posRok = 1;
  rankingRok11.forEach((r, idx) => {
    if (idx > 0 && r.punkty < rankingRok11[idx - 1].punkty) posRok = idx + 1;
    r.pozycja = posRok;
    r.miejsce = posRok;
  });

  console.log('\n=== PRZELICZONY RANKING ROCZNY (STY-LIS 2026) ===');
  rankingRok11.forEach(r => console.log(`  #${r.pozycja} ${r.nazwisko.padEnd(22)} ${r.punkty} pkt (${r.grupa})`));

  // 4. Pełna mapa rankingiMiesiecy (Styczeń - Listopad)
  const rankingiMiesiecy = Object.assign({}, nov.rankingiMiesiecy || {});
  rankingiMiesiecy['Listopad'] = novRankSorted.map(r => ({
    nazwisko: r.nazwisko,
    normName: r.normName,
    punkty: r.punkty,
    pozycja: r.pozycja
  }));

  // 5. Zaktualizuj Listopad_2026 (uzupełnij zaległy rankingRok i rankingiMiesiecy)
  console.log('\n2. Aktualizacja Listopad_2026 (rankingRok, rankingiMiesiecy)...');
  await patchDoc('stan_grafiku', 'Listopad_2026', {
    rankingRok: rankingRok11,
    rankingiMiesiecy: rankingiMiesiecy
  }, ['rankingRok', 'rankingiMiesiecy']);
  console.log('   Listopad_2026 zaktualizowany.');

  // 6. Zbuduj świeże wiersze na Grudzień 2026 z aktualnymi grupami, stopniami i stałymi dniami!
  const dniNaglowekDec = [];
  for (let d = 1; d <= 31; d++) {
    const dt = new Date(2026, 11, d);
    const dow = dt.getDay();
    const isSw = (d === 25 || d === 26);
    dniNaglowekDec.push({
      dzien: d,
      skrotDnia: SKROTY_DNI[dow],
      czySobota: dow === 6,
      czyNiedziela: dow === 0,
      czySwieto: isSw,
      nazwaSwieta: d === 25 ? 'Uroczystość Narodzenia Pańskiego (Boże Narodzenie)' : (d === 26 ? 'Święto św. Szczepana' : null),
      punktyZaObecnosc: isSw ? 5 : ((dow === 0 || dow === 6) ? 3 : 5)
    });
  }

  let lp = 1;
  const decWiersze = novActive.map(w => {
    const cfg = findStaleEntry(staleDni, w.nazwisko);
    const stalyDzien = (cfg && cfg.stalyDzien > 0)
      ? cfg.stalyDzien
      : ((w.stalyDzienTygodnia !== undefined && w.stalyDzienTygodnia !== null) ? w.stalyDzienTygodnia : -1);
    const ostatniaZmiana = (cfg && cfg.ostatniaZmiana) || w.ostatniaZmianaDnia || null;
    const prof = PROFIL_STOPIEN_BAZA[w.nazwisko.toLowerCase().trim()] || { stopien: w.stopien || 'Ministrant', ranga: w.stopienRanga || 2 };

    const komorki = [];
    for (let d = 1; d <= 31; d++) {
      const dow = new Date(2026, 11, d).getDay();
      const maDyzur = (dow === 0) || (d === 25) || (d === 26) || (dow >= 1 && dow <= 5 && dow === stalyDzien);
      komorki.push({
        maDyzur: maDyzur,
        wartosc: null
      });
    }

    return {
      lp: lp++,
      nazwisko: w.nazwisko,
      grupa: w.grupa,
      stopien: prof.stopien,
      stopienRanga: prof.ranga,
      stalyDzienTygodnia: stalyDzien,
      ostatniaZmianaDnia: ostatniaZmiana,
      komorki: komorki,
      suma: 0
    };
  });

  const decRankingZero = decWiersze.map(w => ({
    nazwisko: w.nazwisko,
    suma: 0,
    punkty: 0,
    miejsce: 1,
    pozycja: 1,
    grupa: w.grupa
  }));

  const minusyRokCopy = JSON.parse(JSON.stringify(nov.rankingMinusyRok || nov.rankingMinusy || []));
  // Upewnij się że grupa w minusyRok zgadza się z aktualnymi grupami (np. Mikołaj Erich -> II GRUPA)
  minusyRokCopy.forEach(m => {
    const wMatch = decWiersze.find(w => normName(w.nazwisko) === normName(m.nazwisko));
    if (wMatch) m.grupa = wMatch.grupa;
  });

  const decPayload = {
    nazwaMiesiaca: 'Grudzień',
    rok: 2026,
    miesiacIdx: 11,
    dniNaglowek: dniNaglowekDec,
    grupy: [
      { nazwa: 'I GRUPA (CZERWONA)', godzinaNiedziela: '08:30' },
      { nazwa: 'II GRUPA (POMARAŃCZOWA)', godzinaNiedziela: '10:00' },
      { nazwa: 'III GRUPA (ZIELONA)', godzinaNiedziela: '11:30' },
      { nazwa: 'IV GRUPA (ŻÓŁTA)', godzinaNiedziela: '17:00' }
    ],
    godzinyGrup: {
      'I GRUPA (CZERWONA)': '08:30',
      'II GRUPA (POMARAŃCZOWA)': '10:00',
      'III GRUPA (ZIELONA)': '11:30',
      'IV GRUPA (ŻÓŁTA)': '17:00'
    },
    wiersze: decWiersze,
    ranking: decRankingZero,
    rankingMiesiac: decRankingZero,
    rankingRok: rankingRok11,
    rankingMinusyMiesiac: [],
    rankingMinusyRok: minusyRokCopy,
    rankingMinusy: minusyRokCopy,
    rankingiMiesiecy: rankingiMiesiecy,
    harmonogramDni: decOld.harmonogramDni || {},
    gieldaTydzien: decOld.gieldaTydzien || [],
    gieldaNiedziele: decOld.gieldaNiedziele || [],
    wolneZastepstwa: decOld.wolneZastepstwa || [],
    zamianyZastepstwa: decOld.zamianyZastepstwa || [],
    zamianyNiedziele: decOld.zamianyNiedziele || [],
    liturgieDodatkowe: decOld.liturgieDodatkowe || [],
    historiaWpisow: decOld.historiaWpisow || [],
    zaktualizowano: new Date().toISOString()
  };

  const fieldsToPatch = Object.keys(decPayload);
  console.log('\n3. Zapisywanie Grudzień_2026 oraz Grudzien_2026...');
  await patchDoc('stan_grafiku', 'Grudzień_2026', decPayload, fieldsToPatch);
  await patchDoc('stan_grafiku', 'Grudzien_2026', decPayload, fieldsToPatch);

  // 7. Weryfikacja po zapisie
  console.log('\n=== WERYFIKACJA GRUDZIEŃ_2026 PO ZAPISIE ===');
  const vDec = await getDoc('stan_grafiku', 'Grudzień_2026');
  const mik = vDec.wiersze.find(w => w.nazwisko === 'Mikołaj Erich');
  const maks = vDec.wiersze.find(w => w.nazwisko === 'Maks Erich');
  const mat = vDec.wiersze.find(w => w.nazwisko === 'Mateusz Pierścieński');
  const macMin = vDec.rankingMinusyRok.find(m => m.nazwisko === 'Maciej Erich');
  console.log('Mikołaj Erich:', mik.grupa, '| staly:', mik.stalyDzienTygodnia, '| stopien:', mik.stopien);
  console.log('Maks Erich:', maks.grupa, '| staly:', maks.stalyDzienTygodnia, '| stopien:', maks.stopien);
  console.log('Mateusz Pierścieński:', mat.grupa, '| staly:', mat.stalyDzienTygodnia);
  console.log('TOP 3 rankingRok:', vDec.rankingRok.slice(0, 3).map(r => `#${r.pozycja} ${r.nazwisko}: ${r.punkty}`).join(' | '));
  console.log('Maciej minusyRok:', macMin && macMin.minusy, '| wpisy:', macMin && macMin.szczegolyMinusow.length);
  console.log('Zachowana gieldaTydzien:', (vDec.gieldaTydzien || []).length, '| harmonogramDni keys:', Object.keys(vDec.harmonogramDni || {}).length);
  console.log('rankingiMiesiecy keys:', Object.keys(vDec.rankingiMiesiecy || {}));
  console.log('\nSUKCES!');
}

run().catch(err => {
  console.error('BLAD:', err);
  process.exit(1);
});
