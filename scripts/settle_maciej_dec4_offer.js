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
function getDoc(id) {
  return new Promise((resolve, reject) => {
    const url = `https://firestore.googleapis.com/v1/projects/${PROJECT_ID}/databases/(default)/documents/stan_grafiku/${encodeURIComponent(id)}?key=${API_KEY}`;
    https.get(url, res => {
      let d = ''; res.on('data', c => d += c); res.on('end', () => {
        if (res.statusCode !== 200) return reject(new Error(`GET ${id} HTTP ${res.statusCode}: ${d}`));
        const j = JSON.parse(d), out = {};
        for (const k in (j.fields || {})) out[k] = fromVal(j.fields[k]);
        resolve(out);
      });
    }).on('error', reject);
  });
}
function patchDoc(id, payload, fieldPaths) {
  return new Promise((resolve, reject) => {
    const mask = fieldPaths.map(f => 'updateMask.fieldPaths=' + encodeURIComponent(f)).join('&');
    const url = `https://firestore.googleapis.com/v1/projects/${PROJECT_ID}/databases/(default)/documents/stan_grafiku/${encodeURIComponent(id)}?${mask}&key=${API_KEY}`;
    const u = new URL(url);
    const bodyFields = {};
    for (const k of fieldPaths) bodyFields[k] = toVal(payload[k]);
    const bodyStr = JSON.stringify({ fields: bodyFields });
    const req = https.request({
      hostname: u.hostname, port: 443, path: u.pathname + u.search, method: 'PATCH',
      headers: { 'Content-Type': 'application/json', 'Content-Length': Buffer.byteLength(bodyStr) }
    }, res => {
      let d = ''; res.on('data', c => d += c); res.on('end', () => {
        if (res.statusCode !== 200) return reject(new Error(`PATCH ${id} HTTP ${res.statusCode}: ${d}`));
        resolve(JSON.parse(d));
      });
    });
    req.on('error', reject); req.write(bodyStr); req.end();
  });
}

async function run() {
  for (const docId of ['Grudzień_2026', 'Grudzien_2026']) {
    const doc = await getDoc(docId);
    const gt = doc.gieldaTydzien || [];
    const wolne = doc.wolneZastepstwa || [];
    const zam = doc.zamianyZastepstwa || [];
    const wiersze = doc.wiersze || [];

    const offer = gt.find(o => o && o.id === 'gt_4_1796075133372');
    if (offer && offer.status === 'AKTYWNA') {
      offer.status = 'PRZEKSZTALCONA_NA_WOLNY';
    }

    const mac = wiersze.find(w => w && w.nazwisko === 'Maciej Erich');
    if (mac && mac.komorki && mac.komorki[3] && (mac.komorki[3].wartosc === null || mac.komorki[3].wartosc === undefined)) {
      mac.komorki[3].wartosc = 0;
      mac.komorki[3].czyUsprawiedliwiony = true;
    }

    const existsW = wolne.some(z => z && z.dzien === 4 && z.oddajacy === 'Maciej Erich' && z.status === 'OCZEKUJE');
    if (!existsW) {
      const nowaWolna = {
        id: 'z_auto_4_' + Date.now(),
        dzien: 4,
        oddajacy: 'Maciej Erich',
        godzina: (offer && offer.godzina) || '08:00',
        typ: 'Tydzień',
        status: 'OCZEKUJE',
        punkty: 4,
        utworzono: Date.now()
      };
      wolne.push(nowaWolna);
      zam.push(nowaWolna);
    }

    await patchDoc(docId, { gieldaTydzien: gt, wolneZastepstwa: wolne, zamianyZastepstwa: zam, wiersze }, ['gieldaTydzien', 'wolneZastepstwa', 'zamianyZastepstwa', 'wiersze']);
    console.log(`Zaktualizowano ${docId}: offer=${offer && offer.status}, maciej[4]=${JSON.stringify(mac && mac.komorki[3])}, wolne=${wolne.length}`);
  }
}
run().catch(e => { console.error(e); process.exit(1); });
