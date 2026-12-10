// [v1.73.33] Cotización de servicio AT&T Lite: parrilla, vigencias, registro y contadores.
// Correr: node --test tests/*.test.js
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const { extraerFuncion } = require('./cargar-app.js');

const RAIZ = path.join(__dirname, '..');
const APP = fs.readFileSync(path.join(RAIZ, 'app.js'), 'utf8');
const HTML = fs.readFileSync(path.join(RAIZ, 'index.html'), 'utf8');
const plano = (x) => JSON.parse(JSON.stringify(x));

function puro() {
  const a = APP.indexOf('// <sv-puro>'), b = APP.indexOf('// </sv-puro>');
  assert.ok(a >= 0 && b > a, 'app.js trae el bloque <sv-puro>');
  const ctx = {};
  vm.createContext(ctx);
  vm.runInContext(APP.slice(a, b), ctx);
  return ctx;
}
const c = puro();
// Funciones de app.js que traen regex con comillas invertidas (la limpieza de llaves de
// /resumenes): extraerFuncion se confunde con ellas, así que aquí se corta por sangría:
// desde la declaración hasta la primera "}" en la columna 0.
function fnTope(nombre) {
  const m = new RegExp('\\n((async )?function ' + nombre + '\\s*\\()').exec(APP);
  if (!m) throw new Error('app.js no tiene function ' + nombre);
  const ini = m.index + 1;
  const fin = APP.indexOf('\n}', ini);
  return APP.slice(ini, fin + 2);
}
const fnAsync = fnTope;

test('parrilla tal cual del manual AT&T Lite (renta, GB, redes y renta con portabilidad)', () => {
  assert.deepEqual(plano(c.LITE_PLANES.map((p) => [p.nombre, p.renta, p.gb, p.redes, p.rentaPort, p.portPct])), [
    ['AT&T Lite', 299, 4, 3, 270, 10],
    ['AT&T Lite 1', 349, 12, 6, 315, 10],
    ['AT&T Lite 2', 449, 20, 6, 360, 20],
    ['AT&T Lite 3', 549, 30, 6, 440, 20],
    ['AT&T Lite 4', 669, 50, 6, 502, 25],
    ['AT&T Lite 5', 999, 120, 6, 750, 25],
  ]);
  assert.equal(c.LITE_PLANES.filter((p) => p.base).length, 1, 'solo AT&T Lite es la base');
  assert.equal(c.LITE_CONTROL, 50);
  for (const k of ['portabilidad', 'controlSinCosto', 'tiktok', 'sinCargoActivacion']) {
    assert.equal(c.LITE_PROMOS[k].hasta, '2026-12-31', k + ' vence el 31-dic-2026');
  }
  assert.equal(c.LITE_PROMOS.portabilidad.desde, '2026-05-07');
  assert.equal(c.LITE_PROMOS.controlSinCosto.desde, '2026-09-02');
  assert.equal(c.LITE_PROMOS.tiktok.desde, '2026-08-06');
});

test('sin plan no hay cálculo', () => {
  assert.equal(c.svCalcular({ plan: null }, '2026-11-29'), null);
  assert.equal(c.svCalcular({ plan: 'lite9' }, '2026-11-29'), null);
});

test('Lite 2 con portabilidad y Control: $360 los 6 meses, después $449, Control sin costo', () => {
  const r = c.svCalcular({ plan: 'lite2', port: true, control: true, rentas: 0 }, '2026-11-29');
  assert.equal(r.port, true);
  assert.equal(r.mensual, 360);
  assert.equal(r.fija, 449);
  assert.equal(r.descuento, 89);
  assert.equal(r.controlGratis, true);
  assert.equal(r.controlCargo, 0);
  assert.equal(r.controlDesc, 'Sin costo 12 meses');
  assert.equal(r.inicial, 0);
  assert.equal(r.tiktok, true);
  assert.ok(r.redes.includes('TikTok'));
  assert.equal(r.sinCargoActivacion, true);
  assert.equal(r.vigencia, '2026-12-31');
});

