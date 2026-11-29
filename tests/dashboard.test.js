// [v1.73.33] Dashboard con la piel actual: fechas, con equipo / servicio, horas y tendencia.
// Correr: node --test tests/*.test.js
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const vm = require('vm');

const APP = fs.readFileSync(path.join(__dirname, '..', 'app.js'), 'utf8');
const HTML = fs.readFileSync(path.join(__dirname, '..', 'index.html'), 'utf8');
const plano = (x) => JSON.parse(JSON.stringify(x));
function cargar() {
  const a = APP.indexOf('// <dash-puro>'), b = APP.indexOf('// </dash-puro>');
  assert.ok(a >= 0 && b > a, 'app.js trae el bloque <dash-puro>');
  const ctx = {};
  vm.createContext(ctx);
  vm.runInContext(APP.slice(a, b), ctx);
  return ctx;
}
const c = cargar();

test('rango de fechas corto', () => {
  assert.equal(c.dashRangoTexto('2026-11-23', '2026-11-29'), '23 al 29 nov');
  assert.equal(c.dashRangoTexto('2026-11-29', '2026-11-29'), '29 nov');
  assert.equal(c.dashRangoTexto('2026-10-31', '2026-11-29'), '31 oct al 29 nov');
  assert.equal(c.dashRangoTexto('2026-12-28', '2027-01-03'), '28 dic 2026 al 3 ene 2027');
  assert.equal(c.dashRangoTexto('', ''), '');
});

test('con equipo = total − servicio; días sin servicio son todo equipo', () => {
  assert.deepEqual(plano(c.dashSplitServicio(230, 12)), { equipo: 218, servicio: 12, pctEquipo: 95, pctServicio: 5 });
  assert.deepEqual(plano(c.dashSplitServicio(40, undefined)), { equipo: 40, servicio: 0, pctEquipo: 100, pctServicio: 0 });
  assert.deepEqual(plano(c.dashSplitServicio(0, 0)), { equipo: 0, servicio: 0, pctEquipo: 0, pctServicio: 0 });
  assert.equal(c.dashSplitServicio(5, 9).servicio, 5, 'nunca más servicio que total');
});

test('horas: del primer al último horario con actividad y su pico', () => {
  const r = c.dashHoras({ 10: 2, 12: 5, 15: 9, 16: 9, 21: 1 });
  assert.deepEqual(plano(r.cols.map((x) => x.h)), [10, 11, 12, 13, 14, 15, 16, 17, 18, 19, 20, 21]);
  assert.equal(r.pico, 15, 'en empate gana la primera');
  assert.equal(r.max, 9);
  assert.equal(r.total, 26);
  assert.equal(r.cols.filter((x) => x.pico).length, 1);
  assert.equal(c.dashHoras({}).cols.length, 0);
});

test('tendencia en SVG solo con 2 días o más', () => {
  assert.equal(c.dashSpark([5]), '');
  assert.equal(c.dashSpark([]), '');
  const s = c.dashSpark([0, 10, 5]);
  assert.ok(/^<svg[^>]*viewBox="0 0 150 28"/.test(s));
  assert.ok(/points="0\.0,25\.0 75\.0,3\.0 150\.0,14\.0"/.test(s), s);
});

test('pantalla: chips de período, select oculto y sin gráficas de Chart.js', () => {
  assert.ok(HTML.includes('id="dash-per"'));
  assert.ok(/<div class="dash-control-row" hidden>\s*<label class="dash-control-label">Período<\/label>\s*<select id="dash-period"/.test(HTML));
  assert.ok(!/spark-cotiz|donut-planes|function renderSparklines|function renderDonutPlanes/.test(APP));
  assert.ok(APP.includes("document.getElementById(\\'dash-asesores\\')"), 'la alerta de asesores baja a su tarjeta');
});
