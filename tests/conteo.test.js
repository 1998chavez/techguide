// [v1.73.37] El número de cotizaciones tiene que ser el mismo para el regional, el
// gerente y el Home: misma lista de tiendas y la misma forma de reconocer una tienda
// aunque su nombre venga escrito distinto (acentos, mayúsculas, espacios, "PRM TDA").
// Correr: node --test tests/*.test.js
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const vm = require('vm');

const APP = fs.readFileSync(path.join(__dirname, '..', 'app.js'), 'utf8');
// Corte por sangría: desde la declaración hasta la primera "}" en la columna 0.
function fnTope(nombre) {
  const m = new RegExp('\\n((async )?function ' + nombre + '\\s*\\()').exec(APP);
  if (!m) throw new Error('app.js no tiene function ' + nombre);
  const ini = m.index + 1;
  return APP.slice(ini, APP.indexOf('\n}', ini) + 2);
}
function cargar(extra) {
  const ctx = { console, Date, Promise };
  vm.createContext(ctx);
  const fns = ['_kResumen', '_claveTiendaConteo', '_tiendasDelMando', '_tiendasEnConteo', 'filtrarYAgregar', 'calcularActividadRegionales', 'contarEquipoHoy', 'fechaToISO'];
  vm.runInContext(fns.map(fnTope).join('\n'), ctx);
  if (extra) Object.assign(ctx, extra);
  return ctx;
}