test('Lite 2 sin portabilidad: Control cuesta $50 y no hay descuento', () => {
  const r = c.svCalcular({ plan: 'lite2', port: false, control: true, rentas: 2 }, '2026-11-29');
  assert.equal(r.mensual, 499);
  assert.equal(r.fija, 499);
  assert.equal(r.controlCargo, 50);
  assert.equal(r.controlDesc, '$50/mes');
  assert.equal(r.inicial, 898, '2 rentas de $449');
  assert.equal(r.sinCargoActivacion, false);
});

test('AT&T Lite: Control incluido, 3 redes, sin TikTok; portabilidad al 10%', () => {
  const r = c.svCalcular({ plan: 'lite', port: true, control: true, rentas: 1 }, '2026-11-29');
  assert.equal(r.controlIncluido, true);
  assert.equal(r.controlCargo, 0);
  assert.equal(r.controlGratis, false);
  assert.equal(r.controlDesc, 'Incluido');
  assert.equal(r.mensual, 270);
  assert.equal(r.inicial, 299);
  assert.equal(r.tiktok, false);
  assert.ok(!r.redes.includes('TikTok'));
  assert.equal(r.plan.redes, 3);
  const sin = c.svCalcular({ plan: 'lite', port: false }, '2026-11-29');
  assert.equal(sin.vigencia, null, 'sin promociones no hay vigencia que mostrar');
});

test('renta con portabilidad de cada plan es la de la tabla', () => {
  const esperado = { lite: 270, lite1: 315, lite2: 360, lite3: 440, lite4: 502, lite5: 750 };
  for (const id of Object.keys(esperado)) {
    assert.equal(c.svCalcular({ plan: id, port: true, control: false }, '2026-11-29').mensual, esperado[id], id);
  }
});

test('vigencias: el 1-ene-2027 se apagan portabilidad, Control sin costo y TikTok', () => {
  const r = c.svCalcular({ plan: 'lite3', port: true, control: true }, '2027-01-01');
  assert.equal(r.portDisponible, false);
  assert.equal(r.port, false);
  assert.equal(r.mensual, 549 + 50);
  assert.equal(r.controlGratis, false);
  assert.equal(r.tiktok, false);
  assert.equal(r.sinCargoActivacion, false);
  assert.equal(r.vigencia, null);
  const ultimo = c.svCalcular({ plan: 'lite3', port: true, control: true }, '2026-12-31');
  assert.equal(ultimo.port, true, 'el 31 de diciembre todavía aplica');
  assert.equal(ultimo.mensual, 440);
});

test('vigencias: antes del 2-sep-2026 el Control costaba aunque hubiera portabilidad; TikTok desde el 6-ago', () => {
  const r = c.svCalcular({ plan: 'lite1', port: true, control: true }, '2026-09-01');
  assert.equal(r.controlGratis, false);
  assert.equal(r.controlCargo, 50);
  assert.equal(r.tiktok, true);
  assert.equal(c.svCalcular({ plan: 'lite1' }, '2026-08-05').tiktok, false);
});

test('fecha corta para la vigencia', () => {
  assert.equal(c.svFechaCorta('2026-12-31'), '31 dic 2026');
  assert.equal(c.svFechaCorta('2026-09-02'), '2 sep 2026');
  assert.equal(c.svFechaCorta(''), '');
});

