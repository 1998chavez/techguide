// [v1.73.34] Cancelar compartir revierte la cotización: mismo id al registrar y al
// revertir, y se resta exactamente lo que se sumó.
// Correr: node --test tests/*.test.js
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const vm = require('vm');

const APP = fs.readFileSync(path.join(__dirname, '..', 'app.js'), 'utf8');
const plano = (x) => JSON.parse(JSON.stringify(x));
// Corte por sangría: desde la declaración hasta la primera "}" en la columna 0.
function fnTope(nombre) {
  const m = new RegExp('\\n((async )?function ' + nombre + '\\s*\\()').exec(APP);
  if (!m) throw new Error('app.js no tiene function ' + nombre);
  const ini = m.index + 1;
  return APP.slice(ini, APP.indexOf('\n}', ini) + 2);
}
const fnsFalsas = () => ({ increment: (n) => ({ inc: n }), doc: (db, col, id) => ({ col, id }) });
function cambios(item, n) {
  const ctx = { firestoreFns: fnsFalsas(), Date };
  vm.createContext(ctx);
  vm.runInContext(fnTope('_resumenCambios'), ctx);
  return plano(ctx._resumenCambios(item, n));
}
// Recorre las hojas {inc: n} de un objeto de cambios → {'ruta.a.la.hoja': n}
function hojas(o, pre, out) {
  out = out || {};
  for (const k of Object.keys(o)) {
    const v = o[k], r = pre ? pre + '.' + k : k;
    if (v && typeof v === 'object' && 'inc' in v && Object.keys(v).length === 1) out[r] = v.inc;
    else if (v && typeof v === 'object') hojas(v, r, out);
  }
  return out;
}

const EQUIPO = { id: 'E1', fecha: '2026-11-29', horaLocal: 13, attuid: 'AB123C', nombre: 'L M', tienda: 'PRM TDA LEON CENTRO', region: 'BAJIO',
  equipoId: 'opreno16', equipoNombre: 'Oppo Reno 16', plan: 'Plata', conPortabilidad: true, conSeguro: true, conControl: true,
  conAccesorios: true, accesoriosSkus: ['SKU 1', 'SKU.2'], accesoriosNombres: ['Funda', 'Mica'], tipoOperacion: 'RENOVACION' };
const SERVICIO = { id: 'S1', fecha: '2026-11-29', horaLocal: 9, attuid: 'AB123C', nombre: 'L', tienda: 'PRM TDA LAGOS', region: 'BAJIO',
  tipoCotizacion: 'SERVICIO', plan: 'AT&T Lite 2', conPortabilidad: true, conControl: true, tipoOperacion: 'POSPAGO' };

test('se resta exactamente lo que se sumó (equipo con todo y servicio)', () => {
  for (const item of [EQUIPO, SERVICIO]) {
    const mas = hojas(cambios(item, 1)), menos = hojas(cambios(item, -1));
    assert.deepEqual(Object.keys(menos).sort(), Object.keys(mas).sort(), item.id + ': mismos contadores');
    for (const k of Object.keys(mas)) { assert.equal(mas[k], 1, k); assert.equal(menos[k], -1, k); }
  }
  const mas = hojas(cambios(EQUIPO, 1));
  for (const k of ['conPortabilidad', 'conSeguro', 'conControl', 'conAccesorios', 'porHora.13', 'porTiendaHora.PRM_TDA_LEON_CENTRO.13',
    'accesoriosTop.SKU_1', 'accesoriosTop.SKU_2', 'tipoOpRegion.BAJIO.RENOVACION', 'equipoTienda.PRM_TDA_LEON_CENTRO.opreno16']) {
    assert.equal(mas[k], 1, 'incluye ' + k);
  }
});

test('al restar no se tocan los datos descriptivos', () => {
  const menos = cambios(EQUIPO, -1);
  for (const k of ['fecha', 'asesorMeta', 'equipoMeta', 'accesoriosMeta']) assert.ok(!(k in menos), k);
  const mas = cambios(EQUIPO, 1);
  assert.equal(mas.fecha, '2026-11-29');
  assert.deepEqual(mas.equipoMeta, { opreno16: { nombre: 'Oppo Reno 16' } });
  assert.deepEqual(mas.accesoriosMeta, { SKU_1: { nombre: 'Funda' }, SKU_2: { nombre: 'Mica' } });
});

