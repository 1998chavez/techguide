// [v1.73.13] Alta del Oppo Find X10 (versión de AT&T: 12/512 GB con audífonos).
// Correr: node --test tests/*.test.js
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { cargar } = require('./cargar-app.js');

// [v1.73.35] Lista del 1-dic: fila 161, mismo precio y ya sin fecha de fin (indefinido).
test('Find X10: NPI 512 GB con Enco Clip2, precio de la fila 161 (1-dic), sin vencimiento', () => {
  const c = cargar();
  const d = c.CAT.android.find((x) => x.id === 'opfindx10');
  assert.ok(d, 'existe en el catálogo');
  assert.equal(d.name, 'Oppo Find X10');
  assert.equal(d.status, 'NPI');
  assert.equal(d.storage, '512 GB');
  assert.match(d.bundle, /Enco Clip2/);
  assert.equal(d.specs.RAM, '12 GB');
  assert.equal(d.specs['Batería'], '8,000 mAh · 80W SUPERVOOC · inalámbrica 50W AIRVOOC');
  assert.equal(c.PRICES.opfindx10.contado, 29999);
  assert.equal(c.PRICES.opfindx10.planes.Plata['36'], 21299.29);
  assert.equal(c.PRICES.opfindx10.planes.Diamante['36'], null); // [v1.73.19] Diamante NA desde el 19-nov
  assert.equal(c.VIGENCY.opfindx10, 'indefinido');
  assert.ok(!c.OCULTOS.includes('opfindx10'));
});