const ASESOR = { attuid: 'AB123C', name: 'LAURA MARTINEZ', tienda: 'PRM TDA LEON CENTRO', region: 'BAJIO', rol: 'asesor' };
test('registro de servicio: pospago, sin equipo, con su plan y banderas', () => {
  const r = c.svCalcular({ plan: 'lite2', port: true, control: true, rentas: 1 }, '2026-11-29');
  const ahora = new Date(2026, 10, 29, 23, 15);
  const p = c.svArmarPayload(r, ASESOR, 'imagen', ahora, 'abc123');
  assert.equal(p.tipoCotizacion, 'SERVICIO');
  assert.equal(p.tipoOperacion, 'POSPAGO');
  assert.equal(p.plan, 'AT&T Lite 2');
  assert.equal(p.fecha, '2026-11-29', 'fecha local, no UTC');
  assert.equal(p.horaLocal, 23);
  assert.equal(p.conPortabilidad, true);
  assert.equal(p.conControl, true);
  assert.equal(p.conSeguro, false);
  assert.equal(p.conAccesorios, false);
  assert.equal(p.mensualidad, 360);
  assert.equal(p.pagoInicial, 449);
  assert.ok(p.id.startsWith('AB123C_SERVICIO_lite2_') && p.id.endsWith('_abc123'));
  assert.ok(!('equipoId' in p), 'sin campos de equipo');
  const base = c.svArmarPayload(c.svCalcular({ plan: 'lite', control: true }, '2026-11-29'), ASESOR, 'texto', ahora, 'x');
  assert.equal(base.conControl, false, 'en AT&T Lite el Control viene en el plan, no se vende');
  assert.equal(c.svArmarPayload(r, null, 'texto', ahora, 'x'), null, 'sin sesión no hay registro');
});

test('texto de WhatsApp: plan, beneficios y montos; sin datos de equipo', () => {
  const r = c.svCalcular({ plan: 'lite2', port: true, control: true, rentas: 0 }, '2026-11-29');
  const t = c.svTexto(r, 'Laura Martínez Pérez', { name: 'DIEGO CHAVEZ COLIN', phone: '4771234567', sucursal: 'PRM TDA LEON CENTRO' });
  assert.ok(t.startsWith('¡Hola Laura Martínez! 👋'));
  assert.ok(t.includes('*Plan AT&T Lite 2*'));
  assert.ok(t.includes('20 GB de navegación libre'));
  assert.ok(t.includes('6 redes sociales ilimitadas a elegir (TikTok incluido)'));
  assert.ok(t.includes('20% de descuento en la renta x 6 meses'));
  assert.ok(t.includes('Control de datos sin costo por 12 meses'));
  assert.ok(t.includes('*Mensualidad: $360*'));
  assert.ok(t.includes('(Después de 6 meses: $449/mes)'));
  assert.ok(t.includes('sin cargo por activación'));
  assert.ok(!/equipo|plazo|enganche/i.test(t.replace('Sin plazos forzosos', '')), 'nada de equipo');
  const sin = c.svTexto(c.svCalcular({ plan: 'lite', rentas: 2 }, '2026-11-29'), '', null);
  assert.ok(sin.startsWith('¡Hola! 👋'));
  assert.ok(sin.includes('Control de datos incluido'));
  assert.ok(sin.includes('2 rentas en garantía'));
  assert.ok(!sin.includes('Después de 6 meses'));
});

// ── Contadores en Firestore (con un Firestore de mentiras) ────────────────────
function firestoreFalso(existente) {
  const sets = [];
  const fns = {
    doc: (db, col, id) => ({ col, id }),
    increment: (n) => ({ inc: n }),
    serverTimestamp: () => 'TS',
    runTransaction: async (db, fn) => fn({
      get: async () => ({ exists: () => !!existente, data: () => existente }),
      set: (ref, data, opt) => sets.push({ ref, data, opt }),
      delete: (ref) => sets.push({ ref, borrar: true }),
    }),
    setDoc: async (ref, data, opt) => sets.push({ ref, data, opt }),
    getDoc: async () => ({ exists: () => !!existente, data: () => existente }),
    deleteDoc: async (ref) => sets.push({ ref, borrar: true }),
  };
  return { sets, fns };
}
function cargarPersistir(fs0) {
  const ctx = { firestoreFns: fs0.fns, firestoreDB: {}, loadFirebase: async () => {}, console };
  vm.createContext(ctx);
  vm.runInContext(fnAsync('persistirCotizacion') + '\n' + ['_resumenCambios', '_kResumen', '_docConteoAsesor', '_conteoAsesorCambios', '_cotConPerfilVigente'].map(fnTope).join('\n'), ctx);   // [v1.73.38]
  return ctx;
}

