# Exenciones de índice para /resumenes

## Por qué

Cada cotización suma a un solo documento por día, `/resumenes/{fecha}`, con los
contadores de todo el país (por tienda, asesor, hora, equipo, plan…). Firestore crea
2 entradas de índice por cada uno de esos campos y **no deja que un documento pase de
40,000**. Con unos 1,000 asesores cotizando en el día, el documento llega al tope y,
desde ahí, Firestore rechaza cada cotización que agrega un campo nuevo (la primera del
día de un asesor, una tienda en una hora nueva, un equipo nuevo en una tienda…). Esas
cotizaciones no impactan: se quedan en el teléfono como "pendientes".

Nada en la app busca ni ordena por esos campos (los documentos se leen por fecha), así
que se pueden quitar de los índices sin romper nada. Con eso el documento usa menos de
100 entradas. Las cotizaciones que se quedaron pendientes en los teléfonos se suben
solas cuando la app esté abierta (cada 2 minutos), con su fecha original.

## Cómo publicarlo (una sola vez, ~5 minutos)

Desde esta carpeta (`firebase-indices`), con la misma sesión de Firebase CLI con la que
publicas Existencias:

```
firebase firestore:indexes > actuales.json
node preparar.js actuales.json
firebase deploy --only firestore:indexes
```

1. El primero guarda los índices que el proyecto ya tiene.
2. El segundo arma `firestore.indexes.json` = esos mismos índices, sin cambios, más las
   exenciones de `/resumenes`. Así el deploy no quita ni cambia ningún otro índice.
3. El tercero publica solo los índices. No toca reglas, funciones ni datos.

Si la terminal pregunta si quieres borrar índices que "no están en el archivo",
contesta **No**.

## Cómo revisar que quedó

- Consola de Firebase → Firestore → Índices → pestaña **Campo único** → sección
  **Exenciones**: aparecen los campos de `resumenes` sin índices. Pueden tardar unos
  minutos en quedar "Habilitado".
- En `/resumenes/errores_{fecha}` (lo escribe la app desde v1.73.43) se ve con qué
  motivo Firestore rechazó cotizaciones ese día. Después de publicar esto, ya no deben
  aparecer rechazos nuevos por índices.
