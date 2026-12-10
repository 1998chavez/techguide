// [v1.73.38] Las cotizaciones son del usuario, no del dispositivo: se cuentan en la
// tienda de su registro (/empleados) y en su propio conteo (/resumenes/asesor_X), y
// "cotizaste hoy" y la racha salen de ahí en cualquier dispositivo.
// Correr: node --test tests/*.test.js
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const vm = require('vm');

const APP = fs.readFileSync(path.join(__dirname, '..', 'app.js'), 'utf8');
const plano = (x) => JSON.parse(JSON.stringify(x));
function fnTope(nombre) {
  const m = new RegExp('\\n((async )?function ' + nombre + '\\s*\\()').exec(APP);
  if (!m) throw new Error('app.js no tiene function ' + nombre);
  const ini = m.index + 1;
  return APP.slice(ini, APP.indexOf('\n}', ini) + 2);
}

// Firestore de mentiras con documentos por colección/id.
function firestore(docs) {
  const escrito = [];
  const timers = [];
  const fns = {
    doc: (db, col, id) => ({ col, id }),
    increment: (n) => ({ inc: n }),
    serverTimestamp: () => 'TS',
    runTransaction: async (db, fn) => fn({
      get: async (ref) => { const d = docs[ref.col + '/' + ref.id]; return { exists: () => !!d, data: () => d }; },
      set: (ref, data, opt) => escrito.push({ ref, data: plano(data), opt }),
      delete: (ref) => escrito.push({ ref, borrar: true }),
    }),
    getDoc: async (ref) => { const d = docs[ref.col + '/' + ref.id]; return { exists: () => !!d, data: () => d }; },
  };
  return { fns, escrito, timers };
}
function cargar(f, extra) {
  const ctx = Object.assign({ firestoreFns: f.fns, firestoreDB: {}, loadFirebase: async () => {}, console, Date, JSON, parseInt, String, Object, Promise,
    dashCache: {}, getColaCotizaciones: () => [], setColaCotizaciones: () => {}, setTimeout: (fn, ms) => f.timers.push({ fn, ms }) }, extra || {});
  vm.createContext(ctx);
  vm.runInContext('const _cotContadasHoy = {};\n' + ['_kResumen', '_docConteoAsesor', '_conteoAsesorCambios', '_cotConPerfilVigente', 'persistirCotizacion',
    '_resumenCambios', 'revertirCotizacionEncolada', 'leerMiConteo', 'cotizacionesHoyDelAsesor', 'contarCotizacionesHoy', '_hoyISO', '_fechaISO',
    '_leerDiasActivos', 'calcularRacha'].map(fnTope).join('\n'), ctx);
  return ctx;
}
const COT = { id: 'C1', fecha: '2026-12-10', horaLocal: 12, attuid: 'ab123c', nombre: 'L M', tienda: 'PRM TDA LAGOS', region: 'BAJIO',
  equipoId: 'opreno16', equipoNombre: 'Oppo Reno 16', plan: 'Plata', tipoOperacion: 'POSPAGO' };

test('se cuenta en la tienda del registro del colaborador, no en la de la sesión de ese teléfono', async () => {
  const f = firestore({ 'empleados/AB123C': { attuid: 'AB123C', nombre: 'Luis M', tienda: 'PRM TDA LEON CENTRO', region: 'BAJIO' } });
  await cargar(f).persistirCotizacion(Object.assign({}, COT), 'imagen');
  const cot = f.escrito.find((e) => e.ref.col === 'cotizaciones');
  assert.equal(cot.data.tienda, 'PRM TDA LEON CENTRO');
  assert.equal(cot.data.conteoAsesor, true);
  const dia = f.escrito.find((e) => e.ref.col === 'resumenes' && e.ref.id === '2026-12-10');
  assert.deepEqual(dia.data.tienda, { PRM_TDA_LEON_CENTRO: { inc: 1 } });
  assert.deepEqual(dia.data.asesorMeta.ab123c.tienda, 'PRM TDA LEON CENTRO');
});

test('cada cotización suma al conteo propio del asesor (en la misma transacción)', async () => {
  const f = firestore({});
  await cargar(f).persistirCotizacion(Object.assign({}, COT), 'texto');
  const mio = f.escrito.find((e) => e.ref.col === 'resumenes' && e.ref.id === 'asesor_AB123C');
  assert.ok(mio, 'escribe /resumenes/asesor_AB123C');
  assert.deepEqual(mio.data, { dias: { '2026-12-10': { inc: 1 } }, tipo: 'asesor', attuid: 'AB123C' });
  assert.deepEqual(plano(mio.opt), { merge: true });
  const cot = f.escrito.find((e) => e.ref.col === 'cotizaciones');
  assert.equal(cot.data.tienda, 'PRM TDA LAGOS', 'sin registro legible se queda la tienda de la sesión');
});