test('persistir servicio: cuenta total, plan, pospago y servicio; nada de equipo', async () => {
  const r = c.svCalcular({ plan: 'lite2', port: true, control: true }, '2026-11-29');
  const p = c.svArmarPayload(r, ASESOR, 'imagen', new Date(2026, 10, 29, 15, 0), 'r');
  const f = firestoreFalso(null);
  await cargarPersistir(f).persistirCotizacion(p, 'imagen');
  const res = f.sets.find((s) => s.ref.col === 'resumenes');
  assert.ok(res, 'escribe el resumen del día');
  const u = plano(res.data);
  assert.equal(res.ref.id, '2026-11-29');
  assert.deepEqual(u.total, { inc: 1 });
  assert.deepEqual(u.servicio, { inc: 1 });
  assert.deepEqual(u.servicioTienda, { PRM_TDA_LEON_CENTRO: { inc: 1 } });
  assert.deepEqual(u.plan, { 'AT&T_Lite_2': { inc: 1 } });
  assert.deepEqual(u.tipoOp, { POSPAGO: { inc: 1 } });
  assert.deepEqual(u.conPortabilidad, { inc: 1 });
  assert.deepEqual(u.conControl, { inc: 1 });
  assert.deepEqual(u.porHora, { 15: { inc: 1 } });
  for (const k of ['equipo', 'equipoMeta', 'equipoTienda', 'conSeguro', 'conAccesorios']) assert.ok(!(k in u), 'no trae ' + k);
  const cot = f.sets.find((s) => s.ref.col === 'cotizaciones');
  assert.equal(cot.data.tipoCotizacion, 'SERVICIO');
  assert.equal(cot.data.contabilizada, true);
});

test('persistir equipo: igual que antes (equipo, sin servicio)', async () => {
  const p = { id: 'X', fecha: '2026-11-29', horaLocal: 12, attuid: 'AB123C', nombre: 'L', tienda: 'PRM TDA LEON CENTRO', region: 'BAJIO',
    equipoId: 'opreno16', equipoNombre: 'Oppo Reno 16', plan: 'Plata', tipoOperacion: 'RENOVACION', conSeguro: true };
  const f = firestoreFalso(null);
  await cargarPersistir(f).persistirCotizacion(p, 'texto');
  const u = plano(f.sets.find((s) => s.ref.col === 'resumenes').data);
  assert.deepEqual(u.equipo, { opreno16: { inc: 1 } });
  assert.deepEqual(u.equipoMeta, { opreno16: { nombre: 'Oppo Reno 16' } });
  assert.deepEqual(u.equipoTienda, { PRM_TDA_LEON_CENTRO: { opreno16: { inc: 1 } } });
  assert.deepEqual(u.planTienda, { PRM_TDA_LEON_CENTRO: { Plata: { inc: 1 } } });
  assert.deepEqual(u.tipoOp, { RENOVACION: { inc: 1 } });
  assert.deepEqual(u.conSeguro, { inc: 1 });
  assert.ok(!('servicio' in u) && !('servicioTienda' in u));
});

test('persistir: si ya se contó no vuelve a contar (servicio)', async () => {
  const f = firestoreFalso({ id: 'Y', contabilizada: true, canalImagen: true, tipoCotizacion: 'SERVICIO' });
  await cargarPersistir(f).persistirCotizacion({ id: 'Y', fecha: '2026-11-29', tipoCotizacion: 'SERVICIO' }, 'imagen');
  assert.equal(f.sets.filter((s) => s.ref.col === 'resumenes').length, 0);
});

