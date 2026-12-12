// Arma firestore.indexes.json = los índices que YA tiene el proyecto (actuales.json)
// + las exenciones de /resumenes. Así el deploy no quita ni cambia nada más.
// Uso:  node preparar.js actuales.json
'use strict';
const fs = require('fs'), path = require('path');
const archivo = process.argv[2];
if (!archivo) { console.error('Uso: node preparar.js actuales.json'); process.exit(1); }
const texto = fs.readFileSync(archivo, 'utf8');
const ini = texto.indexOf('{');
if (ini < 0) { console.error(archivo + ' no trae el JSON de los índices. ¿Corriste firebase firestore:indexes?'); process.exit(1); }
const actuales = JSON.parse(texto.slice(ini));
const ex = JSON.parse(fs.readFileSync(path.join(__dirname, 'exenciones-resumenes.json'), 'utf8'));
const indexes = Array.isArray(actuales.indexes) ? actuales.indexes : [];
const overrides = (Array.isArray(actuales.fieldOverrides) ? actuales.fieldOverrides : [])
  .filter((o) => !(o.collectionGroup === ex.coleccion && ex.campos.includes(o.fieldPath)));
ex.campos.forEach((campo) => overrides.push({ collectionGroup: ex.coleccion, fieldPath: campo, indexes: [] }));
fs.writeFileSync(path.join(__dirname, 'firestore.indexes.json'), JSON.stringify({ indexes, fieldOverrides: overrides }, null, 2) + '\n');
console.log('Listo: firestore.indexes.json con ' + indexes.length + ' índices compuestos que ya tenías (sin cambios) y ' + ex.campos.length + ' exenciones en /' + ex.coleccion + '.');
