const https = require('https');

const API_KEY = 'AIzaSyAsgkKWXr-L3fDHQODxioVssvIGL9SQePk';
const PROJECT_ID = 'makole-85f32';

function toVal(val) {
  if (val === null || val === undefined) return { nullValue: null };
  if (typeof val === 'boolean') return { booleanValue: val };
  if (typeof val === 'number') return Number.isInteger(val) ? { integerValue: val.toString() } : { doubleValue: val };
  if (typeof val === 'string') return { stringValue: val };
  if (Array.isArray(val)) return { arrayValue: { values: val.map(toVal) } };
  if (typeof val === 'object') {
    const f = {};
    for (const k in val) if (Object.prototype.hasOwnProperty.call(val, k) && val[k] !== undefined) f[k] = toVal(val[k]);
    return { mapValue: { fields: f } };
  }
  return { stringValue: String(val) };
}
function fromVal(val) {
  if (!val) return null;
  if ('nullValue' in val) return null;
  if ('booleanValue' in val) return val.booleanValue;
  if ('integerValue' in val) return parseInt(val.integerValue, 10);
  if ('doubleValue' in val) return parseFloat(val.doubleValue);
  if ('stringValue' in val) return val.stringValue;
  if ('arrayValue' in val) return (val.arrayValue.values || []).map(fromVal);
  if ('mapValue' in val) { const r = {}; for (const k in (val.mapValue.fields || {})) r[k] = fromVal(val.mapValue.fields[k]); return r; }
  return null;
}
function getDoc(col, id) {
  return new Promise((resolve, reject) => {
    const url = `https://firestore.googleapis.com/v1/projects/${PROJECT_ID}/databases/(default)/documents/${encodeURIComponent(col)}/${encodeURIComponent(id)}?key=${API_KEY}`;
    https.get(url, res => {
      let d = ''; res.on('data', c => d += c); res.on('end', () => {
        if (res.statusCode === 404) return resolve(null);
        if (res.statusCode !== 200) return reject(new Error(`GET ${col}/${id} HTTP ${res.statusCode}: ${d}`));
        const j = JSON.parse(d), out = {};
        for (const k in (j.fields || {})) out[k] = fromVal(j.fields[k]);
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
    const u = new URL(url);
    const keys = (fieldPaths && fieldPaths.length) ? fieldPaths : Object.keys(payload);
    const bodyFields = {};
    for (const k of keys) if (payload[k] !== undefined) bodyFields[k] = toVal(payload[k]);
    const bodyStr = JSON.stringify({ fields: bodyFields });
    const req = https.request({
      hostname: u.hostname, port: 443, path: u.pathname + u.search, method: 'PATCH',
      headers: { 'Content-Type': 'application/json', 'Content-Length': Buffer.byteLength(bodyStr) }
    }, res => {
      let d = ''; res.on('data', c => d += c); res.on('end', () => {
        if (res.statusCode !== 200) return reject(new Error(`PATCH ${col}/${id} HTTP ${res.statusCode}: ${d}`));
        resolve(JSON.parse(d));
      });
    });
    req.on('error', reject); req.write(bodyStr); req.end();
  });
}
function normName(s) {
  return String(s || '').toLowerCase().trim()
    .replace(/ł/g, 'l').replace(/ą/g, 'a').replace(/ę/g, 'e')
    .replace(/ś/g, 's').replace(/ć/g, 'c').replace(/ż/g, 'z')
    .replace(/ź/g, 'z').replace(/ń/g, 'n').replace(/ó/g, 'o');
}

async function run() {
  // 1. Zapisz dzisiejszą obecność z soboty 5 grudnia 17:00 (M11_05_1700)
  const sat5Payload = {
    dzien: 5,
    miesiacIdx: 11,
    rok: 2026,
    docKey: 'Grudzień_2026',
    godzina: '17:00',
    dataTekst: '5 grudnia (sobota)',
    rodzajLiturgii: 'msza_niedziela',
    punktyLiturgii: 3,
    recznieUstawionePunkty: false,
    nazwaLiturgii: 'Msza w niedzielę (sobota 17:00)',
    maRozaniec: false,
    zapisano: new Date().toISOString(),
    zapisanoPrzez: 'Maciej Erich',
    ministranci: [
      {
        nazwisko: 'Michał Danielczok',
        normName: 'michał danielczok',
        grupa: 'IV GRUPA (ŻÓŁTA)',
        stopien: 'Animator',
        stopienRanga: 5,
        funkcja: null,
        strona: null,
        typ: 'DOMYSLNY',
        zastepuje: null,
        status: 'OBECNY',
        domyslnyStatus: 'OBECNY',
        obecnyPkt: 3,
        opisGieldy: '',
        punkty: 3,
        poprzedniePunktyZTejMszy: 3
      },
      {
        nazwisko: 'Maciej Erich',
        normName: 'maciej erich',
        grupa: 'II GRUPA (POMARAŃCZOWA)',
        stopien: 'Animator',
        stopienRanga: 5,
        funkcja: null,
        strona: null,
        typ: 'DOMYSLNY',
        zastepuje: null,
        status: 'OBECNY',
        domyslnyStatus: 'OBECNY',
        obecnyPkt: 3,
        opisGieldy: 'Zamiana z: Emil Czech',
        punkty: 3,
        poprzedniePunktyZTejMszy: 3
      },
      {
        nazwisko: 'Bartosz Rozik',
        normName: 'bartosz rozik',
        grupa: 'IV GRUPA (ŻÓŁTA)',
        stopien: 'Młodszy ministrant',
        stopienRanga: 2,
        funkcja: null,
        strona: null,
        typ: 'DOMYSLNY',
        zastepuje: null,
        status: 'NIEOBECNY',
        domyslnyStatus: 'OBECNY',
        obecnyPkt: 3,
        opisGieldy: '',
        punkty: -5,
        poprzedniePunktyZTejMszy: -5
      },
      {
        nazwisko: 'Marcel Mazurkiewicz',
        normName: 'marcel mazurkiewicz',
        grupa: 'IV GRUPA (ŻÓŁTA)',
        stopien: 'Młodszy ministrant',
        stopienRanga: 2,
        funkcja: null,
        strona: null,
        typ: 'DOMYSLNY',
        zastepuje: null,
        status: 'NIEOBECNY',
        domyslnyStatus: 'OBECNY',
        obecnyPkt: 3,
        opisGieldy: '',
        punkty: -5,
        poprzedniePunktyZTejMszy: -5
      }
    ]
  };
  await patchDoc('obecnosc', 'M11_05_1700', sat5Payload, null);
  console.log('1. Zapisano obecnosc/M11_05_1700.');

  // 2. Wczytaj wszystkie obecnosci z grudnia 2026 (1..5 grudnia)
  const obIds = ['M11_01_1700', 'M11_02_1700', 'M11_03_1700', 'M11_04_1700', 'M11_05_1700'];
  const obDocs = [];
  for (const id of obIds) {
    const d = await getDoc('obecnosc', id);
    if (d) obDocs.push(d);
  }
  console.log('2. Wczytano dokumenty obecnosc:', obDocs.map(d => `d${d.dzien}@${d.godzina}(${d.ministranci.length})`).join(', '));

  // 3. Pobierz Grudzień_2026 i odtwórz wszystkie komórki z dni 1..5 oraz zamianę weekendową Maciej <-> Emil
  const dec = await getDoc('stan_grafiku', 'Grudzień_2026');
  const wiersze = dec.wiersze || [];

  // Wyczyść liturgie i wartosc dla dni 1..5 i odbuduj wiernie z obecnosc/M11_01..05
  for (const w of wiersze) {
    for (let d = 1; d <= 5; d++) {
      if (w.komorki && w.komorki[d - 1]) {
        w.komorki[d - 1].wartosc = null;
        delete w.komorki[d - 1].liturgie;
        delete w.komorki[d - 1].czyUsprawiedliwiony;
      }
    }
  }

  for (const ob of obDocs) {
    const colIdx = ob.dzien - 1;
    const gKey = ob.godzina;
    for (const m of (ob.ministranci || [])) {
      const w = wiersze.find(row => normName(row.nazwisko) === normName(m.nazwisko));
      if (!w || !w.komorki || !w.komorki[colIdx]) continue;
      const cell = w.komorki[colIdx];
      cell.liturgie = cell.liturgie || {};
      const pkt = typeof m.punkty === 'number' ? m.punkty : 0;
      cell.liturgie[gKey] = pkt;
      if (m.status === 'USPRAWIEDLIWIONY') cell.czyUsprawiedliwiony = true;
      let sumCell = 0;
      for (const k of Object.keys(cell.liturgie)) sumCell += cell.liturgie[k];
      cell.wartosc = sumCell;
    }
  }

  // Zaktualizuj kropki maDyzur dla zamiany weekendowej Maciej Erich (10:00 -> 17:00) <-> Emil Czech (17:00 -> 10:00)
  const wMac = wiersze.find(w => w.nazwisko === 'Maciej Erich');
  const wEmil = wiersze.find(w => w.nazwisko === 'Emil Czech');
  if (wMac && wMac.komorki) {
    wMac.komorki[4].maDyzur = true;  // Sobota 5 grudnia (17:00)
    wMac.komorki[5].maDyzur = false; // Niedziela 6 grudnia (oddana Emilowi)
  }
  if (wEmil && wEmil.komorki) {
    wEmil.komorki[4].maDyzur = false; // Sobota 5 grudnia (oddana Maciejowi)
    wEmil.komorki[5].maDyzur = true;  // Niedziela 6 grudnia (10:00)
  }

  const zamianyNiedziele = (dec.zamianyNiedziele || []).filter(z => z && z.id !== 'zn_6_maciej_emil_20261205');
  zamianyNiedziele.push({
    id: 'zn_6_maciej_emil_20261205',
    dzien: 6,
    rok: 2026,
    miesiacIdx: 11,
    wystawiajacy: 'Maciej Erich',
    godzinaOddawana: '10:00',
    godzinaWystawiajacego: '10:00',
    przejmujacy: 'Emil Czech',
    godzinaPrzejmujacego: '17:00',
    godzWzieta: '17:00',
    status: 'ZAAKCEPTOWANA',
    utworzono: Date.now()
  });

  // Przelicz sumy miesięczne
  for (const w of wiersze) {
    w.suma = (w.komorki || []).reduce((acc, c) => acc + (typeof c.wartosc === 'number' ? c.wartosc : 0), 0);
  }

  // Przelicz ranking i rankingMiesiac
  const activeW = wiersze.filter(w => {
    const n = (w.nazwisko || '').toLowerCase().trim();
    return n && n !== 'kościelny' && n !== 'koscielny' && !n.includes('pokojsk');
  });
  const rNowy = activeW.map(w => ({
    nazwisko: w.nazwisko,
    punkty: w.suma,
    suma: w.suma,
    grupa: w.grupa
  })).sort((a, b) => (b.punkty - a.punkty) || a.nazwisko.localeCompare(b.nazwisko, 'pl'));
  let poz = 1;
  rNowy.forEach((r, i) => {
    if (i > 0 && r.punkty < rNowy[i - 1].punkty) poz = i + 1;
    r.pozycja = poz;
    r.miejsce = poz;
  });

  // Przelicz rankingRok
  const rRok = JSON.parse(JSON.stringify(dec.rankingRok || []));
  rRok.forEach(r => {
    const wMatch = activeW.find(w => normName(w.nazwisko) === normName(r.nazwisko));
    const rmMatch = rNowy.find(rn => normName(rn.nazwisko) === normName(r.nazwisko));
    const mPts = wMatch ? wMatch.suma : 0;
    if (Array.isArray(r.punktyPoMiesiacach)) {
      let sumPrev = 0;
      let found = false;
      r.punktyPoMiesiacach.forEach(pm => {
        if (pm.miesiac === 'Grudzień' || pm.miesiacIdx === 11) {
          pm.punkty = mPts;
          if (rmMatch) pm.pozycja = rmMatch.pozycja;
          found = true;
        } else {
          sumPrev += (pm.punkty || 0);
        }
      });
      if (!found) {
        r.punktyPoMiesiacach.push({ miesiac: 'Grudzień', miesiacIdx: 11, rok: 2026, punkty: mPts, pozycja: rmMatch ? rmMatch.pozycja : 1 });
      }
      r.punkty = Math.round((sumPrev + mPts) * 10) / 10;
      r.suma = r.punkty;
    }
  });
  rRok.sort((a, b) => (b.punkty - a.punkty) || a.nazwisko.localeCompare(b.nazwisko, 'pl'));
  let pozR = 1;
  rRok.forEach((r, i) => {
    if (i > 0 && r.punkty < rRok[i - 1].punkty) pozR = i + 1;
    r.pozycja = pozR;
    r.miejsce = pozR;
  });

  // Przelicz rankingMinusyMiesiac i rankingMinusyRok
  const dniNazwy = ['niedziela', 'poniedziałek', 'wtorek', 'środa', 'czwartek', 'piątek', 'sobota'];
  const minMap = {};
  for (const w of activeW) {
    const wNorm = w.nazwisko.toLowerCase().trim();
    const mList = [];
    (w.komorki || []).forEach((k, idx) => {
      const dNum = idx + 1;
      const dowName = dniNazwy[new Date(2026, 11, dNum).getDay()];
      if (k && k.liturgie) {
        for (const gk in k.liturgie) {
          if (typeof k.liturgie[gk] === 'number' && k.liturgie[gk] < 0) {
            mList.push({ dzien: dNum, godzina: gk, miesiac: 'Grudzień', miesiacGen: 'grudnia', miesiacIdx: 11, rok: 2026, dzienTygodnia: dowName, punkty: k.liturgie[gk] });
          }
        }
      }
    });
    if (mList.length > 0) minMap[wNorm] = { nazwisko: w.nazwisko, grupa: w.grupa, mins: mList };
  }
  const rMM = Object.keys(minMap).map(k => ({
    nazwisko: minMap[k].nazwisko,
    normName: k,
    minusy: minMap[k].mins.reduce((a, x) => a + x.punkty, 0),
    szczegolyMinusow: minMap[k].mins,
    grupa: minMap[k].grupa,
    pozycja: 1
  })).sort((a, b) => a.minusy - b.minusy);
  let pMM = 1;
  rMM.forEach((m, i) => { if (i > 0 && m.minusy > rMM[i - 1].minusy) pMM = i + 1; m.pozycja = pMM; m.miejsce = pMM; });

  const rMR = JSON.parse(JSON.stringify(dec.rankingMinusyRok || []));
  for (const w of activeW) {
    const wNorm = w.nazwisko.toLowerCase().trim();
    let item = rMR.find(it => (it.normName || it.nazwisko || '').toLowerCase().trim() === wNorm);
    if (!item) {
      item = { nazwisko: w.nazwisko, normName: wNorm, minusy: 0, szczegolyMinusow: [], grupa: w.grupa, pozycja: 1 };
      rMR.push(item);
    }
    const older = (item.szczegolyMinusow || []).filter(sm => sm.miesiac !== 'Grudzień' && sm.miesiacIdx !== 11);
    const curM = minMap[wNorm] ? minMap[wNorm].mins : [];
    item.szczegolyMinusow = older.concat(curM);
    item.minusy = item.szczegolyMinusow.reduce((a, x) => a + (x.punkty || 0), 0);
  }
  rMR.sort((a, b) => a.minusy - b.minusy);
  let pMR = 1;
  rMR.forEach((m, i) => { if (i > 0 && m.minusy > rMR[i - 1].minusy) pMR = i + 1; m.pozycja = pMR; m.miejsce = pMR; });

  const updateObj = {
    wiersze,
    zamianyNiedziele,
    ranking: rNowy,
    rankingMiesiac: rNowy,
    rankingRok: rRok,
    rankingMinusyMiesiac: rMM,
    rankingMinusyRok: rMR,
    rankingMinusy: rMR,
    zaktualizowano: new Date().toISOString()
  };
  const fields = Object.keys(updateObj);

  for (const docId of ['Grudzień_2026', 'Grudzien_2026']) {
    await patchDoc('stan_grafiku', docId, updateObj, fields);
    console.log(`3. Zapisano stan_grafiku/${docId}.`);
  }

  console.log('\n=== PODSUMOWANIE GRUDNIA (1-5 GRUDNIA) ===');
  rNowy.forEach(r => console.log(`  #${r.pozycja} ${r.nazwisko.padEnd(22)} ${r.punkty} pkt`));
  console.log('\n=== TOP 5 RANKING ROCZNY ===');
  rRok.slice(0, 5).forEach(r => console.log(`  #${r.pozycja} ${r.nazwisko.padEnd(22)} ${r.punkty} pkt`));
  console.log('\nSUKCES!');
}

run().catch(e => { console.error('BLAD:', e); process.exit(1); });