function cargarRevertir(fs0) {
  const ctx = {
    firestoreFns: fs0.fns, firestoreDB: {}, loadFirebase: async () => {}, console, dashCache: {},
    getColaCotizaciones: () => [{ id: 'A' }, { id: 'B' }], cola: null,
    setTimeout: (fn) => { ctx._pend = fn(); },
  };
  ctx.setColaCotizaciones = (x) => { ctx.cola = x; };
  vm.createContext(ctx);
  // [v1.73.37] revertir también baja el "cotizaste hoy" (vacío aquí: nada que bajar)
  vm.runInContext('const _cotContadasHoy = {};\n' + fnTope('revertirCotizacionEncolada') + '\n' + fnTope('_resumenCambios'), ctx);
  return ctx;
}
test('revertir servicio: baja servicio y no toca equipos', async () => {
  const f = firestoreFalso({ fecha: '2026-11-29', contabilizada: true, tipoCotizacion: 'SERVICIO', attuid: 'AB123C', tienda: 'PRM TDA LEON CENTRO', region: 'BAJIO', plan: 'AT&T Lite 2', tipoOperacion: 'POSPAGO' });
  const ctx = cargarRevertir(f);
  ctx.revertirCotizacionEncolada('A');
  await ctx._pend;
  assert.deepEqual(plano(ctx.cola), [{ id: 'B' }], 'sale de la cola local');
  const decs = f.sets.filter((s) => s.ref.col === 'resumenes').map((s) => plano(s.data));
  assert.deepEqual(decs[0].servicio, { inc: -1 });
  assert.deepEqual(decs[0].servicioTienda, { PRM_TDA_LEON_CENTRO: { inc: -1 } });
  assert.deepEqual(decs[0].plan, { 'AT&T_Lite_2': { inc: -1 } });
  assert.ok(!('equipo' in decs[0]) && !('equipoTienda' in decs[0]));
  assert.deepEqual(decs[0].tipoOp, { POSPAGO: { inc: -1 } });
  assert.ok(f.sets.some((s) => s.borrar), 'borra la cotización');
});
test('revertir equipo: baja equipo, no servicio', async () => {
  const f = firestoreFalso({ fecha: '2026-11-29', contabilizada: true, attuid: 'AB123C', tienda: 'T1', region: 'BAJIO', plan: 'Oro', equipoId: 'ip17' });
  const ctx = cargarRevertir(f);
  ctx.revertirCotizacionEncolada('A');
  await ctx._pend;
  const d = plano(f.sets.find((s) => s.ref.col === 'resumenes').data);
  assert.deepEqual(d.equipo, { ip17: { inc: -1 } });
  assert.deepEqual(d.equipoTienda, { T1: { ip17: { inc: -1 } } });
  assert.ok(!('servicio' in d));
});

test('dashboard: servicio por territorio (tiendas del regional, región y global)', () => {
  const ctx = {};
  vm.createContext(ctx);
  vm.runInContext(['_kResumen', '_claveTiendaConteo', '_tiendasEnConteo', 'filtrarYAgregar'].map(fnTope).join('\n'), ctx);   // [v1.73.37]
  const cons = {
    total: 30, region: { BAJIO: 30 }, tienda: { T1: 20, T2: 10 }, tiendaRegion: { BAJIO: { T1: 20, T2: 10 } },
    asesor: {}, asesorMeta: {}, asesorTienda: {}, equipo: {}, plan: {}, equipoTienda: {}, planTienda: {}, porTiendaHora: {},
    servicio: 7, servicioTienda: { T1: 5, T2: 2 }, tipoOpTienda: {},
  };
  assert.equal(ctx.filtrarYAgregar(cons, { tiendasAsignadas: ['T1'] }).features.servicio, 5);
  assert.equal(ctx.filtrarYAgregar(cons, { tiendasAsignadas: ['T1', 'T2'], tienda: 'T2' }).features.servicio, 2);
  assert.equal(ctx.filtrarYAgregar(cons, { region: 'BAJIO' }).features.servicio, 7);
  assert.equal(ctx.filtrarYAgregar(cons, {}).features.servicio, 7);
  const viejo = { ...cons }; delete viejo.servicio; delete viejo.servicioTienda;
  assert.equal(ctx.filtrarYAgregar(viejo, { tiendasAsignadas: ['T1'] }).features.servicio, 0, 'días sin servicio: todo es con equipo');
});