// Un día con la misma tienda escrita de tres formas por asesores distintos, más otra tienda.
const k = (s) => String(s).replace(/[\/\.\[\]\$#\*~`]/g, '_').replace(/\s+/g, '_');
function dia() {
  const c = { total: 0, tienda: {}, asesorTienda: {}, equipoTienda: {}, planTienda: {}, porTiendaHora: {}, tiendaRegion: { BAJIO: {} },
    asesor: {}, asesorMeta: {}, equipoMeta: {}, region: { BAJIO: 0 }, equipo: {}, plan: {},
    portabilidadTienda: {}, seguroTienda: {}, controlTienda: {}, accesoriosTienda: {}, accesoriosTopTienda: {}, tipoOpTienda: {}, servicioTienda: {} };
  const cot = (tienda, attuid, n) => {
    const t = k(tienda);
    c.total += n; c.region.BAJIO += n;
    c.tienda[t] = (c.tienda[t] || 0) + n;
    c.tiendaRegion.BAJIO[t] = (c.tiendaRegion.BAJIO[t] || 0) + n;
    (c.asesorTienda[t] = c.asesorTienda[t] || {})[attuid] = ((c.asesorTienda[t] || {})[attuid] || 0) + n;
    c.asesor[attuid] = (c.asesor[attuid] || 0) + n;
    (c.equipoTienda[t] = c.equipoTienda[t] || {}).opreno16 = ((c.equipoTienda[t] || {}).opreno16 || 0) + n;
    (c.planTienda[t] = c.planTienda[t] || {}).Plata = ((c.planTienda[t] || {}).Plata || 0) + n;
    (c.porTiendaHora[t] = c.porTiendaHora[t] || {})['12'] = ((c.porTiendaHora[t] || {})['12'] || 0) + n;
    c.portabilidadTienda[t] = (c.portabilidadTienda[t] || 0) + n;
    (c.tipoOpTienda[t] = c.tipoOpTienda[t] || { POSPAGO: 0, RENOVACION: 0 }).POSPAGO += n;
  };
  cot('PRM TDA LEON CENTRO', 'A1', 3);
  cot('PRM TDA León Centro', 'A2', 2);
  cot('PRM  TDA  LEÓN CENTRO ', 'A3', 1);
  cot('PRM TDA LAGOS', 'A4', 4);
  cot('PRM TDA PORTAL', 'A5', 5);   // de otro regional
  return c;
}

test('la llave de tienda ignora acentos, mayúsculas, espacios, guiones bajos y "PRM TDA"', () => {
  const c = cargar();
  const a = c._claveTiendaConteo('PRM TDA León Centro');
  for (const v of ['PRM TDA LEON CENTRO', 'PRM_TDA_León_Centro', 'prm tda leon  centro ', 'León Centro', 'PRM__TDA__LEÓN_CENTRO_']) assert.equal(c._claveTiendaConteo(v), a, v);
  assert.notEqual(c._claveTiendaConteo('PRM TDA PASEO DEL MORAL'), c._claveTiendaConteo('PRM TDA PASEO MORELOS'));
});

test('regional y gerente cuentan igual la misma tienda aunque venga escrita distinto', () => {
  const c = cargar();
  const d = dia();
  const reg = c.filtrarYAgregar(d, { tiendasAsignadas: ['PRM TDA LEON CENTRO', 'PRM TDA LAGOS'] });
  const gerCentro = c.filtrarYAgregar(d, { tiendasAsignadas: ['PRM TDA León Centro'] });
  const gerLagos = c.filtrarYAgregar(d, { tiendasAsignadas: ['PRM TDA LAGOS'] });
  assert.equal(gerCentro.total, 6);
  assert.equal(gerLagos.total, 4);
  assert.equal(reg.total, gerCentro.total + gerLagos.total);
  const filas = Object.fromEntries(reg.topTiendas);
  assert.deepEqual(filas, { PRM_TDA_LEON_CENTRO: 6, PRM_TDA_LAGOS: 4 });   // una fila por tienda, con el nombre de la lista
  assert.deepEqual(Object.fromEntries(gerCentro.topAsesores), { A1: 3, A2: 2, A3: 1 });
  assert.equal(reg.asesoresActivos, 4);
  assert.deepEqual(Object.fromEntries(reg.topEquipos), { opreno16: 10 });
  assert.equal(reg.features.conPortabilidad, 10);
  assert.equal(reg.features.tipoPospago, 10);
  assert.equal(reg.porHoraFiltrado[12], 10);
});

test('la tienda repetida en la lista del regional no se cuenta dos veces', () => {
  const c = cargar();
  const reg = c.filtrarYAgregar(dia(), { tiendasAsignadas: ['PRM TDA LEON CENTRO', 'PRM TDA León Centro', 'PRM TDA LAGOS'] });
  assert.equal(reg.total, 10);
  assert.equal(reg.topTiendas.length, 2, JSON.stringify(reg.topTiendas));
});

test('el detalle de una tienda dentro del regional da lo mismo que ve su gerente', () => {
  const c = cargar();
  const d = dia();
  const det = c.filtrarYAgregar(d, { tiendasAsignadas: ['PRM TDA LEON CENTRO', 'PRM TDA LAGOS'], tienda: 'PRM_TDA_LEON_CENTRO' });
  const ger = c.filtrarYAgregar(d, { tiendasAsignadas: ['PRM TDA León Centro'] });
  assert.equal(det.total, ger.total);
  assert.deepEqual(Object.fromEntries(det.topAsesores), Object.fromEntries(ger.topAsesores));
  assert.equal(det.features.conPortabilidad, 6);
});

test('lista de tiendas del mando: regional = sus asignadas; gerente = su tienda', () => {
  const c = cargar();
  assert.deepEqual([...c._tiendasDelMando({ rol: 'regional', tiendasAsignadas: ['A', 'B'], tienda: 'X' })], ['A', 'B']);
  assert.deepEqual([...c._tiendasDelMando({ rol: 'regional', tiendasAsignadas: [], tienda: 'X' })], ['X']);
  assert.deepEqual([...c._tiendasDelMando({ rol: 'gerente', tiendasAsignadas: ['A', 'B'], tienda: 'X' })], ['X']);
  assert.deepEqual([...c._tiendasDelMando({ rol: 'gerente', sucursal: 'S' })], ['S']);
  assert.equal(c._tiendasDelMando({ rol: 'director' }), null);
});

test('Home: el número del regional y del gerente sale igual que su dashboard', async () => {
  const d = dia();
  const hoy = new Date();
  const fake = (perfil) => cargar({
    asesorData: perfil,
    loadFirebase: async () => {}, firestoreDB: {},
    firestoreFns: { doc: () => ({}), getDoc: async () => ({ exists: () => true, data: () => d }) },
  });
  const casos = [
    { rol: 'regional', attuid: 'R1', tiendasAsignadas: ['PRM TDA LEON CENTRO', 'PRM TDA LAGOS', 'PRM TDA LEON CENTRO'] },
    { rol: 'gerente', attuid: 'G1', tienda: 'PRM TDA León Centro', tiendasAsignadas: ['PRM TDA LAGOS', 'PRM TDA PORTAL'] },
  ];
  for (const perfil of casos) {
    const c = fake(perfil);
    const home = await c.contarEquipoHoy();
    const dash = c.filtrarYAgregar(d, { tiendasAsignadas: c._tiendasDelMando(perfil) }).total;
    assert.equal(home, dash, perfil.rol);
  }
  assert.equal(await fake(casos[0]).contarEquipoHoy(), 10);
  assert.equal(await fake(casos[1]).contarEquipoHoy(), 6);
  void hoy;
});

test('director: cada regional suma sus tiendas igual que en su propio dashboard', () => {
  const c = cargar();
  const d = dia();
  const r = c.calcularActividadRegionales([{ attuid: 'R1', nombre: 'R', region: 'BAJIO', tiendas: ['PRM TDA LEON CENTRO', 'PRM TDA León Centro', 'PRM TDA LAGOS'] }], d, null);
  assert.equal(r[0].cotizaciones, 10);
});

test('cancelar compartir también baja el "cotizaste hoy" del asesor', () => {
  assert.match(fnTope('revertirCotizacionEncolada'), /decrementarCotizacionesHoy\(/);
  assert.match(fnTope('registrarCotizacion'), /_cotContadasHoy\[/);
  const ls = {};
  const ctx = { Date, JSON, parseInt, String, localStorage: { getItem: (x) => ls[x] ?? null, setItem: (x, v) => { ls[x] = String(v); } },
    _cotHoyKey: () => 'k', registrarDiaActivo: () => {} };
  vm.createContext(ctx);
  vm.runInContext(['_hoyISO', 'contarCotizacionesHoy', 'incrementarCotizacionesHoy', 'decrementarCotizacionesHoy'].map(fnTope).join('\n'), ctx);
  ctx.incrementarCotizacionesHoy(); ctx.incrementarCotizacionesHoy();
  ctx.decrementarCotizacionesHoy();
  assert.equal(ctx.contarCotizacionesHoy(), 1);
  ctx.decrementarCotizacionesHoy(); ctx.decrementarCotizacionesHoy();
  assert.equal(ctx.contarCotizacionesHoy(), 0);
});
