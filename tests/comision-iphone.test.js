// [v1.73.42] iPhone en POSPAGO: abajo de Black no paga comisión de plan (Diego,
// 12-dic). De Black para arriba, y en renovación, sigue igual. Android sin cambio.
// Correr: node --test tests/*.test.js
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const vm = require('vm');

const RAIZ = path.join(__dirname, '..');
const APP = fs.readFileSync(path.join(RAIZ, 'app.js'), 'utf8');
function fnTope(nombre) {
  const m = new RegExp('\\n((async )?function ' + nombre + '\\s*\\()').exec(APP);
  if (!m) throw new Error('app.js no tiene function ' + nombre);
  const ini = m.index + 1;
  return APP.slice(ini, APP.indexOf('\n}', ini) + 2);
}
function cargar() {
  const ctx = { console };
  ctx.window = ctx;
  vm.createContext(ctx);
  vm.runInContext(fs.readFileSync(path.join(RAIZ, 'catalog.js'), 'utf8'), ctx);
  vm.runInContext(fs.readFileSync(path.join(RAIZ, 'incentivos.js'), 'utf8'), ctx);
  const m = /\nvar IPHONE_POSPAGO_SIN_COMISION\s*=\s*\[[^\]]*\];/.exec(APP);
  if (!m) throw new Error('falta IPHONE_POSPAGO_SIN_COMISION');
  vm.runInContext(m[0] + '\n' + ['_esIphone', '_iphoneSinComision', 'getPlanCommission', '_incNombreDe', 'getEquipmentIncentive', 'getAccessoriesCommission', 'getBonoValor', 'calculateTotalCommission'].map(fnTope).join('\n'), ctx);
  ctx.CONTROL_PRICE_FIXED = 50; ctx.ADDON_COMMISSION_RATE = 0.8; ctx.cartAcc = [];
  return ctx;
}
const dev = (c, id) => c.CAT.ios.concat(c.CAT.android).find((d) => d.id === id);
const PLANES = ['Azul 1', 'Azul 2', 'Azul 3', 'Plata', 'Oro', 'Black', 'Platino'];

test('iPhone pospago: $0 de Azul 1 a Oro; Black y Platino igual que siempre', () => {
  const c = cargar();
  for (const id of ['ip15', 'ip17', 'ip17promax']) {
    for (const p of PLANES) {
      const esperado = ['Black', 'Platino'].includes(p) ? c.PLAN_COMMISSION[p] : 0;
      assert.equal(c.getPlanCommission(p, id, 'POSPAGO'), esperado, id + ' ' + p);
      assert.equal(c.calculateTotalCommission({ device: dev(c, id), plan: p, tipo: 'POSPAGO' }).plan, esperado, id + ' ' + p);
    }
  }
});

test('iPhone en renovación o sin tipo elegido, y Android: sin cambio', () => {
  const c = cargar();
  for (const p of PLANES) {
    assert.equal(c.getPlanCommission(p, 'ip15', 'RENOVACION'), c.PLAN_COMMISSION[p], 'renovación ' + p);
    assert.equal(c.getPlanCommission(p, 'ip15', ''), c.PLAN_COMMISSION[p], 'sin tipo ' + p);
    assert.equal(c.getPlanCommission(p, 'opreno16', 'POSPAGO'), c.PLAN_COMMISSION[p], 'android ' + p);
    assert.equal(c.getPlanCommission(p), c.PLAN_COMMISSION[p], 'sin equipo ' + p);
  }
});

test('el total del iPhone en Plata pospago ya no trae la comisión del plan, el seguro sí', () => {
  const c = cargar();
  const r = c.calculateTotalCommission({ device: dev(c, 'ip15'), plan: 'Plata', tipo: 'POSPAGO', seguro: false, control: true });
  assert.equal(r.plan, 0);
  assert.equal(r.bonoValor, 0, 'tampoco trae bono de valor');
  assert.equal(r.control, 40);
  assert.equal(r.total, 40);
  const ren = c.calculateTotalCommission({ device: dev(c, 'ip15'), plan: 'Plata', tipo: 'RENOVACION' });
  assert.deepEqual([ren.plan, ren.bonoValor], [c.PLAN_COMMISSION.Plata, c.BONO_VALOR.Plata]);
  const blk = c.calculateTotalCommission({ device: dev(c, 'ip15'), plan: 'Black', tipo: 'POSPAGO' });
  assert.deepEqual([blk.plan, blk.bonoValor], [c.PLAN_COMMISSION.Black, c.BONO_VALOR.Black]);
});