test('dashboard: leerResumenes suma servicio y servicioTienda de cada día', async () => {
  const docs = { '2026-11-28': { total: 4, servicio: 1, servicioTienda: { T1: 1 } }, '2026-11-29': { total: 6, servicio: 2, servicioTienda: { T1: 1, T2: 1 } } };
  const ctx = {
    console, firestoreDB: {}, loadFirebase: async () => {},
    firestoreFns: { doc: (db, col, id) => id, getDoc: async (id) => ({ exists: () => !!docs[id], data: () => docs[id] }) },
  };
  vm.createContext(ctx);
  vm.runInContext(fnAsync('leerResumenes'), ctx);
  const r = await ctx.leerResumenes(['2026-11-28', '2026-11-29', '2026-11-30']);
  assert.equal(r.total, 10);
  assert.equal(r.servicio, 3);
  assert.deepEqual(plano(r.servicioTienda), { T1: 2, T2: 1 });
});

test('registrar con registro propio: usa ese payload y su clave anti doble toque', async () => {
  const persistidos = [];
  let cola = [];
  const ctx = {
    console, cotState: null, asesorData: { attuid: 'AB123C' }, dashCache: {},
    getColaCotizaciones: () => cola.slice(), setColaCotizaciones: (x) => { cola = x; },
    persistirCotizacion: async (p) => { persistidos.push(p); },
    buildCotizacionPayload: () => { throw new Error('no debe armar el de equipo'); },
    setTimeout: () => {}, Date,
  };
  vm.createContext(ctx);
  vm.runInContext('const _registrarCotizacionLock = {};\nconst _cotContadasHoy = {};\n' + extraerFuncion(APP, '_shouldDebounce') + '\n' + fnAsync('registrarCotizacion'), ctx);
  const p = { id: 'SV1', fecha: '2026-11-29' };
  assert.equal(await ctx.registrarCotizacion('imagen', { payload: p, clave: 'SV|lite2' }), true);
  assert.deepEqual(persistidos.map((x) => x.id), ['SV1']);
  assert.equal(cola.length, 0, 'sale de la cola al persistir');
  assert.equal(await ctx.registrarCotizacion('imagen', { payload: { id: 'SV2' }, clave: 'SV|lite2' }), false, 'doble toque en <3 s');
  assert.equal(await ctx.registrarCotizacion('texto', { payload: null, clave: 'SV|lite3' }), false, 'sin registro no se cuenta');
});

test('pantalla: Servicio en "Escoge la plataforma" y el modal con su piel', () => {
  assert.ok(HTML.includes('onclick="elegirPlataforma(\'servicio\')"'));
  assert.ok(/id="sv-overlay"/.test(HTML));
  for (const id of ['sv-planes', 'sv-cliente', 'sv-rentas', 'sv-port', 'sv-control', 'sv-resumen']) assert.ok(HTML.includes('id="' + id + '"'), id);
  const reglasCot = (HTML.match(/#cot-overlay [^{,]+[{,]/g) || []).length;
  const reglasSv = (HTML.match(/#sv-overlay [^{,]+[{,]/g) || []).length;
  assert.ok(reglasSv >= reglasCot, 'cada regla del modal de equipo también aplica al de servicio');
  assert.ok(!/Pospago|Renovación|Enganche|Seguro|generateSpecsPDF/.test(HTML.slice(HTML.indexOf('id="sv-overlay"'), HTML.indexOf('id="sv-overlay"') + 6000)), 'sin tipo, enganche, seguro ni PDF');
});
