// [v1.73.43] /resumenes/{fecha} junta en UN documento las cotizaciones de todo el
// país. Firestore crea 2 entradas de índice por cada campo y por cada mapa, y un
// documento no puede pasar de 40,000. Con ~1,000 asesores cotizando en un día el
// documento llega al tope y, desde ahí, cada cotización que agrega un campo nuevo
// (primera del día de un asesor, una tienda en una hora nueva, un equipo nuevo en
// una tienda…) es rechazada y no impacta. Los campos de /resumenes no se usan en
// ninguna consulta, así que salen de los índices (firebase-indices/).
// Correr: node --test tests/*.test.js
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const os = require('os');
const path = require('path');
const vm = require('vm');
const { execFileSync } = require('child_process');

const RAIZ = path.join(__dirname, '..');
const APP = fs.readFileSync(path.join(RAIZ, 'app.js'), 'utf8');
const EX = JSON.parse(fs.readFileSync(path.join(RAIZ, 'firebase-indices', 'exenciones-resumenes.json'), 'utf8'));
function fnTope(nombre) {
  const m = new RegExp('\\n((async )?function ' + nombre + '\\s*\\()').exec(APP);
  if (!m) throw new Error('app.js no tiene function ' + nombre);
  const ini = m.index + 1;
  return APP.slice(ini, APP.indexOf('\n}', ini) + 2);
}
class Inc { constructor(n) { this.n = n; } }
function cargar() {
  const escrito = [];
  const ctx = { console, Date, String, Object, navigator: { onLine: true }, firestoreDB: {},
    firestoreFns: { increment: (n) => new Inc(n), serverTimestamp: () => 'TS', doc: (db, c, id) => ({ c, id }), setDoc: async (r, d) => { escrito.push(d); } } };
  vm.createContext(ctx);
  vm.runInContext(['_kResumen', '_resumenCambios', '_conteoAsesorCambios', 'usoLlave', 'usoDocumento', '_registrarErrorConteo'].map(fnTope).join('\n') + '\nvar _errConteoVistos = {};', ctx);
  return { ctx, escrito };
}
const COT = { fecha: '2026-12-12', horaLocal: 12, attuid: 'AB123C', nombre: 'N', tienda: 'PRM TDA X', region: 'BAJIO', equipoId: 'ip15', equipoNombre: 'iPhone 15',
  plan: 'Black', tipoOperacion: 'POSPAGO', conPortabilidad: true, conSeguro: true, conControl: true, conAccesorios: true, accesoriosSkus: ['S1'], accesoriosNombres: ['Funda'] };

test('todos los mapas que la app escribe en /resumenes están exentos de índice', async () => {
  const { ctx, escrito } = cargar();
  await ctx._registrarErrorConteo({ id: 'C1', fecha: '2026-12-12' }, { code: 'invalid-argument', message: 'x' });
  const docs = [ctx._resumenCambios(COT, 1), ctx._resumenCambios(Object.assign({}, COT, { tipoCotizacion: 'SERVICIO' }), 1),
    ctx._conteoAsesorCambios(COT, 1), ctx.usoDocumento('2026-12-12', { ini_servicio: 2 }, 'BAJIO', 'PRM TDA X').data, escrito[0]];
  const mapas = new Set();
  docs.forEach((d) => Object.keys(d).forEach((k) => { const v = d[k]; if (v && typeof v === 'object' && !(v instanceof Inc)) mapas.add(k); }));
  const faltan = [...mapas].filter((k) => !EX.campos.includes(k));
  assert.deepEqual(faltan, [], 'agrega estos campos a firebase-indices/exenciones-resumenes.json');
  assert.equal(EX.coleccion, 'resumenes');
});

test('ninguna consulta filtra /resumenes por esos campos (solo se lee por id)', () => {
  const cons = APP.split('\n').filter((l) => /collection\(firestoreDB, *'resumenes'\)/.test(l));
  cons.forEach((l) => assert.ok(!/where\('(?!.*documentId)/.test(l), l));
  assert.ok(/where\(firestoreFns\.documentId\(\), '>=', 'uso_'/.test(APP));
});

test('con las exenciones, un día de 1,650 asesores queda muy lejos del tope de 40,000', () => {
  const { ctx } = cargar();
  const doc = {};
  const merge = (o, u) => { for (const k of Object.keys(u)) { const v = u[k];
    if (v instanceof Inc) o[k] = (o[k] || 0) + v.n; else if (v && typeof v === 'object') merge(o[k] = o[k] || {}, v); else o[k] = v; } };
  for (let t = 0; t < 550; t++) for (let a = 0; a < 3; a++) for (let c = 0; c < 5; c++) {
    merge(doc, ctx._resumenCambios(Object.assign({}, COT, { tienda: 'PRM TDA ' + t, attuid: 'A' + t + '_' + a, horaLocal: 10 + ((t + c) % 11), equipoId: 'e' + ((t * 7 + c) % 60), plan: ['Plata', 'Oro', 'Black'][c % 3] }), 1));
  }
  const entradas = (o, exentos) => Object.keys(o).reduce((s, k) => {
    if (exentos && exentos.includes(k)) return s;
    const v = o[k]; return s + 2 + (v && typeof v === 'object' ? entradas(v) : 0);
  }, 0);
  const sin = entradas(doc), con = entradas(doc, EX.campos);
  assert.ok(sin > 40000, 'sin exenciones pasa el tope: ' + sin);
  assert.ok(con < 100, 'con exenciones: ' + con);
});

test('preparar.js conserva los índices que ya hay y agrega las exenciones', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'idx-'));
  for (const f of ['preparar.js', 'exenciones-resumenes.json']) fs.copyFileSync(path.join(RAIZ, 'firebase-indices', f), path.join(dir, f));
  const actuales = { indexes: [{ collectionGroup: 'cotizaciones', queryScope: 'COLLECTION', fields: [{ fieldPath: 'tienda', order: 'ASCENDING' }, { fieldPath: 'timestamp', order: 'DESCENDING' }] }],
    fieldOverrides: [{ collectionGroup: 'otra', fieldPath: 'x', indexes: [] }, { collectionGroup: 'resumenes', fieldPath: 'asesor', indexes: [{ order: 'ASCENDING', queryScope: 'COLLECTION' }] }] };
  fs.writeFileSync(path.join(dir, 'actuales.json'), 'i  firestore: listando\n' + JSON.stringify(actuales));
  execFileSync(process.execPath, [path.join(dir, 'preparar.js'), path.join(dir, 'actuales.json')], { stdio: 'pipe' });
  const out = JSON.parse(fs.readFileSync(path.join(dir, 'firestore.indexes.json'), 'utf8'));
  assert.deepEqual(out.indexes, actuales.indexes);
  assert.deepEqual(out.fieldOverrides[0], { collectionGroup: 'otra', fieldPath: 'x', indexes: [] });
  const res = out.fieldOverrides.filter((o) => o.collectionGroup === 'resumenes');
  assert.equal(res.length, EX.campos.length);
  assert.ok(res.every((o) => Array.isArray(o.indexes) && o.indexes.length === 0));
});