// Firestore de mentiras para la reversión (transacción + reintentos con reloj falso).
function revertir(docs, cola) {
  const escrito = [];
  const timers = [];
  const ctx = {
    console, dashCache: { x: 1 }, firestoreDB: {}, loadFirebase: async () => {},
    getColaCotizaciones: () => cola.slice(), setColaCotizaciones: (x) => { ctx.cola = x; },
    setTimeout: (fn, ms) => timers.push({ fn, ms }),
    firestoreFns: Object.assign(fnsFalsas(), {
      runTransaction: async (db, fn) => fn({
        get: async (ref) => ({ exists: () => !!docs[ref.id], data: () => docs[ref.id] }),
        set: (ref, data) => escrito.push({ ref, data: plano(data) }),
        delete: (ref) => { escrito.push({ ref, borrar: true }); delete docs[ref.id]; },
      }),
    }),
    Date,
  };
  vm.createContext(ctx);
  vm.runInContext('const _cotContadasHoy = {};\n' + fnTope('revertirCotizacionEncolada') + '\n' + fnTope('_resumenCambios'), ctx);   // [v1.73.37]
  // Corre el siguiente temporizador pendiente y espera su trabajo
  ctx.correr = async () => { const t = timers.shift(); if (!t) return null; await t.fn(); return t.ms; };
  ctx.escrito = escrito;
  ctx.timers = timers;
  return ctx;
}

test('revertir: sale de la cola, resta todo y borra en la misma transacción', async () => {
  const docs = { E1: Object.assign({ contabilizada: true }, EQUIPO) };
  const r = revertir(docs, [{ id: 'E1' }, { id: 'OTRA' }]);
  r.revertirCotizacionEncolada('E1');
  assert.deepEqual(plano(r.cola), [{ id: 'OTRA' }]);
  assert.equal(await r.correr(), 1500);
  const res = r.escrito.find((e) => e.ref.col === 'resumenes');
  assert.equal(res.ref.id, '2026-11-29');
  assert.deepEqual(hojas(res.data), hojas(cambios(EQUIPO, -1)));
  assert.ok(r.escrito.some((e) => e.borrar && e.ref.id === 'E1'), 'borra la cotización');
  assert.deepEqual(plano(r.dashCache), {}, 'el dashboard vuelve a leer');
  assert.equal(r.timers.length, 0, 'no hay más intentos');
});

test('revertir: si la escritura llega tarde, vuelve a revisar (~6 y ~20 s) y luego se rinde', async () => {
  const docs = {};
  const r = revertir(docs, []);
  r.revertirCotizacionEncolada('E1');
  assert.equal(await r.correr(), 1500);
  assert.equal(r.escrito.length, 0);
  docs.E1 = Object.assign({ contabilizada: true }, EQUIPO);   // la escritura llegó entre intentos
  assert.equal(await r.correr(), 4500);
  assert.ok(r.escrito.some((e) => e.borrar), 'en el segundo intento sí la quita');
  assert.equal(r.timers.length, 0);
  const r2 = revertir({}, []);
  r2.revertirCotizacionEncolada('NADA');
  assert.equal(await r2.correr(), 1500);
  assert.equal(await r2.correr(), 4500);
  assert.equal(await r2.correr(), 14000);
  assert.equal(await r2.correr(), null, 'tres intentos y ya');
  assert.equal(r2.escrito.length, 0);
});

test('revertir: si no estaba contada, solo se borra (no resta)', async () => {
  const r = revertir({ E1: Object.assign({}, EQUIPO) }, []);
  r.revertirCotizacionEncolada('E1');
  await r.correr();
  assert.equal(r.escrito.filter((e) => e.ref.col === 'resumenes').length, 0);
  assert.ok(r.escrito.some((e) => e.borrar));
});

test('envíos de equipo: se registra y se revierte con el MISMO id', () => {
  const cotSend = fnTope('cotSend');
  assert.ok(/const _payloadTxt = buildCotizacionPayload\('texto'\);/.test(cotSend));
  assert.ok(/registrarCotizacion\('texto', \{payload: _payloadTxt\}\)/.test(cotSend));
  assert.ok(/const _ultimaCotizacionId = _payloadTxt \? _payloadTxt\.id : null;/.test(cotSend));
  assert.ok(!/_cola\[_cola\.length - 1\]/.test(cotSend), 'ya no se adivina el id por la cola');
  const share = fnTope('shareFlyerImage');
  assert.ok(/registrarCotizacion\('imagen', \{payload: payloadPreShare\}\)/.test(share));
  // [v1.73.48] Un "cancelado" ya no revierte; la vista previa da siempre la misma cotización.
  assert.ok(!/revertirCotizacionEncolada\(/.test(share));
  assert.ok(/_payloadDeVistaPrevia\(function\(\)\{ return buildCotizacionPayload\('imagen'\); \}\)/.test(share));
  assert.ok(/if\(!_registradaImagen\) registrarCotizacion\('imagen', \{payload: _payloadDeVistaPrevia/.test(share), 'no se registra dos veces si el share falla');
  // [v1.73.38] Se suma con la tienda del registro del colaborador (real), la que guarda el documento.
  assert.ok(/tx\.set\(resRef, _resumenCambios\(real, 1\), \{merge:true\}\);/.test(fnTope('persistirCotizacion')));
});
