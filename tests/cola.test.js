// [v1.73.43] Auditoría de "cotizaciones que no impactan":
// 1) La cola de pendientes no pierde cotizaciones que entran (o se cancelan)
//    mientras se está vaciando.
// 2) Cuando una cotización no se puede guardar, el motivo queda registrado en
//    /resumenes/errores_{fecha} (una vez por cotización y motivo).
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
function cargar(persistir) {
  const ls = {};
  const escrito = [];
  const ctx = {
    console: { log() {}, warn() {} }, Date, JSON, Object, String, Set, Promise, setTimeout,
    localStorage: { getItem: (k) => ls[k] ?? null, setItem: (k, v) => { ls[k] = String(v); } },
    COLA_KEY: 'cola', asesorData: { attuid: 'AB123C' }, dashCache: {},
    loadFirebase: async () => {}, firestoreDB: {}, navigator: { onLine: true },
    firestoreFns: { doc: (db, col, id) => ({ col, id }), increment: (n) => ({ inc: n }), serverTimestamp: () => 'TS',
      setDoc: async (ref, data, opt) => { escrito.push({ ref, data: plano(data), opt: plano(opt) }); } },
    persistirCotizacion: persistir,
  };
  vm.createContext(ctx);
  vm.runInContext(['getColaCotizaciones', 'setColaCotizaciones', '_kResumen', '_registrarErrorConteo', 'flushColaCotizaciones'].map(fnTope).join('\n')
    + '\nvar _errConteoVistos = {}; var _flushEnCurso = null;', ctx);
  return { ctx, ls, escrito };
}

test('vaciar la cola no borra la cotización que entra mientras se vacía', async () => {
  let soltar;
  const espera = new Promise((r) => { soltar = r; });
  const { ctx } = cargar(async (item) => { if (item.id === 'A') { await espera; return; } throw Object.assign(new Error('sin red'), { code: 'unavailable' }); });
  ctx.setColaCotizaciones([{ id: 'A', fecha: '2026-12-12' }, { id: 'B', fecha: '2026-12-12' }]);
  const vaciado = ctx.flushColaCotizaciones();
  await new Promise((r) => setTimeout(r, 5));
  // Mientras tanto: llega una cotización nueva (registrarCotizacion la encola) y se cancela B.
  ctx.setColaCotizaciones(ctx.getColaCotizaciones().concat([{ id: 'C', fecha: '2026-12-12' }]).filter((x) => x.id !== 'B'));
  soltar();
  await vaciado;
  assert.deepEqual(plano(ctx.getColaCotizaciones().map((x) => x.id)), ['C'], 'A se envió, B se canceló, C sigue pendiente');
});

test('dos vaciados a la vez no envían dos veces', async () => {
  let n = 0;
  const { ctx } = cargar(async () => { n++; await new Promise((r) => setTimeout(r, 20)); });
  ctx.setColaCotizaciones([{ id: 'A', fecha: '2026-12-12' }]);
  await Promise.all([ctx.flushColaCotizaciones(), ctx.flushColaCotizaciones(), ctx.flushColaCotizaciones()]);
  assert.equal(n, 1);
  assert.equal(ctx.getColaCotizaciones().length, 0);
});

test('si Firestore rechaza la cotización, el motivo queda en /resumenes/errores_{fecha} una sola vez', async () => {
  const err = Object.assign(new Error('too many index entries for entity'), { code: 'invalid-argument' });
  const { ctx, escrito } = cargar(async () => { throw err; });
  ctx.setColaCotizaciones([{ id: 'A', fecha: '2026-12-12' }]);
  await ctx.flushColaCotizaciones();
  await ctx.flushColaCotizaciones();
  const e = escrito.filter((w) => w.ref.col === 'resumenes' && w.ref.id === 'errores_2026-12-12');
  assert.equal(e.length, 1, 'una vez por cotización y motivo');
  assert.deepEqual(e[0].data.codigos, { 'invalid-argument': { inc: 1 } });
  assert.equal(e[0].data.mensajes['invalid-argument'], 'too many index entries for entity');
  assert.deepEqual(e[0].opt, { merge: true });
  assert.equal(ctx.getColaCotizaciones().length, 1, 'sigue en cola para reintentar');
});

test('sin red no se registra error (no es un rechazo de Firestore)', async () => {
  const { ctx, escrito } = cargar(async () => { throw Object.assign(new Error('offline'), { code: 'unavailable' }); });
  ctx.navigator.onLine = false;
  ctx.setColaCotizaciones([{ id: 'A', fecha: '2026-12-12' }]);
  await ctx.flushColaCotizaciones();
  assert.equal(escrito.length, 0);
});

// [v1.73.43] Cada "cancelado" que avisa el teléfono queda contado por modelo en
// /resumenes/errores_{fecha}: cancelados (se descontó) o abortSalio (avisó
// cancelado pero se fue a otra app: se dejó contada). Así se ve en qué teléfonos
// se están descontando cotizaciones.
test('el aviso de "cancelado" queda registrado por modelo, se haya descontado o no', async () => {
  const escrito = [];
  const timers = [];
  const ctx = { console: { log() {}, warn() {} }, Date, String, Object,
    navigator: { onLine: true, userAgent: 'Mozilla/5.0 (Linux; Android 10; K) Chrome/131' },
    document: { visibilityState: 'visible', addEventListener() {}, removeEventListener() {} },
    firestoreDB: {}, firestoreFns: { doc: (db, col, id) => ({ col, id }), increment: (n) => ({ inc: n }), serverTimestamp: () => 'TS',
      setDoc: async (ref, data, opt) => { escrito.push({ ref, data: plano(data), opt: plano(opt) }); } },
    setTimeout: (fn) => timers.push(fn), SHARE_DECISION_MS: 2000, _modeloDiag: 'ALI-NX1' };
  vm.createContext(ctx);
  vm.runInContext(['_kResumen', '_hoyISO', '_plataformaDiag', '_diagConteo', '_vigilarSalidaDeApp', '_decidirCancelacion'].map(fnTope).join('\n'), ctx);
  const res = [];
  ctx._decidirCancelacion({ salio: () => false, soltar() {} }, (c) => res.push(c));
  ctx._decidirCancelacion({ salio: () => true, soltar() {} }, (c) => res.push(c));
  timers.forEach((f) => f());
  await new Promise((r) => setImmediate(r));
  assert.deepEqual(res, [false, true]);
  const hoy = ctx._hoyISO();
  assert.deepEqual(escrito.map((w) => [w.ref.col, w.ref.id]), [['resumenes', 'errores_' + hoy], ['resumenes', 'errores_' + hoy]]);
  assert.deepEqual(escrito[0].data.cancelados, { 'android_ALI-NX1': { inc: 1 } });
  assert.deepEqual(escrito[1].data.abortSalio, { 'android_ALI-NX1': { inc: 1 } });
  assert.deepEqual(escrito[0].opt, { merge: true });
});
