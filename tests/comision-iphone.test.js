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
  const pr = /\nvar IPHONE_PROMO_TEMPORADA\s*=\s*\{[^}]*\};/.exec(APP);
  if (!pr) throw new Error('falta IPHONE_PROMO_TEMPORADA');
  vm.runInContext(pr[0] + '\nvar __hoy = "2027-01-05"; function _hoyISO(){ return __hoy; }', ctx);
  vm.runInContext(m[0] + '\n' + ['_esIphone', '_iphonePromoTemporada', '_iphoneSinComision', 'getPlanCommission', '_incNombreDe', 'getEquipmentIncentive', 'getAccessoriesCommission', 'getBonoValor', 'calculateTotalCommission'].map(fnTope).join('\n'), ctx);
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

// [v1.73.47] PROMOCIÓN DE TEMPORADA · REGLA 9: del 14 al 31 de diciembre de 2026 el
// iPhone 15 128GB en pospago Plata (y Oro, Diego 15-dic) sí paga la comisión base de
// la Tabla 1, si la tienda llega al 100% de Pospago Equipo. Fuera de eso, nada cambia.
test('promoción iPhone 15: Plata $530 y Oro $590 del 14 al 31 de diciembre', () => {
  const c = cargar();
  for (const d of ['2026-12-14', '2026-12-15', '2026-12-31']) {
    c.__hoy = d;
    assert.equal(c.getPlanCommission('Plata', 'ip15', 'POSPAGO'), 530, d);
    assert.equal(c.getPlanCommission('Oro', 'ip15', 'POSPAGO'), 590, d);
    for (const p of ['Azul 1', 'Azul 2', 'Azul 3']) assert.equal(c.getPlanCommission(p, 'ip15', 'POSPAGO'), 0, d + ' ' + p);
    assert.equal(c.getPlanCommission('Plata', 'ip17', 'POSPAGO'), 0, 'solo iPhone 15 ' + d);
    assert.equal(c.getPlanCommission('Oro', 'ip16', 'POSPAGO'), 0, 'ni otros iPhone ' + d);
    assert.equal(c.getPlanCommission('Black', 'ip15', 'POSPAGO'), 670);
    assert.equal(c._iphonePromoTemporada('ip15', 'Plata', 'POSPAGO'), true);
  }
  for (const d of ['2026-12-13', '2027-01-01']) {
    c.__hoy = d;
    assert.equal(c.getPlanCommission('Plata', 'ip15', 'POSPAGO'), 0, d);
    assert.equal(c.getPlanCommission('Oro', 'ip15', 'POSPAGO'), 0, d);
    assert.equal(c._iphonePromoTemporada('ip15', 'Plata', 'POSPAGO'), false);
  }
});

test('promoción iPhone 15: el total trae la base; el bono de valor sigue en $0', () => {
  const c = cargar();
  c.__hoy = '2026-12-20';
  const r = c.calculateTotalCommission({ device: dev(c, 'ip15'), plan: 'Oro', tipo: 'POSPAGO' });
  assert.deepEqual([r.plan, r.bonoValor, r.total], [590, 0, 590]);
  const ren = c.calculateTotalCommission({ device: dev(c, 'ip15'), plan: 'Plata', tipo: 'RENOVACION' });
  assert.deepEqual([ren.plan, ren.bonoValor], [530, c.BONO_VALOR.Plata], 'renovación como siempre');
});