test('si ya estaba contada no vuelve a sumar a nadie', async () => {
  const f = firestore({ 'cotizaciones/C1': Object.assign({ contabilizada: true }, COT) });
  await cargar(f).persistirCotizacion(Object.assign({}, COT), 'imagen');
  assert.equal(f.escrito.filter((e) => e.ref.col === 'resumenes').length, 0);
});

test('cancelar resta también del conteo del asesor (solo si sumó ahí)', async () => {
  const conFlag = firestore({ 'cotizaciones/C1': Object.assign({ contabilizada: true, conteoAsesor: true }, COT) });
  const r = cargar(conFlag);
  r.revertirCotizacionEncolada('C1');
  await conFlag.timers.shift().fn();
  const mio = conFlag.escrito.find((e) => e.ref.id === 'asesor_AB123C');
  assert.deepEqual(mio.data, { dias: { '2026-12-10': { inc: -1 } } });
  const viejo = firestore({ 'cotizaciones/C1': Object.assign({ contabilizada: true }, COT) });   // contada por una versión anterior
  cargar(viejo).revertirCotizacionEncolada('C1');
  await viejo.timers.shift().fn();
  assert.ok(!viejo.escrito.some((e) => e.ref.id === 'asesor_AB123C'));
  assert.ok(viejo.escrito.some((e) => e.ref.id === '2026-12-10'), 'el resumen del día sí se resta');
});

test('"cotizaste hoy" en otro dispositivo: sale de Firestore, no de 0', async () => {
  const hoy = (() => { const d = new Date(); return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'); })();
  const ls = {};
  const extra = (cola) => ({ asesorData: { attuid: 'AB123C' }, localStorage: { getItem: (k) => ls[k] ?? null, setItem: (k, v) => { ls[k] = String(v); } },
    _cotHoyKey: () => 'k', _diasActivosKey: () => 'd', getColaCotizaciones: () => cola });
  const f = firestore({ 'resumenes/asesor_AB123C': { tipo: 'asesor', attuid: 'AB123C', dias: { [hoy]: 4 } } });
  const otro = cargar(f, extra([]));
  const dias = await otro.leerMiConteo();
  assert.equal(otro.cotizacionesHoyDelAsesor(dias), 4, 'teléfono nuevo: 4, no 0');
  ls.k = JSON.stringify({ fecha: hoy, n: 6 });
  assert.equal(otro.cotizacionesHoyDelAsesor(dias), 6, 'nunca menos que lo que este teléfono ya contó');
  ls.k = JSON.stringify({ fecha: hoy, n: 1 });
  const conCola = cargar(f, extra([{ id: 'P1', fecha: hoy, attuid: 'ab123c' }, { id: 'P2', fecha: '2026-01-01', attuid: 'AB123C' }]));
  assert.equal(conCola.cotizacionesHoyDelAsesor(dias), 5, 'más las de hoy que siguen en cola');
  assert.equal(otro.cotizacionesHoyDelAsesor(null), 1, 'sin red: el contador de este teléfono');
  const vacio = cargar(firestore({}), extra([]));
  assert.deepEqual(plano(await vacio.leerMiConteo()), {}, 'sin documento todavía: 0 cotizaciones, no error');
});

test('la racha cuenta los días cotizados desde cualquier dispositivo', () => {
  const ls = { d: '[]' };
  const f = firestore({});
  const c = cargar(f, { asesorData: { attuid: 'AB123C' }, localStorage: { getItem: (k) => ls[k] ?? null, setItem: () => {} }, _diasActivosKey: () => 'd' });
  const d = new Date(); const f0 = (x) => x.getFullYear() + '-' + String(x.getMonth() + 1).padStart(2, '0') + '-' + String(x.getDate()).padStart(2, '0');
  const ayer = new Date(d); ayer.setDate(d.getDate() - 1); const antier = new Date(d); antier.setDate(d.getDate() - 2);
  assert.equal(c.calcularRacha({}), 0);
  assert.equal(c.calcularRacha({ [f0(d)]: 2, [f0(ayer)]: 1, [f0(antier)]: 3 }), 3);
  assert.equal(c.calcularRacha({ [f0(d)]: 2, [f0(ayer)]: 0, [f0(antier)]: 3 }), 1, 'un día en 0 corta la racha');
  ls.d = JSON.stringify([f0(ayer)]);
  assert.equal(c.calcularRacha({ [f0(d)]: 1 }), 2, 'se juntan los días de este teléfono y los de Firestore');
});
