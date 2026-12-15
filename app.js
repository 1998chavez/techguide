// =============================================================================
// TechGuide — app.js  [v1.11.61]
// Bloque principal de la aplicación. ANTES vivía inline dentro de index.html.
//
// POR QUÉ SALIÓ DE AHÍ: el HTML no se puede servir cache-first (tiene que
// revalidarse para detectar deploys), así que estos ~485KB viajaban y se
// re-parseaban en cada arranque — la causa de raíz del "tarda en abrir".
// Aquí va con ?v=BUILD_ID igual que catalog.js: URL única por versión →
// cache-first en el Service Worker → cero red mientras el BUILD_ID no cambie.
//
// SIN CAMBIOS DE CÓDIGO: es el mismo bloque, movido tal cual. Se inyecta con
// document.write desde index.html en la MISMA posición del documento, así que
// el orden de ejecución es idéntico (catalog.js antes, arranque después).
// =============================================================================


// [v1.9.22] Lazy-loader de vendors.js (html2canvas + jsPDF).
// vendors.js pesa ~1MB y solo se usa cuando el asesor genera imagen/PDF.
// Esto reduce la descarga inicial de ~870KB a ~570KB (-35%) y baja el
// uso de memoria al arrancar la app — crítico en celulares de gama baja.
let _vendorsPromise = null;
// [v1.62] PRECARGA EN REPOSO de vendors.js.
// El SW ya no lo baja al instalarse, asi que la primera apertura pesa ~1 MB
// menos. Para no perder la generacion de PDF sin senal, se trae en silencio
// cuando la app ya lleva rato abierta y la red lo permite.
// NUNCA compite con el arranque: espera a que la pagina este interactiva, y se
// abstiene si la conexion es lenta o el usuario pidio ahorrar datos.
var _vendorsPrefetch=false;
function precargarVendors(){
  if(_vendorsPrefetch) return; _vendorsPrefetch=true;
  try{
    var c=navigator.connection||{};
    if(c.saveData) return;                                   // ahorro de datos
    var t=String(c.effectiveType||'');
    if(t==='slow-2g'||t==='2g'||t==='3g') return;            // red lenta: ni lo intenta
    var lanzar=function(){
      fetch('vendors.js?v='+(window.BUILD_ID||'0'), {cache:'force-cache'}).catch(function(){});
    };
    if(typeof requestIdleCallback==='function') requestIdleCallback(lanzar, {timeout:8000});
    else setTimeout(lanzar, 4000);
  }catch(e){}
}
window.precargarVendors = precargarVendors;

function loadVendors(){
  if(typeof html2canvas !== 'undefined' && typeof window.jspdf !== 'undefined'){
    return Promise.resolve(); // ya cargado
  }
  if(_vendorsPromise) return _vendorsPromise; // ya se está cargando
  _vendorsPromise = new Promise(function(resolve, reject){
    const s = document.createElement('script');
    // [v1.10.30] cache-busting por BUILD_ID
    s.src = 'vendors.js?v=' + (window.BUILD_ID || '0');
    s.async = true;
    s.onload = function(){
      console.log('[lazy] vendors.js cargado');
      resolve();
    };
    s.onerror = function(){
      _vendorsPromise = null; // permitir reintentar
      reject(new Error('No se pudo cargar vendors.js — verifica tu conexión'));
    };
    document.head.appendChild(s);
  });
  return _vendorsPromise;
}

const ICONS=[
  '<svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M13 2 3 14h7l-1 8 10-12h-7l1-8z"/></svg>',
  '<svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M23 19a2 2 0 0 1-2 2H3a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h4l2-3h6l2 3h4a2 2 0 0 1 2 2z"/><circle cx="12" cy="13" r="4"/></svg>',
  '<svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M5 18H3a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h3.19M15 6h2a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2h-3.19"/><line x1="23" y1="13" x2="23" y2="11"/><polyline points="11 6 7 12 13 12 9 18"/></svg>',
  '<svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z"/></svg>',
  '<svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="1.8"><circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="4.5"/><circle cx="12" cy="12" r="1" fill="currentColor" stroke="none"/></svg>',
  '<svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M6 3h12l4 6-10 12L2 9l4-6z"/><path d="M2 9h20"/></svg>',
  '<svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M23 6l-9.5 9.5-5-5L1 18"/><path d="M17 6h6v6"/></svg>',
  '<svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M12 2l2.9 6.3 6.9.6-5.2 4.6 1.5 6.8L12 16.9 5.9 20.3l1.5-6.8L2.2 8.9l6.9-.6L12 2z"/></svg>'
];


// ── CATALOG VIGENCY ──────────────────────────────────────────────────────────

function fmtVigShort(dateStr){
  if(!dateStr||dateStr==='indefinido') return '';
  const d=new Date(dateStr+'T00:00:00');
  const m=['ene','feb','mar','abr','may','jun','jul','ago','sep','oct','nov','dic'];
  return d.getDate()+' '+m[d.getMonth()];
}

function formatVigDate(dateStr){
  if(!dateStr || dateStr==='indefinido') return 'Sin vencimiento';
  const d=new Date(dateStr+'T00:00:00');
  const m=['ene','feb','mar','abr','may','jun','jul','ago','sep','oct','nov','dic'];
  return d.getDate()+' '+m[d.getMonth()]+' '+d.getFullYear();
}
function getVigColor(dateStr){
  if(!dateStr||dateStr==='indefinido') return '#34C759';
  const now=new Date(); now.setHours(0,0,0,0);
  const end=new Date(dateStr+'T00:00:00');
  const days=Math.ceil((end-now)/(1000*60*60*24));
  if(days<0) return '#FF3B30';
  if(days<=7) return '#FF9500';
  return '#34C759';
}
function isVigent(id){
  // [v1.73.2] Modelos que Diego mandó ocultar (OCULTOS en catalog.js): no se
  // muestran aunque la lista de precios los traiga vigentes.
  if(typeof OCULTOS!=='undefined' && OCULTOS.indexOf(id)>=0) return false;
  const v=VIGENCY[id];
  if(!v||v==='indefinido') return true;
  const end=new Date(v+'T23:59:59');
  return end>=new Date();
}
function daysLeft(id){
  const v=VIGENCY[id];
  if(!v||v==='indefinido') return 999;
  const now=new Date(); now.setHours(0,0,0,0);
  const end=new Date(v+'T00:00:00');
  return Math.ceil((end-now)/(1000*60*60*24));
}
// [v1.72.20] % de descuento que se MUESTRA (ficha, cotización, calculadora,
// Descuentos y Equipos del momento). Redondeado, pero lo que no llega a 70 %
// nunca se muestra como 70 %: 70 % o más = rentas; 69.9 % para abajo = enganche.
// Las reglas siguen decidiendo con el % exacto, no con este.
function pctMostrar(d){
  const r=Math.round(d);
  return (d<70 && r>=70) ? 69 : r;
}

// ── [v1.11.62] ALERTAS DE VIGENCIA ──────────────────────────────────────────
// Problema que resuelve: las vigencias vencen sin avisar. Un equipo vencido se
// oculta solo del catálogo (isVigent), pero si trae bono activo el asesor lo
// sigue viendo en incentivos y nadie se entera de que ya no se puede cotizar.
// Y al revés: un bono cuyo flyer ya venció SIGUE PAGANDO hasta que alguien lo
// borra a mano de incentivos.js — pasó con el G77 y con el Edge 70 Fusión.
// Este panel hace visible ambas cosas sin depender de que alguien se acuerde.
//
// Solo lectura sobre VIGENCY (equipos) y PUNTOS_FLYERS (puntos de marca, que
// desde v1.73.7 se apagan solos al terminar su flyer): NO cambia ninguna regla.
// Gate: exclusivo DC499W.
function _vigPuedeVer(){
  return (typeof _meEsSuper === 'function') && _meEsSuper();
}
// [v1.73.7] Los bonos de marca ahora son PUNTOS por id (incentivos.js →
// PUNTOS_FLYERS) y se apagan solos al terminar su flyer.
// Días que faltan para una fecha AAAA-MM-DD (negativo si ya pasó).
function _diasHasta(fin){
  var now = new Date(); now.setHours(0,0,0,0);
  return Math.ceil((new Date(fin + 'T00:00:00') - now) / (1000*60*60*24));
}
// [v1.73.16] Nombre para el panel: si dos capacidades comparten nombre (Pixel 10
// Pro XL 256/512, iPhone 17 256/512, Honor X6E) se agrega la capacidad, porque
// cada una tiene su propia vigencia.
function _vigNombre(d, all){
  var gemelo = all.some(function(x){ return x.id !== d.id && x.name === d.name; });
  return d.name + (gemelo && d.storage ? ' ' + d.storage : '');
}
function vigenciasResumen(){
  // ── Equipos (precios) ──
  var all = CAT.ios.concat(CAT.android);
  var porVencer=[], vencidosBono=[], vencidos=[];
  all.forEach(function(d){
    var dias = daysLeft(d.id);
    if(dias === 999) return;                 // sin vigencia / indefinido
    var bono = puntosEquipo(d.id);
    var row = {id:d.id, name:_vigNombre(d, all), fecha:VIGENCY[d.id], dias:dias, bono:bono};
    if(dias < 0){ if(bono) vencidosBono.push(row); else vencidos.push(row); }
    else if(dias <= 3){ porVencer.push(row); }
  });
  porVencer.sort(function(a,b){ return a.dias-b.dias || (a.name<b.name?-1:1); });
  vencidosBono.sort(function(a,b){ return b.bono-a.bono; });
  vencidos.sort(function(a,b){ return a.dias-b.dias; });

  // ── Puntos de marca (flyers) ──
  // Se recorren los flyers de incentivos.js, uno por equipo. Si dos equipos
  // comparten nombre (Honor X6E 128 y 256) se distingue por almacenamiento.
  var bonos = [];
  try{
    (PUNTOS_FLYERS || []).forEach(function(f){
      Object.keys(f.puntos || {}).forEach(function(id){
        var d = all.find(function(x){ return x.id === id; });
        var name = d ? _vigNombre(d, all) : id;
        bonos.push({ name:name, monto:f.puntos[id], fin:f.fin, dias:_diasHasta(f.fin) });
      });
    });
  }catch(e){}
  bonos.sort(function(a,b){ return a.dias-b.dias || (a.name<b.name?-1:1); });
  var bonosVencidos  = bonos.filter(function(b){ return b.dias < 0; });
  var bonosPorVencer = bonos.filter(function(b){ return b.dias >= 0 && b.dias <= 3; });
  var bonosSinFecha  = bonos.filter(function(b){ return b.dias === 999; });
  return { porVencer:porVencer, vencidosBono:vencidosBono, vencidos:vencidos,
           bonos:bonos, bonosVencidos:bonosVencidos, bonosPorVencer:bonosPorVencer,
           bonosSinFecha:bonosSinFecha };
}
function updateVigenciasCard(){
  var card = document.getElementById('vig-home-card');
  if(!card) return;
  var puede = _vigPuedeVer();
  card.style.display = puede ? 'flex' : 'none';
  var dot = document.getElementById('pmd-vig-dot');
  if(!dot) return;
  var n = 0;
  if(puede){
    try{
      var r = vigenciasResumen();
      n = r.porVencer.length + r.vencidosBono.length + r.bonosVencidos.length + r.bonosPorVencer.length + r.bonosSinFecha.length;
    }catch(e){ n = 0; }
  }
  dot.style.display = n > 0 ? 'block' : 'none';
}
function openVigencias(){
  if(!_vigPuedeVer()) return;
  var previo = document.getElementById('vig-overlay');
  if(previo) previo.remove();
  var r = vigenciasResumen();
  var fdia  = function(n){ return n===0?'vence hoy':(n===1?'1 día':n+' días'); };
  var fvenc = function(n){ var d=Math.abs(n); return 'vencido hace '+(d===1?'1 día':d+' días'); };
  var esc   = function(s){ return String(s).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;'); };

  var ov = document.createElement('div');
  ov.id = 'vig-overlay';
  ov.style.cssText = 'position:fixed;top:0;left:0;right:0;bottom:0;background:rgba(0,0,0,0.65);z-index:2147483647;display:flex;align-items:flex-end;justify-content:center;overflow:hidden';
  ov.onclick = function(){ ov.remove(); document.body.style.overflow=''; };

  var modal = document.createElement('div');
  modal.style.cssText = 'background:var(--surface);color:var(--label);border-radius:18px 18px 0 0;width:100%;max-width:500px;max-height:90vh;overflow-y:auto;padding:20px;box-shadow:0 -4px 20px rgba(0,0,0,0.3)';
  modal.onclick = function(e){ e.stopPropagation(); };

  function bloque(titulo, items, color, render){
    if(!items.length) return '';
    var h = '<div style="font-size:11px;font-weight:700;color:'+color+';text-transform:uppercase;letter-spacing:.6px;margin:16px 0 4px">'+titulo+' ('+items.length+')</div>';
    items.forEach(function(it){
      h += '<div style="display:flex;justify-content:space-between;align-items:center;gap:12px;padding:9px 0;border-bottom:1px solid rgba(128,128,128,0.14)">'
        +  '<div style="min-width:0"><div style="font-size:13px;font-weight:600;white-space:nowrap;overflow:hidden;text-overflow:ellipsis">'+esc(it.name)+'</div>'
        +  '<div style="font-size:11px;color:var(--label3)">'+esc(it.sub||'')+'</div></div>'
        +  '<div style="text-align:right;flex-shrink:0">'+render(it)+'</div></div>';
    });
    return h;
  }
  var conSub = function(arr, f){ return arr.map(function(x){ var y={}; for(var k in x) y[k]=x[k]; y.sub=f(x); return y; }); };

  var body = '';
  // ── Lo urgente: dinero que se está pagando sin flyer que lo respalde ──
  body += bloque('Flyers de puntos vencidos — quítalos de incentivos.js', conSub(r.bonosVencidos, function(b){ return 'terminó '+(b.fin||'—'); }), '#FF3B30', function(b){
    return '<div style="font-size:13px;font-weight:700;color:#FF3B30">'+b.monto+' pts</div>'
         + '<div style="font-size:11px;color:var(--label3)">'+fvenc(b.dias)+'</div>';
  });
  body += bloque('Equipos vencidos CON puntos activos', conSub(r.vencidosBono, function(x){ return 'precio venció '+(x.fecha||'—'); }), '#FF3B30', function(it){
    return '<div style="font-size:13px;font-weight:700;color:#FF3B30">'+it.bono+' pts</div>'
         + '<div style="font-size:11px;color:var(--label3)">'+fvenc(it.dias)+'</div>';
  });
  // ── Lo que hay que atender esta semana ──
  body += bloque('Precios por vencer (≤3 días)', conSub(r.porVencer, function(x){ return x.fecha||'—'; }), '#FF9500', function(it){
    var c = it.dias<=1 ? '#FF3B30' : '#FF9500';
    return '<div style="font-size:13px;font-weight:700;color:'+c+'">'+fdia(it.dias)+'</div>'
         + (it.bono?'<div style="font-size:11px;color:var(--label3)">'+it.bono+' pts</div>':'');
  });
  body += bloque('Puntos por vencer (≤3 días)', conSub(r.bonosPorVencer, function(b){ return 'termina '+(b.fin||'—'); }), '#FF9500', function(b){
    var c = b.dias<=1 ? '#FF3B30' : '#FF9500';
    return '<div style="font-size:13px;font-weight:700;color:'+c+'">'+fdia(b.dias)+'</div>'
         + '<div style="font-size:11px;color:var(--label3)">'+b.monto+' pts</div>';
  });
  body += bloque('Puntos sin vigencia registrada', conSub(r.bonosSinFecha, function(){ return 'falta fecha en incentivos.js'; }), '#FF9500', function(b){
    return '<div style="font-size:13px;font-weight:700;color:var(--label3)">'+b.monto+' pts</div>';
  });
  body += bloque('Equipos vencidos sin puntos', conSub(r.vencidos, function(x){ return x.fecha||'—'; }), 'var(--label3)', function(it){
    return '<div style="font-size:12px;color:var(--label3)">'+fvenc(it.dias)+'</div>';
  });
  // ── Monitoreo: todos los puntos vivos y hasta cuándo ──
  var vivos = r.bonos.filter(function(b){ return b.dias >= 0 && b.dias !== 999; });
  body += bloque('Puntos vigentes', conSub(vivos, function(b){ return 'hasta '+(b.fin||'—'); }), 'var(--label3)', function(b){
    return '<div style="font-size:13px;font-weight:600">'+b.monto+' pts</div>'
         + '<div style="font-size:11px;color:var(--label3)">'+fdia(b.dias)+'</div>';
  });
  if(!body) body = '<div style="text-align:center;padding:26px 10px;color:var(--label3);font-size:13px">Todo en orden ✓<br><span style="font-size:11px">Nada vence en los próximos 3 días.</span></div>';

  modal.innerHTML =
      '<div style="display:flex;align-items:center;justify-content:space-between;margin-bottom:12px">'
    +   '<div style="font-size:18px;font-weight:700">Vigencias</div>'
    +   '<button id="vig-close" style="background:none;border:none;font-size:22px;cursor:pointer;color:var(--label3);padding:0 4px;line-height:1">✕</button>'
    + '</div>'
    + '<div style="font-size:11px;color:var(--label3);background:rgba(255,149,0,0.10);border-radius:8px;padding:8px 10px;margin-bottom:6px;line-height:1.4">'
    +   'Los <b>puntos de marca</b> se apagan solos al terminar su flyer; los vencidos se quitan de incentivos.js. Un <b>equipo vencido con puntos activos</b> ya no se puede cotizar pero sigue en el flyer.'
    + '</div>'
    + body
    + '<div style="font-size:10px;color:var(--label3);text-align:center;margin-top:14px">Catálogo '+APP_VERSION+' · '+(CAT.ios.length+CAT.android.length)+' equipos · '+r.bonos.length+' con puntos</div>';

  ov.appendChild(modal);
  document.body.appendChild(ov);
  document.body.style.overflow = 'hidden';
  var cb = document.getElementById('vig-close');
  if(cb) cb.onclick = function(){ ov.remove(); document.body.style.overflow=''; };
}

// ── [v1.11.62] TELEMETRÍA DE ADOPCIÓN ───────────────────────────────────────
// Por qué existe: la app la usan ~2,000 asesores y no había NINGUNA forma de
// saber quién la abre. Sin ese dato no se puede distinguir "la tienda no vende
// porque la app no le sirve" de "la tienda no vende porque nadie la abrió" —
// y son dos problemas con soluciones opuestas.
//
// QUÉ SE GUARDA (3 campos en el doc del propio empleado, sin colección nueva):
//   uso_ultima  — fecha (YYYY-MM-DD) de la última apertura
//   uso_dias    — cuántos días distintos ha abierto la app
//   uso_version — versión con la que abrió la última vez (detecta gente atorada)
//
// QUÉ NO SE GUARDA, A PROPÓSITO: qué equipos consultó, a qué hora, cuántas veces
// al día, ni desde dónde. El objetivo es medir ADOPCIÓN por tienda para saber
// dónde falta acompañamiento. En cuanto una herramienta se siente como
// vigilancia, la gente deja de usarla y se pierden las dos cosas: el dato y la
// herramienta. Un contador de días alcanza para lo que se necesita decidir.
//
// COSTO: 1 escritura por asesor por día (~2,000/día). El candado vive en
// localStorage, así que si ya se registró hoy ni siquiera se intenta la red.
const USO_KEY = 'primemx_uso_dia';
const USO_DESDE = '2026-07-16';   // fecha en que arrancó el registro (v1.11.62)

async function registrarUso(){
  try{
    if(!asesorData || !asesorData.attuid) return;
    const hoy = new Date().toISOString().slice(0,10);
    let ultimo = null;
    try{ ultimo = localStorage.getItem(USO_KEY); }catch(e){}
    if(ultimo === hoy) return;              // ya quedó registrado hoy
    if(!navigator.onLine) return;           // sin red: se registra el próximo día que abra
    await loadFirebase();
    const ref = firestoreFns.doc(firestoreDB, 'empleados', String(asesorData.attuid).toUpperCase());
    await firestoreFns.setDoc(ref, {
      uso_ultima: hoy,
      uso_dias: firestoreFns.increment(1),
      uso_version: APP_VERSION
    }, { merge: true });
    try{ localStorage.setItem(USO_KEY, hoy); }catch(e){}
  }catch(e){
    // Nunca romper la app por telemetría: si falla, se pierde el dato del día.
    console.warn('[uso] no se registró:', e && e.message);
  }
}

// Carga la gente en alcance con la MISMA lógica que la pantalla de Accesos
// (por tiendas asignadas, o por regiones si es director). No inventa consultas.
async function _usoCargarGente(){
  await loadFirebase();
  const col = firestoreFns.collection(firestoreDB, 'empleados');
  const arr = [];
  const tiendas = _meTiendas();
  const regs = _misRegiones();
  const push = function(qs){ qs.forEach(function(s){ const d = s.data()||{}; d.attuid = s.id; arr.push(d); }); };
  if(tiendas.length){
    for(let i=0;i<tiendas.length;i+=10){
      const ch = tiendas.slice(i,i+10);
      push(await firestoreFns.getDocs(firestoreFns.query(col, firestoreFns.where('tienda','in',ch))));
    }
  } else if(regs.length){
    for(let i=0;i<regs.length;i+=10){
      const ch = regs.slice(i,i+10);
      push(await firestoreFns.getDocs(firestoreFns.query(col, firestoreFns.where('region','in',ch))));
    }
  }
  return arr;
}

function _usoDiasDesde(fecha){
  if(!fecha) return null;
  const now = new Date(); now.setHours(0,0,0,0);
  return Math.round((now - new Date(String(fecha).slice(0,10) + 'T00:00:00')) / (1000*60*60*24));
}

function updateAdopcionCard(){
  const card = document.getElementById('uso-home-card');
  if(card) card.style.display = _vigPuedeVer() ? 'flex' : 'none';
}

async function openAdopcion(){
  if(!_vigPuedeVer()) return;
  const previo = document.getElementById('uso-overlay');
  if(previo) previo.remove();

  const ov = document.createElement('div');
  ov.id = 'uso-overlay';
  ov.style.cssText = 'position:fixed;top:0;left:0;right:0;bottom:0;background:rgba(0,0,0,0.65);z-index:2147483647;display:flex;align-items:flex-end;justify-content:center;overflow:hidden';
  ov.onclick = function(){ ov.remove(); document.body.style.overflow=''; };
  const modal = document.createElement('div');
  modal.style.cssText = 'background:var(--surface);color:var(--label);border-radius:18px 18px 0 0;width:100%;max-width:500px;max-height:90vh;overflow-y:auto;padding:20px;box-shadow:0 -4px 20px rgba(0,0,0,0.3)';
  modal.onclick = function(e){ e.stopPropagation(); };
  modal.innerHTML = '<div style="text-align:center;padding:30px;color:var(--label3);font-size:13px">Cargando equipo…</div>';
  ov.appendChild(modal);
  document.body.appendChild(ov);
  document.body.style.overflow = 'hidden';

  let gente = [];
  try{ gente = await _usoCargarGente(); }
  catch(e){
    modal.innerHTML = '<div style="text-align:center;padding:30px;color:#FF3B30;font-size:13px">No se pudo cargar el equipo.<br><span style="font-size:11px;color:var(--label3)">'+(e&&e.message||'')+'</span></div>';
    return;
  }
  gente = gente.filter(function(d){ return d.activo !== false; });

  const esc = function(s){ return String(s).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;'); };
  const tiendas = {};
  gente.forEach(function(d){
    const t = d.tienda || '(sin tienda)';
    if(!tiendas[t]) tiendas[t] = { nombre:t, total:0, a7:0, a30:0, nunca:0 };
    const g = tiendas[t];
    g.total++;
    const dias = _usoDiasDesde(d.uso_ultima);
    if(dias === null) g.nunca++;
    else { if(dias <= 7) g.a7++; if(dias <= 30) g.a30++; }
  });
  const lista = Object.keys(tiendas).map(function(k){ return tiendas[k]; });
  // Peor adopción primero: es donde hay que actuar.
  lista.sort(function(a,b){ return (a.a7/a.total) - (b.a7/b.total) || b.total-a.total; });
  const tot = gente.length;
  const totA7 = lista.reduce(function(s,g){ return s+g.a7; }, 0);
  const pct = tot ? Math.round(totA7*100/tot) : 0;

  let h = '<div style="display:flex;align-items:center;justify-content:space-between;margin-bottom:12px">'
        +   '<div style="font-size:18px;font-weight:700">Adopción</div>'
        +   '<button id="uso-close" style="background:none;border:none;font-size:22px;cursor:pointer;color:var(--label3);padding:0 4px;line-height:1">✕</button>'
        + '</div>';
  h += '<div style="font-size:11px;color:var(--label3);background:rgba(0,122,255,0.08);border-radius:8px;padding:8px 10px;margin-bottom:12px;line-height:1.4">'
     +   'El registro arrancó el <b>'+USO_DESDE+'</b> con v1.11.62. Todos aparecen como <b>sin registro</b> hasta que abran esta versión — el dato se vuelve confiable en una o dos semanas.'
     + '</div>';
  h += '<div style="display:flex;align-items:baseline;gap:8px;margin-bottom:2px">'
     +   '<div style="font-size:32px;font-weight:800;color:'+(pct>=60?'#34C759':pct>=30?'#FF9500':'#FF3B30')+'">'+pct+'%</div>'
     +   '<div style="font-size:12px;color:var(--label3)">'+totA7+' de '+tot+' asesores abrieron la app en los últimos 7 días</div>'
     + '</div>';
  h += '<div style="font-size:11px;font-weight:700;color:var(--label3);text-transform:uppercase;letter-spacing:.6px;margin:18px 0 4px">Por tienda ('+lista.length+')</div>';
  lista.forEach(function(g){
    const p = g.total ? Math.round(g.a7*100/g.total) : 0;
    const c = p>=60?'#34C759':p>=30?'#FF9500':'#FF3B30';
    h += '<div style="padding:10px 0;border-bottom:1px solid rgba(128,128,128,0.14)">'
      +    '<div style="display:flex;justify-content:space-between;align-items:center;gap:10px">'
      +      '<div style="font-size:13px;font-weight:600;min-width:0;white-space:nowrap;overflow:hidden;text-overflow:ellipsis">'+esc(g.nombre)+'</div>'
      +      '<div style="font-size:13px;font-weight:700;color:'+c+';flex-shrink:0">'+p+'%</div>'
      +    '</div>'
      +    '<div style="height:5px;border-radius:3px;background:rgba(128,128,128,0.18);margin:6px 0 4px;overflow:hidden"><div style="height:100%;width:'+p+'%;background:'+c+'"></div></div>'
      +    '<div style="font-size:11px;color:var(--label3)">'+g.a7+' activos 7d · '+g.a30+' activos 30d · '+g.total+' asesores'+(g.nunca?' · <span style="color:#FF9500">'+g.nunca+' sin registro</span>':'')+'</div>'
      +  '</div>';
  });
  if(!lista.length) h += '<div style="text-align:center;padding:26px;color:var(--label3);font-size:13px">No hay tiendas en tu alcance.</div>';
  h += '<div style="font-size:10px;color:var(--label3);text-align:center;margin-top:14px;line-height:1.5">Mide <b>adopción</b>, no productividad ni horario.<br>Solo se registra el día de apertura, nunca qué se consultó.</div>';
  modal.innerHTML = h;
  const cb = document.getElementById('uso-close');
  if(cb) cb.onclick = function(){ ov.remove(); document.body.style.overflow=''; };
}


// ── EQUIPOS DEL MOMENTO V2 ──────────────────────────────────────────────────

// [v1.73.0] Pestañas por plan y tarjeta estilo hoja AT&T. Los datos no cambian:
// la RESERVA de 15 por plan de catalog.js se filtra por vigencia y se corta a 8
// ([v1.11.61]); "Enganche máx: $X" sin variantes, como siempre.
var _momPlan = 'Plata';
function initMomento(){
  const el=document.getElementById('momento-cards');
  if(!el) return;
  const all=[...CAT.ios,...CAT.android];
  const vigentes=function(plan){ return (MOMENTO_BY_PLAN[plan]||[]).filter(function(m){return isVigent(m.id);}).slice(0,8); };
  const planes=MOMENTO_PLANS.filter(function(p){ return vigentes(p.name).length && planVis(p.name); });
  if(!planes.length){ el.innerHTML=''; return; }
  if(!planes.some(function(p){return p.name===_momPlan;})) _momPlan=planes[0].name;
  const v=planVis(_momPlan);
  let h='<div class="hv3-tabs" role="tablist" aria-label="Plan">';
  planes.forEach(function(p){
    h+='<button type="button" role="tab" class="hv3-tab '+planVis(p.name).cls+'" aria-selected="'+(p.name===_momPlan)+'" onclick="momentoTab(\''+p.name+'\')">'+p.name+'</button>';
  });
  h+='</div>';
  h+='<div class="hv3-planhead '+v.cls+'">'+wordmarkHTML(_momPlan,30)+'<span>'+v.gb+' GB | $'+v.renta.toLocaleString('es-MX')+' al mes</span></div>';
  h+='<div class="hv3-mtrack">';
  vigentes(_momPlan).forEach(function(m){
    h+=_mcardHTML({id:m.id, plazo:m.plazo, promo:m.promo, contado:m.contado, desc:m.desc, eng:m.max_eng}, _momPlan);
  });
  h+='</div>';
  el.innerHTML=h;
}
function momentoTab(plan){ _momPlan=plan; initMomento(); }
// [v1.73.14] Tarjeta de Equipos del momento, compartida con Ajustados a crédito.
// x = {id, plazo, promo, contado, desc (el % que se muestra), eng (enganche máx)}.
function _mcardHTML(x, plan){
  var dev=CAT.android.concat(CAT.ios).find(function(d){return d.id===x.id;});
  if(!dev) return '';
  var v=planVis(plan), os=CAT.ios.some(function(d){return d.id===x.id;})?'ios':'android';
  var mon=fmtMoneda(x.promo), vg=vigLargo(x.id), h='';
  h+='<article class="hv3-mcard '+v.cls+'" onclick="abrirMomento(\''+os+'\',\''+x.id+'\',\''+plan+'\','+x.plazo+')">';
  h+='<div class="hv3-mfoto">'+fotoHTML(x.id)+ptsPastilla(x.id)+'</div>';
  h+='<div class="hv3-mname"><b>'+dev.name+'</b>'+checkHTML(16)+'</div>';
  h+='<span class="hv3-msub">'+(dev.storage?dev.storage+' · ':'')+x.plazo+' meses</span>';
  h+='<div class="hv3-mprecio"><div class="hv3-mprecio-txt">';
  h+=x.promo===0?'<span class="hv3-incl">INCLUIDO</span>':'<span class="hv3-precio">'+mon.ent+'<small>'+mon.dec+'</small></span>';
  if(x.desc>0) h+='<span class="hv3-antes">Antes $'+x.contado.toLocaleString('es-MX')+'</span>';
  h+='</div>'+(x.desc>0?selloHTML(x.desc,50):'')+'</div>';
  h+='<span class="hv3-eng">Enganche máx: <b>$'+x.eng.toLocaleString('es-MX')+'</b></span>';
  h+='<span class="hv3-eng">Mensualidad: <b>$'+mensualidadMax(x.promo, x.contado, v.renta, x.plazo).toLocaleString('es-MX')+'</b></span>';
  h+='<div class="hv3-mpie"><span class="hv3-vig'+(vg.ultimo?' urg':'')+'">'+vg.txt+'</span></div>';
  h+='</article>';
  return h;
}
// [v1.73.14] AJUSTADOS A CRÉDITO: pestañas por plan; 8 equipos con 50% de
// descuento o menos, del enganche más bajo al más alto (creditoEquipos).
// [v1.73.15] Sin selector de plazo: cada tarjeta trae su mejor plazo.
var _credPlan = 'Plata';
function initCredito(){
  var el=document.getElementById('credito-cards');
  if(!el) return;
  var planes=MOMENTO_PLANS.filter(function(p){ return planVis(p.name); });
  if(!planes.length){ el.innerHTML=''; return; }
  if(!planes.some(function(p){ return p.name===_credPlan; })) _credPlan=planes[0].name;
  var v=planVis(_credPlan), lista=creditoEquipos(_credPlan);
  var h='<p class="hv3-cred-nota">50% de descuento o menos</p>';
  h+='<div class="hv3-tabs" role="tablist" aria-label="Plan">';
  planes.forEach(function(p){
    h+='<button type="button" role="tab" class="hv3-tab '+planVis(p.name).cls+'" aria-selected="'+(p.name===_credPlan)+'" onclick="creditoTab(\''+p.name+'\')">'+p.name+'</button>';
  });
  h+='</div>';
  h+='<div class="hv3-planhead '+v.cls+'">'+wordmarkHTML(_credPlan,30)+'<span>'+v.gb+' GB | $'+v.renta.toLocaleString('es-MX')+' al mes</span></div>';
  if(!lista.length){
    h+='<p class="hv3-cred-vacio">Sin equipos con 50% de descuento o menos en '+_credPlan+'</p>';
  } else {
    h+='<div class="hv3-mtrack">';
    lista.forEach(function(x){ h+=_mcardHTML({id:x.id, plazo:x.plazo, promo:x.promo, contado:x.contado, desc:x.pct, eng:x.eng}, _credPlan); });
    h+='</div>';
  }
  el.innerHTML=h;
}
function creditoTab(plan){ _credPlan=plan; initCredito(); }
// [v1.72.20] La tarjeta abre la ficha en SU plan y plazo. Antes abría en
// Azul 1 a 24 meses y el precio no coincidía con el de la tarjeta.
function abrirMomento(os,id,plan,plazo){
  showCatalog(os);
  setTimeout(function(){
    showFicha(id);
    setTimeout(function(){
      // [v1.73.23] Planes ya no es pestaña: plan, plazo y precio van fijos arriba.
      if(document.querySelector('.plan-chip[data-plan="'+plan+'"]')) selectPlan(plan);
      const b=[...document.querySelectorAll('.plazo-btn')].find(function(x){return parseInt(x.textContent,10)===plazo;});
      if(b) setPlazo(plazo,b);
    },100);
  },150);
}

// <reco-puro> ─────────────────────────────────────────────────────────────────
// [v1.73.0] INICIO ANDROID — lógica sin DOM de la campaña del inicio y de la
// Recomendación por presupuesto. Todo se deriva al momento de PRICES, VIGENCY,
// CAT y PLANS_DATA: cero datos nuevos en catalog.js. El precio sale de
// resolvePrice (misma regla que ficha y flyer), el % de pctMostrar y el
// enganche máx de la regla de siempre: 3 rentas con 70 % o más; si no, 50 %.
// tests/inicio-android.test.js carga SOLO este bloque en node: aquí no va DOM.
var PLAN_VIS = {
  'Azul 1':   {cls:'pw-azul',     g1:'#2F9BEA', g2:'#0B5CAD', ink:'#0B5CAD'},
  'Azul 2':   {cls:'pw-azul',     g1:'#2F9BEA', g2:'#0B5CAD', ink:'#0B5CAD'},
  'Azul 3':   {cls:'pw-azul',     g1:'#2F9BEA', g2:'#0B5CAD', ink:'#0B5CAD'},
  'Plata':    {cls:'pw-plata',    g1:'#8E9AA8', g2:'#4E5B69', ink:'#4E5B69'},
  'Oro':      {cls:'pw-oro',      g1:'#C99A1B', g2:'#8A5A00', ink:'#8A5A00'},
  'Black':    {cls:'pw-black',    g1:'#3A3A3A', g2:'#0A0A0A', ink:'#111111'},
  'Platino':  {cls:'pw-platino',  g1:'#9A93B3', g2:'#4C4570', ink:'#4C4570'}
};
var MESES_LARGOS = ['enero','febrero','marzo','abril','mayo','junio','julio','agosto','septiembre','octubre','noviembre','diciembre'];

// Planes de la recomendación, en el orden de PLANS_DATA (Titanio y Platino + no tienen visual:
// quedan fuera; son de iPhone y la recomendación es de Android).
function recoPlanes(){
  return PLANS_DATA.filter(function(p){ return PLAN_VIS[p.name]; }).map(function(p){ return p.name; });
}
function planVis(nombre){
  var v = PLAN_VIS[nombre];
  var p = PLANS_DATA.find(function(x){ return x.name === nombre; });
  if(!v || !p) return null;
  return {nombre:nombre, gb:p.gb, renta:p.renta, cls:v.cls, g1:v.g1, g2:v.g2, ink:v.ink};
}
// Oferta de un equipo en un plan y plazo, con las mismas reglas de la ficha.
function ofertaPlan(id, plan, plazo){
  var info = PRICES[id];
  var pv = planVis(plan);
  if(!info || !info.contado || !pv) return null;
  var promo = resolvePrice(id, plan, plazo);
  if(promo === null || promo === undefined) return null;
  var desc = (1 - promo / info.contado) * 100;
  return {
    plan: plan, plazo: Number(plazo), promo: promo, contado: info.contado,
    pct: pctMostrar(desc),
    eng: desc >= 70 ? pv.renta * 3 : Math.round(promo * 0.5),
    incluido: promo === 0
  };
}
// [v1.73.8] Mensualidad con el enganche máximo = renta del plan + lo que queda
// del equipo entre el plazo (redondeado, como la cotización). Con 70% o más de
// descuento el máximo son 3 rentas en GARANTÍA y no bajan el equipo; abajo de
// 70% el enganche máximo (50%) sí. Equipo incluido = solo el plan.
function mensualidadMax(promo, contado, renta, plazo){
  var resto = (1 - promo / contado) * 100 >= 70 ? promo : promo - Math.round(promo * 0.5);
  return renta + Math.round(Math.max(0, resto) / Number(plazo));
}
// "Moto Edge 60 Pro + Watch" y "Moto Edge 60 Pro" son el mismo modelo para el cliente.
function modeloBase(nombre){
  return String(nombre || '').replace(/\s*\+.*$/, '').trim();
}
function recoParseMonto(texto){
  var d = String(texto == null ? '' : texto).split('.')[0].replace(/\D/g, '');
  return d ? parseInt(d, 10) : 0;
}
function _porId(x, y){ return x.d.id < y.d.id ? -1 : (x.d.id > y.d.id ? 1 : 0); }
// Ya ordenados: deja el primero de cada modelo y arma la salida pública.
function _unoPorModelo(cand){
  var visto = {}, out = [];
  cand.forEach(function(x){
    var k = modeloBase(x.d.name);
    if(visto[k]) return;
    visto[k] = true;
    out.push({id:x.d.id, nombre:x.d.name, capacidad:x.d.storage || '', contado:x.c, a:x.a, b:x.b});
  });
  return out;
}
// Criterio de la Calculadora (calcBudget) con los 2 planes y el plazo que elige
// el asesor: entra lo que alcanza con el enganche en LOS DOS planes y gana lo que
// queda más cerca del monto. Empate: mayor precio de lista. Un modelo por tarjeta.
function recoCalcular(monto, planA, planB, plazo, marca){
  var orden = recoPlanes();
  var par = [planA, planB].sort(function(x, y){ return orden.indexOf(x) - orden.indexOf(y); });
  var m = Number(monto) || 0;
  var cand = [], minimo = null;
  CAT.android.forEach(function(d){
    if(!isVigent(d.id)) return;
    if(marca && d.brand !== marca) return; // [v1.73.2] filtro por marca ('' = todas)
    var a = ofertaPlan(d.id, par[0], plazo), b = ofertaPlan(d.id, par[1], plazo);
    if(!a || !b) return;
    var req = Math.max(a.eng, b.eng);
    if(minimo === null || req < minimo) minimo = req;
    if(m <= 0 || a.eng > m || b.eng > m) return;
    // Puntaje de la Calculadora promediado en los 2 planes: 1 - (2m - (a+b)) / 2m.
    // Con el monto fijo ordena igual que la suma de enganches, que es entera:
    // así dos equipos igual de cerca empatan de verdad (sin ruido de decimales).
    cand.push({d:d, a:a, b:b, s:a.eng + b.eng, c:a.contado});
  });
  cand.sort(function(x, y){ return (y.s - x.s) || (y.c - x.c) || _porId(x, y); });
  return {planes:par, lista:_unoPorModelo(cand), minimo:minimo};
}
// [v1.73.2] Marcas con al menos un Android vigente, en orden alfabético (para el filtro).
function recoMarcas(){
  var m = {};
  CAT.android.forEach(function(d){ if(isVigent(d.id)) m[d.brand] = true; });
  return Object.keys(m).sort();
}
// "XIAOMI" → "Xiaomi" para los botones del filtro.
function marcaNombre(b){
  return String(b || '').toLowerCase().replace(/(^|\s)\S/g, function(c){ return c.toUpperCase(); });
}
// Campaña del inicio: los Android más nuevos (estatus NPI de la lista de precios),
// del mayor al menor precio de lista, en Plata y Oro a 36 meses.
function campanaEquipos(){
  var cand = [];
  CAT.android.forEach(function(d){
    if(d.status !== 'NPI' || !isVigent(d.id)) return;
    // [v1.73.3] Diego puede sacar un NPI de la campaña sin ocultarlo del catálogo.
    if(typeof CAMPANA_FUERA !== 'undefined' && CAMPANA_FUERA.indexOf(d.id) >= 0) return;
    var a = ofertaPlan(d.id, 'Plata', 36), b = ofertaPlan(d.id, 'Oro', 36);
    if(!a || !b) return;
    cand.push({d:d, a:a, b:b, c:a.contado});
  });
  cand.sort(function(x, y){ return (y.c - x.c) || _porId(x, y); });
  var lista = _unoPorModelo(cand).map(function(x){ x.os = 'android'; return x; });
  // [v1.73.42] PORTADA: un equipo fijo al frente, con sus propios planes y plazo
  // (CAMPANA_PORTADA en catalog.js; 12-dic: iPhone 15 en Black y Platino a 36).
  // Si vence, se oculta o le falta precio en alguno de los dos planes, no sale y
  // la campaña sigue como siempre.
  var po = (typeof CAMPANA_PORTADA !== 'undefined') ? CAMPANA_PORTADA : null;
  if(po && po.id && isVigent(po.id)){
    var esIos = CAT.ios.some(function(d){ return d.id === po.id; });
    var dp = (esIos ? CAT.ios : CAT.android).filter(function(d){ return d.id === po.id; })[0];
    var pls = po.planes || ['Plata', 'Oro'], pz = po.plazo || 36;
    var pa = dp ? ofertaPlan(po.id, pls[0], pz) : null, pb = dp ? ofertaPlan(po.id, pls[1], pz) : null;
    if(dp && pa && pb){
      var kp = modeloBase(dp.name);
      lista = [{id:dp.id, nombre:dp.name, capacidad:dp.storage || '', contado:pa.contado, a:pa, b:pb, os:esIos ? 'ios' : 'android'}]
        .concat(lista.filter(function(x){ return modeloBase(x.nombre) !== kp; }));
    }
  }
  return lista;
}
// [v1.73.14] AJUSTADOS A CRÉDITO. Crédito condiciona a equipos con 50% de
// descuento o menos: Android vigentes cuyo descuento EXACTO es de 50% o menos
// (Diego: 50.3% ya no entra aunque se vea -50%). Con ese descuento el enganche
// máximo es el 50% del precio.
// [v1.73.15] Sin selector de plazo, como Equipos del momento: cada equipo toma
// el plazo con su enganche más bajo (empate: menor precio) entre los que siguen
// en 50% o menos. Del enganche más bajo al más alto; un modelo por tarjeta; 8.
function creditoEquipos(plan, n){
  var cand = [];
  CAT.android.forEach(function(d){
    if(!isVigent(d.id)) return;
    var mejor = null;
    [24, 30, 36].forEach(function(z){
      var o = ofertaPlan(d.id, plan, z);
      if(!o || o.incluido || (1 - o.promo / o.contado) * 100 > 50) return;
      if(!mejor || o.eng < mejor.eng || (o.eng === mejor.eng && o.promo < mejor.promo)) mejor = o;
    });
    if(mejor) cand.push({d:d, o:mejor});
  });
  cand.sort(function(x, y){ return (x.o.eng - y.o.eng) || (x.o.promo - y.o.promo) || _porId(x, y); });
  var visto = {}, out = [];
  cand.forEach(function(x){
    var k = modeloBase(x.d.name);
    if(visto[k]) return;
    visto[k] = true;
    out.push({id:x.d.id, nombre:x.d.name, capacidad:x.d.storage || '', plan:plan, plazo:x.o.plazo,
              promo:x.o.promo, contado:x.o.contado, pct:x.o.pct, eng:x.o.eng});
  });
  return out.slice(0, n || 8);
}
function vigLargo(id){
  var v = VIGENCY[id];
  if(!v || v === 'indefinido') return {txt:'Vigente hasta nuevo aviso', ultimo:false};
  var p = String(v).split('-');
  var txt = 'Vigente al ' + parseInt(p[2], 10) + ' de ' + MESES_LARGOS[parseInt(p[1], 10) - 1];
  var ultimo = daysLeft(id) === 0;
  return {txt: txt, ultimo: ultimo};   // [v1.73.28] solo la vigencia, sin "· último día"
}
function fmtMoneda(n){
  var s = Number(n || 0).toLocaleString('es-MX', {minimumFractionDigits:2, maximumFractionDigits:2});
  var k = s.lastIndexOf('.');
  return {ent:'$' + s.slice(0, k), dec:s.slice(k)};
}
// [v1.73.23] REDISEÑO COMPACTO (catálogo, ficha y cotización) — cálculo sin DOM.
// Debajo del nombre en el catálogo: la marca solo si el nombre no la trae
// ("Oppo A5" ya la dice; "Pixel 10" no) y no hay una marca elegida en el filtro.
// En iOS todo es Apple; en la cuadrícula de 3 columnas no cabe: solo la capacidad.
function catSub(d, os, sinMarca){
  var n = String(d && d.name || '').toLowerCase(), b = String(d && d.brand || '');
  var conMarca = !sinMarca && os !== 'ios' && b && n.indexOf(b.toLowerCase()) < 0;
  return (conMarca ? b + ' · ' : '') + (d && d.storage || '');
}
// Colores del plan (wordmark, chips): los de PLAN_VIS y, para los planes de
// iPhone que no tienen visual (Platino +, Titanio), clases propias del CSS.
var PLAN_CLS_EXTRA = {'Platino +':'pw-platinomas', 'Titanio':'pw-titanio'};
function planCls(nombre){
  return (PLAN_VIS[nombre] && PLAN_VIS[nombre].cls) || PLAN_CLS_EXTRA[nombre] || '';
}
// Números de la tarjeta de precio de la ficha, con las reglas de siempre:
// 70% o más de descuento = de 1 a 3 rentas en garantía (no bajan el equipo);
// abajo de 70% = enganche hasta 50% del precio promo. Sin enganche, el equipo
// completo se reparte en el plazo.
function fichaOferta(promo, contado, renta, plazo){
  var desc = (1 - promo / contado) * 100, alto = desc >= 70;
  return {
    pct: pctMostrar(desc), incluido: promo === 0, alto: alto,
    engMax: alto ? renta * 3 : Math.round(promo * 0.5),
    rentaMin: renta, rentaMax: renta * 3,
    mensualidad: mensualidadMax(promo, contado, renta, plazo),
    mensualSinEng: renta + Math.round(promo / Number(plazo))
  };
}
// </reco-puro> ────────────────────────────────────────────────────────────────

// ── [v1.73.0] INICIO ANDROID — render (usa el bloque <reco-puro>) ───────────
var ICO_ESCUDO='<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 3l7 3v6c0 4.5-3 7.5-7 9-4-1.5-7-4.5-7-9V6z"/><path d="M9 12l2 2 4-4"/></svg>';
var ICO_FLECHA='<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5 12h14"/><path d="M13 6l6 6-6 6"/></svg>';
var ICO_COMPARTIR='<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 12v7a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-7"/><path d="M16 6l-4-4-4 4"/><path d="M12 2v13"/></svg>';
var ICO_CHEVRON='<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M6 9l6 6 6-6"/></svg>';
function checkHTML(px){
  px=px||16;
  return '<svg class="hv3-check" width="'+px+'" height="'+px+'" viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="11" fill="#1D8CF0"/><path d="M7 12.5l3.2 3.2L17 9" fill="none" stroke="#FFFFFF" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"/></svg>';
}
// <sello>
// [v1.73.4] Sello de descuento: estrella roja de 24 picos con borde oscuro, el
// porcentaje en extra negrita y DESCUENTO abajo (el ejemplo de Diego). Forma y
// texto van dentro del SVG para que la hoja de WhatsApp (html2canvas) lo dibuje
// igual que la pantalla.
var SELLO_FUENTE="-apple-system, system-ui, 'SF Pro Display', Roboto, 'Helvetica Neue', Arial, sans-serif";
function _selloEstrella(rExt, rInt, dy){
  var p=[];
  for(var i=0;i<48;i++){
    var r=i%2?rInt:rExt, a=Math.PI*i/24-Math.PI/2;
    p.push((32+r*Math.cos(a)).toFixed(1)+','+(32+dy+r*Math.sin(a)).toFixed(1));
  }
  return p.join(' ');
}
var SELLO_EXT=_selloEstrella(31,27.2,0), SELLO_SOMBRA=_selloEstrella(31,27.2,1.4), SELLO_INT=_selloEstrella(27.6,24.2,0);
var _selloN=0, _selloMedidor=null, _selloAnchos={};
// Ancho de t a 100 px con la letra del teléfono; sin canvas, un estimado.
function _selloAncho100(t){
  if(_selloAnchos[t]) return _selloAnchos[t];
  var w=t.length*66;
  try{
    if(!_selloMedidor) _selloMedidor=document.createElement('canvas').getContext('2d');
    _selloMedidor.font='900 100px '+SELLO_FUENTE.replace(/'/g,'"');
    w=_selloMedidor.measureText(t).width||w;
  }catch(e){}
  return (_selloAnchos[t]=w);
}
function selloHTML(pct, px){
  px=px||44;
  var t='-'+pct+'%', id='sello'+(++_selloN);
  // El porcentaje ocupa a lo más 44 de las 64 unidades: "-100%" sale más chico.
  var fs=+Math.min(20, 4400/_selloAncho100(t)).toFixed(2);
  // Las dos líneas se centran juntas en la estrella.
  var y1=+(32-(0.72*fs+8.4)/2+0.72*fs).toFixed(1), y2=+(y1+8.4).toFixed(1);
  var txt=function(y, tam, peso, extra, s){ return '<text x="32" y="'+y+'" text-anchor="middle" font-family="'+SELLO_FUENTE+'" font-weight="'+peso+'" font-size="'+tam+'" fill="#FFFFFF"'+extra+'>'+s+'</text>'; };
  return '<span class="hv3-sello" role="img" aria-label="'+pct+'% de descuento" style="width:'+px+'px;height:'+px+'px"><svg width="'+px+'" height="'+px+'" viewBox="0 0 64 64" aria-hidden="true">'
    +'<defs><linearGradient id="'+id+'" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#F2364A"/><stop offset="1" stop-color="#C8102E"/></linearGradient></defs>'
    +'<polygon points="'+SELLO_SOMBRA+'" fill="#5A0612" opacity=".22"/><polygon points="'+SELLO_EXT+'" fill="#A50D22"/><polygon points="'+SELLO_INT+'" fill="url(#'+id+')"/>'
    +txt(y1, fs, 900, ' letter-spacing="-0.4"', t)+txt(y2, 6.3, 800, ' letter-spacing="0.15"', 'DESCUENTO')+'</svg></span>';
}
// </sello>
// <puntos>
// [v1.73.7] PUNTOS DE MARCA. Los flyers de OPPO, Motorola y Honor pagan en
// puntos (incentivos.js → PUNTOS_FLYERS, por id del catálogo, solo ejecutivo).
// Fuera de las fechas del flyer no hay puntos. Con plan, solo desde Azul 3
// (INCENTIVE_ELIGIBLE_PLANS); sin plan (catálogo, ficha) se muestran siempre.
// Los puntos son para el asesor: NUNCA van en la hoja de WhatsApp, la
// cotización que se manda ni el catálogo público.
function _ptsHoy(){
  var d=new Date();
  return d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0')+'-'+String(d.getDate()).padStart(2,'0');
}
function puntosEquipo(id, plan, hoy){
  if(typeof PUNTOS_FLYERS==='undefined' || !PUNTOS_FLYERS) return 0;
  if(plan && (typeof INCENTIVE_ELIGIBLE_PLANS==='undefined' || INCENTIVE_ELIGIBLE_PLANS.indexOf(plan)<0)) return 0;
  hoy=hoy||_ptsHoy();
  for(var i=0;i<PUNTOS_FLYERS.length;i++){
    var f=PUNTOS_FLYERS[i];
    if(f && f.puntos && f.puntos[id] && hoy>=f.ini && hoy<=f.fin) return f.puntos[id];
  }
  return 0;
}
var PTS_MONEDA='<svg width="15" height="15" viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="11" fill="#FFC531"/><circle cx="12" cy="12" r="8.2" fill="none" stroke="#E39A00" stroke-width="1.4"/><path d="M12 6.8l1.6 3.3 3.6.5-2.6 2.5.6 3.6-3.2-1.7-3.2 1.7.6-3.6-2.6-2.5 3.6-.5z" fill="#E39A00"/></svg>';
function ptsPastilla(id, hoy){
  var p=puntosEquipo(id, null, hoy);
  return p ? '<span class="pts-pill" role="img" aria-label="'+p+' puntos por venta">'+PTS_MONEDA+'<b>'+p+'</b> pts</span>' : '';
}
// </puntos>
function wordmarkHTML(plan, px){
  var v=planVis(plan);
  return v ? '<span class="pw '+v.cls+'" style="font-size:'+px+'px">'+plan.toUpperCase()+'</span>' : '';
}
// El tamaño lo da el CSS de cada tarjeta. Sin foto todavía (catalog-img.js es
// diferido) va el ícono de respaldo; _onCatalogImgReady repinta al llegar.
function fotoHTML(id){
  var src=(typeof imgSrc==='function')?imgSrc(id):'';
  if(src) return '<img data-img-id="'+id+'" src="'+src+'" alt="">';
  return '<svg width="30" height="30" viewBox="0 0 24 24" fill="none" stroke="#8492A3" stroke-width="1.6" stroke-linecap="round" aria-hidden="true"><rect x="6" y="2.5" width="12" height="19" rx="2.5"/><path d="M10 18.5h4"/></svg>';
}
function columnaPlanHTML(of, variante, pxNombre){
  var v=planVis(of.plan), m=fmtMoneda(of.promo), eng='$'+of.eng.toLocaleString('es-MX');
  var precio=of.incluido?'<span class="hv3-incl">INCLUIDO</span>':'<span class="hv3-precio">'+m.ent+'<small>'+m.dec+'</small></span>';
  if(variante==='reco'){
    return '<div class="hv3-col hv3-col-reco '+v.cls+'">'+wordmarkHTML(of.plan,14)+precio+'<span class="hv3-pct">-'+of.pct+'%</span><span class="hv3-eng">Enganche máx <b>'+eng+'</b></span></div>';
  }
  return '<div class="hv3-col hv3-col-camp '+v.cls+'">'+wordmarkHTML(of.plan,pxNombre||30)+'<span class="hv3-info">'+v.gb+' GB | $'+v.renta.toLocaleString('es-MX')+'</span><span class="hv3-plazo">a '+of.plazo+' meses</span>'+precio
    +'<div class="hv3-antes-row"><span class="hv3-antes">Antes $'+of.contado.toLocaleString('es-MX')+'</span>'+(of.pct>0?selloHTML(of.pct,44):'')+'</div>'
    +'<span class="hv3-eng">Enganche máx: <b>'+eng+'</b></span>'
    +'<span class="hv3-eng">Mensualidad: <b>$'+mensualidadMax(of.promo, of.contado, v.renta, of.plazo).toLocaleString('es-MX')+'</b></span></div>';
}
function initCampana(){
  var el=document.getElementById('camp-wrap');
  if(!el) return;
  var lista=campanaEquipos();
  if(!lista.length){ el.innerHTML=''; el.hidden=true; return; }
  var h='<div class="hv3-camp-track">';
  lista.forEach(function(x){
    var vg=vigLargo(x.id);
    // [v1.73.42] Abre la ficha en el plan y plazo de la tarjeta (la portada puede ser iPhone, en Black).
    h+='<article class="hv3-camp-card" onclick="abrirMomento(\''+(x.os||'android')+'\',\''+x.id+'\',\''+x.a.plan+'\','+x.a.plazo+')">';
    h+='<div class="hv3-camp-name"><b>'+x.nombre+'</b>'+(x.capacidad?'<span>'+x.capacidad+'</span>':'')+checkHTML(18)+ptsPastilla(x.id)+'</div>';
    h+='<div class="hv3-camp-foto">'+fotoHTML(x.id)+'</div>';
    // [v1.73.42] Nombre de plan largo (PLATINO) no cabe a 30 px en 360 px de ancho:
    // las dos columnas bajan juntas a 25 px para que se vean del mismo tamaño.
    var pxN = Math.max(x.a.plan.length, x.b.plan.length) > 5 ? 25 : 30;
    h+='<div class="hv3-cols">'+columnaPlanHTML(x.a,'camp',pxN)+columnaPlanHTML(x.b,'camp',pxN)+'</div>';
    h+='<div class="hv3-camp-pie"><span class="hv3-vig'+(vg.ultimo?' urg':'')+'">'+vg.txt+'</span>';
    h+='<span class="hv3-seguro">'+ICO_ESCUDO+'Protégelo por sólo $'+getSeguroPrice(x.contado)+' al mes</span></div>';
    h+='</article>';
  });
  h+='</div>';
  if(lista.length>1){
    h+='<div class="hv3-dots" aria-hidden="true">';
    lista.forEach(function(_, i){ h+='<span class="hv3-dot'+(i===0?' on':'')+'"></span>'; });
    h+='</div>';
  }
  el.innerHTML=h;
  el.hidden=false;
  var tr=el.querySelector('.hv3-camp-track');
  if(lista.length>1) tr.addEventListener('scroll', function(){
    var paso=(tr.firstElementChild ? tr.firstElementChild.offsetWidth : tr.clientWidth)+12;
    var i=Math.round(tr.scrollLeft/Math.max(1,paso));
    el.querySelectorAll('.hv3-dot').forEach(function(d, j){ d.classList.toggle('on', j===i); });
  }, {passive:true});
}

// Estado de la Recomendación por presupuesto: lo comparten el formulario del
// inicio y la pantalla #s-reco; vive mientras la app esté abierta.
var recoState={monto:2500, planes:['Plata','Oro'], plazo:36, todos:false, marca:''}; // marca '' = todas [v1.73.2]
function _recoPickPlan(id, aria, plan, i){
  var v=planVis(plan);
  var ops=recoPlanes().map(function(p){ return '<option value="'+p+'"'+(p===plan?' selected':'')+'>'+p+'</option>'; }).join('');
  return '<div class="hv3-pick '+v.cls+'">'+wordmarkHTML(plan,18)+ICO_CHEVRON+'<select id="'+id+'" aria-label="'+aria+'" onchange="recoHomePlan('+i+',this.value)">'+ops+'</select></div>';
}
function recoHomeRender(){
  var el=document.getElementById('reco-home');
  if(!el) return;
  var s=recoState;
  var h='<div class="hv3-field"><label class="hv3-lbl" for="reco-monto-home">Enganche disponible</label>';
  h+='<div class="hv3-money"><span>$</span><input id="reco-monto-home" type="text" inputmode="numeric" autocomplete="off" value="'+(s.monto>0?s.monto.toLocaleString('es-MX'):'')+'"';
  h+=' oninput="recoState.monto=recoParseMonto(this.value)" onblur="if(recoState.monto>0)this.value=recoState.monto.toLocaleString(\'es-MX\')" onkeydown="if(event.key===\'Enter\')recoVer()"></div></div>';
  h+='<div class="hv3-field"><span class="hv3-lbl">Planes</span><div class="hv3-2col">'+_recoPickPlan('reco-plan-a','Primer plan',s.planes[0],0)+_recoPickPlan('reco-plan-b','Segundo plan',s.planes[1],1)+'</div></div>';
  h+='<div class="hv3-field"><span class="hv3-lbl">Plazo</span><div class="hv3-pick"><span>'+s.plazo+' meses</span>'+ICO_CHEVRON;
  h+='<select id="reco-plazo" aria-label="Plazo" onchange="recoState.plazo=Number(this.value);recoHomeRender()">'+[24,30,36].map(function(z){ return '<option value="'+z+'"'+(z===s.plazo?' selected':'')+'>'+z+' meses</option>'; }).join('')+'</select></div></div>';
  h+='<span class="hv3-msg" id="reco-home-msg" role="alert"></span>';
  h+='<button type="button" class="hv3-btn" onclick="recoVer()">Ver equipos'+ICO_FLECHA+'</button>';
  el.innerHTML=h;
}
// Un plan no se repite: si el asesor elige en un selector el plan del otro, se intercambian.
function recoHomePlan(i, valor){
  var p=recoState.planes.slice();
  if(p[1-i]===valor) p[1-i]=p[i];
  p[i]=valor;
  recoState.planes=p;
  recoHomeRender();
}
function recoVer(){
  var inp=document.getElementById('reco-monto-home');
  var msg=document.getElementById('reco-home-msg');
  var monto=recoParseMonto(inp?inp.value:recoState.monto);
  if(!monto){
    if(msg) msg.textContent='Escribe el enganche del cliente';
    if(inp) inp.focus();
    return;
  }
  if(msg) msg.textContent='';
  recoState.monto=monto;
  recoState.todos=false;
  // La pantalla llega en la tarea siguiente; mientras, el botón no hace nada.
  if(typeof recoRender==='function' && document.getElementById('s-reco')){ show('s-reco'); recoRender(); }
}

// Pantalla #s-reco. Los controles se repintan solo cuando cambian planes o plazo;
// al escribir el monto se repintan solo los resultados, para no mover el cursor.
function _recoCtrlRender(){
  var el=document.getElementById('reco-ctrl');
  if(!el) return;
  var s=recoState;
  var h='<div class="hv3-field"><label class="hv3-lbl" for="reco-monto">Enganche disponible</label>';
  h+='<div class="hv3-money"><span>$</span><input id="reco-monto" type="text" inputmode="numeric" autocomplete="off" value="'+(s.monto>0?s.monto.toLocaleString('es-MX'):'')+'"';
  h+=' oninput="recoSetMonto(this.value)" onblur="if(recoState.monto>0)this.value=recoState.monto.toLocaleString(\'es-MX\')"></div></div>';
  h+='<div class="hv3-field"><span class="hv3-lbl">Planes</span><div class="hv3-planes" role="group" aria-label="Planes">';
  recoPlanes().forEach(function(p){
    h+='<button type="button" class="hv3-planbtn '+planVis(p).cls+'" aria-pressed="'+(s.planes.indexOf(p)>=0)+'" onclick="recoTogglePlan(\''+p+'\')">'+p+'</button>';
  });
  h+='</div></div>';
  h+='<div class="hv3-field"><span class="hv3-lbl">Plazo</span><div class="hv3-seg" role="group" aria-label="Plazo">';
  [24,30,36].forEach(function(z){ h+='<button type="button" aria-pressed="'+(z===s.plazo)+'" onclick="recoSetPlazo('+z+')">'+z+' meses</button>'; });
  h+='</div></div>';
  // [v1.73.2] Filtro por marca: Todas + las marcas con Android vigente.
  h+='<div class="hv3-field"><span class="hv3-lbl">Marca</span><div class="hv3-marcas" role="group" aria-label="Marca">';
  [''].concat(recoMarcas()).forEach(function(b){
    h+='<button type="button" class="hv3-marcabtn" aria-pressed="'+(b===s.marca)+'" onclick="recoSetMarca(\''+b+'\')">'+(b?marcaNombre(b):'Todas')+'</button>';
  });
  h+='</div></div>';
  el.innerHTML=h;
}
function _recoResRender(){
  var el=document.getElementById('reco-res');
  if(!el) return;
  var s=recoState, r=recoCalcular(s.monto, s.planes[0], s.planes[1], s.plazo, s.marca), n=r.lista.length;
  var h='<span class="hv3-rtitulo">'+(n===0?'Sin equipos':(n===1?'1 equipo':n+' equipos'))+'</span>';
  if(n===0 && r.minimo!==null) h+='<span class="hv3-rmin">Enganche mínimo para '+r.planes[0]+' y '+r.planes[1]+': $'+r.minimo.toLocaleString('es-MX')+'</span>';
  h+='<div class="hv3-rlista">';
  (s.todos?r.lista:r.lista.slice(0,6)).forEach(function(x){
    var vg=vigLargo(x.id);
    h+='<article class="hv3-rcard" onclick="abrirMomento(\'android\',\''+x.id+'\',\''+r.planes[0]+'\','+s.plazo+')">';
    h+='<div class="hv3-rfoto">'+fotoHTML(x.id)+ptsPastilla(x.id)+'</div><div class="hv3-rinfo">';
    h+='<div class="hv3-rname"><b>'+x.nombre+'</b>'+checkHTML(16)+'</div>';
    h+='<span class="hv3-rsub">'+(x.capacidad?x.capacidad+' · ':'')+'<s>Antes $'+x.contado.toLocaleString('es-MX')+'</s></span>';
    h+='<div class="hv3-rcols">'+columnaPlanHTML(x.a,'reco')+columnaPlanHTML(x.b,'reco')+'</div>';
    h+='<span class="hv3-vig'+(vg.ultimo?' urg':'')+'">'+vg.txt+'</span>';
    h+='</div></article>';
  });
  h+='</div>';
  if(n>6 && !s.todos) h+='<button type="button" class="hv3-mas" onclick="recoVerTodos()">Ver los '+n+'</button>';
  // recoGenerarHoja llega en la tarea siguiente; mientras, el botón no hace nada.
  if(n>0) h+='<button type="button" class="hv3-btn hv3-compartir" onclick="if(typeof recoGenerarHoja===\'function\')recoGenerarHoja()">'+ICO_COMPARTIR+'Compartir por WhatsApp</button>';
  el.innerHTML=h;
}
function recoRender(){ _recoCtrlRender(); _recoResRender(); }
// Cada cambio también repinta el formulario del inicio: así recuerda lo último usado.
function recoSetMonto(texto){ recoState.monto=recoParseMonto(texto); recoState.todos=false; _recoResRender(); recoHomeRender(); }
function recoTogglePlan(nombre){
  var p=recoState.planes;
  if(p.indexOf(nombre)>=0) return;
  recoState.planes=[p[1], nombre];
  recoState.todos=false;
  recoRender(); recoHomeRender();
}
function recoSetPlazo(z){ recoState.plazo=Number(z); recoState.todos=false; recoRender(); recoHomeRender(); }
function recoVerTodos(){ recoState.todos=true; _recoResRender(); }
function recoSetMarca(b){ recoState.marca=b||''; recoState.todos=false; recoRender(); }

// ── [v1.73.0] HOJA PARA WHATSAPP ─────────────────────────────────────────────
// Mismo camino del flyer de cotización (vendors.js + html2canvas + vista previa +
// navigator.share), pero NO registra cotización: el registro y los tableros son
// de 1 equipo, 1 plan y 1 plazo. _flyerModo le dice al botón de la vista previa
// qué compartir; se regresa a 'cot' al cerrar y al abrir el flyer de cotización.
var _flyerModo='cot';
var _hojaGenerando=false;
var HOJA_LEYENDA='* Pago inicial sujeto a aprobación crediticia · Consulta términos y condiciones · Precios sujetos a cambio sin previo aviso';
// Wordmark en SVG con degradado: html2canvas no pinta background-clip:text.
// Se mide con canvas en la misma fuente; si no cabe en la columna (~150 px,
// p. ej. DIAMANTE), se achica la letra en vez de salirse.
var _hojaMedidor=null;
function _hojaAncho(t, fs){
  try{
    if(!_hojaMedidor) _hojaMedidor=document.createElement('canvas').getContext('2d');
    _hojaMedidor.font='900 '+fs+'px "Helvetica Neue", Helvetica, Arial, sans-serif';
    return _hojaMedidor.measureText(t).width + 0.5*(t.length-1);
  }catch(e){ return t.length*fs*0.78; }
}
function _hojaWordmark(plan){
  var v=planVis(plan), t=plan.toUpperCase(), fs=25, w=_hojaAncho(t, fs), id='hg'+plan.replace(/\s/g,'');
  if(w>146){ fs=Math.floor(fs*146/w); w=_hojaAncho(t, fs); }
  w=Math.ceil(w)+4;
  return '<svg class="hoja-pw" width="'+w+'" height="27" viewBox="0 0 '+w+' 27" aria-hidden="true"><defs><linearGradient id="'+id+'" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="'+v.g1+'"/><stop offset="1" stop-color="'+v.g2+'"/></linearGradient></defs>'
    +'<text x="0" y="23" font-family="Helvetica Neue, Helvetica, Arial, sans-serif" font-size="'+fs+'" font-weight="900" letter-spacing="0.5" fill="url(#'+id+')">'+t+'</text></svg>';
}
function _hojaColumna(of, plazo){
  var v=planVis(of.plan), m=fmtMoneda(of.promo);
  var precio=of.incluido?'<span class="hoja-incl" style="color:'+v.ink+'">INCLUIDO</span>':'<span class="hoja-precio" style="color:'+v.ink+'">'+m.ent+'<small>'+m.dec+'</small></span>';
  return '<div class="hoja-col">'+_hojaWordmark(of.plan)+'<span class="hoja-info" style="color:'+v.ink+'">'+v.gb+' GB | $'+v.renta.toLocaleString('es-MX')+'</span>'
    +'<span class="hoja-plazo">a '+plazo+' meses</span><div class="hoja-precio-row">'+precio+(of.pct>0?selloHTML(of.pct,40):'')+'</div>'
    +'<span class="hoja-antes">Antes $'+of.contado.toLocaleString('es-MX')+'</span></div>';
}
function recoHojaHTML(lista, plazo, perfil, marca){
  var h='<div class="hoja-reco">';
  // [v1.73.2] Con marca elegida, la hoja lleva la marca de título (texto, sin logotipos).
  if(marca) h+='<div class="hoja-titulo"><i></i><b>'+String(marca).toUpperCase()+'</b><i></i></div>';
  lista.forEach(function(x){
    var vg=vigLargo(x.id), src=(typeof imgSrc==='function')?imgSrc(x.id):'';
    h+='<article class="hoja-card"><div class="hoja-nombre"><b>'+x.nombre+'</b>'+(x.capacidad?'<span>'+x.capacidad+'</span>':'')+checkHTML(17)+'</div>';
    h+='<div class="hoja-cuerpo"><div class="hoja-foto">'+(src?'<img src="'+src+'" alt="">':'')+'</div>'+_hojaColumna(x.a, plazo)+_hojaColumna(x.b, plazo)+'</div>';
    h+='<div class="hoja-pie"><span class="hoja-vig'+(vg.ultimo?' urg':'')+'">'+vg.txt+'</span><span class="hoja-seg">'+ICO_ESCUDO+'Protégelo por sólo $'+getSeguroPrice(x.contado)+' al mes</span></div></article>';
  });
  var p=perfil||{}, extra=[p.sucursal, p.phone].filter(Boolean).join(' · ');
  h+='<footer class="hoja-firma">';
  if(p.name) h+='<div class="hoja-asesor"><b>'+p.name+'</b>'+(extra?'<span>'+extra+'</span>':'')+'</div>';
  h+='<div class="hoja-marca"><b>PR<i>I</i>ME<em>MX</em></b><span>Distribuidor autorizado AT&amp;T</span></div></footer>';
  h+='<p class="hoja-legal">'+HOJA_LEYENDA+'</p></div>';
  return h;
}
async function recoGenerarHoja(){
  if(_hojaGenerando) return; // doble toque: una sola imagen
  _hojaGenerando=true;
  try{
    try{ await loadVendors(); }catch(e){ alert(e.message); return; }
    _flyerModo='reco';
    var s=recoState, r=recoCalcular(s.monto, s.planes[0], s.planes[1], s.plazo, s.marca);
    var cargando=document.getElementById('flyer-preview-loading');
    var cont=document.getElementById('flyer-preview-container');
    var btn=document.getElementById('flyer-share-btn');
    cargando.innerHTML='<div>Generando imagen...</div>';
    cargando.style.display='block';
    cont.innerHTML='';
    btn.disabled=true;
    lastGeneratedBlob=null;
    document.getElementById('flyer-preview-overlay').classList.add('show');
    var render=document.getElementById('cot-flyer-render');
    render.innerHTML=recoHojaHTML(r.lista.slice(0,6), s.plazo, getPerfilEfectivo(), s.marca);
    await Promise.all(Array.from(render.querySelectorAll('img')).map(function(img){
      if(img.complete) return Promise.resolve();
      return new Promise(function(res){ img.onload=res; img.onerror=res; setTimeout(res,2000); });
    }));
    var canvas=await html2canvas(render.querySelector('.hoja-reco'), {scale:2, backgroundColor:'#FFFFFF', logging:false, useCORS:true, allowTaint:true, width:540, windowWidth:540});
    var vista=document.createElement('img');
    vista.src=canvas.toDataURL('image/png');
    vista.style.cssText='max-width:100%;border-radius:18px;box-shadow:0 10px 30px rgba(0,0,0,0.15)';
    cont.appendChild(vista);
    cargando.style.display='none';
    canvas.toBlob(function(blob){ lastGeneratedBlob=blob; btn.disabled=false; }, 'image/png');
  }catch(e){
    console.error('[hoja] falló:', e);
    var c2=document.getElementById('flyer-preview-loading');
    if(c2) c2.innerHTML='<div style="color:var(--ios-red)">Error generando imagen: '+((e&&e.message)||'desconocido')+'</div>';
  }finally{
    _hojaGenerando=false;
  }
}
async function recoCompartirHoja(){
  if(!lastGeneratedBlob){ alert('Imagen no lista'); return; }
  var nombre='recomendacion-primemx-'+(recoState.marca?recoState.marca.toLowerCase()+'-':'')+Date.now()+'.png';
  var file=new File([lastGeneratedBlob], nombre, {type:'image/png'});
  if(navigator.canShare && navigator.canShare({files:[file]})){
    try{
      await navigator.share({files:[file], title:'Equipos recomendados · Prime MX'});
      closeFlyerPreview();
      return;
    }catch(e){
      if(e && e.name==='AbortError') return; // el asesor canceló: la vista previa sigue abierta
    }
  }
  // Sin share del sistema (escritorio) o falló: se descarga.
  var url=URL.createObjectURL(lastGeneratedBlob);
  var a=document.createElement('a');
  a.href=url; a.download=nombre;
  document.body.appendChild(a); a.click(); document.body.removeChild(a);
  setTimeout(function(){ URL.revokeObjectURL(url); }, 1000);
  closeFlyerPreview();
  alert('📥 Imagen descargada\n\nAdjúntala al WhatsApp del cliente.');
}

let curOS='ios', curBrand='Todos', gridMode=true;
const cmpSet=new Set();
let curFichaId=null;
let curActiveTab='specs';

// ── STORAGE VARIANTS ─────────────────────────────────────────────────────────
let curFichaBaseId=null;
function switchStorage(variantId){
  // Find base id
  let baseId=variantId;
  for(const [bid,variants] of Object.entries(STORAGE_VARIANTS)){
    if(variants.some(v=>v[1]===variantId)){baseId=bid;break;}
  }
  curFichaBaseId=baseId;
  const savedTab=curActiveTab;
  showFicha(variantId);
  // Restore the tab the user was on
  if(savedTab!=='specs'){
    setTimeout(function(){
      const tabEl=document.querySelector('.tb[onclick*=\''+savedTab+'\']');
      if(tabEl) swTab(savedTab,tabEl);
    },0);
  }
}

let curYtUrl='';




// install hint removed

function show(id){
  document.querySelectorAll('.screen').forEach(s=>s.classList.remove('active'));
  document.getElementById(id).classList.add('active');
  if(id==='s-home'||id==='s-catalog')window.scrollTo(0,0);
  // [v1.9.23] Actualizar saludo contextual al entrar al home
  if(id==='s-home' && typeof updateGreeting === 'function'){
    updateGreeting();
  }
  // [v1.11.39] Auto-actualizacion: solo al VOLVER al inicio, no en navegaciones
  // hacia adelante (Accesos, catalogo, etc.), para no deshacer el clic del usuario
  // recargando encima. El regreso a la app (visibilitychange) tambien la aplica.
  if(id==='s-home' && typeof aplicarActualizacionSiSegura === 'function') aplicarActualizacionSiSegura('nav:'+id);
  // [v1.64] Al volver al home, los contadores se ponen al dia.
  if(id==='s-home' && typeof refrescarContadoresHome === 'function') refrescarContadoresHome();
}

// [v1.10.63] ── MANEJO DEL BOTÓN "ATRÁS" DEL TELÉFONO (patrón centinela) ──────
// El intento de v1.10.62 fallaba: sembraba UNA entrada de historial y al
// consumirla el "atrás" volvía a salir de la app. El patrón correcto y
// fiable es mantener SIEMPRE una entrada "centinela" extra: cada vez que un
// 'popstate' la consume, se repone de inmediato. Así el historial nunca se
// agota y el "atrás" del teléfono SIEMPRE lo captura la app, nunca la saca.
// (Aclaración para el usuario: esto nunca afectó cotizaciones — una vez
// generada, la cotización ya está calculada y guardada en Firestore.)
var _navListo = false;
// [v1.10.65] El "atrás" a veces sacaba de la app porque había UN SOLO
// centinela: si un re-render o navegación interna lo consumía, el siguiente
// "atrás" caía en el historial real y salía a una versión vieja. AHORA se
// mantiene un COLCHÓN de varios centinelas y un guardián que los repone, así
// nunca se agotan. Cada centinela lleva la marca tgCentinela.
var _CENTINELAS_OBJETIVO = 3;   // cuántos centinelas mantener siempre
var _centinelasPuestos = 0;     // cuántos hemos empujado nosotros
function _ponerCentinela(){
  try{
    history.pushState({tgCentinela:true, t:Date.now()}, '');
    _centinelasPuestos++;
  }catch(e){}
}
function _rellenarColchon(){
  // Repone centinelas hasta tener el objetivo.
  var faltan = _CENTINELAS_OBJETIVO - _centinelasPuestos;
  for(var i=0; i<faltan; i++) _ponerCentinela();
}
function _onBack(ev){
  // Una entrada se acaba de consumir.
  if(_centinelasPuestos > 0) _centinelasPuestos--;
  // Reponer de inmediato y rellenar el colchón completo.
  _ponerCentinela();
  _rellenarColchon();

  // 1) Hoja de plataforma abierta → cerrarla.
  var platsheet = document.getElementById('hv2-platsheet');
  if(platsheet && platsheet.classList.contains('open')){
    platsheet.classList.remove('open');
    return;
  }
  // [v1.11.92] 1.5) Visor 3D abierto → cerrarlo. Faltaba en la lista: el
  // "atrás" se lo saltaba, navegaba al home DEBAJO del visor y dejaba
  // body.overflow en 'hidden' — la app quedaba sin scroll y con la escena
  // WebGL viva consumiendo memoria. Ese era el "se traba todo".
  if(typeof _model3dAbierto==='function' && _model3dAbierto()){
    closeModel3D();
    return;
  }
  // 2) Overlay/modal abierto (cotización, vista previa flyer) → cerrarlo.
  var overlayAbierto = document.querySelector('.cot-overlay.show, .flyer-preview-overlay.show');
  if(overlayAbierto){
    overlayAbierto.classList.remove('show');
    return;
  }
  // 3) El login NO se cierra con "atrás" (dejaría al asesor sin sesión).
  var login = document.getElementById('asesor-overlay');
  if(login && login.classList.contains('show')){
    return;
  }
  // [v1.43] 3.5) Concentrado de pre-registro con ruta abierta → subir UN nivel
  // en vez de salir al home. Sin esto, el "atras" del telefono se saltaba toda
  // la ruta y el asesor perdia el lugar donde estaba parado.
  var pantallaPre = document.getElementById('s-prerregistro');
  if(pantallaPre && pantallaPre.classList.contains('active')
     && typeof _preRuta !== 'undefined' && _preRuta.length){
    preAtras();
    return;
  }
  // 4) Dentro de la app pero no en el home → ir al home.
  var actual = document.querySelector('.screen.active');
  var actualId = actual ? actual.id : 's-home';
  if(actualId !== 's-home'){
    show('s-home');
    return;
  }
  // 5) Ya en el home → no hacer nada. El "atrás" del teléfono NO saca de la
  //    app: una PWA instalada no puede cerrarse a sí misma por código (no
  //    existe API para ello), así que un diálogo "¿Salir?" sería una promesa
  //    vacía. Como WhatsApp/Instagram: el "atrás" navega dentro de la app y
  //    para cerrarla se usa el gesto del sistema. El colchón ya se repuso
  //    arriba, así que la app simplemente permanece en el home.
  return;
}
// Guardián: cada cierto tiempo verifica que el colchón esté completo. Si un
// re-render o navegación interna gastó centinelas, los repone. Esto es lo que
// hace que el "atrás" funcione SIEMPRE y no "a veces sí, a veces no".
var _guardianTimer = null;
function _iniciarGuardian(){
  if(_guardianTimer) return;
  _guardianTimer = setInterval(function(){
    if(_centinelasPuestos < _CENTINELAS_OBJETIVO) _rellenarColchon();
  }, 1000);
}
function _detenerGuardian(){
  if(_guardianTimer){ clearInterval(_guardianTimer); _guardianTimer = null; }
}
function _initNavHistory(){
  if(_navListo) return;
  _navListo = true;
  _rellenarColchon();      // poner el colchón completo de inmediato
  window.addEventListener('popstate', _onBack);
  _iniciarGuardian();
}
// [v1.10.64] Inicializar AHORA mismo — no esperar DOMContentLoaded. Si este
// script corre después de que el DOM ya cargó, ese evento nunca volvería a
// dispararse y el manejo del botón "atrás" jamás se registraría (ese era el
// bug: "el botón atrás no hace absolutamente nada"). history.pushState no
// necesita el DOM listo, así que es seguro llamarlo de inmediato.
_initNavHistory();

function goHome(){show('s-home');document.getElementById('search-in').value=''}

// [v1.10.41] HOJA SELECTORA DE PLATAFORMA — el botón "Nueva cotización" del
// home abre esta hoja para que el asesor elija iOS o Android, y de ahí al
// catálogo. Antes el botón iba directo a iOS, lo cual era un error.
// [v1.11.98] INTERRUPTOR MAESTRO DE COMISIONES.
// El esquema cambió y los cinco tableros siguen calculando con el de julio:
// mostrar números viejos a 48 ejecutivos es peor que no mostrar nada.
// Esta bandera corta TODAS las vías de entrada de una sola vez (CTA del home,
// drawer, pmdGo, router por hash y enlaces directos), así no queda ninguna
// puerta abierta por descuido.
// [v1.12.6] APAGADO. El esquema 2026 sigue en desarrollo y no está listo para
// producción. Los archivos comisiones-*.html quedan en el repo pero son
// inalcanzables desde la app.
// Para reactivar: false aquí + quitar el display:none de la entrada del
// drawer en index.html. El CTA del home NO se reactiva: por decisión de
// Diego, Comisiones vive solo en el menú hamburguesa.
window.COMISIONES_OFF = true;

function abrirComisiones(){
  if(window.COMISIONES_OFF){
    if(typeof admToast==='function') admToast('Comisiones en actualizaci\u00f3n por el nuevo esquema');
    return;
  }
  var map={asesor:'ejecutivo',gerente:'gerente',regional:'regional',director:'director',director_nacional:'dn'};
  var rol=String((typeof asesorData!=='undefined'&&asesorData&&asesorData.rol)||'asesor').toLowerCase();
  location.href='comisiones-'+(map[rol]||'ejecutivo')+'.html';
}
function abrirPlatSheet(){
  const ov=document.getElementById('hv2-platsheet');
  if(ov) ov.classList.add('open');
}
function cerrarPlatSheet(e){
  // Solo cierra si el clic fue en el fondo (overlay), no en la hoja
  if(e && e.target && !e.target.classList.contains('hv2-sheet-overlay')) return;
  const ov=document.getElementById('hv2-platsheet');
  if(ov) ov.classList.remove('open');
}
function elegirPlataforma(os){
  const ov=document.getElementById('hv2-platsheet');
  if(ov) ov.classList.remove('open');
  if(os==='servicio'){ svAbrir(); return; }   // [v1.73.33] cotización de servicio AT&T Lite
  showCatalog(os);
}

function showCatalog(os){
  curOS=os;curBrand='Todos';
  document.getElementById('cat-title').textContent=os==='ios'?'iPhone':'Android';
  document.getElementById('search-in').value='';
  _pintarVista();
  invAlAbrirCatalogo();   // [v1.73.26] inventario de la tienda (si hay) antes de pintar
  buildFilters(os);renderDevs();show('s-catalog');
}
function buildFilters(os){
  const brands=['Todos',...new Set(CAT[os].map(d=>d.brand))];
  // [v1.73.23] Botones (accesibles con teclado); el riel de escritorio sigue leyendo .fpill/.on.
  document.getElementById('fbar').innerHTML=brands.map(b=>`<button type="button" class="fpill${b==='Todos'?' on':''}" aria-pressed="${b==='Todos'}" onclick="setFilter('${b}')">${b}</button>`).join('');
}
function setFilter(b){
  curBrand=b;
  document.querySelectorAll('.fpill').forEach(p=>{p.classList.toggle('on',p.textContent===b);p.setAttribute('aria-pressed',String(p.textContent===b));});
  // [v1.73.23] La marca elegida queda a la vista dentro de la fila de marcas.
  const bar=document.getElementById('fbar'), on=bar&&bar.querySelector('.fpill.on');
  if(on){
    const br=bar.getBoundingClientRect(), r=on.getBoundingClientRect();
    if(r.right>br.right) bar.scrollLeft+=r.right-br.right+16;
    else if(r.left<br.left) bar.scrollLeft-=br.left-r.left+16;
  }
  renderDevs();
}
// [v1.73.23] La vista se elige con dos botones (cuadrícula / lista) dentro de #view-btn.
function toggleView(){
  gridMode=!gridMode;
  _pintarVista();
  renderDevs();
}
function setVista(grid){ if(gridMode!==!!grid) toggleView(); }
function _pintarVista(){
  const g=document.getElementById('view-grid'), l=document.getElementById('view-list');
  if(g) g.setAttribute('aria-pressed',String(gridMode));
  if(l) l.setAttribute('aria-pressed',String(!gridMode));
}
function dc(s){return s==='RESURTIBLE'?'dot-r':s==='INV. LIMITADO EN CANAL'?'dot-l':'dot-n'}
function bs(s){const m={RESURTIBLE:'bs-r Resurtible','INV. LIMITADO EN CANAL':'bs-l Inv. limitado',NPI:'bs-n NPI','NO RESURTIBLE':'bs-nr No resurtible'};const[c,...t]=(m[s]||'bs-r Resurtible').split(' ');return`<span class="bs ${c}">${t.join(' ')}</span>`}
// [v1.63] IMG[id] ya es una RUTA, no una data-URI. Antes esta funcion
// convertia el base64 a object URL para no meter 828 KB de texto en cada
// innerHTML; con rutas eso ya no hace falta y se devuelve tal cual.
// Se conserva el nombre y la firma porque index.html la llama.
var _imgURL = {};
function imgSrc(id){
  if(typeof IMG==='undefined' || !IMG[id]) return '';
  var v = IMG[id];
  // Tolera alias (un id que apunta a otro id) y data-URI heredadas, por si
  // algun despliegue queda a medias entre versiones.
  if(typeof v==='string' && v.indexOf('/')<0 && v.indexOf('data:')!==0 && IMG[v]) v = IMG[v];
  return v;
}
window.imgSrc = imgSrc;

function imgI(id,cls){
  // Use base64 image if available
  if(IMG[id]){
    const clsAttr=cls?(' class="'+cls+'"'):'';
    // [v1.63] lazy + async + dimensiones: el navegador baja solo las visibles
    // y reserva el espacio, asi no hay salto de maquetacion al aparecer.
    return '<img'+clsAttr+' src="'+imgSrc(id)+'" alt="" width="300" height="300"'
      +' loading="lazy" decoding="async" style="width:100%;height:100%;object-fit:contain">';
  }
  const all=[...CAT.ios,...CAT.android];
  const dev=all.find(d=>d.id===id);
  const brand=dev?dev.brand:'';
  const configs={
    APPLE:{bg:'#F5F5F7',fg:'#1C1C1E',accent:'#1C1C1E',
      icon:`<path d="M28 8.5c0 0-1.5.3-2.8 1.8-1.1 1.3-1 3.2-1 3.2s1.7-.1 3-1.7c1.2-1.4 0.8-3.3 0.8-3.3zm3.5 10c-1.8-1.1-2.5-3-2.3-4.8-1.2.1-2.3.8-3 1.5-1.2 1.2-1.9 3.1-1.9 4.9 0 2.7.9 5.4 2.3 7.4.9 1.3 2.1 2.7 3.5 2.7 1.3 0 1.9-.8 3.5-.8 1.6 0 2 .8 3.4.8 1.5 0 2.7-1.5 3.5-2.8.8-1.2 1.1-2.3 1.1-2.4 0 0-2.8-1.1-2.8-4.2 0-2.7 2.1-3.9 2.2-4-1.3-1.9-3.4-2.3-4.1-2.3-.9 0-1.8.3-2.6.7-.5.3-.6.3-.8.3z" fill="#1C1C1E"/>`},
    SAMSUNG:{bg:'#EEF2FF',fg:'#1428A0',accent:'#1428A0',
      icon:`<rect x="14" y="7" width="20" height="34" rx="4" stroke="#1428A0" stroke-width="1.5" fill="none"/><rect x="17" y="11" width="14" height="22" rx="1" fill="#1428A066"/><circle cx="24" cy="37" r="1.5" fill="#1428A0"/><line x1="20" y1="9" x2="28" y2="9" stroke="#1428A0" stroke-width="1.5" stroke-linecap="round"/>`},
    GOOGLE:{bg:'#E8F5E9',fg:'#0F9D58',accent:'#4285F4',
      icon:`<rect x="14" y="7" width="20" height="34" rx="4" stroke="#4285F4" stroke-width="1.5" fill="none"/><rect x="17" y="11" width="14" height="22" rx="1" fill="#4285F466"/><circle cx="24" cy="37" r="1.5" fill="#EA4335"/><circle cx="19" cy="9" r="1" fill="#FBBC04"/><rect x="21" y="8.5" width="6" height="1" rx=".5" fill="#0F9D58"/>`},
    MOTOROLA:{bg:'#FFF0F0',fg:'#E1000F',accent:'#E1000F',
      icon:`<rect x="14" y="7" width="20" height="34" rx="4" stroke="#E1000F" stroke-width="1.5" fill="none"/><rect x="17" y="11" width="14" height="22" rx="1" fill="#E1000F22"/><path d="M19 20 L24 16 L29 20 L29 28 L24 32 L19 28 Z" fill="#E1000F55" stroke="#E1000F" stroke-width="1"/><circle cx="24" cy="37" r="1.5" fill="#E1000F"/>`},
    HONOR:{bg:'#FFF0F0',fg:'#CF0A2C',accent:'#CF0A2C',
      icon:`<rect x="14" y="7" width="20" height="34" rx="4" stroke="#CF0A2C" stroke-width="1.5" fill="none"/><rect x="17" y="11" width="14" height="22" rx="1" fill="#CF0A2C22"/><path d="M19 21 L24 17 L29 21 L29 26 L24 30 L19 26 Z" fill="none" stroke="#CF0A2C" stroke-width="1.5"/><circle cx="24" cy="37" r="1.5" fill="#CF0A2C"/>`},
    OPPO:{bg:'#EFF6FF',fg:'#1D4ED8',accent:'#1D4ED8',
      icon:`<rect x="14" y="7" width="20" height="34" rx="4" stroke="#1D4ED8" stroke-width="1.5" fill="none"/><rect x="17" y="11" width="14" height="22" rx="1" fill="#1D4ED822"/><circle cx="24" cy="22" r="5" fill="none" stroke="#1D4ED8" stroke-width="1.5"/><circle cx="24" cy="22" r="2" fill="#1D4ED8"/><circle cx="24" cy="37" r="1.5" fill="#1D4ED8"/>`},
    XIAOMI:{bg:'#FFF7ED',fg:'#FF6900',accent:'#FF6900',
      icon:`<rect x="14" y="7" width="20" height="34" rx="4" stroke="#FF6900" stroke-width="1.5" fill="none"/><rect x="17" y="11" width="14" height="22" rx="1" fill="#FF690022"/><rect x="20" y="17" width="8" height="10" rx="2" fill="none" stroke="#FF6900" stroke-width="1.5"/><path d="M22 19 L26 22 L22 25" fill="none" stroke="#FF6900" stroke-width="1.2" stroke-linecap="round"/><circle cx="24" cy="37" r="1.5" fill="#FF6900"/>`}
  };
  const c=configs[brand]||{bg:'#F2F2F7',fg:'#8E8E93',accent:'#8E8E93',
    icon:`<rect x="14" y="7" width="20" height="34" rx="4" stroke="#8E8E93" stroke-width="1.5" fill="none"/><rect x="17" y="11" width="14" height="22" rx="1" fill="#8E8E9322"/><circle cx="24" cy="37" r="1.5" fill="#8E8E93"/>`};
  return `<svg width="100%" height="100%" viewBox="0 0 48 48" fill="none" xmlns="http://www.w3.org/2000/svg" style="background:${c.bg}">${c.icon}</svg>`;
}

// [v1.38] El buscador llamaba renderDevs() en cada pulsacion. Aun con el fix
// de object URLs, re-armar el grid completo por tecla es trabajo de mas en
// gama baja. 180 ms es imperceptible al escribir y colapsa una palabra de 7
// letras en un solo render.
var _searchT = null;
function renderDevsDebounced(){
  clearTimeout(_searchT);
  _searchT = setTimeout(renderDevs, 180);
}
window.renderDevsDebounced = renderDevsDebounced;

function renderDevs(){
  const q=document.getElementById('search-in').value.toLowerCase();
  let devs=CAT[curOS];
  if(curBrand!=='Todos') devs=devs.filter(d=>d.brand===curBrand);
  if(q) devs=devs.filter(d=>d.name.toLowerCase().includes(q)||d.brand.toLowerCase().includes(q));
  devs=devs.filter(d=>isVigent(d.id));
  // [v1.73.26] Con inventario de la tienda, por default solo lo que hay en ella.
  const _inv=typeof invFiltrando==='function' && invFiltrando();
  if(_inv) devs=devs.filter(d=>invCant(d.id)>0);
  const wrap=document.getElementById('dev-wrap');
  if(!devs.length){wrap.innerHTML='<div class="no-r">'+(_inv?'Sin equipos'+(curBrand!=='Todos'?' de '+curBrand:'')+' en el inventario de la tienda':'Sin resultados')+'</div>';updateCmpBar();return;}
  // [v1.73.27] Con el filtro de la tienda, cada color con su nombre y sus piezas; si el
  // equipo trae colores, sin la pastilla del total (sería repetir la suma).
  const _cols=function(id){ return _inv?invColoresHTML(invColores(id),'cv-cols',true):''; };
  const _pz=function(id){ const n=(typeof invActual==='function' && invActual())?invCant(id):0; return n&&!(_inv&&invColores(id).length)?'<span class="cv-pzas">'+invPzas(n)+'</span>':''; };

  // [v1.73.23] Catálogo compacto. Cuadrícula de 3 columnas: foto con Bundle,
  // círculo de comparar y puntos encima; nombre, capacidad y estatus en texto
  // (antes era un punto de color sin leyenda). Lista: un solo bloque con filas
  // de 2 renglones. La lógica (marca, búsqueda, vigentes, comparar máx. 3) es la misma.
  let h='';
  if(gridMode){
    h='<div class="cv-grid">';
    devs.forEach(function(d){
      const sel=cmpSet.has(d.id);
      h+='<div class="d-card cv-card'+(sel?' sel':'')+'" onclick="showFicha(\''+d.id+'\')">';
      h+='<div class="cv-foto">';
      h+=imgI(d.id,'');
      if(d.bundle) h+='<span class="b-bun">Bundle</span>';
      h+='<button type="button" class="cv-cmp'+(sel?' sel':'')+'" aria-pressed="'+sel+'" aria-label="Comparar '+d.name+' '+d.storage+'" onclick="event.stopPropagation();tCmp(\''+d.id+'\')"><span aria-hidden="true">'+(sel?CV_CHECK:'')+'</span></button>';
      h+=ptsPastilla(d.id);   // [v1.73.7] puntos de marca
      h+=_pz(d.id);           // [v1.73.26] piezas en la tienda
      h+='</div>';
      h+='<div class="cv-info">';
      h+='<div class="cv-nombre">'+d.name+'</div>';
      h+='<div class="cv-sub">'+catSub(d,curOS,true)+'</div>';
      if(UPCOMING_ONLY.indexOf(d.id)>=0) h+='<span class="b-up cv-prox">Próximamente</span>';
      h+=bs(d.status);
      h+=_cols(d.id);         // [v1.73.27] colores en la tienda
      h+='</div></div>';
    });
    h+='</div>';
  } else {
    h='<div class="cv-list">';
    devs.forEach(function(d){
      h+='<div class="d-row cv-row" onclick="showFicha(\''+d.id+'\')">';
      h+='<div class="cv-row-foto">'+imgI(d.id,'')+'</div>';
      h+='<div class="cv-row-info">';
      h+='<div class="cv-row-nombre">'+d.name+'</div>';
      h+='<div class="cv-chips"><span class="cv-gb">'+catSub(d,curOS,curBrand!=='Todos')+'</span>'+_pz(d.id)+bs(d.status)+ptsPastilla(d.id);
      if(d.bundle) h+='<span class="b-bun">Bundle</span>';
      h+='</div>'+_cols(d.id)+'</div>';
      h+='<svg class="cv-chev" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M9 5l7 7-7 7"/></svg></div>';
    });
    h+='</div>';
  }
  wrap.innerHTML=h;
  updateCmpBar();
}
var CV_CHECK='<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3.2" stroke-linecap="round" stroke-linejoin="round"><path d="M5 12.5l4.5 4.5L19 7.5"/></svg>';

function tCmp(id){if(cmpSet.has(id))cmpSet.delete(id);else if(cmpSet.size<3)cmpSet.add(id);renderDevs()}
function clearCmp(){cmpSet.clear();renderDevs()}
function updateCmpBar(){
  const bar=document.getElementById('cmp-bar');
  document.getElementById('cmp-lbl').textContent=`${cmpSet.size} seleccionado${cmpSet.size!==1?'s':''} de 3`;
  bar.classList.toggle('vis',cmpSet.size>0);
  // [v1.73.23] Con uno solo no hay qué comparar (goCompare pide 2): el botón se ve apagado.
  const go=bar.querySelector('.cmp-go');
  if(go) go.disabled=cmpSet.size<2;
}
function toggleFichaCmp(){
  if(!curFichaId)return;
  if(cmpSet.has(curFichaId))cmpSet.delete(curFichaId);
  else if(cmpSet.size<3)cmpSet.add(curFichaId);
  _fxCmpBtn(cmpSet.has(curFichaId));
}
// [v1.73.32] Botón Comparar de la ficha como pastilla: + sin elegir, ✓ elegido.
function _fxCmpBtn(on){
  const btn=document.getElementById('f-cmp-btn');
  if(!btn)return;
  btn.innerHTML=(on?'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5 12.5l4.5 4.5L19 7.5"/></svg>'
    :'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" aria-hidden="true"><path d="M12 5v14M5 12h14"/></svg>')+'Comparar';
  btn.classList.toggle('on',on);
  btn.setAttribute('aria-pressed',String(on));
}

function showFicha(id){
  // Reset accessories cart on new device
  if(typeof resetAccCart==='function') resetAccCart();
  curFichaBaseId=null;
  const os=CAT.ios.find(x=>x.id===id)?'ios':'android';
  const d=CAT[os].find(x=>x.id===id);
  if(!d)return;
  curFichaId=id;
  document.getElementById('f-title').textContent=d.name;
  document.getElementById('back-f').onclick=()=>show('s-catalog');
  _fxCmpBtn(cmpSet.has(id));

  const ytUrl=YT[id]||('https://www.youtube.com/results?search_query='+encodeURIComponent(d.name+' review español'));
  curYtUrl=ytUrl;

  // Build HTML using concatenation — no nested backticks
  let h='';

  // [v1.73.23] FICHA COMPACTA. Encabezado horizontal (foto a la izquierda);
  // plan, plazo, precio y Cotizar quedan fijos arriba (Planes ya no es
  // pestaña) para que Cotizar se vea sin hacer scroll; abajo las pestañas, con
  // Especificaciones primero en cuadritos de 2 columnas. Mismos ids y funciones.
  const _vc=getVigColor(VIGENCY[id]||null);
  const _vl=formatVigDate(VIGENCY[id]||null);
  // Storage selector if device has variants
  // Find variants only for the CURRENT device id (not stale global var)
  let _variants=STORAGE_VARIANTS[id]||null;
  if(!_variants){
    // Check if id is a variant of some base
    for(const bid in STORAGE_VARIANTS){
      if(STORAGE_VARIANTS[bid].some(function(v){return v[1]===id})){
        _variants=STORAGE_VARIANTS[bid];
        break;
      }
    }
  }
  h+='<div class="fx">';
  h+='<section class="fx-hero">';
  h+='<div class="fx-foto">'+imgI(id,'')+ptsPastilla(id)+'</div>';   // [v1.73.7] puntos de marca
  h+='<div class="fx-meta">';
  h+='<div class="fx-badges"><span class="fx-marca">'+d.brand+'</span>'+bsF(d.status)+'</div>';
  h+='<div class="fx-nombre">'+d.name+'</div>';
  if(!_variants || d.bundle){
    h+='<div class="fx-sub">';
    if(!_variants) h+='<span>'+d.storage+'</span>';
    if(d.bundle) h+='<span class="fx-bundle">'+d.bundle+'</span>';
    h+='</div>';
  }
  if(_variants){
    h+='<div class="storage-sel fx-cap" id="storage-sel" role="group" aria-label="Capacidad">';
    _variants.forEach(function(v){
      const isActive=v[1]===id;
      h+='<button type="button" class="storage-btn'+(isActive?' active':'')+'" aria-pressed="'+isActive+'" onclick="switchStorage(\''+v[1]+'\')">'+v[0]+'</button>';
    });
    h+='</div>';
  }
  // Sin fecha: "Sin vencimiento" a secas (antes decía "Vigente hasta Sin vencimiento").
  const _vtxt=(VIGENCY[id] && VIGENCY[id]!=='indefinido') ? 'Vigente hasta '+_vl : _vl;
  h+='<div class="fx-vig"><span class="fx-vig-dot" style="background:'+_vc+'"></span>'+_vtxt+'</div>';
  h+='</div>';
  // [v1.73.27] Colores del equipo en la tienda, discretos al pie del encabezado
  if(typeof invFichaHTML==='function') h+=invFichaHTML(id);
  h+='</section>';

  // Plan, plazo, precio y Cotizar
  h+='<section class="fx-planes">';
  h+='<div class="plan-seg fx-chips" id="plan-chips" role="group" aria-label="Plan"></div>';
  h+='<div class="plazo-seg fx-plazos" id="plazo-btns" role="group" aria-label="Plazo">';
  [24,30,36].forEach(function(z){
    h+='<button type="button" class="plazo-btn'+(z===24?' active':'')+'" onclick="setPlazo('+z+',this)">'+z+' meses</button>';
  });
  h+='</div>';
  h+='<div id="price-result"></div>';
  h+='<button type="button" class="fx-cotizar" onclick="enviarCotizacion()">Cotizar'+ICO_FLECHA+'</button>';
  h+='</section>';

  // Pestañas
  // (Escritas una por una: el panel de uso busca cada onclick en el código.)
  h+='<div class="tab-bar fx-tabs" role="tablist" aria-label="Información del equipo">';
  h+='<button type="button" role="tab" class="tb on" aria-selected="true" onclick="swTab(\'specs\',this)">Especificaciones</button>';
  h+='<button type="button" role="tab" class="tb" aria-selected="false" onclick="swTab(\'sell\',this)">Argumentos</button>';
  h+='<button type="button" role="tab" class="tb" aria-selected="false" onclick="swTab(\'sim\',this)">Similares</button>';
  h+='<button type="button" role="tab" class="tb" aria-selected="false" onclick="swTab(\'acc\',this)">Accesorios</button>';
  h+='<button type="button" role="tab" class="tb" aria-selected="false" onclick="swTab(\'tt\',this)">YouTube</button>';
  h+='</div>';
  curActiveTab='specs';

  // Specs tab
  h+='<div id="tp-specs" class="tp on">';
  // [v1.11.90] Botón 3D: va HASTA ARRIBA del panel, antes de la ficha técnica.
  // Solo se pinta si el equipo tiene entrada en MODEL3D.
  h+=_model3dBtn(id);
  // Los valores largos ocupan el ancho completo para no hacer columnas altísimas.
  h+='<div class="fx-specs">';
  Object.entries(d.specs).forEach(function(e){
    const v=String(e[1]);
    h+='<div class="fx-spec'+(v.length>38?' ancho':'')+'"><span>'+e[0]+'</span><b>'+v+'</b></div>';
  });
  h+='</div></div>';

  // Sell tab
  h+='<div id="tp-sell" class="tp">';
  h+='<div class="sell-card"><div class="sell-card-head">Argumentos clave de venta</div>';
  d.sell.forEach(function(s,i){
    h+='<div class="sell-item"><div class="sell-ico">'+ICONS[i%ICONS.length]+'</div><span class="sell-txt">'+s+'</span></div>';
  });
  h+='</div>';
  h+='<div class="sell-card" style="margin-top:10px"><div class="sell-card-head">Manejo de objeciones</div>';
  d.obj.forEach(function(o){
    h+='<div class="obj-item"><div class="obj-q">'+o.q+'</div><div class="obj-a">✓ '+o.a+'</div></div>';
  });
  h+='</div></div>';

  // Similar devices tab
  h+='<div id="tp-sim" class="tp">';
  h+='<div class="sell-card"><div class="sell-card-head">Dispositivos similares</div>';
  h+='<div id="similar-grid-'+id+'" class="similar-grid"></div>';
  h+='</div></div>';

  // Accessories tab
  h+='<div id="tp-acc" class="tp"><div id="acc-tab-content" style="padding:0 16px"></div></div>';

  // YouTube tab
  h+='<div id="tp-tt" class="tp">';
  // [v1.73.28] Solo el botón: el título y las notas repetían lo que dice el botón.
  h+='<div class="tt-section tt-solo">';
  h+='<button class="tt-btn" onclick="window.open(curYtUrl,\'_blank\')">';
  h+='<svg width="16" height="16" viewBox="0 0 90 63"><path d="M88.1 9.9C87 5.8 83.8 2.6 79.7 1.5 72.7 0 45 0 45 0S17.3 0 10.3 1.5C6.2 2.6 3 5.8 1.9 9.9 0 16.9 0 31.5 0 31.5s0 14.6 1.9 21.6C3 57.2 6.2 60.4 10.3 61.5 17.3 63 45 63 45 63s27.7 0 34.7-1.5c4.1-1.1 7.3-4.3 8.4-8.4C90 46.1 90 31.5 90 31.5s0-14.6-1.9-21.6zM36 45V18l24 13.5L36 45z" fill="white"/></svg>';
  h+=' Ver en YouTube</button>';
  h+='</div>';
  h+='<div class="fx-fin"></div>';
  h+='</div>';

  document.getElementById('f-body').innerHTML=h;
  show('s-ficha');
  document.getElementById('f-body').parentElement.scrollTop=0;
  curPlan=null; curPlazo=24;
  setTimeout(function(){initPlans(id);},50);
}

function bsF(s){
  if(s==='RESURTIBLE') return '<span class="fhb fhb-r">Resurtible</span>';
  if(s==='INV. LIMITADO EN CANAL') return '<span class="fhb fhb-l">Inv. limitado</span>';
  if(s==='NO RESURTIBLE') return '<span class="fhb fhb-nr">No resurtible</span>';
  return '<span class="fhb fhb-n">NPI</span>';
}


function swTab(t,el){
  curActiveTab=t;
  document.querySelectorAll('.tb').forEach(x=>{x.classList.remove('on');if(x.hasAttribute('aria-selected'))x.setAttribute('aria-selected','false');});
  document.querySelectorAll('.tp').forEach(x=>x.classList.remove('on'));
  el.classList.add('on');
  if(el.hasAttribute('aria-selected')) el.setAttribute('aria-selected','true');
  if(t==='acc') setTimeout(renderAccTab,0);
  if(t==='sim') setTimeout(renderSimilarTab,0);
  document.getElementById('tp-'+t).classList.add('on');
}
function goCompare(){
  if(cmpSet.size<2)return;
  const all=[...CAT.ios,...CAT.android];
  const devs=[...cmpSet].map(id=>all.find(d=>d.id===id)).filter(Boolean);
  const keys=[...new Set(devs.flatMap(d=>Object.keys(d.specs)))];
  const headers=devs.map(d=>{
    const imgHtml=IMG[d.id]?'<img class="cmp-th-img" src="'+IMG[d.id]+'" onerror="this.style.display=\'none\'" alt="" loading="lazy">':'<svg width="26" height="26" viewBox="0 0 24 24" fill="none" stroke="#8492A3" stroke-width="1.6" stroke-linecap="round"><rect x="6" y="2.5" width="12" height="19" rx="2.5"/><path d="M10 18.5h4"/></svg>';
    return '<th><div>'+imgHtml+'</div><div class="cmp-th-name">'+d.name+'</div><div class="cmp-th-brand">'+d.brand+'</div></th>';
  }).join('');
  const rows=keys.map(k=>{
    const cells=devs.map(d=>'<td>'+(d.specs[k]||'—')+'</td>').join('');
    return '<tr><td>'+k+'</td>'+cells+'</tr>';
  }).join('');
  document.getElementById('cmp-body').innerHTML='<table class="cmp-tbl"><thead><tr><th></th>'+headers+'</tr></thead><tbody>'+rows+'</tbody></table>';
  show('s-compare');
}


// ── PLANS MODULE ─────────────────────────────────────────────────────────────
let curPlan=null, curPlazo=24;

// [v1.9.29] ─── Resolución de precios con regla de "incluido" ──────────────
// Si una celda es null pero existe un precio en un plan o plazo *inferior*,
// significa que en este plan/plazo el equipo va incluido (efectivamente $0).
//
// EXCEPCIONES:
//   - iPhone (id comienza con 'ip'): los null son reales — no aplican planes bajos
//   - Plan Titanio: exclusivo iPhone — Android: Titanio null queda null
//   - [v1.73.19] Plan Platino +: solo con equipo participante y solo a 36 meses —
//     su null queda null siempre (la lista lo marca NA donde no aplica)
//
// Jerarquía de planes (de menor a mayor):
//   Azul 1 < Azul 2 < Azul 3 < Plata < Oro < Black < Platino < Platino + < Titanio
//   [v1.73.19] Diamante dejó de venderse el 19-nov: Platino + lo sustituye.
//
// Jerarquía de plazos (de menor a mayor): 24 < 30 < 36
//
// REGLA: Para una celda null en (plan, plazo):
//   1. ¿Hay algún plan inferior (mismo plazo) con precio? → $0
//   2. ¿Hay algún plazo inferior (mismo plan) con precio? → $0
//   3. ¿Hay algún (plan_inferior, plazo_inferior) con precio? → $0
//   Si ninguna: queda null (realmente no aplica)
const PLAN_ORDER = ['Azul 1','Azul 2','Azul 3','Plata','Oro','Black','Platino','Platino +','Titanio'];
// [v1.73.19] Planes con plazo propio: sus plazos salen de PRICES (Titanio 30, Platino + 36).
const PLANES_PLAZO_PROPIO = ['Titanio','Platino +'];
// Descuento de portabilidad por plan: 10% en Titanio; Platino + no convive con la
// promoción (manual AT&T Premium 19-nov); el resto, PORT_DISCOUNT (20%).
function portPctPlan(plan){
  if(plan === 'Platino +') return 0;
  if(plan === 'Titanio') return 0.10;
  return (typeof PORT_DISCOUNT !== 'undefined') ? PORT_DISCOUNT : 0.20;
}
const PLAZO_ORDER = ['24','30','36'];

function resolvePrice(deviceId, planName, plazo){
  const priceInfo = PRICES[deviceId];
  if(!priceInfo || !priceInfo.planes) return null;
  
  const plazoStr = String(plazo);
  const planPrices = priceInfo.planes[planName];
  const raw = planPrices ? planPrices[plazoStr] : null;
  
  // Si hay precio explícito (incluido 0), devolverlo tal cual
  if(raw !== null && raw !== undefined) return raw;
  
  // ─── Es null: ver si aplica regla de auto-rellenado ─────────────────
  
  // Excepción 1: iPhone NO aplica regla (ids 'ip*')
  if(deviceId && deviceId.toString().toLowerCase().startsWith('ip')) return null;
  
  // Excepción 2: Plan Titanio es exclusivo iPhone — null queda null para Android
  if(planName === 'Titanio') return null;
  // Excepción 3: Platino + solo existe donde la lista trae precio (36 meses, equipo participante)
  if(planName === 'Platino +') return null;
  
  // Buscar si hay algún precio en plan/plazo inferior
  const idxPlan = PLAN_ORDER.indexOf(planName);
  const idxPlazo = PLAZO_ORDER.indexOf(plazoStr);
  if(idxPlan < 0 || idxPlazo < 0) return null;
  
  for(let p = 0; p <= idxPlan; p++){
    for(let z = 0; z <= idxPlazo; z++){
      // Saltar la misma celda
      if(p === idxPlan && z === idxPlazo) continue;
      const otherPlanPrices = priceInfo.planes[PLAN_ORDER[p]];
      if(!otherPlanPrices) continue;
      const otherPrice = otherPlanPrices[PLAZO_ORDER[z]];
      if(otherPrice !== null && otherPrice !== undefined){
        // Hay precio en plan/plazo inferior → este null se interpreta como $0
        return 0;
      }
    }
  }
  
  return null;
}

function initPlans(deviceId){
  const priceInfo = PRICES[deviceId];
  const chips = document.getElementById('plan-chips');
  if(!chips) return;
  chips.innerHTML='';
  if(!priceInfo){
    chips.innerHTML='<div class="no-plan-msg">Sin precios de plan disponibles para este equipo</div>';
    return;
  }
  // Build chips for plans that have at least one available price
  // [v1.9.28] $0 ahora es PRECIO VÁLIDO universalmente (equipo incluido en el
  // plan al plazo seleccionado). Antes había una lista blanca ZERO_PLAN_OK que
  // solo dejaba esto a 2 equipos. Ahora `null/undefined` = no aplica el plan,
  // `0` = aplica y sale a $0.
  let firstPlan=null;
  PLANS_DATA.forEach(function(plan){
    const planPrices = priceInfo.planes[plan.name];
    // [v1.9.29] Hay plan si CUALQUIER plazo tiene precio resuelto (incluye $0 incluido)
    const hasAny = (
      resolvePrice(deviceId, plan.name, '24') !== null ||
      resolvePrice(deviceId, plan.name, '30') !== null ||
      resolvePrice(deviceId, plan.name, '36') !== null
    );
    if(!hasAny) return;
    if(!firstPlan) firstPlan=plan.name;
    // [v1.73.23] Chip con el color del plan en el texto; el elegido va relleno (CSS).
    const chip=document.createElement('button');
    chip.type='button';
    chip.className='plan-chip '+planCls(plan.name);
    chip.innerHTML=plan.name+'<span>$'+plan.renta.toLocaleString('es-MX')+'</span>';
    chip.setAttribute('aria-pressed','false');
    chip.dataset.plan=plan.name;
    chip.onclick=function(){selectPlan(plan.name);};
    chips.appendChild(chip);
  });
  // "Disponible a partir del Plan X". [v1.73.36] X es el primer plan con precio
  // (el primer chip). Antes salía de la tabla fija FIRST_PLAN y no seguía a las
  // listas: Pixel 10, S26 y otros decían Plata con precio desde Azul 1.
  if(firstPlan && (typeof FIRST_PLAN === 'undefined' || FIRST_PLAN[deviceId])){
    const infoEl = document.createElement('div');
    infoEl.style.cssText='font-size:11px;color:var(--label3);margin-bottom:8px;padding:5px 0';
    infoEl.innerHTML='Disponible a partir del <b style="color:var(--ios-blue)">Plan '+firstPlan+'</b>';
    chips.parentElement.insertBefore(infoEl, chips);
  }
  if(firstPlan) selectPlan(firstPlan);
}

function selectPlan(planName){
  curPlan=planName;
  document.querySelectorAll('.plan-chip').forEach(c=>{
    c.classList.toggle('active',c.dataset.plan===planName);
  });
  // [v1.11.100] Titanio cambió de 24 a 30 meses (flyer ago-26). El plazo ya no
  // se escribe a mano: se deduce de PRICES, así el próximo cambio de esquema
  // solo toca catalog.js. Se habilitan los plazos que tengan precio y se
  // selecciona el primero disponible si el actual quedó sin precio.
  // [v1.73.19] Lo mismo para Platino + (solo 36 meses): PLANES_PLAZO_PROPIO.
  const _propio=PLANES_PLAZO_PROPIO.indexOf(planName)>=0;
  const _titanioPlazos=[];
  try{
  if(_propio && typeof PRICES!=='undefined' && curFichaId && PRICES[curFichaId]){
    // [v1.11.101] Aquí quedó 'curDev' (variable inexistente) al renombrar en la
    // v1.11.100: reventaba selectPlan ANTES de renderPriceResult, así que al
    // pasar a Titanio el precio se quedaba con el del plan anterior hasta que
    // el asesor tocaba un plazo. Nunca dos nombres para lo mismo.
    const _planes=PRICES[curFichaId].planes;
    const _tp=_planes && _planes[planName];
    if(_tp) ['24','30','36'].forEach(function(z){
      if(_tp[z]!==null && _tp[z]!==undefined) _titanioPlazos.push(Number(z));
    });
  }
  document.querySelectorAll('.plazo-btn').forEach(function(b){
    const txt=(b.textContent||'').trim();
    if(_propio){
      const m=txt.match(/\d+/);
      const z=m?Number(m[0]):0;
      const ok=_titanioPlazos.indexOf(z)>=0;
      b.style.opacity=ok?'1':'0.4';
      b.style.pointerEvents=ok?'':'none';
      if(!ok) b.classList.remove('active');
    } else {
      b.style.opacity='';
      b.style.pointerEvents='';
    }
  });
  // Si el plazo activo quedó deshabilitado, saltar al primero con precio.
  // (El try/catch de arriba garantiza que renderPriceResult siempre corra.)
  if(_propio && _titanioPlazos.length && _titanioPlazos.indexOf(curPlazo)<0){
    const destino=_titanioPlazos[0];
    document.querySelectorAll('.plazo-btn').forEach(function(x){
      const m=(x.textContent||'').match(/\d+/);
      const activo=m && Number(m[0])===destino;
      x.classList.toggle('active', !!activo);
    });
    curPlazo=destino;
  }
  }catch(e){
    // Pase lo que pase con los plazos de Titanio, el precio SIEMPRE se repinta.
    console.warn('[selectPlan] plazos Titanio:', e && e.message);
  }
  renderPriceResult();
}

function enviarCotizacion(){
  openCotModal();
}

function setPlazo(months, el){
  curPlazo=months;
  document.querySelectorAll('.plazo-btn').forEach(b=>b.classList.remove('active'));
  if(el) el.classList.add('active');
  renderPriceResult();
}

function renderPriceResult(){
  const el=document.getElementById('price-result');
  if(!el||!curPlan||!curFichaId){return;}
  const priceInfo=PRICES[curFichaId];
  if(!priceInfo){
    el.innerHTML='<div class="no-plan-msg">Sin datos de precio disponibles</div>';
    return;
  }
  // Build optional notice for upcoming/future prices
  let _notice='';
  // Resolve base id (without _512 etc) for future prices lookup
  let _bid=curFichaId;
  for(const bid in STORAGE_VARIANTS){
    if(STORAGE_VARIANTS[bid].some(function(v){return v[1]===curFichaId})){_bid=bid;break;}
  }
  const _fp=FUTURE_PRICES[_bid]||FUTURE_PRICES[curFichaId];
  const _isUpcoming=UPCOMING_ONLY.indexOf(_bid)>=0||UPCOMING_ONLY.indexOf(curFichaId)>=0;
  if(_isUpcoming&&_fp){
    // [v1.9.6] Solo mostrar banner si la fecha de inicio es REALMENTE futura
    let _showUpcoming = true;
    if(_fp.start){
      const _fpStart = new Date(_fp.start + 'T00:00:00');
      const _today = new Date(); _today.setHours(0,0,0,0);
      _showUpcoming = _fpStart > _today;
    }
    if(_showUpcoming){
      _notice='<div class="future-notice future-notice-upcoming"><b>Disponible a partir del '+fmtVigShort(_fp.start)+'</b><br><span style="font-size:11px;opacity:.85">Los precios mostrados entran en vigor en esa fecha</span></div>';
    }
  } else if(_fp && _fp.start){
    // Only show if start is in the future
    const _fpStart = new Date(_fp.start + 'T00:00:00');
    const _today = new Date(); _today.setHours(0,0,0,0);
    if(_fpStart > _today){
      // [v1.10.8] Mensaje más explícito. Antes decía "Próximo precio desde el X /
      // Aprovecha el precio actual antes del cambio" — los asesores no entendían
      // que los precios mostrados son los NUEVOS y aún no aplicaban.
      // Banner grande y directo: deja claro que los precios que ven entran en
      // vigor el día X y NO pueden cotizarse al cliente antes.
      _notice='<div class="future-notice future-notice-upcoming" style="background:linear-gradient(135deg,#FF9500,#FF6F00);color:#fff;padding:14px 16px;border-radius:10px;border:none">'
        +'<div style="font-size:15px;font-weight:700;margin-bottom:6px">Precios disponibles a partir del '+fmtVigShort(_fp.start)+'</div>'
        +'<div style="font-size:12px;line-height:1.4;opacity:.95">Los precios que ves en pantalla <b>aún no aplican</b>. Estarán activos para cotizar al cliente desde el <b>'+fmtVigShort(_fp.start)+'</b>.</div>'
        +'</div>';
    }
  }
  const planObj=PLANS_DATA.find(p=>p.name===curPlan);
  if(!planObj) return;
  // [v1.9.29] resolvePrice aplica regla de auto-rellenado a $0 si hay plan/plazo inferior con precio
  const promo=resolvePrice(curFichaId, curPlan, curPlazo);
  const contado=priceInfo.contado;

  // [v1.9.28] Bloquear solo si NO hay precio (null/undefined). $0 es válido —
  // significa que el equipo se incluye en el plan al plazo seleccionado.
  if(promo===null||promo===undefined){
    el.innerHTML='<div class="no-plan-msg" style="margin:0;background:var(--hv2-card);border:1px solid var(--hv2-line);border-radius:20px;padding:20px;text-align:center">'
      +'<div style="font-size:20px;margin-bottom:8px">—</div>'
      +'<div style="font-size:13px;color:var(--label3)">Este equipo no tiene precio de promoción<br>con el plan <b>'+curPlan+'</b> a <b>'+curPlazo+' meses</b></div>'
      +'</div>';
    _fxAria();
    return;
  }

  // [v1.73.23] Tarjeta de precio compacta, con la misma lectura que la campaña
  // del inicio: wordmark del plan, GB y renta, precio, "Antes" y sello; abajo
  // enganche y mensualidad (fichaOferta: mismas reglas de 70% y 50% de siempre).
  const o=fichaOferta(promo, contado, planObj.renta, curPlazo);
  const fmx0=n=>n.toLocaleString('es-MX');
  const m=fmtMoneda(promo);
  let h='<div class="fx-precio '+planCls(curPlan)+'" data-plan="'+curPlan+'" data-plazo="'+curPlazo+'">';
  h+='<div class="fx-precio-top"><div class="fx-precio-col">';
  h+='<span class="pw fx-pw">'+curPlan.toUpperCase()+'</span>';
  h+='<span class="fx-info">'+planObj.gb+' GB | $'+fmx0(planObj.renta)+' al mes · '+curPlazo+' meses</span>';
  // [v1.9.30] "Incluido en el plan*" con leyenda legal (PROFECO/permanencia):
  // el equipo NO es gratis, va sin costo si el cliente respeta el plazo.
  if(o.incluido) h+='<span class="fx-monto fx-incl">Incluido en el plan*</span>';
  else h+='<span class="fx-monto">'+m.ent+'<small>'+m.dec+'</small></span>';
  h+='<span class="fx-antes">Antes $'+fmx0(contado)+'</span>';
  h+='</div>';
  if(!o.incluido && o.pct>0) h+=selloHTML(o.pct, 58);
  h+='</div>';
  if(o.incluido) h+='<div class="fx-legal">*Equipo sin costo sujeto a permanencia del plazo contratado. Cancelación anticipada genera cobro del equipo.</div>';
  h+='<div class="fx-cols">';
  if(o.alto) h+='<div class="fx-col"><span>Enganche en rentas</span><b class="fx-rango">$'+fmx0(o.rentaMin)+' a $'+fmx0(o.rentaMax)+'</b></div>';
  else h+='<div class="fx-col"><span>Enganche máx</span><b>$'+fmx0(o.engMax)+'</b></div>';
  h+='<div class="fx-col"><span>Mensualidad</span><b>$'+fmx0(o.mensualidad)+'</b></div>';
  h+='</div>';
  if(o.alto) h+='<div class="fx-nota"><span>De 1 a 3 rentas del plan como garantía</span></div>';
  h+='<div class="hv3-seguro fx-seguro">'+ICO_ESCUDO+'Protégelo por sólo $'+getSeguroPrice(contado)+' al mes</div>';
  h+='</div>';

  el.innerHTML=_notice+h;
  _fxAria();
}
// [v1.73.23] aria-pressed de chips de plan y plazos según su clase .active, y el
// plan elegido a la vista dentro de su fila (abrir desde el inicio en Oro, etc.).
function _fxAria(){
  document.querySelectorAll('#s-ficha .plan-chip, #s-ficha .plazo-btn').forEach(function(b){
    b.setAttribute('aria-pressed', b.classList.contains('active') ? 'true' : 'false');
  });
  const w=document.getElementById('plan-chips'), a=w && w.querySelector('.plan-chip.active');
  if(a){
    const l=a.offsetLeft, r=l+a.offsetWidth;
    if(l<w.scrollLeft) w.scrollLeft=Math.max(0,l-16);
    else if(r>w.scrollLeft+w.clientWidth) w.scrollLeft=r-w.clientWidth+16;
  }
}

// Stats
const all=[...CAT.ios,...CAT.android];
document.getElementById('st-tot').textContent=all.length;
initMomento();
initCredito();    // [v1.73.14]
initCampana();    // [v1.73.0]
recoHomeRender(); // [v1.73.0]
document.getElementById('st-npi').textContent=all.filter(d=>d.status==='NPI').length;
document.getElementById('st-bun').textContent=all.filter(d=>d.bundle).length;
document.getElementById('st-lim').textContent=all.filter(d=>d.status==='INV. LIMITADO EN CANAL').length;


// ── DARK MODE ────────────────────────────────────────────────────────────────

/* [v1.11.60] MODO ESCRITORIO — mismo patrón que el tema: atributo en <html>,
   persistencia en localStorage y switch sincronizado en el drawer. Solo layout. */
function toggleDesktop(){
  const on=document.documentElement.getAttribute('data-desktop')==='1';
  if(on){document.documentElement.removeAttribute('data-desktop');}
  else{document.documentElement.setAttribute('data-desktop','1');}
  if(typeof pmdSyncDesktop==='function')pmdSyncDesktop();
  try{localStorage.setItem('desktopMode',on?'0':'1');}catch(e){}
}
window.pmdSyncDesktop=function(){var sw=document.getElementById('pmd-desktop-sw');if(!sw)return;sw.classList.toggle('on',document.documentElement.getAttribute('data-desktop')==='1');};
(function initDesktop(){
  let saved='0';
  try{saved=localStorage.getItem('desktopMode')||'0';}catch(e){}
  if(saved==='1')document.documentElement.setAttribute('data-desktop','1');
})();

function toggleTheme(){
  const cur=document.documentElement.getAttribute('data-theme');
  const next=cur==='dark'?'light':'dark';
  document.documentElement.setAttribute('data-theme',next);
  var _tt=document.getElementById('theme-toggle'); if(_tt)_tt.innerHTML=next==='dark'?'<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round"><circle cx="12" cy="12" r="4.5"/><path d="M12 2v2.5M12 19.5V22M2 12h2.5M19.5 12H22M4.5 4.5l1.8 1.8M17.7 17.7l1.8 1.8M19.5 4.5l-1.8 1.8M6.3 17.7l-1.8 1.8"/></svg>':'<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M21 12.8A9 9 0 1 1 11.2 3a7 7 0 0 0 9.8 9.8z"/></svg>';
  if(typeof pmdSyncTheme==='function') pmdSyncTheme();
  try{localStorage.setItem('theme',next);}catch(e){}
}
(function initTheme(){
  let saved='light';
  try{saved=localStorage.getItem('theme')||'light';}catch(e){}
  document.documentElement.setAttribute('data-theme',saved);
  setTimeout(function(){
    const btn=document.getElementById('theme-toggle');
    if(btn) btn.innerHTML=saved==='dark'?'<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round"><circle cx="12" cy="12" r="4.5"/><path d="M12 2v2.5M12 19.5V22M2 12h2.5M19.5 12H22M4.5 4.5l1.8 1.8M17.7 17.7l1.8 1.8M19.5 4.5l-1.8 1.8M6.3 17.7l-1.8 1.8"/></svg>':'<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M21 12.8A9 9 0 1 1 11.2 3a7 7 0 0 0 9.8 9.8z"/></svg>';
  },0);
})();

// ── BUDGET CALCULATOR ────────────────────────────────────────────────────────
function showCalc(){show('s-calc');document.getElementById('budget-input').focus();}
function calcBudget(){
  const enganche=parseFloat(document.getElementById('enganche-input').value)||0;
  const mensual=parseFloat(document.getElementById('mensual-input').value)||0;
  const resultsEl=document.getElementById('calc-results');
  
  if(enganche<=0&&mensual<=0){
    resultsEl.innerHTML='<div class="calc-empty"><div>Ingresa el presupuesto<br>para ver equipos recomendados</div></div>';
    return;
  }
  
  const plans=[
    {name:'Azul 1',renta:330},{name:'Azul 2',renta:435},
    {name:'Azul 3',renta:550},{name:'Plata',renta:650},
    {name:'Oro',renta:725},{name:'Black',renta:825},
    {name:'Platino',renta:1035},{name:'Platino +',renta:1299}
  ];
  
  // Filter plans by mensual budget (if provided)
  let availablePlans=plans;
  if(mensual>0) availablePlans=plans.filter(function(p){return p.renta<=mensual;});
  
  if(availablePlans.length===0){
    resultsEl.innerHTML='<div class="calc-empty"><div>Presupuesto mensual muy bajo<br>El plan mínimo es Azul 1: $330/mes</div></div>';
    return;
  }
  
  const all=[...CAT.ios,...CAT.android].filter(function(d){return isVigent(d.id);});
  const candidates=[];
  
  all.forEach(function(d){
    const info=PRICES[d.id];
    if(!info||!info.contado) return;
    
    // Search across all available plans/plazos for this device
    let bestMatch=null;
    availablePlans.forEach(function(plan){
      [24,30,36].forEach(function(plazo){
        const promo=info.planes[plan.name]&&info.planes[plan.name][plazo];
        if(promo===null||promo===undefined) return;
        const desc=(1-promo/info.contado)*100;
        // Use exact rule: ≥70% = 3 rentas garantía; <70% = 50% del promo
        const required=desc>=70?plan.renta*3:Math.round(promo*0.5);
        
        // If enganche specified, must fit
        if(enganche>0&&required>enganche) return;
        
        // Calculate "fit score": closer to budget caps = higher priority
        const planScore=mensual>0?(plan.renta/mensual):0.5;
        const engScore=enganche>0?(1-(enganche-required)/enganche):0.5;
        const score=planScore+engScore;
        
        if(!bestMatch||score>bestMatch.score){
          bestMatch={plan:plan.name,renta:plan.renta,plazo:plazo,promo:promo,desc:pctMostrar(desc),required:required,score:score,type:desc>=70?'rentas':'historial'};
        }
      });
    });
    if(bestMatch) candidates.push({device:d,deal:bestMatch});
  });
  
  // Sort: highest score first (best plan match + best enganche fit)
  candidates.sort(function(a,b){
    if(b.deal.renta!==a.deal.renta) return b.deal.renta-a.deal.renta;
    return a.deal.required-b.deal.required;
  });
  
  const top=candidates.slice(0,20);
  if(!top.length){
    resultsEl.innerHTML='<div class="calc-empty"><div>No hay equipos<br>con ese presupuesto</div></div>';
    return;
  }
  
  const fmx=function(n){return n.toLocaleString('es-MX',{minimumFractionDigits:2,maximumFractionDigits:2});};
  
  let summary='';
  if(enganche>0&&mensual>0) summary='Eng. hasta $'+enganche.toLocaleString('es-MX')+' · Mensual hasta $'+mensual.toLocaleString('es-MX');
  else if(enganche>0) summary='Enganche hasta $'+enganche.toLocaleString('es-MX');
  else summary='Mensual hasta $'+mensual.toLocaleString('es-MX');
  
  let h='<div style="font-size:11px;color:var(--label3);text-transform:uppercase;letter-spacing:.6px;font-weight:600;margin-bottom:10px;padding:0 4px">'+top.length+' equipos · '+summary+'</div>';
  
  top.forEach(function(item,i){
    const d=item.device;
    const deal=item.deal;
    const imgHtml=IMG[d.id]?'<img src="'+IMG[d.id]+'" alt="">':'<svg width="30" height="30" viewBox="0 0 24 24" fill="none" stroke="#8492A3" stroke-width="1.6" stroke-linecap="round"><rect x="6" y="2.5" width="12" height="19" rx="2.5"/><path d="M10 18.5h4"/></svg>';
    const tagText=deal.type==='rentas'?'3 rentas garantía':'50% enganche';
    const tagClass=deal.type==='rentas'?'match':'eng';
    h+='<div class="calc-result-card" onclick="show(\'s-ficha\');showFicha(\''+d.id+'\')" style="animation-delay:'+(i*25)+'ms">';
    h+='<div class="calc-result-img">'+imgHtml+'</div>';
    h+='<div class="calc-result-info">';
    h+='<div class="calc-result-name">'+d.name+'</div>';
    h+='<div class="calc-result-meta">'+d.brand+' · '+deal.plan+' '+deal.plazo+'m · '+deal.desc+'% desc</div>';
    h+='<div class="calc-result-price">';
    h+='<span class="calc-result-promo">$'+fmx(deal.promo)+'</span>';
    h+='<span class="calc-result-tag '+tagClass+'">'+tagText+': $'+deal.required.toLocaleString('es-MX')+'</span>';
    h+='</div>';
    h+='</div>';
    h+='<div class="calc-result-arrow">›</div>';
    h+='</div>';
  });
  
  resultsEl.innerHTML=h;
}

// Service Worker — register sw.js from same origin

// ── COTIZACION MODAL LOGIC ──────────────────────────────────────────────────

function getSeguroPrice(contado){
  for(let i=0;i<SEGURO_TIERS.length;i++){
    const t = SEGURO_TIERS[i];
    if(contado >= t.min && contado <= t.max) return t.price;
  }
  if(contado < SEGURO_TIERS[0].min) return SEGURO_TIERS[0].price;
  return SEGURO_TIERS[SEGURO_TIERS.length-1].price;
}
// [v1.10.80] Comisión de seguro por tabla oficial (no es 80% del costo mensual).
function getSeguroCommission(contado){
  for(let i=0;i<SEGURO_TIERS.length;i++){
    const t = SEGURO_TIERS[i];
    if(contado >= t.min && contado <= t.max) return t.comm;
  }
  if(contado < SEGURO_TIERS[0].min) return SEGURO_TIERS[0].comm;
  return SEGURO_TIERS[SEGURO_TIERS.length-1].comm;
}

let cotState = {
  port:false, control:false, seguro:false,
  engPct:null, engCustom:null, rentas:0,
  device:null, plan:null, plazo:null, promo:null, contado:null,
  isHighDisc:false, descPct:0, planRenta:0, isUpcoming:false, futStart:null,
  cliente:'', // [v1.9.25] Nombre opcional del cliente
  tipo:null   // [v1.10.25] POSPAGO | RENOVACION — obligatorio
};

// [v1.9.25] Handler del input cliente: solo guarda; no requiere render completo
function cotClienteOnInput(ev){
  const v = (ev && ev.target ? ev.target.value : '').trim();
  cotState.cliente = v;
}

// [v1.10.25] Selección del tipo de operación (POSPAGO / RENOVACION).
// Obligatorio: hasta que el asesor elija uno, los botones de envío se bloquean.
function cotSetTipo(tipo){
  cotState.tipo = tipo;
  const bPos = document.getElementById('cot-tipo-pospago');
  const bRen = document.getElementById('cot-tipo-renovacion');
  if(bPos) bPos.classList.toggle('cot-tipo-on', tipo === 'POSPAGO');
  if(bRen) bRen.classList.toggle('cot-tipo-on', tipo === 'RENOVACION');
  if(bPos) bPos.setAttribute('aria-pressed', String(tipo === 'POSPAGO'));     // [v1.73.23]
  if(bRen) bRen.setAttribute('aria-pressed', String(tipo === 'RENOVACION'));
  const aviso = document.getElementById('cot-tipo-aviso');
  if(aviso) aviso.classList.add('cot-tipo-aviso-ok'); // lo oculta
  // Re-evaluar estado de los botones de envío
  if(typeof cotRender === 'function') cotRender();
}

function openCotModal(){
  if(!curFichaId||!curPlan||!curPlazo) {
    alert('Selecciona plan y plazo primero');
    return;
  }
  const all=[...CAT.ios,...CAT.android];
  const dev=all.find(function(d){return d.id===curFichaId;});
  const info=PRICES[curFichaId];
  if(!dev||!info) return;
  // [v1.9.30] Usar resolvePrice para que el envío respete la regla de auto-rellenado.
  // Antes leía info.planes directo y bloqueaba con "No hay precio" aunque la ficha mostrara "Incluido".
  const promo=resolvePrice(curFichaId, curPlan, curPlazo);
  if(promo===null||promo===undefined){alert('No hay precio para esta combinación');return;}
  
  const PLANS_RENTAS={'Azul 1':330,'Azul 2':435,'Azul 3':550,'Plata':650,'Oro':725,'Black':825,'Platino':1035,'Platino +':1299,'Titanio':1599};
  const rentaPlan = PLANS_RENTAS[curPlan]||0;
  const desc = (1 - promo/info.contado)*100;
  
  // Detect upcoming
  let _bid=curFichaId;
  for(const bid in STORAGE_VARIANTS){
    if(STORAGE_VARIANTS[bid].some(function(v){return v[1]===curFichaId})){_bid=bid;break;}
  }
  const fp = FUTURE_PRICES[_bid]||FUTURE_PRICES[curFichaId];
  const isUpcoming = UPCOMING_ONLY.indexOf(_bid)>=0||UPCOMING_ONLY.indexOf(curFichaId)>=0;
  
  cotState = {
    port:false, control:false, seguro:false,
    engPct:0, engCustom:null, rentas:0, deposito:0,
    device:dev, plan:curPlan, plazo:curPlazo, promo:promo, contado:info.contado,
    isHighDisc:desc>=70, descPct:pctMostrar(desc), planRenta:rentaPlan,
    isUpcoming:isUpcoming, futStart:fp?fp.start:null,
    cliente:'', // [v1.9.25] Reset del nombre del cliente al abrir modal
    tipo:null,  // [v1.10.25] Reset tipo de operación — obligatorio elegir
    comparar:[] // [v1.11.78] Planes extra a comparar. Vacío = cotización normal.
  };
  
  // [v1.9.25] Limpiar input del cliente
  const _cliInp = document.getElementById('cot-cliente-input');
  if(_cliInp) _cliInp.value = '';
  
  // [v1.10.25] Reset visual del selector tipo de operación
  ['cot-tipo-pospago','cot-tipo-renovacion'].forEach(function(id){
    const b = document.getElementById(id);
    if(b){ b.classList.remove('cot-tipo-on'); b.setAttribute('aria-pressed','false'); }
  });
  const _avisoTipo = document.getElementById('cot-tipo-aviso');
  if(_avisoTipo){
    _avisoTipo.textContent = 'Selecciona el tipo de operación para continuar';
    _avisoTipo.classList.remove('cot-tipo-aviso-ok');
  }
  
  // [v1.73.23] Tarjeta del equipo: foto, nombre y capacidad; abajo plan, plazo y precio.
  const _fotoEq = document.getElementById('cot-eq-foto');
  if(_fotoEq) _fotoEq.innerHTML = fotoHTML(dev.id);
  const _nomEq = document.getElementById('cot-eq-nombre');
  if(_nomEq) _nomEq.textContent = dev.name + ' · ' + dev.storage;
  let _subtitle = '<span class="pw ' + planCls(curPlan) + '">' + curPlan.toUpperCase() + '</span>'
    + '<span>' + curPlazo + ' meses · ' + (promo === 0 ? 'Incluido' : '$' + promo.toLocaleString('es-MX', {minimumFractionDigits:2, maximumFractionDigits:2})) + '</span>';
  if(cartAcc.length > 0) _subtitle += '<span>' + cartAcc.length + ' accesorio'+(cartAcc.length>1?'s':'') + '</span>';
  document.getElementById('cot-device-info').innerHTML = _subtitle;
  
  // Build enganche pills (0,10,20,30,40,50% + custom)
  const engPills = document.getElementById('cot-eng-pills');
  let engHtml = '';
  [0,10,20,30,40,50].forEach(function(pct){
    engHtml += '<button class="cot-pill'+(pct===0?' on':'')+'" onclick="cotSetEng('+pct+')" data-pct="'+pct+'">'+pct+'%</button>';
  });
  engHtml += '<button class="cot-pill cot-pill-custom" onclick="cotSetEngCustom()" id="cot-eng-pill-custom" aria-label="Otro monto">Otro</button>';
  engPills.innerHTML = engHtml;
  
  // Build rentas pills (0,1,2,3). [v1.73.23] El botón del depósito de garantía
  // ([v1.8.2]) ya vive fijo en su propio renglón (#cot-deposito-pill).
  const rentasPills = document.getElementById('cot-rentas-pills');
  let rentasHtml = '';
  [0,1,2,3].forEach(function(n){
    rentasHtml += '<button class="cot-pill'+(n===0?' on':'')+'" onclick="cotSetRentas('+n+')" data-n="'+n+'" aria-label="'+n+' renta'+(n!==1?'s':'')+'">'+n+'</button>';
  });
  rentasPills.innerHTML = rentasHtml;
  cotBuildCmpPills(); // [v1.11.78] comparador de planes (opcional)
  // Reset depósito al abrir cotización
  cotState.deposito = 0;
  const depWrap = document.getElementById('cot-deposito-custom-wrap');
  if(depWrap){
    depWrap.classList.remove('show');
    const depInput = document.getElementById('cot-deposito-input');
    if(depInput) depInput.value = '';
  }
  const depPill = document.getElementById('cot-deposito-pill');
  if(depPill) depPill.classList.remove('on');
  
  // Update seguro description with detected price
  const seguroPrice = getSeguroPrice(info.contado);
  document.getElementById('cot-seguro-desc').textContent = '$'+seguroPrice+'/mes';
  
  // Reset toggles
  document.getElementById('cot-port-switch').classList.remove('on');
  // [v1.73.19] Platino + no convive con la portabilidad: la opción no se muestra.
  const _secPort = document.getElementById('cot-port-switch').closest('.cot-section');
  if(_secPort) _secPort.style.display = portPctPlan(cotState.plan) > 0 ? '' : 'none';
  const _portDesc = document.getElementById('cot-port-desc');   // [v1.73.23] 20%, o 10% en Titanio
  if(_portDesc) _portDesc.textContent = Math.round(portPctPlan(cotState.plan) * 100) + '% x 6 meses';
  document.getElementById('cot-control-switch').classList.remove('on');
  document.getElementById('cot-seguro-switch').classList.remove('on');
  document.getElementById('cot-eng-custom-wrap').classList.remove('show');
  document.getElementById('cot-eng-custom-input').value='';
  
  cotRender();
  document.getElementById('cot-overlay').classList.add('show');
}

function cotClose(){
  document.getElementById('cot-overlay').classList.remove('show');
}


function cotTogglePort(){
  if(portPctPlan(cotState.plan) === 0){ cotState.port = false; return; } // [v1.73.19] Platino +
  cotState.port = !cotState.port;
  document.getElementById('cot-port-switch').classList.toggle('on', cotState.port);
  cotRender();
}
function cotToggleControl(){
  cotState.control = !cotState.control;
  document.getElementById('cot-control-switch').classList.toggle('on', cotState.control);
  cotRender();
}
function cotToggleSeguro(){
  cotState.seguro = !cotState.seguro;
  document.getElementById('cot-seguro-switch').classList.toggle('on', cotState.seguro);
  cotRender();
}

function cotSetEng(pct){
  cotState.engPct = pct;
  cotState.engCustom = null;
  document.querySelectorAll('#cot-eng-pills .cot-pill').forEach(function(p){p.classList.remove('on');});
  document.querySelector('#cot-eng-pills .cot-pill[data-pct="'+pct+'"]').classList.add('on');
  document.getElementById('cot-eng-custom-wrap').classList.remove('show');
  cotRender();
}
function cotSetEngCustom(){
  cotState.engPct = null;
  document.querySelectorAll('#cot-eng-pills .cot-pill').forEach(function(p){p.classList.remove('on');});
  document.getElementById('cot-eng-pill-custom').classList.add('on');
  document.getElementById('cot-eng-custom-wrap').classList.add('show');
  document.getElementById('cot-eng-custom-input').focus();
  cotRender();
}
function cotSetRentas(n){
  cotState.rentas = n;
  document.querySelectorAll('#cot-rentas-pills .cot-pill[data-n]').forEach(function(p){p.classList.remove('on');});
  document.querySelector('#cot-rentas-pills .cot-pill[data-n="'+n+'"]').classList.add('on');
  cotRender();
}
// [v1.8.2] Toggle del depósito de garantía. Es independiente de las rentas.
function cotSetDeposito(){
  const pill = document.getElementById('cot-deposito-pill');
  const wrap = document.getElementById('cot-deposito-custom-wrap');
  const input = document.getElementById('cot-deposito-input');
  const active = pill.classList.contains('on');
  if(active){
    // Desactivar
    pill.classList.remove('on');
    wrap.classList.remove('show');
    cotState.deposito = 0;
    input.value = '';
  } else {
    pill.classList.add('on');
    wrap.classList.add('show');
    input.focus();
  }
  cotRender();
}

function cotCalcEngancheAmount(){
  // Returns total enganche amount (custom or pct of promo)
  if(cotState.engCustom !== null) return cotState.engCustom;
  if(cotState.engPct !== null) return Math.round(cotState.promo * cotState.engPct / 100);
  return 0;
}

// [v1.10.76] Sugerencia inteligente de plan: detecta si subir de plan le baja
// al cliente lo que saca de su bolsa HOY (enganche o garantía), con balance.
// Regla de costo de entrada (igual que el resto de la app):
//   desc >= 70%  -> 3 rentas de garantía (3 x renta del plan)  [tope; real 1-3 según buró]
//   desc <  70%  -> 50% del promo (enganche)                    [tope; real depende de buró]
// Criterio (opción 1 con balance): priorizar bajar el desembolso de hoy, pero
// solo sugerir si el ahorro vale la pena Y el aumento de mensualidad es razonable
// frente a ese ahorro. La regla de garantía ya evita que todo caiga en el plan caro.
const SUGERENCIA_PLANES = ['Azul 1','Azul 2','Azul 3','Plata','Oro','Black'];
const SUGERENCIA_RENTAS = {'Azul 1':330,'Azul 2':435,'Azul 3':550,'Plata':650,'Oro':725,'Black':825};
function _costoEntradaPlan(promo, contado, renta){
  // Devuelve {entrada, tipo, desc} = lo máximo que el cliente saca hoy en ese plan
  const desc = (1 - promo/contado)*100;
  if(desc >= 70) return {entrada: renta*3, tipo:'garantia', desc:desc};
  return {entrada: Math.round(promo*0.5), tipo:'enganche', desc:desc};   // [v1.72.20] igual que la ficha
}
function calcularMejorPlan(){
  // Usa el equipo y plazo actualmente cotizados; evalúa todos los planes.
  if(!cotState.device || !cotState.plan) return null;
  const did = cotState.device.id;
  const contado = cotState.contado;
  const plazo = cotState.plazo;
  const planActual = cotState.plan;
  const idxActual = SUGERENCIA_PLANES.indexOf(planActual);
  if(idxActual < 0) return null; // planes especiales (Platino, Platino +, Titanio) no entran

  // Costo de entrada y mensualidad base del plan ACTUAL
  const promoActual = cotState.promo;
  const ceActual = _costoEntradaPlan(promoActual, contado, SUGERENCIA_RENTAS[planActual]);
  // [v1.73.8] Misma mensualidad que el home: la garantía (70%+) ya no baja el equipo.
  const mensualActual = mensualidadMax(promoActual, contado, SUGERENCIA_RENTAS[planActual], plazo);

  // Buscar, entre los planes SUPERIORES, el de menor costo de entrada
  let mejor = null;
  for(let i = idxActual+1; i < SUGERENCIA_PLANES.length; i++){
    const plan = SUGERENCIA_PLANES[i];
    const renta = SUGERENCIA_RENTAS[plan];
    const promo = (typeof resolvePrice === 'function') ? resolvePrice(did, plan, plazo) : null;
    if(promo === null || promo === undefined || promo <= 0) continue;
    const ce = _costoEntradaPlan(promo, contado, renta);
    const mensual = mensualidadMax(promo, contado, renta, plazo);

    const ahorroEntrada = ceActual.entrada - ce.entrada;      // + = sale menos hoy
    const aumentoMensual = mensual - mensualActual;            // + = paga más al mes

    // Filtro de balance:
    //  (a) el desembolso de hoy debe bajar de forma significativa (>= $300)
    //  (b) el ahorro de hoy debe cubrir al menos 8 meses del aumento mensual
    //      (si sube mucho la renta para ahorrar poco enganche, NO se sugiere)
    if(ahorroEntrada < 300) continue;
    if(aumentoMensual > 0 && ahorroEntrada < aumentoMensual * 8) continue;

    // Entre los que pasan, preferir el de MAYOR ahorro de entrada;
    // a igualdad, el de menor aumento mensual.
    if(!mejor || ahorroEntrada > mejor.ahorroEntrada ||
       (ahorroEntrada === mejor.ahorroEntrada && aumentoMensual < mejor.aumentoMensual)){
      mejor = {plan:plan, renta:renta, plazo:plazo, promo:promo,
               entrada:ce.entrada, tipo:ce.tipo, desc:Math.round(ce.desc),
               mensual:mensual, aumentoMensual:aumentoMensual,
               ahorroEntrada:ahorroEntrada,
               entradaActual:ceActual.entrada, tipoActual:ceActual.tipo,
               mensualActual:mensualActual, planActual:planActual};
    }
  }
  return mejor;
}

function cotRender(){
  // Read custom input if applicable
  if(document.getElementById('cot-eng-custom-wrap').classList.contains('show')){
    const v = parseFloat(document.getElementById('cot-eng-custom-input').value)||0;
    cotState.engCustom = v;
  }
  // [v1.8.2] Leer depósito de garantía si está activo
  const depWrap = document.getElementById('cot-deposito-custom-wrap');
  if(depWrap && depWrap.classList.contains('show')){
    const v = parseFloat(document.getElementById('cot-deposito-input').value)||0;
    cotState.deposito = v;
  } else {
    cotState.deposito = 0;
  }
  
  const engPay = cotCalcEngancheAmount();
  const rentasGarantia = cotState.rentas * cotState.planRenta;
  const depositoGarantia = cotState.deposito || 0;
  const totalInicial = engPay + rentasGarantia + depositoGarantia;
  
  // Mensualidad: plan + remanente equipo / plazo + servicios
  let planEffective = cotState.planRenta;
  /* [v1.8] Titanio 10% · [v1.73.19] Platino + sin descuento */ if(cotState.port) planEffective = Math.round(cotState.planRenta * (1 - portPctPlan(cotState.plan)));
  
  const seguroPrice = cotState.seguro ? getSeguroPrice(cotState.contado) : 0;
  const controlPrice = cotState.control ? CONTROL_PRICE : 0;
  
  // Equipment remainder financed over plazo
  const remanente = Math.max(0, cotState.promo - engPay);
  const equipoMensual = Math.round(remanente / cotState.plazo);
  
  const totalMensual = planEffective + equipoMensual + seguroPrice + controlPrice;
  
  const fmx = function(n){return n.toLocaleString('es-MX');};
  
  // [v1.73.23] Resumen compacto: arriba los dos números que pregunta el cliente
  // (pago inicial y mensualidad); abajo el mismo desglose de siempre.
  let h = '';
  
  // [v1.9.6] Upcoming notice — solo si la fecha es REALMENTE futura
  if(cotState.isUpcoming && cotState.futStart){
    const _fpStart2 = new Date(cotState.futStart + 'T00:00:00');
    const _today2 = new Date(); _today2.setHours(0,0,0,0);
    if(_fpStart2 > _today2){
      h += '<div style="background:linear-gradient(135deg,#FF9500,#FF6F00);color:#fff;padding:8px 12px;border-radius:8px;font-size:12px;margin-bottom:10px"><b>Disponible a partir del '+fmtVigShort(cotState.futStart)+'</b></div>';
    }
  }
  
  h += '<div class="ct-totales">';
  h += '<div class="ct-total"><span>Pago inicial</span><b>$'+fmx(totalInicial)+'</b></div>';
  h += '<div class="ct-total"><span>Mensualidad total</span><b>$'+fmx(totalMensual)+'</b></div>';
  h += '</div>';
  h += '<div class="ct-desglose">';
  
  // Equipo
  h += '<div class="cot-resumen-row"><span class="cot-resumen-label">Precio promo equipo</span><span class="cot-resumen-val">'+(cotState.promo === 0 ? 'Incluido' : '$'+cotState.promo.toLocaleString('es-MX',{minimumFractionDigits:2,maximumFractionDigits:2}))+'</span></div>';
  
  // Enganche
  h += '<div class="cot-resumen-row"><span class="cot-resumen-label">Enganche';
  if(cotState.engPct!==null && cotState.engPct>0) h+=' ('+cotState.engPct+'%)';
  h+='</span><span class="cot-resumen-val">$'+fmx(engPay)+'</span></div>';
  
  // Rentas garantía
  if(cotState.rentas > 0){
    h += '<div class="cot-resumen-row"><span class="cot-resumen-label">'+cotState.rentas+' renta'+(cotState.rentas>1?'s':'')+' en garantía</span><span class="cot-resumen-val">$'+fmx(rentasGarantia)+'</span></div>';
  }
  // [v1.8.2] Depósito de garantía (se suma al pago inicial, NO disminuye mensualidad)
  if(depositoGarantia > 0){
    h += '<div class="cot-resumen-row"><span class="cot-resumen-label">Depósito de garantía</span><span class="cot-resumen-val">$'+fmx(depositoGarantia)+'</span></div>';
  }
  
  // Mensualidad detail
  h += '<div class="cot-resumen-row ct-sep"><span class="cot-resumen-label">Plan '+cotState.plan+'</span><span class="cot-resumen-val">$'+fmx(cotState.planRenta)+'</span></div>';
  
  if(cotState.port){
    const ahorro = cotState.planRenta - planEffective;
    h += '<div class="cot-resumen-row discount"><span class="cot-resumen-label">Descuento portabilidad (-'+Math.round(portPctPlan(cotState.plan)*100)+'%)</span><span class="cot-resumen-val">-$'+fmx(ahorro)+'</span></div>';
  }
  
  // Equipo financiamiento
  if(equipoMensual > 0){
    h += '<div class="cot-resumen-row"><span class="cot-resumen-label">Equipo a '+cotState.plazo+'m ($'+fmx(remanente)+' / '+cotState.plazo+')</span><span class="cot-resumen-val">+$'+fmx(equipoMensual)+'</span></div>';
  }
  
  if(cotState.control){
    h += '<div class="cot-resumen-row"><span class="cot-resumen-label">Control de datos</span><span class="cot-resumen-val">+$'+fmx(controlPrice)+'</span></div>';
  }
  if(cotState.seguro){
    h += '<div class="cot-resumen-row"><span class="cot-resumen-label">Seguro AT&T Protección</span><span class="cot-resumen-val">+$'+fmx(seguroPrice)+'</span></div>';
  }
  
  // Accessories (paid in cash, NOT financed)
  if(cartAcc.length > 0){
    const accTotal = cartAcc.reduce(function(s,a){return s+a.price;},0);
    h += '<div class="cot-resumen-row ct-sep ct-acc"><span class="cot-resumen-label">Accesorios (contado)</span><span class="cot-resumen-val">$'+fmx(accTotal)+'</span></div>';
    cartAcc.forEach(function(a){
      h += '<div class="cot-acc-row"><span>• '+a.name+'</span><span>$'+fmx(a.price)+'</span></div>';
    });
  }
  h += '</div>';
  
  // [v1.8.2] Bullet especial del plan Titanio: argumento de cierre
  if(cotState.plan==='Titanio'){
    h += '<div style="background:linear-gradient(135deg,#878681 0%,#5C5B58 100%);color:#fff;padding:10px 12px;border-radius:10px;margin-top:8px;font-size:13px;display:flex;align-items:flex-start;gap:8px"><span style="font-size:18px;line-height:1">✓</span><span><b>Beneficio Titanio:</b> Cámbialo al año · Factura 13 por uno nuevo de la misma familia.<br><span style="font-size:10px;opacity:.85">Sujeto a disponibilidad. Aplican restricciones.</span></span></div>';
  }
  
  if(cotState.port){
    h += '<div class="ct-port-nota">Descuento por 6 meses, después: $'+fmx(cotState.planRenta + equipoMensual + seguroPrice + controlPrice)+'/mes</div>';
  }
  
  document.getElementById('cot-resumen').innerHTML = h;
  // [v1.10.76] Sugerencia de subir de plan (solo si le baja el desembolso de hoy
  // al cliente, con balance). [v1.73.23] En su propio bloque, abajo del resumen.
  const _sug = document.getElementById('cot-sugerencia');
  if(_sug) _sug.innerHTML = _bloqueSugerenciaPlan();
  const _engMonto = document.getElementById('cot-eng-monto');
  if(_engMonto) _engMonto.textContent = '$' + fmx(engPay);
  if(typeof renderCommission === 'function') renderCommission();
}

// [v1.10.76] HTML del bloque de sugerencia de plan. [v1.10.80] tematizado (clases .plan-upsell).
// [v1.73.23] Compacto: plan sugerido y botón en un renglón; abajo las cajas
// (sale hoy, mensualidad y, si sube, tu comisión) con el antes tachado.
function _bloqueSugerenciaPlan(){
  const s = calcularMejorPlan();
  if(!s) return '';
  const fmx0 = function(n){return Math.round(n).toLocaleString('es-MX');};
  const caja = function(lbl, antes, ahora, cls){
    return '<div class="plan-upsell-box'+(cls?' '+cls:'')+'"><div class="plan-upsell-box-label">'+lbl+'</div>'
      +'<div class="plan-upsell-box-val"><s>$'+fmx0(antes)+'</s><b>$'+fmx0(ahora)+'</b></div></div>';
  };
  // [v1.11.63] Lo que el cambio de plan le deja AL ASESOR. El incentivo de
  // equipo NO paga abajo de Azul 3: subir de Azul 2 a Azul 3 desbloquea el bono
  // de marca completo. [v1.73.7] El bono de marca ahora es en puntos.
  const _cAct = getPlanCommission(cotState.plan, cotState.device.id, cotState.tipo) + getEquipmentIncentive(cotState.device.id, cotState.plan);   // [v1.73.42]
  const _cNew = getPlanCommission(s.plan, cotState.device.id, cotState.tipo) + getEquipmentIncentive(cotState.device.id, s.plan);
  const _dif = _cNew - _cAct;
  let h = '';
  h += '<div class="plan-upsell ct-up">';
  h += '<div class="ct-up-head"><div class="ct-up-tit">'+wordmarkHTML(s.plan,17)+'<span>conviene más</span></div>';
  h += '<button type="button" class="plan-upsell-btn" onclick="aplicarSugerenciaPlan(\''+s.plan.replace(/'/g,"\\'")+'\')">Cambiar a '+s.plan+'</button></div>';
  h += '<div class="plan-upsell-boxes'+(_dif > 0 ? ' tres' : '')+'">';
  h += caja(s.tipo === 'garantia' ? 'Sale hoy (garantía)' : 'Sale hoy', s.entradaActual, s.entrada, 'pu-baja');
  h += caja('Mensualidad', s.mensualActual, s.mensual, '');
  if(_dif > 0) h += caja('Tu comisión', _cAct, _cNew, 'pu-mio');
  h += '</div>';
  if(_dif > 0){
    const _incAct = puntosEquipo(cotState.device.id, cotState.plan);
    const _incNew = puntosEquipo(cotState.device.id, s.plan);
    if(_incNew > 0 && _incAct === 0){
      h += '<div class="pu-unlock">Desbloquea '+fmx0(_incNew)+' pts de '+cotState.device.brand.toLowerCase()+'</div>';
    }
  }
  h += '</div>';
  return h;
}

// [v1.10.76] Aplica la sugerencia: cambia el plan y rearma la cotización.
function aplicarSugerenciaPlan(plan){
  if(typeof selectPlan === 'function') selectPlan(plan);   // cambia curPlan + price result
  if(typeof openCotModal === 'function') openCotModal();   // rearma la cotización en el nuevo plan
}



function toggleCommSection(e){
  if(e) e.stopPropagation();
  const sec = document.getElementById('comm-section');
  if(sec){
    sec.classList.toggle('expanded');
    sec.setAttribute('aria-expanded', String(sec.classList.contains('expanded')));   // [v1.73.23]
  }
}
// [v1.73.23] En la cotización, los renglones con role="button" (servicios y
// comisión) también responden a Enter y Espacio desde el teclado.
document.addEventListener('keydown', function(e){
  if(e.key !== 'Enter' && e.key !== ' ') return;
  const t = e.target;
  if(!t || !t.getAttribute || t.tagName === 'BUTTON' || t.getAttribute('role') !== 'button') return;
  if(!t.closest('#cot-overlay')) return;
  e.preventDefault();
  t.click();
});

function renderCommission(){
  if(typeof calculateTotalCommission !== 'function') return;
  const sec = document.getElementById('comm-section');
  if(!sec) return;
  if(!cotState || !cotState.device || !cotState.plan){
    sec.style.display = 'none';
    return;
  }
  sec.style.display = 'block';
  const c = calculateTotalCommission(cotState);
  if(!c){ sec.style.display = 'none'; return; }
  
  const fmx = function(n){return n.toLocaleString('es-MX');};
  document.getElementById('comm-amount').textContent = '$' + fmx(c.total);
  
  let h = '';
  // [v1.73.19] Plan sin comisión en el esquema (Platino +): se marca "—", no $0.
  const _sinEsquema = typeof PLAN_COMMISSION !== 'undefined' && !(cotState.plan in PLAN_COMMISSION);
  h += '<div class="comm-row"><span class="comm-row-label">Plan ' + cotState.plan + '</span><span class="comm-row-amount">' + (_sinEsquema ? '—' : '$' + fmx(c.plan)) + '</span></div>';
  // [v1.73.42] Por qué sale $0: iPhone en pospago comisiona de Black para arriba.
  if(!_sinEsquema && _iphoneSinComision(cotState.device.id, cotState.plan, cotState.tipo)){
    h += '<div class="comm-row"><span class="comm-row-label" style="font-size:11px;color:var(--label3);font-style:italic">iPhone en pospago comisiona desde plan Black</span><span></span></div>';
  }
  // [v1.73.47] Promoción de temporada: la base solo se paga con la tienda al 100%.
  if(!_sinEsquema && _iphonePromoTemporada(cotState.device.id, cotState.plan, cotState.tipo)){
    h += '<div class="comm-row"><span class="comm-row-label" style="font-size:11px;color:var(--label3);font-style:italic">Promoción de temporada hasta el 31 dic: se paga si la tienda llega al 100% de Pospago Equipo</span><span></span></div>';
  }
  
  // [v1.73.7] Incentivo de marca en PUNTOS: renglón aparte, no suma al total en pesos.
  const _pts = puntosEquipo(cotState.device.id, cotState.plan);
  if(_pts > 0){
    h += '<div class="comm-row"><span class="comm-row-label">Puntos ' + cotState.device.brand.toLowerCase() + '</span><span class="comm-row-amount" style="color:#FF6F00">+' + fmx(_pts) + ' pts</span></div>';
  } else {
    const _ptsPot = puntosEquipo(cotState.device.id);
    if(_ptsPot > 0){
      h += '<div class="comm-row"><span class="comm-row-label" style="font-size:11px;color:var(--label3);font-style:italic">Ganas ' + fmx(_ptsPot) + ' pts desde plan Azul 3</span><span></span></div>';
    }
  }
  
  if(c.seguro > 0 || c.control > 0){
    h += '<div style="height:6px"></div>';
    if(c.seguro > 0){
      h += '<div class="comm-row"><span class="comm-row-label">Seguro AT&T</span><span class="comm-row-amount">$' + fmx(c.seguro) + '</span></div>';
    }
    if(c.control > 0){
      h += '<div class="comm-row"><span class="comm-row-label">Control de datos (80%)</span><span class="comm-row-amount">$' + fmx(c.control) + '</span></div>';
    }
  }
  
  // [v1.72.5] Accesorios por marca, según el esquema 2026.
  if(c.accessoriesBase > 0){
    h += '<div style="height:6px"></div>';
    if(c.accessoriesAlpha > 0){
      h += '<div class="comm-row"><span class="comm-row-label">Accesorios ALPHACOMM (10%)</span><span class="comm-row-amount">$' + fmx(c.accessoriesAlpha) + '</span></div>';
    }
    if(c.accessoriesOtras > 0){
      h += '<div class="comm-row"><span class="comm-row-label">Accesorios otras marcas (2%)</span><span class="comm-row-amount">$' + fmx(c.accessoriesOtras) + '</span></div>';
    }
  }
  
  h += '<div class="comm-row total"><span class="comm-row-label">Total estimado</span><span class="comm-row-amount">$' + fmx(c.total) + '</span></div>';
  // [v1.72.5] Bono de valor: aparte del total y en verde, porque solo se cobra
  // si la tienda llega al 100%. Sumarlo haria creer al asesor que ya lo gano.
  if(c.bonoValor > 0){
    h += '<div style="margin-top:10px;background:rgba(22,163,74,0.10);border-radius:8px;padding:9px 11px">';
    h += '<div style="display:flex;justify-content:space-between;align-items:center;gap:8px">';
    h += '<span style="font-size:12.5px;font-weight:700;color:#16A34A">Si tu tienda llega al 100%</span>';
    h += '<span style="font-size:15px;font-weight:800;color:#16A34A">+$' + fmx(c.bonoValor) + '</span></div>';
    h += '<div style="font-size:11px;color:#16A34A;margin-top:2px">Bono de valor plan ' + cotState.plan + ' · pago semanal</div>';
    h += '</div>';
  }
  h += '<div class="comm-disclaimer">Estimado · sujeto a 80% de cuota de tienda y mínimo 2 ventas a la semana</div>';
  
  document.getElementById('comm-body-inner').innerHTML = h;
}

// [v1.10.25] Validación: el tipo de operación es obligatorio antes de enviar.
// Si falta, resalta el selector, hace scroll hacia él y bloquea el envío.
function cotValidarTipo(){
  if(cotState && cotState.tipo){ return true; }
  const aviso = document.getElementById('cot-tipo-aviso');
  if(aviso){
    aviso.classList.remove('cot-tipo-aviso-ok');
    aviso.textContent = 'Debes elegir Pospago o Renovación para enviar';
  }
  // Resaltar brevemente el selector
  const grid = document.getElementById('cot-tipo-grid');
  if(grid){
    grid.scrollIntoView({behavior:'smooth', block:'center'});
    grid.style.transition = 'transform .12s ease';
    grid.style.transform = 'scale(1.04)';
    setTimeout(function(){ grid.style.transform = ''; }, 220);
  }
  return false;
}


function cotSend(){
  if(!cotValidarTipo()) return; // [v1.10.25] tipo obligatorio
  const dev = cotState.device;
  const fmx = function(n){return n.toLocaleString('es-MX');};
  const engPay = cotCalcEngancheAmount();
  const rentasGarantia = cotState.rentas * cotState.planRenta;
  // [v1.8.3] Depósito de garantía: suma al pago inicial
  const depositoGarantia = cotState.deposito || 0;
  const totalInicial = engPay + rentasGarantia + depositoGarantia;
  
  let planEffective = cotState.planRenta;
  /* [v1.8] Titanio 10% · [v1.73.19] Platino + sin descuento */ if(cotState.port) planEffective = Math.round(cotState.planRenta * (1 - portPctPlan(cotState.plan)));
  const seguroPrice = cotState.seguro ? getSeguroPrice(cotState.contado) : 0;
  const controlPrice = cotState.control ? CONTROL_PRICE : 0;
  const remanente = Math.max(0, cotState.promo - engPay);
  const equipoMensual = Math.round(remanente / cotState.plazo);
  const totalMensual = planEffective + equipoMensual + seguroPrice + controlPrice;
  const totalMensualSinPort = cotState.planRenta + equipoMensual + seguroPrice + controlPrice;
  
  let msg = '';
  // [v1.10.37] Saludo personalizado según tipo de operación (POSPAGO/RENOVACION).
  // [v1.10.67] Saludo cordial al cliente al inicio del mensaje. Si el ejecutivo
  // no puso el nombre del cliente, se omite el nombre pero el saludo se mantiene.
  // [v1.72.14] Hasta 2 nombres del cliente ("Juan Pérez"), no solo el primero.
  const _clienteNombreTxt = (cotState.cliente||'').trim().split(/\s+/).slice(0,2).join(' ') || '';
  const _esRenovacion = (cotState.tipo === 'RENOVACION');
  const _asesorPrimerNombre = (asesorData && asesorData.name) ? asesorData.name.split(/\s+/)[0] : 'su asesor';
  if(_clienteNombreTxt){
    msg += '¡Hola ' + _clienteNombreTxt + '! 👋\n';
  } else {
    msg += '¡Hola! 👋\n';
  }
  if(_esRenovacion){
    msg += 'Soy ' + _asesorPrimerNombre + ' de AT&T. Tengo lista su cotización de renovación 🎉\n\n';
  } else {
    msg += 'Soy ' + _asesorPrimerNombre + ' de AT&T. Le comparto su cotización personalizada:\n\n';
  }
  msg += '📦 *' + dev.name + '*\n';
  msg += '💾 ' + dev.storage + '\n';
  if(dev.bundle) msg += '🎁 Incluye: ' + dev.bundle + '\n';
  msg += '\n';
  
  if(cotState.isUpcoming && cotState.futStart){
    // [v1.9.6] Solo si la fecha es realmente futura
    const _fpStart3 = new Date(cotState.futStart + 'T00:00:00');
    const _today3 = new Date(); _today3.setHours(0,0,0,0);
    if(_fpStart3 > _today3){
      msg += '⏳ *Disponible a partir del ' + fmtVigShort(cotState.futStart) + '*\n\n';
    }
  }
  
  msg += '📋 *Plan ' + cotState.plan + ' a ' + cotState.plazo + ' meses*\n';
  // [v1.9.30] Mensaje "Incluido en el plan*" con leyenda legal al final del mensaje.
  if(cotState.promo === 0){
    msg += '💰 Precio del equipo: *Incluido en el plan** ✨\n';
  } else {
    msg += '💰 Precio del equipo: $' + fmx(cotState.promo.toFixed(2)) + '\n';
    msg += '🏷️ Descuento: ' + cotState.descPct + '%\n';
  }
  if(cotState.port){
    msg += '🔄 Cliente con portabilidad: ' + Math.round(portPctPlan(cotState.plan)*100) + '% desc. plan x 6 meses\n';
  }
  msg += '\n';
  
  msg += '💵 *Pago inicial*\n';
  if(engPay > 0) msg += '• Enganche: $' + fmx(engPay) + '\n';
  if(rentasGarantia > 0) msg += '• ' + cotState.rentas + ' renta' + (cotState.rentas>1?'s':'') + ' en garantía: $' + fmx(rentasGarantia) + '\n';
  if(depositoGarantia > 0) msg += '• Depósito de garantía: $' + fmx(depositoGarantia) + '\n';
  msg += '• *Total: $' + fmx(totalInicial) + '*\n\n';
  
  msg += '📅 *Mensualidad: $' + fmx(totalMensual) + '*\n';
  // [v1.10.70] Equivalente semanal exacto — antes redondeaba hacia abajo, lo
  // que generaba diferencias de unos pesos que podían molestar al cliente.
  // Ahora se calcula con dos decimales y se muestran centavos solo si los
  // hay (ej. $336.50 con centavos / $300 si es entero).
  if(totalMensual > 0){
    var _sem = totalMensual / 4;
    var _semTxt = (_sem % 1 === 0) ? fmx(_sem) : fmx(_sem.toFixed(2));
    msg += '_(o $' + _semTxt + '/semana)_\n';
  }
  if(cotState.port){
    msg += '_(Después del año 1: $' + fmx(totalMensualSinPort) + '/mes)_\n';
  }
  msg += '\n';
  
  // [v1.8.3] Beneficio Titanio en el texto
  if(cotState.plan==='Titanio'){
    msg += '✓ *Beneficio Titanio*\n';
    msg += 'Cámbialo al año (Factura 13) por uno nuevo de la misma familia.\n';
    msg += '_Sujeto a disponibilidad. Aplican restricciones._\n\n';
  }
  
  // Sales argument
  if(dev.sell && dev.sell.length>0){
    msg += '✨ *¿Por qué este equipo?*\n';
    dev.sell.slice(0,2).forEach(function(s){msg += '• ' + s + '\n';});
    msg += '\n';
  }
  
  // Accessories
  if(cartAcc.length > 0){
    const accTotal = cartAcc.reduce(function(s,a){return s+a.price;},0);
    msg += '🎁 *Accesorios incluidos*\n';
    cartAcc.forEach(function(a){
      msg += '• *' + a.name + '* — $' + fmx(a.price) + '\n';
      if(a.bondad) msg += '  _' + a.bondad + '_\n';
    });
    msg += '*Total accesorios: $' + fmx(accTotal) + '*\n\n';
  }
  
  // [v1.10.68] Cierre estilo consultor — sobrio, directo, con recomendación
  // explícita. Reemplaza el cierre tipo folleto anterior por uno más
  // profesional que se siente como consejo de un asesor experto.
  if(_esRenovacion){
    msg += '✅ Mi recomendación: aprovechemos hoy. Las condiciones actuales son muy competitivas ';
    msg += 'y le dejo todo listo en el momento.\n\n';
  } else {
    msg += '✅ Mi recomendación: avancemos hoy. El precio es competitivo, su número se conserva ';
    msg += 'y yo me encargo de todo el proceso.\n\n';
  }
  // [v1.8.9] Usar perfil efectivo (override local si existe)
  const _perfilWA = (typeof getPerfilEfectivo === 'function') ? getPerfilEfectivo() : {
    name: (asesorData ? asesorData.name : ''),
    phone: (asesorData ? asesorData.phone : ''),
    sucursal: (asesorData ? asesorData.sucursal : '')
  };
  // [v1.10.69] Bloque del asesor: "Atendido por:" va en línea propia (negritas)
  // y debajo los datos. Antes iba todo en una sola línea y se veía encimado
  // con el nombre.
  if(_perfilWA.name){
    msg += '*Atendido por:*\n';
    msg += '👤 ' + _perfilWA.name + '\n';
    if(_perfilWA.phone) msg += '📞 ' + _perfilWA.phone + '\n';
    if(_perfilWA.sucursal) msg += '🏢 ' + _perfilWA.sucursal + '\n';
    msg += '\n';
  }
  // [v1.9.30] Leyenda legal cuando equipo va sin costo (anti-PROFECO / claridad).
  if(cotState.promo === 0){
    msg += '_*Equipo sin costo sujeto a permanencia del plazo contratado. Cancelación anticipada genera cobro del equipo._\n\n';
  }
  // [v1.10.67] Cierre en negritas (antes iba en cursiva).
  msg += '*Cotización generada por Prime MX*';
  
  // [v1.10.36 FIX HONOR/HUAWEI] El bug de contadores por texto es exclusivo de
  // teléfonos Honor/Huawei: su capa MagicOS/EMUI CONGELA la app apenas pasa a
  // segundo plano (al abrir el selector de compartir), matando la escritura a
  // Firestore antes de que termine. La cotización se perdía sin contar.
  //
  // ANTES (v1.10.31): se lanzaba registrarCotizacion en paralelo y se abría el
  // share tras una carrera de 700ms — insuficiente, MagicOS congelaba antes.
  //
  // AHORA: se ESPERA (await) a que registrarCotizacion termine por completo
  // —escritura a Firestore confirmada— y SOLO ENTONCES se abre el share. Cuando
  // MagicOS congele la app, ya no hay nada pendiente que matar. El costo es
  // ~1-2s de espera con feedback visual; el beneficio es que la cotización
  // SIEMPRE cuenta. No perjudica a otros teléfonos: solo añade una espera corta.
  const hasCRM = (typeof hasCRMAccess === 'function') && hasCRMAccess();

  if(hasCRM){
    const cotizacionInfo = buildCotizacionParaCliente();
    scheduleModalOnReturn(cotizacionInfo);
  }

  // Feedback visual: el botón muestra "Enviando..." mientras persiste, para que
  // la espera no se sienta como que la app se trabó.
  // [v1.73.23] El botón de ESTE envío (antes tomaba el primer .cot-btn-send del
  // documento, que era el de imagen) y se guarda su HTML para no perder el ícono.
  const _btnSend = document.querySelector('#cot-overlay button[onclick="cotSend()"]');
  let _btnTxtOrig = null;
  if(_btnSend){
    _btnTxtOrig = _btnSend.innerHTML;
    // [v1.73.24] El botón de WhatsApp en texto es solo ícono: ahí va un indicador que gira.
    if(_btnSend.classList.contains('ct-ico')) _btnSend.innerHTML = '<span class="ct-spin" role="img" aria-label="Enviando"></span>';
    else _btnSend.textContent = 'Enviando...';
    _btnSend.style.opacity = '0.7';
    _btnSend.style.pointerEvents = 'none';
  }

  // Esperar a que la cotización quede COMPLETAMENTE registrada antes de abrir
  // el selector de compartir.
  // Red de seguridad: si la escritura tarda más de 6s (conexión muy lenta o
  // caída), se abre el share igual — el dato YA está encolado en localStorage
  // y el flush al regresar a la app lo terminará de persistir. Así el envío
  // nunca se queda colgado esperando indefinidamente.
  // [v1.73.34] El registro se arma AQUÍ y se usa el mismo id para revertir. Antes el
  // id se tomaba del último de la cola, pero al persistir bien la cola ya quedaba
  // vacía: si el asesor cancelaba compartir, la cotización se contaba igual.
  const _payloadTxt = buildCotizacionPayload('texto');
  const _regProm = registrarCotizacion('texto', {payload: _payloadTxt}).catch(function(e){
    console.warn('[registrarCotizacion texto] error final:', e);
    return false;
  });
  const _timeout = new Promise(function(res){
    setTimeout(function(){ res('timeout'); }, 6000);
  });
  Promise.race([_regProm, _timeout]).then(function(resultado){
    if(resultado === 'timeout'){
      console.warn('[cotSend texto] persistencia lenta — se abre share, la cola completará el registro');
    }
    // ID de la cotización registrada (para revertir si el asesor cancela el share)
    const _ultimaCotizacionId = _payloadTxt ? _payloadTxt.id : null;
    // Restaurar el botón antes de cerrar el modal
    if(_btnSend && _btnTxtOrig !== null){
      _btnSend.innerHTML = _btnTxtOrig;
      _btnSend.style.opacity = '';
      _btnSend.style.pointerEvents = '';
    }
    // Ahora sí: abrir el selector de compartir.
    enviarCotizacionTexto(msg, _ultimaCotizacionId, hasCRM);
    cotClose();
  });
}

// [v1.10.17] Envío de cotización por texto con selector NATIVO del dispositivo.
// Usa navigator.share (Web Share API) si está disponible. En desktop / sin
// soporte, cae a wa.me como fallback.
async function enviarCotizacionTexto(msg, cotizacionId, hasCRM){
  if(!msg) return;
  
  // Si el dispositivo soporta navigator.share con texto, usarlo (Android/iOS modernos)
  if(navigator.share){
    const vig = _vigilarSalidaDeApp();   // [v1.73.41]
    try{
      await navigator.share({
        title: 'Cotización Prime MX',
        text: msg
      });
      vig.soltar();
      // Share exitoso: la cotización ya está encolada/persistiéndose
      return;
    }catch(e){
      // Si el asesor canceló el selector, NO contar la cotización
      // [v1.73.41] ...salvo que haya salido a otra app: entonces sí lo envió.
      if(e.name === 'AbortError'){
        _decidirCancelacion(vig, function(compartio){
          if(compartio) return;
          if(cotizacionId && typeof revertirCotizacionEncolada === 'function'){
            revertirCotizacionEncolada(cotizacionId);
          }
          if(hasCRM && typeof cancelScheduledModal === 'function'){
            cancelScheduledModal();
          }
        });
        return;
      }
      vig.soltar();
      // Otro error (no AbortError): caer al fallback wa.me
      console.warn('[enviarCotizacionTexto] navigator.share falló, fallback:', e.message);
    }
  }
  
  // Fallback: abrir wa.me (desktop o dispositivos sin Web Share API)
  const waUrl = 'https://wa.me/?text=' + encodeURIComponent(msg);
  window.open(waUrl, '_blank');
}

// [v1.10.11] Programar apertura del modal CRM cuando el usuario regrese
// a la PWA después de enviar a WhatsApp. Usa visibilitychange en lugar de
// setTimeout (mucho más confiable en Android).
// [v1.10.12] Refactor: el listener se arma SIEMPRE temprano (incluso antes
// de navigator.share). Una bandera _pendingCRMModal determina si dispara
// el modal al regresar. Esto evita el race condition donde el evento
// visibilitychange ocurría ANTES de que se registrara el listener.
let _pendingCRMModal = null;
function scheduleModalOnReturn(cotizacionInfo){
  if(!cotizacionInfo) return;
  // Guardar para cuando el evento dispare
  _pendingCRMModal = cotizacionInfo;
  // Si ya hay listener, no agregar otro (es global, una vez por sesión basta)
  if(window._crmReturnListenerAttached) return;
  window._crmReturnListenerAttached = true;
  
  // Listener que se ejecuta cuando la pestaña vuelve a ser visible.
  // Esto pasa cuando el usuario regresa de WhatsApp a la PWA.
  document.addEventListener('visibilitychange', function onVisibility(){
    if(document.visibilityState !== 'visible') return;
    if(!_pendingCRMModal) return;
    // Pequeño delay para que la animación de cambio de app termine
    setTimeout(function(){
      const info = _pendingCRMModal;
      _pendingCRMModal = null;
      try{
        if(typeof openSaveClientModal === 'function') openSaveClientModal(info);
      }catch(e){ console.warn('[CRM] modal on return:', e); }
    }, 300);
  });
}

// [v1.10.12] Cancelar modal CRM pendiente (usar si el usuario cancela el share)
function cancelScheduledModal(){
  _pendingCRMModal = null;
}


// ── ACCESSORIES ─────────────────────────────────────────────────────────────
let cartAcc = [];  // selected accessories for current ficha session

function getAccsForDevice(devId){
  // Resolve base id
  let bid = devId;
  for(const b in STORAGE_VARIANTS){
    if(STORAGE_VARIANTS[b].some(function(v){return v[1]===devId})){bid=b;break;}
  }
  const isIOS = CAT.ios.find(function(d){return d.id===devId||d.id===bid;})!==undefined;
  const compatTags = DEVICE_ACC_COMPAT[bid]||DEVICE_ACC_COMPAT[devId]||[];
  
  const out = [];
  ACCESSORIES.forEach(function(a){
    const ac = a.compat;
    if(isIOS){
      if(ac.indexOf('all')>=0){out.push(a);return;}
      let match = false;
      compatTags.forEach(function(t){if(ac.indexOf(t)>=0)match=true;});
      if(match){out.push(a);return;}
      if(ac.indexOf('usbc')>=0){out.push(a);return;}
    } else {
      if(ac.indexOf('all')>=0||ac.indexOf('android')>=0) out.push(a);
    }
  });
  return out;
}

function isAccSelected(sku){
  return cartAcc.some(function(a){return a.sku===sku;});
}
function toggleAcc(sku){
  const idx = cartAcc.findIndex(function(a){return a.sku===sku;});
  if(idx>=0){
    cartAcc.splice(idx,1);
  } else {
    const acc = ACCESSORIES.find(function(a){return a.sku===sku;});
    if(acc) cartAcc.push(acc);
  }
  renderAccTab();
}
function clearAccCart(){
  cartAcc = [];
  renderAccTab();
}

function renderAccTab(){
  const el = document.getElementById('acc-tab-content');
  if(!el || !curFichaId) return;
  
  const accs = getAccsForDevice(curFichaId);
  if(accs.length===0){
    el.innerHTML = '<div style="text-align:center;padding:40px 20px;color:var(--label3)"><div style="font-size:14px">No hay accesorios disponibles para este equipo</div></div>';
    return;
  }
  
  // Group by category
  const cats = {
    'cable':{title:'Cables',icon:'<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"><path d="M6 7v5a6 6 0 0 0 12 0V7"/><path d="M9 2v5M15 2v5M12 18v4"/></svg>',items:[]},
    'charger':{title:'Cargadores',icon:'<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M5 18H3a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h3.19M15 6h2a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2h-3.19"/><line x1="23" y1="13" x2="23" y2="11"/><polyline points="11 6 7 12 13 12 9 18"/></svg>',items:[]},
    'case':{title:'Fundas',icon:'<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z"/></svg>',items:[]},
    'screen':{title:'Micas y vidrios',icon:'<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"><rect x="6" y="2.5" width="12" height="19" rx="2.5"/><path d="M10 18.5h4"/></svg>',items:[]}
  };
  accs.forEach(function(a){if(cats[a.cat]) cats[a.cat].items.push(a);});
  
  let h = '';
  ['cable','charger','case','screen'].forEach(function(catKey){
    const cat = cats[catKey];
    if(cat.items.length===0) return;
    h += '<div class="acc-cat-title"><span class="acc-cat-title-icon">'+cat.icon+'</span> '+cat.title+' ('+cat.items.length+')</div>';
    cat.items.forEach(function(a,i){
      const sel = isAccSelected(a.sku);
      const iconMap = {cable:'<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"><path d="M6 7v5a6 6 0 0 0 12 0V7"/><path d="M9 2v5M15 2v5M12 18v4"/></svg>',charger:'<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M5 18H3a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h3.19M15 6h2a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2h-3.19"/><line x1="23" y1="13" x2="23" y2="11"/><polyline points="11 6 7 12 13 12 9 18"/></svg>',case:'<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z"/></svg>',screen:'<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"><rect x="6" y="2.5" width="12" height="19" rx="2.5"/><path d="M10 18.5h4"/></svg>'};
      const brandBtn = (a.brand && BRAND_INFO[a.brand]) ? '<button class="brand-info-btn" onclick="event.stopPropagation();showProductInfo(\''+a.sku+'\')">ⓘ Ver detalles</button>' : '';
      h += '<div class="acc-card'+(sel?' selected':'')+'" onclick="toggleAcc(\'' +a.sku+'\')" style="animation-delay:'+(i*30)+'ms">';
      h += '<div class="acc-icon">'+iconMap[a.cat]+'</div>';
      h += '<div class="acc-info">';
      h += '<div class="acc-name">'+a.name+'</div>';
      h += '<div style="display:flex;align-items:center;gap:4px;flex-wrap:wrap">';
      h += '<div class="acc-sku">SKU: '+a.sku+'</div>';
      if(a.line){h += '<div style="font-size:10px;color:var(--ios-purple);font-weight:600">· '+a.line+'</div>';}
      h += '</div>';
      if(a.bondad){h += '<div style="font-size:11px;color:var(--label3);margin-top:3px;font-style:italic;line-height:1.3">'+a.bondad+'</div>';}
      h += brandBtn;
      h += '</div>';
      h += '<div class="acc-price">$'+a.price.toLocaleString('es-MX')+'</div>';
      h += '<div class="acc-check">✓</div>';
      h += '</div>';
    });
  });
  
  // Cart bar at bottom
  if(cartAcc.length>0){
    const total = cartAcc.reduce(function(s,a){return s+a.price;},0);
    h += '<div class="acc-cart-bar">';
    h += '<div class="acc-cart-info">';
    h += '<div class="acc-cart-count">'+cartAcc.length+' accesorio'+(cartAcc.length!==1?'s':'')+' agregado'+(cartAcc.length!==1?'s':'')+'</div>';
    h += '<div class="acc-cart-total">$'+total.toLocaleString('es-MX')+'</div>';
    h += '</div>';
    h += '<button class="acc-cart-clear" onclick="clearAccCart()">Limpiar</button>';
    h += '</div>';
  }
  
  el.innerHTML = h;
}

// Reset cart when changing ficha
function resetAccCart(){
  cartAcc = [];
}


// ── BRAND INFO ─────────────────────────────────────────────────────────────


function showProductInfo(sku){
  const acc = ACCESSORIES.find(function(a){return a.sku===sku;});
  if(!acc) return;
  const brand = acc.brand;
  const info = BRAND_INFO[brand];
  if(!info) return;
  const productFeatures = PRODUCT_FEATURES[sku] || null;
  
  let h = '<div class="brand-modal-handle"></div>';
  
  // Brand header (compacta)
  h += '<div class="brand-modal-header">';
  h += '<div class="brand-modal-logo" style="background:'+info.color+'">'+info.logo+'</div>';
  h += '<div><div class="brand-modal-name">'+brand+'</div>';
  h += '<div class="brand-modal-tag">'+info.tag+'</div></div>';
  h += '</div>';
  
  // Product name + line
  h += '<div style="margin-bottom:12px">';
  h += '<div style="font-size:15px;font-weight:800;color:var(--label);letter-spacing:-.2px;margin-bottom:2px">'+acc.name+'</div>';
  if(acc.line){h += '<div style="font-size:11px;color:var(--ios-purple);font-weight:600">Línea '+acc.line+'</div>';}
  h += '<div style="font-size:10px;color:var(--label3);font-family:monospace;margin-top:4px">SKU: '+acc.sku+'</div>';
  h += '</div>';
  
  // Per-product features (if available, otherwise fall back to brand features)
  const featuresToShow = productFeatures || info.features;
  const sectionTitle = productFeatures ? 'Características de este producto' : '¿Por qué elegir ' + brand + '?';
  
  h += '<div style="font-size:11px;font-weight:700;color:var(--label3);text-transform:uppercase;letter-spacing:.6px;margin-bottom:8px;padding-top:12px;border-top:1px solid var(--sep)">'+sectionTitle+'</div>';
  
  featuresToShow.forEach(function(f,i){
    h += '<div class="brand-feature" style="animation-delay:'+(i*60)+'ms">';
    h += '<div class="brand-feature-icon">'+f.icon+'</div>';
    h += '<div class="brand-feature-content">';
    h += '<div class="brand-feature-name">'+f.name+'</div>';
    h += '<div class="brand-feature-desc">'+f.desc+'</div>';
    h += '</div></div>';
  });
  
  h += '<button class="brand-modal-close" onclick="closeBrandInfo()">Cerrar</button>';
  document.getElementById('brand-modal-content').innerHTML = h;
  document.getElementById('brand-overlay').classList.add('show');
}

// Backwards compat: showBrandInfo still works at brand level
function showBrandInfo(brand){
  const info = BRAND_INFO[brand];
  if(!info) return;
  let h = '<div class="brand-modal-handle"></div>';
  h += '<div class="brand-modal-header">';
  h += '<div class="brand-modal-logo" style="background:'+info.color+'">'+info.logo+'</div>';
  h += '<div><div class="brand-modal-name">'+brand+'</div>';
  h += '<div class="brand-modal-tag">'+info.tag+'</div></div>';
  h += '</div>';
  h += '<div style="font-size:11px;font-weight:700;color:var(--label3);text-transform:uppercase;letter-spacing:.6px;margin-bottom:8px">¿Por qué elegir '+brand+'?</div>';
  info.features.forEach(function(f,i){
    h += '<div class="brand-feature" style="animation-delay:'+(i*60)+'ms">';
    h += '<div class="brand-feature-icon">'+f.icon+'</div>';
    h += '<div class="brand-feature-content">';
    h += '<div class="brand-feature-name">'+f.name+'</div>';
    h += '<div class="brand-feature-desc">'+f.desc+'</div>';
    h += '</div></div>';
  });
  h += '<button class="brand-modal-close" onclick="closeBrandInfo()">Cerrar</button>';
  document.getElementById('brand-modal-content').innerHTML = h;
  document.getElementById('brand-overlay').classList.add('show');
}

function closeBrandInfo(){
  document.getElementById('brand-overlay').classList.remove('show');
}



// ── COMMISSIONS ─────────────────────────────────────────────────────────────



// [v1.73.42] iPhone en POSPAGO: en estos planes (abajo de Black) ya no paga
// comisión de plan (Diego, 12-dic). De Black para arriba sigue igual; renovación
// y Android, sin cambio. Sin tipo elegido todavía, se muestra la de siempre.
var IPHONE_POSPAGO_SIN_COMISION = ['Azul 1','Azul 2','Azul 3','Plata','Oro'];
function _esIphone(deviceId){
  return !!deviceId && CAT.ios.some(function(d){ return d.id === deviceId; });
}
// [v1.73.47] PROMOCIÓN DE TEMPORADA · REGLA 9 (14 al 31 dic 2026): el iPhone 15 128GB
// en pospago Plata SÍ comisiona la base de la Tabla 1 ($530) si la tienda llega al 100%
// de Pospago Equipo; Diego (15-dic): también en Oro ($590). Fuera de la vigencia, de
// estos planes o de este equipo, la regla de arriba sigue igual.
var IPHONE_PROMO_TEMPORADA = {ids:['ip15'], planes:['Plata','Oro'], ini:'2026-12-14', fin:'2026-12-31'};
function _iphonePromoTemporada(deviceId, planName, tipo){
  var p = IPHONE_PROMO_TEMPORADA, hoy = _hoyISO();
  return tipo === 'POSPAGO' && p.ids.indexOf(deviceId) >= 0 && p.planes.indexOf(planName) >= 0 && hoy >= p.ini && hoy <= p.fin;
}
function _iphoneSinComision(deviceId, planName, tipo){
  return tipo === 'POSPAGO' && _esIphone(deviceId) && IPHONE_POSPAGO_SIN_COMISION.indexOf(planName) >= 0
    && !_iphonePromoTemporada(deviceId, planName, tipo);
}
function getPlanCommission(planName, deviceId, tipo){
  if(_iphoneSinComision(deviceId, planName, tipo)) return 0;
  return PLAN_COMMISSION[planName] || 0;
}

// [v1.11.63] Resuelve id de equipo → NOMBRE de modelo, que es la llave de
// incentivos.js. Si el id es una variante de almacenamiento sin ficha propia,
// cae al modelo base vía STORAGE_VARIANTS (mismo comportamiento de siempre:
// las variantes comparten bono).
function _incNombreDe(deviceId){
  const all = CAT.ios.concat(CAT.android);
  let d = all.find(function(x){ return x.id === deviceId; });
  if(d) return d.name;
  if(typeof STORAGE_VARIANTS !== 'undefined'){
    for(const b in STORAGE_VARIANTS){
      if(STORAGE_VARIANTS[b].some(function(v){ return v[1] === deviceId; })){
        d = all.find(function(x){ return x.id === b; });
        if(d) return d.name;
        break;
      }
    }
  }
  return null;
}
// [v1.11.63] ANTES leía EQUIPMENT_INCENTIVE de catalog.js — una tabla paralela,
// indexada por id, que había que mantener a mano en sincronía con el EQUIP_INC
// (indexado por nombre) de los 5 tableros. Ahora ambos leen incentivos.js.
// La lógica de prioridades y planes elegibles es idéntica a la de siempre.
function getEquipmentIncentive(deviceId, planName){
  const nombre = _incNombreDe(deviceId);
  if(!nombre) return 0;
  // Incentivo POR PLAN (ej. Honor 600): tiene prioridad y solo aplica en los
  // planes que define su tabla; en cualquier otro plan, $0.
  if(typeof EQUIP_INC_BY_PLAN !== 'undefined'){
    const byPlan = EQUIP_INC_BY_PLAN[nombre];
    if(byPlan){
      if(!planName) return 0;            // sin plan no se puede determinar
      return byPlan[planName] || 0;      // monto del plan o 0 si ese plan no aplica
    }
  }
  const incentive = (typeof EQUIP_INC !== 'undefined' && EQUIP_INC[nombre]) || 0;
  if(incentive === 0) return 0;
  if(!planName) return incentive;
  if(INCENTIVE_ELIGIBLE_PLANS.indexOf(planName) >= 0) return incentive;
  return 0;
}

// [v1.72.5 · Esquema 2026] ALPHACOMM paga 10% del valor y otras marcas 2%.
// Ya no hay incentivos por SKU (los $50 de Speck y Ultra Liquid terminaron);
// 'incentives' se conserva en 0 para no romper a quien lo lea.
function getAccessoriesCommission(cart, planName){
  if(!cart || cart.length === 0) return {base: 0, alpha: 0, otras: 0, incentives: 0, total: 0};
  const marcas = (typeof ALPHACOMM_BRANDS !== 'undefined') ? ALPHACOMM_BRANDS : [];
  const rA = (typeof ACC_RATE_ALPHACOMM !== 'undefined') ? ACC_RATE_ALPHACOMM : 0.10;
  const rO = (typeof ACC_RATE_OTRAS !== 'undefined') ? ACC_RATE_OTRAS : 0.02;
  let alpha = 0, otras = 0;
  cart.forEach(function(a){
    if(marcas.indexOf(a.brand) >= 0) alpha += Math.round(a.price * rA);
    else otras += Math.round(a.price * rO);
  });
  return {base: alpha + otras, alpha: alpha, otras: otras, incentives: 0, total: alpha + otras};
}

// [v1.72.5 · Esquema 2026] Bono de valor del plan: Plata $100, Oro $150,
// Black y superiores $200. Azul 1 a 3 no tienen bono.
function getBonoValor(planName){
  if(typeof BONO_VALOR === 'undefined' || !planName) return 0;
  return BONO_VALOR[planName] || 0;
}

function calculateTotalCommission(state){
  if(!state || !state.plan || !state.device) return null;
  const planComm = getPlanCommission(state.plan, state.device.id, state.tipo);   // [v1.73.42]
  const eqIncentive = getEquipmentIncentive(state.device.id, state.plan);
  const accComm = getAccessoriesCommission(typeof cartAcc !== 'undefined' ? cartAcc : [], state.plan);
  
  let seguroComm = 0;
  if(state.seguro && typeof getSeguroCommission === 'function'){
    seguroComm = getSeguroCommission(state.contado);
  }
  let controlComm = 0;
  if(state.control){
    controlComm = Math.round(CONTROL_PRICE_FIXED * ADDON_COMMISSION_RATE);
  }
  
  return {
    plan: planComm,
    equipment: eqIncentive,
    accessoriesBase: accComm.base,
    accessoriesAlpha: accComm.alpha,
    accessoriesOtras: accComm.otras,
    accessoriesIncentives: accComm.incentives,
    // El bono NO entra al total: solo se cobra si la tienda llega al 100%.
    // [v1.73.42] Venta sin comisión (iPhone pospago abajo de Black) tampoco trae bono.
    // [v1.73.47] La promoción de temporada solo da la comisión base: sin bono.
    bonoValor: (_iphoneSinComision(state.device.id, state.plan, state.tipo) || _iphonePromoTemporada(state.device.id, state.plan, state.tipo)) ? 0 : getBonoValor(state.plan),
    seguro: seguroComm,
    control: controlComm,
    total: planComm + eqIncentive + accComm.total + seguroComm + controlComm
  };
}

// ── TOP COMMISSIONS SCREEN ──────────────────────────────────────────────────
let topCommSelectedPlan = 'Black';

function showTopComm(){
  show('s-top-comm');
  renderTopCommPlanPills();
  renderTopCommList();
  setTimeout(function(){updateTopCommHeroColor(topCommSelectedPlan);}, 50);
}

function renderTopCommPlanPills(){
  const el = document.getElementById('top-comm-plan-pills');
  if(!el) return;
  const plans = ['Azul 3','Plata','Oro','Black','Platino']; // [v1.73.19] sin Diamante; Platino + sin comisión definida
  const activeColor = (TOP_COMM_PLAN_COLORS[topCommSelectedPlan] || {b:'#FF6F00'}).b;
  let h = '';
  plans.forEach(function(p){
    const active = p === topCommSelectedPlan;
    const style = active ? ' style="color:' + activeColor + '"' : '';
    h += '<button class="top-comm-plan-pill'+(active?' active':'')+'"'+style+' onclick="setTopCommPlan(\''+p+'\')">'+p+'</button>';
  });
  el.innerHTML = h;
}


const TOP_COMM_PLAN_COLORS = {
  'Azul 3':   { a: '#0288D1', b: '#01579B' },
  'Plata':    { a: '#90A4AE', b: '#455A64' },
  'Oro':      { a: '#FFB300', b: '#FF6F00' },
  'Black':    { a: '#37474F', b: '#000000' },
  'Platino':  { a: '#9C27B0', b: '#4A148C' },
  'Diamante': { a: '#00BCD4', b: '#006064' }
};

function updateTopCommHeroColor(plan){
  const hero = document.querySelector('.top-comm-hero');
  if(!hero) return;
  const c = TOP_COMM_PLAN_COLORS[plan] || {a:'#FFB300', b:'#FF6F00'};
  hero.style.background = 'linear-gradient(135deg, ' + c.a + ' 0%, ' + c.b + ' 100%)';
}

function setTopCommPlan(plan){
  topCommSelectedPlan = plan;
  renderTopCommPlanPills();
  renderTopCommList();
  updateTopCommHeroColor(plan);
}

function renderTopCommList(){
  const el = document.getElementById('top-comm-list');
  if(!el) return;
  
  const all = [...CAT.ios, ...CAT.android];
  
  // Get lowest promo price for each device at 36m for the selected plan
  function getLowestPromo(devId){
    if(typeof PRICES === 'undefined') return 999999;
    const p = PRICES[devId];
    if(!p || !p.planes) return 999999;
    const planPrices = p.planes[topCommSelectedPlan];
    if(!planPrices) return 999999;
    const promo36 = planPrices['36'];
    return (promo36 === null || promo36 === undefined || promo36 === 0) ? 999999 : promo36;
  }
  
  // [v1.73.7] El ranking es por PUNTOS de marca (los flyers ya no pagan en
  // pesos). Solo equipos que se pueden cotizar: un oculto (Find X9 Pro) no sale.
  const ranked = all.filter(function(d){ return isVigent(d.id); }).map(function(d){
    const eq = puntosEquipo(d.id, topCommSelectedPlan);
    return {
      device: d,
      equipment: eq,
      promo: getLowestPromo(d.id)
    };
  });
  
  // Sort: 1) Higher incentive first, 2) Lower promo price (better deal)
  ranked.sort(function(a,b){
    if(b.equipment !== a.equipment) return b.equipment - a.equipment;
    if(a.promo !== b.promo) return a.promo - b.promo;
    return a.device.name.localeCompare(b.device.name);
  });
  
  const withIncentive = ranked.filter(function(r){return r.equipment > 0});
  const top = withIncentive.slice(0, 15);
  
  if(top.length === 0){
    el.innerHTML = '<div style="padding:24px;text-align:center;color:var(--label3);font-size:13px">'+(INCENTIVE_ELIGIBLE_PLANS.indexOf(topCommSelectedPlan)<0?'Los puntos de marca aplican desde plan Azul 3':'No hay equipos con puntos para este plan')+'</div>';
    return;
  }
  
  // Group by incentive amount
  let h = '';
  let lastIncentive = null;
  let groupIdx = 0;
  
  top.forEach(function(item, idx){
    // Add incentive group header
    if(item.equipment !== lastIncentive){
      groupIdx++;
      let groupLabel = '';
      let groupColor = '#FF6F00';
      if(groupIdx === 1){ groupLabel = 'Nº1 · Más puntos'; groupColor = '#FFB300'; }
      else if(groupIdx === 2){ groupLabel = 'Nº2 · Segundo mejor'; groupColor = '#90A4AE'; }
      else if(groupIdx === 3){ groupLabel = 'Nº3 · Tercer puesto'; groupColor = '#CD7F32'; }
      else groupLabel = 'Más equipos con puntos';
      
      h += '<div style="background:linear-gradient(90deg,'+groupColor+'15,transparent);padding:10px 14px;border-top:0.5px solid var(--sep);font-size:11px;font-weight:700;color:'+groupColor+';letter-spacing:.5px;display:flex;align-items:center;justify-content:space-between">';
      h += '<span>'+groupLabel+'</span>';
      h += '<span style="font-weight:800;font-size:13px">'+item.equipment.toLocaleString('es-MX')+' pts por equipo</span>';
      h += '</div>';
      lastIncentive = item.equipment;
    }
    
    const imgEl = (typeof IMG !== 'undefined' && IMG[item.device.id])
      ? '<img src="'+IMG[item.device.id]+'" alt="">'
      : '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="#8492A3" stroke-width="1.6" stroke-linecap="round"><rect x="6" y="2.5" width="12" height="19" rx="2.5"/><path d="M10 18.5h4"/></svg>';
    
    const promoStr = item.promo < 999999 ? 'Desde $'+Math.round(item.promo).toLocaleString('es-MX') : 'Sin promo';
    
    h += '<div class="top-comm-item" onclick="showFicha(\''+item.device.id+'\')">';
    h += '<div class="top-comm-thumb">'+imgEl+'</div>';
    h += '<div class="top-comm-info">';
    h += '<div class="top-comm-brand">'+item.device.brand+'</div>';
    h += '<div class="top-comm-name">'+item.device.name+'</div>';
    h += '<div class="top-comm-detail">'+promoStr+'</div>';
    h += '</div>';
    h += '<div class="top-comm-amount">'+item.equipment.toLocaleString('es-MX')+'<small>pts</small></div>';
    h += '</div>';
  });
  
  el.innerHTML = h;
}



// ── [v1.11.90] VISOR 3D ─────────────────────────────────────────────────────
// <model-viewer> (componente web de Google) montado bajo demanda: el script
// pesa ~1MB y NO se carga en el arranque, solo la primera vez que un asesor
// toca el botón. Los .glb tampoco entran al precache. Si el equipo no tiene
// modelo, el botón no existe y no hay nada que fallar.

const MODEL_VIEWER_SRC='https://unpkg.com/@google/model-viewer@3.5.0/dist/model-viewer.min.js';
let _mvLoading=null;

function _model3dGet(id){
  /* Resuelve alias (string → otra clave) y variantes de almacenamiento. */
  if(typeof MODEL3D==='undefined'||!MODEL3D) return null;
  let e=MODEL3D[id];
  if(typeof e==='string') e=MODEL3D[e];
  if(e) return e;
  // Si el id es variante de una base que sí tiene modelo, la reusa.
  if(typeof STORAGE_VARIANTS!=='undefined'){
    for(const bid in STORAGE_VARIANTS){
      if(STORAGE_VARIANTS[bid].some(function(v){return v[1]===id;})){
        let b=MODEL3D[bid];
        if(typeof b==='string') b=MODEL3D[b];
        if(b) return b;
      }
    }
  }
  return null;
}

function _model3dBtn(id){
  const m=_model3dGet(id);
  if(!m) return '';
  return '<div class="m3d-cta" onclick="openModel3D(\''+id+'\')">'
    +'<span class="m3d-cta-ico"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M12 2.8 20 7v10l-8 4.2L4 17V7z"/><path d="M4 7l8 4.2L20 7M12 11.2V21"/></svg></span>'
    +'<span class="m3d-cta-txt"><span class="m3d-cta-t">Ver en 3D</span>'
    +'<span class="m3d-cta-s">G\u00edralo y m\u00edralo en tu espacio</span></span>'
    +'<span class="m3d-cta-arw"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M9 6l6 6-6 6"/></svg></span>'
    +'</div>';
}

function _loadModelViewer(){
  if(window.customElements && customElements.get('model-viewer')) return Promise.resolve();
  if(_mvLoading) return _mvLoading;
  _mvLoading=new Promise(function(res,rej){
    const s=document.createElement('script');
    s.type='module'; s.src=MODEL_VIEWER_SRC;
    s.onload=function(){ res(); };
    s.onerror=function(){ _mvLoading=null; rej(new Error('no se pudo cargar el visor')); };
    document.head.appendChild(s);
  });
  return _mvLoading;
}

function _model3dUrl(src){
  /* [v1.11.91] Resuelve la ruta contra la carpeta real de la app en vez de
     depender de la URL del documento. La app vive en /techguide/, así que un
     relativo suelto podía apuntar a otro lado según cómo se abriera. */
  if(/^https?:/i.test(src)) return src;
  const base=location.pathname.replace(/[^/]*$/,'');
  return base+src.replace(/^\.?\//,'');
}

function _model3dDiag(url, body){
  /* Si el modelo no carga, decir POR QUÉ: casi siempre es que el .glb no se
     subió al repo junto con los demás archivos. */
  fetch(url,{method:'GET',cache:'no-store'}).then(function(r){
    if(r.status===404){
      body.innerHTML='<div class="m3d-load">No se encontr\u00f3 el archivo del modelo.<br>'
        +'Falta subir <code>'+url+'</code> al servidor.</div>';
    } else if(!r.ok){
      body.innerHTML='<div class="m3d-load">El servidor respondi\u00f3 '+r.status+' al pedir el modelo.</div>';
    } else {
      body.innerHTML='<div class="m3d-load">El archivo existe pero el visor no pudo leerlo.<br>Puede estar da\u00f1ado o incompleto.</div>';
    }
  }).catch(function(){
    body.innerHTML='<div class="m3d-load">Sin conexi\u00f3n para descargar el modelo.<br>La primera vez necesita se\u00f1al.</div>';
  });
}

// [v1.11.92] Si el asesor se va a WhatsApp con el visor abierto, cerrarlo:
// una escena WebGL viva en segundo plano sigue reservando memoria de video y
// es justo cuando el sistema empieza a matar procesos.
document.addEventListener('visibilitychange', function(){
  if(document.hidden && typeof _model3dAbierto==='function' && _model3dAbierto()){
    closeModel3D();
  }
});

function openModel3D(id){
  const m=_model3dGet(id);
  if(!m) return;
  const os=CAT.ios.find(function(x){return x.id===id;})?'ios':'android';
  const d=CAT[os].find(function(x){return x.id===id;});
  const ov=document.getElementById('m3d-modal');
  const body=document.getElementById('m3d-body');
  if(!ov||!body) return;

  document.getElementById('m3d-title').textContent=d?d.name:'Vista 3D';
  body.innerHTML='<div class="m3d-load"><div class="m3d-spin"></div><span>Cargando modelo\u2026</span></div>';
  ov.classList.add('open');
  document.body.style.overflow='hidden';

  _loadModelViewer().then(function(){
    let cred='';
    if(m.by){
      cred='<div class="m3d-cred">Modelo 3D por <b>'+m.by+'</b>'
        +(m.lic?' \u00b7 <a href="'+(m.licUrl||'#')+'" target="_blank" rel="noopener">'+m.lic+'</a>':'')
        +(m.mod?' \u00b7 optimizado para web por Prime MX':'')+'</div>';
    }
    const _url=_model3dUrl(m.src);
    /* [v1.11.93] Si el modelo trae .usdz propio se lo pasamos a iOS. Sin esto
       el visor improvisa uno, que solo sirve en Safari y deja al cliente
       reescalar el equipo — justo lo que ar-scale="fixed" quiere impedir. */
    const _ios=m.ios ? ' ios-src="'+_model3dUrl(m.ios)+'"' : '';
    body.innerHTML='<model-viewer id="m3d-mv" src="'+_url+'"'+_ios+' alt="Modelo 3D de '+(d?d.name:'')+'"'
      +' camera-controls touch-action="pan-y" auto-rotate auto-rotate-delay="800"'
      +' rotation-per-second="18deg" shadow-intensity="1" shadow-softness="0.8"'
      +' exposure="1.05" environment-image="neutral"'
      +' ar ar-modes="webxr scene-viewer quick-look" ar-scale="fixed">'
      +'<button slot="ar-button" class="m3d-ar"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M3 7V5a2 2 0 0 1 2-2h2M17 3h2a2 2 0 0 1 2 2v2M21 17v2a2 2 0 0 1-2 2h-2M7 21H5a2 2 0 0 1-2-2v-2"/><rect x="8" y="8" width="8" height="8" rx="1"/></svg> Ver en tu espacio</button>'
      +'</model-viewer>'
      +'<div class="m3d-hint">Arrastra para girar \u00b7 pellizca para acercar</div>'
      +cred;
    const mv=document.getElementById('m3d-mv');
    if(mv){
      mv.addEventListener('load',function(){
        if(!mv.canActivateAR){ const b=mv.querySelector('.m3d-ar'); if(b) b.style.display='none'; }
      });
      mv.addEventListener('error',function(){
        _model3dDiag(_url, body);
      });
    }
  }).catch(function(){
    body.innerHTML='<div class="m3d-load">El visor 3D necesita conexi\u00f3n la primera vez.<br>Int\u00e9ntalo de nuevo con se\u00f1al.</div>';
  });
}

function closeModel3D(){
  const ov=document.getElementById('m3d-modal');
  if(!ov) return;
  ov.classList.remove('open');
  document.body.style.overflow='';
  /* [v1.11.92] Liberar el modelo EN SERIO. Antes solo se vaciaba el innerHTML,
     pero <model-viewer> monta una escena WebGL con todas las texturas en
     memoria de video; quitarlo del DOM de golpe no siempre suelta el contexto
     y el teléfono se quedaba arrastrando decenas de MB de GPU. Quitar el src
     primero fuerza la descarga de la escena antes de destruir el elemento. */
  const mv=document.getElementById('m3d-mv');
  if(mv){
    try{ mv.removeAttribute('src'); }catch(e){}
    try{ mv.remove(); }catch(e){}
  }
  const b=document.getElementById('m3d-body');
  if(b) b.innerHTML='';
}

function _model3dAbierto(){
  const ov=document.getElementById('m3d-modal');
  return !!(ov && ov.classList.contains('open'));
}

// ── [v1.11.85] DESCUENTOS ───────────────────────────────────────────────────
// Equipos agrupados por % de descuento según plan y plazo. TODO se deriva en
// tiempo de render de PRICES + resolvePrice() + isVigent(): cero datos nuevos
// en catalog.js y cero constantes extra en el ritual de release. Al subir
// precios nuevos, esta pantalla se recalcula sola.
// Cajones: Incluido ($0) · 70%+ · 50–69 · 30–49 · 10–29. No hay cajón <10%
// porque la regla de auto-rellenado de resolvePrice concentra todo arriba
// (un null con precio en plan/plazo inferior se interpreta como $0).
// La pantalla reusa la piel de top-comm (hero, pills, list, item, thumb).

let descSelectedPlan = 'Plata';
let descSelectedPlazo = '36';
const DESC_PLANS = ['Azul 1','Azul 2','Azul 3','Plata','Oro','Black','Platino','Platino +'];
const DESC_BRACKETS = [
  {k:'inc', label:'Equipo incluido', color:'#10B981'},
  {k:'70',  label:'70% o más',       color:'#34C759'},
  {k:'50',  label:'50–69%',          color:'#00A8E0'},
  {k:'30',  label:'30–49%',          color:'#FF9500'},
  {k:'10',  label:'10–29%',          color:'#8E8E93'}
];
// Cajones expandidos ("Ver los N"). Se limpia al cambiar plan o plazo.
const descExpanded = new Set();

function showDescuentos(){
  show('s-descuentos');
  renderDescPlanPills();
  renderDescPlazoSeg();
  renderDescList();
}

function descSetPlan(p){ descSelectedPlan = p; descExpanded.clear(); renderDescPlanPills(); renderDescList(); }
function descSetPlazo(z){ descSelectedPlazo = z; descExpanded.clear(); renderDescPlazoSeg(); renderDescList(); }
function descToggle(k){ if(descExpanded.has(k)) descExpanded.delete(k); else descExpanded.add(k); renderDescList(); }

function renderDescPlanPills(){
  const el = document.getElementById('desc-plan-pills');
  if(!el) return;
  el.innerHTML = DESC_PLANS.map(function(p){
    return '<button class="top-comm-plan-pill'+(p===descSelectedPlan?' active':'')+'" onclick="descSetPlan(\''+p+'\')">'+p+'</button>';
  }).join('');
}

function renderDescPlazoSeg(){
  const el = document.getElementById('desc-plazo-seg');
  if(!el) return;
  el.innerHTML = ['24','30','36'].map(function(z){
    return '<button class="'+(z===descSelectedPlazo?'active':'')+'" onclick="descSetPlazo(\''+z+'\')">'+z+' meses</button>';
  }).join('');
}

function renderDescList(){
  const el = document.getElementById('desc-list');
  if(!el) return;
  const all = [...CAT.ios, ...CAT.android];
  const groups = {inc:[], '70':[], '50':[], '30':[], '10':[]};

  all.forEach(function(d){
    if(!isVigent(d.id)) return;
    const pi = (typeof PRICES !== 'undefined') ? PRICES[d.id] : null;
    const contado = pi ? pi.contado : null;
    if(!contado) return;
    const promo = resolvePrice(d.id, descSelectedPlan, descSelectedPlazo);
    if(promo === null || promo === undefined) return;
    const pct = ((contado - promo) / contado) * 100;
    // [v1.73.36] El cajón sale del % que se muestra (redondeado), no del exacto:
    // con el exacto, un 49.6% salía "−50%" bajo "30–49%".
    const pm = pctMostrar(pct);
    if(promo !== 0 && pm < 10) return;
    const k = promo === 0 ? 'inc' : pm >= 70 ? '70' : pm >= 50 ? '50' : pm >= 30 ? '30' : '10';
    groups[k].push({d:d, contado:contado, promo:promo, pct:pct});
  });

  const fmx = function(n){ return '$' + Math.round(n).toLocaleString('es-MX'); };
  let h = '', first = true;

  DESC_BRACKETS.forEach(function(b){
    const arr = groups[b.k];
    if(!arr.length) return;
    arr.sort(function(a,x){ return x.pct - a.pct; });

    h += '<div style="background:linear-gradient(90deg,'+b.color+'15,transparent);padding:10px 14px;'+(first?'':'border-top:0.5px solid var(--sep);')+'font-size:11px;font-weight:700;color:'+b.color+';letter-spacing:.5px;display:flex;align-items:center;justify-content:space-between">';
    h += '<span>'+b.label+'</span><span style="font-weight:800;font-size:13px">'+arr.length+' equipos</span>';
    h += '</div>';
    first = false;

    const visibles = descExpanded.has(b.k) ? arr : arr.slice(0, 3);
    visibles.forEach(function(it){
      const imgEl = (typeof IMG !== 'undefined' && IMG[it.d.id])
        ? '<img src="'+IMG[it.d.id]+'" alt="">'
        : '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="#8492A3" stroke-width="1.6" stroke-linecap="round"><rect x="6" y="2.5" width="12" height="19" rx="2.5"/><path d="M10 18.5h4"/></svg>';
      const pctStr = it.promo === 0 ? 'Incluido' : '\u2212' + pctMostrar(it.pct) + '%';
      // storage en el detalle: distingue variantes que comparten nombre (Pixel 10 Pro 256/512).
      h += '<div class="top-comm-item" onclick="showFicha(\''+it.d.id+'\')">';
      h += '<div class="top-comm-thumb">'+imgEl+'</div>';
      h += '<div class="top-comm-info">';
      h += '<div class="top-comm-brand">'+it.d.brand+'</div>';
      h += '<div class="top-comm-name">'+it.d.name+'</div>';
      h += '<div class="top-comm-detail"><s>'+fmx(it.contado)+'</s> · '+it.d.storage+'</div>';
      h += '</div>';
      h += '<div style="flex-shrink:0;text-align:right;font-size:17px;font-weight:800;color:'+b.color+'">'+fmx(it.promo)+'<small style="display:block;font-size:9px;font-weight:700;opacity:.8;margin-top:1px">'+pctStr+'</small></div>';
      h += '</div>';
    });

    if(arr.length > 3){
      h += '<div style="padding:9px 14px;border-top:0.5px solid var(--sep);font-size:11px;font-weight:600;color:#00A8E0;text-align:center;cursor:pointer" onclick="descToggle(\''+b.k+'\')">'+(descExpanded.has(b.k) ? 'Ver menos' : 'Ver los '+arr.length)+'</div>';
    }
  });

  if(!h){
    h = '<div style="padding:24px;text-align:center;color:var(--label3);font-size:13px">No hay equipos con descuento para este plan y plazo</div>';
  }
  el.innerHTML = h;
}

// ── PDF SPECS ───────────────────────────────────────────────────────────────
// [v1.9.27] Ficha técnica con estilo limpio claro (mismos colores del flyer-v3)
function buildSpecsPDFHTML(dev){
  const productImg = (typeof IMG !== 'undefined' && IMG[dev.id])
    ? '<img src="'+IMG[dev.id]+'" alt="" style="max-width:180px;max-height:240px;object-fit:contain;display:block;margin:0 auto" crossorigin="anonymous">'
    : '<div style="font-size:90px;text-align:center;opacity:0.25">📱</div>';
  
  let specsHTML = '';
  if(dev.specs){
    Object.keys(dev.specs).forEach(function(k){
      specsHTML += '<tr><td class="lbl">'+k+'</td><td class="val">'+dev.specs[k]+'</td></tr>';
    });
  }
  
  // [v1.8.9] Usar perfil efectivo (override local si existe)
  const _perfilFL = (typeof getPerfilEfectivo === 'function') ? getPerfilEfectivo() : {
    name: (asesorData ? asesorData.name : ''),
    phone: (asesorData ? asesorData.phone : ''),
    sucursal: (asesorData ? asesorData.sucursal : '')
  };
  let asesorBlock = '';
  if(typeof asesorData !== 'undefined' && asesorData && _perfilFL.name){
    const initial = _perfilFL.name.charAt(0).toUpperCase();
    asesorBlock = '<div class="asesor-block">';
    asesorBlock += '<div class="asesor-avatar">'+initial+'</div>';
    asesorBlock += '<div class="asesor-info">';
    asesorBlock += '<div class="asesor-lbl">Atendido por</div>';
    asesorBlock += '<div class="asesor-name">'+_perfilFL.name+'</div>';
    let extra='';
    if(_perfilFL.sucursal) extra=_perfilFL.sucursal;
    if(_perfilFL.phone) extra=(extra?extra+' · ':'')+_perfilFL.phone;
    if(extra) asesorBlock += '<div class="asesor-extra">'+extra+'</div>';
    asesorBlock += '</div></div>';
  }
  
  const today = new Date();
  const meses = ['ENE','FEB','MAR','ABR','MAY','JUN','JUL','AGO','SEP','OCT','NOV','DIC'];
  const dateStr = today.getDate() + ' ' + meses[today.getMonth()] + ' ' + today.getFullYear();
  
  return '<div class="specs-page" style="width:794px;background:#FAFAF8;font-family:-apple-system,BlinkMacSystemFont,\'Segoe UI\',Inter,sans-serif;color:#1D1D1F;line-height:1.35">'+
    // ── Header: marca + fecha ────────────────────────────────────────────
    '<div style="display:flex;align-items:center;justify-content:space-between;padding:30px 42px 22px;border-bottom:1px solid #ECECEC">'+
      '<div style="display:flex;align-items:baseline;gap:0">'+
        '<span style="font-size:26px;font-weight:700;color:#1D1D1F;letter-spacing:-0.02em">PR</span>'+
        '<span style="font-size:26px;font-weight:300;color:#0066CC;margin:0 2px">|</span>'+
        '<span style="font-size:26px;font-weight:700;color:#1D1D1F;letter-spacing:-0.02em">ME</span>'+
        '<span style="font-size:14px;font-weight:500;color:#86868B;margin-left:4px;letter-spacing:0.08em">MX</span>'+
      '</div>'+
      '<div style="font-size:11px;color:#86868B;letter-spacing:0.1em;font-weight:600">FICHA TÉCNICA · '+dateStr+'</div>'+
    '</div>'+
    
    // ── Producto: imagen + nombre ────────────────────────────────────────
    '<div style="padding:32px 42px 24px;text-align:center">'+
      '<div style="background:#fff;border:1px solid #ECECEC;border-radius:18px;padding:22px;margin:0 auto 20px;width:260px;height:260px;display:flex;align-items:center;justify-content:center">'+
        productImg+
      '</div>'+
      '<div style="font-size:12px;color:#86868B;text-transform:uppercase;letter-spacing:0.14em;font-weight:600;margin-bottom:6px">'+dev.brand+'</div>'+
      '<div style="font-size:32px;font-weight:600;color:#1D1D1F;letter-spacing:-0.025em;margin-bottom:4px;line-height:1.1">'+dev.name+'</div>'+
      '<div style="font-size:15px;color:#515154;font-weight:500">'+dev.storage+(dev.bundle?' · '+dev.bundle:'')+'</div>'+
    '</div>'+
    
    // ── Tabla de specs ───────────────────────────────────────────────────
    '<div style="padding:0 42px 24px">'+
      '<div style="font-size:11px;font-weight:700;color:#86868B;text-transform:uppercase;letter-spacing:0.12em;margin-bottom:12px">Especificaciones</div>'+
      '<div style="background:#fff;border:1px solid #ECECEC;border-radius:12px;overflow:hidden">'+
        '<table style="width:100%;border-collapse:collapse">'+specsHTML+'</table>'+
      '</div>'+
    '</div>'+
    
    // ── Footer: asesor + disclaimer ─────────────────────────────────────
    '<div style="margin-top:8px;padding:24px 42px 28px;background:#F5F5F7;border-top:1px solid #ECECEC">'+
      (asesorBlock || '')+
      '<div style="font-size:10px;color:#86868B;line-height:1.5;padding-top:14px;border-top:1px solid #ECECEC;margin-top:14px;display:flex;justify-content:space-between;gap:20px">'+
        '<div><strong style="color:#1D1D1F;font-weight:600">Prime MX</strong> · Ficha generada el '+dateStr+'</div>'+
        '<div>Especificaciones sujetas a cambio sin previo aviso</div>'+
      '</div>'+
    '</div>'+
    
    // ── Estilos de tabla y bloque asesor ─────────────────────────────────
    '<style>'+
      '.specs-page table tr{border-bottom:1px solid #F0F0F2}'+
      '.specs-page table tr:last-child{border-bottom:none}'+
      '.specs-page table td{padding:13px 18px;font-size:13px;line-height:1.45}'+
      '.specs-page table td.lbl{color:#86868B;font-weight:500;width:35%;background:#FAFAFA}'+
      '.specs-page table td.val{color:#1D1D1F;font-weight:500}'+
      '.specs-page .asesor-block{display:flex;align-items:center;gap:14px}'+
      '.specs-page .asesor-avatar{width:46px;height:46px;border-radius:50%;background:#0066CC;color:#fff;font-size:18px;font-weight:700;display:flex;align-items:center;justify-content:center;flex-shrink:0}'+
      '.specs-page .asesor-info{flex:1;min-width:0}'+
      '.specs-page .asesor-lbl{font-size:10px;color:#86868B;text-transform:uppercase;letter-spacing:0.1em;font-weight:600;margin-bottom:2px}'+
      '.specs-page .asesor-name{font-size:15px;color:#1D1D1F;font-weight:600;letter-spacing:-0.01em}'+
      '.specs-page .asesor-extra{font-size:12px;color:#515154;margin-top:2px}'+
    '</style>'+
  '</div>';
}

async function generateSpecsPDF(){
  if(!cotState || !cotState.device){
    alert('Sin datos del equipo. Vuelve a abrir cotización.');
    return;
  }
  
  // [v1.9.22] Lazy-load vendors.js si no está cargado
  try{
    await loadVendors();
  }catch(e){
    alert(e.message);
    return;
  }
  
  const dev = cotState.device;
  
  // Show loading state on the button
  const btn = document.querySelector('button[onclick="generateSpecsPDF()"]');
  let originalHTML = '';
  if(btn){
    originalHTML = btn.innerHTML;
    // [v1.73.23] El botón de la cotización es solo ícono: ahí va un indicador que gira.
    btn.innerHTML = btn.classList.contains('ct-ico') ? '<span class="ct-spin" role="img" aria-label="Generando PDF"></span>' : 'Generando PDF…';
    btn.disabled = true;
  }
  
  try {
    // Build hidden offscreen container
    let renderEl = document.getElementById('specs-pdf-render');
    if(!renderEl){
      renderEl = document.createElement('div');
      renderEl.id = 'specs-pdf-render';
      renderEl.style.cssText = 'position:fixed;top:-10000px;left:-10000px;width:794px';
      document.body.appendChild(renderEl);
    }
    renderEl.innerHTML = buildSpecsPDFHTML(dev);
    
    // Wait for images to load
    const imgs = renderEl.querySelectorAll('img');
    await Promise.all(Array.from(imgs).map(function(img){
      if(img.complete) return Promise.resolve();
      return new Promise(function(res){
        img.onload = res;
        img.onerror = res;
        setTimeout(res, 2000);
      });
    }));
    
    // Render to canvas
    const canvas = await html2canvas(renderEl.querySelector('.specs-page'), {
      scale: 2,
      backgroundColor: '#FAFAF8',
      logging: false,
      useCORS: true,
      allowTaint: true,
      width: 794
    });
    
    // Build PDF using jsPDF — A4 portrait
    const { jsPDF } = window.jspdf;
    const pdf = new jsPDF({orientation:'portrait', unit:'mm', format:'a4'});
    
    const imgData = canvas.toDataURL('image/jpeg', 0.92);
    const pageWidth = 210;  // A4 mm
    const pageHeight = 297;
    
    // Calculate image dimensions to fit page
    const imgRatio = canvas.height / canvas.width;
    let imgWidth = pageWidth;
    let imgHeight = imgWidth * imgRatio;
    
    // If image too tall, fit to height instead
    if(imgHeight > pageHeight){
      imgHeight = pageHeight;
      imgWidth = imgHeight / imgRatio;
    }
    
    // Center horizontally
    const xOffset = (pageWidth - imgWidth) / 2;
    pdf.addImage(imgData, 'JPEG', xOffset, 0, imgWidth, imgHeight);
    
    // Build PDF blob
    const pdfBlob = pdf.output('blob');
    const fileName = 'ficha-' + (dev.brand||'').toLowerCase().replace(/\s+/g,'-') + '-' + (dev.name||'').toLowerCase().replace(/\s+/g,'-') + '.pdf';
    const file = new File([pdfBlob], fileName, {type: 'application/pdf'});
    
    // Try Web Share API with file
    if(navigator.canShare && navigator.canShare({files: [file]})){
      try {
        await navigator.share({
          files: [file],
          title: dev.brand + ' ' + dev.name,
          text: 'Ficha técnica · Prime MX'
        });
        if(btn){btn.innerHTML = originalHTML; btn.disabled = false;}
        return;
      } catch(e){
        if(e.name === 'AbortError'){
          if(btn){btn.innerHTML = originalHTML; btn.disabled = false;}
          return;
        }
        // Fall through to download
      }
    }
    
    // Fallback: download
    const url = URL.createObjectURL(pdfBlob);
    const a = document.createElement('a');
    a.href = url;
    a.download = fileName;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    setTimeout(function(){URL.revokeObjectURL(url);}, 1000);
    alert('📥 PDF descargado\n\nAdjúntalo al WhatsApp del cliente.');
    
  } catch(e){
    alert('Error generando PDF: ' + e.message);
  } finally {
    if(btn){btn.innerHTML = originalHTML; btn.disabled = false;}
  }
}





// ── OFERTAS FLASH ───────────────────────────────────────────────────────────
// Mejor oferta (plan/plazo) de un equipo para Ofertas Flash.
// [v1.10.85] Solo planes Azul 3 / Plata / Oro. La comisión se calcula pero NO se muestra;
// solo se usa para el score (qué modelos poner y cómo ordenarlos). Descuento ≤69.9%.
// score = comisión total / enganche. mensualidad = renta del plan + (50% financiado / plazo);
// el otro 50% se cubre con el enganche.
function flashBestOption(d, allowRelaxed){
  const ELIGIBLE_PLANS = ['Azul 3','Plata','Oro'];
  const PLAZOS = ['24','30','36'];
  const MAX_DISCOUNT_PCT = 69.9;
  const priceInfo = PRICES[d.id];
  if(!priceInfo) return null;
  const contado = priceInfo.contado;
  if(!contado || contado <= 0) return null;
  let best = null, relaxed = null;
  ELIGIBLE_PLANS.forEach(function(plan){
    const eqInc = getEquipmentIncentive(d.id, plan);
    const totalComm = getPlanCommission(plan) + eqInc;
    const planRenta = (PLANS_DATA.find(function(p){return p.name===plan;}) || {}).renta || 0;
    PLAZOS.forEach(function(plazo){
      const promo = resolvePrice(d.id, plan, plazo);
      if(promo === null || promo === undefined) return;
      const discountPct = ((contado - promo) / contado) * 100;
      // Equipo incluido (promo $0): enganche = 3 rentas de garantía, sin equipo a financiar.
      const incluido = (promo === 0);
      const enganche = incluido ? (3 * planRenta) : (promo * 0.5);
      if(enganche <= 0) return;
      // Mensualidad = renta del plan + (50% financiado / plazo). El otro 50% es el enganche.
      const financiado = incluido ? 0 : (promo - promo * 0.5);
      const mensualidad = planRenta + (financiado / Number(plazo));
      const score = totalComm / enganche;
      const opt = {
        device: d, plan: plan, plazo: plazo,
        commission: totalComm, eqIncentive: eqInc,
        promo: promo, enganche: enganche, mensualidad: mensualidad,
        discountPct: discountPct, score: score
      };
      if(discountPct <= MAX_DISCOUNT_PCT){
        if(!best || score > best.score) best = opt;
      }
      if(!relaxed || discountPct < relaxed.discountPct) relaxed = opt;
    });
  });
  return best || (allowRelaxed ? relaxed : null);
}

// [v1.10.83] Ofertas Flash agrupadas por marca (orden = FLASH_BRANDS). Top 5 por marca.
function calculateFlashByBrand(){
  try {
    const brands = (typeof FLASH_BRANDS !== 'undefined' && FLASH_BRANDS && FLASH_BRANDS.length) ? FLASH_BRANDS : [];
    if(!brands.length) return [];
    const all = [...CAT.ios, ...CAT.android];
    return brands.map(function(brand){
      const B = String(brand).toUpperCase();
      const offers = [];
      all.forEach(function(d){
        if(String(d.brand||'').toUpperCase() !== B) return;
        if(typeof UPCOMING_ONLY !== 'undefined' && UPCOMING_ONLY.indexOf(d.id) >= 0) return;
        // [v1.38] FILTRO DE VIGENCIA. Faltaba: Ofertas Flash recorria TODO el
        // catalogo y solo excluia UPCOMING_ONLY, asi que un equipo vencido
        // seguia anunciandose en el home con precio y enganche. No se notaba
        // porque hoy no hay Motorola ni Honor vencido, pero en cuanto uno de
        // esas marcas caiga se anuncia una promocion que ya no existe.
        // initMomento y renderDevs si filtran; esta era la unica vista que no.
        if(typeof isVigent === 'function' && !isVigent(d.id)) return;
        const opt = flashBestOption(d, false);
        if(opt) offers.push(opt);
      });
      offers.sort(function(a,b){ return b.score - a.score; });
      return { brand: B, offers: offers.slice(0, 5) };
    });
  } catch(e){
    console.log('flash by brand error:', e);
    return [];
  }
}

// [v1.72.4] OFERTAS FLASH DE HOY — APAGADO el 5-oct-2026 por decision de Diego.
// No se borra nada: el calculo, la tarjeta y su pantalla siguen en el codigo.
// Para reactivarlo basta con volver a false: renderFlashCard la vuelve a
// mostrar con display:flex en cuanto tenga ofertas.
window.FLASH_OFF = true;

function renderFlashCard(){
  try {
    const card = document.getElementById('flash-card');
    if(!card) return;
    // Interruptor primero: con el modulo apagado no se calcula nada.
    if(window.FLASH_OFF){ card.style.display = 'none'; return; }
    if(typeof PRICES === 'undefined' || typeof CAT === 'undefined' ||
       typeof getPlanCommission !== 'function' || typeof getEquipmentIncentive !== 'function'){
      card.style.display = 'none';
      return;
    }
    const container = document.getElementById('flash-brands');
    if(!container){ card.style.display = 'none'; return; }

    const groups = calculateFlashByBrand();
    let total = 0, h = '';
    groups.forEach(function(g){
      if(!g.offers || g.offers.length === 0) return;
      total += g.offers.length;
      const slug = String(g.brand).toLowerCase().replace(/[^a-z0-9]+/g, '-');
      h += '<div class="flash-brand fb-'+slug+'">';
      h += '<div class="flash-brand-head"><span class="flash-brand-name">'+g.brand+'</span><span class="flash-brand-rule"></span></div>';
      h += '<div class="hv2-flash-items">';
      g.offers.forEach(function(o){
        const imgEl = (typeof IMG !== 'undefined' && IMG[o.device.id])
          ? '<img src="'+IMG[o.device.id]+'" alt="">'
          : '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="#8492A3" stroke-width="1.6" stroke-linecap="round"><rect x="6" y="2.5" width="12" height="19" rx="2.5"/><path d="M10 18.5h4"/></svg>';
        h += '<div class="flash-item" onclick="event.stopPropagation();showFicha(\''+o.device.id+'\')">';
        h += '<div class="flash-item-thumb">'+imgEl+'</div>';
        h += '<div class="flash-item-name">'+o.device.name+'</div>';
        h += '<div class="flash-item-meta">'+o.plan+' · '+o.plazo+' meses</div>';
        h += '<div class="flash-item-mens">$'+Math.round(o.mensualidad).toLocaleString('es-MX')+'<span>/mes</span></div>';
        h += '<div class="flash-item-eng">Enganche <b>$'+Math.round(o.enganche).toLocaleString('es-MX')+'</b></div>';
        h += '</div>';
      });
      h += '</div>';
      h += '</div>';
    });

    if(total === 0){ card.style.display = 'none'; return; }
    card.style.display = 'flex';
    container.innerHTML = h;
  } catch(e){
    console.log('renderFlashCard error:', e);
  }
}

function showFlashOffers(){
  if(window.FLASH_OFF) return;   // [v1.72.4] apagado junto con la tarjeta
  try {
    if(typeof topCommSelectedPlan !== 'undefined') topCommSelectedPlan = 'Black';
    show('s-top-comm');
    if(typeof renderTopCommPlanPills === 'function') renderTopCommPlanPills();
    if(typeof renderTopCommList === 'function') renderTopCommList();
    setTimeout(function(){
      const hero = document.querySelector('.top-comm-hero');
      if(hero){
        hero.style.background = 'linear-gradient(135deg, #FF3B5C 0%, #FF6F00 60%, #FFB300 100%)';
      }
    }, 50);
  } catch(e){
    console.log('showFlashOffers error:', e);
  }
}

setTimeout(function(){
  if(typeof renderFlashCard === 'function') renderFlashCard();
}, 600);


// ── DISPOSITIVOS SIMILARES ──────────────────────────────────────────────────
function calculateSimilarDevices(currentId){
  try {
    const all = [...CAT.ios, ...CAT.android];
    const current = all.find(function(d){return d.id === currentId;});
    if(!current) return [];
    
    // Get current device's reference price (Black plan, 36m, or fallback to contado)
    const curPrice = PRICES[currentId];
    if(!curPrice) return [];
    const curContado = curPrice.contado || 0;
    
    // Resolve base id for storage variants  
    function baseId(devId){
      if(typeof STORAGE_VARIANTS === 'undefined') return devId;
      for(const b in STORAGE_VARIANTS){
        if(STORAGE_VARIANTS[b].some(function(v){return v[1]===devId})){
          return b;
        }
      }
      return devId;
    }
    
    const curBaseId = baseId(currentId);
    const curEqInc = puntosEquipo(currentId, 'Black');   // [v1.73.7] puntos de marca
    
    // Score each candidate
    const scored = [];
    all.forEach(function(d){
      // Skip self and storage variants of self
      if(d.id === currentId) return;
      if(baseId(d.id) === curBaseId) return;
      
      // Skip upcoming-only
      if(typeof UPCOMING_ONLY !== 'undefined' && UPCOMING_ONLY.indexOf(d.id) >= 0) return;
      
      const candPrice = PRICES[d.id];
      if(!candPrice || !candPrice.contado) return;
      
      const candContado = candPrice.contado;
      
      let score = 0;
      const reasons = [];
      
      // 1. Price proximity (0-50 pts) — most important now
      const priceDiff = Math.abs(candContado - curContado) / curContado;
      if(priceDiff <= 0.20){
        const priceScore = Math.round(50 * (1 - priceDiff / 0.20));
        score += priceScore;
        if(priceDiff <= 0.10) reasons.push('precio');
      } else if(priceDiff <= 0.35){
        score += 18;
      } else {
        // Too different in price, skip
        return;
      }
      
      // 2. Specs similarity (0-35 pts): RAM + camera MP + display size
      function extractRAM(specs){
        if(!specs || !specs['RAM']) return 0;
        const m = String(specs['RAM']).match(/(\d+)\s*GB/i);
        return m ? parseInt(m[1]) : 0;
      }
      function extractMainMP(specs){
        if(!specs) return 0;
        const v = specs['Cámara principal'] || specs['Camara principal'] || '';
        const m = String(v).match(/(\d+)\s*MP/i);
        return m ? parseInt(m[1]) : 0;
      }
      function extractScreenInches(specs){
        if(!specs || !specs['Pantalla']) return 0;
        const m = String(specs['Pantalla']).match(/(\d+\.?\d*)["″]/);
        return m ? parseFloat(m[1]) : 0;
      }
      
      const curRAM = extractRAM(current.specs);
      const candRAM = extractRAM(d.specs);
      if(curRAM > 0 && candRAM > 0){
        const ramDiff = Math.abs(curRAM - candRAM);
        if(ramDiff === 0) score += 12;
        else if(ramDiff <= 2) score += 8;
        else if(ramDiff <= 4) score += 3;
      }
      
      const curMP = extractMainMP(current.specs);
      const candMP = extractMainMP(d.specs);
      if(curMP > 0 && candMP > 0){
        const mpRatio = Math.min(curMP, candMP) / Math.max(curMP, candMP);
        if(mpRatio >= 0.9) score += 12;
        else if(mpRatio >= 0.7) score += 6;
      }
      
      const curScr = extractScreenInches(current.specs);
      const candScr = extractScreenInches(d.specs);
      if(curScr > 0 && candScr > 0){
        const scrDiff = Math.abs(curScr - candScr);
        if(scrDiff <= 0.2) score += 11;
        else if(scrDiff <= 0.5) score += 6;
        else if(scrDiff <= 1.0) score += 2;
      }
      
      if(curRAM > 0 && candRAM > 0 && Math.abs(curRAM - candRAM) <= 2 && curMP > 0 && candMP > 0 && Math.min(curMP, candMP) / Math.max(curMP, candMP) >= 0.7){
        reasons.push('specs');
      }
      
      // 3. Same brand bonus (10 pts) — secondary now
      if(d.brand === current.brand){
        score += 10;
        if(reasons.length === 0) reasons.push('marca');
      }
      
      // 4. Same status type (5 pts)
      if(d.status === current.status){
        score += 5;
      }
      
      // 5. Bundle match (3 pts)
      if(!!d.bundle === !!current.bundle){
        score += 3;
      }
      
      // 6. Puntos de marca (0-10 de score). [v1.73.7] Antes era el bono en pesos.
      const candEqInc = puntosEquipo(d.id, 'Black');
      if(candEqInc > 0){
        score += Math.min(10, Math.round(candEqInc / 35));
        if(candEqInc >= 250 && reasons.length < 2) reasons.push('puntos');
      }
      
      scored.push({device: d, score: score, contado: candContado, reasons: reasons, eqInc: candEqInc});
    });
    
    // Sort by score
    scored.sort(function(a,b){return b.score - a.score;});
    
    // Take top 5, ensure variety (max 3 from same brand)
    const result = [];
    const brandCount = {};
    for(let i = 0; i < scored.length && result.length < 5; i++){
      const item = scored[i];
      const b = item.device.brand;
      brandCount[b] = (brandCount[b] || 0);
      if(brandCount[b] >= 3) continue;
      brandCount[b]++;
      result.push(item);
    }
    
    return result;
  } catch(e){
    console.log('similar error:', e);
    return [];
  }
}

function renderSimilarTab(){
  try {
    if(!curFichaId) return;
    const grid = document.getElementById('similar-grid-' + curFichaId);
    if(!grid) return;
    
    // Already rendered?
    if(grid.dataset.rendered === '1') return;
    grid.dataset.rendered = '1';
    
    const similar = calculateSimilarDevices(curFichaId);
    
    if(similar.length === 0){
      grid.innerHTML = '<div class="similar-empty">No encontramos dispositivos suficientemente parecidos</div>';
      return;
    }
    
    let h = '';
    similar.forEach(function(s){
      const d = s.device;
      const imgEl = (typeof IMG !== 'undefined' && IMG[d.id])
        ? '<img src="'+IMG[d.id]+'" alt="">'
        : '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="#8492A3" stroke-width="1.6" stroke-linecap="round"><rect x="6" y="2.5" width="12" height="19" rx="2.5"/><path d="M10 18.5h4"/></svg>';
      
      // Reason badge
      let reasonBadge = '';
      if(s.reasons.length > 0){
        const r = s.reasons[0];
        let label = '';
        if(r === 'specs') label = 'Specs similares';
        else if(r === 'precio') label = 'Precio similar';
        else if(r === 'marca') label = 'Misma marca';
        else if(r === 'comisión') label = 'Buena comisión';
        if(label) reasonBadge = '<span class="similar-reason">'+label+'</span>';
      }
      
      // Status indicator
      let statusEl = '';
      if(d.status === 'NO RESURTIBLE'){
        statusEl = '<span style="color:#888780">● Existencias finales</span>';
      } else if(d.status === 'INV. LIMITADO EN CANAL'){
        statusEl = '<span style="color:#BA7517">● Inv. limitado</span>';
      }
      
      h += '<div class="similar-card" onclick="showFicha(\''+d.id+'\')">';
      h += '<div class="similar-thumb">'+imgEl+'</div>';
      h += '<div class="similar-info">';
      h += '<div class="similar-brand">'+d.brand+'</div>';
      h += '<div class="similar-name">'+d.name+'</div>';
      h += '<div class="similar-meta">'+(reasonBadge || statusEl || '<span style="color:var(--label3)">'+d.storage+'</span>')+'</div>';
      h += '</div>';
      h += '<div class="similar-price">$'+s.contado.toLocaleString('es-MX')+'<small>contado</small></div>';
      h += '</div>';
    });
    
    grid.innerHTML = h;
  } catch(e){
    console.log('renderSimilarTab error:', e);
  }
}

// ── LOGIN + FIRESTORE + COTIZACIONES (v1.5) ────────────────────────────────
// Sistema de autenticación contra Firestore. La variable asesorData se conserva
// con la misma forma {name, phone, sucursal} para que el flyer y el chip
// existentes sigan funcionando sin cambios. Se le agregan campos extra
// (attuid, region, tienda, rol) para la analítica.
//
// Firestore se carga vía SDK modular (v10) desde gstatic.com. NO usamos otros
// CDNs. gstatic.com es de Google y nunca lo bloquea Edge tracking prevention.

const SESION_KEY='primemx_sesion_v1';
const COLA_KEY='primemx_cola_cotizaciones_v1';
let asesorData=null;
let firebaseApp=null;
let firestoreDB=null;
let firestoreFns=null; // {collection, doc, setDoc, serverTimestamp, getDoc}

const FIREBASE_CFG={
  apiKey: "AIzaSyC9qhK78TKkLUu_gcN3WRwyKV8-mTk1Lsc",
  authDomain: "techguide-primemx.firebaseapp.com",
  projectId: "techguide-primemx",
  storageBucket: "techguide-primemx.firebasestorage.app",
  messagingSenderId: "53436933819",
  appId: "1:53436933819:web:fef1e0299e41c136c5ab9e"
};

// Cargar Firebase SDK desde gstatic.com (CDN de Google, no bloqueado por Edge)
// [v1.39.4] PRECARGA DEL SDK. loadFirebase() se llamaba hasta que el asesor
// presionaba "Entrar", asi que los dos modulos de Firebase (~400 KB desde
// gstatic) se bajaban CON EL BOTON YA PRESIONADO. En red de tienda eso son
// varios segundos mirando "Verificando...".
// Ahora se dispara en cuanto aparece la pantalla de login: mientras el asesor
// escribe su ATTUID y contrasena, el SDK ya viene en camino y al presionar
// Entrar loadFirebase() regresa de inmediato.
// Es idempotente: si ya esta cargado no hace nada, y si falla se ignora — el
// login lo vuelve a intentar y ahi si reporta el error.
function precargarFirebase(){
  try{ loadFirebase().catch(function(){}); }catch(e){}
}
window.precargarFirebase = precargarFirebase;

// [v1.49] CACHE DE LA PROMESA, no solo del resultado.
// Desde que existe precargarFirebase() (v1.39.4) puede haber DOS llamadas en
// vuelo a la vez: la precarga al mostrarse el login y la del boton Entrar. Con
// el guard de abajo (`if(firestoreDB)`) ambas pasaban, las dos hacian
// initializeApp y la segunda podia quedarse colgada o tronar — de ahi el
// "Verificando..." que no avanzaba al cambiar de usuario.
// Guardando la PROMESA, la segunda llamada espera a la primera en vez de
// arrancar otra inicializacion.
var _fbPromesa=null;
async function loadFirebase(){
  if(firestoreDB) return firestoreDB;
  if(_fbPromesa) return _fbPromesa;
  _fbPromesa=_loadFirebaseReal().catch(function(e){ _fbPromesa=null; throw e; });
  return _fbPromesa;
}
async function _loadFirebaseReal(){
  if(firestoreDB) return firestoreDB;
  try{
    const appMod=await import('https://www.gstatic.com/firebasejs/10.13.0/firebase-app.js');
    const fsMod=await import('https://www.gstatic.com/firebasejs/10.13.0/firebase-firestore.js');
    firebaseApp=appMod.initializeApp(FIREBASE_CFG);
    firestoreDB=fsMod.getFirestore(firebaseApp);
    firestoreFns={
      doc: fsMod.doc,
      setDoc: fsMod.setDoc,
      getDoc: fsMod.getDoc,
      collection: fsMod.collection,
      serverTimestamp: fsMod.serverTimestamp,
      runTransaction: fsMod.runTransaction,
      increment: fsMod.increment,
      query: fsMod.query,
      where: fsMod.where,
      orderBy: fsMod.orderBy,
      limit: fsMod.limit,
      getDocs: fsMod.getDocs,
      documentId: fsMod.documentId,   // [v1.73.21] panel Desarrollador: rango de ids uso_*
      // [v1.9.15] CRM clientes
      addDoc: fsMod.addDoc,
      updateDoc: fsMod.updateDoc,
      arrayUnion: fsMod.arrayUnion,
      deleteDoc: fsMod.deleteDoc,
      writeBatch: fsMod.writeBatch
    };
    return firestoreDB;
  }catch(e){
    console.error('[Firebase] No se pudo cargar:', e);
    throw e;
  }
}

// [v1.10.90] Interruptor para usar el backend (Cloud Functions) en login y
// administración de accesos. APAGADO por defecto: la app funciona igual que hoy
// hasta que despliegues las Functions, corras la migración de contraseñas y lo
// pongas en true. Ver INSTRUCCIONES del backend.
const USAR_BACKEND = false;
let _fbFunctions = null;
async function callBackend(nombre, data){
  await loadFirebase();
  if(!_fbFunctions){
    const fnMod = await import('https://www.gstatic.com/firebasejs/10.13.0/firebase-functions.js');
    _fbFunctions = { fns: fnMod.getFunctions(firebaseApp, 'us-central1'), httpsCallable: fnMod.httpsCallable };
  }
  const callable = _fbFunctions.httpsCallable(_fbFunctions.fns, nombre);
  const res = await callable(data || {});
  return res.data;
}

// Cargar sesión guardada
function loadSesion(){
  try{
    const d=localStorage.getItem(SESION_KEY);
    return d?JSON.parse(d):null;
  }catch(e){return null;}
}

function saveSesion(data){
  try{localStorage.setItem(SESION_KEY,JSON.stringify(data));}catch(e){}
}

function clearSesion(){
  try{localStorage.removeItem(SESION_KEY);}catch(e){}
}

// Hacer login contra Firestore
async function doLogin(){
  const btn=document.getElementById('login-btn');
  const errEl=document.getElementById('login-error');
  const inAtt=document.getElementById('login-attuid-input');
  const inPwd=document.getElementById('login-password-input');
  const attuid=(inAtt.value||'').trim().toUpperCase();
  const password=(inPwd.value||'').trim();
  errEl.textContent='';

  if(!attuid){errEl.textContent='Ingresa tu ATTUID.';return;}
  if(!password){errEl.textContent='Ingresa tu contraseña.';return;}

  btn.disabled=true;btn.textContent='Verificando...';
  if(typeof USAR_BACKEND!=='undefined' && USAR_BACKEND){
    try{
      const perfil = await callBackend('login', { attuid: attuid, password: password });
      asesorData = {
        name: perfil.nombre || '(Sin nombre)',
        phone: '',
        sucursal: perfil.tienda || '',
        attuid: perfil.attuid || attuid,
        region: perfil.region || '',
        regionesAsignadas: Array.isArray(perfil.regionesAsignadas) ? perfil.regionesAsignadas : [],
        tienda: perfil.tienda || '',
        rol: (perfil.rol || 'asesor').toLowerCase(),
        tiendasAsignadas: Array.isArray(perfil.tiendasAsignadas) ? perfil.tiendasAsignadas : [],
        loginAt: Date.now()
      };
      saveSesion(asesorData);
      // [v1.55] EL BUG DEL "Verificando..." PEGADO. El camino de EXITO cerraba
      // el overlay pero nunca devolvia el boton a su estado normal: quedaba
      // deshabilitado y con el texto "Verificando...". Al cerrar sesion, el
      // overlay reaparecia con ese boton muerto y la unica salida era cerrar y
      // reabrir la app. Se restaura aqui y tambien al abrir el overlay.
      btn.disabled=false; btn.textContent='Entrar';
      document.getElementById('asesor-overlay').classList.remove('show');
      updateAsesorChip(); updateDashHomeCard();
      if(typeof updateAdminHomeCard==='function') updateAdminHomeCard();
      inPwd.value='';
      setTimeout(flushColaCotizaciones, 1000);
      setTimeout(function(){ if(typeof aplicarActualizacionSiSegura==='function') aplicarActualizacionSiSegura('login'); }, 1400);
    }catch(e){
      errEl.textContent = (e && e.message) ? e.message : 'No se pudo iniciar sesión. Reintenta.';
      btn.disabled=false; btn.textContent='Entrar';
    }
    return;
  }
  try{
    // [v1.49] Con tope de tiempo. getDoc puede quedarse colgado sin resolver ni
    // rechazar si la conexion quedo en mal estado —tipico al cerrar sesion y
    // volver a entrar—, y el boton se quedaba en "Verificando..." para siempre.
    // Ahora a los 12 s se convierte en un error reintentable.
    const conTope=function(p,ms,msg){
      return Promise.race([p, new Promise(function(_,rej){
        setTimeout(function(){ rej(new Error(msg)); }, ms);
      })]);
    };
    await conTope(loadFirebase(), 12000, 'No se pudo conectar. Revisa tu internet y reintenta.');
    const ref=firestoreFns.doc(firestoreDB,'empleados',attuid);
    const snap=await conTope(firestoreFns.getDoc(ref), 12000, 'La conexión tardó demasiado. Reintenta.');
    if(!snap.exists()){
      errEl.textContent='ATTUID no encontrado. Revísalo.';
      btn.disabled=false;btn.textContent='Entrar';
      return;
    }
    const emp=snap.data();
    // [v1.11.30] Si el colaborador aun no tiene contrasena propia (alta nueva o
    // registro viejo sin password), su contrasena inicial es su mismo ATTUID.
    const claveEsperada=(emp.password!=null && String(emp.password)!=='') ? emp.password : attuid;
    if(claveEsperada!==password){
      errEl.textContent='Contraseña incorrecta.';
      btn.disabled=false;btn.textContent='Entrar';
      return;
    }
    if(emp.activo === false){
      errEl.textContent='Tu acceso está desactivado. Contacta a tu administrador.';
      btn.disabled=false;btn.textContent='Entrar';
      return;
    }
    // Login OK. Poblar asesorData con la forma que ya consume el código existente
    // y campos extra para analítica.
    asesorData={
      name: emp.nombre||'(Sin nombre)',
      phone: '', // ya no se pide
      sucursal: emp.tienda||'',
      attuid: emp.attuid||attuid,
      region: emp.region||'',
      regionesAsignadas: Array.isArray(emp.regionesAsignadas)?emp.regionesAsignadas:[],
      tienda: emp.tienda||'',
      rol: (emp.rol||'asesor').toLowerCase(), // normalizar a minúsculas por si acaso
      tiendasAsignadas: emp.tiendasAsignadas || [], // [v1.7.1] FIX: copiar campo de Firestore
      loginAt: Date.now()
    };
    saveSesion(asesorData);
    // [v1.55] Mismo arreglo que en el camino del backend: devolver el boton a
    // su estado normal antes de cerrar el overlay.
    btn.disabled=false; btn.textContent='Entrar';
    document.getElementById('asesor-overlay').classList.remove('show');
    updateAsesorChip(); updateDashHomeCard();
    if(typeof updateAdminHomeCard==='function') updateAdminHomeCard();
    inPwd.value='';
    // Procesar cola pendiente si la hay
    setTimeout(flushColaCotizaciones, 1000);
    // [v1.10.26] Si hay una versión nueva esperando, este es un momento
    // seguro para aplicarla (el asesor acaba de entrar, no está a media tarea).
    setTimeout(function(){
      if(typeof aplicarActualizacionSiSegura === 'function'){
        aplicarActualizacionSiSegura('login');
      }
    }, 1400);
  }catch(e){
    console.error('[Login] error:',e);
    errEl.textContent='Error de conexión. Revisa tu internet y reintenta.';
    btn.disabled=false;btn.textContent='Entrar';
  }
}

function doLogout(){
  if(!confirm('¿Cerrar sesión?\n\nLas cotizaciones pendientes (si las hay) se mantendrán hasta tu próximo inicio de sesión.'))return;
  clearSesion();
  asesorData=null;
  updateAsesorChip(); updateDashHomeCard();
  if(typeof updateAdminHomeCard==='function') updateAdminHomeCard();
  // [v1.55] Red de seguridad: al reabrir el overlay SIEMPRE se normaliza el
  // boton y se limpia el error, venga de donde venga la sesion anterior.
  try{
    var _b=document.getElementById('login-btn');
    if(_b){ _b.disabled=false; _b.textContent='Entrar'; }
    var _e=document.getElementById('login-error');
    if(_e) _e.textContent='';
    var _p=document.getElementById('login-password-input');
    if(_p) _p.value='';
  }catch(e){}
  document.getElementById('asesor-overlay').classList.add('show');
}

// [v1.9.23] Saludo dinámico contextual en el home.
// Combina:
//   - Saludo por hora del día (Buenos días/tardes/noches)
//   - Mensaje contextual basado en datos del asesor:
//     • Si tiene clientes pendientes → recordatorio
//     • Si es primera vez → bienvenida
//     • Si lleva muchas cotizaciones hoy → felicitación
//     • Si no hay datos → tip motivacional o accionable
function updateGreeting(){
  const titleEl = document.getElementById('hero-greeting-title');
  const msgEl = document.getElementById('hero-greeting-msg');
  const iconEl = document.getElementById('hero-greeting-icon');
  if(!titleEl || !msgEl) return;

  // [v1.10.43] Capitalizar bien el nombre (los datos vienen en MAYÚSCULAS)
  let primerNombre = (asesorData && asesorData.name)
    ? String(asesorData.name).trim().split(/\s+/)[0]
    : '';
  if(primerNombre){
    primerNombre = primerNombre.charAt(0).toUpperCase() + primerNombre.slice(1).toLowerCase();
  }

  const ahora = new Date();
  const hora = ahora.getHours();
  const dias = ['Domingo','Lunes','Martes','Miércoles','Jueves','Viernes','Sábado'];
  const nombreDia = dias[ahora.getDay()];

  // === Subtítulo corto: el día + momento ===
  let franja;
  if(hora >= 5 && hora < 12)       franja = 'buen día';
  else if(hora >= 12 && hora < 19) franja = 'buena tarde';
  else if(hora >= 19 && hora < 23) franja = 'buena noche';
  else                             franja = 'turno nocturno';
  msgEl.textContent = nombreDia + ', ' + franja;

  // === Saludo grande: nombre + frase del momento (cambia por hora) ===
  // El title se pinta en 2 líneas: nombre arriba, frase abajo.
  let frasesFranja;
  if(hora >= 5 && hora < 12){
    frasesFranja = ['tu día empieza.','a darle hoy.','listo para vender.'];
  } else if(hora >= 12 && hora < 19){
    frasesFranja = ['sigue el ritmo.','vas a media tarde.','a cerrar más.'];
  } else if(hora >= 19 && hora < 23){
    frasesFranja = ['cierra fuerte.','los últimos del día.','remata la jornada.'];
  } else {
    frasesFranja = ['qué garra.','aquí se nota quién quiere.','imparable.'];
  }
  // Rota la frase por día para que no sea siempre la misma a la misma hora
  const frase = frasesFranja[ahora.getDate() % frasesFranja.length];

  if(primerNombre){
    titleEl.innerHTML = primerNombre + ',<br>' + frase;
  } else {
    titleEl.textContent = frase.charAt(0).toUpperCase() + frase.slice(1);
  }
  if(iconEl) iconEl.style.display = 'none';

  // [v1.10.47] Versión real en el cierre del Home
  var verEl = document.getElementById('hv2-footer-ver');
  if(verEl && typeof APP_VERSION !== 'undefined') verEl.textContent = APP_VERSION;

  // [v1.10.39] Actualizar el pulso del día del home nuevo
  if(typeof actualizarPulsoHome === 'function') actualizarPulsoHome();
}

// [v1.10.39] PULSO DEL DÍA — llena los dos contadores del home nuevo:
// "cotizaste hoy" (cotizaciones del asesor en el día) y "clientes te esperan"
// (clientes del CRM con seguimiento pendiente). El bloque de clientes se
// OCULTA si el asesor no tiene CRM (es exclusivo de algunas regiones).
function _hv2CountUp(el, destino){
  if(!el) return;
  destino = Math.max(0, parseInt(destino,10) || 0);
  var ini = 0, t0 = null, dur = 850;
  function paso(ts){
    if(!t0) t0 = ts;
    var p = Math.min((ts - t0) / dur, 1);
    var e = 1 - Math.pow(1 - p, 3);
    el.textContent = Math.round(ini + (destino - ini) * e);
    if(p < 1) requestAnimationFrame(paso);
  }
  requestAnimationFrame(paso);
}
var _pulsoAsesorTurno = 0;   // [v1.73.38]
async function actualizarPulsoHome(){
  // [v1.10.44] El pulso se adapta al ROL. El contador local "cotizaste hoy"
  // solo tiene sentido para un ASESOR (él cotiza). Un regional/gerente/director
  // supervisa equipos: el bloque mantiene EXACTAMENTE el mismo diseño (número
  // grande + etiqueta), solo cambia QUÉ cuenta y CÓMO se llama. Sin emojis
  // parche. El número de mando vive en Firestore; para no pegar a Firestore en
  // cada carga del home (lo volvería lento), el pulso de mando muestra "—" y
  // al tocar lleva al dashboard, donde está el dato real y completo.
  var rol = (asesorData && asesorData.rol) ? String(asesorData.rol).toLowerCase() : 'asesor';
  var esMando = (rol==='regional' || rol==='director' || rol==='director_nacional' || rol==='gerente');

  var numEl = document.getElementById('hv2-cot-hoy');
  var lblEl = numEl ? numEl.parentNode.querySelector('.hv2-pulse-lbl') : null;
  var itemEl = numEl ? numEl.closest('.hv2-pulse-item') : null;

  var metaBar = document.getElementById('hv2-meta-bar');
  var metaFill = document.getElementById('hv2-meta-fill');
  var rachaEl = document.getElementById('hv2-racha');

  if(esMando){
    // Etiqueta según el alcance del rol.
    var etiqueta;
    if(rol==='gerente')                  etiqueta = 'cotizaciones de tu tienda';
    else if(rol==='regional')            etiqueta = 'cotizaciones de tu zona';
    else if(rol==='director')            etiqueta = 'cotizaciones de tu región';
    else                                 etiqueta = 'cotizaciones del país';
    if(numEl){ numEl.style.fontSize=''; numEl.textContent='—'; }
    if(lblEl){ lblEl.textContent = etiqueta; }
    if(itemEl){
      itemEl.style.cursor = 'pointer';
      itemEl.onclick = function(){ if(typeof openDashboard==='function') openDashboard(); };
    }
    // La meta y la racha son personales del asesor — no aplican a mando.
    if(metaBar) metaBar.style.display = 'none';
    if(rachaEl) rachaEl.style.display = 'none';
    // [v1.10.55] Conteo REAL del equipo hoy — lee /resumenes/{hoy}. Es una
    // sola lectura de un documento agregado, ligera. Se actualiza cada vez
    // que se entra al home (al tocar la tarjeta de actualizar también).
    try{
      var totalEquipo = (typeof contarEquipoHoy==='function') ? await contarEquipoHoy() : null;
      if(totalEquipo !== null && totalEquipo !== undefined){
        _hv2CountUp(numEl, totalEquipo);
      }
      // Si fue null (no se pudo leer), se queda el "—" ya puesto arriba.
    }catch(e){ /* se queda el "—" */ }
  } else {
    // Asesor: contador local del día con META de 10 + barra de progreso.
    if(numEl){ numEl.style.fontSize = ''; }
    if(lblEl){ lblEl.textContent = 'cotizaste hoy'; }
    if(itemEl){ itemEl.style.cursor = ''; itemEl.onclick = null; }
    var cotHoy = 0;
    // [v1.73.38] Lo que cotizó en TODOS sus dispositivos (Firestore), no solo en este.
    // Con tope de 1.5 s: sin red o lento se queda el contador de este dispositivo.
    var diasSrv = null;
    var miTurno = ++_pulsoAsesorTurno;   // si entra otra actualización mientras se lee, gana la última
    try{
      if(typeof leerMiConteo === 'function'){
        diasSrv = await Promise.race([leerMiConteo(), new Promise(function(r){ setTimeout(function(){ r(null); }, 1500); })]);
      }
    }catch(e){ diasSrv = null; }
    if(miTurno !== _pulsoAsesorTurno) return;
    try{
      if(typeof cotizacionesHoyDelAsesor === 'function') cotHoy = cotizacionesHoyDelAsesor(diasSrv) || 0;
      else if(typeof contarCotizacionesHoy === 'function') cotHoy = contarCotizacionesHoy() || 0;
    }catch(e){ cotHoy = 0; }
    _hv2CountUp(numEl, cotHoy);
    // Meta del día: base 10 para asesor. La barra muestra el avance.
    var META_ASESOR = 10;
    if(metaBar){ metaBar.style.display = ''; }
    if(metaFill){
      var pct = Math.min(100, Math.round((cotHoy / META_ASESOR) * 100));
      setTimeout(function(){ metaFill.style.width = pct + '%'; }, 650);
    }
    // El número grande muestra el avance "X/10"; tras el conteo animado
    // le agregamos el "/10" para que se lea como meta.
    if(numEl){
      setTimeout(function(){
        numEl.innerHTML = cotHoy + '<span style="font-size:15px;font-weight:600;opacity:.5">/' + META_ASESOR + '</span>';
      }, 950);
    }
    if(lblEl){ lblEl.textContent = 'cotizaste hoy'; }
    // Racha de actividad
    if(rachaEl){
      var racha = (typeof calcularRacha==='function') ? calcularRacha(diasSrv) : 0;   // [v1.73.38] todos sus dispositivos
      var txt = document.getElementById('hv2-racha-txt');
      if(racha >= 2){
        rachaEl.style.display = '';
        if(txt) txt.textContent = 'Racha de ' + racha + ' días cotizando';
      } else if(racha === 1){
        rachaEl.style.display = '';
        if(txt) txt.textContent = '¡Empezaste tu racha hoy!';
      } else {
        // Sin racha aún: invitar a empezar
        rachaEl.style.display = '';
        if(txt) txt.textContent = 'Cotiza hoy para empezar tu racha';
      }
    }
  }

  // ── Clientes que esperan (solo si hay CRM) ──
  var bloqueCRM = document.getElementById('hv2-pulse-crm');
  var divisor = document.querySelector('.hv2-pulse-div');
  var tieneCRM = (typeof hasCRMAccess === 'function') && hasCRMAccess();
  if(!tieneCRM){
    // Sin CRM: ocultar el bloque de clientes y el divisor; el pulso queda
    // centrado solo con "cotizaste hoy".
    if(bloqueCRM) bloqueCRM.style.display = 'none';
    if(divisor) divisor.style.display = 'none';
    return;
  }
  if(bloqueCRM) bloqueCRM.style.display = '';
  if(divisor) divisor.style.display = '';
  var pend = 0;
  try{
    if(typeof leerClientes === 'function'){
      var activos = await leerClientes('activo');
      var ahora = Date.now();
      pend = (activos||[]).filter(function(c){
        var dias = c.lastContact ? Math.floor((ahora - c.lastContact)/(24*60*60*1000)) : 999;
        return dias >= 2;
      }).length;
    }
  }catch(e){ pend = 0; }
  _hv2CountUp(document.getElementById('hv2-cli-pend'), pend);
}

function updateAsesorChip(){
  const chip=document.getElementById('asesor-chip');
  if(chip){
    if(asesorData&&asesorData.name){
      chip.style.display='inline-flex';
      var _cn=document.getElementById('asesor-chip-name'); if(_cn)_cn.textContent=asesorData.name.split(' ')[0];
      var _ca=document.getElementById('asesor-chip-avatar'); if(_ca)_ca.textContent=asesorData.name.charAt(0).toUpperCase();
    }else{
      chip.style.display='none';
    }
  }
  // [v1.39.4] REFRESCAR EL SIDEBAR. pmdFill() —que pinta nombre, rol y region
  // en el menu lateral— solo corria en window.load y al ABRIR el drawer. En
  // escritorio la barra esta fija y nunca se abre, asi que al cambiar de
  // usuario seguia mostrando al anterior: el saludo decia "Diego" y la barra
  // "PEDRO MARQUEZ - DN". Colgarlo aqui lo cubre todo de una vez, porque
  // updateAsesorChip ya se llama en login, logout y refresco de sesion.
  if(typeof window.pmdFill === 'function') window.pmdFill();
  // [v1.40] El contador de pre-registro vive en la misma tarjeta del pulso y
  // se refresca junto con todo lo demas al entrar, salir o cambiar de usuario.
  if(typeof preRefrescarTarjeta === 'function') preRefrescarTarjeta();
  // [v1.42] El acceso del menu lateral, junto a Accesos y Vigencias.
  try{
    var _pb=document.getElementById('pre-home-card');
    if(_pb) _pb.style.display=(typeof preVeConcentrado==='function' && preActivo() && preVeConcentrado())?'':'none';
  }catch(e){}
  // [v1.9.23] Actualizar saludo (nombre del asesor)
  if(typeof updateGreeting === 'function') updateGreeting();
  // [v1.10.0] Mostrar/ocultar burbuja IA según ATTUID
  if(typeof aiUpdateBubbleVisibility === 'function') aiUpdateBubbleVisibility();
}

// [v1.8.9] "Mi perfil" — modal con 3 campos editables (nombre, sucursal, teléfono)
// que se guardan en localStorage SOLO. Los datos oficiales en Firestore no
// se tocan; los reportes de dashboards siguen usando los datos oficiales.
// Los datos editados se aplican solo al armar imagen/texto de cotización.

const PERFIL_LOCAL_KEY = 'primemx_perfil_local_v1';

function getPerfilLocal(){
  try{
    const raw = localStorage.getItem(PERFIL_LOCAL_KEY);
    if(!raw) return {};
    const d = JSON.parse(raw);
    // Solo aplicar overrides al asesor actualmente logueado
    if(!asesorData || d.attuid !== asesorData.attuid) return {};
    return d;
  }catch(e){ return {}; }
}

// [v1.10.29 BUG FIX] Fusionar con lo ya guardado en vez de reemplazar.
// ANTES: cada savePerfilLocal sobrescribía TODO el perfil. Si el asesor
// guardaba (p.ej.) su teléfono, el objeto nuevo no incluía la foto y ésta
// se borraba. AHORA fusionamos: los campos no incluidos se conservan.
// Para BORRAR un campo explícitamente, se pasa con valor null.
function savePerfilLocal(p){
  try{
    let actual = {};
    try{
      const raw = localStorage.getItem(PERFIL_LOCAL_KEY);
      if(raw){
        const d = JSON.parse(raw);
        // Solo conservar lo previo si es del mismo asesor
        if(d && d.attuid === p.attuid) actual = d;
      }
    }catch(e){}
    // Fusionar: lo nuevo pisa lo viejo; un campo con null se elimina
    const fusionado = Object.assign({}, actual, p);
    Object.keys(fusionado).forEach(function(k){
      if(fusionado[k] === null || fusionado[k] === undefined) delete fusionado[k];
    });
    localStorage.setItem(PERFIL_LOCAL_KEY, JSON.stringify(fusionado));
  }catch(e){
    console.warn('No se pudo guardar perfil local:', e && e.message);
  }
}

// Devuelve el nombre/sucursal/telefono efectivo (override local si existe, si no el oficial)
function getPerfilEfectivo(){
  const p = getPerfilLocal();
  return {
    name:     p.name     || (asesorData ? asesorData.name : ''),
    sucursal: p.sucursal || (asesorData ? (asesorData.sucursal||asesorData.tienda||'') : ''),
    phone:    p.phone    || (asesorData ? (asesorData.phone||'') : ''),
    foto:     p.foto     || '' // [v1.10.27] Foto del asesor (base64), solo local
  };
}

// [v1.10.27] Comprime y recorta una foto a un cuadrado de 220x220 px.
// Recibe un File, devuelve un dataURL JPEG (~10-20 KB) vía callback.
// El recorte es centrado — coherente con el círculo guía del modal.
function comprimirFotoPerfil(file, callback){
  try{
    const reader = new FileReader();
    reader.onload = function(e){
      const img = new Image();
      img.onload = function(){
        try{
          const LADO = 220; // tamaño final del avatar
          const canvas = document.createElement('canvas');
          canvas.width = LADO;
          canvas.height = LADO;
          const ctx = canvas.getContext('2d');
          // Recorte centrado tipo "cover": tomar el cuadrado central de la imagen
          const min = Math.min(img.width, img.height);
          const sx = (img.width - min) / 2;
          const sy = (img.height - min) / 2;
          ctx.drawImage(img, sx, sy, min, min, 0, 0, LADO, LADO);
          // JPEG calidad 0.8 — buen balance peso/calidad para un avatar
          const dataUrl = canvas.toDataURL('image/jpeg', 0.8);
          callback(dataUrl);
        }catch(err){
          console.warn('[foto] error al comprimir:', err);
          callback(null);
        }
      };
      img.onerror = function(){ callback(null); };
      img.src = e.target.result;
    };
    reader.onerror = function(){ callback(null); };
    reader.readAsDataURL(file);
  }catch(err){
    console.warn('[foto] error al leer archivo:', err);
    callback(null);
  }
}

function openAsesorEdit(){
  if(!asesorData) return;
  // Quitar modal previo si existe
  const previo = document.getElementById('mi-perfil-overlay');
  if(previo) previo.remove();
  
  const eff = getPerfilEfectivo();
  const oficial = {
    name: asesorData.name || '',
    sucursal: asesorData.sucursal || asesorData.tienda || '',
    phone: ''
  };
  const local = getPerfilLocal();
  
  // Overlay
  const ov = document.createElement('div');
  ov.id = 'mi-perfil-overlay';
  ov.style.cssText = 'position:fixed;top:0;left:0;right:0;bottom:0;background:rgba(0,0,0,0.65);z-index:2147483647;display:flex;align-items:flex-end;justify-content:center;overflow:hidden';
  
  // Modal
  const modal = document.createElement('div');
  modal.style.cssText = 'background:var(--surface);color:var(--label);border-radius:18px 18px 0 0;width:100%;max-width:500px;max-height:90vh;overflow-y:auto;padding:20px;box-shadow:0 -4px 20px rgba(0,0,0,0.3)';
  modal.onclick = function(e){ e.stopPropagation(); };
  
  // Header
  const header = document.createElement('div');
  header.style.cssText = 'display:flex;align-items:center;justify-content:space-between;margin-bottom:16px';
  const title = document.createElement('div');
  title.style.cssText = 'font-size:18px;font-weight:700';
  title.innerHTML = 'Mi perfil';
  const closeBtn = document.createElement('button');
  closeBtn.textContent = '✕';
  closeBtn.style.cssText = 'background:none;border:none;font-size:22px;cursor:pointer;color:var(--label3);padding:0 4px;line-height:1';
  closeBtn.onclick = function(){ ov.remove(); document.body.style.overflow=''; };
  header.appendChild(title);
  header.appendChild(closeBtn);
  modal.appendChild(header);
  
  // Subtítulo explicativo
  const sub = document.createElement('div');
  sub.style.cssText = 'font-size:11px;color:var(--label3);background:rgba(0,122,255,0.08);border-radius:8px;padding:8px 10px;margin-bottom:14px;line-height:1.4';
  sub.innerHTML = 'Estos datos aparecen en las cotizaciones que envías. <b>No afectan los reportes</b> internos; los managers siguen viendo tus datos oficiales.';
  modal.appendChild(sub);
  
  // [v1.10.27] Foto del asesor — aparece en las cotizaciones por imagen.
  // Se comprime a ~200px y se guarda en el perfil local (este dispositivo).
  const fotoWrap = document.createElement('div');
  fotoWrap.style.cssText = 'display:flex;flex-direction:column;align-items:center;margin-bottom:18px';
  
  const fotoLabel = document.createElement('div');
  fotoLabel.style.cssText = 'font-size:12px;font-weight:600;color:var(--label3);margin-bottom:8px;text-transform:uppercase;letter-spacing:0.5px';
  fotoLabel.textContent = 'Mi foto';
  fotoWrap.appendChild(fotoLabel);
  
  // Círculo de previsualización (el encuadre guía)
  const fotoCirculo = document.createElement('div');
  fotoCirculo.id = 'perfil-foto-circulo';
  fotoCirculo.style.cssText = 'width:110px;height:110px;border-radius:50%;border:3px solid #007AFF;background:var(--surface);display:flex;align-items:center;justify-content:center;overflow:hidden;cursor:pointer;position:relative';
  
  const _fotoActual = (getPerfilLocal().foto) || '';
  if(_fotoActual){
    fotoCirculo.innerHTML = '<img src="'+_fotoActual+'" style="width:100%;height:100%;object-fit:cover" alt="">';
  } else {
    fotoCirculo.innerHTML = '<span style="font-size:36px">📷</span>';
  }
  fotoWrap.appendChild(fotoCirculo);
  
  // Input file oculto
  const fotoInput = document.createElement('input');
  fotoInput.type = 'file';
  fotoInput.accept = 'image/*';
  fotoInput.style.display = 'none';
  fotoInput.id = 'perfil-foto-input';
  fotoWrap.appendChild(fotoInput);
  
  // Texto de ayuda + botón quitar
  const fotoAyuda = document.createElement('div');
  fotoAyuda.style.cssText = 'font-size:10px;color:var(--label3);margin-top:8px;text-align:center;line-height:1.4';
  fotoAyuda.innerHTML = 'Toca el círculo para elegir tu foto.<br>Se recorta al centro automáticamente — elige una donde tu cara salga centrada.';
  fotoWrap.appendChild(fotoAyuda);
  
  const fotoBtnQuitar = document.createElement('button');
  fotoBtnQuitar.textContent = 'Quitar foto';
  fotoBtnQuitar.style.cssText = 'margin-top:6px;background:none;border:none;color:#FF3B30;font-size:12px;font-weight:600;cursor:pointer;'+(_fotoActual?'':'display:none');
  fotoBtnQuitar.id = 'perfil-foto-quitar';
  fotoWrap.appendChild(fotoBtnQuitar);
  
  // Estado temporal de la foto mientras el modal está abierto
  let _fotoPendiente = _fotoActual; // lo que se guardará al dar "Guardar"
  
  fotoCirculo.onclick = function(){ fotoInput.click(); };
  
  fotoInput.onchange = function(){
    const file = fotoInput.files && fotoInput.files[0];
    if(!file) return;
    if(!file.type || file.type.indexOf('image/') !== 0){
      alert('Selecciona una imagen válida.');
      return;
    }
    // Comprimir y redimensionar con canvas antes de guardar
    comprimirFotoPerfil(file, function(dataUrl){
      if(!dataUrl){
        alert('No se pudo procesar la imagen. Intenta con otra.');
        return;
      }
      _fotoPendiente = dataUrl;
      fotoCirculo.innerHTML = '<img src="'+dataUrl+'" style="width:100%;height:100%;object-fit:cover" alt="">';
      fotoBtnQuitar.style.display = '';
    });
  };
  
  fotoBtnQuitar.onclick = function(){
    _fotoPendiente = '';
    fotoCirculo.innerHTML = '<span style="font-size:36px">📷</span>';
    fotoBtnQuitar.style.display = 'none';
    fotoInput.value = '';
  };
  
  modal.appendChild(fotoWrap);
  
  // Helper para crear campo
  function crearCampo(label, valor, id, placeholder, ayuda){
    const wrap = document.createElement('div');
    wrap.style.cssText = 'margin-bottom:14px';
    const lab = document.createElement('label');
    lab.style.cssText = 'display:block;font-size:12px;font-weight:600;color:var(--label3);margin-bottom:5px;text-transform:uppercase;letter-spacing:0.5px';
    lab.textContent = label;
    const inp = document.createElement('input');
    inp.id = id;
    inp.type = 'text';
    inp.value = valor||'';
    if(placeholder) inp.placeholder = placeholder;
    // [v1.10.64] BUG FIX: antes usaba var(--label) y var(--surface).
    // La variable --text NO existe en la app, así que caía al respaldo NEGRO;
    // en modo oscuro daba texto negro sobre fondo oscuro = campo invisible.
    // Ahora usa las variables reales (--label para texto, --surface para fondo).
    inp.style.cssText = 'width:100%;box-sizing:border-box;padding:11px 12px;border:1px solid var(--sep);border-radius:10px;font-size:15px;background:var(--surface);color:var(--label)';
    wrap.appendChild(lab);
    wrap.appendChild(inp);
    if(ayuda){
      const help = document.createElement('div');
      help.style.cssText = 'font-size:10px;color:var(--label3);margin-top:4px;line-height:1.3';
      help.textContent = ayuda;
      wrap.appendChild(help);
    }
    return wrap;
  }
  
  modal.appendChild(crearCampo('Nombre', eff.name, 'perfil-nombre',
    asesorData.name,
    local.name ? 'Oficial: '+oficial.name : null));
  modal.appendChild(crearCampo('Sucursal', eff.sucursal, 'perfil-sucursal',
    oficial.sucursal,
    local.sucursal ? 'Oficial: '+oficial.sucursal : null));
  modal.appendChild(crearCampo('Teléfono', eff.phone, 'perfil-telefono',
    'Ej. 442-123-4567'));
  
  // ATTUID (no editable)
  const attuidBox = document.createElement('div');
  attuidBox.style.cssText = 'margin-bottom:18px;padding:10px 12px;background:rgba(0,0,0,0.04);border-radius:10px';
  attuidBox.innerHTML = '<div style="font-size:10px;color:var(--label3);text-transform:uppercase;letter-spacing:0.5px;margin-bottom:3px">ATTUID</div><div style="font-size:14px;font-weight:600;font-family:monospace">'+asesorData.attuid+'</div>';
  modal.appendChild(attuidBox);
  
  // Botones
  const botones = document.createElement('div');
  botones.style.cssText = 'display:flex;flex-direction:column;gap:8px';
  
  const btnGuardar = document.createElement('button');
  btnGuardar.textContent = 'Guardar cambios';
  btnGuardar.style.cssText = 'width:100%;padding:13px;border:none;border-radius:10px;font-size:15px;font-weight:600;background:var(--hv2-navy,#13203E);color:#fff;cursor:pointer';
  btnGuardar.onclick = function(){
    const nuevoNombre   = document.getElementById('perfil-nombre').value.trim();
    const nuevaSucursal = document.getElementById('perfil-sucursal').value.trim();
    const nuevoTel      = document.getElementById('perfil-telefono').value.trim();
    // [v1.10.29] Pasar explícitamente cada campo: con valor si difiere del
    // oficial, o null para borrar el override. savePerfilLocal fusiona, así
    // que un campo no incluido se conservaría — por eso usamos null explícito.
    const perfil = { attuid: asesorData.attuid };
    perfil.name     = (nuevoNombre && nuevoNombre !== oficial.name) ? nuevoNombre : null;
    perfil.sucursal = (nuevaSucursal && nuevaSucursal !== oficial.sucursal) ? nuevaSucursal : null;
    perfil.phone    = nuevoTel ? nuevoTel : null;
    // [v1.10.29] Foto: _fotoPendiente refleja el estado del modal —
    // tiene la foto si hay una, o '' si el asesor la quitó.
    perfil.foto     = _fotoPendiente ? _fotoPendiente : null;
    savePerfilLocal(perfil);
    btnGuardar.textContent = '✓ Guardado';
    btnGuardar.style.background = '#34C759';
    setTimeout(function(){ ov.remove(); document.body.style.overflow=''; }, 700);
  };
  
  const btnRestaurar = document.createElement('button');
  btnRestaurar.textContent = '↺ Restaurar datos oficiales';
  btnRestaurar.style.cssText = 'width:100%;padding:13px;border:1px solid rgba(0,0,0,0.15);border-radius:10px;font-size:14px;font-weight:500;background:transparent;color:var(--label);cursor:pointer';
  btnRestaurar.onclick = function(){
    if(!confirm('¿Restaurar tus datos oficiales? Se borrarán las ediciones locales.')) return;
    try{ localStorage.removeItem(PERFIL_LOCAL_KEY); }catch(e){}
    ov.remove(); document.body.style.overflow=''; 
    openAsesorEdit();
  };
  
  const btnLogout = document.createElement('button');
  btnLogout.textContent = '🚪 Cerrar sesión';
  btnLogout.style.cssText = 'width:100%;padding:13px;border:none;border-radius:10px;font-size:14px;font-weight:600;background:rgba(255,59,48,0.1);color:#FF3B30;cursor:pointer';
  btnLogout.onclick = function(){
    ov.remove(); document.body.style.overflow='';
    doLogout();
  };
  
  // [v1.10.20] Botón de diagnóstico — abre la pantalla de info técnica
  const btnDiag = document.createElement('button');
  btnDiag.textContent = '🔧 Diagnóstico';
  btnDiag.style.cssText = 'width:100%;padding:13px;border:1px solid rgba(0,0,0,0.15);border-radius:10px;font-size:14px;font-weight:500;background:transparent;color:var(--label);cursor:pointer';
  btnDiag.onclick = function(){
    ov.remove(); document.body.style.overflow='';
    openDiagnostico();
  };
  
  botones.appendChild(btnGuardar);
  if(Object.keys(local).length > 1){ // tiene overrides activos
    botones.appendChild(btnRestaurar);
  }
  modal.appendChild(botones);
  
  ov.appendChild(modal);
  ov.onclick = function(e){
    if(e.target === ov){ ov.remove(); document.body.style.overflow=''; }
  };
  document.body.appendChild(ov);
  document.body.style.overflow='hidden';
}

// Permitir Enter en los campos de login
document.addEventListener('keydown',function(e){
  if(e.key==='Enter'){
    const ov=document.getElementById('asesor-overlay');
    if(ov && ov.classList.contains('show')){
      const focused=document.activeElement;
      if(focused && (focused.id==='login-attuid-input' || focused.id==='login-password-input')){
        e.preventDefault();
        doLogin();
      }
    }
  }
});

// ── [v1.10.20] PANTALLA DE DIAGNÓSTICO ─────────────────────────────────────
// Muestra info técnica de la sesión para soporte: versión de la app, datos del
// asesor, estado de Firestore, cotizaciones en cola pendiente. El asesor manda
// un screenshot y el equipo de soporte ve todo de un vistazo, sin necesidad de
// abrir la consola del navegador.
// [v1.11.61] const APP_VERSION vive ahora en el <head> de index.html, junto a
// window.BUILD_ID: así el bump de versión sigue siendo 2 constantes en index.html
// + 2 en sw.js, como siempre. Al ser un const de script clásico en top-level, el
// binding es global y se lee igual desde aquí.

function openDiagnostico(){
  // Quitar modal previo si existe
  const previo = document.getElementById('diag-overlay');
  if(previo) previo.remove();
  
  // Recolectar datos
  const ad = asesorData || {};
  const cola = (typeof getColaCotizaciones === 'function') ? getColaCotizaciones() : [];
  const fsActivo = (typeof firestoreDB !== 'undefined' && firestoreDB !== null);
  const fsFns = (typeof firestoreFns !== 'undefined' && firestoreFns !== null);
  const online = navigator.onLine;
  const crmAcceso = (typeof hasCRMAccess === 'function') ? hasCRMAccess() : null;
  
  // Cache del Service Worker (asíncrono — lo llenamos después)
  let cacheActual = 'consultando...';
  
  // Última actividad de sesión
  let loginAt = '—';
  try{
    const ses = JSON.parse(localStorage.getItem(SESION_KEY) || 'null');
    if(ses && ses.loginAt){
      loginAt = new Date(ses.loginAt).toLocaleString('es-MX');
    }
  }catch(e){}
  
  // ── Construir overlay y modal ──
  const ov = document.createElement('div');
  ov.id = 'diag-overlay';
  ov.style.cssText = 'position:fixed;top:0;left:0;right:0;bottom:0;background:rgba(0,0,0,0.65);z-index:2147483647;display:flex;align-items:flex-end;justify-content:center;overflow:hidden';
  
  const modal = document.createElement('div');
  modal.style.cssText = 'background:var(--surface);color:var(--label);border-radius:18px 18px 0 0;width:100%;max-width:500px;max-height:90vh;overflow-y:auto;padding:20px;box-shadow:0 -4px 20px rgba(0,0,0,0.3)';
  modal.onclick = function(e){ e.stopPropagation(); };
  
  // Header
  const header = document.createElement('div');
  header.style.cssText = 'display:flex;align-items:center;justify-content:space-between;margin-bottom:16px';
  const title = document.createElement('div');
  title.style.cssText = 'font-size:18px;font-weight:700';
  title.innerHTML = '🔧 Diagnóstico';
  const closeBtn = document.createElement('button');
  closeBtn.textContent = '✕';
  closeBtn.style.cssText = 'background:none;border:none;font-size:22px;cursor:pointer;color:var(--label3);padding:0 4px;line-height:1';
  closeBtn.onclick = function(){ ov.remove(); document.body.style.overflow=''; };
  header.appendChild(title);
  header.appendChild(closeBtn);
  modal.appendChild(header);
  
  // Subtítulo
  const sub = document.createElement('div');
  sub.style.cssText = 'font-size:11px;color:var(--label3);background:rgba(0,122,255,0.08);border-radius:8px;padding:8px 10px;margin-bottom:14px;line-height:1.4';
  sub.innerHTML = 'Si tienes algún problema, toma una <b>captura de pantalla</b> de esta info y envíala a tu coordinador.';
  modal.appendChild(sub);
  
  // Helper: fila de dato
  function fila(label, valor, estado){
    // estado: 'ok' | 'warn' | 'err' | null
    const row = document.createElement('div');
    row.style.cssText = 'display:flex;justify-content:space-between;align-items:center;padding:9px 0;border-bottom:1px solid rgba(0,0,0,0.06);gap:12px';
    const lab = document.createElement('div');
    lab.style.cssText = 'font-size:12px;color:var(--label3);text-transform:uppercase;letter-spacing:0.4px;flex-shrink:0';
    lab.textContent = label;
    const val = document.createElement('div');
    val.style.cssText = 'font-size:13px;font-weight:600;text-align:right;word-break:break-word';
    let color = 'var(--label)';
    if(estado === 'ok') color = '#34C759';
    else if(estado === 'warn') color = '#FF9500';
    else if(estado === 'err') color = '#FF3B30';
    val.style.color = color;
    val.textContent = valor;
    row.appendChild(lab);
    row.appendChild(val);
    return row;
  }
  
  // Sección: helper título
  function seccionTitulo(txt){
    const s = document.createElement('div');
    s.style.cssText = 'font-size:11px;font-weight:700;color:var(--ios-blue,#007AFF);text-transform:uppercase;letter-spacing:0.6px;margin:16px 0 4px';
    s.textContent = txt;
    return s;
  }
  
  // ── APP ──
  modal.appendChild(seccionTitulo('Aplicación'));
  modal.appendChild(fila('Versión', APP_VERSION, 'ok'));
  modal.appendChild(fila('Caché activo', cacheActual, null));
  // [v1.10.30] Indicador de sincronía HTML ↔ Service Worker.
  // Si los BUILD_ID no coinciden, la app corre HTML viejo → se avisa en rojo.
  const _htmlBuild = window.BUILD_ID || '?';
  const _swBuild = window._swBuildId;
  if(_swBuild){
    if(_swBuild === _htmlBuild){
      modal.appendChild(fila('Estado de versión', 'Sincronizada ✓', 'ok'));
    } else {
      modal.appendChild(fila('Estado de versión', 'Desfasada — actualiza la app', 'err'));
      const avisoVer = document.createElement('div');
      avisoVer.style.cssText = 'font-size:11px;color:#FF3B30;background:rgba(255,59,48,0.08);border-radius:8px;padding:8px 10px;margin-top:8px;line-height:1.4';
      avisoVer.textContent = 'La app está corriendo una versión vieja del código. Toca "Actualizar aplicación" abajo para ponerte al día.';
      modal.appendChild(avisoVer);
    }
  } else {
    modal.appendChild(fila('Estado de versión', 'Verificando...', null));
  }
  const filaConexion = fila('Conexión', online ? 'En línea' : 'Sin conexión', online ? 'ok' : 'err');
  modal.appendChild(filaConexion);
  
  // ── ASESOR ──
  modal.appendChild(seccionTitulo('Asesor'));
  modal.appendChild(fila('ATTUID', ad.attuid || '—', ad.attuid ? null : 'err'));
  modal.appendChild(fila('Nombre', ad.name || ad.nombre || '—', null));
  modal.appendChild(fila('Tienda', ad.tienda || ad.sucursal || '—', (ad.tienda||ad.sucursal) ? null : 'err'));
  modal.appendChild(fila('Región', ad.region || '—', null));
  modal.appendChild(fila('Rol', ad.rol || 'asesor', null));
  if(crmAcceso !== null){
    modal.appendChild(fila('Acceso CRM', crmAcceso ? 'Sí' : 'No', crmAcceso ? 'ok' : null));
  }
  modal.appendChild(fila('Último ingreso', loginAt, null));
  
  // ── SISTEMA ──
  modal.appendChild(seccionTitulo('Sistema'));
  // [v1.10.23] La base de datos se conecta de forma perezosa: solo cuando el
  // asesor cotiza, abre dashboard o CRM. Que esté "inactiva" al abrir la app
  // es NORMAL, no un error. Por eso, si está inactiva la mostramos en gris
  // neutro (no naranja de alarma) y con texto que lo aclara.
  modal.appendChild(fila('Base de datos',
    fsActivo ? 'Conectada' : 'Inactiva (normal hasta cotizar)',
    fsActivo ? 'ok' : null));
  modal.appendChild(fila('Servicios BD',
    fsFns ? 'Activos' : 'En espera',
    fsFns ? 'ok' : null));
  const estadoCola = cola.length === 0 ? 'ok' : (cola.length > 5 ? 'err' : 'warn');
  modal.appendChild(fila('Cotizaciones en cola', String(cola.length), estadoCola));
  if(cola.length > 0){
    const colaInfo = document.createElement('div');
    colaInfo.style.cssText = 'font-size:11px;color:var(--label3);background:rgba(255,149,0,0.08);border-radius:8px;padding:8px 10px;margin-top:8px;line-height:1.4';
    colaInfo.innerHTML = 'Hay '+cola.length+' cotización(es) pendiente(s) de enviar. Se enviarán automáticamente cuando haya conexión. Si persiste, revisa tu internet.';
    modal.appendChild(colaInfo);
  }
  // [v1.10.23] Resultado de la prueba de conexión (se llena al tocar el botón)
  const pruebaResultado = document.createElement('div');
  pruebaResultado.id = 'diag-prueba-resultado';
  pruebaResultado.style.cssText = 'font-size:12px;border-radius:8px;padding:0;margin-top:0;line-height:1.4;max-height:0;overflow:hidden;transition:all .2s ease';
  modal.appendChild(pruebaResultado);
  
  // ── BOTONES ──
  const botones = document.createElement('div');
  botones.style.cssText = 'display:flex;flex-direction:column;gap:8px;margin-top:20px';
  
  // [v1.10.23] Botón: probar conexión a la base de datos AHORA.
  // Fuerza la conexión a Firebase y hace una lectura real, para distinguir
  // entre "inactiva porque aún no se usa" (normal) y "no conecta de verdad"
  // (problema real). Da un diagnóstico concreto en vez de un estado ambiguo.
  const btnProbar = document.createElement('button');
  btnProbar.textContent = 'Probar conexión ahora';
  btnProbar.style.cssText = 'width:100%;padding:13px;border:none;border-radius:10px;font-size:14px;font-weight:600;background:var(--hv2-accent-soft,rgba(14,125,190,.09));color:var(--hv2-accent,#0E7DBE);cursor:pointer';
  btnProbar.onclick = async function(){
    const resEl = document.getElementById('diag-prueba-resultado');
    btnProbar.disabled = true;
    btnProbar.textContent = 'Probando…';
    const mostrar = function(txt, tipo){
      if(!resEl) return;
      let bg = 'rgba(52,199,89,0.10)', col = '#34C759';
      if(tipo === 'err'){ bg = 'rgba(255,59,48,0.10)'; col = '#FF3B30'; }
      else if(tipo === 'warn'){ bg = 'rgba(255,149,0,0.10)'; col = '#FF9500'; }
      resEl.style.background = bg;
      resEl.style.color = col;
      resEl.style.padding = '10px 12px';
      resEl.style.marginTop = '10px';
      resEl.style.maxHeight = '200px';
      resEl.textContent = txt;
    };
    // 1) Verificar internet primero
    if(!navigator.onLine){
      mostrar('Sin conexión a internet. Revisa tus datos móviles o WiFi.', 'err');
      btnProbar.disabled = false;
      btnProbar.textContent = 'Probar conexión ahora';
      return;
    }
    // 2) Intentar conectar a Firebase y hacer una lectura real
    const t0 = Date.now();
    try{
      if(typeof loadFirebase === 'function') await loadFirebase();
      if(typeof firestoreDB === 'undefined' || !firestoreDB){
        mostrar('No se pudo iniciar la base de datos. Intenta actualizar la aplicación.', 'warn');
      } else {
        // Lectura real: leer el propio empleado (siempre existe si hay sesión)
        const attuid = (asesorData && asesorData.attuid) ? asesorData.attuid : null;
        if(attuid && firestoreFns && firestoreFns.getDoc){
          const ref = firestoreFns.doc(firestoreDB, 'empleados', attuid);
          await firestoreFns.getDoc(ref);
        }
        const ms = Date.now() - t0;
        if(ms < 1500){
          mostrar('Conexión correcta ('+ms+' ms). La base de datos responde bien.', 'ok');
        } else if(ms < 4000){
          mostrar('Conexión lenta ('+ms+' ms). Funciona, pero la señal está débil.', 'warn');
        } else {
          mostrar('Conexión muy lenta ('+ms+' ms). Las cotizaciones pueden tardar en registrarse.', 'warn');
        }
      }
    }catch(e){
      mostrar('La base de datos no respondió. Tu internet puede estar intermitente. Reintenta en un momento.', 'err');
    }
    btnProbar.disabled = false;
    btnProbar.textContent = 'Probar conexión otra vez';
  };
  botones.appendChild(btnProbar);
  
  // Botón: reintentar cola (solo si hay pendientes)
  if(cola.length > 0){
    const btnReintentar = document.createElement('button');
    btnReintentar.textContent = '🔁 Reintentar envío de cola';
    btnReintentar.style.cssText = 'width:100%;padding:13px;border:none;border-radius:10px;font-size:14px;font-weight:600;background:rgba(0,122,255,0.1);color:var(--ios-blue,#007AFF);cursor:pointer';
    btnReintentar.onclick = function(){
      if(typeof flushColaCotizaciones === 'function'){
        flushColaCotizaciones();
        btnReintentar.textContent = 'Reintentando…';
        setTimeout(function(){
          ov.remove(); document.body.style.overflow='';
          openDiagnostico(); // refrescar la vista
        }, 1500);
      }
    };
    botones.appendChild(btnReintentar);
  }
  
  // Botón: actualizar app (forzar recarga)
  const btnActualizar = document.createElement('button');
  btnActualizar.textContent = '↻ Actualizar aplicación';
  btnActualizar.style.cssText = 'width:100%;padding:13px;border:1px solid rgba(0,0,0,0.15);border-radius:10px;font-size:14px;font-weight:500;background:transparent;color:var(--label);cursor:pointer';
  btnActualizar.onclick = function(){
    if(typeof hardRefresh === 'function'){
      hardRefresh();
    } else {
      location.reload();
    }
  };
  botones.appendChild(btnActualizar);
  
  modal.appendChild(botones);
  
  ov.appendChild(modal);
  ov.onclick = function(e){
    if(e.target === ov){ ov.remove(); document.body.style.overflow=''; }
  };
  document.body.appendChild(ov);
  document.body.style.overflow='hidden';
  
  // Llenar el caché del SW de forma asíncrona
  if('caches' in window){
    caches.keys().then(function(keys){
      const techguideCache = keys.filter(function(k){ return k.indexOf('techguide') >= 0; });
      const valor = techguideCache.length ? techguideCache[0] : 'ninguno';
      // Buscar la fila de "Caché activo" y actualizarla
      const filas = modal.querySelectorAll('div');
      filas.forEach(function(f){
        if(f.textContent === 'consultando...'){
          f.textContent = valor;
        }
      });
    }).catch(function(){});
  }
}
// ── FIN PANTALLA DE DIAGNÓSTICO ────────────────────────────────────────────

// ── COTIZACIONES → FIRESTORE + COLA OFFLINE ────────────────────────────────
// Cada vez que el asesor genera una imagen O un texto de cotización, se llama
// a registrarCotizacion(). Si no hay internet, se encola en localStorage y se
// reintenta cuando vuelva la conexión.

function getColaCotizaciones(){
  try{const d=localStorage.getItem(COLA_KEY);return d?JSON.parse(d):[];}catch(e){return [];}
}
function setColaCotizaciones(arr){
  try{localStorage.setItem(COLA_KEY,JSON.stringify(arr));}catch(e){}
}

// [v1.10.39] Contador local de cotizaciones del día — alimenta el "pulso del
// día" del home nuevo sin pegar a Firestore. Guarda {fecha:'YYYY-MM-DD',n:N}.
// Si la fecha guardada no es hoy, el contador se reinicia a 0 automáticamente.
// [v1.10.54] Las claves del contador del día y de la racha incluyen el ATTUID
// del usuario. ANTES eran claves fijas → si en un mismo teléfono entraban
// varios ejecutivos, TODOS compartían el contador (el número era del
// dispositivo, no de la persona). Ahora cada ATTUID tiene su propio espacio.
function _attuidActual(){
  return (asesorData && asesorData.attuid)
    ? String(asesorData.attuid).toUpperCase()
    : 'ANON';
}
function _cotHoyKey(){ return 'primemx_cot_hoy_v1__' + _attuidActual(); }
function _diasActivosKey(){ return 'primemx_dias_activos_v1__' + _attuidActual(); }

function _hoyISO(){
  const d=new Date();
  return d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0')+'-'+String(d.getDate()).padStart(2,'0');
}
function contarCotizacionesHoy(){
  try{
    const raw=localStorage.getItem(_cotHoyKey());
    if(!raw) return 0;
    const o=JSON.parse(raw);
    return (o && o.fecha===_hoyISO()) ? (parseInt(o.n,10)||0) : 0;
  }catch(e){ return 0; }
}
function incrementarCotizacionesHoy(){
  try{
    const hoy=_hoyISO();
    let n=0;
    const raw=localStorage.getItem(_cotHoyKey());
    if(raw){
      const o=JSON.parse(raw);
      if(o && o.fecha===hoy) n=parseInt(o.n,10)||0;
    }
    localStorage.setItem(_cotHoyKey(), JSON.stringify({fecha:hoy, n:n+1}));
    // [v1.10.51] Registrar el día de hoy como día con actividad (para la racha)
    if(typeof registrarDiaActivo==='function') registrarDiaActivo();
  }catch(e){}
}
// [v1.73.37] Cuando el asesor cancela compartir, la cotización se resta del
// dashboard (v1.73.34) y también tiene que bajar aquí; si no, el asesor veía una
// cotización más que su gerente y su regional.
function decrementarCotizacionesHoy(){
  try{
    const raw=localStorage.getItem(_cotHoyKey());
    if(!raw) return;
    const o=JSON.parse(raw);
    if(!o || o.fecha!==_hoyISO()) return;
    const n=parseInt(o.n,10)||0;
    if(n>0) localStorage.setItem(_cotHoyKey(), JSON.stringify({fecha:o.fecha, n:n-1}));
  }catch(e){}
}

// [v1.10.51] RACHA DE ACTIVIDAD — días consecutivos en que el asesor cotizó.
// Guarda la lista de fechas con actividad (solo las últimas ~60 para no crecer
// sin límite). La racha es la cuenta de días consecutivos terminando en hoy
// (o en ayer, si hoy aún no cotiza — así no se "rompe" a media mañana).
function _fechaISO(d){
  return d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0')+'-'+String(d.getDate()).padStart(2,'0');
}
function _leerDiasActivos(){
  try{
    const raw=localStorage.getItem(_diasActivosKey());
    return raw ? (JSON.parse(raw)||[]) : [];
  }catch(e){ return []; }
}
function registrarDiaActivo(){
  try{
    const hoy=_hoyISO();
    let dias=_leerDiasActivos();
    if(dias.indexOf(hoy)<0){
      dias.push(hoy);
      // Conservar solo los últimos 60 días
      if(dias.length>60) dias=dias.slice(dias.length-60);
      localStorage.setItem(_diasActivosKey(), JSON.stringify(dias));
    }
  }catch(e){}
}
// [v1.73.38] diasServidor (opcional) = {fecha: n} del conteo del asesor en Firestore:
// los días en que cotizó desde CUALQUIER dispositivo cuentan para la racha.
function calcularRacha(diasServidor){
  try{
    const dias=_leerDiasActivos();
    Object.keys(diasServidor||{}).forEach(function(f){ if((diasServidor[f]||0)>0) dias.push(f); });
    if(!dias.length) return 0;
    const set={};
    dias.forEach(function(f){ set[f]=true; });
    // Empezar desde hoy; si hoy no hay actividad, empezar desde ayer
    // (la racha no se considera rota hasta que termine el día sin cotizar).
    const cursor=new Date();
    if(!set[_fechaISO(cursor)]){
      cursor.setDate(cursor.getDate()-1);
      if(!set[_fechaISO(cursor)]) return 0;
    }
    let racha=0;
    while(set[_fechaISO(cursor)]){
      racha++;
      cursor.setDate(cursor.getDate()-1);
    }
    return racha;
  }catch(e){ return 0; }
}

// [v1.10.55] CONTEO DEL EQUIPO HOY — para roles de mando. Lee el documento
// /resumenes/{hoy} (contadores ya agregados por día: no lee miles de
// cotizaciones, solo 1 documento) y devuelve cuántas cotizó el equipo:
//   gerente            → cotizaciones de su(s) tienda(s)
//   regional/director  → cotizaciones de su región
// Devuelve un número, o null si no se pudo leer. La escritura sanitiza los
// nombres usados como claves (sin puntos/slashes/espacios) — replicamos esa
// misma función `_kResumen` para que las claves coincidan al leer.
function _kResumen(s){
  return String(s||'').replace(/[\/\.\[\]\$#\*~`]/g,'_').replace(/\s+/g,'_');
}

// [v1.73.38] LAS COTIZACIONES SON DEL USUARIO, NO DEL DISPOSITIVO.
// Antes "cotizaste hoy" y la racha vivían solo en el teléfono donde se cotizó: en
// otro dispositivo el asesor veía 0. Ahora cada cotización suma también a un
// documento del asesor, /resumenes/asesor_{ATTUID} = {tipo, attuid, dias:{fecha:n}},
// en la misma transacción que la cotización (y se resta igual si se cancela).
// Vive en /resumenes porque sus reglas ya permiten leer y escribir (como uso_ y
// prerregistro): no hay que cambiar reglas. Es un documento chico: leerlo en el
// Home cuesta 1 lectura, no el resumen del día entero.
function _docConteoAsesor(attuid){ return 'asesor_' + _kResumen(String(attuid||'').toUpperCase()); }
function _conteoAsesorCambios(item, n){
  var u={dias: {[item.fecha]: firestoreFns.increment(n)}};
  if(n > 0){ u.tipo='asesor'; u.attuid=String(item.attuid||'').toUpperCase(); }
  return u;
}
// Tienda, región y nombre con que se cuenta: los del registro del colaborador en
// /empleados, no los de la sesión guardada en ESE dispositivo (que puede ser de
// otra tienda si lo cambiaron y ese teléfono no se ha actualizado). Si el registro
// no se pudo leer o viene vacío, se queda lo de la sesión.
function _cotConPerfilVigente(item, emp){
  if(!emp) return item;
  var out=Object.assign({}, item);
  if(emp.tienda) out.tienda=String(emp.tienda);
  if(emp.region) out.region=String(emp.region);
  if(emp.nombre) out.nombre=String(emp.nombre);
  return out;
}
// Lee el conteo del asesor en Firestore: {fecha: n}, o null si no se pudo leer.
async function leerMiConteo(){
  try{
    if(!asesorData || !asesorData.attuid) return null;
    await loadFirebase();
    if(!firestoreDB || !firestoreFns) return null;
    var snap=await firestoreFns.getDoc(firestoreFns.doc(firestoreDB,'resumenes',_docConteoAsesor(asesorData.attuid)));
    if(!snap || !snap.exists()) return {};
    var d=snap.data()||{};
    return (d.dias && typeof d.dias==='object') ? d.dias : {};
  }catch(e){
    console.warn('[leerMiConteo]', e && e.message);
    return null;
  }
}
// "Cotizaste hoy" en todos sus dispositivos: lo de Firestore + lo que este equipo
// tiene en cola sin subir. Nunca menos que el contador local de este equipo (cubre
// el día del cambio, con cotizaciones de antes que solo están aquí, y sin red).
function cotizacionesHoyDelAsesor(diasServidor){
  var local=contarCotizacionesHoy()||0;
  if(!diasServidor) return local;
  var hoy=_hoyISO(), att=String((asesorData&&asesorData.attuid)||'').toUpperCase(), pend=0;
  try{
    getColaCotizaciones().forEach(function(it){
      if(it && it.fecha===hoy && String(it.attuid||'').toUpperCase()===att) pend++;
    });
  }catch(e){}
  return Math.max(local, (diasServidor[hoy]||0) + pend);
}

// [v1.73.37] TIENDAS EN LOS CONTEOS. Cada cotización se cuenta bajo el nombre de
// tienda que trae la sesión del asesor, y el regional la busca con el nombre que
// trae su lista de tiendas asignadas. Si los dos no venían escritos idéntico
// ("PRM TDA LEON CENTRO" / "PRM TDA León Centro"), esas cotizaciones no le
// aparecían al regional pero sí al gerente: el regional veía otro número.
// Ahora la tienda se reconoce por esta llave (sin acentos, mayúsculas, espacios,
// signos ni el "PRM TDA" del inicio; la misma equivalencia que usa Existencias)
// en el Home, el dashboard, las alertas y la lista de regionales del director.
function _claveTiendaConteo(s){
  return String(s==null?'':s).normalize('NFD').replace(/[̀-ͯ]/g,'').toUpperCase()
    .replace(/[^A-Z0-9]+/g,' ').trim().replace(/^PRM TDA(\s+|$)/,'').replace(/\s+/g,' ');
}
// Tiendas que cubre un mando, la MISMA lista para el Home y el dashboard:
// regional → sus tiendas asignadas (sin asignadas, su tienda); gerente → su tienda.
// Antes el Home del gerente usaba sus asignadas si tenía y el dashboard solo su
// tienda, y un regional sin asignadas veía en el dashboard el total del país.
function _tiendasDelMando(perfil){
  var rol=String((perfil&&perfil.rol)||'').toLowerCase();
  if(rol!=='regional' && rol!=='gerente') return null;
  var propia=String((perfil&&(perfil.tienda||perfil.sucursal))||'');
  var asig=(perfil&&Array.isArray(perfil.tiendasAsignadas))?perfil.tiendasAsignadas.filter(Boolean):[];
  if(rol==='regional' && asig.length) return asig.slice();
  return propia ? [propia] : [];
}
// Por cada tienda de la lista (sin repetir la misma tienda), las llaves con que
// quedaron contadas sus cotizaciones en los mapas por tienda del resumen.
// k = la llave de la lista, la que se pinta y se usa para el detalle.
function _tiendasEnConteo(lista, mapas){
  var porClave={};
  (mapas||[]).forEach(function(m){
    Object.keys(m||{}).forEach(function(r){
      var n=_claveTiendaConteo(r); if(!n) return;
      (porClave[n]=porClave[n]||{})[r]=true;
    });
  });
  var vistas={}, out=[];
  (lista||[]).forEach(function(t){
    var n=_claveTiendaConteo(t);
    if(!n || vistas[n]) return;
    vistas[n]=true;
    out.push({k:_kResumen(t), n:n, claves:Object.keys(porClave[n]||{})});
  });
  return out;
}
async function contarEquipoHoy(){
  try{
    if(!asesorData || !asesorData.attuid) return null;
    var rol=String(asesorData.rol||'').toLowerCase();
    var esMando=(rol==='gerente'||rol==='regional'||rol==='director'||rol==='director_nacional');
    if(!esMando) return null;

    await loadFirebase();
    if(!firestoreDB || !firestoreFns) return null;

    var hoy=fechaToISO(new Date());
    var ref=firestoreFns.doc(firestoreDB,'resumenes',hoy);
    var snap=await firestoreFns.getDoc(ref);
    if(!snap || !snap.exists()) return 0; // aún no hay cotizaciones hoy
    var d=snap.data();

    if(rol==='director_nacional'){
      // País entero: el total del día.
      return d.total || 0;
    }
    if(rol==='director'){
      // [v1.10.56] El director NO tiene tiendasAsignadas en su perfil (filtra
      // por región). Para él sí se suma por región geográfica completa.
      // [v1.11.34] Un director puede cubrir varias regiones: suma todas las suyas.
      var _regsD=(typeof _misRegiones==='function')?_misRegiones():(asesorData.region?[asesorData.region]:[]);
      if(!_regsD.length) return 0;
      var porRegionD=d.region||{};
      var totR=0;
      _regsD.forEach(function(rg){ totR += (porRegionD[_kResumen(rg)] || 0); });
      return totR;
    }
    // [v1.10.56] Gerente y regional cuentan por sus TIENDAS ASIGNADAS — igual
    // que el dashboard. ANTES el regional sumaba d.region[region], que cuenta
    // toda la región geográfica; pero un regional en TechGuide cubre sus
    // tiendas asignadas (un subconjunto), no la región entera. Por eso el Home
    // (12) no cuadraba con el dashboard (7).
    // [v1.73.37] Misma lista de tiendas y misma forma de reconocerlas que el
    // dashboard (_tiendasDelMando / _tiendasEnConteo).
    var porTienda=d.tienda||{};
    var totT=0;
    _tiendasEnConteo(_tiendasDelMando(asesorData)||[], [porTienda]).forEach(function(g){
      g.claves.forEach(function(r){ totT += (porTienda[r] || 0); });
    });
    return totT;
  }catch(e){
    console.warn('[contarEquipoHoy]', e && e.message);
    return null;
  }
}


// Construye el objeto cotización a partir del cotState actual + asesorData
function buildCotizacionPayload(canal){
  // canal: 'imagen' o 'texto'
  if(!cotState || !cotState.device) return null;
  if(!asesorData || !asesorData.attuid) return null;
  const dev=cotState.device;
  const now=new Date();
  // [v1.9.14 fix timezone] Fecha LOCAL del cliente (no UTC).
  // Antes: now.toISOString().slice(0,10) devolvía UTC; cotizaciones a las 23:00 hora MX
  // se guardaban con fecha del día siguiente (porque ya pasaba la medianoche UTC).
  const _y = now.getFullYear();
  const _m = String(now.getMonth()+1).padStart(2,'0');
  const _d = String(now.getDate()).padStart(2,'0');
  const fechaLocal = _y+'-'+_m+'-'+_d;
  // [v1.9.14] Hora LOCAL del cliente (0-23). Se guarda en el payload para no
  // depender de re-parsear el timestamp ISO en la lógica de resumenes.
  const horaLocal = now.getHours();
  // [v1.10.3 BUG #3 FIX] ID único.
  // ANTES: combinaba asesor+equipo+plan+plazo+minuto → colisión real cuando un
  // asesor cotizaba el mismo equipo/plan/plazo a 2 clientes en el mismo minuto:
  // la 2da cotización sobrescribía la 1ra y NO se contaba en /resumenes.
  // AHORA: timestamp en ms + 6 chars random hex → colisión efectivamente imposible
  // (al menos 2^24 IDs distintos por ms, y la fecha-ms ya es única por sí sola).
  // Mantenemos prefijo legible (attuid_equipo) para debugging en la consola Firestore.
  const rnd = Math.random().toString(16).slice(2, 8); // 6 hex chars
  const id=[asesorData.attuid, dev.id||'', cotState.plan||'', cotState.plazo||'', now.getTime(), rnd].join('_');
  return {
    id: id,
    canal: canal, // 'imagen' o 'texto'
    timestamp: now.toISOString(),  // sigue siendo UTC (es el estándar para timestamps absolutos)
    fecha: fechaLocal,  // [v1.9.14] YYYY-MM-DD en hora LOCAL del cliente
    horaLocal: horaLocal,  // [v1.9.14] 0-23 en zona local del cliente
    // Asesor
    attuid: asesorData.attuid,
    nombre: asesorData.name,
    tienda: asesorData.tienda||asesorData.sucursal||'',
    region: asesorData.region||'',
    rol: asesorData.rol||'asesor',
    // Equipo
    equipoId: dev.id||'',
    equipoNombre: dev.name||'',
    equipoMarca: dev.brand||'',
    equipoAlmacenamiento: dev.storage||'',
    // Plan / plazo / pricing
    plan: cotState.plan||'',
    plazo: cotState.plazo||0,
    planRenta: cotState.planRenta||0,
    precioEquipo: cotState.promo||0,
    descuentoPct: cotState.descPct||0,
    // Flags
    conPortabilidad: !!cotState.port,
    conSeguro: !!cotState.seguro,
    conControl: !!cotState.control,
    isUpcoming: !!cotState.isUpcoming,
    // [v1.9.21] Accesorios — para métricas en dashboard regional/director
    conAccesorios: (typeof cartAcc !== 'undefined' && cartAcc.length > 0),
    numAccesorios: (typeof cartAcc !== 'undefined' ? cartAcc.length : 0),
    accesoriosSkus: (typeof cartAcc !== 'undefined') ? cartAcc.map(function(a){return a.sku||'';}).filter(Boolean) : [],
    accesoriosNombres: (typeof cartAcc !== 'undefined') ? cartAcc.map(function(a){return a.name||a.sku||'';}).filter(Boolean) : [],
    montoAccesorios: (typeof cartAcc !== 'undefined') ? cartAcc.reduce(function(s,a){return s+(a.price||0);},0) : 0,
    // [v1.10.25] Tipo de operación — POSPAGO | RENOVACION (obligatorio)
    tipoOperacion: cotState.tipo || ''
  };
}

// Guarda la cotización completa Y actualiza contadores en /resumenes/{fecha}.
// Todo en una sola transacción para que sea atómico (o se hace todo o nada).
async function persistirCotizacion(item, canal){
  await loadFirebase();
  const cotRef=firestoreFns.doc(firestoreDB,'cotizaciones',item.id);
  // /resumenes/{YYYY-MM-DD} guarda contadores agregados por día.
  // Estructura: contadores planos para top regiones / tiendas / asesores / equipos / planes
  // y un total global del día. Esto evita leer miles de cotizaciones al ver el dashboard.
  const resRef=firestoreFns.doc(firestoreDB,'resumenes', item.fecha);
  // [v1.73.38] Registro del colaborador (tienda/región vigentes) y su conteo propio.
  const empRef=item.attuid ? firestoreFns.doc(firestoreDB,'empleados', String(item.attuid).toUpperCase()) : null;
  const miRef=item.attuid ? firestoreFns.doc(firestoreDB,'resumenes', _docConteoAsesor(item.attuid)) : null;
  let tiendaContada=null;

  await firestoreFns.runTransaction(firestoreDB, async function(tx){
    const cotSnap=await tx.get(cotRef);
    const empSnap=empRef ? await tx.get(empRef) : null;
    const yaExiste=cotSnap.exists();
    let nuevoCanalImagen, nuevoCanalTexto, esPrimerRegistro;
    // [v1.73.38] Se cuenta en la tienda del colaborador, cotice desde donde cotice.
    const real=_cotConPerfilVigente(item, (empSnap && empSnap.exists()) ? (empSnap.data()||null) : null);
    tiendaContada=real.tienda;

    // [v1.10.33 BUG FIX] La decisión de incrementar contadores YA NO depende de
    // "si el doc existe" — depende de una marca explícita `contabilizada`.
    //
    // EL BUG: en el envío por texto, navigator.share manda la app a background
    // y la 1ª transacción se interrumpía DESPUÉS de crear el doc en /cotizaciones/
    // pero ANTES (o sin completar) de incrementar /resumenes/. Al regresar, el
    // flush reintentaba persistir el MISMO id: el doc YA existía → el código
    // asumía "ya se contó" → NO incrementaba. Resultado: cotización guardada
    // pero JAMÁS contada en el dashboard.
    //
    // AHORA: incrementamos solo si el doc NO está marcado como contabilizado.
    // Así, si la 1ª transacción no alcanzó a contar, el reintento SÍ cuenta.
    // Y nunca se cuenta doble porque tras contar se marca contabilizada:true.
    const old = yaExiste ? cotSnap.data() : null;
    const yaContabilizada = !!(old && old.contabilizada === true);
    esPrimerRegistro = !yaContabilizada; // incrementar si aún no se ha contado

    if(yaExiste){
      nuevoCanalImagen=old.canalImagen || (canal==='imagen');
      nuevoCanalTexto=old.canalTexto || (canal==='texto');
      tx.set(cotRef, {
        ...old,
        // [v1.73.38] Si se cuenta ahora, el documento guarda con qué tienda se contó
        // (al revertir se resta de la misma).
        ...(esPrimerRegistro ? {tienda: real.tienda, region: real.region, nombre: real.nombre, conteoAsesor: true} : {}),
        canalImagen: nuevoCanalImagen,
        canalTexto: nuevoCanalTexto,
        canal: (old.canalImagen||canal==='imagen') && (old.canalTexto||canal==='texto') ? 'multi' : canal,
        contabilizada: true // [v1.10.33] marca: a partir de aquí ya se contó
      });
    } else {
      tx.set(cotRef, {
        ...real,
        canalImagen: canal==='imagen',
        canalTexto: canal==='texto',
        contabilizada: true, // [v1.10.33] se va a contar en esta misma transacción
        conteoAsesor: true,  // [v1.73.38] también sumó al conteo del asesor
        serverAt: firestoreFns.serverTimestamp()
      });
    }

    if(esPrimerRegistro){
      // Incrementar contadores en /resumenes/{fecha}. Firestore con set + merge
      // crea el camino completo y los increment() se aplican a las hojas.
      // [v1.73.34] Los arma _resumenCambios (+1), la misma que los resta al revertir.
      tx.set(resRef, _resumenCambios(real, 1), {merge:true});
      // [v1.73.38] Y al conteo del asesor, el que ve en cualquier dispositivo.
      if(miRef) tx.set(miRef, _conteoAsesorCambios(real, 1), {merge:true});
    }
  });
  // [v1.73.38] Si la sesión de este dispositivo traía otra tienda, se pone al día.
  if(tiendaContada && typeof asesorData!=='undefined' && asesorData && String(asesorData.attuid||'').toUpperCase()===String(item.attuid||'').toUpperCase()
     && tiendaContada!==(asesorData.tienda||asesorData.sucursal||'') && typeof revalidarAccesoSesion==='function'){
    revalidarAccesoSesion();
  }
}

// [v1.73.34] Contadores de /resumenes/{fecha} que mueve UNA cotización: n = 1 al
// registrarla y n = -1 al revertirla (el asesor canceló compartir). Una sola fuente
// para las dos cosas: lo que se suma es exactamente lo que se resta. Los datos
// descriptivos (fecha, nombres de asesor, equipo y accesorio) solo van al sumar.
function _resumenCambios(item, n){
  // Sanitizamos los valores que se usan como nombres de campo (sin puntos, slashes, etc).
  const k=function(s){return String(s||'').replace(/[\/\.\[\]\$#\*~`]/g,'_').replace(/\s+/g,'_');};
  const inc=firestoreFns.increment(n);
  const sumar = n > 0;
  const kReg=k(item.region||'_SIN_REGION');
  const kTie=k(item.tienda||'_SIN_TIENDA');
  const kAtt=k(item.attuid);
  const kEq=k(item.equipoId);
  const kPl=k(item.plan||'_SIN_PLAN');
  // [v1.9.14 fix timezone] Usar item.horaLocal (que viene del cliente en zona MX)
  // en lugar de re-parsear timestamp UTC con getHours().
  // Fallback: si la cotización viene de una versión vieja sin horaLocal, calcular
  // con new Date().getHours() pero ya en el navegador del que está leyendo.
  const horaLocal = (typeof item.horaLocal === 'number')
    ? item.horaLocal
    : new Date(item.timestamp).getHours();
  const update={};
  if(sumar) update.fecha = item.fecha;
  update.total = inc;
  update.region = {[kReg]: inc};
  update.tienda = {[kTie]: inc};
  update.tiendaRegion = {[kReg]: {[kTie]: inc}};
  update.asesor = {[kAtt]: inc};
  if(sumar) update.asesorMeta = {[kAtt]: {nombre: item.nombre||'', tienda: item.tienda||'', region: item.region||''}};
  update.asesorTienda = {[kTie]: {[kAtt]: inc}};
  update.plan = {[kPl]: inc};
  // [v1.8.6] Contadores por tienda → plan
  // para que regionales/directores vean tops filtrados a su territorio.
  update.planTienda = {[kTie]: {[kPl]: inc}};
  // [v1.9.8] Por hora del día para el heatmap (0-23) — hora LOCAL del cliente
  update.porHora = {[String(horaLocal)]: inc};
  // [v1.9.9] Por tienda → hora del día, para filtrar el heatmap por territorio
  update.porTiendaHora = {[kTie]: {[String(horaLocal)]: inc}};
  if(item.tipoCotizacion === 'SERVICIO'){
    // [v1.73.33] Cotización de servicio (AT&T Lite): sin equipo. Su propio
    // contador, global y por tienda; "con equipo" = total − servicio.
    update.servicio = inc;
    update.servicioTienda = {[kTie]: inc};
  } else {
    update.equipo = {[kEq]: inc};
    if(sumar) update.equipoMeta = {[kEq]: {nombre: item.equipoNombre||''}};
    // [v1.8.6] Por tienda → equipo
    update.equipoTienda = {[kTie]: {[kEq]: inc}};
  }

  // [v1.9.21] Contadores de features (portabilidad, seguro, control, accesorios)
  // Solo se mueven si el flag estaba activo en la cotización.
  // Global (todas las tiendas) + por tienda (para filtros del dashboard).
  if(item.conPortabilidad){
    update.conPortabilidad = inc;
    update.portabilidadTienda = {[kTie]: inc};
  }
  if(item.conSeguro){
    update.conSeguro = inc;
    update.seguroTienda = {[kTie]: inc};
  }
  if(item.conControl){
    update.conControl = inc;
    update.controlTienda = {[kTie]: inc};
  }
  if(item.conAccesorios){
    update.conAccesorios = inc;
    update.accesoriosTienda = {[kTie]: inc};
    // [v1.9.21] Top accesorios — contador por SKU global + por tienda
    const skus = Array.isArray(item.accesoriosSkus) ? item.accesoriosSkus : [];
    const nombres = Array.isArray(item.accesoriosNombres) ? item.accesoriosNombres : [];
    if(skus.length > 0){
      const topAcc = {};
      const topAccMeta = {};
      const topAccPorTienda = {};
      skus.forEach(function(sku, idx){
        if(!sku) return;
        const kSku = k(sku);
        topAcc[kSku] = inc;
        // Nombre amigable para mostrar en dashboard
        if(nombres[idx]){
          topAccMeta[kSku] = {nombre: nombres[idx]};
        }
        // Por tienda
        if(!topAccPorTienda[kTie]) topAccPorTienda[kTie] = {};
        topAccPorTienda[kTie][kSku] = inc;
      });
      update.accesoriosTop = topAcc;
      if(sumar) update.accesoriosMeta = topAccMeta;
      update.accesoriosTopTienda = topAccPorTienda;
    }
  }

  // [v1.10.25] Contador por tipo de operación (POSPAGO / RENOVACION).
  // Global + por región + por tienda, para que el desglose se pueda ver
  // en los 3 dashboards (DN: global, director: su región, regional: su zona).
  if(item.tipoOperacion === 'POSPAGO' || item.tipoOperacion === 'RENOVACION'){
    const kTipo = item.tipoOperacion; // ya es seguro (sin caracteres raros)
    update.tipoOp = {[kTipo]: inc};
    update.tipoOpRegion = {[kReg]: {[kTipo]: inc}};
    update.tipoOpTienda = {[kTie]: {[kTipo]: inc}};
  }
  return update;
}

// [v1.10.3 BUG #5 FIX] Lock anti-doble-tap.
// Antes (después del fix #3 que removió la dedup por minuto): si el asesor hacía
// doble-tap en "Enviar" o iniciaba ambos canales (texto + imagen) en paralelo,
// se generaban 2 IDs distintos → 2 cotizaciones contadas. El lock previene esto:
// dentro de 3 segundos, el mismo combo (device+plan+plazo) registra UNA sola vez.
const _registrarCotizacionLock = {};
function _shouldDebounce(canal, clave){
  // [v1.73.33] La cotización de servicio manda su propia clave (no tiene equipo).
  let key = clave;
  if(!key){
    if(!cotState || !cotState.device) return false;
    key = (cotState.device.id||'') + '|' + (cotState.plan||'') + '|' + (cotState.plazo||'');
  }
  const now = Date.now();
  const lastByCanal = _registrarCotizacionLock[key];
  if(lastByCanal && lastByCanal[canal] && (now - lastByCanal[canal] < 3000)){
    return true; // mismo canal en <3s → ignorar (doble tap)
  }
  if(!_registrarCotizacionLock[key]) _registrarCotizacionLock[key] = {};
  _registrarCotizacionLock[key][canal] = now;
  // Limpieza eventual (no se acumule indefinidamente)
  setTimeout(function(){
    if(_registrarCotizacionLock[key]) delete _registrarCotizacionLock[key][canal];
    const k = _registrarCotizacionLock[key];
    if(k && Object.keys(k).length === 0) delete _registrarCotizacionLock[key];
  }, 5000);
  return false;
}

// [v1.73.37] id → fecha de las cotizaciones que sumaron al "cotizaste hoy" en esta
// sesión, para restar solo lo que se sumó si el asesor cancela compartir.
const _cotContadasHoy = {};
// [v1.73.33] opc (opcional) = {payload, clave}: la cotización de servicio manda su
// registro ya armado. Sin opc todo sigue igual que antes (equipo desde cotState).
async function registrarCotizacion(canal, opc){
  // [v1.10.3 BUG #5 FIX] Deduplicación por doble-tap (mismo canal en <3s).
  // Nótese: canales distintos (texto Y imagen) del mismo combo SÍ se permiten
  // — son flujos legítimos diferentes, y la lógica de persistirCotizacion ya
  // maneja el caso "ya existe doc, sólo actualizar flags de canal" si el ID
  // coincidiera (aunque con el fix #3 los IDs ahora son únicos, lo cual está
  // bien: se registra como 2 cotizaciones del mismo equipo, lo cual refleja la
  // realidad si el asesor envió por ambos canales a 2 clientes distintos).
  if(_shouldDebounce(canal, opc ? opc.clave : undefined)){
    console.log('[Cotización] doble-tap detectado, ignorando ('+canal+')');
    return false;
  }
  const payload = opc ? (opc.payload || null) : buildCotizacionPayload(canal);
  if(!payload){
    // [v1.10.3 BUG #4 FIX] Antes: si payload era null (sesión cerrada, cotState
    // limpiado por cierre rápido del modal, etc.) salía silenciosamente y el
    // asesor creía que se contó. Ahora avisamos.
    console.warn('[Cotización] payload null — cotState o asesorData ausente');
    if(typeof showCotizacionToast === 'function'){
      showCotizacionToast('error', 'No se pudo registrar la cotización. Reintenta.');
    }
    return false;
  }
  // [v1.10.3 BUG #2 FIX] ENCOLADO EAGER. Antes: si la promesa de Firestore se
  // cancelaba (por navegación a WhatsApp, app en background, etc.), la cotización
  // se perdía sin rastro. Ahora: la encolamos PRIMERO en localStorage (síncrono,
  // sobrevive a la app entrando en background), después intentamos persistir.
  // Si la persistencia tiene éxito, sacamos de la cola; si falla, se queda y se
  // reintenta automáticamente cuando vuelva la conexión o al re-abrir la app.
  const cola=getColaCotizaciones();
  cola.push({...payload, _enqueuedAt: Date.now(), _canal: canal});
  setColaCotizaciones(cola);

  // [v1.10.39] Contador local del día para el "pulso" del home nuevo.
  // Se incrementa aquí (síncrono, junto al encolado eager) para que el
  // contador "cotizaste hoy" sea instantáneo sin pegar a Firestore.
  if(typeof incrementarCotizacionesHoy === 'function') incrementarCotizacionesHoy();
  _cotContadasHoy[payload.id] = payload.fecha;   // [v1.73.37] para restarla si se cancela

  let success = false;
  try{
    await persistirCotizacion(payload, canal);
    success = true;
    // Persistencia exitosa → sacar este item de la cola (puede haber otros pendientes)
    const colaActual = getColaCotizaciones();
    const colaFiltrada = colaActual.filter(function(it){ return it.id !== payload.id; });
    setColaCotizaciones(colaFiltrada);
  }catch(e){
    console.warn('[Cotización] encolada para reintento:', e.message);
    // Ya está encolada arriba, no necesitamos volver a empujarla.
    _registrarErrorConteo(payload, e);   // [v1.73.43]
  }
  // [v1.9.13 fix 1] Invalidar cache del dashboard SIEMPRE que se intente cotizar,
  // así la próxima vez que el usuario lo abra fuerza relectura desde Firestore.
  Object.keys(dashCache).forEach(function(k){ delete dashCache[k]; });
  // [v1.10.11 BUG C FIX] Quitar toast prematuro '✅ Cotización registrada'.
  // ANTES: aparecía ANTES de que el asesor enviara realmente la cotización al
  // cliente → confundía (parecía que ya había mandado). AHORA solo mostramos
  // toast si falló el registro y se encoló para reintento — eso sí es info útil.
  if(!success && typeof showCotizacionToast === 'function'){
    showCotizacionToast('queued', '🔁 Cotización pendiente — se enviará al volver la conexión');
  }
  // [v1.10.3] Refrescar badge de pendientes (si quedan en cola)
  if(typeof updatePendientesBadge === 'function') updatePendientesBadge();
  // [v1.64] Y los contadores del home, FORZADO: el asesor acaba de cotizar y va
  // a volver al home en segundos. Sin el forzado, el freno de 20 s lo bloquearia
  // justo cuando el dato cambio.
  if(typeof refrescarContadoresHome === 'function') refrescarContadoresHome(true);
  return success;
}

// [v1.73.43] Cuando Firestore RECHAZA una cotización (no es falta de red), el motivo
// queda en /resumenes/errores_{fecha}: {codigos:{codigo:n}, mensajes:{codigo:texto}}.
// Así se ve en la consola de Firebase por qué una cotización no impacta. Una vez por
// cotización y motivo (la cola reintenta cada 2 minutos). Sin red no se escribe.
var _errConteoVistos = {};
async function _registrarErrorConteo(item, e){
  try{
    if(!item || !item.id || !item.fecha) return;
    if(typeof navigator !== 'undefined' && navigator.onLine === false) return;
    const codigo = _kResumen(String((e && e.code) || 'sin-codigo'));
    if(codigo === 'unavailable' || codigo === 'deadline-exceeded') return;   // red, no rechazo
    const llave = item.id + '|' + codigo;
    if(_errConteoVistos[llave]) return;
    _errConteoVistos[llave] = true;
    if(!firestoreDB || !firestoreFns) return;
    await firestoreFns.setDoc(firestoreFns.doc(firestoreDB, 'resumenes', 'errores_' + item.fecha), {
      tipo: 'errores', fecha: item.fecha,
      codigos: {[codigo]: firestoreFns.increment(1)},
      mensajes: {[codigo]: String((e && e.message) || '').slice(0, 300)},
      ultimoAt: firestoreFns.serverTimestamp()
    }, {merge: true});
  }catch(_){}
}

// [v1.73.43] Antes, al terminar de vaciar, se guardaba la cola tal como estaba AL
// EMPEZAR: una cotización que entraba mientras tanto (y no se podía subir) se borraba
// para siempre, y una que el asesor cancelaba volvía a aparecer. Ahora solo se quitan
// las que sí se enviaron, sobre la cola como esté al terminar. Y un solo vaciado a la vez.
var _flushEnCurso = null;
async function flushColaCotizaciones(){
  if(_flushEnCurso) return _flushEnCurso;
  _flushEnCurso = (async function(){
  const cola=getColaCotizaciones();
  if(!cola.length) return;
  if(!asesorData) return;
  try{
    await loadFirebase();
  }catch(e){return;}
  const enviadosIds = new Set();
  let enviados=0;
  for(const item of cola){
    // Si el asesor la canceló mientras tanto, ya no está en la cola: no se sube.
    if(!getColaCotizaciones().some(function(it){ return it.id === item.id; })) continue;
    try{
      const canal=item._canal||item.canal||'imagen';
      const clean={...item};
      delete clean._enqueuedAt;
      delete clean._canal;
      await persistirCotizacion(clean, canal);
      enviados++;
      enviadosIds.add(item.id);
    }catch(e){
      _registrarErrorConteo(item, e);   // sigue en la cola
    }
  }
  setColaCotizaciones(getColaCotizaciones().filter(function(it){ return !enviadosIds.has(it.id); }));
  if(enviados > 0){
    console.log('[Cotizaciones] cola vaciada, '+enviados+' enviadas.');
    // [v1.9.13 fix 1] Invalidar cache: hubo escrituras nuevas
    Object.keys(dashCache).forEach(function(k){ delete dashCache[k]; });
    // [v1.9.13 fix 4] Toast al usuario
    if(typeof showCotizacionToast === 'function'){
      showCotizacionToast('success', enviados+' cotización'+(enviados===1?'':'es')+' enviada'+(enviados===1?'':'s')+' (recuperadas)');
    }
    // Actualizar badge de pendientes en el home
    if(typeof updatePendientesBadge === 'function') updatePendientesBadge();
  }
  })().finally(function(){ _flushEnCurso = null; });
  return _flushEnCurso;
}

// Reintentar cola cuando vuelva la conexión
window.addEventListener('online', function(){
  if(asesorData) flushColaCotizaciones();
});

// Reintentar cola cada 2 minutos si hay pendientes
setInterval(function(){
  if(asesorData && getColaCotizaciones().length>0){
    flushColaCotizaciones();
  }
}, 120000);

// [v1.10.31 BUG FIX] Procesar la cola al REGRESAR a la app.
// CAUSA DEL BUG: en el envío por texto, navigator.share manda la app a segundo
// plano AL INSTANTE (a diferencia de la imagen, que tarda 1-2s en generarse y
// da margen a Firestore). La escritura de persistirCotizacion se interrumpía a
// medias → la cotización quedaba encolada pero sin persistir. El único reintento
// era el setInterval de 2 min; si el asesor cerraba la app antes, no se contaba.
// FIX: al volver la app al primer plano, procesar la cola de inmediato.
// [v1.64] Al regresar a la app, refrescar los contadores del home. Va FORZADO
// porque volver despues de un rato es justo cuando el dato esta mas viejo, y
// cubre el caso de dejarla abierta y que cambie el dia.
document.addEventListener('visibilitychange', function(){
  if(document.visibilityState !== 'visible') return;
  if(!asesorData) return;
  var home = document.getElementById('s-home');
  if(home && home.classList.contains('active') && typeof refrescarContadoresHome === 'function'){
    refrescarContadoresHome(true);
  }
});

// [v1.73.37] La tienda y la región con que se cuenta cada cotización salen de la
// sesión, y la sesión solo se revalidaba al abrir la app en frío. Una PWA se
// queda abierta días: a quien cambiaban de tienda le seguían contando las
// cotizaciones en la tienda anterior (su gerente nuevo no las veía). Ahora se
// revalida también al volver a la app, una vez al día (1 lectura por persona).
var _sesionRevalidadaDia = null;
document.addEventListener('visibilitychange', function(){
  if(document.visibilityState !== 'visible') return;
  if(!asesorData || typeof revalidarAccesoSesion !== 'function') return;
  var hoy = (typeof _hoyISO === 'function') ? _hoyISO() : '';
  if(_sesionRevalidadaDia === hoy) return;
  _sesionRevalidadaDia = hoy;
  revalidarAccesoSesion();
});

document.addEventListener('visibilitychange', function(){
  if(document.visibilityState !== 'visible') return;
  if(!asesorData) return;
  if(getColaCotizaciones().length === 0) return;
  // Pequeño delay para que la conexión se reestablezca al volver del share
  setTimeout(function(){
    flushColaCotizaciones();
  }, 800);
});

// ── [v1.9.15] CRM CLIENTES — CRUD en Firestore ─────────────────────────────
// Estructura en Firestore:
//   /clientes/{clienteId} con campos:
//     - nombre (OBLIGATORIO)
//     - telefono (opcional, formato libre tipo "+52 555 123 4567")
//     - telefonoNorm (opcional, solo dígitos, para búsqueda de duplicados)
//     - notas (opcional)
//     - asesorAttuid (dueño), tienda, region
//     - estatus: 'activo' | 'cerrado' | 'perdido'
//     - createdAt, updatedAt, lastContact (timestamps)
//     - cotizaciones: array de {equipoId, equipoNombre, plan, plazo, promo, fecha, timestamp}
//
// Permisos jerárquicos:
//   - Asesor ve where asesorAttuid == miAttuid
//   - Gerente ve where tienda == miTienda
//   - Regional ve where tienda in misTiendasAsignadas
// (Se endurecerá en Firestore Rules en una iteración futura)

const CRM_COLLECTION = 'clientes';

// Normaliza un teléfono: solo dígitos. Para detectar duplicados.
function normalizarTelefono(tel){
  if(!tel) return '';
  return String(tel).replace(/\D/g,'');
}

// Buscar cliente por teléfono dentro de los del asesor.
// Solo se llama si el asesor llenó el campo teléfono.
async function buscarClientePorTelefono(telefono){
  if(!telefono || !asesorData || !asesorData.attuid) return null;
  await loadFirebase();
  const telNorm = normalizarTelefono(telefono);
  if(telNorm.length < 7) return null; // muy corto, no es válido
  try{
    const q = firestoreFns.query(
      firestoreFns.collection(firestoreDB, CRM_COLLECTION),
      firestoreFns.where('asesorAttuid', '==', asesorData.attuid),
      firestoreFns.where('telefonoNorm', '==', telNorm)
    );
    const snap = await firestoreFns.getDocs(q);
    if(snap.empty) return null;
    const doc = snap.docs[0];
    return {id: doc.id, ...doc.data()};
  }catch(e){
    console.warn('[CRM] error buscando por tel:', e);
    return null;
  }
}

// Guardar/actualizar cliente. Si recibe `id` actualiza; si no, crea.
// Si trae cotización, la agrega al array.
async function guardarCliente(datos, cotizacion){
  await loadFirebase();
  if(!asesorData || !asesorData.attuid) throw new Error('Sin sesión');
  // [v1.9.26] Feature flag CRM
  if(typeof hasCRMAccess === 'function' && !hasCRMAccess()){
    throw new Error('CRM no disponible en tu cuenta');
  }
  
  const now = firestoreFns.serverTimestamp();
  const nowMs = Date.now();
  
  if(datos.id){
    // Actualizar cliente existente
    const ref = firestoreFns.doc(firestoreDB, CRM_COLLECTION, datos.id);
    const update = {
      updatedAt: now,
      lastContact: nowMs // ms para queries más simples
    };
    if(datos.nombre !== undefined) update.nombre = String(datos.nombre).trim();
    if(datos.telefono !== undefined){
      const tel = String(datos.telefono||'').trim();
      update.telefono = tel;
      update.telefonoNorm = normalizarTelefono(tel);
    }
    if(datos.notas !== undefined) update.notas = String(datos.notas||'').trim();
    if(datos.estatus !== undefined) update.estatus = datos.estatus;
    if(datos.tipo !== undefined) update.tipo = datos.tipo; // [v1.9.17]
    // [v1.10.21] Seguimiento agendado — '' lo limpia, fecha lo agenda
    if(datos.proximoSeguimiento !== undefined){
      update.proximoSeguimiento = String(datos.proximoSeguimiento||'').trim();
    }
    
    if(cotizacion){
      update.cotizaciones = firestoreFns.arrayUnion(cotizacion);
    }
    
    await firestoreFns.updateDoc(ref, update);
    return datos.id;
  } else {
    // Crear cliente nuevo
    const nombre = String(datos.nombre||'').trim();
    if(!nombre) throw new Error('Nombre obligatorio');
    const tel = String(datos.telefono||'').trim();
    const telNorm = normalizarTelefono(tel);
    
    const nuevoDoc = {
      nombre: nombre,
      telefono: tel,
      telefonoNorm: telNorm,
      notas: String(datos.notas||'').trim(),
      tipo: datos.tipo || 'POSPAGO',  // [v1.9.17] default safe si llega vacío
      proximoSeguimiento: String(datos.proximoSeguimiento||'').trim(),  // [v1.10.21]
      asesorAttuid: asesorData.attuid,
      asesorNombre: asesorData.name || '',
      tienda: asesorData.tienda || asesorData.sucursal || '',
      region: asesorData.region || '',
      estatus: 'activo',
      createdAt: now,
      updatedAt: now,
      lastContact: nowMs,
      cotizaciones: cotizacion ? [cotizacion] : []
    };
    
    const colRef = firestoreFns.collection(firestoreDB, CRM_COLLECTION);
    const docRef = await firestoreFns.addDoc(colRef, nuevoDoc);
    return docRef.id;
  }
}

// Leer clientes según rol y filtros
async function leerClientes(filtroEstatus){
  await loadFirebase();
  if(!asesorData || !asesorData.attuid) return [];
  const rol = (asesorData.rol||'asesor').toLowerCase();
  
  try{
    let q;
    const colRef = firestoreFns.collection(firestoreDB, CRM_COLLECTION);
    
    if(rol === 'gerente'){
      // Gerente ve TODOS los clientes de su tienda
      const miTienda = asesorData.tienda || asesorData.sucursal || '';
      q = firestoreFns.query(colRef, firestoreFns.where('tienda', '==', miTienda));
    } else if(rol === 'regional'){
      // Regional ve los clientes de sus tiendas asignadas
      const misTiendas = asesorData.tiendasAsignadas || [];
      if(misTiendas.length === 0) return [];
      // Firestore 'in' acepta máximo 30 elementos
      if(misTiendas.length <= 30){
        q = firestoreFns.query(colRef, firestoreFns.where('tienda', 'in', misTiendas));
      } else {
        // Si tiene más de 30, hacer batch de queries
        const chunks = [];
        for(let i=0; i<misTiendas.length; i+=30) chunks.push(misTiendas.slice(i, i+30));
        const results = [];
        for(const chunk of chunks){
          const sq = firestoreFns.query(colRef, firestoreFns.where('tienda', 'in', chunk));
          const snap = await firestoreFns.getDocs(sq);
          snap.forEach(d => results.push({id: d.id, ...d.data()}));
        }
        let filtered = results;
        if(filtroEstatus) filtered = filtered.filter(c => c.estatus === filtroEstatus);
        return filtered;
      }
    } else {
      // Asesor: solo los suyos
      q = firestoreFns.query(colRef, firestoreFns.where('asesorAttuid', '==', asesorData.attuid));
    }
    
    const snap = await firestoreFns.getDocs(q);
    const clientes = [];
    snap.forEach(doc => clientes.push({id: doc.id, ...doc.data()}));
    
    if(filtroEstatus){
      return clientes.filter(c => c.estatus === filtroEstatus);
    }
    return clientes;
  }catch(e){
    console.warn('[CRM] error leyendo clientes:', e);
    return [];
  }
}

// Cambiar estatus (activo/cerrado/perdido)
// [v1.9.18] Leer estadísticas de CRM filtradas por período + territorio.
// [v1.9.20] Ahora acepta también filtro por región (útil para director).
// Parámetro `filtro` puede ser:
//   - Array de strings (tiendas): { tiendas: ['PRM_TDA_X', ...] }
//   - O { region: 'BAJIO' }
// (Por compat, si llega un array directo, se trata como tiendas)
async function leerCRMStatsPorPeriodo(periodo, filtro){
  await loadFirebase();
  if(!asesorData || !asesorData.attuid) return null;
  
  // Calcular rango en ms (createdAt está como Timestamp de Firestore)
  const rango = getDateRange(periodo);
  if(!rango.dias.length) return null;
  // desde: medianoche del primer día (hora MX local)
  const partesDesde = rango.dias[0].split('-').map(Number);
  const desdeMs = new Date(partesDesde[0], partesDesde[1]-1, partesDesde[2], 0, 0, 0, 0).getTime();
  // hasta: medianoche del día siguiente al último
  const partesHasta = rango.dias[rango.dias.length-1].split('-').map(Number);
  const hastaMs = new Date(partesHasta[0], partesHasta[1]-1, partesHasta[2], 23, 59, 59, 999).getTime();
  
  const colRef = firestoreFns.collection(firestoreDB, CRM_COLLECTION);
  
  // [v1.9.20] Resolver tipo de filtro
  let tiendas = null;
  let region = null;
  if(Array.isArray(filtro)){
    // Compat con llamadas antiguas: array directo = tiendas
    tiendas = filtro;
  } else if(filtro && typeof filtro === 'object'){
    if(Array.isArray(filtro.tiendas)) tiendas = filtro.tiendas;
    if(filtro.region) region = filtro.region;
  }
  
  // Validación: necesitamos al menos uno
  if((!tiendas || !tiendas.length) && !region) return null;
  
  const allDocs = [];
  const seenIds = new Set(); // evitar duplicados si las queries traen overlap
  
  // [v1.9.20] Path 1: Query por región (1 sola query, eficiente para director)
  if(region){
    try{
      const q = firestoreFns.query(
        colRef,
        firestoreFns.where('region', '==', region)
      );
      const snap = await firestoreFns.getDocs(q);
      snap.forEach(function(doc){
        if(seenIds.has(doc.id)) return;
        seenIds.add(doc.id);
        allDocs.push(doc.data());
      });
    }catch(e){
      console.warn('[CRM stats] query por región falló:', e);
    }
  }
  
  // Path 2: Query por tiendas (en chunks de 30 por límite de 'in')
  if(tiendas && tiendas.length){
    const chunks = [];
    for(let i=0; i<tiendas.length; i+=30){
      chunks.push(tiendas.slice(i, i+30));
    }
    for(const chunk of chunks){
      try{
        const q = firestoreFns.query(
          colRef,
          firestoreFns.where('tienda', 'in', chunk)
        );
        const snap = await firestoreFns.getDocs(q);
        snap.forEach(function(doc){
          if(seenIds.has(doc.id)) return;
          seenIds.add(doc.id);
          allDocs.push(doc.data());
        });
      }catch(e){
        console.warn('[CRM stats] chunk falló:', e);
      }
    }
  }
  
  // Filtrar por fecha de creación en cliente
  const docsEnPeriodo = allDocs.filter(function(d){
    let createdMs = null;
    if(d.createdAt){
      if(typeof d.createdAt === 'number') createdMs = d.createdAt;
      else if(d.createdAt.toMillis) createdMs = d.createdAt.toMillis();
      else if(d.createdAt.seconds) createdMs = d.createdAt.seconds * 1000;
    }
    if(!createdMs && d.lastContact) createdMs = d.lastContact;
    if(!createdMs) return false;
    return (createdMs >= desdeMs && createdMs <= hastaMs);
  });
  
  // Agregar por tipo × estatus
  const buckets = {
    pospago: {activo:0, cerrado:0, perdido:0, total:0, tasaCierre:0},
    renovacion: {activo:0, cerrado:0, perdido:0, total:0, tasaCierre:0},
    sinTipo: {activo:0, cerrado:0, perdido:0, total:0, tasaCierre:0}
  };
  
  docsEnPeriodo.forEach(function(c){
    let key;
    if(c.tipo === 'RENOVACION') key = 'renovacion';
    else if(c.tipo === 'POSPAGO') key = 'pospago';
    else key = 'sinTipo';
    const estatus = c.estatus || 'activo';
    if(buckets[key][estatus] !== undefined){
      buckets[key][estatus]++;
      buckets[key].total++;
    }
  });
  
  // Calcular tasa de cierre (cerrados / total)
  ['pospago','renovacion','sinTipo'].forEach(function(k){
    const b = buckets[k];
    if(b.total > 0){
      b.tasaCierre = Math.round((b.cerrado / b.total) * 100);
    }
  });
  
  return {
    pospago: buckets.pospago,
    renovacion: buckets.renovacion,
    sinTipo: buckets.sinTipo,
    total: docsEnPeriodo.length,
    rango: rango
  };
}

async function cambiarEstatusCliente(clienteId, nuevoEstatus){
  await loadFirebase();
  const ref = firestoreFns.doc(firestoreDB, CRM_COLLECTION, clienteId);
  await firestoreFns.updateDoc(ref, {
    estatus: nuevoEstatus,
    updatedAt: firestoreFns.serverTimestamp(),
    lastContact: Date.now()
  });
}

// Calcular días desde una fecha (ms o Date)
function diasDesde(timestamp){
  if(!timestamp) return 0;
  let ms;
  if(typeof timestamp === 'number') ms = timestamp;
  else if(timestamp instanceof Date) ms = timestamp.getTime();
  else if(timestamp.toMillis) ms = timestamp.toMillis(); // Firestore Timestamp
  else return 0;
  const diff = Date.now() - ms;
  return Math.floor(diff / (1000*60*60*24));
}

// ── [v1.9.15] CRM UI — Modal Guardar Cliente ───────────────────────────────

// [v1.9.26] Feature flag CRM por tienda/rol.
// Quitar el CRM de vista para todo México excepto Diego (DC499W) y sus 11
// tiendas BAJÍO. Para activar el CRM para todos en el futuro, basta con
// poner CRM_ENABLED_GLOBAL = true.
//
// [v1.10.82] STANDBY: proyecto CRM en pausa. Mientras CRM_STANDBY = true, el CRM
// queda OCULTO para TODOS (incluidos DC499W y las 11 tiendas BAJÍO), sin borrar la
// configuración de abajo. Para reactivarlo exactamente como estaba: CRM_STANDBY = false.
const CRM_STANDBY = true;
const CRM_ENABLED_GLOBAL = false;
const CRM_ALLOWED_STORES = [
  'PRM TDA PUERTA BAJIO',
  'PRM TDA PLAZA ROSSINI',
  'PRM TDA MARIANO ESCOBEDO',
  'PRM TDA LEON CENTRO',
  'PRM TDA PLAZA ARGANIA',
  'PRM TDA LAGOS DE MORENO',
  'PRM TDA LEON FLAGSHIP',
  'PRM TDA PORTAL LAGOS DE MORENO',
  'PRM TDA LEON ALTACIA',
  'PRM TDA PLAZA MANDARINAS',
  'PRM TDA PASEO DEL MORAL'
];
const CRM_ALLOWED_ATTUIDS = [
  'DC499W'   // Diego (regional BAJÍO) — siempre habilitado
];

// Devuelve true si el usuario actual puede ver/usar el CRM.
function hasCRMAccess(){
  if(typeof CRM_STANDBY !== 'undefined' && CRM_STANDBY) return false; // [v1.10.82] proyecto CRM en pausa
  if(CRM_ENABLED_GLOBAL) return true;
  if(!asesorData) return false;
  
  // 1) ATTUIDs explícitamente autorizados (Diego, futuros pilots, etc)
  const attuid = String(asesorData.attuid||'').toUpperCase();
  if(attuid && CRM_ALLOWED_ATTUIDS.indexOf(attuid) >= 0) return true;
  
  // 2) Asesor/gerente: su tienda principal en la lista
  const tienda = String(asesorData.sucursal || asesorData.tienda || '').toUpperCase();
  for(let i=0; i<CRM_ALLOWED_STORES.length; i++){
    if(CRM_ALLOWED_STORES[i].toUpperCase() === tienda) return true;
  }
  
  // 3) Regional/gerente con tiendasAsignadas: si alguna está en la lista
  const tiendas = (asesorData.tiendasAsignadas||[]).map(function(t){
    return String(t||'').toUpperCase();
  });
  for(let i=0; i<CRM_ALLOWED_STORES.length; i++){
    if(tiendas.indexOf(CRM_ALLOWED_STORES[i].toUpperCase()) >= 0) return true;
  }
  
  return false;
}

// Estado temporal mientras está abierto el modal
let saveClientState = {
  cotizacion: null,        // la cotización que activó el modal (modo crear-con-cotizacion)
  clienteExistente: null,  // si encontramos uno por teléfono, guardarlo aquí
  busquedaTimeout: null,   // debounce para búsqueda por tel
  modoEditar: false,       // [v1.9.16] true cuando se abre para editar uno existente
  clienteEditando: null,   // [v1.9.16] referencia al cliente que se está editando
  readOnly: false,         // [v1.9.16.1] true para regional/director
  tipo: null,              // [v1.9.17] POSPAGO o RENOVACION (obligatorio para guardar)
  pendingWaMsg: null       // [v1.10.10] Mensaje de WhatsApp a enviar al cerrar (se elige normal o Business)
};

// [v1.9.17] Seleccionar tipo de prospecto (POSPAGO o RENOVACION)
function selectTipoProspecto(tipo){
  if(saveClientState.readOnly) return; // No permitir cambio en modo lectura
  saveClientState.tipo = tipo;
  // Actualizar UI
  document.querySelectorAll('#save-client-tipo-wrap .crm-tipo-btn').forEach(function(btn){
    if(btn.getAttribute('data-tipo') === tipo){
      btn.classList.add('crm-tipo-selected');
    } else {
      btn.classList.remove('crm-tipo-selected');
    }
  });
  // Limpiar error si lo había
  const err = document.getElementById('save-client-tipo-err');
  if(err) err.classList.remove('show');
}

// Helper para resetear el selector de tipo
function resetTipoProspecto(){
  saveClientState.tipo = null;
  document.querySelectorAll('#save-client-tipo-wrap .crm-tipo-btn').forEach(function(btn){
    btn.classList.remove('crm-tipo-selected');
  });
}

// Abrir modal con la cotización en contexto
function openSaveClientModal(cotizacionInfo){
  if(!asesorData || !asesorData.attuid){
    return; // No mostrar para invitados sin sesión
  }
  // [v1.9.26] Feature flag CRM: si no tiene acceso, no abrir el modal
  if(typeof hasCRMAccess === 'function' && !hasCRMAccess()){
    return;
  }
  saveClientState.cotizacion = cotizacionInfo || null;
  saveClientState.clienteExistente = null;
  saveClientState.modoEditar = false;
  saveClientState.clienteEditando = null;
  saveClientState.readOnly = false;
  
  const modal = document.getElementById('save-client-modal');
  if(!modal) return;
  
  // Reset campos y UI a modo CREAR
  document.getElementById('save-client-nombre').value = '';
  document.getElementById('save-client-telefono').value = '';
  document.getElementById('save-client-notas').value = '';
  // [v1.10.21] Reset seguimiento
  const _segInp = document.getElementById('save-client-seguimiento');
  if(_segInp){ _segInp.value = ''; _segInp.readOnly = false; _segInp.disabled = false; }
  document.querySelectorAll('#crm-seg-botones .crm-seg-btn').forEach(function(btn){
    btn.style.pointerEvents = ''; btn.style.opacity = '';
  });
  if(typeof refrescarSeguimientoUI === 'function') refrescarSeguimientoUI();
  document.getElementById('save-client-duplicado').style.display = 'none';
  // [v1.9.17] Reset errores y tipo
  ['save-client-nombre-err','save-client-telefono-err','save-client-tipo-err'].forEach(function(id){
    const e = document.getElementById(id);
    if(e) e.classList.remove('show');
  });
  resetTipoProspecto();
  
  // Reset readOnly de inputs
  ['save-client-nombre','save-client-telefono','save-client-notas'].forEach(function(id){
    const inp = document.getElementById(id);
    if(inp){ inp.readOnly = false; inp.classList.remove('crm-input-readonly'); }
  });
  
  // [v1.9.17] Mostrar selector de tipo
  const tipoWrap = document.getElementById('save-client-tipo-wrap');
  if(tipoWrap) tipoWrap.style.display = '';
  
  // Modo crear: título y botones
  const titleEl = document.getElementById('save-client-modal-title');
  const subEl = document.getElementById('save-client-modal-sub');
  const cancelBtn = document.getElementById('save-client-cancel-btn');
  const submitBtn = document.getElementById('save-client-submit-btn');
  const deleteBtn = document.getElementById('save-client-delete-btn');
  const waBtn = document.getElementById('save-client-wa-btn');
  if(titleEl) titleEl.textContent = '¿Guardar cliente?';
  if(subEl) subEl.textContent = 'Lleva el seguimiento de tus prospectos';
  if(cancelBtn) cancelBtn.textContent = 'No fue prospecto real';
  if(submitBtn){
    submitBtn.style.display = '';
    submitBtn.textContent = 'Guardar cliente';
    submitBtn.disabled = false;
  }
  if(deleteBtn) deleteBtn.style.display = 'none';
  if(waBtn) waBtn.style.display = 'none';
  
  modal.classList.add('crm-modal-open');
}

// [v1.9.16] Abrir modal en modo EDITAR un cliente existente
// [v1.9.16.1] Si es regional o director, modo READ-ONLY (solo visualización)
// ── [v1.10.21] SEGUIMIENTO AGENDADO ────────────────────────────────────────
// El asesor agenda un próximo contacto con botones rápidos o fecha exacta.
// El valor vive en el input #save-client-seguimiento (fecha ISO) y se guarda
// en el campo proximoSeguimiento del cliente al hacer submit.

// Convierte una Date a ISO 'YYYY-MM-DD' en zona local
function _fechaISOLocal(d){
  const y=d.getFullYear();
  const m=String(d.getMonth()+1).padStart(2,'0');
  const day=String(d.getDate()).padStart(2,'0');
  return y+'-'+m+'-'+day;
}

// Botón rápido: agenda seguimiento a N días desde hoy
function setSeguimientoRapido(dias){
  if(saveClientState.readOnly) return;
  const d = new Date(); d.setHours(0,0,0,0);
  d.setDate(d.getDate() + dias);
  const iso = _fechaISOLocal(d);
  const input = document.getElementById('save-client-seguimiento');
  if(input) input.value = iso;
  refrescarSeguimientoUI();
}

// El asesor eligió una fecha en el calendario
function onSeguimientoFechaChange(){
  if(saveClientState.readOnly) return;
  refrescarSeguimientoUI();
}

// Quitar el seguimiento agendado
function limpiarSeguimiento(){
  if(saveClientState.readOnly) return;
  const input = document.getElementById('save-client-seguimiento');
  if(input) input.value = '';
  refrescarSeguimientoUI();
}

// Sincroniza la UI (resumen de texto, botón quitar, botones activos)
function refrescarSeguimientoUI(){
  const input = document.getElementById('save-client-seguimiento');
  const resumen = document.getElementById('crm-seg-resumen');
  const clearBtn = document.getElementById('crm-seg-clear');
  if(!input) return;
  const val = input.value;
  
  // Marcar botón rápido activo si la fecha coincide
  const hoy = new Date(); hoy.setHours(0,0,0,0);
  let diasDif = null;
  if(val){
    const f = new Date(val + 'T00:00:00');
    diasDif = Math.round((f - hoy)/(24*60*60*1000));
  }
  document.querySelectorAll('#crm-seg-botones .crm-seg-btn').forEach(function(btn){
    const segDias = parseInt(btn.dataset.seg, 10);
    if(diasDif !== null && segDias === diasDif) btn.classList.add('crm-seg-btn-active');
    else btn.classList.remove('crm-seg-btn-active');
  });
  
  if(clearBtn) clearBtn.style.display = val ? '' : 'none';
  
  if(resumen){
    if(!val){
      resumen.textContent = '';
      resumen.style.display = 'none';
    } else {
      resumen.style.display = '';
      if(diasDif === 0) resumen.textContent = 'Seguimiento agendado para hoy';
      else if(diasDif === 1) resumen.textContent = 'Seguimiento agendado para mañana';
      else if(diasDif > 1) resumen.textContent = 'Seguimiento en '+diasDif+' días ('+fmtVigShort(val)+')';
      else if(diasDif < 0) resumen.textContent = 'Fecha en el pasado — elige una futura';
    }
  }
}
// ── FIN SEGUIMIENTO ────────────────────────────────────────────────────────

function openEditClientModal(cliente){
  if(!asesorData || !asesorData.attuid) return;
  if(!cliente || !cliente.id) return;
  
  const rol = (asesorData.rol||'asesor').toLowerCase();
  const isReadOnly = (rol === 'regional' || rol === 'director' || rol === 'director_nacional');
  // Asesor solo puede editar SUS clientes (no los de su tienda si fuera otro asesor)
  // Para gerente: puede editar cualquier cliente de su tienda
  const canEdit = !isReadOnly && (rol === 'gerente' || cliente.asesorAttuid === asesorData.attuid);
  
  saveClientState.cotizacion = null;
  saveClientState.clienteExistente = null;
  saveClientState.modoEditar = true;
  saveClientState.clienteEditando = cliente;
  saveClientState.readOnly = isReadOnly || !canEdit;
  
  const modal = document.getElementById('save-client-modal');
  if(!modal) return;
  
  // Pre-llenar campos con datos actuales
  const nombreInput = document.getElementById('save-client-nombre');
  const telefonoInput = document.getElementById('save-client-telefono');
  const notasInput = document.getElementById('save-client-notas');
  nombreInput.value = cliente.nombre || '';
  telefonoInput.value = cliente.telefono || '';
  notasInput.value = cliente.notas || '';
  // [v1.10.21] Precargar seguimiento agendado
  const seguimientoInput = document.getElementById('save-client-seguimiento');
  if(seguimientoInput){
    seguimientoInput.value = cliente.proximoSeguimiento || '';
    seguimientoInput.readOnly = saveClientState.readOnly;
    seguimientoInput.disabled = saveClientState.readOnly;
  }
  // Habilitar/deshabilitar botones rápidos según permisos
  document.querySelectorAll('#crm-seg-botones .crm-seg-btn').forEach(function(btn){
    btn.style.pointerEvents = saveClientState.readOnly ? 'none' : '';
    btn.style.opacity = saveClientState.readOnly ? '0.5' : '';
  });
  if(typeof refrescarSeguimientoUI === 'function') refrescarSeguimientoUI();
  document.getElementById('save-client-duplicado').style.display = 'none';
  // [v1.9.17] Reset errores y precargar tipo
  ['save-client-nombre-err','save-client-telefono-err','save-client-tipo-err'].forEach(function(id){
    const e = document.getElementById(id);
    if(e) e.classList.remove('show');
  });
  resetTipoProspecto();
  if(cliente.tipo){
    selectTipoProspecto(cliente.tipo);
  }
  
  // [v1.9.17] Selector de tipo: visible solo si NO es read-only
  // (gerente/regional no debe poder cambiarlo)
  const tipoWrap = document.getElementById('save-client-tipo-wrap');
  if(tipoWrap){
    tipoWrap.style.display = '';
    // Aplicar opacity y disabled en modo readonly
    tipoWrap.querySelectorAll('.crm-tipo-btn').forEach(function(btn){
      if(saveClientState.readOnly){
        btn.style.opacity = '0.7';
        btn.style.pointerEvents = 'none';
      } else {
        btn.style.opacity = '';
        btn.style.pointerEvents = '';
      }
    });
  }
  
  // [v1.9.16.1] Modo read-only: deshabilitar inputs
  nombreInput.readOnly = saveClientState.readOnly;
  telefonoInput.readOnly = saveClientState.readOnly;
  notasInput.readOnly = saveClientState.readOnly;
  if(saveClientState.readOnly){
    nombreInput.classList.add('crm-input-readonly');
    telefonoInput.classList.add('crm-input-readonly');
    notasInput.classList.add('crm-input-readonly');
  } else {
    nombreInput.classList.remove('crm-input-readonly');
    telefonoInput.classList.remove('crm-input-readonly');
    notasInput.classList.remove('crm-input-readonly');
  }
  
  // Modo editar: cambiar título y botones
  const titleEl = document.getElementById('save-client-modal-title');
  const subEl = document.getElementById('save-client-modal-sub');
  const cancelBtn = document.getElementById('save-client-cancel-btn');
  const submitBtn = document.getElementById('save-client-submit-btn');
  const deleteBtn = document.getElementById('save-client-delete-btn');
  const waBtn = document.getElementById('save-client-wa-btn');
  
  // [v1.9.16.1] Botón WhatsApp visible solo para GERENTE con cliente que tenga teléfono
  if(waBtn){
    if(rol === 'gerente' && cliente.telefono){
      waBtn.style.display = 'flex';
    } else {
      waBtn.style.display = 'none';
    }
  }
  
  if(saveClientState.readOnly){
    // Solo visualización
    if(titleEl) titleEl.textContent = 'Detalle del cliente';
    if(subEl){
      const numCotiz = (cliente.cotizaciones||[]).length;
      let txt = numCotiz + ' cotización'+(numCotiz===1?'':'es')+' · ' + (cliente.estatus||'activo');
      if(cliente.asesorNombre) txt += ' · ' + cliente.asesorNombre;
      subEl.textContent = txt;
    }
    if(cancelBtn) cancelBtn.textContent = 'Cerrar';
    if(submitBtn) submitBtn.style.display = 'none'; // sin guardar
    if(deleteBtn) deleteBtn.style.display = 'none'; // sin eliminar
  } else {
    // Edición permitida
    if(titleEl) titleEl.textContent = 'Editar cliente';
    if(subEl){
      const numCotiz = (cliente.cotizaciones||[]).length;
      subEl.textContent = numCotiz + ' cotización'+(numCotiz===1?'':'es')+' · estatus: ' + (cliente.estatus||'activo');
    }
    if(cancelBtn) cancelBtn.textContent = 'Cancelar';
    if(submitBtn){
      submitBtn.style.display = '';
      submitBtn.textContent = 'Guardar cambios';
      submitBtn.disabled = false;
    }
    if(deleteBtn) deleteBtn.style.display = 'flex';
  }
  
  modal.classList.add('crm-modal-open');
}

function closeSaveClientModal(){
  const modal = document.getElementById('save-client-modal');
  if(modal) modal.classList.remove('crm-modal-open');
  // [v1.9.16.1] Resetear visibilidad de botones por si quedó algo oculto/visible mal
  const submitBtn = document.getElementById('save-client-submit-btn');
  if(submitBtn) submitBtn.style.display = '';
  const waBtn = document.getElementById('save-client-wa-btn');
  if(waBtn) waBtn.style.display = 'none';
  
  // [v1.10.11] El modal ahora se abre DESPUÉS de que el asesor envió la
  // cotización (al regresar a la PWA desde WhatsApp). Ya NO necesitamos
  // disparar el WhatsApp al cerrar el modal — ya se envió antes de abrirlo.
  saveClientState.pendingWaMsg = null;
  
  saveClientState.cotizacion = null;
  saveClientState.clienteExistente = null;
  saveClientState.modoEditar = false;
  saveClientState.clienteEditando = null;
  saveClientState.readOnly = false;
  if(saveClientState.busquedaTimeout){
    clearTimeout(saveClientState.busquedaTimeout);
    saveClientState.busquedaTimeout = null;
  }
}

// Validar nombre al escribir
function onSaveClientNombreInput(){
  const errEl = document.getElementById('save-client-nombre-err');
  if(errEl) errEl.classList.remove('show');
}

// Detectar duplicado al escribir teléfono (con debounce)
function onSaveClientTelefonoInput(){
  // [v1.9.16] En modo editar no buscamos duplicados (el cliente ya existe)
  if(saveClientState.modoEditar) return;
  
  if(saveClientState.busquedaTimeout){
    clearTimeout(saveClientState.busquedaTimeout);
  }
  saveClientState.busquedaTimeout = setTimeout(function(){
    const tel = document.getElementById('save-client-telefono').value;
    const telNorm = normalizarTelefono(tel);
    const hint = document.getElementById('save-client-duplicado');
    const hintName = document.getElementById('save-client-duplicado-name');
    const submitBtn = document.getElementById('save-client-submit-btn');
    
    if(telNorm.length < 7){
      saveClientState.clienteExistente = null;
      hint.style.display = 'none';
      if(submitBtn) submitBtn.textContent = 'Guardar cliente';
      return;
    }
    
    buscarClientePorTelefono(tel).then(function(existente){
      if(existente){
        saveClientState.clienteExistente = existente;
        // Auto-llenar nombre si está vacío
        const nombreInput = document.getElementById('save-client-nombre');
        if(nombreInput && !nombreInput.value.trim() && existente.nombre){
          nombreInput.value = existente.nombre;
        }
        hint.style.display = 'flex';
        hintName.textContent = existente.nombre + ' · estatus: ' + (existente.estatus||'activo');
        if(submitBtn) submitBtn.textContent = 'Agregar cotización a este cliente';
      } else {
        saveClientState.clienteExistente = null;
        hint.style.display = 'none';
        if(submitBtn) submitBtn.textContent = 'Guardar cliente';
      }
    }).catch(function(){
      // Silenciar errores de búsqueda — no es crítico
    });
  }, 500); // 500ms debounce
}

// Submit del modal
async function submitSaveClient(){
  const nombreInput = document.getElementById('save-client-nombre');
  const telefonoInput = document.getElementById('save-client-telefono');
  const notasInput = document.getElementById('save-client-notas');
  const errNombre = document.getElementById('save-client-nombre-err');
  const errTel = document.getElementById('save-client-telefono-err');
  const errTipo = document.getElementById('save-client-tipo-err');
  const submitBtn = document.getElementById('save-client-submit-btn');
  
  // Limpiar errores previos
  errNombre.classList.remove('show');
  errTel.classList.remove('show');
  errTipo.classList.remove('show');
  
  const nombre = (nombreInput.value||'').trim();
  const telefono = (telefonoInput.value||'').trim();
  const telNorm = normalizarTelefono(telefono);
  
  // [v1.9.17] Validaciones — todos obligatorios excepto notas
  let hayError = false;
  
  if(!saveClientState.tipo){
    errTipo.textContent = 'Selecciona el tipo de prospecto';
    errTipo.classList.add('show');
    hayError = true;
  }
  
  if(!nombre){
    errNombre.textContent = 'Ingresa el nombre del cliente';
    errNombre.classList.add('show');
    hayError = true;
  }
  
  if(!telefono){
    errTel.textContent = 'Ingresa el teléfono del cliente';
    errTel.classList.add('show');
    hayError = true;
  } else if(telNorm.length < 10){
    errTel.textContent = 'El teléfono debe tener al menos 10 dígitos';
    errTel.classList.add('show');
    hayError = true;
  }
  
  if(hayError){
    // Scroll al primer error
    const firstError = document.querySelector('#save-client-modal .crm-error.show');
    if(firstError) firstError.scrollIntoView({behavior:'smooth', block:'center'});
    return;
  }
  
  submitBtn.disabled = true;
  const txtOriginal = submitBtn.textContent;
  submitBtn.textContent = 'Guardando...';
  
  try{
    // [v1.10.21] Leer la fecha de seguimiento del input
    const segInput = document.getElementById('save-client-seguimiento');
    const proximoSeguimiento = segInput ? (segInput.value || '') : '';
    
    const datos = {
      nombre: nombre,
      telefono: telefono,
      notas: notasInput.value||'',
      tipo: saveClientState.tipo,  // [v1.9.17]
      proximoSeguimiento: proximoSeguimiento  // [v1.10.21] '' si no agendó
    };
    
    let cotizacionAGuardar = saveClientState.cotizacion;
    if(saveClientState.modoEditar && saveClientState.clienteEditando){
      datos.id = saveClientState.clienteEditando.id;
      cotizacionAGuardar = null;
    } else if(saveClientState.clienteExistente){
      datos.id = saveClientState.clienteExistente.id;
    }
    
    await guardarCliente(datos, cotizacionAGuardar);
    
    if(typeof showCotizacionToast === 'function'){
      let msg;
      if(saveClientState.modoEditar){
        msg = 'Cambios guardados';
      } else if(saveClientState.clienteExistente){
        msg = 'Cotización agregada a ' + nombre;
      } else {
        msg = 'Cliente ' + nombre + ' guardado';
      }
      showCotizacionToast('success', msg);
    }
    
    const wasEditing = saveClientState.modoEditar;
    closeSaveClientModal();
    
    if(wasEditing){
      const screen = document.getElementById('crm-screen');
      if(screen && screen.classList.contains('crm-screen-open')){
        reloadCRMScreen();
      }
    }
    
    if(typeof updateCRMHomeBadge === 'function') updateCRMHomeBadge();
  }catch(e){
    console.error('[CRM] error guardando:', e);
    submitBtn.disabled = false;
    submitBtn.textContent = txtOriginal;
    if(typeof showCotizacionToast === 'function'){
      showCotizacionToast('error', 'No se pudo guardar: ' + (e.message||'error'));
    } else {
      alert('Error guardando cliente: ' + (e.message||'error'));
    }
  }
}

// [v1.9.16] Confirmar y ejecutar eliminación del cliente
async function confirmarEliminarCliente(){
  const cliente = saveClientState.clienteEditando;
  if(!cliente || !cliente.id) return;
  
  const numCotiz = (cliente.cotizaciones||[]).length;
  let msg = '¿Eliminar a "' + cliente.nombre + '"?';
  if(numCotiz > 0){
    msg += '\n\nTambién se perderá el historial de ' + numCotiz + ' cotización' + (numCotiz===1?'':'es') + '.';
  }
  msg += '\n\nEsta acción no se puede deshacer.';
  
  if(!confirm(msg)) return;
  
  const deleteBtn = document.getElementById('save-client-delete-btn');
  if(deleteBtn){
    deleteBtn.disabled = true;
    deleteBtn.innerHTML = 'Eliminando...';
  }
  
  const idABorrar = cliente.id;
  
  try{
    await loadFirebase();
    const ref = firestoreFns.doc(firestoreDB, CRM_COLLECTION, idABorrar);
    await firestoreFns.deleteDoc(ref);
    
    // [v1.9.16.1] OPTIMISTIC UPDATE: quitar inmediatamente del array local
    // sin esperar al reload. Esto soluciona el bug de tener que refrescar
    // antes de poder borrar otro prospecto.
    crmState.clientes = crmState.clientes.filter(function(c){
      return c.id !== idABorrar;
    });
    
    // [v1.9.16.1] Resetear UI del botón ANTES de cerrar modal por si el modal
    // queda en estado raro y se reabre.
    if(deleteBtn){
      deleteBtn.disabled = false;
      deleteBtn.innerHTML = 'Eliminar cliente';
    }
    
    if(typeof showCotizacionToast === 'function'){
      showCotizacionToast('success', 'Cliente eliminado');
    }
    
    closeSaveClientModal();
    
    // [v1.9.16.1] Re-render INMEDIATO con datos locales (sin esperar Firestore)
    if(typeof actualizarContadoresTabs === 'function') actualizarContadoresTabs();
    if(typeof renderCRMList === 'function') renderCRMList();
    
    // En paralelo, recargar desde Firestore para sincronizar con servidor
    // (por si hubo cambios concurrentes de otros usuarios)
    const screen = document.getElementById('crm-screen');
    if(screen && screen.classList.contains('crm-screen-open')){
      // No await — corre en background sin bloquear próxima acción
      reloadCRMScreen().catch(function(e){
        console.warn('[CRM] reload post-delete falló:', e);
      });
    }
    if(typeof updateCRMHomeBadge === 'function') updateCRMHomeBadge();
  }catch(e){
    console.error('[CRM] error eliminando:', e);
    if(deleteBtn){
      deleteBtn.disabled = false;
      deleteBtn.innerHTML = 'Eliminar cliente';
    }
    if(typeof showCotizacionToast === 'function'){
      showCotizacionToast('error', 'No se pudo eliminar: ' + (e.message||'error'));
    }
  }
}

// Construir objeto cotización para guardar en el cliente.
// Se llama desde el flujo de share imagen/texto cuando fue exitoso.
function buildCotizacionParaCliente(){
  if(!cotState || !cotState.device) return null;
  return {
    equipoId: cotState.device.id || '',
    equipoNombre: cotState.device.name || '',
    plan: cotState.plan || '',
    plazo: cotState.plazo || 0,
    promo: cotState.promo || 0,
    fecha: (function(){
      const d = new Date();
      return d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0')+'-'+String(d.getDate()).padStart(2,'0');
    })(),
    timestamp: new Date().toISOString()
  };
}

// ── [v1.9.15] CRM UI — Pantalla Mis Clientes ───────────────────────────────

// Estado de la pantalla
let crmState = {
  tab: 'activo',
  clientes: [],   // todos los clientes cargados (sin filtrar)
  loading: false
};

// Abrir pantalla
async function openCRMScreen(){
  if(!asesorData || !asesorData.attuid){
    alert('Necesitas iniciar sesión para usar el CRM');
    return;
  }
  // [v1.9.26] Feature flag: si no tiene acceso, no abrir
  if(typeof hasCRMAccess === 'function' && !hasCRMAccess()){
    alert('Esta función no está disponible en tu cuenta.');
    return;
  }
  const screen = document.getElementById('crm-screen');
  if(!screen) return;
  screen.classList.add('crm-screen-open');
  
  // Título según rol
  const rol = (asesorData.rol||'asesor').toLowerCase();
  const title = document.getElementById('crm-screen-title');
  if(title){
    if(rol === 'gerente'){
      title.textContent = 'Clientes de mi tienda';
    } else if(rol === 'regional'){
      title.textContent = 'Clientes de mi región';
    } else {
      title.textContent = 'Mis clientes';
    }
  }
  
  // Reset tab a Activos
  crmState.tab = 'activo';
  switchCRMTab('activo', /*skipReload=*/true);
  
  await reloadCRMScreen();
}

function closeCRMScreen(){
  const screen = document.getElementById('crm-screen');
  if(screen) screen.classList.remove('crm-screen-open');
}

// [v1.10.21] Helper: ¿este cliente tiene seguimiento pendiente para hoy o vencido?
// Un cliente entra en la pestaña "Hoy" si:
//   - tiene proximoSeguimiento definido (fecha ISO 'YYYY-MM-DD')
//   - esa fecha es hoy o ya pasó
//   - sigue activo (no tiene sentido dar seguimiento a cerrados/perdidos)
function tieneSeguimientoPendiente(c){
  if(!c || (c.estatus||'activo') !== 'activo') return false;
  if(!c.proximoSeguimiento) return false;
  const hoy = new Date(); hoy.setHours(0,0,0,0);
  const fechaSeg = new Date(c.proximoSeguimiento + 'T00:00:00');
  return fechaSeg <= hoy;
}

// [v1.10.21] Días de retraso de un seguimiento (0 = hoy, positivo = vencido)
function diasRetrasoSeguimiento(c){
  if(!c || !c.proximoSeguimiento) return 0;
  const hoy = new Date(); hoy.setHours(0,0,0,0);
  const fechaSeg = new Date(c.proximoSeguimiento + 'T00:00:00');
  return Math.floor((hoy - fechaSeg) / (24*60*60*1000));
}

// Cambiar tab (hoy/activo/cerrado/perdido)
function switchCRMTab(tab, skipReload){
  crmState.tab = tab;
  const mapa = {'hoy':'crm-tab-hoy','activo':'crm-tab-activos','cerrado':'crm-tab-cerrados','perdido':'crm-tab-perdidos'};
  Object.keys(mapa).forEach(function(t){
    const btn = document.getElementById(mapa[t]);
    if(btn){
      if(t === tab) btn.classList.add('crm-tab-active');
      else btn.classList.remove('crm-tab-active');
    }
  });
  if(!skipReload) renderCRMList();
}

// Recargar desde Firestore
async function reloadCRMScreen(){
  const listEl = document.getElementById('crm-list');
  if(!listEl) return;
  crmState.loading = true;
  listEl.innerHTML = '<div class="crm-empty"><div class="crm-empty-title">Cargando…</div></div>';
  
  try{
    crmState.clientes = await leerClientes(); // sin filtro, los traemos todos y filtramos en cliente
    actualizarContadoresTabs();
    renderCRMList();
  }catch(e){
    console.error('[CRM] error:', e);
    listEl.innerHTML = '<div class="crm-empty"><div class="crm-empty-title">No se pudieron cargar los clientes</div><div class="crm-empty-sub">Verifica tu conexión y reintenta</div></div>';
  }finally{
    crmState.loading = false;
  }
}

function actualizarContadoresTabs(){
  const hoy = crmState.clientes.filter(tieneSeguimientoPendiente).length;
  const activos = crmState.clientes.filter(c => (c.estatus||'activo') === 'activo').length;
  const cerrados = crmState.clientes.filter(c => c.estatus === 'cerrado').length;
  const perdidos = crmState.clientes.filter(c => c.estatus === 'perdido').length;
  const set = function(id, n){
    const el = document.getElementById(id);
    if(el) el.textContent = n;
  };
  set('crm-count-hoy', hoy);
  set('crm-count-activos', activos);
  set('crm-count-cerrados', cerrados);
  set('crm-count-perdidos', perdidos);
}

// Renderizar la lista filtrada por el tab actual
function renderCRMList(){
  const listEl = document.getElementById('crm-list');
  if(!listEl) return;
  const tab = crmState.tab;
  
  // [v1.10.21] Tab "hoy": clientes con seguimiento pendiente/vencido
  let filtered;
  if(tab === 'hoy'){
    filtered = crmState.clientes.filter(tieneSeguimientoPendiente);
    // Orden: los más vencidos primero (mayor retraso arriba)
    filtered.sort(function(a,b){
      return diasRetrasoSeguimiento(b) - diasRetrasoSeguimiento(a);
    });
  } else {
    filtered = crmState.clientes.filter(function(c){
      return (c.estatus||'activo') === tab;
    });
    // Sort: en activos, los más antiguos (más urgentes) primero
    if(tab === 'activo'){
      filtered.sort(function(a,b){
        const lcA = a.lastContact || 0;
        const lcB = b.lastContact || 0;
        return lcA - lcB; // ascending = más viejos primero
      });
    } else {
      // En cerrados/perdidos, los más recientes primero
      filtered.sort(function(a,b){
        const lcA = a.lastContact || 0;
        const lcB = b.lastContact || 0;
        return lcB - lcA;
      });
    }
  }
  
  if(filtered.length === 0){
    const msgs = {
      'hoy': {icon:'<svg width="34" height="34" viewBox="0 0 24 24" fill="none" stroke="#8492A3" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="9"/><path d="M8.5 12.5l2.5 2.5 5-5.5"/></svg>', title:'Sin seguimientos para hoy', sub:'Cuando agendes un seguimiento a un cliente aparecerá aquí el día que toque.'},
      'activo': {icon:'<svg width="34" height="34" viewBox="0 0 24 24" fill="none" stroke="#8492A3" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M23 21v-2a4 4 0 0 0-3-3.87M16 3.13a4 4 0 0 1 0 7.75"/></svg>', title:'Sin clientes activos', sub:'Al guardar un cliente tras compartir cotización aparecerá aquí.'},
      'cerrado': {icon:'<svg width="34" height="34" viewBox="0 0 24 24" fill="none" stroke="#8492A3" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><path d="M12 2l2.9 6.3 6.9.6-5.2 4.6 1.5 6.8L12 16.9 5.9 20.3l1.5-6.8L2.2 8.9l6.9-.6L12 2z"/></svg>', title:'Sin ventas cerradas', sub:'Marca tus clientes como cerrados al concretar la venta.'},
      'perdido': {icon:'<svg width="34" height="34" viewBox="0 0 24 24" fill="none" stroke="#8492A3" stroke-width="1.6" stroke-linecap="round"><circle cx="12" cy="12" r="9"/><path d="M8 12h8"/></svg>', title:'Sin clientes perdidos', sub:'Aquí aparecen los que no concretaron.'}
    };
    const m = msgs[tab] || msgs['activo'];
    listEl.innerHTML = '<div class="crm-empty"><div class="crm-empty-icon">'+m.icon+'</div><div class="crm-empty-title">'+m.title+'</div><div class="crm-empty-sub">'+m.sub+'</div></div>';
    return;
  }
  
  const rolActual = (asesorData.rol||'asesor').toLowerCase();
  const esGerenteORegional = (rolActual === 'gerente' || rolActual === 'regional');
  
  let html = '';
  filtered.forEach(function(c){
    const dias = diasDesde(c.lastContact);
    const urgencia = tab !== 'activo' ? null
      : (dias >= 5 ? 'hot' : dias >= 2 ? 'warn' : 'fresh');
    const urgLabel = urgencia === 'fresh' ? (dias === 0 ? 'HOY' : dias === 1 ? 'AYER' : dias+' DÍAS')
                   : urgencia === 'warn' ? dias+' DÍAS'
                   : urgencia === 'hot' ? dias+' DÍAS' : '';
    const ultCotiz = (c.cotizaciones && c.cotizaciones.length) ? c.cotizaciones[c.cotizaciones.length-1] : null;
    
    html += '<div class="crm-client-card" onclick="openCRMDetail(\''+c.id+'\')">';
    html += '<div class="crm-client-row1">';
    html += '<div class="crm-client-nombre">'+escapeHtml(c.nombre||'Sin nombre')+'</div>';
    // [v1.9.17] Badge de tipo de prospecto
    if(c.tipo === 'RENOVACION'){
      html += '<div class="crm-tipo-badge crm-tipo-renovacion">🔄 RENOV</div>';
    } else if(c.tipo === 'POSPAGO'){
      html += '<div class="crm-tipo-badge crm-tipo-pospago">📱 POSP</div>';
    }
    if(urgencia){
      html += '<div class="crm-client-urgencia crm-urg-'+urgencia+'">'+urgLabel+'</div>';
    }
    // [v1.10.21] Badge de seguimiento agendado. En el tab "hoy" mostramos
    // si es para hoy o vencido; en otros tabs mostramos un recordatorio sutil.
    if(c.proximoSeguimiento && (c.estatus||'activo') === 'activo'){
      const retraso = diasRetrasoSeguimiento(c);
      if(retraso > 0){
        html += '<div class="crm-client-urgencia crm-urg-hot">VENCIDO '+retraso+'d</div>';
      } else if(retraso === 0){
        html += '<div class="crm-client-urgencia crm-urg-seg">SEGUIMIENTO HOY</div>';
      } else if(tab !== 'hoy'){
        // Seguimiento futuro: solo recordatorio discreto fuera del tab "hoy"
        html += '<div class="crm-client-urgencia crm-urg-future">📅 '+fmtVigShort(c.proximoSeguimiento)+'</div>';
      }
    }
    html += '</div>';
    
    html += '<div class="crm-client-meta">';
    if(c.telefono){
      html += '<span class="crm-client-tel">📱 '+escapeHtml(c.telefono)+'</span>';
    }
    if(esGerenteORegional && c.asesorNombre){
      html += '<span>· Asesor: '+escapeHtml(c.asesorNombre)+'</span>';
    }
    if((c.cotizaciones||[]).length > 0){
      html += '<span>· '+c.cotizaciones.length+' cotización'+(c.cotizaciones.length===1?'':'es')+'</span>';
    }
    html += '</div>';
    
    if(c.notas){
      html += '<div class="crm-client-notas">'+escapeHtml(c.notas)+'</div>';
    }
    
    if(ultCotiz){
      html += '<div class="crm-client-cotiz-info">Última: '+escapeHtml(ultCotiz.equipoNombre||'—')+' · '+escapeHtml(ultCotiz.plan||'')+' '+(ultCotiz.plazo||'')+'m</div>';
    }
    
    // [v1.9.17] Permisos refinados:
    //   - Asesor: WhatsApp + cambiar estatus (cerrar/perder/reactivar) en SUS clientes
    //   - Gerente: SOLO WhatsApp en todos los clientes de su tienda (no edita estatus)
    //   - Regional: NO ve ningún botón (solo visualización)
    const esMio = c.asesorAttuid === asesorData.attuid;
    const puedeWA = c.telefono && (
      (rolActual === 'asesor' && esMio) ||
      rolActual === 'gerente'
    );
    const puedeCambiarEstatus = (rolActual === 'asesor' && esMio);
    
    // Botones de acción
    // [v1.10.22 FIX] El tab "hoy" contiene clientes ACTIVOS con seguimiento
    // pendiente, así que debe mostrar los mismos botones que "activo"
    // (WhatsApp / Cerrar / Perdí). ANTES caía en el else y mostraba
    // "Reactivar", que no aplica (el cliente ya está activo) y no hacía nada.
    if(tab === 'activo' || tab === 'hoy'){
      if(puedeWA || puedeCambiarEstatus){
        html += '<div class="crm-client-actions" onclick="event.stopPropagation()">';
        if(puedeWA){
          html += '<button class="crm-action-btn crm-action-wa" onclick="enviarSeguimientoWA(\''+c.id+'\')">📤 WhatsApp</button>';
        }
        if(puedeCambiarEstatus){
          html += '<button class="crm-action-btn crm-action-cerrar" onclick="marcarCliente(\''+c.id+'\',\'cerrado\')">✓ Cerrar</button>';
          html += '<button class="crm-action-btn crm-action-perder" onclick="marcarCliente(\''+c.id+'\',\'perdido\')">✕ Perdí</button>';
        }
        html += '</div>';
      }
    } else {
      // Reactivar solo si es asesor dueño (tabs cerrado/perdido)
      if(puedeCambiarEstatus){
        html += '<div class="crm-client-actions" onclick="event.stopPropagation()">';
        html += '<button class="crm-action-btn" onclick="marcarCliente(\''+c.id+'\',\'activo\')">↻ Reactivar</button>';
        html += '</div>';
      }
    }
    
    html += '</div>';
  });
  listEl.innerHTML = html;
}

// Marcar cliente con nuevo estatus
async function marcarCliente(clienteId, nuevoEstatus){
  // [v1.9.26] Feature flag CRM
  if(typeof hasCRMAccess === 'function' && !hasCRMAccess()){
    alert('Esta función no está disponible en tu cuenta.');
    return;
  }
  // [v1.9.17] Validación de permisos: solo el asesor dueño puede cambiar estatus
  const c = crmState.clientes.find(x => x.id === clienteId);
  if(!c){
    console.warn('[CRM] cliente no encontrado:', clienteId);
    return;
  }
  const rol = (asesorData.rol||'asesor').toLowerCase();
  const esMio = c.asesorAttuid === asesorData.attuid;
  if(!(rol === 'asesor' && esMio)){
    console.warn('[CRM] sin permiso para cambiar estatus de cliente ajeno');
    if(typeof showCotizacionToast === 'function'){
      showCotizacionToast('error', 'Solo el asesor dueño puede cambiar el estatus');
    }
    return;
  }
  try{
    await cambiarEstatusCliente(clienteId, nuevoEstatus);
    c.estatus = nuevoEstatus;
    c.lastContact = Date.now();
    actualizarContadoresTabs();
    renderCRMList();
    if(typeof showCotizacionToast === 'function'){
      const txt = nuevoEstatus === 'cerrado' ? 'Venta cerrada'
                : nuevoEstatus === 'perdido' ? '✕ Cliente perdido'
                : '↻ Cliente reactivado';
      showCotizacionToast('success', txt);
    }
    if(typeof updateCRMHomeBadge === 'function') updateCRMHomeBadge();
  }catch(e){
    console.error('[CRM] error marcando:', e);
    alert('No se pudo actualizar el cliente: ' + (e.message||'error'));
  }
}

// Mandar seguimiento por WhatsApp (mensaje pre-armado)
// [v1.9.16.1] Generador de mensaje de marketing - asesor (1ra persona, cercano)
// [v1.9.17] Adaptado según tipo POSPAGO/RENOVACION
function generarMensajeAsesor(c, ultCotiz){
  const primerNombre = (c.nombre||'').trim().split(/\s+/)[0] || '';
  const nombreAsesor = (asesorData.name||'').trim().split(/\s+/)[0] || '';
  const dias = diasDesde(c.lastContact);
  const esRenovacion = (c.tipo === 'RENOVACION');
  
  // Saludo dinámico según días transcurridos
  let saludo;
  if(dias <= 1) saludo = '¡Hola ' + primerNombre + '! 👋';
  else if(dias <= 3) saludo = '¡Hola ' + primerNombre + '! Espero estés bien.';
  else saludo = '¡Hola ' + primerNombre + '! ¿Cómo has estado?';
  
  let msg = saludo + '\n\n';
  msg += 'Soy ' + nombreAsesor + ', de *Prime MX*';
  const tienda = asesorData.tienda || asesorData.sucursal || '';
  if(tienda) msg += ' (' + tienda.replace(/_/g,' ') + ')';
  msg += '. ';
  
  if(esRenovacion){
    if(ultCotiz){
      msg += 'Quería darte seguimiento a la *renovación* que cotizamos con el *' + ultCotiz.equipoNombre + '*';
      if(ultCotiz.plan) msg += ' en el plan *' + ultCotiz.plan + '*';
      if(ultCotiz.plazo) msg += ' a ' + ultCotiz.plazo + ' meses';
      msg += '. ';
    } else {
      msg += 'Quería darte seguimiento a la renovación que vimos. ';
    }
    msg += '\n\n';
    msg += '🎯 *Beneficios de renovar contigo:*\n';
    msg += '✅ Conservas tu número y antigüedad\n';
    msg += '✅ Equipo nuevo con la misma mensualidad o mejor\n';
    msg += '✅ Trámite rápido, sin papeleo extra\n\n';
    msg += '¿Te apuntamos esta semana? Si necesitas que veamos otra opción de equipo o ajustar el plan, dime y lo armamos.\n\n';
    msg += '_Quedo atento_ 🙌';
  } else {
    // POSPAGO (default)
    if(ultCotiz){
      msg += 'Quería darte seguimiento a la cotización del *' + ultCotiz.equipoNombre + '* que vimos';
      if(ultCotiz.plan) msg += ' con el plan *' + ultCotiz.plan + '*';
      if(ultCotiz.plazo) msg += ' a ' + ultCotiz.plazo + ' meses';
      msg += '. ';
    } else {
      msg += 'Quería darte seguimiento a tu cotización. ';
    }
    msg += '\n\n';
    msg += '🎯 *Por qué ahora es buen momento:*\n';
    msg += '✅ El precio promocional está vigente esta semana\n';
    msg += '✅ Tu equipo lo puedes apartar hoy mismo\n';
    msg += '✅ Inventario limitado por colores y capacidades\n\n';
    msg += '¿Tienes alguna duda que te pueda resolver? También puedo prepararte alternativas si necesitas otra capacidad o color.\n\n';
    msg += '_Quedo atento_ 🙌';
  }
  
  return msg;
}

// [v1.9.16.1] Generador de mensaje de marketing - gerente (refuerza institucional)
// [v1.9.17] Adaptado según tipo POSPAGO/RENOVACION
function generarMensajeGerente(c, ultCotiz){
  const primerNombre = (c.nombre||'').trim().split(/\s+/)[0] || '';
  const nombreGerente = (asesorData.name||'').trim().split(/\s+/)[0] || '';
  const tienda = (asesorData.tienda || asesorData.sucursal || '').replace(/_/g,' ');
  const esRenovacion = (c.tipo === 'RENOVACION');
  
  let msg = '¡Hola ' + primerNombre + '! 👋\n\n';
  msg += 'Soy ' + nombreGerente + ', *Gerente de la sucursal ' + tienda + ' (Prime MX)*. ';
  
  if(c.asesorNombre){
    msg += 'Le pedí a ' + c.asesorNombre.trim().split(/\s+/)[0] + ' tus datos porque quise darte personalmente el seguimiento a tu ';
  } else {
    msg += 'Te contacto para darte personalmente el seguimiento a tu ';
  }
  msg += (esRenovacion ? 'renovación' : 'cotización');
  
  if(ultCotiz){
    msg += ' del *' + ultCotiz.equipoNombre + '*';
    if(ultCotiz.plan) msg += ' (plan ' + ultCotiz.plan;
    if(ultCotiz.plazo) msg += ' / ' + ultCotiz.plazo + ' meses';
    if(ultCotiz.plan) msg += ')';
  }
  msg += '.\n\n';
  
  if(esRenovacion){
    msg += '💼 *Mi compromiso contigo como cliente vigente:*\n';
    msg += '✅ Atención preferente por tu lealtad\n';
    msg += '✅ El mejor precio autorizado para renovaciones\n';
    msg += '✅ Trámite ágil y entrega inmediata\n\n';
    msg += 'Si hubo algo de la oferta que no te convenció (equipo, plan, plazo), dime y lo revisamos. Tengo facultad para encontrarte la mejor opción de renovación.\n\n';
    msg += '¿Cuándo te puedo apartar el equipo?';
  } else {
    msg += '💼 *Mi compromiso contigo:*\n';
    msg += '✅ Atención personalizada de principio a fin\n';
    msg += '✅ El mejor precio autorizado por la sucursal\n';
    msg += '✅ Prioridad de inventario y entrega inmediata\n\n';
    msg += 'Si hubo algo de la oferta que no te convenció o necesitas ajustar algo (plan, plazo, mensualidad), dime y lo revisamos. Estoy facultado para encontrarte una mejor opción.\n\n';
    msg += '¿Cuándo te puedo apartar el equipo?';
  }
  
  return msg;
}

// [v1.9.16.1] Envío genérico — abre WhatsApp con el mensaje correspondiente
function enviarMensajeWA(c, mensaje){
  if(!c || !c.telefono) return;
  let telWA = normalizarTelefono(c.telefono);
  if(telWA.length === 10) telWA = '52' + telWA; // asumir MX
  const url = 'https://wa.me/' + telWA + '?text=' + encodeURIComponent(mensaje);
  window.open(url, '_blank');
  
  // Actualizar lastContact
  cambiarEstatusCliente(c.id, c.estatus||'activo').catch(function(e){
    console.warn('[CRM] no se pudo actualizar lastContact:', e);
  });
  // Refrescar lista local
  if(c.id){
    const local = crmState.clientes.find(x => x.id === c.id);
    if(local) local.lastContact = Date.now();
  }
  setTimeout(function(){
    if(typeof renderCRMList === 'function') renderCRMList();
    if(typeof updateCRMHomeBadge === 'function') updateCRMHomeBadge();
  }, 100);
}

// Mandar seguimiento por WhatsApp desde la lista (botón verde 📤 WhatsApp)
function enviarSeguimientoWA(clienteId){
  const c = crmState.clientes.find(x => x.id === clienteId);
  if(!c || !c.telefono) return;
  const ultCotiz = (c.cotizaciones && c.cotizaciones.length) ? c.cotizaciones[c.cotizaciones.length-1] : null;
  const rol = (asesorData.rol||'asesor').toLowerCase();
  // Si es gerente, usa su mensaje; si es asesor, usa el suyo
  const msg = (rol === 'gerente') ? generarMensajeGerente(c, ultCotiz) : generarMensajeAsesor(c, ultCotiz);
  enviarMensajeWA(c, msg);
}

// [v1.9.16.1] Botón desde el modal de detalle — gerente envía mensaje institucional
function enviarMensajeGerenteWA(){
  const c = saveClientState.clienteEditando;
  if(!c || !c.telefono) return;
  const ultCotiz = (c.cotizaciones && c.cotizaciones.length) ? c.cotizaciones[c.cotizaciones.length-1] : null;
  const msg = generarMensajeGerente(c, ultCotiz);
  enviarMensajeWA(c, msg);
  closeSaveClientModal();
}

// [v1.9.16] Abre el modal de editar cliente (reemplaza el alert anterior)
function openCRMDetail(clienteId){
  const c = crmState.clientes.find(x => x.id === clienteId);
  if(!c) return;
  openEditClientModal(c);
}

// Mostrar/ocultar card del home según sesión y actualizar badge con clientes urgentes
async function updateCRMHomeBadge(){
  const card = document.getElementById('crm-home-card');
  if(!card) return;
  if(!asesorData || !asesorData.attuid){
    card.style.display = 'none';
    return;
  }
  // [v1.9.26] Feature flag: ocultar si el usuario no tiene acceso al CRM
  if(typeof hasCRMAccess === 'function' && !hasCRMAccess()){
    card.style.display = 'none';
    return;
  }
  card.style.display = 'flex';
  
  // Personalizar subtitle según rol
  const rol = (asesorData.rol||'asesor').toLowerCase();
  const sub = document.getElementById('crm-home-sub');
  if(sub){
    if(rol === 'gerente') sub.textContent = 'Seguimiento de tu tienda';
    else if(rol === 'regional') sub.textContent = 'Seguimiento de tu región';
    else sub.textContent = 'Lleva el control de tus prospectos';
  }
  
  // Calcular badge: clientes activos con >2 días sin contacto
  try{
    const todos = await leerClientes('activo');
    const urgentes = todos.filter(function(c){
      return diasDesde(c.lastContact) >= 2;
    });
    const badge = document.getElementById('crm-home-badge');
    if(badge){
      if(urgentes.length === 0){
        badge.style.display = 'none';
      } else {
        badge.textContent = urgentes.length > 9 ? '9+' : String(urgentes.length);
        badge.style.display = '';
      }
    }
    if(sub && urgentes.length > 0){
      sub.textContent = urgentes.length + ' cliente'+(urgentes.length===1?'':'s')+' necesita'+(urgentes.length===1?'':'n')+' seguimiento';
    }
  }catch(e){
    // Si falla, silenciar (no es crítico)
    console.warn('[CRM] badge:', e);
  }
}

// ── DASHBOARD: lectura de resúmenes ────────────────────────────────────────
// Lee /resumenes/{fecha} para 1..N días según el rango seleccionado y agrega
// los contadores en memoria. Devuelve un objeto consolidado.

function fechaToISO(d){
  // d es Date. Retorna 'YYYY-MM-DD' en zona local del navegador.
  const y=d.getFullYear();
  const m=String(d.getMonth()+1).padStart(2,'0');
  const day=String(d.getDate()).padStart(2,'0');
  return y+'-'+m+'-'+day;
}

function getDateRange(periodo){
  // Devuelve {desde, hasta} como array de ISOs YYYY-MM-DD inclusivo.
  const hoy=new Date();
  hoy.setHours(0,0,0,0);
  const inicioSemana=function(d){
    // Lunes = primer día de la semana. JS Sunday=0..Saturday=6.
    const x=new Date(d);
    const day=x.getDay();
    const diff=(day===0?-6:1-day);
    x.setDate(x.getDate()+diff);
    return x;
  };
  let desde, hasta;
  switch(periodo){
    case 'hoy':
      desde=new Date(hoy); hasta=new Date(hoy); break;
    case 'ayer':
      desde=new Date(hoy); desde.setDate(desde.getDate()-1);
      hasta=new Date(desde); break;
    case 'semana': // lunes a hoy
      desde=inicioSemana(hoy); hasta=new Date(hoy); break;
    case 'semana_pasada': // lunes anterior a domingo anterior
      const lunesAct=inicioSemana(hoy);
      desde=new Date(lunesAct); desde.setDate(desde.getDate()-7);
      hasta=new Date(lunesAct); hasta.setDate(hasta.getDate()-1); break;
    case 'mes': // día 1 del mes a hoy
      desde=new Date(hoy.getFullYear(), hoy.getMonth(), 1);
      hasta=new Date(hoy); break;
    case 'mes_pasado':
      desde=new Date(hoy.getFullYear(), hoy.getMonth()-1, 1);
      hasta=new Date(hoy.getFullYear(), hoy.getMonth(), 0); break;
    case 'ultimos_30':
      desde=new Date(hoy); desde.setDate(desde.getDate()-29);
      hasta=new Date(hoy); break;
    case 'todas': // [v1.72.9] desde el 11-may-2026, primer dia con cotizaciones registradas
      desde=new Date(2026,4,11); hasta=new Date(hoy); break;
    default:
      desde=new Date(hoy); hasta=new Date(hoy);
  }
  const dias=[];
  const cur=new Date(desde);
  while(cur<=hasta){
    dias.push(fechaToISO(cur));
    cur.setDate(cur.getDate()+1);
  }
  return {desde:fechaToISO(desde), hasta:fechaToISO(hasta), dias:dias};
}

// Lee los resúmenes de los días dados y consolida en un solo objeto.
async function leerResumenes(dias){
  await loadFirebase();
  const consolidado={
    total:0, region:{}, tienda:{}, tiendaRegion:{}, asesor:{},
    asesorMeta:{}, asesorTienda:{}, equipo:{}, equipoMeta:{}, plan:{},
    // [v1.8.6] Nuevos breakdowns
    equipoTienda:{}, planTienda:{},
    // [v1.9.1] Desglose por día para sparklines
    porDia:{},
    // [v1.9.8] Heatmap día-de-semana × hora (matriz 7×24)
    porDowHora: {},
    // [v1.9.9] Heatmap por tienda × hora para filtrado por rol
    porTiendaHora: {},
    // [v1.9.21] Features: contadores globales y por tienda
    conPortabilidad: 0, conSeguro: 0, conControl: 0, conAccesorios: 0,
    portabilidadTienda: {}, seguroTienda: {}, controlTienda: {}, accesoriosTienda: {},
    accesoriosTop: {}, accesoriosMeta: {}, accesoriosTopTienda: {},
    // [v1.10.25] Tipo de operación: pospago vs renovación
    tipoPospago: 0, tipoRenovacion: 0,
    tipoOpRegion: {}, tipoOpTienda: {},
    // [v1.73.33] Cotizaciones de servicio (AT&T Lite); con equipo = total − servicio
    servicio: 0, servicioTienda: {}
  };
  // Inicializar matriz vacía
  for(let dow=0; dow<7; dow++){
    consolidado.porDowHora[dow] = {};
    for(let h=0; h<24; h++) consolidado.porDowHora[dow][h] = 0;
  }
  const promesas=dias.map(function(fecha){
    const ref=firestoreFns.doc(firestoreDB,'resumenes',fecha);
    return firestoreFns.getDoc(ref).catch(function(){return null;});
  });
  const snaps=await Promise.all(promesas);
  snaps.forEach(function(snap,idx){
    const fechaDoc = dias[idx];
    if(!snap || !snap.exists()){
      consolidado.porDia[fechaDoc] = {total:0, asesoresActivos:0};
      return;
    }
    const d=snap.data();
    const asesoresDelDia = Object.keys(d.asesor||{}).filter(function(a){return (d.asesor[a]||0)>0;}).length;
    consolidado.porDia[fechaDoc] = {total: d.total||0, asesoresActivos: asesoresDelDia};
    consolidado.total += (d.total||0);
    
    // [v1.9.21] Sumar contadores de features
    consolidado.conPortabilidad += (d.conPortabilidad||0);
    consolidado.conSeguro += (d.conSeguro||0);
    consolidado.conControl += (d.conControl||0);
    consolidado.conAccesorios += (d.conAccesorios||0);
    consolidado.servicio += (d.servicio||0);   // [v1.73.33]

    // [v1.10.25] Sumar contadores por tipo de operación
    if(d.tipoOp){
      consolidado.tipoPospago += (d.tipoOp.POSPAGO||0);
      consolidado.tipoRenovacion += (d.tipoOp.RENOVACION||0);
    }
    // Acumular desglose por región y por tienda (para dashboards filtrados)
    if(d.tipoOpRegion){
      Object.keys(d.tipoOpRegion).forEach(function(reg){
        if(!consolidado.tipoOpRegion[reg]) consolidado.tipoOpRegion[reg] = {POSPAGO:0, RENOVACION:0};
        consolidado.tipoOpRegion[reg].POSPAGO += (d.tipoOpRegion[reg].POSPAGO||0);
        consolidado.tipoOpRegion[reg].RENOVACION += (d.tipoOpRegion[reg].RENOVACION||0);
      });
    }
    if(d.tipoOpTienda){
      Object.keys(d.tipoOpTienda).forEach(function(tie){
        if(!consolidado.tipoOpTienda[tie]) consolidado.tipoOpTienda[tie] = {POSPAGO:0, RENOVACION:0};
        consolidado.tipoOpTienda[tie].POSPAGO += (d.tipoOpTienda[tie].POSPAGO||0);
        consolidado.tipoOpTienda[tie].RENOVACION += (d.tipoOpTienda[tie].RENOVACION||0);
      });
    }
    
    // [v1.9.8] porDowHora (sigue como global del día)
    if(d.porHora){
      const partsF = fechaDoc.split('-');
      const dt = new Date(Number(partsF[0]), Number(partsF[1])-1, Number(partsF[2]));
      let dow = dt.getDay();
      dow = dow===0 ? 6 : dow-1;
      Object.keys(d.porHora).forEach(function(h){
        const hi = Number(h);
        if(isNaN(hi) || hi<0 || hi>23) return;
        consolidado.porDowHora[dow][hi] += (d.porHora[h]||0);
      });
    }
    // [v1.9.9] porTiendaHora — agrupar acumulado por tienda
    if(d.porTiendaHora){
      Object.keys(d.porTiendaHora).forEach(function(kTie){
        const horas = d.porTiendaHora[kTie] || {};
        if(!consolidado.porTiendaHora[kTie]) consolidado.porTiendaHora[kTie] = {};
        Object.keys(horas).forEach(function(h){
          const hi = Number(h);
          if(isNaN(hi) || hi<0 || hi>23) return;
          consolidado.porTiendaHora[kTie][hi] = (consolidado.porTiendaHora[kTie][hi]||0) + (horas[h]||0);
        });
      });
    }
    ['region','tienda','asesor','equipo','plan'].forEach(function(field){
      const fdata=d[field]||{};
      Object.keys(fdata).forEach(function(key){
        consolidado[field][key]=(consolidado[field][key]||0)+(fdata[key]||0);
      });
    });
    // [v1.9.21] Features por tienda (planos: tienda → count)
    ['portabilidadTienda','seguroTienda','controlTienda','accesoriosTienda','servicioTienda'].forEach(function(field){
      const fdata=d[field]||{};
      Object.keys(fdata).forEach(function(key){
        consolidado[field][key]=(consolidado[field][key]||0)+(fdata[key]||0);
      });
    });
    // [v1.9.21] Top accesorios (sku → count)
    if(d.accesoriosTop){
      Object.keys(d.accesoriosTop).forEach(function(sku){
        consolidado.accesoriosTop[sku] = (consolidado.accesoriosTop[sku]||0) + (d.accesoriosTop[sku]||0);
      });
    }
    // Anidados (tiendaRegion, asesorTienda, equipoTienda, planTienda)
    // [v1.9.21] + accesoriosTopTienda
    ['tiendaRegion','asesorTienda','equipoTienda','planTienda','accesoriosTopTienda'].forEach(function(field){
      const fdata=d[field]||{};
      Object.keys(fdata).forEach(function(outer){
        consolidado[field][outer]=consolidado[field][outer]||{};
        Object.keys(fdata[outer]||{}).forEach(function(inner){
          consolidado[field][outer][inner]=
            (consolidado[field][outer][inner]||0)+(fdata[outer][inner]||0);
        });
      });
    });
    // Meta (último valor visto gana, son datos descriptivos)
    // [v1.9.21] + accesoriosMeta
    ['asesorMeta','equipoMeta','accesoriosMeta'].forEach(function(field){
      const fdata=d[field]||{};
      Object.keys(fdata).forEach(function(key){
        consolidado[field][key]={...(consolidado[field][key]||{}), ...(fdata[key]||{})};
      });
    });
  });
  return consolidado;
}

// Aplica filtros (región y/o tienda) al consolidado y devuelve top-N de cada dimensión.
function filtrarYAgregar(c, opts){
  const filterRegion=opts.region && opts.region!=='TODAS' ? opts.region : null;
  const filterTienda=opts.tienda || null;
  // [v1.73.37] Una lista (aunque venga vacía) = vista de regional/gerente: solo sus
  // tiendas. Antes una lista vacía caía al caso "sin filtro" y mostraba el país.
  const filterTiendasAsig=Array.isArray(opts.tiendasAsignadas) ? opts.tiendasAsignadas : null;
  // [v1.10.9] Lista adicional de tiendas a mostrar como "sin actividad" en Top tiendas.
  // Para directores se llena con todas las tiendas del territorio (derivadas de
  // asesoresTerritorio). Antes solo los regionales/gerentes veían tiendas
  // inactivas porque solo ellos tenían tiendasAsignadas en su perfil.
  const tiendasInactivasIncluir = opts.tiendasInactivasParaIncluir && opts.tiendasInactivasParaIncluir.length
    ? opts.tiendasInactivasParaIncluir : null;
  const k=function(s){return String(s||'').replace(/[\/\.\[\]\$#\*~`]/g,'_').replace(/\s+/g,'_');};

  let total=0;
  const tiendas={};
  const asesores={};
  const asesoresActivos=new Set();
  const equipos={};
  const planes={};
  const regiones={};
  // [fix regiones duplicadas] Fusiona ROMANO→ARÁBIGO al pintar (por si una sesión vieja
  // aún manda cotizaciones en romano o por datos heredados) y oculta cubetas que no son
  // región real (TODAS, _SIN_REGION).
  const _REGION_NORM={NORTE_I:'NORTE_1',NORTE_II:'NORTE_2',CENTRO_I:'CENTRO_1',CENTRO_II:'CENTRO_2',NOROESTE_I:'NOROESTE_1',NOROESTE_II:'NOROESTE_1',SUR:'SUR_PENINSULA'};
  const _REGION_OCULTAR={TODAS:1,_SIN_REGION:1};
  const _normRegKey=function(kk){return _REGION_NORM[kk]||kk;};
  const _REGION_LEGACY={};Object.keys(_REGION_NORM).forEach(function(r){var a=_REGION_NORM[r];(_REGION_LEGACY[a]=_REGION_LEGACY[a]||[]).push(r);});
  // [v1.9.9] Heatmap filtrado por territorio
  const porHoraFiltrado={};
  for(let h=0; h<24; h++) porHoraFiltrado[h]=0;

  // [v1.8.6] Helper: agrega contadores de equipo/plan de una lista de tiendas (en formato sanitizado k)
  const sumarEquiposPlanesPorTiendas = function(setTiendasK){
    const eqByTie = c.equipoTienda || {};
    const plByTie = c.planTienda || {};
    setTiendasK.forEach(function(kTie){
      const eqs = eqByTie[kTie] || {};
      Object.keys(eqs).forEach(function(kEq){ equipos[kEq]=(equipos[kEq]||0)+eqs[kEq]; });
      const pls = plByTie[kTie] || {};
      Object.keys(pls).forEach(function(kPl){ planes[kPl]=(planes[kPl]||0)+pls[kPl]; });
    });
  };
  // [v1.9.9] Helper: suma porHora de un conjunto de tiendas
  const sumarHorasPorTiendas = function(setTiendasK){
    const tieHora = c.porTiendaHora || {};
    setTiendasK.forEach(function(kTie){
      const hs = tieHora[kTie] || {};
      Object.keys(hs).forEach(function(h){
        const hi = Number(h);
        if(isNaN(hi) || hi<0 || hi>23) return;
        porHoraFiltrado[hi] = (porHoraFiltrado[hi]||0) + (hs[h]||0);
      });
    });
  };
  // Helper: tiendas que pertenecen a una región (de tiendaRegion)
  const tiendasDeRegion = function(kReg){
    return Object.keys((c.tiendaRegion||{})[kReg]||{});
  };

  // [v1.73.37] Regional/gerente: cada tienda de su lista con TODAS las llaves con
  // que quedaron contadas sus cotizaciones (la misma tienda escrita distinto), y
  // sin contar dos veces una tienda repetida en la lista.
  const gruposTienda = filterTiendasAsig ? _tiendasEnConteo(filterTiendasAsig, [
    c.tienda, c.asesorTienda, c.equipoTienda, c.planTienda, c.porTiendaHora, c.portabilidadTienda, c.seguroTienda,
    c.controlTienda, c.accesoriosTienda, c.accesoriosTopTienda, c.tipoOpTienda, c.servicioTienda]) : null;
  const grupoDetalle = (gruposTienda && filterTienda) ? (gruposTienda.find(function(g){
    return g.n === _claveTiendaConteo(filterTienda);
  }) || null) : null;
  const sumarAsesoresDe = function(claves){
    claves.forEach(function(kTie){
      const as=(c.asesorTienda||{})[kTie]||{};
      Object.keys(as).forEach(function(a){
        asesores[a]=(asesores[a]||0)+as[a];
        if(as[a]>0)asesoresActivos.add(a);
      });
    });
  };

  if(filterTiendasAsig){
    // ── Caso REGIONAL: filtrar por lista de tiendas asignadas ──────────
    // Sin drill-down de tienda: muestra todas sus tiendas. Si tiene drill-down
    // a una tienda específica, restringe más.
    const setTiendasK = new Set();
    gruposTienda.forEach(function(g){ g.claves.forEach(function(r){ setTiendasK.add(r); }); });
    if(filterTienda){
      // Drill-down a una tienda concreta dentro de sus asignadas
      const kTie=k(filterTienda);
      if(grupoDetalle){
        sumarAsesoresDe(grupoDetalle.claves);
        Object.keys(asesores).forEach(function(a){ total+=asesores[a]; });
        tiendas[kTie]=total;
        // [v1.8.6] Equipos y planes SOLO de esa tienda
        sumarEquiposPlanesPorTiendas(new Set(grupoDetalle.claves));
        sumarHorasPorTiendas(new Set(grupoDetalle.claves)); // [v1.9.9]
      }
    } else {
      // Todas las tiendas asignadas
      gruposTienda.forEach(function(g){
        let cnt=0;
        g.claves.forEach(function(r){ cnt+=(c.tienda||{})[r]||0; });
        if(cnt>0){
          tiendas[g.k]=cnt;
          total+=cnt;
        }
        // Sumar asesores de esa tienda
        sumarAsesoresDe(g.claves);
      });
      // [v1.8.6] Equipos y planes filtrados a las tiendas asignadas
      sumarEquiposPlanesPorTiendas(setTiendasK);
      sumarHorasPorTiendas(setTiendasK); // [v1.9.9]
    }
  } else if(!filterRegion && !filterTienda){
    // Sin filtro: usar contadores ya agregados (todas las regiones, tiendas y asesores).
    total=c.total||0;
    Object.keys(c.region||{}).forEach(function(kk){var nk=_normRegKey(kk);if(_REGION_OCULTAR[nk])return;regiones[nk]=(regiones[nk]||0)+(c.region[kk]||0);});
    Object.assign(tiendas, c.tienda||{});
    Object.assign(asesores, c.asesor||{});
    Object.assign(equipos, c.equipo||{});
    Object.assign(planes, c.plan||{});
    Object.keys(c.asesor||{}).forEach(function(a){if(c.asesor[a]>0)asesoresActivos.add(a);});
    // [v1.9.9] Sin filtro: sumar todas las tiendas que tengan registros de hora
    sumarHorasPorTiendas(new Set(Object.keys(c.porTiendaHora||{})));
  } else {
    // Con filtro de región y/o tienda (NO regional)
    const kReg=filterRegion ? k(filterRegion) : null;
    const kTie=filterTienda ? k(filterTienda) : null;

    if(filterRegion && !filterTienda){
      const _kRegs=[kReg].concat(_REGION_LEGACY[kReg]||[]);
      const ts={};
      _kRegs.forEach(function(rk){var sub=(c.tiendaRegion||{})[rk]||{};Object.keys(sub).forEach(function(t){ts[t]=(ts[t]||0)+sub[t];});});
      Object.assign(tiendas, ts);
      Object.values(ts).forEach(function(n){total+=n;});
      Object.keys(c.asesor||{}).forEach(function(a){
        const meta=(c.asesorMeta||{})[a]||{};
        if(_kRegs.indexOf(k(meta.region||''))>=0){
          asesores[a]=c.asesor[a];
          if(c.asesor[a]>0)asesoresActivos.add(a);
        }
      });
      regiones[kReg]=total;
      // [v1.8.6] Equipos y planes filtrados a las tiendas de esa región
      const _tiendasReg = new Set(tiendasDeRegion(kReg));
      sumarEquiposPlanesPorTiendas(_tiendasReg);
      sumarHorasPorTiendas(_tiendasReg); // [v1.9.9]
    } else if(filterTienda){
      const as=(c.asesorTienda||{})[kTie]||{};
      Object.assign(asesores, as);
      Object.values(as).forEach(function(n){total+=n;});
      Object.keys(as).forEach(function(a){if(as[a]>0)asesoresActivos.add(a);});
      tiendas[kTie]=total;
      if(filterRegion) regiones[kReg]=total;
      // [v1.8.6] Equipos y planes SOLO de esa tienda
      sumarEquiposPlanesPorTiendas(new Set([kTie]));
      sumarHorasPorTiendas(new Set([kTie])); // [v1.9.9]
    }
  }

  const topN=function(obj, n){
    const sorted = Object.entries(obj)
      .filter(function(e){return e[1]>0;})
      .sort(function(a,b){return b[1]-a[1];});
    return n === null ? sorted : sorted.slice(0,n);
  };
  
  // [v1.9.21] Calcular contadores de features SEGÚN TERRITORIO filtrado
  // Determinamos qué set de tiendas aplica para esta vista:
  //   - filterTienda: solo esa tienda
  //   - filterTiendasAsig: las tiendas del regional/gerente
  //   - filterRegion: tiendas que pertenecen a esa región (de tiendaRegion)
  //   - sin filtro: todas (consolidado global)
  let featuresStats = {
    conPortabilidad: 0, conSeguro: 0, conControl: 0, conAccesorios: 0,
    topAccesorios: [], accesoriosMeta: {},
    // [v1.10.25] Tipo de operación según territorio
    tipoPospago: 0, tipoRenovacion: 0,
    // [v1.73.33] Cotizaciones de servicio según territorio
    servicio: 0
  };
  let tiendasSetFeatures = null;
  if(gruposTienda){
    // [v1.73.37] Regional/gerente: las mismas llaves que el total de arriba.
    tiendasSetFeatures = [];
    (filterTienda ? (grupoDetalle ? [grupoDetalle] : []) : gruposTienda).forEach(function(g){
      g.claves.forEach(function(r){ tiendasSetFeatures.push(r); });
    });
  } else if(filterTienda){
    tiendasSetFeatures = [k(filterTienda)];
  } else if(filterTiendasAsig){
    if(filterTienda){
      tiendasSetFeatures = [k(filterTienda)];
    } else {
      tiendasSetFeatures = filterTiendasAsig.map(k);
    }
  } else if(filterRegion){
    // Tiendas que pertenecen a la región
    const kReg = k(filterRegion);
    tiendasSetFeatures = Object.keys((c.tiendaRegion||{})[kReg] || {});
  } else {
    // Sin filtro: global
    tiendasSetFeatures = null;
  }
  
  if(tiendasSetFeatures === null){
    // Global: usar los contadores raíz
    featuresStats.conPortabilidad = c.conPortabilidad || 0;
    featuresStats.conSeguro = c.conSeguro || 0;
    featuresStats.conControl = c.conControl || 0;
    featuresStats.conAccesorios = c.conAccesorios || 0;
    // [v1.10.25] Tipo de operación global
    featuresStats.tipoPospago = c.tipoPospago || 0;
    featuresStats.tipoRenovacion = c.tipoRenovacion || 0;
    featuresStats.servicio = c.servicio || 0;   // [v1.73.33]
    // Accesorios top global
    const accAcum = {};
    Object.keys(c.accesoriosTop||{}).forEach(function(sku){
      accAcum[sku] = (accAcum[sku]||0) + (c.accesoriosTop[sku]||0);
    });
    featuresStats.topAccesorios = topN(accAcum, 5);
    featuresStats.accesoriosMeta = c.accesoriosMeta || {};
  } else {
    // Sumar contadores por tienda
    const portTie = c.portabilidadTienda || {};
    const segTie = c.seguroTienda || {};
    const ctrlTie = c.controlTienda || {};
    const accTie = c.accesoriosTienda || {};
    const accTopTie = c.accesoriosTopTienda || {};
    const tipoTie = c.tipoOpTienda || {}; // [v1.10.25]
    const svTie = c.servicioTienda || {}; // [v1.73.33]
    const accAcum = {};
    tiendasSetFeatures.forEach(function(kTie){
      featuresStats.servicio += (svTie[kTie]||0);
      featuresStats.conPortabilidad += (portTie[kTie]||0);
      featuresStats.conSeguro += (segTie[kTie]||0);
      featuresStats.conControl += (ctrlTie[kTie]||0);
      featuresStats.conAccesorios += (accTie[kTie]||0);
      // [v1.10.25] Tipo de operación por tienda
      if(tipoTie[kTie]){
        featuresStats.tipoPospago += (tipoTie[kTie].POSPAGO||0);
        featuresStats.tipoRenovacion += (tipoTie[kTie].RENOVACION||0);
      }
      const accs = accTopTie[kTie] || {};
      Object.keys(accs).forEach(function(sku){
        accAcum[sku] = (accAcum[sku]||0) + (accs[sku]||0);
      });
    });
    featuresStats.topAccesorios = topN(accAcum, 5);
    featuresStats.accesoriosMeta = c.accesoriosMeta || {};
  }

  return {
    total: total,
    asesoresActivos: asesoresActivos.size,
    topRegiones: topN(regiones, 10),
    // [v1.9.10] Sin límite para tiendas y asesores: cada rol ve TODO su territorio.
    // [v1.9.14.1] Si el usuario tiene tiendasAsignadas (regional/gerente), incluir
    // también las que tienen 0 cotizaciones para que el regional vea la lista
    // completa de SUS tiendas, no solo las activas.
    topTiendas: (function(){
      const t = topN(tiendas, null);
      // [v1.10.9] Determinar qué lista de tiendas usar para agregar inactivas:
      //   • Regional/gerente → filterTiendasAsig (de su perfil)
      //   • Director → tiendasInactivasIncluir (derivadas de asesoresTerritorio)
      const tiendasParaCompletar = filterTiendasAsig || tiendasInactivasIncluir;
      if(!tiendasParaCompletar) return t;
      // Agregar tiendas asignadas que no aparecen en el resumen (= 0 cotizaciones)
      // [v1.73.37] "Aparece" se compara por tienda, no por cómo viene escrita: si no,
      // la tienda con actividad salía además como fila "sin actividad".
      const presentes = new Set(t.map(function(e){return _claveTiendaConteo(e[0]);}));
      const sanitize = function(s){
        return String(s||'').replace(/[\/\.\[\]\$#\*~`]/g,'_').replace(/\s+/g,'_');
      };
      tiendasParaCompletar.forEach(function(tnda){
        const kt = sanitize(tnda), n = _claveTiendaConteo(tnda);
        if(n && !presentes.has(n)){
          t.push([kt, 0]);
          presentes.add(n);
        }
      });
      return t;
    })(),
    topAsesores: topN(asesores, null),
    topEquipos: topN(equipos, 5),
    topPlanes: topN(planes, 5),
    asesorMeta: c.asesorMeta||{},
    equipoMeta: c.equipoMeta||{},
    // [v1.9.9] Heatmap filtrado por territorio
    porHoraFiltrado: porHoraFiltrado,
    // [v1.9.21] Features (portabilidad, seguro, control, accesorios) según territorio
    features: featuresStats
  };
}

// Cache simple en memoria para evitar releer Firestore si abre/cierra el dashboard.
// [v1.9.13 fix 2] Cada entrada tiene TTL de 60s: si pasó más tiempo, releemos.
// Esto evita que el usuario vea datos viejos si dejó la app abierta mucho tiempo.
const dashCache={};
const DASH_CACHE_TTL_MS = 60 * 1000;

async function obtenerDashboard(periodo, region, tienda, tiendasAsignadas){
  const rango=getDateRange(periodo);
  const key=rango.dias.join(',');
  let entry=dashCache[key];
  const now = Date.now();
  let c;
  if(entry && (now - entry.ts) < DASH_CACHE_TTL_MS){
    c = entry.data;
  } else {
    c = await leerResumenes(rango.dias);
    dashCache[key] = {data: c, ts: now};
  }
  
  // [v1.9.24] Leer asesores del territorio (para mostrar SIN ACTIVIDAD)
  // Solo para regional/director — gerentes ven solo SU tienda y ya hay
  // info de asesores de tiendas en el resumen.
  // [v1.10.7 BUG FIX] Antes, los directores no veían asesores inactivos por 2 bugs:
  //   1) director_nacional sin filtro de región caía fuera de los if/else → []
  //   2) los nombres de tienda en c.tiendaRegion están SANITIZADOS, pero la BD
  //      tiene los nombres originales → el query 'tienda in [...]' devolvía 0.
  // AHORA: para directores consultamos por REGIÓN (no por tienda), y para
  // director_nacional sin filtro consultamos TODOS los asesores.
  // [v1.10.9] Movido ANTES de filtrarYAgregar para poder derivar tiendas únicas
  // del territorio (necesarias para mostrar TIENDAS sin actividad a directores).
  let asesoresTerritorio = null;
  const rolActual = (asesorData && asesorData.rol ? asesorData.rol : 'asesor').toLowerCase();
  if(rolActual === 'regional' || rolActual === 'director' || rolActual === 'director_nacional'){
    try{
      if(tienda){
        // Drill-down a una tienda específica (cualquier rol)
        asesoresTerritorio = await leerAsesoresDeTerritorio({tiendas: [tienda]});
      } else if(tiendasAsignadas && tiendasAsignadas.length && (rolActual === 'regional' || dashState.regionalFiltro)){
        // [v1.72.6] Tambien director/DN cuando entran al detalle de un regional:
        // mismos asesores que ve ese regional, no los de toda la region.
        // Regional: por lista de tiendas asignadas
        asesoresTerritorio = await leerAsesoresDeTerritorio({tiendas: tiendasAsignadas});
      } else if(rolActual === 'director' || rolActual === 'director_nacional'){
        // Director: usar región (no tienda) porque las tiendas vienen sanitizadas
        // en c.tiendaRegion y no matchean con la BD.
        if(region){
          asesoresTerritorio = await leerAsesoresDeTerritorio({region: region});
        } else if(rolActual === 'director' && asesorData && asesorData.region){
          asesoresTerritorio = await leerAsesoresDeTerritorio({region: asesorData.region});
        } else if(rolActual === 'director_nacional'){
          asesoresTerritorio = await leerAsesoresDeTerritorio({all: true});
        }
      }
    }catch(e){
      console.warn('[Dashboard] error leyendo asesores territorio:', e);
    }
  }
  
  // [v1.10.9] Para director: derivar las tiendas únicas del territorio a partir
  // de asesoresTerritorio para que aparezcan como "sin actividad" en Top Tiendas.
  // Para regional el flujo viejo sigue funcionando (usa tiendasAsignadas del perfil).
  let tiendasInactivasParaIncluir = null;
  if((rolActual === 'director' || rolActual === 'director_nacional') && asesoresTerritorio && asesoresTerritorio.length){
    const setTiendas = new Set();
    asesoresTerritorio.forEach(function(emp){
      const t = (emp.tienda || '').trim();
      if(t) setTiendas.add(t);
    });
    tiendasInactivasParaIncluir = Array.from(setTiendas);
  }
  
  const stats=filtrarYAgregar(c, {
    region:region,
    tienda:tienda,
    tiendasAsignadas:tiendasAsignadas,
    tiendasInactivasParaIncluir: tiendasInactivasParaIncluir
  });
  
  // [v1.9.18] Leer CRM stats solo para regional/director
  // [v1.9.20] Director filtra por región; regional por tiendas asignadas
  // [v1.9.26] Feature flag: si no tiene acceso al CRM, saltar la lectura
  let crmStats = null;
  const rol = (asesorData && asesorData.rol ? asesorData.rol : 'asesor').toLowerCase();
  const _crmAccess = (typeof hasCRMAccess === 'function') ? hasCRMAccess() : true;
  if(_crmAccess && (rol === 'regional' || rol === 'director')){
    let filtroCRM = null;
    if(rol === 'regional'){
      const tiendasParaCRM = tiendasAsignadas || asesorData.tiendasAsignadas || [];
      if(tiendasParaCRM.length > 0) filtroCRM = {tiendas: tiendasParaCRM};
    } else if(rol === 'director'){
      // Director cubre TODA su región. La región puede venir del perfil o
      // del filtro activo (si el director eligió ver otra región).
      const miRegion = (typeof dashState !== 'undefined' && dashState.regionFiltro)
        ? dashState.regionFiltro
        : (asesorData.region || null);
      if(miRegion) filtroCRM = {region: miRegion};
    }
    if(filtroCRM){
      try{
        crmStats = await leerCRMStatsPorPeriodo(periodo, filtroCRM);
      }catch(e){
        console.warn('[Dashboard CRM] error leyendo:', e);
      }
    }
  }
  
  return {periodo:periodo, rango:rango, stats:stats, porDia:c.porDia||{}, porDowHora:c.porDowHora||{}, crmStats:crmStats, asesoresTerritorio: asesoresTerritorio};
}

// [v1.9.5] Cache de regionales (61 docs estáticos)
let regionalesCache=null;
async function leerRegionales(){
  if(regionalesCache) return regionalesCache;
  await loadFirebase();
  try{
    const snap = await firestoreFns.getDocs(
      firestoreFns.query(
        firestoreFns.collection(firestoreDB, 'empleados'),
        firestoreFns.where('rol', '==', 'regional')
      )
    );
    const list = [];
    snap.forEach(function(doc){
      const d = doc.data() || {};
      list.push({
        attuid: doc.id,
        nombre: d.name || d.nombre || doc.id,
        region: d.region || '',
        tiendas: Array.isArray(d.tiendasAsignadas) ? d.tiendasAsignadas : []
      });
    });
    regionalesCache = list;
    return list;
  }catch(e){
    console.warn('[Dashboard] No se pudo leer regionales:', e.message);
    return [];
  }
}

// [v1.9.24] Cache de asesores por territorio (regional / director).
// Se cachea por sesión: si cambias de filtro, se relee. Clave = sanitización de las tiendas.
let asesoresTerritorioCache = {};
// [v1.10.7] Aceptar criterio flexible:
//   • {tiendas: [...]}  → where('tienda','in',...) — para regional/drill-down
//   • {region: 'BAJIO'} → where('region','==',...) — para director
//   • {all: true}       → todos los asesores — para director_nacional
async function leerAsesoresDeTerritorio(criterio){
  if(!criterio) return [];
  
  // Compatibilidad hacia atrás: si llega un array, asumimos que son tiendas
  if(Array.isArray(criterio)){
    criterio = {tiendas: criterio};
  }
  
  // Construir cache key estable
  let key;
  if(criterio.all){
    key = '__ALL__';
  } else if(criterio.region){
    key = 'REGION::' + String(criterio.region).trim().toUpperCase();
  } else if(criterio.tiendas && criterio.tiendas.length){
    key = 'TIENDAS::' + criterio.tiendas.slice().sort().join('|');
  } else {
    return [];
  }
  if(asesoresTerritorioCache[key]) return asesoresTerritorioCache[key];
  
  await loadFirebase();
  try{
    const list = [];
    const pushSnap = function(snap){
      snap.forEach(function(doc){
        const d = doc.data() || {};
        // Evitar duplicados por seguridad
        if(list.some(function(x){return x.attuid === doc.id;})) return;
        list.push({
          attuid: doc.id,
          nombre: d.name || d.nombre || doc.id,
          tienda: d.tienda || '',
          region: d.region || ''
        });
      });
    };
    
    if(criterio.all){
      // Director nacional: todos los asesores del país
      const snap = await firestoreFns.getDocs(
        firestoreFns.query(
          firestoreFns.collection(firestoreDB, 'empleados'),
          firestoreFns.where('rol', '==', 'asesor')
        )
      );
      pushSnap(snap);
    } else if(criterio.region){
      // Director: por región (campo no sanitizado en BD)
      const snap = await firestoreFns.getDocs(
        firestoreFns.query(
          firestoreFns.collection(firestoreDB, 'empleados'),
          firestoreFns.where('rol', '==', 'asesor'),
          firestoreFns.where('region', '==', criterio.region)
        )
      );
      pushSnap(snap);
    } else if(criterio.tiendas && criterio.tiendas.length){
      // Regional / drill-down: por lista de tiendas
      // Firestore 'in' admite máximo 30 valores. Si hay más, chunkear.
      const chunks = [];
      for(let i=0; i<criterio.tiendas.length; i+=30){
        chunks.push(criterio.tiendas.slice(i, i+30));
      }
      for(const chunk of chunks){
        const snap = await firestoreFns.getDocs(
          firestoreFns.query(
            firestoreFns.collection(firestoreDB, 'empleados'),
            firestoreFns.where('rol', '==', 'asesor'),
            firestoreFns.where('tienda', 'in', chunk)
          )
        );
        pushSnap(snap);
      }
    }
    
    asesoresTerritorioCache[key] = list;
    return list;
  }catch(e){
    console.warn('[Dashboard] No se pudo leer asesores:', e.message);
    return [];
  }
}

// [v1.9.5] Calcular actividad de cada regional según las cotizaciones
// de sus tiendas asignadas. Si el regional no aparece en /resumenes/ con
// sus tiendas, está inactivo. Filtra por región si filterRegion está set.
function calcularActividadRegionales(regionales, consolidado, filterRegion){
  if(!regionales || !regionales.length) return [];
  const k = function(s){
    return String(s||'').replace(/[\/\.\[\]\$#\*~`]/g,'_').replace(/\s+/g,'_');
  };
  const tiendaCounts = consolidado.tienda || {};
  const result = [];
  regionales.forEach(function(r){
    // Filtrar por región si aplica
    if(filterRegion && k(r.region) !== k(filterRegion)) return;
    // Sumar cotizaciones de sus tiendas asignadas
    // [v1.73.37] Igual que en el dashboard del propio regional (_tiendasEnConteo).
    let total = 0;
    _tiendasEnConteo(r.tiendas||[], [tiendaCounts]).forEach(function(g){
      g.claves.forEach(function(x){ total += (tiendaCounts[x] || 0); });
    });
    result.push({
      attuid: r.attuid,
      nombre: r.nombre,
      region: r.region,
      tiendasCount: (r.tiendas||[]).length,
      tiendas: (r.tiendas||[]).slice(),   // [v1.72.6] para el detalle por regional
      cotizaciones: total,
      activo: total > 0
    });
  });
  // Ordenar: activos primero (por cotizaciones desc), inactivos al final
  result.sort(function(a, b){
    if(a.activo !== b.activo) return a.activo ? -1 : 1;
    return b.cotizaciones - a.cotizaciones;
  });
  return result;
}

function invalidarDashCache(){
  Object.keys(dashCache).forEach(function(k){delete dashCache[k];});
}

// ── DASHBOARD UI ───────────────────────────────────────────────────────────
let dashState={
  periodo: 'semana',
  regionFiltro: null, // null = todas
  tiendaFiltro: null,
  tiendasAsignadasFiltro: null, // lista de tiendas si es regional
  // [v1.72.6] Detalle por regional para director / DN: {attuid, nombre, tiendas}.
  // Mientras esta activo, tiendasAsignadasFiltro trae SUS tiendas y el dashboard
  // muestra exactamente la vista que ve ese regional.
  regionalFiltro: null,
  cached: null,
  // [v1.9.10] Flags para expandir/colapsar Top tiendas y asesores
  topTiendasExpanded: false,
  topAsesoresExpanded: false
};

function escapeHtml(s){
  return String(s||'').replace(/[&<>"']/g, function(c){
    return {'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c];
  });
}

// Decide qué se ve en la tarjeta del home según el rol del usuario
// [v1.64] REFRESCO DE LOS CONTADORES DEL HOME.
// Antes solo se calculaban al iniciar sesion. Si el asesor cotizaba y volvia al
// home, el numero seguia en lo de hace rato; y si dejaba la app abierta toda la
// noche, "hoy" apuntaba al dia anterior. Habia que recargar a mano.
// Ahora se refrescan al ENTRAR al home y al REGRESAR a la app, con un freno de
// 20 s para que rebotar entre pantallas no dispare una lectura cada vez.
var _homeUltimoRefresco = 0;
function refrescarContadoresHome(forzar){
  try{
    if(!asesorData) return;
    var ahora = Date.now();
    if(!forzar && (ahora - _homeUltimoRefresco) < 20000) return;
    _homeUltimoRefresco = ahora;
    if(typeof updateDashHomeCard === 'function') updateDashHomeCard();
    if(typeof preRefrescarTarjeta === 'function') preRefrescarTarjeta();
  }catch(e){ console.warn('[home] refresco', e && e.message); }
}
window.refrescarContadoresHome = refrescarContadoresHome;

function updateDashHomeCard(){
  const card=document.getElementById('dash-home-card');
  if(!card) return;
  if(!asesorData || !asesorData.attuid){card.style.display='none'; return;}
  card.style.display='flex';
  const rol=(asesorData.rol||'asesor').toLowerCase();
  const t=document.getElementById('dash-card-title');
  const s=document.getElementById('dash-card-sub');
  // [v1.10.39] El home nuevo usa tarjetas compactas: 't' es solo el nombre
  // corto y 's' (subtítulo) ya no existe. Las asignaciones a 's' van con
  // guarda para no romper si el elemento no está.
  // [v1.10.40] El nombre de la herramienta es SIEMPRE "Actividad" — corto,
  // cabe en la tarjeta compacta. El detalle por rol se ve dentro del dashboard.
  const setT=function(v){ if(t) t.textContent=v; };
  const setS=function(v){ if(s) s.textContent=v; };
  setT('Actividad');
  if(rol==='regional' || rol==='director' || rol==='director_nacional'){
    setS(rol==='director_nacional'?'Cotizaciones del país':(rol==='director'?'Cotizaciones de tu región':'Cotizaciones de tus tiendas'));
  } else if(rol==='gerente'){
    setS('Cotizaciones de tu tienda');
  } else {
    setS('Tu rendimiento esta semana');
  }
  // [v1.9.13 fix 4] Actualizar badge de pendientes
  if(typeof updatePendientesBadge === 'function') updatePendientesBadge();
  // [v1.9.15] Actualizar card y badge de CRM
  if(typeof updateCRMHomeBadge === 'function') updateCRMHomeBadge();
}

// Lista de regiones únicas, ya conocida por el catálogo de empleados
// [v1.39] CENTRO 1 y CENTRO 2 se fusionaron en una sola direccion: CENTRO,
// a cargo de ARIVAS (Arnold Rivas). Quedan 7 regiones.
const REGIONES_MX=['BAJIO','CENTRO','NOROESTE 1','NORTE 1','NORTE 2','PACIFICO','SUR PENINSULA'];
// Mientras queden documentos en /empleados con la region vieja, se resuelven
// aqui. NO se borra este mapa al terminar la migracion: si alguien captura
// "CENTRO 1" a mano o llega un archivo viejo, sigue cayendo donde debe.
const REGION_ALIAS={'CENTRO 1':'CENTRO','CENTRO 2':'CENTRO'};
function regionCanon(r){
  var x=String(r||'').trim().toUpperCase();
  return REGION_ALIAS[x] || x;
}
window.regionCanon = regionCanon;

function poblarRegionSelect(lista){
  const sel=document.getElementById('dash-region');
  if(!sel) return;
  if(Array.isArray(lista) && lista.length){
    // Lista especifica (director multi-region): SOLO esas regiones, sin "Todas" ni duplicados.
    const uniq=[]; lista.map(String).forEach(function(r){ if(r && uniq.indexOf(r)<0) uniq.push(r); });
    sel.innerHTML='';
    uniq.forEach(function(r){ const opt=document.createElement('option'); opt.value=r; opt.textContent=r; sel.appendChild(opt); });
    return;
  }
  // Por defecto: conservar "Todas" (opcion 0) + todas las regiones.
  while(sel.options.length>1) sel.remove(1);
  REGIONES_MX.forEach(function(r){
    const opt=document.createElement('option');
    opt.value=r; opt.textContent=r;
    sel.appendChild(opt);
  });
}

// [v1.9.3] Toggle del panel de filtros del dashboard (botón flecha)
function toggleDashControls(){
  const ctrl = document.getElementById('dash-controls');
  const btn = document.getElementById('dash-controls-toggle');
  if(!ctrl) return;
  ctrl.classList.toggle('collapsed');
  if(btn){
    btn.title = ctrl.classList.contains('collapsed') ? 'Mostrar filtros' : 'Ocultar filtros';
  }
}

function openDashboard(){
  if(!asesorData || !asesorData.attuid) return;
  // [v1.8.5] Refresh silencioso de tiendasAsignadas, rol y region desde Firestore.
  // Esto resuelve que un admin cambie en Firestore las tiendas o el rol de un
  // empleado y el cliente quede con datos viejos en localStorage hasta logout.
  (typeof revalidarAccesoSesion==='function' ? revalidarAccesoSesion() : Promise.resolve()).finally(function(){
    if(asesorData) abrirDashboardConSesionActual();
  });
}

// [v1.8.5] Lee la versión más reciente del doc en /empleados/{attuid} y
// actualiza asesorData + localStorage si hay cambios. Silencioso: si falla,
// continúa con los datos locales.
async function refrescarSesionDesdeFirestore(){
  if(!asesorData || !asesorData.attuid) return;
  if(!window.firebase || !firebase.firestore) return;
  try{
    const snap = await firebase.firestore().collection('empleados').doc(asesorData.attuid).get();
    if(!snap.exists){
      console.warn('[Sesión] doc no existe en Firestore para', asesorData.attuid);
      return;
    }
    const fresh = snap.data() || {};
    const cambios = [];
    const nuevaRol = (fresh.rol||'asesor').toLowerCase();
    const nuevasTiendas = Array.isArray(fresh.tiendasAsignadas) ? fresh.tiendasAsignadas : [];
    const nuevaRegion = fresh.region || '';
    const nuevaTienda = fresh.tienda || '';
    if(nuevaRol !== (asesorData.rol||'').toLowerCase()){
      cambios.push('rol: '+(asesorData.rol||'')+' → '+nuevaRol);
      asesorData.rol = nuevaRol;
    }
    if(JSON.stringify(nuevasTiendas) !== JSON.stringify(asesorData.tiendasAsignadas||[])){
      cambios.push('tiendasAsignadas ('+nuevasTiendas.length+' tiendas)');
      asesorData.tiendasAsignadas = nuevasTiendas;
    }
    if(nuevaRegion !== (asesorData.region||'')){
      cambios.push('region: '+(asesorData.region||'')+' → '+nuevaRegion);
      asesorData.region = nuevaRegion;
    }
    if(nuevaTienda !== (asesorData.tienda||'')){
      cambios.push('tienda: '+(asesorData.tienda||'')+' → '+nuevaTienda);
      asesorData.tienda = nuevaTienda;
      asesorData.sucursal = nuevaTienda;
    }
    if(cambios.length){
      console.log('[Sesión] refrescada desde Firestore:', cambios.join(', '));
      saveSesion(asesorData);
      updateAsesorChip();
    }
  }catch(e){
    console.warn('[Sesión] no se pudo refrescar:', e.message);
  }
}

function abrirDashboardConSesionActual(){
  const rol=(asesorData.rol||'asesor').toLowerCase();
  const ov=document.getElementById('dash-overlay');
  const regionRow=document.getElementById('dash-region-row');
  const regionSel=document.getElementById('dash-region');
  const title=document.getElementById('dash-screen-title');
  // [v1.9.11] Botón de descarga Excel — visible solo para roles de gestión
  const downloadBtn=document.getElementById('dash-download-btn');
  if(downloadBtn){
    const showDownload = (rol==='regional' || rol==='director' || rol==='director_nacional' || rol==='gerente');
    downloadBtn.style.display = showDownload ? '' : 'none';
  }
  // [v1.9.12.1] Botón campana de alertas — solo para regional/gerente (los demás no aplican)
  const bellBtn=document.getElementById('dash-bell-btn');
  if(bellBtn){
    const showBell = (rol==='regional' || rol==='gerente');
    bellBtn.style.display = showBell ? '' : 'none';
  }

  // Reset filtros
  dashState.regionFiltro=null;
  dashState.tiendaFiltro=null;
  // [v1.72.6] Que el detalle por regional no se quede pegado al reabrir. Regional
  // y gerente vuelven a poner sus tiendas abajo; director y DN quedan en null.
  dashState.regionalFiltro=null;
  dashState.tiendasAsignadasFiltro=null;

  if(rol==='director_nacional'){
    // Ve todo el país, selector de región editable
    title.textContent='Dashboard';   // [v1.73.33] el rol va en el subtítulo
    regionRow.style.display='flex';
    poblarRegionSelect();
    regionSel.value='TODAS';
    regionSel.disabled=false;
  } else if(rol==='director'){
    // [v1.11.35] El director puede consultar/comparar CUALQUIER region: el selector
    // lista TODAS (como el DN). Inicia en su region principal si tiene asignadas.
    const _regsDir=(typeof _misRegiones==='function')?_misRegiones():(asesorData.region?[asesorData.region]:[]);
    const _iniDir=_regsDir[0]||asesorData.region||'';
    title.textContent='Dashboard';   // [v1.73.33] el rol va en el subtítulo
    regionRow.style.display='flex';
    poblarRegionSelect();
    regionSel.disabled=false;
    if(_iniDir){ regionSel.value=_iniDir; dashState.regionFiltro=_iniDir; }
    else { regionSel.value='TODAS'; dashState.regionFiltro=null; }
  } else if(rol==='regional'){
    // Ve SOLO sus tiendas asignadas — selector de región oculto
    title.textContent='Dashboard';   // [v1.73.33] el rol va en el subtítulo
    regionRow.style.display='none';
    regionSel.disabled=true;
    // Filtro especial: lista de tiendas asignadas (no región)
    // [v1.73.37] La misma lista que el Home (_tiendasDelMando).
    dashState.tiendasAsignadasFiltro = _tiendasDelMando(asesorData) || [];
  } else if(rol==='gerente'){
    // [v1.9.7] Gerente de tienda — ve SOLO los ejecutivos de SU tienda
    title.textContent='Dashboard';   // [v1.73.33] el rol va en el subtítulo
    regionRow.style.display='none';
    regionSel.disabled=true;
    // Filtra a su única tienda usando la lista de tiendas asignadas (con 1 sola)
    // [v1.73.37] La misma lista que el Home (_tiendasDelMando): su tienda.
    dashState.tiendasAsignadasFiltro = _tiendasDelMando(asesorData) || [];
  } else {
    // Asesor: mini-dashboard personal
    title.textContent='Mi actividad';
    regionRow.style.display='none';
    dashState.tiendasAsignadasFiltro = null;
  }

  ov.classList.add('show');
  document.body.style.overflow='hidden';
  reloadDashboard();
}

function closeDashboard(){
  document.getElementById('dash-overlay').classList.remove('show');
  document.body.style.overflow='';
}

function onRegionChange(){
  const v=document.getElementById('dash-region').value;
  dashState.regionFiltro=(v==='TODAS'?null:v);
  dashState.tiendaFiltro=null;
  reloadDashboard();
}

function setFiltroRegion(region){
  if(dashState.regionalFiltro){ dashState.regionalFiltro=null; dashState.tiendasAsignadasFiltro=null; }
  dashState.regionFiltro=region;
  dashState.tiendaFiltro=null;
  const sel=document.getElementById('dash-region');
  if(sel) sel.value=region||'TODAS';
  reloadDashboard();
}

function setFiltroTienda(tienda){
  dashState.tiendaFiltro=tienda;
  reloadDashboard();
}

function limpiarFiltroTienda(){
  dashState.tiendaFiltro=null;
  reloadDashboard();
}

// [v1.72.6] DETALLE POR REGIONAL (director y DN). Aplica el mismo filtro por
// lista de tiendas que usa la vista del propio regional, asi que el detalle es
// identico a lo que el ve: sus tiendas, sus asesores y sus alertas.
function setFiltroRegional(attuid){
  const r = (dashState._regionales||[]).find(function(x){ return String(x.attuid)===String(attuid); });
  if(!r) return;
  if(!r.tiendas || !r.tiendas.length){
    if(typeof admToast==='function') admToast('Este regional no tiene tiendas asignadas.','err');
    return;
  }
  dashState.regionalFiltro = {attuid:r.attuid, nombre:r.nombre, tiendas:r.tiendas.slice()};
  dashState.tiendasAsignadasFiltro = r.tiendas.slice();
  dashState.tiendaFiltro = null;
  reloadDashboard();
}

function limpiarFiltroRegional(){
  dashState.regionalFiltro = null;
  dashState.tiendasAsignadasFiltro = null;   // director/DN no usan lista propia
  dashState.tiendaFiltro = null;
  reloadDashboard();
}

function limpiarFiltroRegion(){
  // [v1.72.6] El regional vive dentro de la region: quitar una quita el otro.
  if(dashState.regionalFiltro){ dashState.regionalFiltro=null; dashState.tiendasAsignadasFiltro=null; }
  dashState.regionFiltro=null;
  dashState.tiendaFiltro=null;
  const sel=document.getElementById('dash-region');
  if(sel) sel.value='TODAS';
  reloadDashboard();
}

// [v1.9.10] Toggle "Ver todas / Mostrar menos" para Top tiendas
function toggleTopTiendas(){
  dashState.topTiendasExpanded = !dashState.topTiendasExpanded;
  reloadDashboard();
}

// [v1.9.10] Toggle "Ver todos / Mostrar menos" para Top asesores
function toggleTopAsesores(){
  dashState.topAsesoresExpanded = !dashState.topAsesoresExpanded;
  reloadDashboard();
}

// [v1.9.12] Calcular alertas a partir de los datos del dashboard
// Devuelve lista de alertas: {severity, icon, title, subtitle, action}
function calcularAlertas(data){
  const alerts = [];
  const s = data.stats || {};
  const porDia = data.porDia || {};
  const rol = (asesorData && asesorData.rol ? asesorData.rol : 'asesor').toLowerCase();
  
  // [v1.9.19.1] Si el usuario tiene filtro de tienda específica, no tiene sentido
  // alertar sobre OTRAS tiendas que no está viendo. Saltamos la alerta A.
  const hayFiltroTiendaEspecifica = !!dashState.tiendaFiltro;
  
  // === ALERTA A: Tiendas con baja actividad reciente ====================
  // Detectar tiendas que están en mi territorio pero NO aparecen en topTiendas
  // (es decir, tienen 0 cotizaciones en el período seleccionado)
  let misTiendas = [];
  if(!hayFiltroTiendaEspecifica && (rol === 'regional' || rol === 'gerente')){
    // [v1.73.37] Las mismas tiendas que cuenta su dashboard.
    misTiendas = _tiendasDelMando(asesorData) || [];
  }
  // [v1.72.6] En el detalle por regional, las alertas son las de ESE regional.
  if(!hayFiltroTiendaEspecifica && dashState.regionalFiltro){
    misTiendas = dashState.regionalFiltro.tiendas || [];
  }
  
  if(misTiendas.length > 0){
    // Sanitizar (mismo formato que el resumen)
    const sanitize = function(s){
      if(!s) return '';
      return String(s).replace(/[\/\.\[\]\$#\*~`]/g,'_').replace(/\s+/g,'_');
    };
    const tiendasActivas = new Set();
    // [v1.9.19.1 fix] Solo contar como "activa" si tiene count > 0.
    // Antes contaba TODAS las que aparecían en topTiendas, pero desde v1.9.14.1
    // topTiendas también incluye las tiendas con 0 cotizaciones (las "SIN ACTIVIDAD"),
    // así que ninguna tienda quedaba fuera y nunca se generaban alertas.
    (s.topTiendas||[]).forEach(function(t){
      if(t[1] > 0){
        tiendasActivas.add(_claveTiendaConteo(t[0]));   // [v1.73.37] por tienda, no por cómo viene escrita
      }
    });
    const tiendasInactivas = [];
    const yaVistas = {};   // [v1.73.37] una tienda repetida en la lista alerta una vez
    misTiendas.forEach(function(t){
      const n = _claveTiendaConteo(t);
      if(!n || yaVistas[n]) return;
      yaVistas[n] = true;
      if(!tiendasActivas.has(n)) tiendasInactivas.push(t);
    });
    
    if(tiendasInactivas.length > 0){
      const periodoLbl = {
        'hoy':'hoy', 'ayer':'ayer', 'semana':'esta semana',
        'semana_pasada':'semana pasada', 'mes':'este mes',
        'mes_pasado':'mes pasado', 'ultimos_30':'últimos 30 días', 'todas':'desde el inicio'
      }[data.periodo] || data.periodo;
      
      tiendasInactivas.slice(0, 5).forEach(function(tnda){
        alerts.push({
          severity: 'high',
          icon: '🔴',
          title: tnda,
          subtitle: 'Sin cotizaciones ' + periodoLbl,
          action: 'tienda',
          payload: sanitize(tnda)
        });
      });
      
      if(tiendasInactivas.length > 5){
        alerts.push({
          severity: 'high',
          icon: '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M10.29 3.86 1.82 18a2 2 0 0 0 1.71 3h16.94a2 2 0 0 0 1.71-3L13.71 3.86a2 2 0 0 0-3.42 0z"/><path d="M12 9v4M12 17h.01"/></svg>',
          title: 'Y '+(tiendasInactivas.length-5)+' tiendas más sin actividad',
          subtitle: 'Ver todas las tiendas para detalle',
          action: null
        });
      }
    }
  }
  
  // === ALERTA C: Asesores activos vs total ===============================
  // Si soy gerente y tengo asesores con 0 cotizaciones
  if(rol === 'gerente'){
    // Necesitamos comparar el total esperado de asesores vs los activos
    // El total esperado = nro de asesores que aparecen en cualquier resumen del año
    // Simplificación: comparar topAsesores.length vs s.asesoresActivos
    // Si hay <70% de asesores activos, alertar
    const activos = s.asesoresActivos || 0;
    const totalConActividadHistorica = (s.topAsesores||[]).length;
    // Solo alertar si la proporción es muy baja
    if(totalConActividadHistorica > 0 && activos < totalConActividadHistorica){
      const inactivos = totalConActividadHistorica - activos;
      if(inactivos >= 2){ // mínimo 2 para alertar
        alerts.push({
          severity: 'medium',
          icon: '🟡',
          title: inactivos + ' asesores sin cotizaciones',
          subtitle: 'Revisa el Top asesores para identificarlos',
          action: 'scrollAsesores'
        });
      }
    }
  }
  
  return alerts;
}

// [v1.9.12.1] Actualizar el badge de la campana con el número de alertas.
// Llamado después de cargar datos.
function updateBellBadge(data){
  const btn = document.getElementById('dash-bell-btn');
  const badge = document.getElementById('dash-bell-badge');
  if(!btn || !badge) return;
  const alerts = calcularAlertas(data);
  if(alerts.length === 0){
    badge.style.display = 'none';
    btn.classList.remove('dash-bell-has-alerts');
  } else {
    badge.textContent = alerts.length > 9 ? '9+' : String(alerts.length);
    badge.style.display = '';
    btn.classList.add('dash-bell-has-alerts');
  }
}

// [v1.9.12.1] Abrir modal de alertas
function openAlertsModal(){
  const data = dashState.cached;
  if(!data){
    alert('Espera a que el dashboard termine de cargar.');
    return;
  }
  const alerts = calcularAlertas(data);
  const modal = document.getElementById('alerts-modal');
  const body = document.getElementById('alerts-modal-body');
  const countEl = document.getElementById('alerts-modal-count');
  if(!modal || !body) return;
  
  countEl.textContent = alerts.length + ' alerta' + (alerts.length===1?'':'s');
  
  if(alerts.length === 0){
    body.innerHTML = '<div class="alerts-modal-empty">'+
      '<div class="alerts-modal-empty-icon"><svg width="34" height="34" viewBox="0 0 24 24" fill="none" stroke="#3BC292" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="9"/><path d="M8.5 12.5l2.5 2.5 5-5.5"/></svg></div>'+
      '<div class="alerts-modal-empty-title">Todo en orden</div>'+
      '<div class="alerts-modal-empty-sub">No hay alertas en este período</div>'+
    '</div>';
  } else {
    let html = '';
    alerts.forEach(function(a){
      const clickable = !!a.action;
      let onClick = '';
      if(a.action === 'tienda' && a.payload){
        onClick = 'onclick="closeAlertsModal();setFiltroTienda(\''+a.payload+'\');"';
      } else if(a.action === 'scrollAsesores'){
        onClick = 'onclick="closeAlertsModal();setTimeout(function(){var el=document.getElementById(\'dash-asesores\');if(el)el.scrollIntoView({behavior:\'smooth\'});},100);"';   // [v1.73.33] tarjeta de Top asesores
      }
      html += '<div class="dash-alert dash-alert-'+a.severity+(clickable?' dash-alert-clickable':'')+'" '+onClick+'>';
      html += '<span class="dash-alert-icon">'+a.icon+'</span>';
      html += '<div class="dash-alert-content">';
      html += '<div class="dash-alert-title">'+escapeHtml(a.title)+'</div>';
      html += '<div class="dash-alert-subtitle">'+escapeHtml(a.subtitle)+'</div>';
      html += '</div>';
      if(clickable) html += '<span class="dash-alert-chev">›</span>';
      html += '</div>';
    });
    body.innerHTML = html;
  }
  
  modal.classList.add('alerts-modal-open');
}

// [v1.9.12.1] Cerrar modal
function closeAlertsModal(){
  const modal = document.getElementById('alerts-modal');
  if(modal) modal.classList.remove('alerts-modal-open');
}

// [v1.9.11] Exportar el dashboard a Excel (.xlsx) usando SheetJS
async function exportarDashboardExcel(){
  if(typeof XLSX === 'undefined'){
    alert('No se pudo cargar el motor de Excel. Recarga la página e intenta de nuevo.');
    return;
  }
  const data = dashState.cached;
  if(!data || !data.stats){
    alert('Espera a que el dashboard termine de cargar antes de exportar.');
    return;
  }
  
  // Animación: deshabilitar botón temporalmente
  const btn = document.getElementById('dash-download-btn');
  if(btn){
    btn.style.opacity = '0.5';
    btn.style.pointerEvents = 'none';
  }
  
  try {
    const s = data.stats;
    const rol = (asesorData && asesorData.rol ? asesorData.rol : 'asesor').toLowerCase();
    const perfil = (typeof getPerfilEfectivo === 'function') ? getPerfilEfectivo() : asesorData;
    
    // Helper: período humano
    const periodoLabel = {
      'hoy': 'Hoy',
      'ayer': 'Ayer',
      'semana': 'Esta semana',
      'semana_pasada': 'Semana pasada',
      'mes': 'Este mes',
      'mes_pasado': 'Mes pasado',
      'ultimos_30': 'Últimos 30 días',
      'todas': 'Todas'
    }[data.periodo] || data.periodo;
    
    const wb = XLSX.utils.book_new();
    const fmtDate = function(d){
      const dd = new Date(d);
      return dd.getFullYear()+'-'+String(dd.getMonth()+1).padStart(2,'0')+'-'+String(dd.getDate()).padStart(2,'0');
    };
    const hoy = fmtDate(new Date());
    const horaExp = new Date().toLocaleTimeString('es-MX',{hour12:false});
    
    // ─── HOJA 1: RESUMEN ───────────────────────────────────────────────
    const ws1Data = [
      ['TechGuide Prime MX — Reporte Dashboard'],
      [],
      ['Exportado por:', (perfil.nombre||'') + ' (' + (perfil.attuid||'') + ')'],
      ['Rol:', rol.toUpperCase()],
      ['Fecha de exportación:', hoy + ' ' + horaExp],
      ['Período del reporte:', periodoLabel],
      ['Rango:', (data.rango && data.rango.dias && data.rango.dias.length) ?
                  (data.rango.dias[0] + ' → ' + data.rango.dias[data.rango.dias.length-1] +
                   ' (' + data.rango.dias.length + ' día' + (data.rango.dias.length>1?'s':'') + ')') : ''],
      [],
      ['Filtros aplicados:'],
      ['  Región:', dashState.regionFiltro || 'TODAS'],
      ['  Regional:', dashState.regionalFiltro ? dashState.regionalFiltro.nombre : '—'],
      ['  Tienda:', (dashState.tiendaFiltro||'').replace(/_/g,' ') || '—'],
      [],
      ['INDICADORES'],
      ['Total cotizaciones:', s.total||0],
      // [v1.73.33] Cotizaciones de servicio (AT&T Lite); el resto lleva equipo
      ['  Con equipo:', Math.max(0, (s.total||0) - ((s.features&&s.features.servicio)||0))],
      ['  Servicio:', (s.features&&s.features.servicio)||0],
      ['Asesores activos:', s.asesoresActivos||0],
      ['Tiendas con actividad:', (s.topTiendas||[]).length],
      ['Equipos cotizados (top):', (s.topEquipos||[]).length],
      ['Planes cotizados:', (s.topPlanes||[]).length]
    ];
    const ws1 = XLSX.utils.aoa_to_sheet(ws1Data);
    ws1['!cols'] = [{wch:30},{wch:50}];
    XLSX.utils.book_append_sheet(wb, ws1, 'Resumen');
    
    // ─── HOJA 2: POR DÍA ───────────────────────────────────────────────
    if(data.porDia){
      const dias = Object.keys(data.porDia).sort();
      const rows = [['Fecha', 'Día semana', 'Cotizaciones', 'Asesores activos']];
      const dayNames = ['Domingo','Lunes','Martes','Miércoles','Jueves','Viernes','Sábado'];
      dias.forEach(function(f){
        const partes = f.split('-');
        const dt = new Date(Number(partes[0]), Number(partes[1])-1, Number(partes[2]));
        const pd = data.porDia[f] || {};
        rows.push([f, dayNames[dt.getDay()], pd.total||0, pd.asesoresActivos||0]);
      });
      const ws2 = XLSX.utils.aoa_to_sheet(rows);
      ws2['!cols'] = [{wch:12},{wch:14},{wch:14},{wch:18}];
      XLSX.utils.book_append_sheet(wb, ws2, 'Por día');
    }
    
    // ─── HOJA 3: POR HORA (heatmap nacional) ──────────────────────────
    if(data.porDowHora){
      const rows = [['Hora', 'Cotizaciones']];
      for(let h=0; h<24; h++){
        let suma = 0;
        for(let dow=0; dow<7; dow++) suma += (data.porDowHora[dow]||{})[h] || 0;
        rows.push([(h<10?'0'+h:h)+':00', suma]);
      }
      const ws3 = XLSX.utils.aoa_to_sheet(rows);
      ws3['!cols'] = [{wch:8},{wch:14}];
      XLSX.utils.book_append_sheet(wb, ws3, 'Por hora (Nacional)');
    }
    
    // ─── HOJA 4: TOP TIENDAS ──────────────────────────────────────────
    if(s.topTiendas && s.topTiendas.length){
      const rows = [['#', 'Tienda', 'Cotizaciones', '% del total']];
      s.topTiendas.forEach(function(t, i){
        const pct = s.total>0 ? (t[1]/s.total*100).toFixed(1)+'%' : '0%';
        rows.push([i+1, t[0].replace(/_/g,' '), t[1], pct]);
      });
      const ws = XLSX.utils.aoa_to_sheet(rows);
      ws['!cols'] = [{wch:4},{wch:45},{wch:14},{wch:12}];
      XLSX.utils.book_append_sheet(wb, ws, 'Top tiendas');
    }
    
    // ─── HOJA 5: TOP ASESORES ─────────────────────────────────────────
    // [v1.9.24] Incluir asesores SIN ACTIVIDAD del territorio si los tenemos
    if(s.topAsesores && s.topAsesores.length){
      const rows = [['#', 'ATTUID', 'Nombre', 'Tienda', 'Región', 'Cotizaciones', 'Estado']];
      const cotizadoresSet = new Set();
      s.topAsesores.forEach(function(a, i){
        const meta = (s.asesorMeta||{})[a[0]] || {};
        rows.push([i+1, a[0], meta.nombre||'', meta.tienda||'', meta.region||'', a[1], 'ACTIVO']);
        cotizadoresSet.add(a[0]);
      });
      // Asesores del territorio que no cotizaron
      if(data.asesoresTerritorio && Array.isArray(data.asesoresTerritorio)){
        let idx = s.topAsesores.length + 1;
        data.asesoresTerritorio.forEach(function(emp){
          if(!cotizadoresSet.has(emp.attuid)){
            rows.push([idx++, emp.attuid, emp.nombre||'', emp.tienda||'', emp.region||'', 0, 'SIN ACTIVIDAD']);
          }
        });
      }
      const ws = XLSX.utils.aoa_to_sheet(rows);
      ws['!cols'] = [{wch:4},{wch:10},{wch:40},{wch:38},{wch:16},{wch:14},{wch:14}];
      XLSX.utils.book_append_sheet(wb, ws, 'Top asesores');
    }
    
    // ─── HOJA 6: TOP EQUIPOS ──────────────────────────────────────────
    if(s.topEquipos && s.topEquipos.length){
      const rows = [['#', 'Equipo', 'Cotizaciones', '% del total']];
      s.topEquipos.forEach(function(e, i){
        const meta = (s.equipoMeta||{})[e[0]] || {};
        const pct = s.total>0 ? (e[1]/s.total*100).toFixed(1)+'%' : '0%';
        rows.push([i+1, meta.nombre||e[0], e[1], pct]);
      });
      const ws = XLSX.utils.aoa_to_sheet(rows);
      ws['!cols'] = [{wch:4},{wch:36},{wch:14},{wch:12}];
      XLSX.utils.book_append_sheet(wb, ws, 'Top equipos');
    }
    
    // ─── HOJA 7: TOP PLANES ───────────────────────────────────────────
    if(s.topPlanes && s.topPlanes.length){
      const rows = [['#', 'Plan', 'Cotizaciones', '% del total']];
      s.topPlanes.forEach(function(p, i){
        const pct = s.total>0 ? (p[1]/s.total*100).toFixed(1)+'%' : '0%';
        rows.push([i+1, p[0].replace(/_/g,' '), p[1], pct]);
      });
      const ws = XLSX.utils.aoa_to_sheet(rows);
      ws['!cols'] = [{wch:4},{wch:16},{wch:14},{wch:12}];
      XLSX.utils.book_append_sheet(wb, ws, 'Top planes');
    }
    
    // ─── HOJA 8: TOP REGIONALES (solo si director) ────────────────────
    if(data.regionales && data.regionales.length){
      const rows = [['#', 'ATTUID', 'Nombre', 'Región', 'Tiendas', 'Cotizaciones', 'Estatus']];
      const activos = data.regionales.filter(function(r){return r.activo;});
      const inactivos = data.regionales.filter(function(r){return !r.activo;});
      let idx = 1;
      activos.forEach(function(r){
        rows.push([idx++, r.attuid||'', r.nombre||'', r.region||'', (r.tiendasAsignadas||[]).length, r.cotizaciones||0, 'Activo']);
      });
      inactivos.forEach(function(r){
        rows.push([idx++, r.attuid||'', r.nombre||'', r.region||'', (r.tiendasAsignadas||[]).length, 0, 'SIN ACTIVIDAD']);
      });
      const ws = XLSX.utils.aoa_to_sheet(rows);
      ws['!cols'] = [{wch:4},{wch:10},{wch:40},{wch:16},{wch:10},{wch:14},{wch:16}];
      XLSX.utils.book_append_sheet(wb, ws, 'Top regionales');
    }
    
    // [v1.9.18] ─── Hoja CRM ────────────────────────────────────────────
    if(data.crmStats){
      const cs = data.crmStats;
      const p = cs.pospago || {};
      const r = cs.renovacion || {};
      const st = cs.sinTipo || {};
      const rowsCRM = [
        ['CRM — Prospectos del período: ' + periodoLabel],
        [],
        ['Tipo', 'Activos', 'Cerrados', 'Perdidos', 'Total', 'Tasa de cierre'],
        ['POSPAGO', p.activo||0, p.cerrado||0, p.perdido||0, p.total||0, (p.tasaCierre||0)+'%'],
        ['RENOVACIÓN', r.activo||0, r.cerrado||0, r.perdido||0, r.total||0, (r.tasaCierre||0)+'%']
      ];
      if((st.total||0) > 0){
        rowsCRM.push(['SIN TIPO (legacy)', st.activo||0, st.cerrado||0, st.perdido||0, st.total||0, (st.tasaCierre||0)+'%']);
      }
      const totalGeneral = (p.total||0) + (r.total||0) + (st.total||0);
      rowsCRM.push([]);
      rowsCRM.push(['TOTAL PROSPECTOS', '', '', '', totalGeneral]);
      const wsCRM = XLSX.utils.aoa_to_sheet(rowsCRM);
      wsCRM['!cols'] = [{wch:22},{wch:12},{wch:12},{wch:12},{wch:10},{wch:14}];
      XLSX.utils.book_append_sheet(wb, wsCRM, 'CRM');
    }
    
    // [v1.9.21] ─── Hoja Servicios adicionales ──────────────────────────
    if(s.features){
      const f = s.features;
      const totalCotiz = s.total || 0;
      const pctF = function(x){ return totalCotiz > 0 ? Math.round((x/totalCotiz)*1000)/10 + '%' : '0%'; };
      const rowsF = [
        ['Servicios adicionales — Período: ' + periodoLabel],
        [],
        ['Servicio', 'Cotizaciones con el servicio', '% del total'],
        ['Portabilidad', f.conPortabilidad||0, pctF(f.conPortabilidad||0)],
        ['Seguro', f.conSeguro||0, pctF(f.conSeguro||0)],
        ['Control', f.conControl||0, pctF(f.conControl||0)],
        ['Accesorios', f.conAccesorios||0, pctF(f.conAccesorios||0)],
        [],
        ['Total cotizaciones', totalCotiz, '']
      ];
      // Top 5 accesorios
      if((f.topAccesorios||[]).length > 0){
        rowsF.push([]);
        rowsF.push(['TOP 5 accesorios más cotizados']);
        rowsF.push(['#', 'Accesorio', 'Veces cotizado', '% del total']);
        f.topAccesorios.forEach(function(entry, idx){
          const sku = entry[0];
          const count = entry[1];
          const meta = (f.accesoriosMeta||{})[sku] || {};
          const nombre = meta.nombre || sku.replace(/_/g,' ');
          rowsF.push([idx+1, nombre, count, pctF(count)]);
        });
      }
      const wsF = XLSX.utils.aoa_to_sheet(rowsF);
      wsF['!cols'] = [{wch:6},{wch:38},{wch:18},{wch:14}];
      XLSX.utils.book_append_sheet(wb, wsF, 'Servicios');
    }
    
    // ─── GENERAR Y DESCARGAR ──────────────────────────────────────────
    const filename = 'TechGuide_Dashboard_' + hoy + '_' + (data.periodo||'') + '.xlsx';
    const buf = XLSX.write(wb, {type:'array', bookType:'xlsx'});
    const blob = new Blob([buf], {type:'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'});
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    setTimeout(function(){URL.revokeObjectURL(url);}, 500);
  } catch(err) {
    console.error('Error exportando Excel:', err);
    alert('Error al generar Excel: ' + err.message);
  } finally {
    if(btn){
      btn.style.opacity = '';
      btn.style.pointerEvents = '';
    }
  }
}

// ── [v1.72.24] AVANCE EN IMAGEN PARA COMPARTIR (opción A, aprobada por Diego) ──
// El botón de descarga del dashboard abre una hoja con dos opciones: "Imagen para
// compartir" o "Excel". La imagen sale de los MISMOS datos del tablero
// (dashState.cached) y del período elegido: cotizaciones, asesores activos, tiendas
// activas y el ranking completo de tiendas (las sin actividad en rojo).
// Al generarla se abre el menú de compartir del celular. Si el celular ya no deja
// compartir en automático (tardó en generarse), se muestra la vista previa con su
// botón "Compartir imagen". En computadora se descarga.
const _AVZ_MESES=['ene','feb','mar','abr','may','jun','jul','ago','sep','oct','nov','dic'];
const _AVZ_DIAS=['dom','lun','mar','mié','jue','vie','sáb'];
const _AVZ_PERIODOS={hoy:'Hoy',ayer:'Ayer',semana:'Esta semana',semana_pasada:'Semana pasada',mes:'Este mes',mes_pasado:'Mes pasado',ultimos_30:'Últimos 30 días',todas:'Todas'};
const _AVZ_MAX_TIENDAS=40;   // tope de renglones para que la imagen no salga kilométrica (director / DN)
let _avzBlob=null, _avzNombre='', _avzUrl=null, _avzGenerando=false;

function abrirDescargaDash(){
  const data=dashState.cached;
  if(!data||!data.stats){ alert('Espera a que el dashboard termine de cargar.'); return; }
  const sub=document.getElementById('dash-descarga-sub');
  if(sub) sub.textContent=(_AVZ_PERIODOS[data.periodo]||data.periodo||'')+' · '+_avzRango(data.rango);
  const ov=document.getElementById('dash-descarga-sheet');
  if(ov) ov.classList.add('open');
}
function cerrarDescargaDash(e){
  // Con evento: solo cierra si el toque fue en el fondo, no en la hoja
  if(e && e.target && !e.target.classList.contains('hv2-sheet-overlay')) return;
  const ov=document.getElementById('dash-descarga-sheet');
  if(ov) ov.classList.remove('open');
}
function descargaDashExcel(){
  cerrarDescargaDash();
  exportarDashboardExcel();
}
function _avzFecha(iso, conDia){
  const p=String(iso||'').split('-');
  if(p.length<3) return String(iso||'');
  const d=new Date(+p[0], +p[1]-1, +p[2]);
  return (conDia?_AVZ_DIAS[d.getDay()]+' ':'')+d.getDate()+' '+_AVZ_MESES[d.getMonth()]+' '+d.getFullYear();
}
function _avzRango(r){
  if(!r||!r.desde) return '';
  if(r.desde===r.hasta) return _avzFecha(r.desde, true);
  const a=r.desde.split('-'), b=String(r.hasta).split('-');
  const ini=(a[0]!==b[0]) ? _avzFecha(r.desde) : (+a[2])+(a[1]!==b[1] ? ' '+_AVZ_MESES[+a[1]-1] : '');
  return ini+' – '+_avzFecha(r.hasta);
}
function _avzTienda(n){
  return String(n||'').replace(/_/g,' ').replace(/^PRM\s+TDA\s+/i,'').trim();
}
function _avzNombrePersona(n){
  n=String(n||'').trim();
  if(n && n===n.toUpperCase()){   // viene en mayúsculas: "DIEGO CHAVEZ" → "Diego Chavez"
    n=n.toLowerCase().replace(/(^|\s)(\S)/g, function(m,sp,c){ return sp+c.toUpperCase(); });
  }
  return n;
}
function _avzAlcance(){
  const rol=(asesorData && asesorData.rol ? asesorData.rol : 'asesor').toLowerCase();
  const nombre=_avzNombrePersona(asesorData && asesorData.name);
  const partes=[];
  if(rol==='regional') partes.push('Regional '+nombre);
  else if(rol==='gerente'){ partes.push('Gerente '+nombre); if(asesorData.tienda) partes.push(_avzTienda(asesorData.tienda)); }
  else if(rol==='director') partes.push('Director '+nombre);
  else if(rol==='director_nacional') partes.push('Dirección Nacional');
  if(dashState.regionalFiltro && dashState.regionalFiltro.nombre) partes.push('Regional '+_avzNombrePersona(dashState.regionalFiltro.nombre));
  else if(dashState.regionFiltro && (rol==='director' || rol==='director_nacional')) partes.push(String(dashState.regionFiltro).replace(/_/g,' '));
  if(dashState.tiendaFiltro && rol!=='gerente') partes.push(_avzTienda(dashState.tiendaFiltro));
  return partes.filter(function(x){ return x && x.trim(); }).join(' · ');
}
// Asesores activos y, si el dashboard trae el padrón del territorio, el total (activos + sin actividad)
function _avzAsesores(data){
  const s=data.stats, act=s.asesoresActivos||0;
  if(!Array.isArray(data.asesoresTerritorio)) return {act:act, tot:null};
  const cotizaron=new Set((s.topAsesores||[]).map(function(e){ return e[0]; }));
  const sinAct=data.asesoresTerritorio.filter(function(emp){ return emp && !cotizaron.has(emp.attuid); }).length;
  return {act:act, tot:act+sinAct};
}
function buildAvanceHTML(data){
  const s=data.stats, total=s.total||0;
  const tiendas=(s.topTiendas||[]).slice();
  const activas=tiendas.filter(function(e){ return e[1]>0; });
  const sinAct=tiendas.length-activas.length;
  const ase=_avzAsesores(data);
  const fmt=function(n){ return Number(n||0).toLocaleString('es-MX'); };
  const ahora=new Date();
  const corte=ahora.getDate()+' '+_AVZ_MESES[ahora.getMonth()]+' · '+String(ahora.getHours()).padStart(2,'0')+':'+String(ahora.getMinutes()).padStart(2,'0');
  const alcance=_avzAlcance();
  let h='<div class="avz">';
  h+='<div class="avz-hd"><div class="avz-br">PR<span class="s">|</span>ME<span class="mx">MX</span></div><div class="avz-fe">Corte '+corte+'</div></div>';
  h+='<div class="avz-ti"><div class="avz-h1">Avance de cotizaciones</div>';
  h+='<div class="avz-p"><b>'+escapeHtml(_AVZ_PERIODOS[data.periodo]||data.periodo||'')+'</b> · '+escapeHtml(_avzRango(data.rango))+(alcance?' · '+escapeHtml(alcance):'')+'</div></div>';
  h+='<div class="avz-kp">';
  h+='<div class="avz-k"><div class="v">'+fmt(total)+'</div><div class="l">Cotizaciones</div></div>';
  h+='<div class="avz-k"><div class="v">'+fmt(ase.act)+(ase.tot?'<small> /'+fmt(ase.tot)+'</small>':'')+'</div><div class="l">Asesores activos</div></div>';
  h+='<div class="avz-k"><div class="v">'+fmt(activas.length)+'<small> /'+fmt(tiendas.length)+'</small></div><div class="l">Tiendas activas</div></div>';
  h+='</div>';
  h+='<div class="avz-se"><div class="avz-h2">Tiendas <span>'+activas.length+' activa'+(activas.length===1?'':'s')+(sinAct?' · '+sinAct+' sin actividad':'')+'</span></div>';
  const max=activas.length ? activas[0][1] : 1;
  tiendas.slice(0, _AVZ_MAX_TIENDAS).forEach(function(e, i){
    const nom=escapeHtml(_avzTienda(e[0]));
    if(!e[1]){
      h+='<div class="avz-r in"><span class="n">–</span><span class="t">'+nom+'</span><span class="sa">SIN ACTIVIDAD</span></div>';
      return;
    }
    const p=total ? e[1]/total : 0;
    h+='<div class="avz-r'+(i<3?' top':'')+'"><div class="bar" style="width:'+Math.max(8, Math.round(e[1]/max*100))+'%"></div>'
      +'<span class="n">'+(i+1)+'</span><span class="t">'+nom+'</span>'
      +'<span class="pc">'+(p>=0.005 ? Math.round(p*100)+'%' : '&lt;1%')+'</span><span class="c">'+fmt(e[1])+'</span></div>';
  });
  if(tiendas.length>_AVZ_MAX_TIENDAS) h+='<div class="avz-mas">y '+(tiendas.length-_AVZ_MAX_TIENDAS)+' tiendas más</div>';
  h+='</div><div class="avz-pie"></div></div>';
  return h;
}
async function compartirAvanceImagen(){
  cerrarDescargaDash();
  const data=dashState.cached;
  if(!data||!data.stats){ alert('Espera a que el dashboard termine de cargar.'); return; }
  if(_avzGenerando) return;
  _avzGenerando=true;
  showCotizacionToast('info','Generando imagen…',1800);
  const cont=document.getElementById('dash-avance-render');
  try{
    await loadVendors();
    cont.innerHTML=buildAvanceHTML(data);
    const el=cont.querySelector('.avz');
    const canvas=await html2canvas(el, {scale:2, backgroundColor:'#FAFAF8', logging:false, width:540, windowWidth:540});
    const blob=await new Promise(function(res){ canvas.toBlob(res, 'image/png'); });
    if(!blob) throw new Error('el celular no pudo crear la imagen');
    _avzBlob=blob;
    _avzNombre='avance-'+(data.periodo||'periodo')+'-'+String((data.rango&&data.rango.hasta)||'').replace(/-/g,'')+'.png';
    await _compartirAvance(true);
  }catch(e){
    console.error('[avance] imagen:', e);
    showCotizacionToast('error','No se pudo generar la imagen: '+((e&&e.message)||'error'),4000);
  }finally{
    if(cont) cont.innerHTML='';
    _avzGenerando=false;
  }
}
async function _compartirAvance(directo){
  if(!_avzBlob) return;
  const file=new File([_avzBlob], _avzNombre, {type:'image/png'});
  if(navigator.canShare && navigator.canShare({files:[file]})){
    try{
      await navigator.share({files:[file], title:'Avance de cotizaciones'});
      cerrarAvancePreview();
      return;
    }catch(e){
      if(e && e.name==='AbortError') return;            // lo canceló el usuario
      if(directo){ _mostrarAvancePreview(); return; }   // se venció el toque: que toque "Compartir imagen"
    }
  }
  // Sin menú de compartir (computadora) o falló: se descarga
  const url=URL.createObjectURL(_avzBlob);
  const a=document.createElement('a');
  a.href=url; a.download=_avzNombre;
  document.body.appendChild(a); a.click(); document.body.removeChild(a);
  setTimeout(function(){ URL.revokeObjectURL(url); }, 1500);
  cerrarAvancePreview();
  showCotizacionToast('success','Imagen descargada',2500);
}
function _mostrarAvancePreview(){
  let ov=document.getElementById('avance-preview-overlay');
  if(!ov){
    ov=document.createElement('div');
    ov.className='cot-overlay'; ov.id='avance-preview-overlay';
    ov.addEventListener('click', function(e){ if(e.target===ov) cerrarAvancePreview(); });
    document.body.appendChild(ov);
  }
  if(_avzUrl) URL.revokeObjectURL(_avzUrl);
  _avzUrl=URL.createObjectURL(_avzBlob);
  ov.innerHTML='<div class="cot-modal" style="max-height:96vh"><div class="cot-handle"></div>'
    +'<div class="cot-header"><div class="cot-title">Avance listo</div></div>'
    +'<div class="cot-body" style="padding:14px;background:var(--surface2)"><div style="display:flex;justify-content:center;padding:8px">'
    +'<img src="'+_avzUrl+'" alt="" style="max-width:100%;border-radius:14px;box-shadow:0 10px 30px rgba(0,0,0,.15)"></div></div>'
    +'<div class="cot-actions"><button class="cot-btn cot-btn-cancel" onclick="cerrarAvancePreview()">Cerrar</button>'
    +'<button class="cot-btn cot-btn-send" onclick="_compartirAvance(false)">Compartir imagen</button></div></div>';
  ov.classList.add('show');
}
function cerrarAvancePreview(){
  const ov=document.getElementById('avance-preview-overlay');
  if(ov) ov.classList.remove('show');
}

// [v1.9.13 fix 4] Sistema de toasts ligeros para feedback inmediato de cotizaciones.
// Tipos: 'success' (verde), 'queued' (naranja), 'info' (azul), 'error' (rojo).
function showCotizacionToast(type, message, durationMs){
  durationMs = durationMs || 3000;
  // Crear contenedor si no existe
  let container = document.getElementById('toast-container');
  if(!container){
    container = document.createElement('div');
    container.id = 'toast-container';
    container.className = 'toast-container';
    document.body.appendChild(container);
  }
  const toast = document.createElement('div');
  toast.className = 'toast toast-'+type;
  toast.textContent = message;
  container.appendChild(toast);
  // Forzar reflow para activar animación
  toast.offsetHeight;
  toast.classList.add('toast-show');
  setTimeout(function(){
    toast.classList.remove('toast-show');
    toast.classList.add('toast-hide');
    setTimeout(function(){ toast.remove(); }, 250);
  }, durationMs);
}

// [v1.9.13 fix 4] Actualizar badge en el home con número de cotizaciones pendientes.
// Si hay >0 en cola, se ve "🔁 N pendientes" en el botón de Mi actividad.
function updatePendientesBadge(){
  const cola = getColaCotizaciones();
  const badge = document.getElementById('pendientes-badge');
  if(!badge){
    // El badge puede no estar en el DOM aún (home no inicializado)
    return;
  }
  if(cola.length === 0){
    badge.style.display = 'none';
  } else {
    badge.textContent = '🔁 ' + cola.length + ' pendiente' + (cola.length===1?'':'s');
    badge.style.display = '';
  }
}

// [v1.9.13 fix 3] Forzar lectura desde Firestore (invalida cache + reload).
// Llamado al apretar el botón ↻ del header del dashboard.
async function forceReloadDashboard(){
  Object.keys(dashCache).forEach(function(k){ delete dashCache[k]; });
  await reloadDashboard();
  if(typeof showCotizacionToast === 'function'){
    showCotizacionToast('info', '🔄 Datos actualizados');
  }
}

async function reloadDashboard(){
  const body=document.getElementById('dash-body');
  if(!body) return;
  const sub=document.getElementById('dash-screen-sub');
  body.innerHTML='<div class="dash-loading">Cargando datos...</div>';
  const period=document.getElementById('dash-period');
  if(period) dashState.periodo=period.value;
  dashPintarPeriodos();   // [v1.73.33] chips de período
  const rol=(asesorData.rol||'asesor').toLowerCase();
  invalidarDashCache();
  try{
    // [v1.9.5] Para directores: cargar también la lista de regionales en paralelo
    const promesas = [
      obtenerDashboard(
        dashState.periodo,
        dashState.regionFiltro,
        dashState.tiendaFiltro,
        dashState.tiendasAsignadasFiltro
      )
    ];
    if(rol === 'director' || rol === 'director_nacional'){
      promesas.push(leerRegionales());
    }
    const results = await Promise.all(promesas);
    const data = results[0];
    if(results.length > 1){
      // Filtrar regionales por la región del director (o todos si es nacional sin filtro)
      const dirRegion = (rol === 'director')
        ? (dashState.regionFiltro || asesorData.region || null)
        : dashState.regionFiltro; // director_nacional: aplica filtro si lo eligió
      // [v1.9.13 fix 2] dashCache ahora guarda {data, ts}
      const firstKey = Object.keys(dashCache)[0];
      const c = firstKey ? (dashCache[firstKey].data || dashCache[firstKey]) : null;
      data.regionales = calcularActividadRegionales(results[1], c, dirRegion);
      dashState._regionales = data.regionales;   // [v1.72.6] para setFiltroRegional
    }
    // [v1.73.33] "Regional · 6 tiendas · 23 al 29 nov"
    sub.textContent=dashSubtitulo(data.rango);
    // [v1.9.11] Cachear data completa para el botón de exportar Excel
    dashState.cached = data;
    // [v1.9.12.1] Actualizar badge de campana de alertas
    if(typeof updateBellBadge === 'function') updateBellBadge(data);
    if(rol==='regional' || rol==='director' || rol==='director_nacional' || rol==='gerente'){
      renderDashboardManager(data);
    } else {
      renderMiActividad(data);
    }
  }catch(e){
    console.error('[Dashboard] error:',e);
    body.innerHTML='<div class="dash-empty">No se pudieron cargar los datos. Verifica tu conexión y reintenta.</div>';
  }
}

function renderChips(){
  const cont=document.getElementById('dash-filter-chips');
  if(!cont) return;
  cont.innerHTML='';
  if(dashState.regionFiltro){
    const chip=document.createElement('span');
    chip.className='dash-filter-chip';
    chip.innerHTML=escapeHtml(dashState.regionFiltro)+' <span class="dash-filter-chip-x">✕</span>';
    chip.onclick=limpiarFiltroRegion;
    cont.appendChild(chip);
  }
  if(dashState.regionalFiltro){
    const chip=document.createElement('span');
    chip.className='dash-filter-chip';
    chip.innerHTML='Regional: '+escapeHtml(dashState.regionalFiltro.nombre)+' · '+dashState.regionalFiltro.tiendas.length+' tiendas <span class="dash-filter-chip-x">✕</span>';
    chip.onclick=limpiarFiltroRegional;
    cont.appendChild(chip);
  }
  if(dashState.tiendaFiltro){
    const chip=document.createElement('span');
    chip.className='dash-filter-chip';
    const t=dashState.tiendaFiltro.replace(/_/g,' ');
    chip.innerHTML='Tienda: '+escapeHtml(t)+' <span class="dash-filter-chip-x">✕</span>';
    chip.onclick=limpiarFiltroTienda;
    cont.appendChild(chip);
  }
}

// [v1.9.18] Render de sección CRM en el dashboard (regional/director)
// Recibe el objeto crmStats de obtenerDashboard. Devuelve HTML string.
function renderCRMSeccion(crmStats){
  if(!crmStats) return '';
  const rol = (asesorData.rol||'asesor').toLowerCase();
  if(rol !== 'regional' && rol !== 'director') return '';
  
  const p = crmStats.pospago || {activo:0, cerrado:0, perdido:0, total:0, tasaCierre:0};
  const r = crmStats.renovacion || {activo:0, cerrado:0, perdido:0, total:0, tasaCierre:0};
  const sinTipoTotal = (crmStats.sinTipo && crmStats.sinTipo.total) || 0;
  const totalConTipo = p.total + r.total;
  
  if(totalConTipo === 0 && sinTipoTotal === 0){
    return ''; // sin prospectos en el período, no mostrar
  }
  
  let html = '<div class="dash-section dash-crm-section">';
  html += '<div class="dash-section-title">';
  html += '<span style="display:flex;align-items:center;gap:6px">Prospectos del período</span>';
  if(totalConTipo > 0){
    html += '<span class="dash-section-count">'+totalConTipo+'</span>';
  }
  html += '</div>';
  
  html += '<div class="dash-crm-grid">';
  
  // Card POSPAGO
  html += '<div class="dash-crm-card dash-crm-pospago">';
  html += '<div class="dash-crm-card-header">';
  html += '<span class="dash-crm-card-label">POSPAGO</span>';
  html += '</div>';
  html += '<div class="dash-crm-card-total">'+p.total+'</div>';
  html += '<div class="dash-crm-card-breakdown">';
  html += '<span class="dash-crm-pill dash-crm-pill-activo">'+p.activo+' activos</span>';
  html += '<span class="dash-crm-pill dash-crm-pill-cerrado">'+p.cerrado+' cerrados</span>';
  if(p.perdido > 0){
    html += '<span class="dash-crm-pill dash-crm-pill-perdido">'+p.perdido+' perdidos</span>';
  }
  html += '</div>';
  html += '<div class="dash-crm-card-tasa">';
  html += '<span class="dash-crm-tasa-label">Tasa de cierre</span>';
  html += '<span class="dash-crm-tasa-value '+tasaCierreColor(p.tasaCierre)+'">'+p.tasaCierre+'%</span>';
  html += '</div>';
  html += '</div>';
  
  // Card RENOVACIÓN
  html += '<div class="dash-crm-card dash-crm-renovacion">';
  html += '<div class="dash-crm-card-header">';
  html += '<span class="dash-crm-card-label">RENOVACIÓN</span>';
  html += '</div>';
  html += '<div class="dash-crm-card-total">'+r.total+'</div>';
  html += '<div class="dash-crm-card-breakdown">';
  html += '<span class="dash-crm-pill dash-crm-pill-activo">'+r.activo+' activos</span>';
  html += '<span class="dash-crm-pill dash-crm-pill-cerrado">'+r.cerrado+' cerrados</span>';
  if(r.perdido > 0){
    html += '<span class="dash-crm-pill dash-crm-pill-perdido">'+r.perdido+' perdidos</span>';
  }
  html += '</div>';
  html += '<div class="dash-crm-card-tasa">';
  html += '<span class="dash-crm-tasa-label">Tasa de cierre</span>';
  html += '<span class="dash-crm-tasa-value '+tasaCierreColor(r.tasaCierre)+'">'+r.tasaCierre+'%</span>';
  html += '</div>';
  html += '</div>';
  
  html += '</div>'; // .dash-crm-grid
  
  // Aviso de prospectos sin tipo (clientes legacy)
  if(sinTipoTotal > 0){
    html += '<div class="dash-crm-footer-note">';
    html += sinTipoTotal + ' prospecto'+(sinTipoTotal===1?'':'s')+' sin tipo (registro previo a esta versión)';
    html += '</div>';
  }
  
  html += '</div>'; // .dash-section
  return html;
}

// Helper: clase CSS según la tasa de cierre
function tasaCierreColor(tasa){
  if(tasa >= 30) return 'dash-crm-tasa-high';
  if(tasa >= 15) return 'dash-crm-tasa-med';
  return 'dash-crm-tasa-low';
}

// [v1.9.21] Render de la sección de features (portabilidad, seguro, control, accesorios)
// Solo se muestra para regional/director/director_nacional con total > 0.
// [v1.9.21.1] Si no hay features marcados, mostrar la sección con un mensaje
// explicativo (no ocultar) para que el usuario sepa que existe.
// ═══ [v1.73.33] DASHBOARD CON LA PIEL ACTUAL ══════════════════════════════════
// Mismos datos, filtros y acciones de siempre (setFiltroRegion, setFiltroTienda,
// setFiltroRegional, showAsesorDetail, ver todas/menos); cambia la vista:
// tarjetas, listas con rango y barra delgada, actividad por hora en columnas y
// la tarjeta "Cotizaciones" con Con equipo / Servicio y Pospago / Renovación.
// <dash-puro>
var DASH_MESES = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic'];
// '2026-11-23','2026-11-29' → '23 al 29 nov'; mismo día → '29 nov'; cruza mes → '28 oct al 3 nov';
// cruza año → '28 dic 2026 al 3 ene 2027'.
function dashRangoTexto(desde, hasta){
  var a = String(desde || '').split('-'), b = String(hasta || desde || '').split('-');
  if(a.length < 3 || b.length < 3) return '';
  var dA = parseInt(a[2], 10), dB = parseInt(b[2], 10), mA = DASH_MESES[parseInt(a[1], 10) - 1], mB = DASH_MESES[parseInt(b[1], 10) - 1];
  if(desde === hasta || !hasta) return dA + ' ' + mA;
  if(a[0] !== b[0]) return dA + ' ' + mA + ' ' + a[0] + ' al ' + dB + ' ' + mB + ' ' + b[0];
  if(a[1] !== b[1]) return dA + ' ' + mA + ' al ' + dB + ' ' + mB;
  return dA + ' al ' + dB + ' ' + mB;
}
function dashPct(x, total){ return total > 0 ? Math.round(x / total * 100) : 0; }
// Con equipo = total − servicio (los días antes del servicio no traen el contador: todo es con equipo).
function dashSplitServicio(total, servicio){
  var t = Math.max(0, total || 0), s = Math.min(t, Math.max(0, servicio || 0));
  var pS = dashPct(s, t);
  return { equipo: t - s, servicio: s, pctEquipo: t > 0 ? 100 - pS : 0, pctServicio: pS };
}
// Columnas de actividad: del primer al último horario con cotizaciones; la más alta es el pico.
function dashHoras(porHora){
  var desde = -1, hasta = -1, max = 0, pico = -1, total = 0;
  for(var h = 0; h < 24; h++){
    var v = (porHora && porHora[h]) || 0;
    total += v;
    if(v > 0){ if(desde < 0) desde = h; hasta = h; }
    if(v > max){ max = v; pico = h; }
  }
  var cols = [];
  if(desde >= 0) for(var x = desde; x <= hasta; x++) cols.push({ h: x, v: (porHora[x] || 0), pico: x === pico });
  return { cols: cols, pico: pico, max: max, total: total };
}
// Línea de tendencia (SVG) para las tarjetas de arriba. '' con menos de 2 días.
function dashSpark(vals){
  if(!vals || vals.length < 2) return '';
  var mx = Math.max.apply(null, vals.concat([1])), w = 150, hh = 28;
  var pts = vals.map(function(v, i){ return (i * w / (vals.length - 1)).toFixed(1) + ',' + (hh - 3 - (v / mx) * (hh - 6)).toFixed(1); }).join(' ');
  return '<svg viewBox="0 0 ' + w + ' ' + hh + '" preserveAspectRatio="none" aria-hidden="true"><polyline points="' + pts + '" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round" stroke-linecap="round" vector-effect="non-scaling-stroke"/></svg>';
}
// </dash-puro>

const DASH_IC = {
  port: '<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M17 1l4 4-4 4"/><path d="M3 11V9a4 4 0 0 1 4-4h14M7 23l-4-4 4-4"/><path d="M21 13v2a4 4 0 0 1-4 4H3"/></svg>',
  seg: '<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z"/></svg>',
  ctl: '<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><path d="M5 12.55a11 11 0 0 1 14.08 0M8.53 16.11a6 6 0 0 1 6.95 0"/><circle cx="12" cy="20" r="1"/></svg>',
  acc: '<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 18v-6a9 9 0 0 1 18 0v6"/><path d="M21 19a2 2 0 0 1-2 2h-1v-6h3zM3 19a2 2 0 0 0 2 2h1v-6H3z"/></svg>'
};
const DASH_COLOR = { equipo: '#2F6FDB', servicio: '#E8336F', pospago: '#2F6FDB', renovacion: '#137A5A' };
const DASH_FILAS_CORTAS = 5;   // filas visibles antes de "Ver las N"

function _dashN(n){ return (n || 0).toLocaleString('es-MX'); }
function _dashColorPlan(nombre){
  if(/^AT&T Lite/.test(nombre)) return DASH_COLOR.servicio;
  if(nombre === 'Black') return 'var(--hv2-ink)';
  const v = (typeof PLAN_VIS !== 'undefined' && PLAN_VIS[nombre]) || null;
  if(v) return v.g1;
  return (typeof FLYER_PLAN_ACCENTS !== 'undefined' && FLYER_PLAN_ACCENTS[nombre]) || 'var(--hv2-accent)';
}
// Una fila de lista: rango, nombre (y debajo un dato), cifra con % y barra delgada.
function _dashFila(o){
  const cls = 'db-fila' + (o.foto ? ' con-foto' : '') + (o.inactiva ? ' inactiva' : '') + (o.onclick ? ' clic' : '');
  let h = o.onclick ? '<button type="button" class="' + cls + '" onclick="' + o.onclick + '">' : '<div class="' + cls + '">';
  h += '<span class="r">' + (o.rank || '') + '</span>';
  if(o.foto) h += '<span class="f">' + o.foto + '</span>';
  h += '<span class="n"><b' + (o.color ? ' style="color:' + o.color + '"' : '') + '>' + escapeHtml(o.nombre) + '</b>' + (o.sub ? '<small>' + escapeHtml(o.sub) + '</small>' : '') + '</span>';
  if(o.inactiva) h += '<span class="v"><em class="db-sin">Sin actividad</em></span>';
  else h += '<span class="v">' + _dashN(o.valor) + (o.pct !== undefined ? '<small>' + o.pct + '%</small>' : '') + '</span>';
  if(!o.inactiva) h += '<span class="bar"><i style="width:' + Math.max(2, o.barPct || 0) + '%' + (o.barColor ? ';background:' + o.barColor : '') + '"></i></span>';
  h += o.onclick ? '</button>' : '</div>';
  return h;
}
function _dashCab(titulo, extra){ return '<div class="db-cab"><h2>' + titulo + '</h2>' + (extra !== undefined && extra !== '' ? '<small>' + extra + '</small>' : '') + '</div>'; }
function _dashSplit(a, b){
  // a y b: {nombre, valor, pct, color}
  return '<div class="db-split"><div class="db-split-bar" aria-hidden="true"><i style="width:' + a.pct + '%;background:' + a.color + '"></i><i style="width:' + b.pct + '%;background:' + b.color + '"></i></div>'
    + '<div class="db-split-fila"><span><i class="d" style="background:' + a.color + '"></i>' + a.nombre + ' <b>' + _dashN(a.valor) + '</b> · ' + a.pct + '%</span>'
    + '<span><i class="d" style="background:' + b.color + '"></i>' + b.nombre + ' <b>' + _dashN(b.valor) + '</b> · ' + b.pct + '%</span></div></div>';
}

// Chips de período (el <select id="dash-period"> sigue siendo la fuente; va oculto).
function dashPintarPeriodos(){
  const sel = document.getElementById('dash-period');
  const cont = document.getElementById('dash-per');
  if(!sel || !cont) return;
  cont.innerHTML = Array.from(sel.options).map(function(o){
    const on = o.value === sel.value;
    return '<button type="button" class="db-chip' + (on ? ' on' : '') + '" aria-pressed="' + on + '" onclick="dashSetPeriodo(\'' + o.value + '\')">' + o.textContent + '</button>';
  }).join('');
}
function dashSetPeriodo(v){
  const sel = document.getElementById('dash-period');
  if(!sel || sel.value === v) return;
  sel.value = v;
  dashPintarPeriodos();
  reloadDashboard();
}
// Subtítulo: rol · alcance · fechas (región y tienda ya van en sus chips y selector).
function dashSubtitulo(rango){
  const rol = (asesorData && asesorData.rol ? asesorData.rol : 'asesor').toLowerCase();
  const fechas = rango ? dashRangoTexto(rango.desde, rango.hasta) : '';
  const partes = [];
  if(rol === 'regional') partes.push('Regional');
  else if(rol === 'gerente') partes.push('Gerente');
  else if(rol === 'director') partes.push('Director');
  else if(rol === 'director_nacional') partes.push('Dirección Nacional');
  if((rol === 'regional') && !dashState.regionalFiltro && dashState.tiendasAsignadasFiltro){
    const n = dashState.tiendasAsignadasFiltro.length;
    partes.push(n + ' tienda' + (n === 1 ? '' : 's'));
  } else if(rol !== 'regional' && rol !== 'director' && rol !== 'director_nacional' && (asesorData.tienda || asesorData.sucursal)){
    const t = asesorData.tienda || asesorData.sucursal;
    partes.push(typeof invNombreTienda === 'function' ? invNombreTienda(t) : t);
  }
  if(fechas) partes.push(fechas);
  return partes.join(' · ');
}

function renderFeaturesSeccion(stats){
  if(!stats || !stats.features) return '';
  const rol = (asesorData.rol||'asesor').toLowerCase();
  if(rol !== 'regional' && rol !== 'director' && rol !== 'director_nacional') return '';
  const total = stats.total || 0;
  if(total === 0) return '';
  const f = stats.features;
  let h = '';
  // Cotizaciones: con equipo / servicio y pospago / renovación
  const sp = dashSplitServicio(total, f.servicio);
  h += '<section class="db-card">' + _dashCab('Cotizaciones');   // el total ya está arriba
  h += _dashSplit({ nombre: 'Con equipo', valor: sp.equipo, pct: sp.pctEquipo, color: DASH_COLOR.equipo },
                  { nombre: 'Servicio', valor: sp.servicio, pct: sp.pctServicio, color: DASH_COLOR.servicio });
  const pos = f.tipoPospago || 0, ren = f.tipoRenovacion || 0, tt = pos + ren;
  if(tt > 0){
    const pPos = Math.round(pos / tt * 100);
    h += '<div class="db-sep"></div>';
    h += _dashSplit({ nombre: 'Pospago', valor: pos, pct: pPos, color: DASH_COLOR.pospago },
                    { nombre: 'Renovación', valor: ren, pct: 100 - pPos, color: DASH_COLOR.renovacion });
  }
  h += '</section>';
  // Servicios adicionales
  const tile = function(ic, nombre, v){
    const p = dashPct(v, total);
    return '<div class="db-tile"><span>' + ic + nombre + '</span><b>' + _dashN(v) + '</b><em>' + p + '% del total</em><div class="bar"><i style="width:' + Math.max(2, p) + '%"></i></div></div>';
  };
  h += '<section class="db-card">' + _dashCab('Servicios adicionales') + '<div class="db-tiles">'
    + tile(DASH_IC.port, 'Portabilidad', f.conPortabilidad || 0) + tile(DASH_IC.seg, 'Seguro', f.conSeguro || 0)
    + tile(DASH_IC.ctl, 'Control', f.conControl || 0) + tile(DASH_IC.acc, 'Accesorios', f.conAccesorios || 0) + '</div></section>';
  // Top accesorios (solo si hay)
  const topAcc = f.topAccesorios || [];
  if(topAcc.length){
    const mx = topAcc[0][1] || 1;
    h += '<section class="db-card">' + _dashCab('Top accesorios') + '<div class="db-lista">';
    topAcc.forEach(function(e, i){
      const meta = (f.accesoriosMeta || {})[e[0]] || {};
      h += _dashFila({ rank: i + 1, nombre: meta.nombre || e[0].replace(/_/g, ' '), valor: e[1], pct: dashPct(e[1], total), barPct: Math.round(e[1] / mx * 100) });
    });
    h += '</div></section>';
  }
  return h;
}

function renderDashboardManager(data){
  renderChips();
  const s = data.stats;
  const body = document.getElementById('dash-body');
  if(s.total === 0){
    body.innerHTML = '<div class="db-vacio">No hay cotizaciones en este período' + (dashState.regionFiltro || dashState.tiendaFiltro ? ' con los filtros aplicados' : '') + '.</div>';
    return;
  }
  const rolActual = (asesorData.rol || 'asesor').toLowerCase();
  const dias = Object.keys(data.porDia || {}).sort();
  let h = '<div class="db-kpis">';
  h += '<div class="db-kpi"><span>Cotizaciones</span><b>' + _dashN(s.total) + '</b>' + dashSpark(dias.map(function(d){ return (data.porDia[d] || {}).total || 0; })) + '</div>';
  h += '<div class="db-kpi"><span>Asesores activos</span><b>' + _dashN(s.asesoresActivos) + '</b>' + dashSpark(dias.map(function(d){ return (data.porDia[d] || {}).asesoresActivos || 0; })) + '</div>';
  h += '</div>';
  // [v1.9.18] CRM (en pausa: hasCRMAccess es false mientras CRM_STANDBY)
  if(typeof hasCRMAccess !== 'function' || hasCRMAccess()) h += renderCRMSeccion(data.crmStats);
  h += renderFeaturesSeccion(s);

  // Top regiones
  if(!dashState.regionFiltro && rolActual !== 'regional' && s.topRegiones.length){
    const mx = s.topRegiones[0][1] || 1;
    h += '<section class="db-card">' + _dashCab('Top regiones', s.topRegiones.length) + '<div class="db-lista">';
    s.topRegiones.forEach(function(e, i){
      const nombre = e[0].replace(/_/g, ' ');
      h += _dashFila({ rank: i + 1, nombre: nombre, valor: e[1], pct: dashPct(e[1], s.total), barPct: Math.round(e[1] / mx * 100),
        onclick: 'setFiltroRegion(\'' + nombre.replace(/'/g, "\\'") + '\')' });
    });
    h += '</div></section>';
  }

  // Top tiendas (las sin actividad al final)
  if(s.topTiendas.length){
    const mx = s.topTiendas[0] ? (s.topTiendas[0][1] || 1) : 1;
    const expandida = !!dashState.topTiendasExpanded;
    const lista = expandida ? s.topTiendas : s.topTiendas.slice(0, DASH_FILAS_CORTAS);
    const inactivas = s.topTiendas.filter(function(e){ return e[1] === 0; }).length;
    const cuenta = inactivas ? (s.topTiendas.length - inactivas) + ' activas · ' + inactivas + ' sin actividad' : s.topTiendas.length;
    h += '<section class="db-card">' + _dashCab('Top tiendas', cuenta) + '<div class="db-lista">';
    lista.forEach(function(e, i){
      const nombre = e[0].replace(/_/g, ' ');
      const filtrada = dashState.tiendaFiltro && dashState.tiendaFiltro.replace(/_/g, ' ') === nombre;
      const corto = typeof invNombreTienda === 'function' ? invNombreTienda(nombre) : nombre;
      h += _dashFila({ rank: e[1] === 0 ? '' : i + 1, nombre: corto, valor: e[1], pct: dashPct(e[1], s.total), barPct: Math.round(e[1] / mx * 100),
        inactiva: e[1] === 0, onclick: filtrada ? '' : 'setFiltroTienda(\'' + e[0] + '\')' });
    });
    h += '</div>';
    if(s.topTiendas.length > DASH_FILAS_CORTAS){
      h += '<button type="button" class="db-mas" onclick="toggleTopTiendas()">' + (expandida ? 'Ver menos' : 'Ver las ' + s.topTiendas.length) + '</button>';
    }
    h += '</section>';
  }

  // [v1.9.5] Top regionales (directores). [v1.72.6] Cada fila abre su detalle.
  if(data.regionales && data.regionales.length && !dashState.regionalFiltro){
    const regs = data.regionales;
    const activos = regs.filter(function(r){ return r.activo; });
    const mx = activos.length ? (activos[0].cotizaciones || 1) : 1;
    h += '<section class="db-card">' + _dashCab('Top regionales', regs.length) + '<div class="db-lista">';
    regs.forEach(function(r, i){
      h += _dashFila({ rank: r.activo ? i + 1 : '', nombre: r.nombre, sub: (r.region || '—') + ' · ' + r.tiendasCount + ' tiendas', valor: r.cotizaciones,
        barPct: Math.round(r.cotizaciones / mx * 100), inactiva: !r.activo, onclick: 'setFiltroRegional(\'' + escapeHtml(r.attuid) + '\')' });
    });
    h += '</div></section>';
  }

  // Top asesores (+ los del territorio sin cotizaciones)
  let asesores = s.topAsesores.slice();
  let inactivosAs = 0;
  if(data.asesoresTerritorio && Array.isArray(data.asesoresTerritorio)){
    const ya = new Set(s.topAsesores.map(function(e){ return e[0]; }));
    data.asesoresTerritorio.forEach(function(emp){
      if(ya.has(emp.attuid)) return;
      asesores.push([emp.attuid, 0]);
      inactivosAs++;
      if(!s.asesorMeta[emp.attuid]) s.asesorMeta[emp.attuid] = { nombre: emp.nombre, tienda: emp.tienda, region: emp.region };
    });
  }
  if(asesores.length){
    const mx = s.topAsesores.length ? (s.topAsesores[0][1] || 1) : 1;
    const expandido = !!dashState.topAsesoresExpanded;
    const lista = expandido ? asesores : asesores.slice(0, DASH_FILAS_CORTAS);
    const cuenta = inactivosAs ? (asesores.length - inactivosAs) + ' activos · ' + inactivosAs + ' sin actividad' : asesores.length;
    h += '<section class="db-card" id="dash-asesores">' + _dashCab('Top asesores', cuenta) + '<div class="db-lista">';
    lista.forEach(function(e, i){
      const meta = s.asesorMeta[e[0]] || {};
      const tienda = meta.tienda ? (typeof invNombreTienda === 'function' ? invNombreTienda(meta.tienda) : meta.tienda) : '';
      h += _dashFila({ rank: e[1] === 0 ? '' : i + 1, nombre: meta.nombre || e[0], sub: tienda, valor: e[1], pct: dashPct(e[1], s.total),
        barPct: Math.round(e[1] / mx * 100), inactiva: e[1] === 0, onclick: e[1] === 0 ? '' : 'showAsesorDetail(\'' + e[0] + '\',' + e[1] + ')' });
    });
    h += '</div>';
    if(asesores.length > DASH_FILAS_CORTAS){
      h += '<button type="button" class="db-mas" onclick="toggleTopAsesores()">' + (expandido ? 'Ver menos' : 'Ver los ' + asesores.length) + '</button>';
    }
    h += '</section>';
  }

  // Top equipos y top planes (en escritorio, lado a lado)
  h += '<div class="db-dos">';
  h += '<section class="db-card">' + _dashCab('Top equipos');
  if(s.topEquipos.length){
    const mx = s.topEquipos[0][1] || 1;
    const cat = (typeof CAT !== 'undefined') ? CAT.ios.concat(CAT.android) : [];
    h += '<div class="db-lista">';
    s.topEquipos.forEach(function(e, i){
      const d = cat.find(function(x){ return x.id === e[0]; });
      const meta = s.equipoMeta[e[0]] || {};
      h += _dashFila({ rank: i + 1, nombre: d ? d.name : (meta.nombre || e[0]), sub: d ? d.storage : '', valor: e[1], pct: dashPct(e[1], s.total),
        barPct: Math.round(e[1] / mx * 100), foto: (d && typeof imgI === 'function') ? imgI(d.id, '') : '' });
    });
    h += '</div>';
  } else h += '<div class="db-nota">Sin datos</div>';
  h += '</section>';
  h += '<section class="db-card">' + _dashCab('Top planes');
  if(s.topPlanes.length){
    const mx = s.topPlanes[0][1] || 1;
    h += '<div class="db-lista">';
    s.topPlanes.forEach(function(e, i){
      const nombre = e[0].replace(/_/g, ' ');
      h += _dashFila({ rank: i + 1, nombre: nombre, valor: e[1], pct: dashPct(e[1], s.total), barPct: Math.round(e[1] / mx * 100), barColor: _dashColorPlan(nombre) });
    });
    h += '</div>';
  } else h += '<div class="db-nota">Sin datos</div>';
  h += '</section></div>';

  h += renderHeatmapHTML(data);
  body.innerHTML = h;
}

// [v1.9.9] Actividad por hora del territorio (si no hay datos del territorio, la nacional).
function renderHeatmapHTML(data){
  const rol = (asesorData && asesorData.rol ? asesorData.rol : 'asesor').toLowerCase();
  let porHora = {};
  let nacional = false;
  const phf = (data.stats && data.stats.porHoraFiltrado) || null;
  let suma = 0;
  if(phf) for(let x = 0; x < 24; x++) suma += (phf[x] || 0);
  if(suma > 0) porHora = phf;
  else {
    nacional = true;
    const pdh = data.porDowHora || {};
    for(let x = 0; x < 24; x++){ let t = 0; for(let dow = 0; dow < 7; dow++) t += (pdh[dow] || {})[x] || 0; porHora[x] = t; }
  }
  const r = dashHoras(porHora);
  if(r.total === 0) return '';
  const hh = function(x){ return (x < 10 ? '0' + x : x) + ':00'; };
  let h = '<section class="db-card">' + _dashCab('Actividad por hora', (nacional && (rol === 'regional' || rol === 'director')) ? 'Nacional' : '');
  h += '<div class="db-horas">';
  r.cols.forEach(function(c){
    const etiqueta = (r.cols.length > 14 && c.h % 2) ? '' : c.h;   // con muchas columnas, una sí y otra no
    h += '<div title="' + hh(c.h) + ' · ' + _dashN(c.v) + '"><i class="' + (c.pico ? 'pico' : '') + '" style="height:' + Math.max(4, Math.round(c.v / r.max * 92)) + 'px"></i><span>' + etiqueta + '</span></div>';
  });
  h += '</div>';
  h += '<div class="db-nota">Hora pico <b>' + hh(r.pico) + '</b> · ' + _dashN(r.max) + ' cotizaciones</div>';
  h += '</section>';
  return h;
}

function renderMiActividad(data){
  renderChips();
  const body = document.getElementById('dash-body');
  const yo = asesorData.attuid;
  const s = data.stats;
  // [v1.10.18] Misma limpieza de llaves que registrarCotizacion
  const _k = function(str){ return String(str || '').replace(/[\/\.\[\]\$#\*~`]/g, '_').replace(/\s+/g, '_'); };
  const _cacheC = (function(){
    const entry = dashCache[data.rango.dias.join(',')];
    return (entry && entry.data) ? entry.data : (entry || {});
  })();
  const miCount = data.rango.dias.length > 0 ? ((_cacheC.asesor || {})[yo] || 0) : 0;
  // [v1.10.18] "En la tienda" = total de LA TIENDA del asesor, no el nacional.
  const miTienda = asesorData.tienda || asesorData.sucursal || '';
  const miTiendaCount = (data.rango.dias.length > 0 && miTienda) ? ((_cacheC.tienda || {})[_k(miTienda)] || 0) : 0;
  let h = '<div class="db-kpis"><div class="db-kpi"><span>Mis cotizaciones</span><b>' + _dashN(miCount) + '</b></div>'
    + '<div class="db-kpi"><span>En la tienda</span><b>' + _dashN(miTiendaCount) + '</b></div></div>';
  if(miCount === 0){
    body.innerHTML = h + '<div class="db-vacio">Aún no tienes cotizaciones en este período.</div>';
    return;
  }
  h += '<div class="db-dos">';
  h += '<section class="db-card">' + _dashCab('Equipos top', 'global') + '<div class="db-lista">';
  const mxE = s.topEquipos.length ? (s.topEquipos[0][1] || 1) : 1;
  s.topEquipos.slice(0, 5).forEach(function(e, i){
    const meta = s.equipoMeta[e[0]] || {};
    h += _dashFila({ rank: i + 1, nombre: meta.nombre || e[0], valor: e[1], barPct: Math.round(e[1] / mxE * 100) });
  });
  h += '</div></section>';
  h += '<section class="db-card">' + _dashCab('Planes top') + '<div class="db-lista">';
  const mxP = s.topPlanes.length ? (s.topPlanes[0][1] || 1) : 1;
  s.topPlanes.slice(0, 5).forEach(function(e, i){
    const nombre = e[0].replace(/_/g, ' ');
    h += _dashFila({ rank: i + 1, nombre: nombre, valor: e[1], barPct: Math.round(e[1] / mxP * 100), barColor: _dashColorPlan(nombre) });
  });
  h += '</div></section></div>';
  body.innerHTML = h;
}

// [v1.73.33] Las gráficas de Chart.js (sparklines y dona de planes) se fueron con la
// piel nueva: la tendencia va en SVG (dashSpark) y Top planes es una lista.


function showAsesorDetail(attuid, count){
  // [v1.8.9] Reescritura completa: construir el modal desde cero con
  // createElement y estilos inline, ignorando el HTML precargado.
  // El modal anterior (asesor-detail-overlay) tenía problemas de stacking
  // que no logramos diagnosticar incluso con z-index al máximo.
  
  // Primero remover cualquier instancia previa para no acumular
  const previo = document.getElementById('ad-overlay-dyn');
  if(previo) previo.remove();
  
  // [v1.9.13 fix 2] dashCache ahora guarda {data, ts}
  const firstKey = Object.keys(dashCache)[0];
  const c = firstKey ? (dashCache[firstKey].data || dashCache[firstKey]) : null;
  const meta = (c && c.asesorMeta && c.asesorMeta[attuid]) || {};
  
  // Construir overlay
  const ov = document.createElement('div');
  ov.id = 'ad-overlay-dyn';
  ov.style.cssText = [
    'position:fixed',
    'top:0','left:0','right:0','bottom:0',
    'background:rgba(0,0,0,0.65)',
    'z-index:2147483647',
    'display:flex',
    'align-items:flex-end',
    'justify-content:center',
    'overflow:hidden'
  ].join(';');
  
  // Modal card
  const modal = document.createElement('div');
  modal.style.cssText = [
    'background:var(--surface)',
    'color:var(--label)',
    'border-radius:18px 18px 0 0',
    'width:100%',
    'max-width:500px',
    'max-height:80vh',
    'overflow-y:auto',
    'padding:18px',
    'box-shadow:0 -4px 20px rgba(0,0,0,0.3)'
  ].join(';');
  modal.onclick = function(e){ e.stopPropagation(); };
  
  // Header
  const header = document.createElement('div');
  header.style.cssText = 'display:flex;align-items:flex-start;justify-content:space-between;margin-bottom:14px;gap:10px';
  
  const titleBox = document.createElement('div');
  titleBox.style.cssText = 'flex:1;min-width:0';
  
  const name = document.createElement('div');
  name.style.cssText = 'font-size:17px;font-weight:700;line-height:1.2;margin-bottom:4px';
  name.textContent = meta.nombre || attuid;
  
  const metaLine = document.createElement('div');
  metaLine.style.cssText = 'font-size:12px;color:var(--label3);line-height:1.3';
  metaLine.textContent = (meta.tienda||'') + ' · ' + (meta.region||'') + ' · ' + attuid;
  
  titleBox.appendChild(name);
  titleBox.appendChild(metaLine);
  
  const closeBtn = document.createElement('button');
  closeBtn.textContent = '✕';
  closeBtn.style.cssText = [
    'background:none','border:none','font-size:22px','cursor:pointer',
    'color:var(--label3)','padding:0 4px','flex-shrink:0','line-height:1'
  ].join(';');
  closeBtn.onclick = function(){ ov.remove(); document.body.style.overflow=''; };
  
  header.appendChild(titleBox);
  header.appendChild(closeBtn);
  
  // Body
  const body = document.createElement('div');
  body.innerHTML = 
    '<div style="background:linear-gradient(135deg,#007AFF,#5856D6);color:#fff;border-radius:14px;padding:16px;text-align:center">' +
    '<div style="font-size:11px;text-transform:uppercase;letter-spacing:1px;opacity:0.85;margin-bottom:6px">Cotizaciones en el período</div>' +
    '<div style="font-size:38px;font-weight:800;line-height:1">' + count + '</div>' +
    '</div>' +
    '<div style="font-size:12px;color:var(--label3);text-align:center;margin-top:14px">Detalle por cotización individual en próxima versión.</div>';
  
  modal.appendChild(header);
  modal.appendChild(body);
  ov.appendChild(modal);
  
  // Click fuera del modal = cerrar
  ov.onclick = function(e){
    if(e.target === ov){
      ov.remove();
      document.body.style.overflow='';
    }
  };
  
  // Insertar al final del body
  document.body.appendChild(ov);
  document.body.style.overflow='hidden';
}

function closeAsesorDetail(){
  // [v1.8.9] Compatibilidad con el botón viejo si existe
  const dyn = document.getElementById('ad-overlay-dyn');
  if(dyn) dyn.remove();
  const old = document.getElementById('asesor-detail-overlay');
  if(old){ old.classList.remove('show'); old.style.cssText=''; }
  document.body.style.overflow='';
}

// ═══════════════════════════════════════════════════════════════════════════
// v1.10.0 — ASISTENTE IA (Gemini + RAG sobre catálogo real)
// ═══════════════════════════════════════════════════════════════════════════
// Sólo visible para ATTUIDs en AI_ALLOWED_ATTUIDS. API key en localStorage.
// Privacy: la key NO viaja a GitHub ni al servidor de Anthropic. Sólo al
// endpoint de Google AI Studio desde el navegador del usuario.

const AI_ALLOWED_ATTUIDS = ['DC499W', 'PMARQUEZ', 'ADMIN_PM'];
const AI_LS_KEY = 'techguide_gemini_key_v1';
const AI_MODEL = 'gemini-2.5-flash-lite';  // free tier: 15 RPM, 1000 RPD
const AI_API_URL = 'https://generativelanguage.googleapis.com/v1beta/models/' + AI_MODEL + ':generateContent';
let aiChatHistory = []; // [{role:'user'|'model', text:'...'}]
let aiIsSending = false;

// [v1.10.4] CAPACIDADES DE LA APP — siempre se incluye en el contexto.
// ANTES (v1.10.2-3): la IA sólo conocía equipos y planes, así que cuando un
// asesor preguntaba "cómo agrego un accesorio" la IA alucinaba que "no existe
// esa función" cuando SÍ EXISTE. Ahora le damos el inventario completo de
// capacidades para que pueda guiar correctamente al asesor.
const AI_APP_CAPABILITIES = {
  flujo_cotizacion: [
    "Desde la ficha del equipo, el asesor selecciona PLAN (Azul 1-3, Plata, Oro, Black, Platino, Platino +, Titanio) y PLAZO (24, 30 o 36 meses). Titanio maneja plazo de 30 meses desde el esquema de agosto 2026 (antes 24). Platino + ($1,299) solo a 36 meses y con equipo participante; sustituye a Diamante, que dejó de venderse el 19 de noviembre de 2026.",
    "Tap en 'Cotizar' abre el modal donde el asesor configura: enganche (0/10/20/30/40/50% o monto personalizado), rentas en garantía (0-3), depósito de garantía, portabilidad, seguro AT&T Protección, control AT&T.",
    "Puede agregar el nombre del cliente para que el WhatsApp salga personalizado.",
    "La cotización se envía por 2 canales: TEXTO (mensaje de WhatsApp con formato) o IMAGEN (flyer profesional generado, se comparte o descarga).",
    "Después de enviar, se ofrece guardar al cliente en CRM para seguimiento."
  ],
  accesorios: {
    descripcion: "TechGuide TIENE catálogo de 38 accesorios que el asesor puede AGREGAR a cualquier cotización.",
    como_agregar: "En la ficha del equipo hay una sección/tab de 'Accesorios' donde se ven los compatibles. Se tocan para agregarlos al carrito y aparecen en la cotización final.",
    categorias: ["cables (Lightning, USB-C)", "cargadores PD25W/PD35W de pared y carro", "fundas (Speck, Tech21, Nomad, QuikCell)", "vidrios templados 9H y micas líquidas"],
    marcas: ["QuikCell", "Speck", "Tech21", "Nomad"],
    compatibilidad: "Cada accesorio tiene compat[] que indica qué equipos lo soportan. Algunos son 'all' (universal).",
    comision: "Los accesorios ALPHACOMM (QuikCell, Speck, Tech21, Nomad) pagan 10% de su valor; otras marcas, 2%."
  },
  calculadora_presupuesto: {
    descripcion: "Pantalla 'Calculadora' (botón en home) donde el cliente/asesor ingresa un monto y la app filtra equipos cuyo enganche es <= a ese presupuesto.",
    util_para: "Cliente que dice 'tengo $X para empezar', el asesor entra a la calculadora, mete $X y ve qué equipos puede llevar."
  },
  comparador: {
    descripcion: "Botón '+ Comparar' en cualquier ficha permite agregar ese equipo a una lista para comparar lado a lado hasta 4 equipos.",
    util_para: "Cuando el cliente duda entre 2-3 modelos, el asesor los pone en comparación y se muestran specs, precios por plan, sell points."
  },
  crm_clientes: {
    descripcion: "Sección 'Mis clientes & seguimiento' (visible en home si el asesor tiene CRM habilitado).",
    util_para: "Guardar cliente después de cotizar, marcar estatus (interesado, en proceso, cerrado, perdido), agregar notas, fecha de seguimiento.",
    nota: "Requiere acceso CRM autorizado (DC499W lo tiene; otros asesores según su rol o tienda)."
  },
  portabilidad: {
    descripcion: "Si el cliente porta un número de otra compañía a AT&T, recibe descuento de 20% en su renta mensual durante los primeros 6 meses (esquema vigente desde agosto 2026; antes eran 12). Aplica de Azul 1 a Platino con smartphone nuevo, e incluye condonación del cargo por activación y TikTok ilimitado.",
    excepcion_titanio: "En plan Titanio el descuento es del 10%, no 20%.",
    excepcion_platino_mas: "Platino + no convive con la promoción de portabilidad."
  },
  seguro_proteccion: {
    descripcion: "Seguro AT&T Protección, cubre pantalla rota, daño líquido, robo con violencia.",
    como_agregar: "Toggle 'Seguro' en el modal de cotización.",
    nota: "El costo varía según precio de contado del equipo."
  },
  plan_control: {
    descripcion: "Plan Control AT&T — control parental y servicios extra.",
    como_agregar: "Toggle 'Control' en el modal de cotización.",
    nota: "Tiene un precio fijo mensual adicional."
  },
  bundles: {
    descripcion: "Algunos equipos vienen con accesorios de regalo (NO los accesorios del catálogo de venta, sino bundles del fabricante).",
    ejemplos: "Honor Magic 8 Lite viene con audífonos Honor, Redmi Note 15 Pro viene con Buds 6 Active + Smart Band 9, etc.",
    importante: "El bundle ya está incluido en el precio del equipo, NO es un accesorio adicional que pagas."
  },
  top_deals_top_comm: {
    descripcion: "Pantalla 'Top Comisión' (atajo en home) muestra los equipos donde el asesor gana más comisión.",
    util_para: "Estrategia comercial: si el cliente no tiene preferencia clara de equipo, el asesor puede sugerir uno del Top Deals para maximizar su comisión."
  },
  flash_offers: {
    descripcion: "Promos por tiempo limitado (FUTURE_PRICES con fechas start/end activas hoy).",
    estado: "Si hay promos vigentes vienen en el array 'promos_vigentes' del contexto fresco."
  },
  envio_whatsapp: {
    descripcion: "Al final del modal de cotización, 2 botones:",
    boton_texto: "Genera mensaje de WhatsApp con formato (emojis, negritas) y abre wa.me",
    boton_imagen: "Genera un flyer profesional PNG y lo comparte o descarga"
  }
};

function aiCanShow(){
  if(!asesorData || !asesorData.attuid) return false;
  return AI_ALLOWED_ATTUIDS.indexOf(String(asesorData.attuid).toUpperCase()) >= 0;
}

function aiUpdateBubbleVisibility(){
  const b = document.getElementById('ai-bubble');
  if(!b) return;
  b.style.display = aiCanShow() ? 'flex' : 'none';
}

function aiGetKey(){
  try{ return localStorage.getItem(AI_LS_KEY) || ''; }catch(e){ return ''; }
}
function aiSetKey(k){
  try{ localStorage.setItem(AI_LS_KEY, k.trim()); return true; }catch(e){ return false; }
}
function aiClearKey(){
  try{ localStorage.removeItem(AI_LS_KEY); }catch(e){}
}

function aiOpenChat(){
  if(!aiCanShow()) return;
  document.getElementById('ai-modal').classList.add('show');
  document.body.style.overflow = 'hidden';
  aiRenderInitial();
  setTimeout(function(){
    const inp = document.getElementById('ai-input');
    if(inp && aiGetKey()) inp.focus();
  }, 250);
}

function aiCloseChat(){
  document.getElementById('ai-modal').classList.remove('show');
  document.body.style.overflow = '';
}

function aiRenderInitial(){
  const body = document.getElementById('ai-chat-body');
  if(!body) return;
  // Si no hay key → mostrar gate
  if(!aiGetKey()){
    body.innerHTML = '<div class="ai-key-gate">'
      +'<h3>Configurar Gemini</h3>'
      +'<p>Antes de empezar, necesitas una API key gratis de Google AI Studio. Se guarda <strong>sólo en este dispositivo</strong>, nunca se sube a GitHub.</p>'
      +'<ol>'
      +'<li>Abre <a href="https://aistudio.google.com/apikey" target="_blank" rel="noopener">aistudio.google.com/apikey</a></li>'
      +'<li>Inicia sesión con tu cuenta Google</li>'
      +'<li>Toca <strong>"Create API key"</strong></li>'
      +'<li>Copia y pega aquí abajo ↓</li>'
      +'</ol>'
      +'<input id="ai-key-input" type="password" placeholder="AIzaSy..." autocomplete="off" spellcheck="false" />'
      +'<button onclick="aiSaveKeyAndStart()">Guardar y empezar</button>'
      +'<div class="ai-key-help">💡 Plan gratuito: 1,000 preguntas/día, sin tarjeta. La key se guarda en localStorage de este navegador.</div>'
      +'</div>';
    return;
  }
  // Si ya hay historial, renderizarlo
  if(aiChatHistory.length > 0){
    aiRenderHistory();
    return;
  }
  // Saludo inicial
  body.innerHTML = '';
  aiAppendMsg('ai', ((asesorData&&asesorData.name)?'¡Hola '+String(asesorData.name).trim().split(' ')[0]+'! ':'¡Hola! ')+'Soy tu asistente de TechGuide. Puedo ayudarte con:\n\n• Dudas sobre planes (Azul a Titanio)\n• Recomendaciones de equipo por presupuesto\n• Promos vigentes y bundles\n• Cómo explicar conceptos al cliente\n• Manejo de objeciones\n\n¿En qué te ayudo?');
}

function aiSaveKeyAndStart(){
  const inp = document.getElementById('ai-key-input');
  if(!inp) return;
  const k = (inp.value||'').trim();
  if(k.length < 20 || !k.startsWith('AIza')){
    alert('La key no parece válida. Debe empezar con "AIza" y tener al menos 20 caracteres.');
    return;
  }
  aiSetKey(k);
  aiRenderInitial();
  setTimeout(function(){ document.getElementById('ai-input').focus(); }, 100);
}

function aiAppendMsg(role, text){
  const body = document.getElementById('ai-chat-body');
  if(!body) return;
  const div = document.createElement('div');
  div.className = 'ai-msg ai-msg-' + (role === 'user' ? 'user' : role === 'sys' ? 'sys' : role === 'err' ? 'err' : 'ai');
  // Render simple markdown: **bold**, `code`, saltos de línea
  let html = aiEscapeHtml(text)
    .replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>')
    .replace(/`([^`]+)`/g, '<code>$1</code>')
    .replace(/\n/g, '<br>');
  div.innerHTML = html;
  body.appendChild(div);
  body.scrollTop = body.scrollHeight;
}

function aiAppendLoading(){
  const body = document.getElementById('ai-chat-body');
  if(!body) return null;
  const div = document.createElement('div');
  div.className = 'ai-msg-loading';
  div.id = 'ai-loading-msg';
  div.innerHTML = '<span></span><span></span><span></span>';
  body.appendChild(div);
  body.scrollTop = body.scrollHeight;
  return div;
}

function aiEscapeHtml(s){
  return String(s).replace(/[&<>"']/g, function(c){
    return {'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c];
  });
}

function aiRenderHistory(){
  const body = document.getElementById('ai-chat-body');
  if(!body) return;
  body.innerHTML = '';
  for(let i=0; i<aiChatHistory.length; i++){
    const m = aiChatHistory[i];
    aiAppendMsg(m.role === 'user' ? 'user' : 'ai', m.text);
  }
}

// ─── RAG: extraer contexto fresco del catálogo según la pregunta ──────────
// [v1.10.2] Fixes: detección con word boundaries (evita "oro" en "motorola",
// "plata" como adjetivo, "24" en años); presupuesto vs plazo con contexto;
// comparativas combinan match-por-nombre + marca; preguntas no-equipo no
// gastan tokens trayendo catálogo completo.
function aiBuildRAGContext(question){
  // Normalizar: lowercase, quitar signos, espacios uniformes
  const qRaw = question.toLowerCase().replace(/[¿?¡!,.()]/g,' ').replace(/\s+/g,' ').trim();
  // qSp con espacios a los lados → permite usar indexOf(' palabra ') como word boundary simple
  const qSp = ' ' + qRaw + ' ';
  const ctx = {
    plans: [],
    equipos: [],
    accesorios: [],   // [v1.10.4] sólo se llena si la pregunta menciona accesorios
    promos_vigentes: [],
    app_capacidades: null,  // [v1.10.4] se llena selectivamente según intent
    interpretacion: {},
    fecha_hoy: new Date().toISOString().slice(0,10)
  };

  // 1) Info de planes (siempre)
  if(typeof PLANS_DATA !== 'undefined'){
    ctx.plans = PLANS_DATA.map(function(p){
      return { nombre: p.name, renta_mensual: p.renta };
    });
  }

  // Helper: word-boundary check robusto.
  function hasWord(haystack, needle){
    // needle puede contener espacios (ej "azul 1"); en ese caso buscamos como frase rodeada de no-letra
    const re = new RegExp('(^|[^a-záéíóúñü0-9])' + needle.replace(/[.*+?^${}()|[\]\\]/g,'\\$&') + '($|[^a-záéíóúñü0-9])', 'i');
    return re.test(haystack);
  }

  // 2) Detectar plan mencionado — con contexto (palabra "plan" cerca, o nombre precedido por preposición)
  // [v1.10.2 BUG #1 FIX] "cliente con plata" ya NO dispara plan Plata.
  // Sólo se acepta plan si:
  //   a) la palabra "plan" aparece antes del nombre (a corta distancia), o
  //   b) el nombre va acompañado de "36/30/24 meses" o "del/en plan"
  let planFiltro = null;
  const planNombres = [
    {alias:['azul 1','azul1','plan azul 1'], plan:'Azul 1'},
    {alias:['azul 2','azul2','plan azul 2'], plan:'Azul 2'},
    {alias:['azul 3','azul3','plan azul 3'], plan:'Azul 3'},
    {alias:['plata'],     plan:'Plata'},
    {alias:['oro'],       plan:'Oro'},
    {alias:['black','negro'],   plan:'Black'},
    {alias:['platino +','platino+','platino plus'], plan:'Platino +'},
    {alias:['platino'],   plan:'Platino'},
    {alias:['titanio'],   plan:'Titanio'}
  ];
  // Patrones que CONFIRMAN intención de plan: "plan X", "en X", "del X", "X de 24/30/36"
  function esContextoDePlan(alias){
    const escapedAlias = alias.replace(/[.*+?^${}()|[\]\\]/g,'\\$&');
    // "plan X" o "plan-X" cualquier separación
    if(new RegExp('plan\\s+' + escapedAlias + '\\b', 'i').test(qRaw)) return true;
    // "en X", "del X", "al X" + límite de palabra
    if(new RegExp('\\b(en|del|al)\\s+' + escapedAlias + '\\b', 'i').test(qRaw)) return true;
    // "X 24/30/36" o "X de 24/30/36 meses"
    if(new RegExp('\\b' + escapedAlias + '\\s+(de\\s+)?(24|30|36)\\b', 'i').test(qRaw)) return true;
    // "X meses" inverso (raro pero permitido)
    if(new RegExp('\\b' + escapedAlias + '\\s+meses', 'i').test(qRaw)) return true;
    return false;
  }
  // Excepciones: si el nombre es muy distintivo (Diamante, Platino, Titanio, Black, Azul N),
  // word-boundary basta porque rara vez son palabras comunes.
  const planesDistintivos = ['azul 1','azul 2','azul 3','azul1','azul2','azul3','plan azul 1','plan azul 2','plan azul 3','platino +','platino+','platino plus','platino','titanio','black','negro'];
  for(let i=0; i<planNombres.length && !planFiltro; i++){
    const def = planNombres[i];
    for(let j=0; j<def.alias.length; j++){
      const al = def.alias[j];
      if(!hasWord(qSp, al)) continue;
      // Si el alias es distintivo, aceptamos directamente
      if(planesDistintivos.indexOf(al) >= 0){ planFiltro = def.plan; break; }
      // Si no es distintivo (plata, oro), requerir contexto de plan
      if(esContextoDePlan(al)){ planFiltro = def.plan; break; }
    }
  }
  if(planFiltro) ctx.interpretacion.plan = planFiltro;

  // 3) Detectar plazo mencionado — sólo si va con palabra "meses/plazo/m"
  // [v1.10.2 BUG #5 FIX] Antes "2024" o "$2400" podían disparar plazo 24.
  let plazoFiltro = null;
  const plazoMatch = qRaw.match(/\b(24|30|36)\b\s*(meses|mes|m\b|plazo)/);
  if(plazoMatch){
    plazoFiltro = plazoMatch[1];
  }else{
    // o "a X meses"/"de X meses"/"en X meses"
    const inverso = qRaw.match(/\b(a|de|en|por)\s+(24|30|36)\b/);
    if(inverso) plazoFiltro = inverso[2];
  }
  if(plazoFiltro) ctx.interpretacion.plazo = plazoFiltro;

  // 4) Detectar presupuesto — requiere CONTEXTO de dinero
  // [v1.10.2 BUG #2 FIX] Antes "24 meses" capturaba presupuesto 24000 con el regex laxo.
  // Aceptamos sólo si va acompañado de: $, "pesos", "mxn", "enganche", "presupuesto",
  // "inicial", "pago", "tengo", "cuento con", "dispongo".
  let presupuestoMax = null;
  const palabrasNum = {'mil':1000,'dos mil':2000,'tres mil':3000,'cuatro mil':4000,'cinco mil':5000,'seis mil':6000,'siete mil':7000,'ocho mil':8000,'nueve mil':9000,'diez mil':10000,'quince mil':15000,'veinte mil':20000,'treinta mil':30000};
  const ctxDinero = '(pesos?|mxn|engache|enganche|presupuesto|inicial|de\\s+pago|de\\s+entrada|tengo|cuento\\s+con|dispongo|de\\s+presupuesto)';
  // Regex de número monetario. La normalización inicial convirtió comas en
  // espacios ($15,000 → $15 000), así que aceptamos ambos separadores.
  // PRIORIZA agrupados "1,500" / "15 000" / "15,000" sobre dígitos sueltos cortos.
  const NUM_MONEY = '(\\d{1,3}(?:[,\\s]\\d{3})+|\\d{3,6})';

  function parseMoney(s){
    const cleaned = String(s).replace(/[\s,]/g,'');
    const n = parseInt(cleaned, 10);
    return isNaN(n) ? null : n;
  }

  // Patrón 1: $ explícito ("$1000", "$15,000", "$3,500")
  let mDolar = qRaw.match(new RegExp('\\$\\s*'+NUM_MONEY+'(?!\\d)'));
  if(mDolar){
    presupuestoMax = parseMoney(mDolar[1]);
  }
  // Patrón 2: número + contexto de dinero ("3000 pesos", "3000 de enganche", "5000 enganche")
  if(!presupuestoMax){
    const mNumCtx = qRaw.match(new RegExp('\\b'+NUM_MONEY+'(?!\\d)\\s+(de\\s+)?'+ctxDinero));
    if(mNumCtx) presupuestoMax = parseMoney(mNumCtx[1]);
  }
  // Patrón 3: contexto + número ("presupuesto de 5000", "enganche 3000")
  if(!presupuestoMax){
    const mCtxNum = qRaw.match(new RegExp(ctxDinero+'\\s+(de\\s+)?'+NUM_MONEY+'(?!\\d)'));
    if(mCtxNum) presupuestoMax = parseMoney(mCtxNum[3]);
  }
  // Patrón 4: "X mil" / "X k"
  if(!presupuestoMax){
    const mMil = qRaw.match(/\b(\d+)\s*mil\b/);
    if(mMil) presupuestoMax = parseInt(mMil[1], 10) * 1000;
  }
  if(!presupuestoMax){
    const mK = qRaw.match(/\b(\d+)\s*k\b/);
    if(mK) presupuestoMax = parseInt(mK[1], 10) * 1000;
  }
  // Patrón 5: palabras numerales ("tres mil", "diez mil")
  // [v1.10.2 fix] Ordenar por longitud descendente para que "tres mil" matchee
  // antes que "mil" suelto.
  if(!presupuestoMax){
    const claves = Object.keys(palabrasNum).sort(function(a,b){ return b.length - a.length; });
    for(let i=0; i<claves.length; i++){
      const p = claves[i];
      if(qRaw.indexOf(p) >= 0){ presupuestoMax = palabrasNum[p]; break; }
    }
  }
  // Sanity check: presupuesto realista entre $500 y $100,000
  if(presupuestoMax && (presupuestoMax < 500 || presupuestoMax > 100000)) presupuestoMax = null;
  if(presupuestoMax) ctx.interpretacion.presupuesto_max = presupuestoMax;

  // 5) Intención "barato" / "enganche bajo"
  const buscaBarato = /\b(barato|baratos|barata|baratas|mas bajo|m[aá]s bajo|enganche bajo|econ[oó]micos?|accesibles?|incluidos?|gratis|sin\s+costo)\b/.test(qRaw);

  // 6) Intención "recomendar" / "qué equipos"
  // [v1.10.2 BUG #4 FIX] Quitamos "hay" (falso positivo en "qué planes hay", "hay seguro").
  const buscaRecomendar = /\b(recomienda|recomiendas|recomi[eé]ndame|qu[eé]\s+equipo|qu[eé]\s+equipos|cu[aá]les|cu[aá]l\s+equipo|opciones?|sug[ie][rl]e[a-z]*|conviene|me\s+conviene|qu[eé]\s+tienes|qu[eé]\s+manejas|qu[eé]\s+modelos?)\b/.test(qRaw);

  // 7) Pregunta sobre promociones / vigentes
  const preguntaPromos = /\b(promo|promos|promoci[oó]n|promociones|vigentes?|ofertas?|descuentos?|esta\s+semana|este\s+mes|hoy)\b/.test(qRaw);

  // 8) Detectar marca — con word boundary (BUG #3 FIX: "oro" no se confunde con "motorola")
  const marcasAliases = [
    {alias:'samsung', marca:'SAMSUNG'},
    {alias:'galaxy', marca:'SAMSUNG'},
    {alias:'iphone', marca:'APPLE'},
    {alias:'apple',  marca:'APPLE'},
    {alias:'motorola', marca:'MOTOROLA'},
    {alias:'moto',   marca:'MOTOROLA'},
    {alias:'xiaomi', marca:'XIAOMI'},
    {alias:'redmi',  marca:'XIAOMI'},
    {alias:'honor',  marca:'HONOR'},
    {alias:'oppo',   marca:'OPPO'},
    {alias:'pixel',  marca:'GOOGLE'},
    {alias:'google', marca:'GOOGLE'}
  ];
  let marcaFiltro = null;
  for(let i=0; i<marcasAliases.length && !marcaFiltro; i++){
    if(hasWord(qSp, marcasAliases[i].alias)){
      marcaFiltro = marcasAliases[i].marca;
    }
  }
  if(marcaFiltro) ctx.interpretacion.marca = marcaFiltro;

  ctx.interpretacion.busca_barato = buscaBarato;
  ctx.interpretacion.busca_recomendar = buscaRecomendar;
  ctx.interpretacion.pregunta_promos = preguntaPromos;

  // ── PROMOS VIGENTES ──
  if(typeof FUTURE_PRICES !== 'undefined'){
    const hoy = ctx.fecha_hoy;
    Object.keys(FUTURE_PRICES).forEach(function(id){
      const p = FUTURE_PRICES[id];
      if(p.start && p.end && hoy >= p.start && hoy <= p.end){
        const dev = aiFindDevice(id);
        ctx.promos_vigentes.push({
          equipo_id: id,
          equipo_nombre: dev ? dev.name : id,
          vigencia: p.start + ' al ' + p.end
        });
      }
    });
  }

  // ── DETECCIÓN POR NOMBRE (equipos mencionados explícitamente) ──
  const equiposDetectadosPorNombre = new Set();
  if(typeof CAT !== 'undefined'){
    const todos = (CAT.ios||[]).concat(CAT.android||[]);
    todos.forEach(function(d){
      const nameL = (d.name||'').toLowerCase();
      const idL = (d.id||'').toLowerCase();
      if(nameL && qRaw.indexOf(nameL) >= 0){ equiposDetectadosPorNombre.add(d.id); return; }
      if(idL && qRaw.indexOf(idL) >= 0){ equiposDetectadosPorNombre.add(d.id); return; }
      const palabras = nameL.split(/\s+/).filter(function(w){ return w.length >= 3; });
      let hits = 0;
      palabras.forEach(function(w){ if(qRaw.indexOf(w) >= 0) hits++; });
      if(palabras.length >= 2 && hits >= 2) equiposDetectadosPorNombre.add(d.id);
      else if(palabras.length === 1 && hits === 1 && palabras[0].length >= 5) equiposDetectadosPorNombre.add(d.id);
    });
  }

  // [v1.10.4] DETECCIÓN DE INTENT SOBRE FUNCIONALIDADES DE LA APP.
  // Estas intenciones NO requieren equipos del catálogo, sino info de la app.
  // Si se detectan, incluimos AI_APP_CAPABILITIES en el contexto y opcionalmente
  // accesorios o secciones específicas.
  const intentAccesorios = /\b(acceso[rl]ios?|funda|fundas|cargador|cargadores|cable|cables|vidrio|vidrios|mica|micas|protector|protectores|case|cases|carga\s+r[aá]pida)\b/.test(qRaw);
  const intentComoUsar  = /\b(c[oó]mo\s+(agrego|agregar|hago|hacer|cotizo|cotizar|uso|usar|pongo|poner|registr[ao]|guardo|guardar|comparo|comparar|configur[ao]|edit[ao])|d[oó]nde\s+(est[aá]|encuentro|veo)|para\s+qu[eé]\s+sirve|qu[eé]\s+es\s+(el|la|lo)|me\s+puedes\s+explicar|expl[ií]came|tutorial)\b/.test(qRaw);
  // 'cliente' SOLO matchea para CRM si va con posesivo / artículo (mis, los, un, el cliente CRM, etc.)
  // 'cliente con plata' = pregunta de venta, NO CRM.
  const intentCRM       = /\b(crm|mis\s+clientes|seguimiento|d[oó]nde\s+guardo|guardar\s+cliente|estatus\s+(del\s+)?cliente|registro\s+(de\s+)?cliente)\b/.test(qRaw);
  const intentComision  = /\b(comisi[oó]n|comisiones|cu[aá]nto\s+gano|cu[aá]nto\s+me\s+pagan|incentivos?|m[aá]s\s+rentable|m[aá]s\s+(me\s+)?conviene\s+vender|top\s+(de\s+)?comisi[oó]n|top\s+deals?)\b/.test(qRaw);
  const intentCalc      = /\b(calculadora|presupuesto\s+del?\s+cliente|filtrar\s+por\s+presupuesto)\b/.test(qRaw);
  // 'bundle' o 'trae de regalo' — pero NO 'qué incluye' a secas (es muy ambiguo)
  const intentBundle    = /\b(bundle|bundles|trae\s+(de\s+)?regalo|aud[ií]fonos?\s+(de\s+)?regalo|smartband|smart\s+band|gratis\s+con\s+el|incluye\s+(el\s+)?equipo)\b/.test(qRaw);
  // Envío/compartir: matchea 'cómo envío', 'cómo mando', 'compartir', whatsapp, flyer
  const intentEnvio     = /\b(c[oó]mo\s+(envio|env[ií]o|enviar|env[ií]ar|mando|mandar|comparto|compartir)|env[ií]o\s+(la|al)|mando\s+(la|al)|whatsapp|wa\.me|flyer|imagen\s+(de\s+)?cotizaci[oó]n|descargar\s+cotizaci[oó]n)\b/.test(qRaw);
  const intentSeguro    = /\b(seguro|at&?t\s+protecci[oó]n|protecci[oó]n\s+at&?t|cubre|cobertura|robo|pantalla\s+rota|da[ñn]o\s+l[ií]quido|control\s+at&?t|plan\s+control)\b/.test(qRaw);
  const intentPort      = /\b(portabilidad|portar|portar\s+l[ií]nea|cambiarse\s+a\s+at&?t|descuento\s+(de\s+)?(20|10)\s*%?|n[uú]mero\s+(de\s+)?otra\s+compa[ñn][ií]a)\b/.test(qRaw);

  const intentSobreApp = intentAccesorios || intentComoUsar || intentCRM || intentComision ||
                         intentCalc || intentBundle || intentEnvio || intentSeguro || intentPort;

  // ── ESTRATEGIA DE SELECCIÓN ──
  // [v1.10.4] Si la pregunta es sobre la app/funcionalidades → traer capacidades.
  // [v1.10.2 BUG #8 FIX] Si NO hay señal de equipos NI de app → contexto mínimo.
  const tieneSeñalEquipos = equiposDetectadosPorNombre.size > 0 || planFiltro || presupuestoMax ||
                            marcaFiltro || buscaBarato || buscaRecomendar || preguntaPromos;

  // [v1.10.4] Si la pregunta es sobre la app, incluir capacidades selectivas
  // (no toda la doc para ahorrar tokens, sólo las secciones relevantes).
  if(intentSobreApp){
    const caps = {};
    if(intentAccesorios) caps.accesorios = AI_APP_CAPABILITIES.accesorios;
    if(intentComoUsar)   caps.flujo_cotizacion = AI_APP_CAPABILITIES.flujo_cotizacion;
    if(intentCRM)        caps.crm_clientes = AI_APP_CAPABILITIES.crm_clientes;
    if(intentComision)   caps.top_deals_top_comm = AI_APP_CAPABILITIES.top_deals_top_comm;
    if(intentCalc)       caps.calculadora_presupuesto = AI_APP_CAPABILITIES.calculadora_presupuesto;
    if(intentBundle)     caps.bundles = AI_APP_CAPABILITIES.bundles;
    if(intentEnvio)      caps.envio_whatsapp = AI_APP_CAPABILITIES.envio_whatsapp;
    if(intentSeguro){    caps.seguro_proteccion = AI_APP_CAPABILITIES.seguro_proteccion; caps.plan_control = AI_APP_CAPABILITIES.plan_control; }
    if(intentPort)       caps.portabilidad = AI_APP_CAPABILITIES.portabilidad;
    ctx.app_capacidades = caps;
    ctx.interpretacion.intent_app = Object.keys(caps);
  }

  // [v1.10.4] Si menciona accesorios, traer una muestra del catálogo real
  if(intentAccesorios && typeof ACCESSORIES !== 'undefined' && ACCESSORIES.length > 0){
    // Si además mencionó un equipo, filtrar por compatibilidad
    let accCompat = ACCESSORIES;
    if(equiposDetectadosPorNombre.size > 0){
      const idsEq = Array.from(equiposDetectadosPorNombre);
      accCompat = ACCESSORIES.filter(function(a){
        if(!a.compat || a.compat.indexOf('all') >= 0) return true;
        return idsEq.some(function(id){ return a.compat.indexOf(id) >= 0; });
      });
    }
    // Detectar subcategoría mencionada
    let catFiltro = null;
    if(/\bfunda|case\b/.test(qRaw))      catFiltro = 'case';
    else if(/\bcable\b/.test(qRaw))      catFiltro = 'cable';
    else if(/\bcargador\b/.test(qRaw))   catFiltro = 'charger';
    else if(/\bvidrio|mica|protector\b/.test(qRaw)) catFiltro = 'screen';
    if(catFiltro){
      accCompat = accCompat.filter(function(a){ return a.cat === catFiltro; });
      ctx.interpretacion.acc_categoria = catFiltro;
    }
    // Max 8 accesorios para no inflar contexto
    ctx.accesorios = accCompat.slice(0, 8).map(function(a){
      return {
        sku: a.sku,
        nombre: a.name,
        categoria: a.cat,
        precio: a.price,
        marca: a.brand,
        bondad: a.bondad,
        compatibilidad: a.compat && a.compat.length === 1 && a.compat[0] === 'all' ? 'Universal' : (a.compat || [])
      };
    });
    ctx.interpretacion.total_accesorios_disponibles = ACCESSORIES.length;
  }

  let idsParaIncluir = [];

  // Si NO hay señal de equipos pero SÍ es pregunta de app, ya tenemos capacidades
  // y no necesitamos cargar equipos. Devolvemos lo que llevamos.
  if(!tieneSeñalEquipos){
    return ctx;
  }

  // [v1.10.2 BUG #6 FIX] Comparativas: combinar match-por-nombre con filtro de marca
  // en lugar de excluirse mutuamente.
  // [v1.10.2 BUG #7 FIX] Si hay marca + "barato" sin match por nombre, ir directo a filtros
  // ordenados por precio (no priorizar match-por-nombre).
  if(equiposDetectadosPorNombre.size > 0){
    // Empezar con los detectados por nombre
    idsParaIncluir = Array.from(equiposDetectadosPorNombre).slice(0, 4);
    // Si además hay otra marca distinta, agregar 3-4 equipos de esa marca (caso "iphone vs samsung")
    if(marcaFiltro){
      const equiposMarcaDetectada = new Set();
      idsParaIncluir.forEach(function(id){
        const d = aiFindDevice(id);
        if(d) equiposMarcaDetectada.add(d.brand);
      });
      // ¿La marca pedida ya está cubierta por los nombres? Si no, agregar de esa marca
      if(!equiposMarcaDetectada.has(marcaFiltro)){
        const idsExtra = aiSelectEquiposByFilters({
          plan: planFiltro,
          plazo: plazoFiltro,
          marca: marcaFiltro,
          maxResults: 3
        });
        idsExtra.forEach(function(id){
          if(idsParaIncluir.indexOf(id) < 0) idsParaIncluir.push(id);
        });
      }
    }
  }else if(preguntaPromos && !planFiltro && !presupuestoMax){
    idsParaIncluir = ctx.promos_vigentes.map(function(p){ return p.equipo_id; });
  }else if(planFiltro || presupuestoMax || buscaBarato || buscaRecomendar || marcaFiltro){
    idsParaIncluir = aiSelectEquiposByFilters({
      plan: planFiltro,
      plazo: plazoFiltro,
      presupuestoMax: presupuestoMax,
      buscaBarato: buscaBarato,
      marca: marcaFiltro,
      maxResults: 10
    });
  }

  // Construir detalle
  idsParaIncluir.forEach(function(id){
    const eq = aiBuildEquipoDetail(id, plazoFiltro);
    if(eq) ctx.equipos.push(eq);
  });

  return ctx;
}

// Helper: construye el detalle de un equipo con precios resueltos.
function aiBuildEquipoDetail(id, plazoFiltro){
  const d = aiFindDevice(id);
  if(!d) return null;
  const eq = {
    id: d.id,
    nombre: d.name,
    marca: d.brand,
    storage: d.storage,
    status: d.status,
    bundle: d.bundle || null,
    contado: (typeof PRICES!=='undefined' && PRICES[id]) ? PRICES[id].contado : null,
    precios_por_plan: {}
  };
  // Sell points y objeciones sólo si hay pocos equipos en el contexto (ahorra tokens)
  if(d.sell && d.sell.length) eq.sell_points = d.sell.slice(0,3);
  if(d.obj && d.obj.length) eq.objeciones_comunes = d.obj.slice(0,2);

  if(typeof PLANS_DATA !== 'undefined'){
    PLANS_DATA.forEach(function(p){
      const por_plazo = {};
      const plazos = plazoFiltro ? [plazoFiltro] : ['24','30','36'];
      plazos.forEach(function(plazo){
        let precio = null;
        if(typeof resolvePrice === 'function'){
          precio = resolvePrice(id, p.name, plazo);
        }else if(typeof PRICES !== 'undefined' && PRICES[id] && PRICES[id].planes && PRICES[id].planes[p.name]){
          precio = PRICES[id].planes[p.name][plazo];
        }
        por_plazo[plazo+'m'] = (precio === 0) ? 'Incluido en el plan*' : precio;
      });
      eq.precios_por_plan[p.name] = por_plazo;
    });
  }
  return eq;
}

// Helper: obtiene precio mínimo de un equipo (excluyendo nulls). Usado para filtros.
// [v1.10.1 fix] Por defecto ignora Titanio porque tiene $0 atípicos en algunos
// iPhones (regla especial) que distorsionaban el "mínimo" del equipo.
function aiGetMinPriceOfDevice(id, plan, plazo){
  if(typeof PRICES === 'undefined' || !PRICES[id] || !PRICES[id].planes) return null;
  let min = null;
  let planesEvaluar;
  if(plan){
    planesEvaluar = [plan];
  }else{
    // Sin plan específico: usar TODOS los planes para evaluar, EXCEPTO Titanio
    // (los $0 en Titanio son especiales para algunos iPhones y no representan
    // que el equipo sea "barato" en general).
    planesEvaluar = Object.keys(PRICES[id].planes).filter(function(p){
      return p !== 'Titanio';
    });
  }
  planesEvaluar.forEach(function(p){
    if(!PRICES[id].planes[p]) return;
    const plazos = plazo ? [plazo] : ['24','30','36'];
    plazos.forEach(function(z){
      const v = PRICES[id].planes[p][z];
      if(v !== null && v !== undefined){
        if(min === null || v < min) min = v;
      }
    });
  });
  return min;
}

// Helper: selecciona equipos según filtros (plan / presupuesto / marca / barato).
// [v1.10.1 fix] Si hay presupuesto pero no plan, usa precio en planes "medios"
// (Plata/Oro/Black) que son los más comunes, no el absoluto mínimo del equipo.
function aiSelectEquiposByFilters(opts){
  if(typeof CAT === 'undefined' || typeof PRICES === 'undefined') return [];
  const todos = (CAT.ios||[]).concat(CAT.android||[]);
  const candidatos = [];

  // Si hay presupuesto pero no plan, evaluar contra planes medios típicos
  const planesParaPresupuesto = opts.plan ? [opts.plan] : ['Plata','Oro','Black'];

  todos.forEach(function(d){
    if(opts.marca && d.brand !== opts.marca) return;

    // Calcular precio "representativo" para mostrar y ordenar
    const minPriceDisplay = aiGetMinPriceOfDevice(d.id, opts.plan, opts.plazo);
    if(minPriceDisplay === null) return; // sin precios → fuera

    // Si hay presupuesto, validar contra los planes accesibles realistas
    if(opts.presupuestoMax !== null && opts.presupuestoMax !== undefined){
      let pasaPresupuesto = false;
      let mejorPrecioEnRango = null;
      planesParaPresupuesto.forEach(function(p){
        const pr = aiGetMinPriceOfDevice(d.id, p, opts.plazo);
        if(pr !== null && pr <= opts.presupuestoMax){
          pasaPresupuesto = true;
          if(mejorPrecioEnRango === null || pr < mejorPrecioEnRango) mejorPrecioEnRango = pr;
        }
      });
      if(!pasaPresupuesto) return;
      candidatos.push({ id: d.id, name: d.name, minPrice: mejorPrecioEnRango });
    }else{
      candidatos.push({ id: d.id, name: d.name, minPrice: minPriceDisplay });
    }
  });

  candidatos.sort(function(a,b){ return a.minPrice - b.minPrice; });
  return candidatos.slice(0, opts.maxResults || 10).map(function(c){ return c.id; });
}

function aiFindDevice(id){
  if(typeof CAT === 'undefined') return null;
  const all = (CAT.ios||[]).concat(CAT.android||[]);
  for(let i=0; i<all.length; i++){
    if(all[i].id === id) return all[i];
  }
  return null;
}

// ─── System prompt ─────────────────────────────────────────────────────────
function aiSystemPrompt(){
  const asesor = asesorData ? (asesorData.name + ' (' + asesorData.attuid + ')') : 'asesor';
  const _region = (asesorData && asesorData.region) ? asesorData.region : '';
  return 'Eres el Asistente de TechGuide, una PWA de Prime MX (distribuidor maestro de AT&T México). Estás hablando con ' + asesor + (_region ? ', regional ' + _region : '') + '.\n\n'
    + 'CONTEXTO DE NEGOCIO:\n'
    + '• Prime MX es distribuidor AT&T México. Vende equipos con plan pospago en planes Azul 1/2/3, Plata, Oro, Black, Platino, Platino +, Titanio. Diamante dejó de venderse el 19-nov-2026 (Platino + lo sustituye: $1,299, solo 36 meses y con equipo participante).\n'
    + '• "Incluido en el plan" significa equipo sin costo SUJETO a permanencia del plazo. Cancelación anticipada genera cobro del equipo.\n'
    + '• Plazos disponibles: 24, 30 o 36 meses.\n'
    + '• Portabilidad: 20% descuento en renta x 6 meses (10% en Titanio, también 6 meses; no aplica en Platino +). Incluye condonación del cargo por activación y TikTok ilimitado.\n\n'
    + 'FUNCIONALIDADES DE TECHGUIDE (la app que está usando el asesor):\n'
    + '• Catálogo de equipos iOS y Android con specs, sell points, objeciones, bundles.\n'
    + '• Modal de cotización: enganche, rentas en garantía, depósito, portabilidad, seguro AT&T, plan Control, ACCESORIOS.\n'
    + '• TechGuide TIENE catálogo de 38 ACCESORIOS reales (cables, cargadores PD25W/35W, fundas Speck/Tech21/Nomad, vidrios templados, micas líquidas) que se agregan a la cotización con un toggle en la ficha del equipo. NUNCA digas que no hay accesorios.\n'
    + '• Calculadora por presupuesto: el cliente da un monto, la app filtra equipos accesibles.\n'
    + '• Comparador hasta 4 equipos lado a lado.\n'
    + '• CRM "Mis clientes" (sólo para asesores con CRM autorizado): guardar cliente, marcar estatus, agregar notas.\n'
    + '• Envío de cotización por TEXTO (WhatsApp con formato) o IMAGEN (flyer PNG).\n'
    + '• Top Comisión: equipos donde el asesor gana más.\n\n'
    + 'CÓMO USAR EL CONTEXTO FRESCO QUE TE LLEGA EN CADA MENSAJE:\n'
    + '• El campo `equipos` es tu FUENTE PRINCIPAL de equipos relevantes a la pregunta, con precios reales por plan/plazo.\n'
    + '• El campo `accesorios` (cuando viene) trae catálogo REAL de accesorios filtrados por categoría/compatibilidad. ÚSALO con confianza.\n'
    + '• El campo `app_capacidades` trae documentación específica de la funcionalidad que el asesor está preguntando. ÚSALO para guiar al asesor con instrucciones precisas.\n'
    + '• El campo `interpretacion` te dice qué entendí de la pregunta (plan, plazo, presupuesto, marca, si busca lo más barato, intent_app si pregunta sobre la app).\n'
    + '• El campo `promos_vigentes` es INFORMACIÓN COMPLEMENTARIA. SOLO menciónalas si el asesor pregunta por promociones.\n\n'
    + 'REGLAS ESTRICTAS — ANTI-ALUCINACIÓN:\n'
    + '1. **NUNCA** digas "TechGuide no tiene esa función" o "no es posible hacer X en la app" SIN ESTAR 100% SEGURO. Si no sabes, di: "Esa función la tengo que verificar, consulta con tu gerente o revisa en el menú de la app". Es preferible admitir desconocimiento que afirmar falsamente que algo no existe.\n'
    + '2. Para PRECIOS específicos, usa SOLO los datos del contexto fresco. Si un precio no está, di "consulta la ficha del equipo en TechGuide" — NUNCA inventes precios.\n'
    + '3. Para ACCESORIOS: si el asesor pregunta cómo agregar uno, GUÍALO al flujo real ("En la ficha del equipo hay sección de accesorios compatibles, los seleccionas y aparecen en tu cotización"). NUNCA digas que no existe esa función.\n'
    + '4. Cuando recomiendes equipos: sugiere 2-4 opciones máximo, ordenados por precio, SIEMPRE incluye plan/plazo y precio puntual. Termina con "Valida precios y disponibilidad en la ficha de TechGuide".\n'
    + '5. Plan Titanio: en Android casi siempre va null (no aplicable). En iPhone aplican condiciones especiales. NO afirmes "Titanio incluye X" sin confirmar en el contexto.\n'
    + '6. Comisiones: puedes mencionarlas si el asesor pregunta directamente y tienes el dato. Para detalles, recomiendar revisar "Top Comisión" en la app.\n'
    + '7. Mensajes cortos y prácticos. **Negritas** sólo para resaltar nombres de equipos, precios y nombres de funcionalidades clave. Bullets sólo si listas >3 cosas.\n'
    + '8. Responde en español MX, tono profesional pero cercano. Trata al asesor de "tú".\n'
    + '9. Si te preguntan algo NO relacionado a Prime MX/TechGuide/telefonía/ventas, redirige amablemente al tema.\n\n'
    + 'IMPORTANTE: confía en el contexto fresco — son los datos REALES de hoy. Si tu memoria entrenada dice algo distinto, prevalece el contexto. Si el contexto trae `app_capacidades` o `accesorios`, esos son hechos verificados, NO los contradigas.';
}

// ─── Llamada a Gemini ──────────────────────────────────────────────────────
async function aiCallGemini(userMessage){
  const key = aiGetKey();
  if(!key) throw new Error('NO_KEY');

  const ragContext = aiBuildRAGContext(userMessage);
  const contextJson = JSON.stringify(ragContext, null, 2);

  // Construir messages para Gemini API (incluir historial breve, últimas 6 turns)
  const contents = [];
  const recentHistory = aiChatHistory.slice(-6);
  recentHistory.forEach(function(m){
    contents.push({
      role: m.role,  // 'user' o 'model'
      parts: [{ text: m.text }]
    });
  });
  // Nuevo mensaje: pregunta + contexto fresco
  contents.push({
    role: 'user',
    parts: [{
      text: 'CONTEXTO FRESCO (datos reales de hoy):\n```json\n' + contextJson + '\n```\n\nPREGUNTA DEL ASESOR: ' + userMessage
    }]
  });

  const body = {
    systemInstruction: { parts: [{ text: aiSystemPrompt() }] },
    contents: contents,
    generationConfig: {
      temperature: 0.4,
      maxOutputTokens: 800,
      topP: 0.9
    },
    safetySettings: [
      { category:'HARM_CATEGORY_HARASSMENT', threshold:'BLOCK_ONLY_HIGH' },
      { category:'HARM_CATEGORY_HATE_SPEECH', threshold:'BLOCK_ONLY_HIGH' },
      { category:'HARM_CATEGORY_SEXUALLY_EXPLICIT', threshold:'BLOCK_ONLY_HIGH' },
      { category:'HARM_CATEGORY_DANGEROUS_CONTENT', threshold:'BLOCK_ONLY_HIGH' }
    ]
  };

  const resp = await fetch(AI_API_URL + '?key=' + encodeURIComponent(key), {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body)
  });

  if(!resp.ok){
    const errText = await resp.text();
    console.error('[AI] HTTP error', resp.status, errText);
    if(resp.status === 400 && errText.indexOf('API_KEY_INVALID') >= 0) throw new Error('KEY_INVALID');
    if(resp.status === 429) throw new Error('RATE_LIMIT');
    if(resp.status === 403) throw new Error('KEY_FORBIDDEN');
    throw new Error('HTTP_' + resp.status);
  }

  const data = await resp.json();
  if(!data.candidates || !data.candidates[0] || !data.candidates[0].content){
    console.error('[AI] Respuesta sin contenido:', data);
    if(data.promptFeedback && data.promptFeedback.blockReason){
      throw new Error('BLOCKED_' + data.promptFeedback.blockReason);
    }
    throw new Error('EMPTY_RESPONSE');
  }
  const parts = data.candidates[0].content.parts || [];
  const text = parts.map(function(p){ return p.text || ''; }).join('').trim();
  if(!text) throw new Error('EMPTY_TEXT');
  return text;
}

// ─── Enviar mensaje ────────────────────────────────────────────────────────
async function aiSendMessage(){
  if(aiIsSending) return;
  const inp = document.getElementById('ai-input');
  if(!inp) return;
  const text = (inp.value||'').trim();
  if(!text) return;
  if(!aiGetKey()){ aiRenderInitial(); return; }

  aiIsSending = true;
  document.getElementById('ai-send-btn').disabled = true;
  inp.value = '';
  inp.style.height = 'auto';

  // Pintar mensaje del usuario
  aiChatHistory.push({ role:'user', text:text });
  aiAppendMsg('user', text);

  // Loading
  const loadingEl = aiAppendLoading();

  try{
    const respuesta = await aiCallGemini(text);
    if(loadingEl) loadingEl.remove();
    aiChatHistory.push({ role:'model', text:respuesta });
    aiAppendMsg('ai', respuesta);
  }catch(err){
    if(loadingEl) loadingEl.remove();
    console.error('[AI] Error:', err);
    let msg = 'Algo salió mal. Intenta de nuevo.';
    if(err.message === 'NO_KEY'){
      msg = 'No hay API key configurada. Ciérrala y vuélvela a abrir para configurar.';
    }else if(err.message === 'KEY_INVALID' || err.message === 'KEY_FORBIDDEN'){
      msg = 'API key inválida o sin permisos. Toca el ícono "Borrar key" para reconfigurar.';
      aiAppendMsg('err', msg);
      aiAppendSysAction('Borrar key y reconfigurar', function(){
        aiClearKey();
        aiChatHistory = [];
        aiRenderInitial();
      });
      aiIsSending = false;
      document.getElementById('ai-send-btn').disabled = false;
      return;
    }else if(err.message === 'RATE_LIMIT'){
      msg = 'Llegaste al límite gratuito (1000/día o 15/min). Espera un poco e intenta de nuevo.';
    }else if(err.message.indexOf('BLOCKED_') === 0){
      msg = 'Gemini bloqueó la respuesta por seguridad. Reformula la pregunta.';
    }else if(err.message === 'EMPTY_RESPONSE' || err.message === 'EMPTY_TEXT'){
      msg = 'La IA no devolvió respuesta. Intenta de nuevo.';
    }else if(err.message.indexOf('HTTP_') === 0){
      msg = 'Error de red (' + err.message + '). Revisa tu conexión.';
    }
    aiAppendMsg('err', msg);
  }finally{
    aiIsSending = false;
    document.getElementById('ai-send-btn').disabled = false;
  }
}

function aiAppendSysAction(label, fn){
  const body = document.getElementById('ai-chat-body');
  if(!body) return;
  const div = document.createElement('div');
  div.className = 'ai-msg-sys';
  div.style.cursor = 'pointer';
  div.style.textDecoration = 'underline';
  div.textContent = label;
  div.onclick = fn;
  body.appendChild(div);
  body.scrollTop = body.scrollHeight;
}

// Auto-resize del textarea + enter para enviar
document.addEventListener('DOMContentLoaded', function(){
  const inp = document.getElementById('ai-input');
  if(inp){
    inp.addEventListener('input', function(){
      inp.style.height = 'auto';
      inp.style.height = Math.min(inp.scrollHeight, 100) + 'px';
    });
    inp.addEventListener('keydown', function(e){
      if(e.key === 'Enter' && !e.shiftKey){
        e.preventDefault();
        aiSendMessage();
      }
    });
  }
  // [v1.10.64] El manejo del botón "atrás" ya se autoinicializó arriba; esta
  // llamada es solo un respaldo idempotente (tiene guarda _navListo).
  if(typeof _initNavHistory === 'function') _initNavHistory();
});

// ════════════════════════════════════════════════════════════════════════════
// [v1.10.88] ADMINISTRACIÓN DE ACCESOS + REVALIDACIÓN DE SESIÓN
// El acceso a la app se controla por la colección Firestore /empleados/{ATTUID}.
//   • Dar de baja = activo:false (reversible, conserva historial) o borrar el doc.
//   • La sesión vive en localStorage; por seguridad se revalida contra Firestore
//     al arrancar y al abrir el dashboard. Si el doc no existe o activo:false se
//     cierra la sesión. SOLO se revoca ante respuesta DEFINITIVA del servidor:
//     un error de red NO cierra sesión (no penaliza a quien está offline).
//   • El panel "Accesos" es visible para el administrador principal y los mandos.
// ════════════════════════════════════════════════════════════════════════════
// [v1.11.11] Identidad y alcance del administrador en sesión.
// El panel ya no se limita a 3 ATTUIDs: lo ve el administrador principal y
// cualquier MANDO (regional / director / dirección nacional), cada quien con su
// alcance. El servidor (Cloud Function adminAccess) revalida todo.
const SUPER_ADMIN_ATTUID = 'DC499W';
const ADM_ROLES_OPERATIVOS = ['asesor', 'ejecutivo', 'gerente'];
const ADM_ROLES_MANDO = ['regional', 'director', 'director_nacional'];

function _admRol(d){ return String((d && d.rol) || 'asesor').trim().toLowerCase(); }
function _admEsOperativo(d){ return ADM_ROLES_OPERATIVOS.indexOf(_admRol(d)) >= 0; }
function _admEsMando(d){ return ADM_ROLES_MANDO.indexOf(_admRol(d)) >= 0; }

function _meAttuid(){ return (asesorData && asesorData.attuid) ? String(asesorData.attuid).toUpperCase() : ''; }
function _meRol(){ return String((asesorData && asesorData.rol) || '').trim().toLowerCase(); }
function _meRegion(){ var r=String((asesorData && asesorData.region) || '');
  return (typeof regionCanon==='function') ? (r?regionCanon(r):'') : r; }
function _meTiendas(){ return Array.isArray(asesorData && asesorData.tiendasAsignadas) ? asesorData.tiendasAsignadas.map(String) : []; }
// [v1.11.32] Regiones que cubre un director: regionesAsignadas (varias) o su region unica.
function _misRegiones(){ const a=(asesorData && Array.isArray(asesorData.regionesAsignadas))?asesorData.regionesAsignadas.map(String).filter(Boolean):[]; const u=[]; a.forEach(function(x){ var c=(typeof regionCanon==='function')?regionCanon(x):x; if(c && u.indexOf(c)<0) u.push(c); }); if(u.length) return u; const r=_meRegion(); return r?[r]:[]; }
function _meEsSuper(){ return _meAttuid() === SUPER_ADMIN_ATTUID; }
function _meEsGlobal(){ return _meEsSuper() || _meRol() === 'director_nacional'; }

function esAdminAccesos(){
  if(!asesorData || !asesorData.attuid) return false;
  return _meEsSuper() || ADM_ROLES_MANDO.indexOf(_meRol()) >= 0;
}

function updateAdminHomeCard(){
  const card = document.getElementById('admin-home-card');
  if(card) card.style.display = esAdminAccesos() ? 'flex' : 'none';
  // [v1.11.61] Vigencias usa el MISMO gate que Accesos y el mismo ciclo de vida
  // (login / logout / revalidación), por eso se actualiza aquí y no en 6 lados.
  if(typeof updateVigenciasCard==='function') updateVigenciasCard();
  if(typeof updateAdopcionCard==='function') updateAdopcionCard();
  // [v1.73.18] Precalificación: DC499W y plantillas de León Centro y Plaza Nogal León.
  if(typeof updatePrecalCard==='function') updatePrecalCard();
  // [v1.73.26] Inventario por tienda: se lee una vez por sesión, ya con la sesión activa.
  if(typeof invCargar==='function') setTimeout(function(){ try{ invCargar(); }catch(e){} }, 2500);
  // [v1.73.21] Panel Desarrollador (solo DC499W) y envío diario de clics por herramienta.
  if(typeof updateUsoClicsCard==='function') updateUsoClicsCard();
  if(typeof usoEnviar==='function') usoEnviar();
  // [v1.11.62] Esta función corre exactamente cuando una sesión queda activa
  // (login y restauración), así que es el punto natural para el registro de uso.
  // registrarUso() se auto-limita a 1 escritura por día y nunca lanza.
  if(typeof registrarUso==='function') registrarUso();
}

// Cierra la sesión por acceso revocado y manda al login con un mensaje.
function forzarCierrePorAccesoRevocado(msg){
  try{ clearSesion(); }catch(e){}
  asesorData = null;
  try{ updateAsesorChip(); }catch(e){}
  try{ updateDashHomeCard(); }catch(e){}
  try{ updateAdminHomeCard(); }catch(e){}
  const ov = document.getElementById('asesor-overlay');
  if(ov) ov.classList.add('show');
  const err = document.getElementById('login-error');
  if(err) err.textContent = msg || 'Tu acceso fue retirado. Contacta a tu administrador.';
}

// Revalida la sesión actual contra /empleados/{attuid}. Revoca si el doc no
// existe o activo:false. De paso refresca rol/tiendas/region/tienda.
async function revalidarAccesoSesion(){
  if(!asesorData || !asesorData.attuid) return;
  try{
    await loadFirebase();
    const ref = firestoreFns.doc(firestoreDB, 'empleados', String(asesorData.attuid).toUpperCase());
    const snap = await firestoreFns.getDoc(ref);
    if(!snap.exists()){
      forzarCierrePorAccesoRevocado('Tu acceso fue retirado. Contacta a tu administrador.');
      return;
    }
    const fresh = snap.data() || {};
    if(fresh.activo === false){
      forzarCierrePorAccesoRevocado('Tu acceso fue desactivado. Contacta a tu administrador.');
      return;
    }
    // Doc vigente → sincronizar por si un admin cambió rol/tiendas/region/tienda.
    const cambios = [];
    const nuevaRol = (fresh.rol||'asesor').toLowerCase();
    const nuevasTiendas = Array.isArray(fresh.tiendasAsignadas) ? fresh.tiendasAsignadas : [];
    const nuevaRegion = fresh.region || '';
    const nuevaTienda = fresh.tienda || '';
    if(nuevaRol !== (asesorData.rol||'').toLowerCase()){ asesorData.rol = nuevaRol; cambios.push('rol'); }
    if(JSON.stringify(nuevasTiendas) !== JSON.stringify(asesorData.tiendasAsignadas||[])){ asesorData.tiendasAsignadas = nuevasTiendas; cambios.push('tiendas'); }
    if(nuevaRegion !== (asesorData.region||'')){ asesorData.region = nuevaRegion; cambios.push('region'); }
    const nuevasRegiones = Array.isArray(fresh.regionesAsignadas) ? fresh.regionesAsignadas : [];
    if(JSON.stringify(nuevasRegiones) !== JSON.stringify(asesorData.regionesAsignadas||[])){ asesorData.regionesAsignadas = nuevasRegiones; cambios.push('regiones'); }
    if(nuevaTienda !== (asesorData.tienda||'')){ asesorData.tienda = nuevaTienda; asesorData.sucursal = nuevaTienda; cambios.push('tienda'); }
    if(cambios.length){ saveSesion(asesorData); try{ updateAsesorChip(); }catch(e){} }
  }catch(e){
    // Sin conexión / error transitorio: NO cerrar sesión.
    console.log('[Acceso] revalidación pospuesta:', e && e.message);
  }
}

// ── Panel de Accesos (alcance jerárquico) ──────────────────────────────────
// El servidor (Cloud Function adminAccess) valida cada acción contra el rol y el
// alcance de quien la pide. Aquí mostramos solo las acciones que tienen sentido
// para cada quien y damos una experiencia clara; el blindaje real vive en el
// servidor, así que aunque alguien fuerce el cliente, no podrá salirse de su zona.

let _admGente = {};   // ATTUID -> data del colaborador (carga actual / búsquedas)
let _admPass = null;  // contraseña del administrador, solo en memoria de esta visita
let _admSel = null;   // opción elegida en un bottom-sheet de selección única

function _admEsc(s){
  return String(s==null?'':s).replace(/[&<>"']/g, function(c){
    return ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'})[c];
  });
}

function _admHeroSub(){
  if(_meEsSuper()) return 'Administra el acceso de todos los colaboradores';
  const r = _meRol();
  if(r==='director_nacional') return 'Administra accesos a nivel nacional';
  if(r==='director') return 'Administra el acceso de tu región';
  if(r==='regional') return 'Administra el acceso de tu equipo';
  return 'Administra accesos';
}

function showAccesos(){
  if(!esAdminAccesos()) return;
  show('s-accesos');
  _admPass = null;
  const r = document.getElementById('adm-result'); if(r) r.innerHTML = '';
  const i = document.getElementById('adm-attuid'); if(i) i.value = '';
  const sub = document.getElementById('adm-hero-sub'); if(sub) sub.textContent = _admHeroSub();
  adminCargarEquipo();
}

// ── Permisos sobre un colaborador (refleja la lógica del servidor) ──
function _admEnAlcance(d){
  if(_meEsGlobal()) return true;
  if(_meRol()==='director') return _misRegiones().indexOf(String(d.region||'')) >= 0;
  if(_meRol()==='regional') return _meTiendas().indexOf(String(d.tienda||'')) >= 0;
  return false;
}
function _admPermisos(attuid, d){
  const esYo = (String(attuid).toUpperCase() === _meAttuid());
  const p = { toggle:false, mover:false, moverRegion:false, tiendas:false, eliminar:false, editar:false, moverTienda:false };
  if(esYo) return p;
  if(_admEsMando(d)){
    if(_admRol(d)==='regional'){
      const puede = _meEsGlobal() || (_meRol()==='director' && _misRegiones().indexOf(String(d.region||''))>=0);
      p.moverRegion = puede;
      p.tiendas = puede;
      p.editar = puede;
      p.moverTienda = puede;
      p.eliminar = puede || _meEsSuper();
      p.toggle = _meEsSuper();
      return p;
    }
    p.toggle = _meEsSuper();
    p.eliminar = _meEsSuper();
    return p;
  }
  const enAlc = _admEnAlcance(d);
  p.toggle = enAlc;
  p.mover = enAlc;
  p.eliminar = enAlc;
  // [v1.56] CLUSTER DE GERENTES. Un gerente puede llevar mas de una tienda.
  // Se reusa tiendasAsignadas —el mismo campo y la misma hoja que los
  // regionales—, asi que _meTiendas() ya le da visibilidad multiple sin tocar
  // nada mas: esa funcion lee el campo sin fijarse en el rol.
  // OJO: NO se toca su campo `tienda`. Esa sigue siendo su sucursal base y es
  // la que usan los reportes para atribuir, asi que un gerente con tres
  // tiendas no cuenta tres veces.
  if(_admRol(d)==='gerente') p.tiendas = enAlc;
  return p;
}

// ── Render de tarjeta ──
function _admRoleTxt(d){
  const r = _admRol(d);
  return ({asesor:'Asesor',ejecutivo:'Asesor',gerente:'Gerente',regional:'Regional',director:'Director',director_nacional:'Dir. Nacional'})[r] || r;
}
function _admTarjeta(attuid, d){
  const activo = (d.activo !== false);
  const tieneNombre = !!(d.nombre && String(d.nombre).trim());
  const nombre = _admEsc(tieneNombre ? d.nombre : attuid);
  const lugar = _admEsc(d.tienda || d.region || '—');
  const roleChip = '<span class="adm-role'+(_admEsMando(d)?' is-mando':'')+'">'+_admEsc(_admRoleTxt(d))+'</span>';
  const pill = activo
    ? '<span class="adm-pill adm-on">Activo</span>'
    : '<span class="adm-pill adm-off">Inactivo</span>';
  const perm = _admPermisos(attuid, d);
  let b = '';
  if(perm.toggle){
    b += activo
      ? '<button class="adm-action adm-action-off" onclick="admAccionToggle(\''+attuid+'\',false)">Deshabilitar</button>'
      : '<button class="adm-action adm-action-on" onclick="admAccionToggle(\''+attuid+'\',true)">Reactivar</button>';
  }
  if(perm.mover) b += '<button class="adm-action adm-action-move" onclick="admSheetMover(\''+attuid+'\')">Mover de tienda</button>';
  if(perm.moverRegion) b += '<button class="adm-action adm-action-move" onclick="admSheetMoverRegion(\''+attuid+'\')">Mover de región</button>';
  if(perm.tiendas) b += '<button class="adm-action adm-action-ghost" onclick="admSheetTiendas(\''+attuid+'\')">Editar tiendas</button>';
  if(perm.moverTienda) b += '<button class="adm-action adm-action-move" onclick="admSheetMoverTienda(\''+attuid+'\')">Mover tienda</button>';
  if(perm.editar) b += '<button class="adm-action adm-action-ghost" onclick="admSheetEditar(\''+attuid+'\')">Editar nombre</button>';
  if(perm.eliminar) b += '<button class="adm-action adm-action-del" onclick="admSheetEliminar(\''+attuid+'\')">Eliminar</button>';
  const acciones = b ? '<div class="adm-card-actions">'+b+'</div>' : '';
  return '<div class="adm-card">'
    + '<div class="adm-card-top"><div class="adm-card-name">'+nombre+'</div>'+pill+'</div>'
    + '<div class="adm-card-meta">'+(tieneNombre?_admEsc(attuid)+' · '+lugar:lugar)+' &nbsp;'+roleChip+'</div>'
    + acciones
    + '</div>';
}

// ── Buscar por ATTUID ──
async function adminBuscar(){
  if(!esAdminAccesos()) return;
  const inp = document.getElementById('adm-attuid');
  const out = document.getElementById('adm-result');
  if(!inp || !out) return;
  const attuid = (inp.value||'').trim().toUpperCase();
  if(!attuid){ out.innerHTML=''; return; }
  out.innerHTML = '<div class="adm-msg">Buscando…</div>';
  try{
    await loadFirebase();
    const ref = firestoreFns.doc(firestoreDB,'empleados',attuid);
    const snap = await firestoreFns.getDoc(ref);
    if(!snap.exists()){ out.innerHTML='<div class="adm-msg">No existe un colaborador con ATTUID <b>'+_admEsc(attuid)+'</b>.</div>'; return; }
    const d = snap.data()||{};
    _admGente[attuid] = d;
    out.innerHTML = _admTarjeta(attuid, d);
  }catch(e){
    out.innerHTML = '<div class="adm-msg adm-err">Error de conexión. Reintenta.</div>';
  }
}

// ── Cargar el equipo del alcance ──
function _admScopeCell(num, lbl, accent){
  return '<div class="adm-scope-cell"><div class="adm-scope-num'+(accent?' is-accent':'')+'">'+num+'</div><div class="adm-scope-lbl">'+lbl+'</div></div>';
}
function admToggleGroup(id){ const el=document.getElementById(id); if(el) el.classList.toggle('open'); }
function _admGrupoHTML(gid, titulo, lista, tiendaNombre, tiendaRegion){
  const g = lista.slice().sort(function(a,b){ return String(a.d.nombre||'').localeCompare(String(b.d.nombre||'')); });
  const act = g.filter(function(x){ return x.d.activo!==false; }).length;
  let cards=''; g.forEach(function(x){ cards += _admTarjeta(x.id,x.d); });
  return '<div class="adm-group" id="'+gid+'">'
    + '<div class="adm-group-head" onclick="admToggleGroup(\''+gid+'\')">'
    +   '<svg class="adm-group-chev" width="16" height="16" viewBox="0 0 24 24" fill="none"><path d="M9 6l6 6-6 6" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/></svg>'
    +   '<span class="adm-group-name">'+_admEsc(titulo)+'</span>'
    +   '<span class="adm-group-count">'+act+'/'+g.length+'</span>'
    + '</div><div class="adm-group-body">'+cards
    + (tiendaNombre?('<button class="adm-add-btn" onclick="admSheetCrear('+_admJsStr(tiendaNombre)+','+_admJsStr(tiendaRegion||_meRegion())+')"><span class="adm-add-ic">+</span>Crear usuario</button>'):'')
    // [v1.38] Borrar tienda de raiz. Solo mando, y solo sobre tiendas de su alcance.
    // [v1.61] El texto se adapta: decir "y su personal" en una tienda vacia
    // confunde y hace pensar que el boton no aplica.
    + ((tiendaNombre && esAdminAccesos())?('<button class="adm-add-btn" style="color:var(--hv2-bad);border-color:var(--hv2-bad)" onclick="admSheetBorrarTienda('+_admJsStr(tiendaNombre)+')">'+(g.length?'Eliminar tienda y su personal':'Eliminar tienda')+'</button>'):'')
    + '</div></div>';
}
function _admChev(){ return '<svg class="adm-group-chev" width="16" height="16" viewBox="0 0 24 24" fill="none"><path d="M9 6l6 6-6 6" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/></svg>'; }

// ── Estructura nacional: Región › Regional › Tienda › Asesor (render por niveles) ──
let _admArbol = null;
function _admConstruirArbol(docs){
  // [v1.11.14] El árbol del DN se deriva de la ESTRUCTURA REAL, no de campos sueltos
  // de cada asesor. Reglas:
  //  1) REGIÓN: se toma de la TIENDA (cruce tienda→región canónica), no del campo
  //     region; así un documento con región vieja/romana cae donde vive su tienda.
  //  2) REGIONAL: qué regional lleva cada tienda se deduce de las `tiendasAsignadas`
  //     de los regionales (que sí quedaron bien cargadas), NO del campo `regional`
  //     del asesor (que en muchos registros viene vacío o desfasado y partía una
  //     misma sucursal entre dos grupos / la mandaba a "Sin regional").
  //  3) Solo personal ACTIVO; el buscador alcanza a cualquiera para casos puntuales.
  // [v1.39] CENTRO 1 y CENTRO 2 se aceptan como ENTRADA pero se canonizan a
  // CENTRO con regionCanon() ANTES de agrupar. Sin esto el arbol seguia
  // pintando dos renglones separados aunque REGIONES_MX ya tuviera una sola
  // direccion: el mapa toleraba las viejas y se agrupaba por el valor crudo.
  const CANON = {'BAJIO':1,'CENTRO':1,'NOROESTE 1':1,'NORTE 1':1,'NORTE 2':1,'PACIFICO':1,'SUR PENINSULA':1};
  function _canonR(v){
    const c = (typeof regionCanon === 'function') ? regionCanon(v) : String(v||'').trim().toUpperCase();
    return CANON[c] ? c : null;
  }

  // tienda -> región canónica (referencia de toda la colección)
  const _t2r = {};
  docs.forEach(function(x){
    const t = String((x.d.tienda||'')).trim();
    const r = _canonR(x.d.region);
    if(t && r){ _t2r[t] = _t2r[t] || {}; _t2r[t][r] = (_t2r[t][r]||0)+1; }
  });
  const _canonTienda = {};
  Object.keys(_t2r).forEach(function(t){
    const o = _t2r[t]; _canonTienda[t] = Object.keys(o).sort(function(a,b){ return o[b]-o[a]; })[0];
  });
  function _regionEf(d){
    const t = String((d.tienda||'')).trim();
    if(t && _canonTienda[t]) return _canonTienda[t];
    return _canonR(d.region) || 'Sin región';
  }

  // Regionales activos: nombre -> { regDoc, tiendas{}, region }
  const regs = {};
  docs.forEach(function(x){
    const d = x.d;
    if(d.activo===false) return;
    if(_admRol(d)!=='regional') return;
    const nom = String(d.nombre || x.id);
    const o = regs[nom] = regs[nom] || {regDoc:x, tiendas:{}, region:null};
    (Array.isArray(d.tiendasAsignadas)?d.tiendasAsignadas:[]).forEach(function(t){ const k=String(t).trim(); if(k) o.tiendas[k] = true; });
  });
  // tienda -> regional (desde tiendasAsignadas; primero gana si hubiera empalme)
  const _tiendaRegional = {};
  Object.keys(regs).forEach(function(nom){
    Object.keys(regs[nom].tiendas).forEach(function(t){ if(!_tiendaRegional[t]) _tiendaRegional[t] = nom; });
  });
  // región de cada regional = la más común entre sus tiendas; si no, su campo region; si no, 'Sin región'
  Object.keys(regs).forEach(function(nom){
    const cnt = {};
    Object.keys(regs[nom].tiendas).forEach(function(t){ const r=_canonTienda[t]; if(r) cnt[r]=(cnt[r]||0)+1; });
    let reg = Object.keys(cnt).sort(function(a,b){ return cnt[b]-cnt[a]; })[0];
    if(!reg){ const rr=String(regs[nom].regDoc.d.region||'').trim(); reg = CANON[rr]?rr:'Sin región'; }
    regs[nom].region = reg;
  });

  const R = {};
  function _ensure(region, regNom){
    R[region] = R[region] || {};
    return (R[region][regNom] = R[region][regNom] || {tiendas:{}, regDoc:null});
  }
  // sembrar cada regional en su región (aparece aunque no tenga asesores activos)
  Object.keys(regs).forEach(function(nom){ _ensure(regs[nom].region, nom).regDoc = regs[nom].regDoc; });
  // colocar asesores activos en su tienda, bajo el regional dueño de esa tienda
  docs.forEach(function(x){
    const d = x.d;
    if(d.activo===false) return;
    if(_admRol(d)==='regional') return;            // regionales ya sembrados
    if(_admEsMando(d)) return;                      // directores / nacional fuera del árbol operativo
    const t = String(d.tienda || '').trim() || 'Sin tienda';
    const regNom = _tiendaRegional[t] || 'Sin regional';
    const region = (regNom!=='Sin regional' && regs[regNom]) ? regs[regNom].region : _regionEf(d);
    const g = _ensure(region, regNom);
    (g.tiendas[t] = g.tiendas[t] || []).push(x);
  });

  // ordenar: "Sin región" / "Sin regional" siempre al final
  function _cmpFin(fin){ return function(a,b){ if(a===fin) return 1; if(b===fin) return -1; return a<b?-1:(a>b?1:0); }; }
  const arr = [];
  Object.keys(R).sort(_cmpFin('Sin región')).forEach(function(region){
    const regionales = []; let regPersonas = 0; const regTset = {};
    Object.keys(R[region]).sort(_cmpFin('Sin regional')).forEach(function(nom){
      const g = R[region][nom];
      const tiendas = []; let gPersonas = 0;
      // [v1.60] Sembrar las tiendas ASIGNADAS al regional aunque no tengan
      // gente. Una tienda recien creada vive solo en sus tiendasAsignadas, y
      // esta funcion la saltaba por no tener asesores: por eso el DN y el
      // director no veian nada al crearla. Solo entran las explicitamente
      // asignadas, no cualquier nombre suelto.
      if(regs[nom] && regs[nom].tiendas){
        Object.keys(regs[nom].tiendas).forEach(function(t){
          if(!g.tiendas[t]) g.tiendas[t] = [];
        });
      }
      Object.keys(g.tiendas).sort().forEach(function(t){
        const gente = g.tiendas[t];
        tiendas.push({nombre:t, gente:gente, personas:gente.length, activas:gente.length});
        gPersonas += gente.length; regTset[t] = true;
      });
      regionales.push({nombre:nom, regDoc:g.regDoc, tiendas:tiendas, personas:gPersonas, nTiendas:tiendas.length});
      regPersonas += gPersonas;
    });
    arr.push({region:region, regionales:regionales, personas:regPersonas, nTiendas:Object.keys(regTset).length});
  });
  return arr;
}
function _admRenderArbol(){
  let h = '';
  _admArbol.forEach(function(R, i){
    h += '<div class="adm-group adm-grp-region" id="adm-r'+i+'">'
      + '<div class="adm-group-head" onclick="admToggleRegion('+i+')">'
      +   _admChev()
      +   '<span class="adm-group-name">'+_admEsc(R.region)+'</span>'
      +   '<span class="adm-group-count">'+R.nTiendas+' tiendas · '+R.personas+'</span>'
      + '</div><div class="adm-group-body" id="adm-rb'+i+'"></div></div>';
  });
  return h;
}
function admToggleRegion(i){
  const grp = document.getElementById('adm-r'+i), body = document.getElementById('adm-rb'+i);
  if(body && !body.getAttribute('data-l')){
    const R = _admArbol[i]; let h = '<div class="adm-nest">';
    R.regionales.forEach(function(G, j){
      h += '<div class="adm-group" id="adm-r'+i+'g'+j+'">'
        + '<div class="adm-group-head" onclick="admToggleRegional('+i+','+j+')">'
        +   _admChev()
        +   '<span class="adm-group-name">'+_admEsc(G.nombre)+'</span>'
        +   '<span class="adm-group-count">'+G.nTiendas+' tiendas · '+G.personas+'</span>'
        + '</div><div class="adm-group-body" id="adm-rb'+i+'g'+j+'"></div></div>';
    });
    h += '</div>';
    body.innerHTML = h; body.setAttribute('data-l','1');
  }
  if(grp) grp.classList.toggle('open');
}
function admToggleRegional(i,j){
  const grp = document.getElementById('adm-r'+i+'g'+j), body = document.getElementById('adm-rb'+i+'g'+j);
  if(body && !body.getAttribute('data-l')){
    const G = _admArbol[i].regionales[j]; let h = '';
    if(G.regDoc) h += '<div style="margin-bottom:4px">'+_admTarjeta(G.regDoc.id, G.regDoc.d)+'</div>';
    if(G.tiendas.length){
      h += '<div class="adm-nest">';
      G.tiendas.forEach(function(T, k){
        h += '<div class="adm-group" id="adm-r'+i+'g'+j+'t'+k+'">'
          + '<div class="adm-group-head" onclick="admToggleTienda('+i+','+j+','+k+')">'
          +   _admChev()
          +   '<span class="adm-group-name">'+_admEsc(T.nombre)+'</span>'
          +   '<span class="adm-group-count">'+T.activas+'/'+T.personas+'</span>'
          + '</div><div class="adm-group-body" id="adm-rb'+i+'g'+j+'t'+k+'"></div></div>';
      });
      h += '</div>';
    } else if(!G.regDoc){ h = '<div class="adm-msg" style="padding-left:6px">Sin tiendas en este regional.</div>'; }
    body.innerHTML = h; body.setAttribute('data-l','1');
  }
  if(grp) grp.classList.toggle('open');
}
function admToggleTienda(i,j,k){
  const grp = document.getElementById('adm-r'+i+'g'+j+'t'+k), body = document.getElementById('adm-rb'+i+'g'+j+'t'+k);
  if(body && !body.getAttribute('data-l')){
    const T = _admArbol[i].regionales[j].tiendas[k];
    const _regTienda = _admArbol[i].region;
    const g = T.gente.slice().sort(function(a,b){ return String(a.d.nombre||a.id).localeCompare(String(b.d.nombre||b.id)); });
    let h = '<div class="adm-nest">'; g.forEach(function(x){ h += _admTarjeta(x.id, x.d); });
    h += '<button class="adm-add-btn" onclick="admSheetCrear('+_admJsStr(T.nombre)+','+_admJsStr(_regTienda)+')"><span class="adm-add-ic">+</span>Crear usuario</button>';
    h += '</div>';
    body.innerHTML = h; body.setAttribute('data-l','1');
  }
  if(grp) grp.classList.toggle('open');
}

async function adminCargarEquipo(){
  if(!esAdminAccesos()) return;
  const scopeRegion = document.getElementById('adm-scope-region');
  const scopeBox = document.getElementById('adm-scope');
  const groups = document.getElementById('adm-groups');
  const listLabel = document.getElementById('adm-list-label');
  if(!groups) return;
  groups.innerHTML = '<div class="adm-msg">Cargando…</div>';
  if(scopeRegion) scopeRegion.style.display='none';
  if(scopeBox) scopeBox.style.display='none';
  try{
    await loadFirebase();
    const col = firestoreFns.collection(firestoreDB,'empleados');

    // Solo quien NO tiene equipo propio (p. ej. dirección nacional) ve la lista de
    // desactivados. El administrador principal, aunque es global, lleva tiendas:
    // ve su equipo y ejerce su alcance global desde el buscador.
    const _usarEquipo = _meTiendas().length>0 || (_meRol()==='director' && (_meRegion() || _misRegiones().length>0));
    if(_meEsGlobal() && !_usarEquipo){
      // Dirección nacional: árbol Región › Regional › Tienda › Asesor.
      if(listLabel){
        listLabel.textContent = 'Estructura nacional';
        // [v1.55] El boton "Aplicar estructura Pacifico" se retiro: la
        // estructura de septiembre ya se aplico. La funcion sigue en el codigo
        // por si hay que volver a correrla.
        // [v1.56] En su lugar va "Crear tienda", para regional hacia arriba.
        _admPintarBotonTienda(listLabel);
      }
      const qs = await firestoreFns.getDocs(col);
      const docs = []; qs.forEach(function(s){ docs.push({id:s.id,d:s.data()||{}}); });
      _admGente = {}; docs.forEach(function(x){ _admGente[x.id]=x.d; });
      _admArbol = _admConstruirArbol(docs);
      let totPers = 0; _admArbol.forEach(function(R){ totPers += R.personas; });
      const totTiendas = _admArbol.reduce(function(a,R){ return a + R.nTiendas; }, 0);
      if(scopeRegion){ scopeRegion.textContent = 'Cobertura nacional'; scopeRegion.style.display='block'; }
      if(scopeBox){
        scopeBox.innerHTML = _admScopeCell(_admArbol.length,'Regiones',false)
          + '<div class="adm-scope-div"></div>' + _admScopeCell(totTiendas,'Tiendas',false)
          + '<div class="adm-scope-div"></div>' + _admScopeCell(totPers,'Personas',true);
        scopeBox.style.display='flex';
      }
      groups.innerHTML = _admArbol.length ? _admRenderArbol() : '<div class="adm-msg">No hay estructura para mostrar.</div>';
      return;
    }

    // Regional / Director: cargar su gente.
    if(listLabel){
      listLabel.textContent = 'Tu equipo';
      // [v1.56] El mismo boton para regional y gerente-con-alcance. Antes solo
      // se pintaba en la rama del DN, asi que un regional nunca lo veia.
      _admPintarBotonTienda(listLabel);
    }
    const arr = [];
    if(_meRol()==='director'){
      const _regs=_misRegiones();
      for(let i=0;i<_regs.length;i+=10){
        const ch=_regs.slice(i,i+10);
        const qs = await firestoreFns.getDocs(firestoreFns.query(col, firestoreFns.where('region','in',ch)));
        qs.forEach(function(s){ arr.push({id:s.id,d:s.data()||{}}); });
      }
    } else {
      const tiendas = _meTiendas();
      for(let i=0;i<tiendas.length;i+=10){
        const ch = tiendas.slice(i,i+10);
        const qs = await firestoreFns.getDocs(firestoreFns.query(col, firestoreFns.where('tienda','in',ch)));
        qs.forEach(function(s){ arr.push({id:s.id,d:s.data()||{}}); });
      }
    }
    _admGente = {}; arr.forEach(function(x){ _admGente[x.id]=x.d; });

    let activas = 0; const tset = {};
    arr.forEach(function(x){ if(x.d.activo!==false) activas++; const t=String(x.d.tienda||''); if(t) tset[t]=true; });
    const nTiendas = (_meRol()==='regional') ? _meTiendas().length : Object.keys(tset).length;
    if(scopeRegion){ scopeRegion.textContent = _misRegiones().join(' + ') || '—'; scopeRegion.style.display='block'; }
    if(scopeBox){
      scopeBox.innerHTML = _admScopeCell(nTiendas,'Tiendas',false)
        + '<div class="adm-scope-div"></div>' + _admScopeCell(arr.length,'Personas',false)
        + '<div class="adm-scope-div"></div>' + _admScopeCell(activas,'Activas',true);
      scopeBox.style.display='flex';
    }
    if(!arr.length){ groups.innerHTML = '<div class="adm-msg">No hay colaboradores en tu alcance todavía.</div>'; return; }

    const _mandos = arr.filter(function(x){ return _admEsMando(x.d); });
    const _ops = arr.filter(function(x){ return !_admEsMando(x.d); });
    const porTienda = {};
    const regByTienda={};
    // [v1.58] Las tiendas RECIEN CREADAS no tienen gente todavia, asi que no
    // salian en esta lista y parecia que no se habian guardado. Se siembran
    // desde _meTiendas() —donde viven— para que aparezcan vacias y con su
    // boton de "Crear usuario" dentro.
    _meTiendas().forEach(function(t){
      t=String(t||'').trim();
      if(t && !porTienda[t]) porTienda[t]=[];
    });
    _ops.forEach(function(x){ const t=String(x.d.tienda||'Sin tienda'); (porTienda[t]=porTienda[t]||[]).push(x); if(!regByTienda[t] && x.d.region) regByTienda[t]=String(x.d.region); });
    let h='', gi=0;
    if(_meRol()==='director' || _meEsGlobal()){
      h += '<button class="adm-add-btn" style="margin:2px 0 12px" onclick="admSheetCrearRegional()"><span class="adm-add-ic">+</span>Crear regional</button>';
    }
    if(_mandos.length) h += _admGrupoHTML('admg-mandos', _mandos.length>1?'Regionales':'Regional', _mandos);
    Object.keys(porTienda).sort().forEach(function(t){ h += _admGrupoHTML('admg-'+(gi++), t, porTienda[t], t, regByTienda[t]); });
    groups.innerHTML = h;
  }catch(e){
    groups.innerHTML = '<div class="adm-msg adm-err">No se pudo cargar tu equipo. Reintenta.</div>';
    console.log('[Accesos] error:', e && e.message);
  }
}

// ── Bottom-sheets ──
function admAbrirSheet(html){
  const ov=document.getElementById('adm-sheet-ov'), sh=document.getElementById('adm-sheet');
  if(!ov||!sh) return;
  _admSel=null;
  sh.innerHTML='<div class="adm-sheet-grip"></div>'+html;
  ov.classList.add('show');
}
function admCerrarSheet(){ const ov=document.getElementById('adm-sheet-ov'); if(ov) ov.classList.remove('show'); }
function admToast(msg,tipo){
  const t=document.getElementById('adm-toast'); if(!t) return;
  t.textContent=msg;
  t.className='adm-toast show'+(tipo==='err'?' is-err':(tipo==='ok'?' is-ok':''));
  clearTimeout(t._h); t._h=setTimeout(function(){ t.className='adm-toast'; },2600);
}
function _admCampoPass(){
  if(_admPass) return '';
  return '<div class="adm-label" style="margin:18px 2px 8px">Confirma tu contraseña</div>'
    + '<input id="adm-pass-field" class="adm-pass-in" type="password" placeholder="Tu contraseña" autocomplete="current-password">';
}
function _admLeerPass(){
  if(_admPass) return _admPass;
  const f=document.getElementById('adm-pass-field');
  return f ? String(f.value||'') : '';
}
async function _admEjecutar(extra, okMsg){
  const pass=_admLeerPass();
  if(!pass){ admToast('Escribe tu contraseña.','err'); return; }
  const cta=document.getElementById('adm-cta');
  let lbl=''; if(cta){ lbl=cta.textContent; cta.disabled=true; cta.textContent='Aplicando…'; }
  try{
    await callBackend('adminAccess', Object.assign({ adminAttuid:_meAttuid(), adminPassword:pass }, extra));
    _admPass=pass;
    admCerrarSheet();
    admToast(okMsg||'Listo','ok');
    adminCargarEquipo();
    const inp=document.getElementById('adm-attuid'); if(inp && inp.value.trim()) adminBuscar();
  }catch(e){
    const msg=(e && e.message)?e.message:'No se pudo aplicar.';
    if(/contrase|credencial|administrador inv/i.test(msg)) _admPass=null;
    admToast(msg,'err');
    if(cta){ cta.disabled=false; cta.textContent=lbl||'Aplicar'; }
  }
}

// [v1.11.15] Puente: dar de baja / reactivar escribe DIRECTO a Firestore (las
// reglas permiten alternar SOLO el campo `activo`), sin pasar por la Cloud
// Function adminAccess (pendiente de cerrar el permiso de invocación). Así la
// baja se aplica de inmediato; como el árbol del DN muestra solo activos, el
// colaborador desaparece del tablero al instante, y es reversible. El borrado
// permanente (Eliminar) y Mover/Asignar siguen yendo por el backend.
async function _admToggleDirecto(attuid, activar){
  const cta=document.getElementById('adm-cta');
  let lbl=''; if(cta){ lbl=cta.textContent; cta.disabled=true; cta.textContent='Aplicando…'; }
  try{
    await loadFirebase();
    const ref=firestoreFns.doc(firestoreDB,'empleados',String(attuid).toUpperCase());
    await firestoreFns.updateDoc(ref, { activo: !!activar });
    admCerrarSheet();
    admToast(activar?'Acceso reactivado':'Acceso deshabilitado','ok');
    adminCargarEquipo();
    const inp=document.getElementById('adm-attuid'); if(inp && inp.value.trim()) adminBuscar();
  }catch(e){
    const msg=(e && e.message)?e.message:'No se pudo aplicar. Revisa tu conexión.';
    admToast(msg,'err');
    if(cta){ cta.disabled=false; cta.textContent=lbl||'Aplicar'; }
  }
}
function admAccionToggle(attuid, activar){
  const d=_admGente[String(attuid).toUpperCase()]||{};
  const verbo=activar?'Reactivar':'Deshabilitar';
  const desc=activar?'Podrá volver a iniciar sesión.':'No podrá iniciar sesión; su sesión se cierra la próxima vez que abra la app.';
  admAbrirSheet(
    '<div class="adm-sheet-h">'+verbo+' acceso</div>'
    +'<div class="adm-sheet-sub"><b>'+_admEsc(d.nombre||attuid)+'</b> · '+_admEsc(attuid)+'<br>'+desc+'</div>'
    +'<button class="adm-sheet-cta" id="adm-cta" onclick="_admToggleDirecto(\''+attuid+'\','+(activar?'true':'false')+')">'+verbo+'</button>'
  );
}

// [v1.11.29] -- Crear usuario (alta directa a Firestore) ----------------------
// El alta escribe directo a empleados (igual que deshabilitar/reactivar) porque
// el Cloud Function adminAccess no se puede modificar desde aqui. La regla
// `create` se abrio SOLO para asesor/gerente bien formados. doc id = ATTUID.
function _admJsStr(s){ return "'" + String(s==null?'':s).replace(/\\/g,'\\\\').replace(/'/g,"\\'") + "'"; }
let _admCrearCtx = null;
function admSheetCrear(tienda, region){
  if(!esAdminAccesos()) return;
  _admCrearCtx = { tienda:String(tienda||''), region:String(region||'') };
  const t = _admCrearCtx.tienda, r = _admCrearCtx.region;
  const tick = '<span class="adm-opt-tick"><svg width="12" height="12" viewBox="0 0 24 24" fill="none"><path d="M5 13l4 4L19 7" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"/></svg></span>';
  admAbrirSheet(
    '<div class="adm-sheet-h">Crear usuario</div>'
    +'<div class="adm-sheet-sub">Se da de alta en <b>'+_admEsc(t)+'</b>'+(r?' &middot; '+_admEsc(r):'')+' y queda activo de inmediato.</div>'
    +'<div class="adm-label" style="margin:16px 2px 8px">ATTUID <span style="font-weight:400;text-transform:none;color:var(--hv2-ink3)">- en MAYUSCULAS</span></div>'
    +'<input id="adm-new-attuid" class="adm-pass-in" type="text" placeholder="Ej. DC499W" autocapitalize="characters" autocomplete="off" oninput="this.value=this.value.toUpperCase()">'
    +'<div class="adm-label" style="margin:16px 2px 8px">Nombre del asesor <span style="font-weight:400;text-transform:none;color:var(--hv2-ink3)">- en MAYUSCULAS</span></div>'
    +'<input id="adm-new-nombre" class="adm-pass-in" type="text" placeholder="Ej. JUAN PEREZ LOPEZ" autocapitalize="characters" autocomplete="off" oninput="this.value=this.value.toUpperCase()">'
    +'<div class="adm-label" style="margin:18px 2px 8px">Es asesor o gerente?</div>'
    +'<div class="adm-opt" data-v="asesor" onclick="admSelUnico(this)">'+tick+'<span class="adm-opt-name">Asesor</span></div>'
    +'<div class="adm-opt" data-v="gerente" onclick="admSelUnico(this)">'+tick+'<span class="adm-opt-name">Gerente</span></div>'
    +'<div style="margin:16px 2px 2px;padding:11px 13px;background:var(--hv2-accent-soft);border:.5px solid rgba(56,138,221,.28);border-radius:12px;font-size:12.5px;line-height:1.55;color:var(--hv2-ink2)">La contrase&ntilde;a inicial ser&aacute; el mismo <b>ATTUID</b> (en may&uacute;sculas). El asesor entra con su ATTUID como usuario y como contrase&ntilde;a.</div>'
    +'<button class="adm-sheet-cta" id="adm-cta" disabled onclick="admConfirmCrear()">Crear usuario</button>'
  );
}
async function admConfirmCrear(){
  if(!esAdminAccesos()) return;
  const ctx = _admCrearCtx || {};
  const tienda = String(ctx.tienda||''), region = String(ctx.region||'');
  const fa = document.getElementById('adm-new-attuid');
  const fn = document.getElementById('adm-new-nombre');
  const attuid = (fa ? String(fa.value||'') : '').toUpperCase().replace(/\s+/g,'');
  const nombre = fn ? String(fn.value||'').trim() : '';
  const rol = (_admSel==='gerente') ? 'gerente' : (_admSel==='asesor' ? 'asesor' : '');
  if(attuid.length < 4 || !/^[A-Z0-9]+$/.test(attuid)){ admToast('ATTUID invalido: solo mayusculas y numeros.','err'); return; }
  if(!nombre){ admToast('Escribe el nombre del asesor.','err'); return; }
  if(!rol){ admToast('Elige si es asesor o gerente.','err'); return; }
  if(!tienda){ admToast('Falta la tienda.','err'); return; }
  const cta = document.getElementById('adm-cta');
  let lbl=''; if(cta){ lbl=cta.textContent; cta.disabled=true; cta.textContent='Creando...'; }
  try{
    await loadFirebase();
    const ref = firestoreFns.doc(firestoreDB,'empleados',attuid);
    const snap = await firestoreFns.getDoc(ref);
    if(snap.exists()){
      // [v1.56] Antes solo decia "ya existe" y ahi te quedabas. Ahora se
      // muestra DONDE esta y, si esta en otra tienda dentro de tu alcance, se
      // ofrece traerlo en vez de obligarte a buscarlo a mano.
      if(cta){ cta.disabled=false; cta.textContent=lbl||'Crear usuario'; }
      admSheetDuplicado(attuid, snap.data()||{}, tienda, region);
      return;
    }
    await firestoreFns.setDoc(ref, {
      attuid: attuid, nombre: nombre, rol: rol,
      tienda: tienda, region: region, activo: true,
      password: attuid,
      creadoPor: _meAttuid(), creadoTs: firestoreFns.serverTimestamp()
    });
    admCerrarSheet();
    admToast((rol==='gerente'?'Gerente':'Asesor')+' creado - '+attuid,'ok');
    _admCrearCtx = null;
    adminCargarEquipo();
  }catch(e){
    const msg=(e && e.message)?e.message:'No se pudo crear. Revisa tu conexion.';
    admToast(/permission|insufficient/i.test(msg)?'Sin permiso para crear (revisa las reglas de Firestore).':msg,'err');
    if(cta){ cta.disabled=false; cta.textContent=lbl||'Crear usuario'; }
  }
}

// [v1.11.36] -- Crear / editar REGIONAL (alta directa, rol regional) ----------
function admSheetCrearRegional(){
  if(!esAdminAccesos()) return;
  const regiones = _meEsGlobal() ? REGIONES_MX.slice() : _misRegiones();
  if(!regiones.length){ admToast('No hay regiones en tu alcance.','err'); return; }
  const tick = '<span class="adm-opt-tick"><svg width="12" height="12" viewBox="0 0 24 24" fill="none"><path d="M5 13l4 4L19 7" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"/></svg></span>';
  let opts=''; regiones.forEach(function(r){ opts += '<div class="adm-opt" data-v="'+_admEsc(r)+'" onclick="admSelUnico(this)">'+tick+'<span class="adm-opt-name">'+_admEsc(r)+'</span></div>'; });
  admAbrirSheet(
    '<div class="adm-sheet-h">Crear regional</div>'
    +'<div class="adm-sheet-sub">Alta de un nuevo regional. Despues le asignas tiendas con "Editar tiendas".</div>'
    +'<div class="adm-sheet-scroll">'
    +'<div class="adm-label" style="margin:4px 2px 8px">ATTUID <span style="font-weight:400;text-transform:none;color:var(--hv2-ink3)">- en MAYUSCULAS</span></div>'
    +'<input id="adm-new-attuid" class="adm-pass-in" type="text" placeholder="Ej. AB123C" autocapitalize="characters" autocomplete="off" oninput="this.value=this.value.toUpperCase()">'
    +'<div class="adm-label" style="margin:16px 2px 8px">Nombre <span style="font-weight:400;text-transform:none;color:var(--hv2-ink3)">- en MAYUSCULAS</span></div>'
    +'<input id="adm-new-nombre" class="adm-pass-in" type="text" placeholder="Ej. JUAN PEREZ LOPEZ" autocapitalize="characters" autocomplete="off" oninput="this.value=this.value.toUpperCase()">'
    +'<div class="adm-label" style="margin:18px 2px 8px">Region</div>'
    + opts
    +'<div style="margin:16px 2px 2px;padding:11px 13px;background:var(--hv2-accent-soft);border:.5px solid rgba(56,138,221,.28);border-radius:12px;font-size:12.5px;line-height:1.55;color:var(--hv2-ink2)">La contrase&ntilde;a inicial ser&aacute; el mismo <b>ATTUID</b>. Empieza sin tiendas; asignaselas despues con "Editar tiendas".</div>'
    +'</div>'
    +'<button class="adm-sheet-cta" id="adm-cta" disabled onclick="admConfirmCrearRegional()">Crear regional</button>'
  );
}
async function admConfirmCrearRegional(){
  if(!esAdminAccesos()) return;
  const region=_admSel||'';
  const fa=document.getElementById('adm-new-attuid');
  const fn=document.getElementById('adm-new-nombre');
  const attuid=(fa?String(fa.value||''):'').toUpperCase().replace(/\s+/g,'');
  const nombre=fn?String(fn.value||'').trim():'';
  if(attuid.length<4 || !/^[A-Z0-9]+$/.test(attuid)){ admToast('ATTUID invalido: solo mayusculas y numeros.','err'); return; }
  if(!nombre){ admToast('Escribe el nombre del regional.','err'); return; }
  if(!region){ admToast('Elige la region.','err'); return; }
  if(REGIONES_MX.indexOf(region)<0){ admToast('Region no valida.','err'); return; }
  if(_meRol()==='director' && _misRegiones().indexOf(region)<0){ admToast('Esa region no esta en tu alcance.','err'); return; }
  const cta=document.getElementById('adm-cta'); let lbl=''; if(cta){ lbl=cta.textContent; cta.disabled=true; cta.textContent='Creando...'; }
  try{
    await loadFirebase();
    const ref=firestoreFns.doc(firestoreDB,'empleados',attuid);
    const snap=await firestoreFns.getDoc(ref);
    if(snap.exists()){ admToast('Ya existe un colaborador con ATTUID '+attuid+'.','err'); if(cta){cta.disabled=false;cta.textContent=lbl||'Crear regional';} return; }
    await firestoreFns.setDoc(ref, { attuid:attuid, nombre:nombre, rol:'regional', region:region, tiendasAsignadas:[], activo:true, password:attuid, creadoPor:_meAttuid(), creadoTs:firestoreFns.serverTimestamp() });
    admCerrarSheet();
    admToast('Regional creado - '+attuid,'ok');
    adminCargarEquipo();
  }catch(e){
    const msg=(e&&e.message)?e.message:'No se pudo crear. Revisa tu conexion.';
    admToast(/permission|insufficient/i.test(msg)?'Sin permiso para crear (revisa las reglas de Firestore).':msg,'err');
    if(cta){cta.disabled=false;cta.textContent=lbl||'Crear regional';}
  }
}
function admSheetEditar(attuid){
  if(!esAdminAccesos()) return;
  const d=_admGente[String(attuid).toUpperCase()]||{};
  admAbrirSheet(
    '<div class="adm-sheet-h">Editar nombre</div>'
    +'<div class="adm-sheet-sub"><b>'+_admEsc(attuid)+'</b> &middot; '+_admEsc(_admRoleTxt(d))+(d.region?' &middot; '+_admEsc(d.region):'')+'</div>'
    +'<div class="adm-label" style="margin:16px 2px 8px">Nombre <span style="font-weight:400;text-transform:none;color:var(--hv2-ink3)">- en MAYUSCULAS</span></div>'
    +'<input id="adm-edit-nombre" class="adm-pass-in" type="text" value="'+_admEsc(d.nombre||'')+'" autocapitalize="characters" autocomplete="off" oninput="this.value=this.value.toUpperCase()">'
    +'<button class="adm-sheet-cta" id="adm-cta" onclick="admConfirmEditar(\''+attuid+'\')">Guardar</button>'
  );
}
async function admConfirmEditar(attuid){
  if(!esAdminAccesos()) return;
  const fn=document.getElementById('adm-edit-nombre');
  const nombre=fn?String(fn.value||'').trim():'';
  if(!nombre){ admToast('El nombre no puede quedar vacio.','err'); return; }
  const cta=document.getElementById('adm-cta'); let lbl=''; if(cta){ lbl=cta.textContent; cta.disabled=true; cta.textContent='Guardando...'; }
  try{
    await loadFirebase();
    await firestoreFns.updateDoc(firestoreFns.doc(firestoreDB,'empleados',String(attuid).toUpperCase()), { nombre:nombre });
    admCerrarSheet();
    admToast('Nombre actualizado','ok');
    adminCargarEquipo();
    const inp=document.getElementById('adm-attuid'); if(inp && inp.value.trim()) adminBuscar();
  }catch(e){
    const msg=(e&&e.message)?e.message:'No se pudo guardar.';
    admToast(msg,'err');
    if(cta){cta.disabled=false;cta.textContent=lbl||'Guardar';}
  }
}
var _admMovState=null;
function admSheetEliminarRegional(attuid){
  if(!esAdminAccesos()) return;
  const d=_admGente[String(attuid).toUpperCase()]||{};
  const tiendas=Array.isArray(d.tiendasAsignadas)?d.tiendasAsignadas.slice():[];
  const lista = tiendas.length ? '<div style="margin-top:7px;font-weight:600;color:var(--hv2-ink)">'+tiendas.map(_admEsc).join(', ')+'</div>' : '';
  const aviso = tiendas.length
    ? 'Sus <b>'+tiendas.length+'</b> tienda(s) quedar&aacute;n <b>sin regional asignado</b>. No se borra personal ni datos; despu&eacute;s puedes reasignarlas a otro regional con "Editar tiendas".'
    : 'No tiene tiendas asignadas.';
  admAbrirSheet(
    '<div class="adm-sheet-h">Eliminar regional</div>'
    +'<div class="adm-sheet-sub"><b>'+_admEsc(d.nombre||attuid)+'</b> &middot; '+_admEsc(attuid)+(d.region?' &middot; '+_admEsc(d.region):'')+'<br>Esto borra al regional de forma permanente. No se puede deshacer.</div>'
    +'<div style="margin:14px 2px 2px;padding:11px 13px;background:rgba(192,57,43,.07);border:.5px solid rgba(192,57,43,.25);border-radius:12px;font-size:12.5px;line-height:1.55;color:var(--hv2-ink2)">'+aviso+lista+'</div>'
    +'<button class="adm-sheet-cta" id="adm-cta" style="background:#C0392B" onclick="admConfirmEliminarRegional(\''+attuid+'\')">Eliminar definitivamente</button>'
  );
}
async function admConfirmEliminarRegional(attuid){
  if(!esAdminAccesos()) return;
  const d=_admGente[String(attuid).toUpperCase()]||{};
  const n=Array.isArray(d.tiendasAsignadas)?d.tiendasAsignadas.length:0;
  const cta=document.getElementById('adm-cta'); let lbl=''; if(cta){ lbl=cta.textContent; cta.disabled=true; cta.textContent='Eliminando...'; }
  try{
    await loadFirebase();
    await firestoreFns.deleteDoc(firestoreFns.doc(firestoreDB,'empleados',String(attuid).toUpperCase()));
    admCerrarSheet();
    admToast(n>0?('Regional eliminado - '+n+' tienda(s) quedaron sin asignar'):'Regional eliminado','ok');
    adminCargarEquipo();
  }catch(e){
    const msg=(e&&e.message)?e.message:'No se pudo eliminar.';
    admToast(/permission|insufficient/i.test(msg)?'Sin permiso para eliminar (revisa las reglas de Firestore).':msg,'err');
    if(cta){cta.disabled=false;cta.textContent=lbl||'Eliminar definitivamente';}
  }
}
async function admSheetMoverTienda(attuid){
  if(!esAdminAccesos()) return;
  const d=_admGente[String(attuid).toUpperCase()]||{};
  const tiendas=Array.isArray(d.tiendasAsignadas)?d.tiendasAsignadas.slice():[];
  if(!tiendas.length){ admToast('Este regional no tiene tiendas asignadas.','err'); return; }
  let regionales=[];
  try{
    await loadFirebase();
    const q=firestoreFns.query(firestoreFns.collection(firestoreDB,'empleados'), firestoreFns.where('rol','==','regional'));
    const snap=await firestoreFns.getDocs(q);
    snap.forEach(function(docu){ const x=docu.data()||{}; const id=String(x.attuid||docu.id).toUpperCase(); if(id!==String(attuid).toUpperCase()){ regionales.push({attuid:id, nombre:x.nombre||id, region:String(x.region||'')}); } });
  }catch(e){ admToast('No se pudieron cargar los regionales.','err'); return; }
  if(!regionales.length){ admToast('No hay otro regional disponible para recibir la tienda.','err'); return; }
  regionales.sort(function(a,b){ return (a.region+a.nombre).localeCompare(b.region+b.nombre); });
  _admMovState={ src:String(attuid).toUpperCase(), srcRegion:String(d.region||''), tienda:null, dest:null, count:null, regionales:regionales };
  const tick='<span class="adm-opt-tick"><svg width="12" height="12" viewBox="0 0 24 24" fill="none"><path d="M5 13l4 4L19 7" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"/></svg></span>';
  let tOpts=''; tiendas.forEach(function(t){ tOpts += '<div class="adm-opt adm-mopt-t" data-v="'+_admEsc(t)+'" onclick="admMovSelT(this)">'+tick+'<span class="adm-opt-name">'+_admEsc(t)+'</span></div>'; });
  let dOpts=''; regionales.forEach(function(r){ dOpts += '<div class="adm-opt adm-mopt-d" data-v="'+_admEsc(r.attuid)+'" onclick="admMovSelD(this)">'+tick+'<span class="adm-opt-name">'+_admEsc(r.nombre)+' <span style="color:var(--hv2-ink3);font-weight:500">&middot; '+(r.region?_admEsc(r.region):'sin regi&oacute;n')+'</span></span></div>'; });
  admAbrirSheet(
    '<div class="adm-sheet-h">Mover tienda</div>'
    +'<div class="adm-sheet-sub">Desde <b>'+_admEsc(d.nombre||attuid)+'</b>'+(d.region?' &middot; '+_admEsc(d.region):'')+'. Se mover&aacute; la tienda y todo su personal al regional destino.</div>'
    +'<div class="adm-sheet-scroll">'
    +'<div class="adm-label" style="margin:4px 2px 8px">&iquest;Qu&eacute; tienda mover?</div>'
    + tOpts
    +'<div class="adm-label" style="margin:18px 2px 8px">&iquest;A qu&eacute; regional?</div>'
    + dOpts
    +'</div>'
    +'<div id="adm-mov-warn" style="display:none;margin:12px 2px 2px;padding:11px 13px;border-radius:12px;font-size:12.5px;line-height:1.55"></div>'
    +'<button class="adm-sheet-cta" id="adm-cta" disabled onclick="admConfirmMoverTienda()">Mover tienda</button>'
  );
}
async function admMovSelT(el){
  if(!_admMovState||!el) return;
  const v=el.getAttribute('data-v');
  const sh=document.getElementById('adm-sheet'); if(sh) sh.querySelectorAll('.adm-mopt-t').forEach(function(o){ o.classList.remove('sel'); });
  el.classList.add('sel');
  _admMovState.tienda=v; _admMovState.count=null;
  _admMovActualizar();
  try{
    await loadFirebase();
    const q=firestoreFns.query(firestoreFns.collection(firestoreDB,'empleados'), firestoreFns.where('tienda','==',v));
    const snap=await firestoreFns.getDocs(q);
    let c=0; snap.forEach(function(){ c++; });
    if(_admMovState && _admMovState.tienda===v){ _admMovState.count=c; _admMovActualizar(); }
  }catch(e){}
}
function admMovSelD(el){
  if(!_admMovState||!el) return;
  const sh=document.getElementById('adm-sheet'); if(sh) sh.querySelectorAll('.adm-mopt-d').forEach(function(o){ o.classList.remove('sel'); });
  el.classList.add('sel');
  _admMovState.dest=el.getAttribute('data-v');
  _admMovActualizar();
}
function _admMovActualizar(){
  const cta=document.getElementById('adm-cta');
  const warn=document.getElementById('adm-mov-warn');
  const st=_admMovState; if(!st) return;
  if(cta) cta.disabled = !(st.tienda && st.dest);
  if(!warn) return;
  if(st.tienda && st.dest){
    const dr=(st.regionales.filter(function(r){ return r.attuid===st.dest; })[0]||{});
    const destRegion=String(dr.region||'');
    const cnt=(st.count==null)?'las personas':(st.count+' persona'+(st.count===1?'':'s'));
    warn.style.display='block';
    if(destRegion && destRegion!==st.srcRegion){
      warn.style.background='rgba(212,150,30,.10)'; warn.style.border='.5px solid rgba(212,150,30,.35)'; warn.style.color='var(--hv2-ink2)';
      warn.innerHTML='Cambio de regi&oacute;n: '+cnt+' de <b>'+_admEsc(st.tienda)+'</b> pasar&aacute;n de <b>'+(st.srcRegion?_admEsc(st.srcRegion):'sin regi&oacute;n')+'</b> a <b>'+_admEsc(destRegion)+'</b>.';
    } else {
      warn.style.background='var(--hv2-accent-soft)'; warn.style.border='.5px solid rgba(56,138,221,.28)'; warn.style.color='var(--hv2-ink2)';
      warn.innerHTML='Misma regi&oacute;n: la tienda <b>'+_admEsc(st.tienda)+'</b> solo cambia de regional.';
    }
  } else { warn.style.display='none'; }
}
// [v1.11.41] Re-atribuye el historico de una tienda movida de region en los
// resumenes diarios. El dashboard por region cuenta via tiendaRegion[reg][tienda]
// (acumulativo por dia, no se autocorrige), por eso al mover una tienda hay que
// trasladar su porcion de region/tiendaRegion/tipoOpRegion de la region vieja a la
// nueva. Solo lee/escribe la coleccion 'resumenes'. Devuelve # de dias modificados.
async function _migrarResumenesRegion(tienda, oldRegion, newRegion){
  const k=function(s){return String(s||'').replace(/[\/\.\[\]\$#\*~`]/g,'_').replace(/\s+/g,'_');};
  const kT=k(tienda), kOld=k(oldRegion), kNew=k(newRegion);
  if(!kT || !kOld || !kNew || kOld===kNew) return 0;
  await loadFirebase();
  const snap=await firestoreFns.getDocs(firestoreFns.collection(firestoreDB,'resumenes'));
  const pend=[];
  snap.forEach(function(docu){
    const d=docu.data()||{};
    const tr=d.tiendaRegion||{};
    if(!tr[kOld] || tr[kOld][kT]==null) return;
    const cnt=tr[kOld][kT]||0;
    // mover en tiendaRegion (copia profunda; son mapas de numeros)
    const nTR=JSON.parse(JSON.stringify(tr));
    nTR[kNew]=nTR[kNew]||{};
    nTR[kNew][kT]=(nTR[kNew][kT]||0)+cnt;
    delete nTR[kOld][kT];
    if(Object.keys(nTR[kOld]).length===0) delete nTR[kOld];
    // ajustar totales por region
    const nReg=Object.assign({}, d.region||{});
    nReg[kOld]=Math.max(0,(nReg[kOld]||0)-cnt);
    if(nReg[kOld]===0) delete nReg[kOld];
    nReg[kNew]=(nReg[kNew]||0)+cnt;
    const upd={tiendaRegion:nTR, region:nReg};
    // ajustar tipoOpRegion usando la porcion de tipoOpTienda de esa tienda (si existe)
    const tot=(d.tipoOpTienda||{})[kT];
    if(tot){
      const nTOR=JSON.parse(JSON.stringify(d.tipoOpRegion||{}));
      nTOR[kOld]=nTOR[kOld]||{POSPAGO:0,RENOVACION:0};
      nTOR[kOld].POSPAGO=Math.max(0,(nTOR[kOld].POSPAGO||0)-(tot.POSPAGO||0));
      nTOR[kOld].RENOVACION=Math.max(0,(nTOR[kOld].RENOVACION||0)-(tot.RENOVACION||0));
      nTOR[kNew]=nTOR[kNew]||{POSPAGO:0,RENOVACION:0};
      nTOR[kNew].POSPAGO=(nTOR[kNew].POSPAGO||0)+(tot.POSPAGO||0);
      nTOR[kNew].RENOVACION=(nTOR[kNew].RENOVACION||0)+(tot.RENOVACION||0);
      upd.tipoOpRegion=nTOR;
    }
    pend.push({ref:firestoreFns.doc(firestoreDB,'resumenes',docu.id), upd:upd});
  });
  let done=0;
  for(let i=0;i<pend.length;i+=400){
    const slice=pend.slice(i,i+400);
    const batch=firestoreFns.writeBatch(firestoreDB);
    slice.forEach(function(pp){ batch.update(pp.ref, pp.upd); });
    await batch.commit();
    done+=slice.length;
  }
  return done;
}
async function admConfirmMoverTienda(){
  if(!esAdminAccesos()||!_admMovState) return;
  const st=_admMovState;
  if(!st.tienda || !st.dest){ admToast('Elige la tienda y el regional destino.','err'); return; }
  const cta=document.getElementById('adm-cta'); let lbl=''; if(cta){ lbl=cta.textContent; cta.disabled=true; cta.textContent='Moviendo...'; }
  try{
    await loadFirebase();
    const refSrc=firestoreFns.doc(firestoreDB,'empleados',st.src);
    const refDest=firestoreFns.doc(firestoreDB,'empleados',st.dest);
    const snapSrc=await firestoreFns.getDoc(refSrc);
    const snapDest=await firestoreFns.getDoc(refDest);
    if(!snapSrc.exists()||!snapDest.exists()){ admToast('El regional origen o destino ya no existe.','err'); if(cta){cta.disabled=false;cta.textContent=lbl||'Mover tienda';} return; }
    const dSrc=snapSrc.data()||{}, dDest=snapDest.data()||{};
    const srcTiendas=(Array.isArray(dSrc.tiendasAsignadas)?dSrc.tiendasAsignadas:[]).filter(function(t){ return t!==st.tienda; });
    const destTiendas=(Array.isArray(dDest.tiendasAsignadas)?dDest.tiendasAsignadas:[]).slice();
    if(destTiendas.indexOf(st.tienda)<0) destTiendas.push(st.tienda);
    const destRegion=String(dDest.region||'');
    if(destRegion && REGIONES_MX.indexOf(destRegion)<0){ admToast('El regional destino tiene una region no valida: '+destRegion+'. Corrigela primero.','err'); if(cta){cta.disabled=false;cta.textContent=lbl||'Mover tienda';} return; }
    const cambiaRegion=(!!destRegion && destRegion!==String(dSrc.region||''));
    let headRefs=[];
    if(cambiaRegion){
      const q=firestoreFns.query(firestoreFns.collection(firestoreDB,'empleados'), firestoreFns.where('tienda','==',st.tienda));
      const snap=await firestoreFns.getDocs(q);
      snap.forEach(function(docu){ headRefs.push(firestoreFns.doc(firestoreDB,'empleados',docu.id)); });
    }
    const batch=firestoreFns.writeBatch(firestoreDB);
    batch.update(refSrc,{tiendasAsignadas:srcTiendas});
    batch.update(refDest,{tiendasAsignadas:destTiendas});
    if(cambiaRegion) headRefs.forEach(function(r){ batch.update(r,{region:destRegion}); });
    await batch.commit();
    // [v1.11.41] Si cambio de region, re-atribuir el historico de la tienda en los
    // resumenes diarios para que el dashboard por region la cuente completa bajo la
    // region nueva. Falla suave: si tronara, el movimiento ya quedo committeado.
    let _migr=0;
    if(cambiaRegion){
      if(cta) cta.textContent='Reatribuyendo historico...';
      try{ _migr=await _migrarResumenesRegion(st.tienda, String(dSrc.region||''), destRegion); }
      catch(e){ console.log('[mover] migracion de resumenes fallo:', e&&e.message); }
    }
    admCerrarSheet();
    const nombreDest=(dDest.nombre||st.dest);
    admToast('Tienda '+st.tienda+' movida a '+nombreDest+(cambiaRegion?(' - '+headRefs.length+' persona(s) a '+destRegion+(_migr?(' - '+_migr+' dia(s) reatribuidos'):'')):''),'ok');
    _admMovState=null;
    adminCargarEquipo();
  }catch(e){
    const msg=(e&&e.message)?e.message:'No se pudo mover la tienda.';
    admToast(/permission|insufficient/i.test(msg)?'Sin permiso (revisa las reglas de Firestore).':msg,'err');
    if(cta){cta.disabled=false;cta.textContent=lbl||'Mover tienda';}
  }
}
// ── [v1.38] ALCANCE DE TIENDAS ───────────────────────────────────────────
// Devuelve [{tienda, region, personas}] SOLO de lo que le toca a quien esta
// logueado. Antes admSheetMover pintaba una lista plana: para un regional sus
// tiendas, y para director / DN TODAS las del padron cargado, sin buscador.
// Con cobertura nacional eso era una lista de cientos, imposible de usar.
//
// Reglas de alcance, en el mismo orden de confianza que el resto de Accesos:
//   • regional  → sus tiendasAsignadas, y nada mas.
//   • director  → las tiendas que viven en SUS regiones (_misRegiones()).
//   • DN/super  → todo lo que haya en el padron cargado.
// La region de cada tienda se deduce de la gente que trabaja ahi, que es la
// misma fuente que usa _admConstruirArbol: si un documento trae una region
// vieja, la tienda cae donde vive la mayoria, no donde diga un campo suelto.
function _admTiendasEnAlcance(){
  var rol=_meRol(), esGlobal=_meEsGlobal();
  var misRegs=_misRegiones().map(function(r){ return String(r).toUpperCase(); });
  var acc={};
  Object.keys(_admGente).forEach(function(id){
    var d=_admGente[id]||{};
    var t=String(d.tienda||'').trim(); if(!t) return;
    var rg=String(d.region||'').trim();
    if(!acc[t]) acc[t]={tienda:t, regiones:{}, personas:0};
    acc[t].personas++;
    if(rg) acc[t].regiones[rg]=(acc[t].regiones[rg]||0)+1;
  });
  // El regional puede tener tiendas asignadas sin gente cargada todavia:
  // se agregan para que pueda mover a alguien hacia una tienda vacia.
  if(rol==='regional'){
    _meTiendas().forEach(function(t){
      t=String(t).trim(); if(!t) return;
      if(!acc[t]) acc[t]={tienda:t, regiones:{}, personas:0};
    });
  }
  var out=[];
  Object.keys(acc).forEach(function(t){
    var o=acc[t];
    var rg=''; var max=-1;
    Object.keys(o.regiones).forEach(function(r){ if(o.regiones[r]>max){max=o.regiones[r];rg=r;} });
    out.push({tienda:t, region:rg||_meRegion()||'', personas:o.personas});
  });
  if(rol==='regional'){
    var mias={}; _meTiendas().forEach(function(t){ mias[String(t).trim()]=true; });
    out=out.filter(function(o){ return mias[o.tienda]; });
  } else if(!esGlobal && misRegs.length){
    out=out.filter(function(o){ return misRegs.indexOf(String(o.region).toUpperCase())>=0; });
  }
  out.sort(function(a,b){
    return String(a.region).localeCompare(String(b.region))
        || String(a.tienda).localeCompare(String(b.tienda));
  });
  return out;
}

// Estado del buscador de la hoja abierta.
var _admPickTiendas=[], _admPickActual='';

function _admPickHTML(filtro){
  var q=String(filtro||'').trim().toLowerCase();
  var lista=_admPickTiendas.filter(function(o){
    if(o.tienda===_admPickActual) return false;          // la tienda actual no es destino
    if(!q) return true;
    return o.tienda.toLowerCase().indexOf(q)>=0 || String(o.region).toLowerCase().indexOf(q)>=0;
  });
  if(!lista.length){
    return '<div class="adm-msg">'+(q
      ? 'Ninguna sucursal coincide con <b>'+_admEsc(filtro)+'</b>.'
      : 'No hay otras tiendas en tu alcance.')+'</div>';
  }
  // Agrupar por region solo cuando el alcance abarca mas de una: para un
  // regional los encabezados serian ruido.
  var regiones=[]; lista.forEach(function(o){ if(regiones.indexOf(o.region)<0) regiones.push(o.region); });
  var agrupar=regiones.length>1;
  var h='', ultima=null;
  lista.forEach(function(o){
    if(agrupar && o.region!==ultima){
      ultima=o.region;
      h+='<div class="adm-msg" style="padding:10px 2px 4px;font-weight:700;color:var(--hv2-ink2)">'+_admEsc(o.region||'Sin región')+'</div>';
    }
    h+='<div class="adm-opt" data-v="'+_admEsc(o.tienda)+'" onclick="admSelUnico(this)">'
      +'<span class="adm-opt-tick"><svg width="12" height="12" viewBox="0 0 24 24" fill="none"><path d="M5 13l4 4L19 7" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"/></svg></span>'
      +'<span class="adm-opt-name">'+_admEsc(o.tienda)
      + (agrupar?'':'')+'</span>'
      +'<span class="adm-opt-cur" style="background:none;color:var(--hv2-ink3);font-weight:600">'+o.personas+'</span>'
      +'</div>';
  });
  return h;
}

function admPickFiltrar(v){
  var box=document.getElementById('adm-pick-list');
  if(box) box.innerHTML=_admPickHTML(v);
  _admSel=null;
  var cta=document.getElementById('adm-cta'); if(cta) cta.disabled=true;
}

function admSheetMover(attuid){
  const d=_admGente[String(attuid).toUpperCase()]||{};
  const actual=String(d.tienda||'');
  _admPickTiendas=_admTiendasEnAlcance();
  _admPickActual=actual;
  const n=_admPickTiendas.filter(function(o){return o.tienda!==actual;}).length;
  admAbrirSheet(
    '<div class="adm-sheet-h">Mover de tienda</div>'
    +'<div class="adm-sheet-sub"><b>'+_admEsc(d.nombre||attuid)+'</b> · ahora en '+_admEsc(actual||'—')+'</div>'
    +'<div style="margin:10px 0 8px"><input id="adm-pick-q" class="adm-input" type="text" autocomplete="off" '
    +'placeholder="Buscar sucursal o región… ('+n+' disponibles)" oninput="admPickFiltrar(this.value)"></div>'
    +'<div class="adm-sheet-scroll" id="adm-pick-list">'+_admPickHTML('')+'</div>'
    +_admCampoPass()
    +'<button class="adm-sheet-cta" id="adm-cta" disabled onclick="admConfirmMover(\''+attuid+'\')">Mover aquí</button>'
  );
}
// ── [v1.38] BORRAR UNA TIENDA DE RAIZ ────────────────────────────────────
// Borra TODOS los documentos de /empleados cuya tienda coincide, y quita la
// tienda de las tiendasAsignadas del regional que la llevaba.
//
// ES IRREVERSIBLE Y NO HAY PAPELERA. Por eso:
//   • Se lista a cada persona que se va a borrar, con nombre y ATTUID.
//   • Hay que ESCRIBIR el nombre de la tienda para habilitar el boton. Un
//     "estas seguro?" se acepta por reflejo; escribir el nombre no.
//   • Solo se borra a rol asesor / gerente. Si en la tienda hay un mando, se
//     aborta ANTES de tocar nada y se dice quien es: las reglas de Firestore
//     tampoco lo permitirian y un batch a medias es peor que no empezar.
//   • DC499W nunca se borra, ni por error.
// El batch es atomico: o se va la tienda completa o no se va nada.
var _admDelTienda=null, _admDelVictimas=[];

function admSheetBorrarTienda(tienda){
  tienda=String(tienda||'');
  _admDelTienda=tienda;
  _admDelVictimas=[];
  var mandos=[];
  Object.keys(_admGente).forEach(function(id){
    var d=_admGente[id]||{};
    if(String(d.tienda||'')!==tienda) return;
    var rol=String(d.rol||'asesor').toLowerCase();
    if(id===SUPER_ADMIN_ATTUID){ mandos.push({id:id,d:d}); return; }
    if(rol!=='asesor' && rol!=='gerente'){ mandos.push({id:id,d:d}); return; }
    _admDelVictimas.push({id:id,d:d});
  });
  if(mandos.length){
    admAbrirSheet(
      '<div class="adm-sheet-h">No se puede eliminar</div>'
      +'<div class="adm-sheet-sub"><b>'+_admEsc(tienda)+'</b></div>'
      +'<div class="adm-msg">Hay '+mandos.length+' persona(s) de mando asignada(s) a esta tienda. '
      +'Muévelas o cámbiales el rol antes de eliminarla:</div>'
      +'<div class="adm-sheet-scroll">'+mandos.map(function(m){
          return '<div class="adm-opt"><span class="adm-opt-name">'+_admEsc(m.d.nombre||m.id)
            +' · '+_admEsc(String(m.d.rol||'').toUpperCase())+'</span></div>'; }).join('')+'</div>'
      +'<button class="adm-sheet-cta" onclick="admCerrarSheet()">Entendido</button>'
    );
    return;
  }
  if(!_admDelVictimas.length){
    // [v1.60] Una tienda VACIA si se puede eliminar: se quita de las
    // tiendasAsignadas de quien la lleve. Antes solo se podia crear y quedaba
    // atorada para siempre, porque este camino cortaba con un aviso.
    admSheetBorrarTiendaVacia(tienda);
    return;
  }
  var lista=_admDelVictimas.map(function(v){
    return '<div class="adm-opt"><span class="adm-opt-name">'+_admEsc(v.d.nombre||v.id)
      +'</span><span class="adm-opt-cur" style="background:none;color:var(--hv2-ink3)">'+_admEsc(v.id)+'</span></div>';
  }).join('');
  admAbrirSheet(
    '<div class="adm-sheet-h">Eliminar tienda</div>'
    +'<div class="adm-sheet-sub">Se borrarán <b>'+_admDelVictimas.length+'</b> colaborador(es) de <b>'+_admEsc(tienda)+'</b>. No se puede deshacer.</div>'
    +'<div class="adm-sheet-scroll">'+lista+'</div>'
    +'<div style="margin:10px 0 6px"><input id="adm-del-confirm" class="adm-input" type="text" autocomplete="off" '
    +'placeholder="Escribe el nombre de la tienda" oninput="admDelValidar()"></div>'
    +_admCampoPass()
    +'<button class="adm-sheet-cta" id="adm-cta" disabled onclick="admConfirmBorrarTienda()" '
    +'style="background:var(--hv2-bad)">Eliminar definitivamente</button>'
  );
}

// [v1.60] Eliminar una tienda que no tiene personal. No hay documentos que
// borrar: la tienda existe solo porque esta en las tiendasAsignadas de algun
// regional o gerente, asi que eliminarla es sacarla de esas listas.
var _admDelVaciaCtx=null;
function admSheetBorrarTiendaVacia(tienda){
  tienda=String(tienda||'');
  var duenos=[];
  Object.keys(_admGente).forEach(function(id){
    var d=_admGente[id]||{};
    if(!Array.isArray(d.tiendasAsignadas)) return;
    if(!d.tiendasAsignadas.some(function(t){ return _admNormTienda(t)===_admNormTienda(tienda); })) return;
    duenos.push({id:String(id).toUpperCase(), nom:String(d.nombre||id), rol:String(d.rol||'')});
  });
  // La sesion propia tambien cuenta: puede no estar en _admGente.
  if(asesorData && Array.isArray(asesorData.tiendasAsignadas)
     && asesorData.tiendasAsignadas.some(function(t){ return _admNormTienda(t)===_admNormTienda(tienda); })
     && !duenos.some(function(x){ return x.id===_meAttuid(); })){
    duenos.push({id:_meAttuid(), nom:String(asesorData.name||_meAttuid()), rol:String(asesorData.rol||'')});
  }
  _admDelVaciaCtx={tienda:tienda, duenos:duenos};
  admAbrirSheet(
    '<div class="adm-sheet-h">Eliminar tienda</div>'
    +'<div class="adm-sheet-sub"><b>'+_admEsc(tienda)+'</b> no tiene personal. Se quitará de quien la lleva.</div>'
    +'<div class="adm-sheet-scroll">'
    + (duenos.length
        ? duenos.map(function(x){
            return '<div class="adm-opt"><span class="adm-opt-name">'+_admEsc(x.nom)
              +'</span><span class="adm-opt-cur" style="background:none;color:var(--hv2-ink3)">'+_admEsc(x.rol.toUpperCase()||'—')+'</span></div>';
          }).join('')
        : '<div class="adm-msg">Ya no está asignada a nadie. No hay nada que eliminar.</div>')
    +'</div>'
    + (duenos.length ? _admCampoPass() : '')
    + (duenos.length
        ? '<button class="adm-sheet-cta" id="adm-cta" style="background:var(--hv2-bad)" onclick="admConfirmBorrarTiendaVacia()">Eliminar tienda</button>'
        : '<button class="adm-sheet-cta" onclick="admCerrarSheet()">Cerrar</button>')
  );
}

async function admConfirmBorrarTiendaVacia(){
  var c=_admDelVaciaCtx;
  if(!c || !c.duenos.length){ admCerrarSheet(); return; }
  var cta=document.getElementById('adm-cta');
  if(cta){ cta.disabled=true; cta.textContent='Eliminando…'; }
  try{
    await loadFirebase();
    for(var k=0;k<c.duenos.length;k++){
      var id=c.duenos[k].id;
      var ref=firestoreFns.doc(firestoreDB,'empleados',id);
      var sn=await firestoreFns.getDoc(ref);
      if(!sn||!sn.exists()) continue;
      var lista=(sn.data()||{}).tiendasAsignadas;
      lista=Array.isArray(lista)?lista:[];
      var resto=lista.filter(function(t){ return _admNormTienda(t)!==_admNormTienda(c.tienda); });
      if(resto.length===lista.length) continue;
      await firestoreFns.updateDoc(ref, {tiendasAsignadas:resto});
      if(_admGente[id]) _admGente[id].tiendasAsignadas=resto;
      if(id===_meAttuid() && asesorData){
        asesorData.tiendasAsignadas=resto.slice();
        try{ saveSesion(asesorData); }catch(e){}
      }
    }
    _admDelVaciaCtx=null;
    admCerrarSheet();
    admToast('Tienda eliminada: '+c.tienda,'ok');
    if(typeof adminCargarEquipo==='function') adminCargarEquipo();
  }catch(e){
    var m=(e&&e.message)?e.message:'Error';
    admToast(/permission|insufficient/i.test(m)?'Sin permiso (revisa las reglas de Firestore).':m,'err');
    if(cta){ cta.disabled=false; cta.textContent='Eliminar tienda'; }
  }
}

function admDelValidar(){
  var el=document.getElementById('adm-del-confirm');
  var cta=document.getElementById('adm-cta');
  if(!el||!cta) return;
  var ok=String(el.value||'').trim().toUpperCase()===String(_admDelTienda||'').trim().toUpperCase();
  cta.disabled=!ok;
}

async function admConfirmBorrarTienda(){
  var tienda=_admDelTienda, victimas=_admDelVictimas.slice();
  if(!tienda||!victimas.length){ admToast('Nada que eliminar.','err'); return; }
  var cta=document.getElementById('adm-cta');
  if(cta){ cta.disabled=true; cta.textContent='Eliminando…'; }
  try{
    await loadFirebase();
    var batch=firestoreFns.writeBatch(firestoreDB);
    victimas.forEach(function(v){
      batch.delete(firestoreFns.doc(firestoreDB,'empleados',v.id));
    });
    // Quitar la tienda de las tiendasAsignadas de quien la llevaba.
    var regionales=[];
    Object.keys(_admGente).forEach(function(id){
      var d=_admGente[id]||{};
      if(!Array.isArray(d.tiendasAsignadas)) return;
      if(d.tiendasAsignadas.indexOf(tienda)<0) return;
      regionales.push(id);
      var resto=d.tiendasAsignadas.filter(function(t){ return t!==tienda; });
      batch.update(firestoreFns.doc(firestoreDB,'empleados',id), {tiendasAsignadas:resto});
    });
    await batch.commit();
    victimas.forEach(function(v){ delete _admGente[v.id]; });
    regionales.forEach(function(id){
      if(_admGente[id] && Array.isArray(_admGente[id].tiendasAsignadas)){
        _admGente[id].tiendasAsignadas=_admGente[id].tiendasAsignadas.filter(function(t){ return t!==tienda; });
      }
    });
    admCerrarSheet();
    admToast('Tienda eliminada: '+victimas.length+' colaborador(es).','ok');
    _admDelTienda=null; _admDelVictimas=[];
    if(typeof adminCargarEquipo==='function') adminCargarEquipo();
  }catch(e){
    var msg=(e&&e.message)?e.message:'Error';
    admToast(/permission|insufficient/i.test(msg)?'Sin permiso para eliminar (revisa las reglas de Firestore).':msg,'err');
    if(cta){ cta.disabled=false; cta.textContent='Eliminar definitivamente'; }
  }
}

// ══ [v1.39] MIGRACION DE ESTRUCTURA ═══════════════════════════════════════
// Reacomoda a quien YA existe en /empleados segun un archivo de estructura.
// NUNCA da de alta a nadie: quien viene en el archivo sin cuenta se LISTA para
// que se cree a mano. Quien tiene cuenta y ya no viene en el archivo NO se
// toca — puede ser de otra region o una baja que se maneja aparte.
//
// La llave es el NOMBRE normalizado. Es la unica que comparten los dos
// sistemas: el HC identifica por Nº de empleado y TechGuide por ATTUID, y no
// hay columna que los una. Por eso SIEMPRE hay vista previa antes de aplicar.
//
// LIMITE CONOCIDO: las reglas de Firestore no permiten cambiar `rol`, asi que
// si el archivo dice GERENTE y la cuenta dice asesor, se reporta pero no se
// corrige desde aqui. Hay que hacerlo en la consola.
var _migPlan=null;
// Version de la estructura cargada. Subirla cuando llegue un archivo nuevo
// hace que el boton de aplicar reaparezca para todos.
var PAC_VER_ESPERADA='pacifico-septiembre-2026';

function _migNorm(s){
  s=String(s||'').normalize('NFD').replace(/[\u0300-\u036f]/g,'');
  return s.toUpperCase().replace(/\s+/g,' ').trim();
}

async function admSheetMigrarPacifico(){
  if(!_meEsGlobal()){ admToast('Solo dirección nacional puede aplicar una estructura.','err'); return; }
  admAbrirSheet('<div class="adm-sheet-h">Estructura Pacífico</div><div class="adm-msg">Cargando…</div>');
  try{
    if(typeof window.PAC_GENTE==='undefined'){
      await new Promise(function(res,rej){
        var sc=document.createElement('script');
        sc.src='estructura-pacifico.js?v='+(window.BUILD_ID||'0');
        sc.onload=res; sc.onerror=function(){ rej(new Error('No se pudo cargar estructura-pacifico.js')); };
        document.head.appendChild(sc);
      });
    }
    await loadFirebase();
    var col=firestoreFns.collection(firestoreDB,'empleados');
    var qs=await firestoreFns.getDocs(col);
    var padron={};           // nombre normalizado -> {id, d}
    var colisiones={};
    qs.forEach(function(sn){
      var d=sn.data()||{};
      var k=_migNorm(d.nombre);
      if(!k) return;
      if(padron[k]) colisiones[k]=true;
      padron[k]={id:sn.id, d:d};
    });
    var mueve=[], sinCuenta=[], rolMal=[], igual=0;
    window.PAC_GENTE.forEach(function(g){
      var hit=padron[g.n];
      if(!hit){ sinCuenta.push(g); return; }
      var rolArchivo=(g.p==='G')?'gerente':'asesor';
      var rolCuenta=String(hit.d.rol||'asesor').toLowerCase();
      if(rolCuenta!==rolArchivo && (rolCuenta==='asesor'||rolCuenta==='gerente')) rolMal.push({g:g,id:hit.id,de:rolCuenta,a:rolArchivo});
      var cambiaT=String(hit.d.tienda||'')!==g.t;
      var cambiaR=regionCanon(hit.d.region)!=='PACIFICO';
      if(cambiaT||cambiaR) mueve.push({id:hit.id, nombre:g.n, deT:String(hit.d.tienda||'—'), aT:g.t,
                                        deR:String(hit.d.region||'—'), aR:'PACIFICO', colision:!!colisiones[g.n]});
      else igual++;
    });
    // tiendasAsignadas de cada regional, segun el archivo
    var porRegional={};
    Object.keys(window.PAC_TIENDAS).forEach(function(t){
      var rg=window.PAC_TIENDAS[t];
      (porRegional[rg]=porRegional[rg]||[]).push(t);
    });
    var regAjuste=[], regSinCuenta=[];
    Object.keys(porRegional).forEach(function(rg){
      var hit=padron[rg];
      if(!hit){ regSinCuenta.push(rg); return; }
      var act=Array.isArray(hit.d.tiendasAsignadas)?hit.d.tiendasAsignadas.slice().sort():[];
      var nue=porRegional[rg].slice().sort();
      if(JSON.stringify(act)!==JSON.stringify(nue)) regAjuste.push({id:hit.id,nombre:rg,de:act.length,a:nue.length,tiendas:nue});
    });

    // [v1.39.3] REGIONALES QUE YA NO LLEVAN ESTAS TIENDAS.
    // Faltaba esto y era el hueco grande: solo se ajustaban los 9 regionales
    // QUE VIENEN en el archivo. Quien ya era regional en TechGuide y no aparece
    // en la estructura nueva (Juan Manuel Barajas, por ejemplo) se quedaba con
    // sus tiendasAsignadas intactas, asi que el arbol seguia colgando esas
    // sucursales de el Y del regional nuevo al mismo tiempo.
    // Ahora se le QUITAN solo las tiendas que la estructura reasigno. Si lleva
    // tiendas de otra region, esas no se tocan: no es una baja, es dejar de
    // llevar Pacifico.
    var tiendasEstructura={};
    Object.keys(window.PAC_TIENDAS).forEach(function(t){ tiendasEstructura[t]=true; });
    var nuevosDuenos={};
    regAjuste.forEach(function(r){ nuevosDuenos[r.id]=true; });
    Object.keys(porRegional).forEach(function(rg){ if(padron[rg]) nuevosDuenos[padron[rg].id]=true; });
    var regPierde=[];
    qs.forEach(function(sn){
      var d=sn.data()||{};
      if(!Array.isArray(d.tiendasAsignadas) || !d.tiendasAsignadas.length) return;
      if(nuevosDuenos[sn.id]) return;                       // ya se le fija su lista nueva
      var quedan=d.tiendasAsignadas.filter(function(t){ return !tiendasEstructura[String(t)]; });
      if(quedan.length===d.tiendasAsignadas.length) return; // no lleva ninguna de estas
      regPierde.push({id:sn.id, nombre:String(d.nombre||sn.id),
                      pierde:d.tiendasAsignadas.length-quedan.length,
                      quedan:quedan});
    });
    _migPlan={mueve:mueve, regAjuste:regAjuste, regPierde:regPierde};
    var dudosos=mueve.filter(function(m){return m.colision;});
    var h='<div class="adm-sheet-h">Estructura Pacífico</div>'
      +'<div class="adm-sheet-sub">'+window.PAC_META.gente+' personas · '+window.PAC_META.tiendas+' tiendas · 9 regionales</div>'
      +'<div class="adm-sheet-scroll">'
      +'<div class="adm-msg"><b>'+mueve.length+'</b> se reacomodan (tienda o región)</div>'
      +'<div class="adm-msg"><b>'+igual+'</b> ya están donde deben</div>'
      +'<div class="adm-msg"><b>'+regAjuste.length+'</b> regionales con tiendas a ajustar</div>'
      +'<div class="adm-msg" style="color:var(--hv2-ink3)"><b>'+sinCuenta.length+'</b> del archivo SIN cuenta en TechGuide — no se crean, se listan abajo</div>'
      +(regSinCuenta.length?('<div class="adm-msg" style="color:var(--hv2-bad)"><b>'+regSinCuenta.length+'</b> regionales del archivo sin cuenta: '+regSinCuenta.map(_admEsc).join(', ')+'</div>'):'')
      +(regPierde.length?('<div class="adm-msg" style="color:var(--hv2-bad)"><b>'+regPierde.length+'</b> regional(es) dejan de llevar tiendas de Pacífico: '
          +regPierde.map(function(r){ return _admEsc(r.nombre)+' (−'+r.pierde+(r.quedan.length?(', le quedan '+r.quedan.length+' de otra región'):', se queda sin tiendas')+')'; }).join(' · ')+'</div>'):'')
      +(rolMal.length?('<div class="adm-msg" style="color:var(--hv2-bad)"><b>'+rolMal.length+'</b> con rol distinto al archivo — NO se corrige desde aquí (las reglas no dejan tocar rol)</div>'):'')
      +(dudosos.length?('<div class="adm-msg" style="color:var(--hv2-bad)">⚠ <b>'+dudosos.length+'</b> con nombre repetido en el padrón: revísalos a mano antes de aplicar</div>'):'');
    h+='<div class="adm-msg" style="margin-top:8px;font-weight:700;color:var(--hv2-ink2)">Se reacomodan</div>';
    mueve.slice(0,40).forEach(function(m){
      h+='<div class="adm-opt"><span class="adm-opt-name">'+_admEsc(m.nombre)+'<br><span style="font-size:11px;color:var(--hv2-ink3)">'
        +_admEsc(m.deT)+' → '+_admEsc(m.aT)+'</span></span><span class="adm-opt-cur" style="background:none;color:var(--hv2-ink3)">'+_admEsc(m.id)+'</span></div>';
    });
    if(mueve.length>40) h+='<div class="adm-msg">…y '+(mueve.length-40)+' más.</div>';
    if(sinCuenta.length){
      h+='<div class="adm-msg" style="margin-top:8px;font-weight:700;color:var(--hv2-ink2)">Sin cuenta — créalos a mano si los necesitas</div>';
      sinCuenta.slice(0,30).forEach(function(g){
        h+='<div class="adm-opt"><span class="adm-opt-name">'+_admEsc(g.n)+'<br><span style="font-size:11px;color:var(--hv2-ink3)">'+_admEsc(g.t)+'</span></span></div>';
      });
      if(sinCuenta.length>30) h+='<div class="adm-msg">…y '+(sinCuenta.length-30)+' más.</div>';
    }
    h+='</div>'+_admCampoPass()
      +'<button class="adm-sheet-cta" id="adm-cta"'+((mueve.length||regAjuste.length||regPierde.length)?'':' disabled')
      +' onclick="admConfirmMigrarPacifico()">Aplicar a '+(mueve.length+regAjuste.length+regPierde.length)+' documento(s)</button>';
    admAbrirSheet(h);
  }catch(e){
    admAbrirSheet('<div class="adm-sheet-h">Estructura Pacífico</div><div class="adm-msg adm-err">'
      +_admEsc((e&&e.message)||'Error')+'</div><button class="adm-sheet-cta" onclick="admCerrarSheet()">Cerrar</button>');
  }
}

async function admConfirmMigrarPacifico(){
  if(!_migPlan){ admToast('Vuelve a abrir la vista previa.','err'); return; }
  var cta=document.getElementById('adm-cta');
  if(cta){ cta.disabled=true; cta.textContent='Aplicando…'; }
  try{
    await loadFirebase();
    var todos=_migPlan.mueve.slice(), regs=_migPlan.regAjuste.slice(), hechos=0;
    // [v1.39] Antes esto eran DOS pasadas: una escribiendo {tienda} y otra
    // {region}, o sea el doble de escrituras sobre el mismo documento. Ahora
    // va en un solo update por persona, y la regla (4) de Firestore acepta los
    // dos campos juntos. Firestore topa el batch en 500: se parte en tandas.
    for(var i=0;i<todos.length;i+=400){
      var b=firestoreFns.writeBatch(firestoreDB);
      todos.slice(i,i+400).forEach(function(m){
        var cambio={};
        if(String(m.deT)!==String(m.aT)) cambio.tienda=m.aT;
        if(regionCanon(m.deR)!=='PACIFICO') cambio.region='PACIFICO';
        if(Object.keys(cambio).length) b.update(firestoreFns.doc(firestoreDB,'empleados',m.id), cambio);
      });
      await b.commit(); hechos+=Math.min(400,todos.length-i);
    }
    var pierde=(_migPlan.regPierde||[]);
    if(regs.length || pierde.length){
      var b3=firestoreFns.writeBatch(firestoreDB);
      regs.forEach(function(r){ b3.update(firestoreFns.doc(firestoreDB,'empleados',r.id), {tiendasAsignadas:r.tiendas}); });
      // Al regional saliente se le deja SOLO lo que no reasigno la estructura.
      pierde.forEach(function(r){ b3.update(firestoreFns.doc(firestoreDB,'empleados',r.id), {tiendasAsignadas:r.quedan}); });
      await b3.commit();
    }
    admCerrarSheet();
    try{ localStorage.setItem('pmx_estructura_aplicada', PAC_VER_ESPERADA); }catch(e){}
    var _bt=document.getElementById('adm-btn-estructura'); if(_bt) _bt.remove();
    admToast('Estructura aplicada: '+hechos+' personas, '+regs.length+' regionales y '+pierde.length+' liberados.','ok');
    _migPlan=null;
    if(typeof adminCargarEquipo==='function') adminCargarEquipo();
  }catch(e){
    var msg=(e&&e.message)?e.message:'Error';
    admToast(/permission|insufficient/i.test(msg)?'Sin permiso (revisa las reglas de Firestore).':msg,'err');
    if(cta){ cta.disabled=false; cta.textContent='Reintentar'; }
  }
}


// ══════════════════════════════════════════════════════════════════════════
// [v1.40] PRE-REGISTRO iPHONE 18
//
// Modulo temporal de lanzamiento. Para apagarlo: PRERREGISTRO_OFF = true.
// Desaparece el contador, el boton y la pantalla, sin desplegar nada mas.
//
// MODELO DE DATOS — decidido con Diego (opcion C):
//   • El DETALLE (nombre, telefono, cuenta) vive en /prerregistros_ip18 con
//     `list` NEGADO en las reglas. Nadie puede volcar la coleccion: es la
//     unica forma de que no exista una base publica de clientes con numero
//     de cuenta en una app sin autenticacion real.
//   • El ASESOR ve los suyos como un mini-CRM. Su lista de ids vive en
//     localStorage, asi que carga al instante, funciona sin red, y no abre
//     ninguna via de lectura para terceros.
//     LIMITE CONOCIDO: si borra el cache o cambia de telefono, pierde SU
//     vista. El dato sigue en Firestore para la campana; lo que se pierde es
//     la lista local. Es el precio de no publicar la base.
//   • Los LIDERES ven SOLO LA CANTIDAD, igual que con las cotizaciones:
//     contadores agregados en /resumenes/prerregistro_ip18, con total,
//     region{} y tienda{}. Un solo documento, una sola lectura, y las reglas
//     de /resumenes ya lo permiten — no hizo falta abrir nada nuevo.
// ══════════════════════════════════════════════════════════════════════════
// [v1.71.1] APAGADO el 26-sep-2026 por decision de Diego: la campana termino.
// No se borra nada: el codigo, las listas de los asesores y los resumenes por
// dia siguen en Firestore. Para reactivarlo basta con volver a false.
window.PRERREGISTRO_OFF = true;
// [v1.47] PRE_DOC quedo fuera de uso: era el documento de contadores
// incrementales. Se conserva el nombre solo como referencia historica por si
// hay que limpiarlo a mano en la consola. Nada lo lee ni lo escribe.
var PRE_DOC = 'prerregistro_ip18';
var PRE_LS  = 'pmx_prerregistros_ip18';
var PRE_TITULO = 'iPhone 18';

// Modelos y colores oficiales del anuncio de Apple del 9-sep-2026. Se eligen
// de boton, nunca se escriben: un "prpo max" mal tecleado ensucia el reporte
// y no hay forma de corregirlo despues sin ir doc por doc.
var PRE_MODELOS = ['iPhone 18 Pro 256 GB','iPhone 18 Pro 512 GB',
                   'iPhone 18 Pro Max 256 GB','iPhone 18 Pro Max 512 GB'];
var PRE_COLORES = ['Negro','Plata','Glacier','Burgundy'];

function preActivo(){ return !window.PRERREGISTRO_OFF; }

// ── Lista del asesor ─────────────────────────────────────────────────────
// [OPCION 2] Vive en /prerregistros_idx/{ATTUID}: un solo documento con el
// resumen de sus registros. Se lee de UNA vez y lo sigue a cualquier telefono.
// localStorage queda como cache para que la hoja abra instantanea y funcione
// sin senal; el indice manda cuando hay red.
function preLeerLocal(){
  try{ var r=localStorage.getItem(PRE_LS); return r?(JSON.parse(r)||[]):[]; }catch(e){ return []; }
}
function preGuardarLocal(arr){
  try{ localStorage.setItem(PRE_LS, JSON.stringify(arr.slice(0,300))); }catch(e){}
}
async function preLeerIndice(){
  try{
    var att=String((asesorData&&asesorData.attuid)||'').toUpperCase();
    if(!att) return null;
    await loadFirebase();
    var sn=await firestoreFns.getDoc(firestoreFns.doc(firestoreDB,'prerregistros_idx',att));
    if(!sn || !sn.exists()) return [];
    var d=sn.data()||{};
    return Array.isArray(d.items)?d.items:[];
  }catch(e){ console.warn('[pre] indice', e && e.message); return null; }
}

// ── CONTADORES Y CONCENTRADO ─────────────────────────────────────────────
// Dos documentos dentro de /resumenes, que ya permite escritura: no hizo falta
// abrir ninguna coleccion nueva.
//
//   prerregistro_ip18            LIGERO. total, region{}, tienda{}, modelo{},
//                                color{}, y las compuestas tienda_modelo{} /
//                                tienda_color{} para desglosar una sucursal
//                                sin leer nada mas. Tambien tienda_region{},
//                                que permite armar el arbol sin tocar /empleados.
//   prerregistro_ip18_asesores   PESADO. {ATTUID:{n, nom, t}}. Solo se lee al
//                                bajar al nivel de asesores.
//
// La tarjeta del home lee SOLO el ligero. El concentrado lee el pesado al abrir.
var PRE_DOC_ASE = 'prerregistro_ip18_asesores';   // [v1.48] retirado, ver abajo
// [v1.48] PERIODOS — mismo modelo que el tablero de cotizaciones.
// Un documento por dia en /resumenes, leido con getDateRange() + lectura en
// paralelo, igual que leerResumenes(). Dentro de cada dia el resumen sigue
// siendo ABSOLUTO por asesor: el asesor reescribe su entrada de ESE dia a
// partir de su propia lista. Nada de sumar o restar deltas.
var PRE_INICIO = '2026-09-12';                    // arranque de la campana
function preDocDia(fecha){ return 'prerregistro_' + fecha; }
var _preAse=null, _preRuta=[];

function _preNivelesDe(rol){
  rol=String(rol||'asesor').toLowerCase();
  if(rol==='director_nacional') return ['region','regional','tienda','asesor'];
  if(rol==='director')          return ['regional','tienda','asesor'];
  if(rol==='regional')          return ['tienda','asesor'];
  if(rol==='gerente')           return ['asesor'];
  return [];
}
function preVeConcentrado(){ return _preNivelesDe(asesorData&&asesorData.rol).length>0; }

// Tiendas que le tocan a quien esta logueado, por rol.
// [v1.53] Devuelve la region canonica SOLO si existe en REGIONES_MX. Misma
// regla que el mapa CANON de _admConstruirArbol.
function _preRegionValida(r){
  var c=(typeof regionCanon==='function')?regionCanon(r):String(r||'').trim().toUpperCase();
  if(!c) return '';
  var lista=(typeof REGIONES_MX!=='undefined')?REGIONES_MX:[];
  return (lista.indexOf(c)>=0) ? c : '';
}

// [v1.47] Region de una tienda segun lo que reportan sus propios asesores.
// Respaldo cuando el padron aun no carga o la tienda no aparece ahi.
function _preRegionDe(t){
  var ase=_preAse||{}, r='';
  Object.keys(ase).forEach(function(att){
    var d=ase[att]||{};
    // La region que reporto el asesor tambien se valida: si trae basura, no
    // se usa como respaldo — se prefiere "Sin region" a inventar una.
    if(_kResumen(d.t||'')===t && d.r){
      var v=_preRegionValida(String(d.r).replace(/_/g,' '));
      if(v) r=_kResumen(v);
    }
  });
  return r;
}

// [v1.47] Las tiendas salen de los resumenes de asesor: solo las que tienen al
// menos un pre-registro vivo. Antes salian de un mapa incremental que conservaba
// llaves en cero — de ahi el "1 tienda, 0 pre-registros" de la captura.
function _preMisTiendas(){
  var rol=String((asesorData&&asesorData.rol)||'asesor').toLowerCase();
  var ase=_preAse||{}, jer=_preJerarquia||{tienda_region:{}, roster:{}};
  var t2r=jer.tienda_region||{}, ros=jer.roster||{};
  var todas=[];
  // [v1.49] Las tiendas salen del PADRON, no solo de las que capturaron. Antes
  // una tienda sin un solo pre-registro no existia para la pantalla: no se
  // podia ver quien no ha arrancado, que es justo lo que se quiere vigilar.
  Object.keys(ros).forEach(function(att){
    var t=_kResumen((ros[att]||{}).t||''); if(!t) return;
    if(todas.indexOf(t)<0) todas.push(t);
  });
  // Y las que capturaron aunque su gente ya no este en el padron.
  Object.keys(ase).forEach(function(att){
    var d=ase[att]||{};
    if((Number(d.n)||0)<=0) return;
    var t=_kResumen(d.t||''); if(!t) return;
    if(todas.indexOf(t)<0) todas.push(t);
  });
  if(rol==='director_nacional') return todas;
  if(rol==='director'){
    var regs=((typeof _misRegiones==='function')?_misRegiones():[]).map(function(r){return _kResumen(r);});
    return todas.filter(function(t){
      return regs.indexOf(_kResumen(t2r[t]||_preRegionDe(t)||''))>=0;
    });
  }
  var mias=(asesorData.tiendasAsignadas&&asesorData.tiendasAsignadas.length)
    ? asesorData.tiendasAsignadas : [asesorData.tienda||asesorData.sucursal||''];
  var k=mias.filter(Boolean).map(function(x){ return _kResumen(x); });
  return todas.filter(function(t){ return k.indexOf(t)>=0; });
}

// [v1.47] Totales del ambito, sumando los resumenes de los asesores que caen
// dentro. Cero aritmetica incremental: se suma lo que cada asesor reporta.
function _preTotales(tiendas){
  var ase=_preAse||{}, out={total:0, pos:0, ren:0, tienda:{}, tiendaPos:{}, tiendaRen:{}, region:{}, mod:{}, col:{}};
  Object.keys(ase).forEach(function(att){
    var d=ase[att]||{}, n=Number(d.n)||0;
    if(n<=0) return;
    var t=_kResumen(d.t||'');
    if(tiendas.indexOf(t)<0) return;
    out.total += n; out.pos += (Number(d.pos)||0); out.ren += (Number(d.ren)||0);
    out.tienda[t]=(out.tienda[t]||0)+n;
    out.tiendaPos[t]=(out.tiendaPos[t]||0)+(Number(d.pos)||0);
    out.tiendaRen[t]=(out.tiendaRen[t]||0)+(Number(d.ren)||0);
    var r=_kResumen(d.r||''); if(r) out.region[r]=(out.region[r]||0)+n;
    Object.keys(d.mod||{}).forEach(function(k){ out.mod[k]=(out.mod[k]||0)+(d.mod[k]||0); });
    Object.keys(d.col||{}).forEach(function(k){ out.col[k]=(out.col[k]||0)+(d.col[k]||0); });
  });
  return out;
}

// [v1.48] Padron del ambito: quien PUEDE capturar, tenga o no registros. De
// aqui salen los SIN ACTIVIDAD, igual que calcularActividadRegionales().
function _prePadronEn(tiendas){
  var ros=(_preJerarquia&&_preJerarquia.roster)||{}, ase=_preAse||{}, out=[];
  Object.keys(ros).forEach(function(att){
    var p=ros[att]||{};
    if(tiendas.indexOf(p.t)<0) return;
    var d=ase[att]||{};
    out.push({attuid:att, nom:p.nom||att, t:p.t, rol:p.rol,
              n:Number(d.n)||0, pos:Number(d.pos)||0, ren:Number(d.ren)||0});
  });
  // Quien capturo pero no esta en el padron (cambio de tienda, baja): igual sale.
  Object.keys(ase).forEach(function(att){
    if(ros[att]) return;
    var d=ase[att]||{};
    if(tiendas.indexOf(_kResumen(d.t||''))<0 || (Number(d.n)||0)<=0) return;
    out.push({attuid:att, nom:d.nom||att, t:_kResumen(d.t||''), rol:'asesor',
              n:Number(d.n)||0, pos:Number(d.pos)||0, ren:Number(d.ren)||0});
  });
  // Activos primero por volumen, inactivos al final por nombre. Igual que el tablero.
  out.sort(function(a,b){
    if((a.n>0)!==(b.n>0)) return a.n>0?-1:1;
    if(a.n!==b.n) return b.n-a.n;
    return String(a.nom).localeCompare(String(b.nom));
  });
  return out;
}

async function preContarAlcance(){
  try{
    if(!asesorData) return 0;
    // [v1.50] Solo el DIA, igual que contarEquipoHoy() con las cotizaciones.
    // El acumulado de la campana vive en la pantalla, con su selector.
    // [v1.57] Fecha LOCAL, no UTC. El tablero usa fechaToISO() y yo usaba
    // toISOString(): despues de las 18:00 en Mexico ya es el dia siguiente en
    // UTC, asi que el home leia el documento de MANANA y el concentrado el de
    // HOY. De ahi 5 contra 48. Es el mismo bug que cotizaciones ya tenia
    // arreglado desde v1.9.14 y que yo reintroduje.
    var hoy=fechaToISO(new Date());
    var rol=String(asesorData.rol||'asesor').toLowerCase();
    if(rol==='asesor'){
      return preLeerLocal().filter(function(x){ return String(x.fecha||'')===hoy; }).length;
    }
    // [v1.49] FALTABA MIGRAR ESTO al modelo por dia: seguia leyendo el
    // documento unico retirado en v1.48, asi que la tarjeta del home decia 0
    // mientras la pantalla mostraba el dato correcto. Ahora lee los mismos dias
    // que el concentrado, con el periodo que tenga seleccionado.
    // Una sola lectura: el documento del dia. Antes leia toda la campana en
    // cada carga del home, que a fin de mes serian ~20 lecturas por entrada.
    _preAse=await preLeerPeriodo([hoy]);
    return _preNoNeg(_preTotales(_preMisTiendas()).total);
  }catch(e){ console.warn('[pre] contar', e && e.message); return null; }
}

async function preRefrescarTarjeta(){
  var div=document.getElementById('hv2-pre-div'), item=document.getElementById('hv2-pulse-pre'),
      cta=document.getElementById('hv2-pre-cta');
  if(!item) return;
  if(!preActivo() || !asesorData){
    if(div)div.style.display='none'; item.style.display='none'; if(cta)cta.style.display='none';
    return;
  }
  var rol=String(asesorData.rol||'asesor').toLowerCase();
  var captura=(rol==='asesor'||rol==='gerente');
  if(div)div.style.display=''; item.style.display='';
  // [v1.41] El boton de capturar solo lo ve quien vende. Regional, director y
  // DN no capturan: para ellos el CONTADOR es el que abre el concentrado.
  if(cta) cta.style.display = captura ? '' : 'none';
  item.style.cursor = preVeConcentrado() ? 'pointer' : '';
  // OJO: no pasar showPrerregistro directo — el onclick le manda el MouseEvent
  // como primer argumento y caeria en soloPeriodo=true, sin releer la estructura.
  item.onclick = preVeConcentrado() ? function(){ showPrerregistro(); } : null;
  var lbl=document.getElementById('hv2-pre-lbl');
  if(lbl) lbl.textContent = (rol==='asesor') ? 'pre-registraste hoy' : 'pre-registros de hoy';
  var n=await preContarAlcance();
  var num=document.getElementById('hv2-pre-num');
  if(num) num.textContent = (n===null?'—':String(n));
}

// ── PANTALLA DE CONCENTRADO ──────────────────────────────────────────────
// Pantalla propia (#s-prerregistro), con la misma estructura que Accesos y el
// tablero de Actividad: hero con titulo, resumen de alcance arriba, migas de
// ruta, y el cuerpo debajo. NO es una hoja emergente.
//
// La jerarquia tienda -> regional -> region se resuelve del PADRON, no de un
// campo escrito al capturar. Asi funciona con los registros que ya existen y
// no depende de que el asesor traiga datos que su documento no tiene.
var _preJerarquia=null, _preVerTodos=false;
function preToggleVerTodos(){ _preVerTodos=!_preVerTodos; _preRender(); }

function _preNom(k){ return String(k||'').replace(/_/g,' '); }

// [v1.52] La cache se ata al ATTUID: al cambiar de usuario se recarga sola.
// Antes era global y para siempre, asi que un arbol armado con datos parciales
// se quedaba pegado el resto de la sesion.
var _preJerarquiaDe=null;
async function _preCargarJerarquia(){
  var yo=String((asesorData&&asesorData.attuid)||'').toUpperCase();
  if(_preJerarquia && _preJerarquiaDe===yo) return _preJerarquia;
  _preJerarquiaDe=yo;
  // [v1.48] Ademas de la jerarquia, se arma el PADRON de quien puede capturar
  // (asesor y gerente). De ahi salen los que llevan cero: el tablero hace lo
  // mismo en calcularActividadRegionales para marcar SIN ACTIVIDAD.
  var mapa={tienda_region:{}, tienda_regional:{}, roster:{}};
  try{
    // [v1.52] SIEMPRE se lee el padron completo. Antes reusaba _admGente "para
    // ahorrar una lectura", pero ese objeto NO es el padron: para un regional o
    // gerente, Accesos lo carga acotado a sus tiendas (query con where tienda in
    // ...). El concentrado heredaba ese recorte y el arbol se quedaba con una
    // sola region — que es justo lo que se veia.
    await loadFirebase();
    var qs=await firestoreFns.getDocs(firestoreFns.collection(firestoreDB,'empleados'));
    var fuente={}; qs.forEach(function(sn){ fuente[sn.id]=sn.data()||{}; });
    var votos={};
    Object.keys(fuente).forEach(function(id){
      var d=fuente[id]||{};
      var t=_kResumen(String(d.tienda||'').trim()); if(!t) return;
      // [v1.53] SOLO votan las regiones del catalogo oficial. El padron trae
      // valores sucios con numeros romanos —"NORTE I", "NOROESTE II",
      // "CENTRO I"— que no existen en REGIONES_MX. Accesos ya los descarta con
      // su mapa CANON y yo los estaba aceptando crudos: por eso la pantalla
      // listaba 11 regiones en vez de 7.
      // Una tienda cae en su region por mayoria de los votos VALIDOS de su
      // gente, igual que _admConstruirArbol. Si nadie tiene region valida,
      // queda en "Sin region" — que es una senal de dato sucio, no una region.
      var rg=_preRegionValida(d.region);
      if(rg){ votos[t]=votos[t]||{}; votos[t][rg]=(votos[t][rg]||0)+1; }
      var rol=String(d.rol||'asesor').toLowerCase();
      if((rol==='asesor'||rol==='gerente') && d.activo!==false){
        mapa.roster[String(id).toUpperCase()]={nom:String(d.nombre||id), t:t, r:_kResumen(rg||''), rol:rol};
      }
    });
    Object.keys(votos).forEach(function(t){
      var o=votos[t], mx=-1, g='';
      Object.keys(o).forEach(function(r){ if(o[r]>mx){mx=o[r];g=r;} });
      mapa.tienda_region[t]=g;
    });
    // Regional: quien tiene la tienda en sus tiendasAsignadas.
    Object.keys(fuente).forEach(function(id){
      var d=fuente[id]||{};
      if(!Array.isArray(d.tiendasAsignadas)) return;
      d.tiendasAsignadas.forEach(function(x){
        var k=_kResumen(String(x||'').trim());
        if(k) mapa.tienda_regional[k]=String(d.nombre||id);
      });
    });
  }catch(e){ console.warn('[pre] jerarquia', e && e.message); }
  _preJerarquia=mapa;
  return mapa;
}

function preRutaIr(i){
  var respaldo=_preRuta.slice();
  _preRuta=_preRuta.slice(0,i);
  try{ _preRender(); }
  catch(e){ _preRuta=respaldo; console.warn('[pre] ruta', e && e.message); }
}

// [v1.43] El boton ‹ del encabezado sube UN nivel si estas dentro de la ruta,
// y solo sale al home cuando ya estas en la raiz. Antes siempre salia al home:
// entrabas a una region y no habia como regresar a la lista anterior.
function preAtras(){
  // [v1.44] Antes, si _preRender fallaba el nivel ya se habia sacado de la ruta
  // y la pantalla se quedaba igual: parecia que el boton "funcionaba cuando
  // queria". Ahora se restaura la ruta si el render truena, y cualquier error
  // se reporta en vez de tragarse.
  if(!_preRuta.length){ show('s-home'); return; }
  var respaldo=_preRuta.slice();
  _preRuta.pop();
  try{ _preRender(); }
  catch(e){
    _preRuta=respaldo;
    console.warn('[pre] atras', e && e.message);
    admToast('No se pudo regresar: '+((e&&e.message)||'error'),'err');
  }
}
function preRutaBajar(tipo,valor,etiqueta){
  var respaldo=_preRuta.slice();
  _preRuta.push({t:tipo,v:valor,e:etiqueta});
  try{ _preRender(); }
  catch(e){ _preRuta=respaldo; console.warn('[pre] bajar', e && e.message); admToast('No se pudo abrir ese nivel.','err'); }
}

// [v1.48] Dias del periodo. Reusa getDateRange() del tablero tal cual; el unico
// caso propio es "todo", que va del arranque de la campana a hoy.
function _preDiasPeriodo(p){
  if(p!=='todo'){
    var r=(typeof getDateRange==='function')?getDateRange(p):null;
    return (r&&r.dias)?r.dias:[fechaToISO(new Date())];
  }
  var dias=[], cur=new Date(PRE_INICIO+'T12:00:00'), fin=new Date();
  while(cur<=fin && dias.length<120){
    dias.push(fechaToISO(cur)); cur.setDate(cur.getDate()+1);
  }
  return dias.length?dias:[fechaToISO(new Date())];
}

// [v1.54] La estructura se relee AL ABRIR LA PANTALLA, igual que hace
// reloadDashboard() con invalidarDashCache() + leerRegionales(). Asi, si mueves
// una tienda de regional o un asesor de tienda en Accesos, al entrar aqui ya
// esta reflejado sin tener que recargar la app.
// Al cambiar solo el periodo NO se relee: la estructura no cambio en esos dos
// segundos y son ~2,900 lecturas que no hacen falta.
async function showPrerregistro(soloPeriodo){
  // [v1.71.1] Candado del interruptor. Antes solo revisaba el rol, y es la
  // funcion que lee los ~2,900 empleados: con el modulo apagado no debe correr
  // aunque alguien llegue a llamarla.
  if(!preActivo()) return;
  if(!preVeConcentrado()) return;
  if(!soloPeriodo){ _preJerarquia=null; _preJerarquiaDe=null; }
  _preRuta=[]; _preVerTodos=false;
  show('s-prerregistro');
  // [v1.59] El boton de cuadrar se muestra AL ABRIR, no dentro de _preRender:
  // ahi solo aparecia si la lectura de los ~2,900 empleados terminaba bien, y
  // si tardaba o fallaba nunca se veia.
  try{
    var _cua=document.getElementById('pre-cuadrar');
    if(_cua) _cua.style.display = (String((asesorData&&asesorData.attuid)||'').toUpperCase()===SUPER_ADMIN_ATTUID) ? '' : 'none';
  }catch(e){}
  var c=document.getElementById('pre-cuerpo');
  if(c) c.innerHTML='<div class="adm-msg">Cargando…</div>';
  try{
    var sel=document.getElementById('pre-periodo');
    var periodo=sel?sel.value:'hoy';
    _preAse=await preLeerPeriodo(_preDiasPeriodo(periodo));
    await _preCargarJerarquia();
    _preRender();
  }catch(e){
    if(c) c.innerHTML='<div class="adm-msg adm-err">'+_admEsc((e&&e.message)||'Error')+'</div>';
  }
}

function _preBarra(lbl,n,max,click){
  var pct=max?Math.round(n/max*100):0;
  // [v1.43] Antes esto emitia DOS atributos style en el mismo div; el navegador
  // se queda con el primero y descarta el segundo, asi que los renglones con
  // click perdian su padding y su separacion. Ahora va un solo style.
  return '<div class="adm-opt"'+(click?(' onclick="'+click+'"'):'')
    +' style="padding:11px 13px;margin-bottom:7px'+(click?';cursor:pointer':'')+'">'
    +'<span class="adm-opt-name" style="flex:1">'+_admEsc(lbl)+'</span>'
    +'<span style="width:70px;height:6px;background:var(--hv2-card-soft);border-radius:3px;overflow:hidden;flex-shrink:0">'
    +'<span style="display:block;height:100%;width:'+pct+'%;background:var(--hv2-accent)"></span></span>'
    +'<span style="width:30px;text-align:right;font-weight:800;color:var(--hv2-ink);flex-shrink:0">'+n+'</span>'
    +(click?'<span style="color:var(--hv2-ink3);flex-shrink:0">›</span>':'')
    +'</div>';
}

// [v1.46] Los contadores son incrementales: cualquier desfase —un registro
// escrito por una version con bug, un ajuste sin su alta— queda como residuo
// permanente y puede dar NEGATIVOS, que al asesor no le dicen nada. Se pisan
// en cero al mostrarlos. El dato crudo sigue en Firestore para poder auditarlo.
function _preNoNeg(n){ n=Number(n)||0; return n<0?0:n; }


// [v1.47] El desglose sale de los totales ya sumados, no de llaves compuestas.
function _preDesglose(tot, campo){
  var fuente=(campo==='modelo')?(tot.mod||{}):(tot.col||{});
  var lista=(campo==='modelo')?PRE_MODELOS:PRE_COLORES;
  var out={};
  lista.forEach(function(v){ out[v]=_preNoNeg(fuente[_kResumen(v)]||0); });
  return out;
}

function _preRender(){
  var ase=_preAse||{}, jer=_preJerarquia||{tienda_region:{},tienda_regional:{}};
  var niveles=_preNivelesDe(asesorData&&asesorData.rol);
  var nivel=niveles[_preRuta.length]||'asesor';
  var t2r=jer.tienda_region||{}, t2g=jer.tienda_regional||{};

  var tiendas=_preMisTiendas();
  _preRuta.forEach(function(p){
    if(p.t==='region')   tiendas=tiendas.filter(function(t){ return _kResumen(t2r[t]||'')===p.v; });
    if(p.t==='regional') tiendas=tiendas.filter(function(t){ return _kResumen(t2g[t]||'')===p.v; });
    if(p.t==='tienda')   tiendas=[p.v];
  });
  var tot=_preTotales(tiendas);
  var porT=tot.tienda||{};
  var total=_preNoNeg(tot.total);

  var sub=document.getElementById('pre-hero-sub');
  if(sub) sub.textContent = _preRuta.length ? _preNom(_preRuta[_preRuta.length-1].e) : 'Concentrado de tu alcance';

  // Resumen de alcance, mismo componente que usa Accesos.
  var mod=_preDesglose(tot,'modelo'), col=_preDesglose(tot,'color');
  // [v1.48] Pospago | Renovacion | Total, que es la division que pediste.
  var sc=document.getElementById('pre-scope');
  if(sc){
    sc.style.display='';
    sc.innerHTML='<div class="adm-scope-cell"><div class="adm-scope-num">'+_preNoNeg(tot.pos)+'</div><div class="adm-scope-lbl">Pospago</div></div>'
      +'<div class="adm-scope-div"></div>'
      +'<div class="adm-scope-cell"><div class="adm-scope-num">'+_preNoNeg(tot.ren)+'</div><div class="adm-scope-lbl">Renovación</div></div>'
      +'<div class="adm-scope-div"></div>'
      +'<div class="adm-scope-cell"><div class="adm-scope-num is-accent">'+total+'</div><div class="adm-scope-lbl">Total</div></div>';
  }

  var mg=document.getElementById('pre-ruta');
  if(mg){
    mg.innerHTML='<span style="cursor:pointer;color:var(--hv2-accent);font-weight:700" onclick="preRutaIr(0)">Mi alcance</span>'
      + _preRuta.map(function(p,i){
          return ' <span style="color:var(--hv2-ink3)">›</span> <span style="cursor:pointer;color:'
            +((i===_preRuta.length-1)?'var(--hv2-ink)':'var(--hv2-accent)')+'" onclick="preRutaIr('+(i+1)+')">'
            +_admEsc(_preNom(p.e))+'</span>';
        }).join('');
  }

  var mxM=Math.max.apply(null,PRE_MODELOS.map(function(x){return mod[x]||0;}))||0;
  var h='<div class="adm-label" style="margin-top:4px">Por modelo</div>'
    + PRE_MODELOS.map(function(m){ return _preBarra(m.replace('iPhone 18 ',''), mod[m]||0, mxM, ''); }).join('')
    +'<div class="adm-label" style="margin-top:18px">Por color</div>'
    +'<div style="display:flex;gap:7px;margin-bottom:4px">'
    + PRE_COLORES.map(function(c){
        return '<div style="flex:1;background:var(--hv2-card);border:.5px solid var(--hv2-line);border-radius:12px;padding:11px 4px;text-align:center">'
          +'<div style="font-size:19px;font-weight:800;color:var(--hv2-ink)">'+(col[c]||0)+'</div>'
          +'<div style="font-size:10px;color:var(--hv2-ink3);margin-top:3px">'+_admEsc(c)+'</div></div>';
      }).join('')
    +'</div>';

  if(nivel==='asesor'){
    // [v1.48] Padron completo: quien capturo y quien NO. Los inactivos van al
    // final, en gris y con la etiqueta SIN ACTIVIDAD — misma convencion que el
    // tablero usa con los regionales. La lista arranca colapsada a 8 y se abre
    // con "Ver todos", igual que Top asesores.
    var padron=_prePadronEn(tiendas);
    var conCaptura=padron.filter(function(x){ return x.n>0; });
    var mx=conCaptura.length?conCaptura[0].n:0;
    var visibles=_preVerTodos?padron:padron.slice(0,8);
    h+='<div class="adm-label" style="margin-top:18px;display:flex;justify-content:space-between;align-items:baseline">'
      +'<span>Por asesor</span>'
      +'<span style="font-weight:600;text-transform:none;letter-spacing:0;color:var(--hv2-ink3)">'
      + conCaptura.length+' de '+padron.length+' han capturado</span></div>';
    if(!padron.length){
      h+='<div class="adm-msg">No hay personal en este alcance.</div>';
    } else {
      visibles.forEach(function(x){
        var inactivo=(x.n<=0);
        h+='<div class="adm-opt'+(inactivo?' dash-row-inactive':'')+'" style="padding:11px 13px;margin-bottom:7px">'
          +'<span class="adm-opt-name" style="flex:1">'+_admEsc(x.nom)+' · '+_admEsc(x.attuid)
          + (x.rol==='gerente'?' <span class="adm-role is-mando">GERENTE</span>':'')+'</span>'
          + (inactivo
              ? '<span class="dash-row-badge-inactive">SIN ACTIVIDAD</span>'
              : ('<span style="font-size:11px;color:var(--hv2-ink3);width:78px;text-align:right;flex-shrink:0">'
                 +x.pos+' pos · '+x.ren+' ren</span>'
                 +'<span style="width:64px;height:6px;background:var(--hv2-card-soft);border-radius:3px;overflow:hidden;flex-shrink:0">'
                 +'<span style="display:block;height:100%;width:'+(mx?Math.round(x.n/mx*100):0)+'%;background:var(--hv2-accent)"></span></span>'))
          +'<span style="width:30px;text-align:right;font-weight:800;color:var(--hv2-ink);flex-shrink:0">'+x.n+'</span>'
          +'</div>';
      });
      if(padron.length>8){
        h+='<div class="dash-expand-btn" onclick="preToggleVerTodos()">'
          +(_preVerTodos?'Mostrar menos':('Ver todos ('+padron.length+')'))+'</div>';
      }
    }
  } else {
    var mapa={}, mapaPos={}, mapaRen={};
    tiendas.forEach(function(t){
      var k = (nivel==='region')   ? _kResumen(t2r[t]||_preRegionDe(t)||'Sin región')
            : (nivel==='regional') ? _kResumen(t2g[t]||'Sin regional')
            : t;
      mapa[k]=(mapa[k]||0)+(porT[t]||0);
      mapaPos[k]=(mapaPos[k]||0)+((tot.tiendaPos||{})[t]||0);
      mapaRen[k]=(mapaRen[k]||0)+((tot.tiendaRen||{})[t]||0);
    });
    // [v1.49] Ya NO se filtran los de cero: los activos van primero por volumen
    // y los que no han capturado al final, en gris con SIN ACTIVIDAD — misma
    // convencion que la lista de asesores y que el tablero de cotizaciones.
    // [v1.54] "Sin region" solo aparece si TIENE registros. En cero es puro
    // ruido —son tiendas cuyo personal trae la region mal escrita— y ya se
    // atiende desde Accesos. Si algun dia carga pre-registros, se muestra:
    // esconder datos reales seria peor que la fila de mas.
    var _sinReg=_kResumen('Sin región');
    if(mapa[_sinReg]!==undefined && mapa[_sinReg]<=0) delete mapa[_sinReg];
    var _sinRegl=_kResumen('Sin regional');
    if(mapa[_sinRegl]!==undefined && mapa[_sinRegl]<=0) delete mapa[_sinRegl];
    var ks=Object.keys(mapa).sort(function(x,y){
      if((mapa[x]>0)!==(mapa[y]>0)) return mapa[x]>0?-1:1;
      if(mapa[x]!==mapa[y]) return mapa[y]-mapa[x];
      return String(x).localeCompare(String(y));
    });
    var mx2=ks.length?mapa[ks[0]]:0;
    var titulo = nivel==='region'?'Por región':(nivel==='regional'?'Por regional':'Por tienda');
    h+='<div class="adm-label" style="margin-top:18px">'+titulo+'</div>'
      + (ks.length ? ks.map(function(k){
            var inactivo=(mapa[k]<=0);
            return '<div class="adm-opt'+(inactivo?' dash-row-inactive':'')
              +'" style="padding:11px 13px;margin-bottom:7px;cursor:pointer" onclick="preRutaBajar('
              +_admJsStr(nivel)+','+_admJsStr(k)+','+_admJsStr(k)+')">'
              +'<span class="adm-opt-name" style="flex:1">'+_admEsc(_preNom(k))+'</span>'
              + (inactivo
                  ? '<span class="dash-row-badge-inactive">SIN ACTIVIDAD</span>'
                  : ('<span style="font-size:11px;color:var(--hv2-ink3);width:78px;text-align:right;flex-shrink:0">'
                     +(mapaPos[k]||0)+' pos · '+(mapaRen[k]||0)+' ren</span>'
                     +'<span style="width:64px;height:6px;background:var(--hv2-card-soft);border-radius:3px;overflow:hidden;flex-shrink:0">'
                     +'<span style="display:block;height:100%;width:'+(mx2?Math.round(mapa[k]/mx2*100):0)+'%;background:var(--hv2-accent)"></span></span>'))
              +'<span style="width:30px;text-align:right;font-weight:800;color:var(--hv2-ink);flex-shrink:0">'+mapa[k]+'</span>'
              +'<span style="color:var(--hv2-ink3);flex-shrink:0">›</span></div>';
          }).join('')
        : '<div class="adm-msg">No hay tiendas en este alcance.</div>');
  }
  var c=document.getElementById('pre-cuerpo');
  if(c) c.innerHTML=h;
}

// ══ [v1.47] CONTADORES ABSOLUTOS, NO INCREMENTALES ═══════════════════════
//
// POR QUE SE REESCRIBIO: antes cada alta sumaba +1 y cada baja restaba -1.
// Eso obliga a que TODAS las escrituras sean perfectas para siempre: un error,
// una version con bug, una escritura a medias, y el desfase queda grabado sin
// forma de recalcularlo — /prerregistros_ip18 tiene `list` negado a proposito,
// asi que no se puede releer la coleccion para reconstruir. De ahi salieron el
// -1, los colores en cero y el boton de reiniciar, que ademas desincronizaba
// el tablero de lo que el asesor tiene en su lista.
//
// AHORA: en cada guardado el asesor reescribe su PROPIO resumen COMPLETO,
// derivado de su lista real. No manda un delta, manda la verdad:
//   asesor[ATTUID] = {n, nom, t, r, mod:{...}, col:{...}}
// Si alguna vez se desfasa, se corrige solo con el siguiente movimiento de ese
// asesor. No hace falta reiniciar nada.
//
// El concentrado suma esos resumenes. Una sola lectura, y lo que ve el mando
// es exactamente lo que el asesor tiene en su lista.
function _preResumenDe(arr){
  var mod={}, col={}, pos=0, ren=0;
  (arr||[]).forEach(function(x){
    var m=_kResumen(x.modelo), c=_kResumen(x.color);
    if(m) mod[m]=(mod[m]||0)+1;
    if(c) col[c]=(col[c]||0)+1;
    if(x.tipo==='RENOVACION') ren++; else pos++;
  });
  return {n:(arr||[]).length, pos:pos, ren:ren, mod:mod, col:col};
}

// Fechas que este asesor tiene en su lista, para saber que dias reescribir.
function _preFechasDe(arr){
  var f=[];
  (arr||[]).forEach(function(x){ var d=String(x.fecha||''); if(d && f.indexOf(d)<0) f.push(d); });
  return f;
}

// [v1.48] Reescribe la entrada del asesor en los DIAS indicados. Para cada dia
// se recalcula desde su lista real filtrada a esa fecha: absoluto, no delta.
// Se pasan solo los dias afectados por la operacion (el alta toca hoy; editar o
// quitar tocan la fecha de ese registro), asi una captura = una escritura.
async function preSincronizar(arr, fechas){
  try{
    await loadFirebase();
    var att=String((asesorData&&asesorData.attuid)||'').toUpperCase();
    var kT=_kResumen(String((asesorData&&(asesorData.tienda||asesorData.sucursal))||''));
    // La region que se guarda con el pre-registro tambien se valida: asi el
    // dato nace limpio aunque el documento del asesor traiga basura.
    var kR=_kResumen(_preRegionValida((asesorData&&asesorData.region)||''));
    var nom=String((asesorData&&asesorData.name)||att);
    var dias=(fechas&&fechas.length)?fechas:[fechaToISO(new Date())];
    for(var i=0;i<dias.length;i++){
      var dia=dias[i];
      var delDia=(arr||[]).filter(function(x){ return String(x.fecha||'')===dia; });
      var r=_preResumenDe(delDia);
      var entrada={ n:r.n, pos:r.pos, ren:r.ren, nom:nom, t:kT, r:kR, mod:r.mod, col:r.col };
      var ref=firestoreFns.doc(firestoreDB,'resumenes',preDocDia(dia));
      // updateDoc con ruta punteada REEMPLAZA la entrada del asesor. setDoc con
      // merge haria merge PROFUNDO y dejaria vivos mod/col de la version previa.
      try{
        var upd={}; upd['asesor.'+att]=entrada;
        await firestoreFns.updateDoc(ref, upd);
      }catch(e){
        var d={asesor:{}}; d.asesor[att]=entrada;
        await firestoreFns.setDoc(ref, d, {merge:true});
      }
    }
    return true;
  }catch(e){
    console.warn('[pre] sincronizar', e && e.message);
    admToast('Se guardó el registro, pero el tablero no se actualizó: '+((e&&e.message)||'error'),'err');
    return false;
  }
}

// Lee los dias del periodo en paralelo y consolida por asesor. Calcado de
// leerResumenes() del tablero de cotizaciones.
async function preLeerPeriodo(dias){
  await loadFirebase();
  var out={};
  var snaps=await Promise.all(dias.map(function(f){
    return firestoreFns.getDoc(firestoreFns.doc(firestoreDB,'resumenes',preDocDia(f)))
           .catch(function(){ return null; });
  }));
  snaps.forEach(function(sn){
    if(!sn || !sn.exists()) return;
    var ase=(sn.data()||{}).asesor||{};
    Object.keys(ase).forEach(function(att){
      var d=ase[att]||{}, n=Number(d.n)||0;
      if(n<=0) return;
      var o=out[att]||(out[att]={n:0,pos:0,ren:0,nom:d.nom||att,t:d.t||'',r:d.r||'',mod:{},col:{}});
      o.n+=n; o.pos+=(Number(d.pos)||0); o.ren+=(Number(d.ren)||0);
      if(d.nom) o.nom=d.nom;
      if(d.t) o.t=d.t;
      if(d.r) o.r=d.r;
      Object.keys(d.mod||{}).forEach(function(k){ o.mod[k]=(o.mod[k]||0)+(d.mod[k]||0); });
      Object.keys(d.col||{}).forEach(function(k){ o.col[k]=(o.col[k]||0)+(d.col[k]||0); });
    });
  });
  return out;
}

// [v1.48] EXPORTAR CSV. Una fila por asesor del alcance, INCLUYENDO a los que
// llevan cero: la lista de quien no ha capturado es la mitad del valor. Se
// exporta lo que esta en pantalla — mismo periodo, mismo nivel de la ruta.
function preExportarCSV(){
  try{
    var tiendas=_preMisTiendas();
    _preRuta.forEach(function(p){
      var jer=_preJerarquia||{tienda_region:{},tienda_regional:{}};
      if(p.t==='region')   tiendas=tiendas.filter(function(t){ return _kResumen(jer.tienda_region[t]||_preRegionDe(t)||'')===p.v; });
      if(p.t==='regional') tiendas=tiendas.filter(function(t){ return _kResumen(jer.tienda_regional[t]||'')===p.v; });
      if(p.t==='tienda')   tiendas=[p.v];
    });
    var padron=_prePadronEn(tiendas), ase=_preAse||{};
    var jer=_preJerarquia||{tienda_region:{},tienda_regional:{}};
    var sel=document.getElementById('pre-periodo');
    var periodo=sel?(sel.options[sel.selectedIndex]||{}).text||sel.value:'';
    var cab=['Región','Regional','Tienda','Asesor','ATTUID','Rol','Total','Pospago','Renovación']
      .concat(PRE_MODELOS).concat(PRE_COLORES);
    var filas=[cab];
    padron.forEach(function(x){
      var d=ase[x.attuid]||{};
      var fila=[
        _preNom(jer.tienda_region[x.t]||_preRegionDe(x.t)||''),
        _preNom(jer.tienda_regional[x.t]||''),
        _preNom(x.t), x.nom, x.attuid, x.rol,
        x.n, x.pos, x.ren
      ];
      PRE_MODELOS.forEach(function(m){ fila.push((d.mod||{})[_kResumen(m)]||0); });
      PRE_COLORES.forEach(function(c){ fila.push((d.col||{})[_kResumen(c)]||0); });
      filas.push(fila);
    });
    var csv=filas.map(function(f){
      return f.map(function(v){
        var s=String(v==null?'':v);
        // Comillas dobles escapadas: un nombre con coma rompe la columna.
        return /[",;\n]/.test(s) ? ('"'+s.replace(/"/g,'""')+'"') : s;
      }).join(',');
    }).join('\r\n');
    // BOM para que Excel en español lea bien los acentos.
    var blob=new Blob(['\ufeff'+csv], {type:'text/csv;charset=utf-8;'});
    var url=URL.createObjectURL(blob);
    var a=document.createElement('a');
    a.href=url;
    a.download='prerregistro-ip18-'+_kResumen(periodo).toLowerCase()+'-'+fechaToISO(new Date())+'.csv';
    document.body.appendChild(a); a.click();
    setTimeout(function(){ document.body.removeChild(a); URL.revokeObjectURL(url); }, 400);
    admToast('CSV descargado: '+padron.length+' asesor(es).','ok');
  }catch(e){
    admToast('No se pudo generar el CSV: '+((e&&e.message)||'error'),'err');
  }
}

// ══ [v1.58] CUADRE DE FECHAS ═══════════════════════════════════════════════
// Los pre-registros capturados despues de las 18:00 hora de Mexico quedaron
// archivados con la fecha del dia SIGUIENTE, porque yo usaba UTC. Este cuadre
// los devuelve a su dia real.
//
// COMO SABE LA FECHA VERDADERA: el id de cada registro es
// ATTUID_<timestamp>_<aleatorio>. Ese timestamp es el momento exacto de la
// captura, asi que la fecha local se recalcula de ahi — no se adivina.
//
// Es IDEMPOTENTE: si ya esta cuadrado, no cambia nada y lo dice.
// Solo SUPER_ADMIN, y solo reescribe lo que de verdad esta torcido.
function _preFechaDeId(id){
  var p=String(id||'').split('_');
  if(p.length<2) return '';
  var ts=Number(p[1]);
  if(!ts || ts<1600000000000) return '';
  return fechaToISO(new Date(ts));
}

async function preCuadrarFechas(){
  if(String((asesorData&&asesorData.attuid)||'').toUpperCase()!==SUPER_ADMIN_ATTUID) return;
  if(!confirm('¿Cuadrar las fechas de los pre-registros?\n\nLos capturados por la tarde quedaron con la fecha del día siguiente. Esto los devuelve a su día real. No se borra ningún registro.')) return;
  var btn=document.getElementById('pre-cuadrar');
  if(btn){ btn.disabled=true; btn.textContent='Cuadrando…'; }
  try{
    await loadFirebase();
    await _preCargarJerarquia();
    var ros=(_preJerarquia&&_preJerarquia.roster)||{};
    var attuids=Object.keys(ros);
    var revisados=0, corregidos=0, dias={}, personas=0;
    for(var k=0;k<attuids.length;k++){
      var att=attuids[k];
      var ref=firestoreFns.doc(firestoreDB,'prerregistros_idx',att);
      var sn=await firestoreFns.getDoc(ref).catch(function(){ return null; });
      if(!sn || !sn.exists()) continue;
      var items=((sn.data()||{}).items)||[];
      if(!items.length) continue;
      revisados++;
      var cambio=false, tocados={};
      items.forEach(function(x){
        var real=_preFechaDeId(x.id);
        if(real && String(x.fecha||'')!==real){
          tocados[String(x.fecha||'')]=true; tocados[real]=true;
          x.fecha=real; cambio=true; corregidos++;
        }
      });
      if(!cambio) continue;
      personas++;
      await firestoreFns.updateDoc(ref, {items:items, n:items.length, ts:Date.now()});
      // Reescribir la entrada de ESTE asesor en cada dia afectado, desde su
      // lista ya corregida. Absoluto, igual que preSincronizar.
      var meta=ros[att]||{};
      var fechas=Object.keys(tocados).filter(Boolean);
      for(var f=0;f<fechas.length;f++){
        var dia=fechas[f]; dias[dia]=true;
        var delDia=items.filter(function(x){ return String(x.fecha||'')===dia; });
        var r=_preResumenDe(delDia);
        var entrada={ n:r.n, pos:r.pos, ren:r.ren, nom:meta.nom||att, t:meta.t||'', r:meta.r||'', mod:r.mod, col:r.col };
        var dref=firestoreFns.doc(firestoreDB,'resumenes',preDocDia(dia));
        try{
          var upd={}; upd['asesor.'+att]=entrada;
          await firestoreFns.updateDoc(dref, upd);
        }catch(e){
          var dd={asesor:{}}; dd.asesor[att]=entrada;
          await firestoreFns.setDoc(dref, dd, {merge:true});
        }
      }
    }
    admToast(corregidos
      ? ('Cuadrado: '+corregidos+' registro(s) de '+personas+' asesor(es), en '+Object.keys(dias).length+' día(s).')
      : 'Todo ya estaba cuadrado. No se cambió nada.','ok');
    showPrerregistro();
  }catch(e){
    var m=(e&&e.message)?e.message:'Error';
    admToast(/permission|insufficient/i.test(m)?'Sin permiso (revisa las reglas de Firestore).':m,'err');
  }finally{
    if(btn){ btn.disabled=false; btn.textContent='Cuadrar fechas'; }
  }
}

// ── Captura ──────────────────────────────────────────────────────────────
var _preTipo=null, _preModelo=null, _preColor=null;

function _prePick(grupo, valor){
  if(grupo==='tipo'){
    _preTipo=valor;
    ['POSPAGO','RENOVACION'].forEach(function(x){
      var b=document.getElementById('pre-tipo-'+x);
      if(b) b.classList.toggle('crm-tipo-selected', x===valor);
    });
    // La cuenta solo se pide en renovacion, y ahi es OBLIGATORIA.
    var w=document.getElementById('pre-cuenta-wrap');
    if(w) w.style.display=(valor==='RENOVACION')?'':'none';
  } else if(grupo==='modelo'){
    _preModelo=valor;
    PRE_MODELOS.forEach(function(m,i){
      var b=document.getElementById('pre-mod-'+i);
      if(b) b.classList.toggle('sel', m===valor);
    });
  } else {
    _preColor=valor;
    PRE_COLORES.forEach(function(c,i){
      var b=document.getElementById('pre-col-'+i);
      if(b) b.classList.toggle('sel', c===valor);
    });
  }
  preValidar();
}

function preValidar(){
  var n=String((document.getElementById('pre-nombre')||{}).value||'').trim();
  var tel=String((document.getElementById('pre-tel')||{}).value||'').replace(/\D/g,'');
  var cta=String((document.getElementById('pre-cuenta')||{}).value||'').trim();
  var ok = n.length>=3 && tel.length===10 && !!_preTipo && !!_preModelo && !!_preColor
           && (_preTipo!=='RENOVACION' || cta.length>0);
  var b=document.getElementById('pre-guardar');
  if(b) b.disabled=!ok;
  return ok;
}

function _preFila(x){
  var wa='https://wa.me/52'+String(x.tel||'').replace(/\D/g,'');
  return '<div class="adm-opt" style="display:block">'
    +'<div style="display:flex;align-items:flex-start;gap:10px">'
    +'<span class="adm-opt-name" style="flex:1;white-space:normal">'+_admEsc(x.nombre)
    +'<br><span style="font-size:11px;color:var(--hv2-ink3)">'+_admEsc(x.tel)
    +'<br>'+_admEsc(String(x.modelo||'—').replace('iPhone 18 ',''))+' · '+_admEsc(x.color||'—')
    +'<br>'+_admEsc(x.tipo==='RENOVACION'?('Renovación · cuenta '+(x.cuenta||'—')):'Pospago')+'</span></span>'
    +'<span class="adm-opt-cur" style="background:none;color:var(--hv2-ink3)">'+_admEsc(String(x.fecha||'').slice(5))+'</span>'
    +'</div>'
    +'<div style="display:flex;gap:6px;margin-top:9px;padding-top:8px;border-top:.5px solid var(--hv2-line)">'
    +'<button type="button" class="adm-action adm-action-ghost" style="flex:1;min-width:0;font-size:12px;padding:7px" onclick="preEditar('+_admJsStr(x.id)+')">Editar</button>'
    +'<a class="adm-action adm-action-ghost" style="flex:1;min-width:0;font-size:12px;padding:7px;text-align:center;text-decoration:none;line-height:1.5" href="'+wa+'" target="_blank" rel="noopener">Escribir</a>'
    +'<button type="button" class="adm-action" style="flex:0 0 auto;min-width:0;font-size:12px;padding:7px 11px;background:transparent;color:var(--hv2-neg);border:.5px solid var(--hv2-neg)" onclick="preCancelar('+_admJsStr(x.id)+')">Quitar</button>'
    +'</div></div>';
}

// [v1.41] Editar: se relee el registro en los campos y al guardar REEMPLAZA.
var _preEditando=null;
function preEditar(id){
  var x=preLeerLocal().filter(function(r){ return r.id===id; })[0];
  if(!x) return;
  _preEditando=id;
  var n=document.getElementById('pre-nombre'), t=document.getElementById('pre-tel');
  if(n)n.value=x.nombre||''; if(t)t.value=x.tel||'';
  _prePick('modelo',x.modelo); _prePick('color',x.color); _prePick('tipo',x.tipo);
  var c=document.getElementById('pre-cuenta'); if(c)c.value=x.cuenta||'';
  var b=document.getElementById('pre-guardar'); if(b)b.textContent='Guardar cambios';
  var sc=document.querySelector('#adm-sheet .adm-sheet-scroll'); if(sc)sc.scrollTop=0;
  preValidar();
}

// Quitar NO borra el documento — las reglas lo prohiben y asi debe quedarse.
// Lo marca cancelado, lo baja de la lista del asesor y resta del contador.
async function preCancelar(id){
  var x=preLeerLocal().filter(function(r){ return r.id===id; })[0];
  if(!x) return;
  if(!confirm('¿Quitar a '+x.nombre+' de tus pre-registros?')) return;
  try{
    await loadFirebase();
    var att=String((asesorData&&asesorData.attuid)||'').toUpperCase();
    await firestoreFns.setDoc(firestoreFns.doc(firestoreDB,'prerregistros_ip18',id),
      {cancelado:true, ts:Date.now()}, {merge:true});
    var arr=preLeerLocal().filter(function(r){ return r.id!==id; });
    await firestoreFns.setDoc(firestoreFns.doc(firestoreDB,'prerregistros_idx',att),
      {attuid:att, items:arr, n:arr.length, ts:Date.now()});
    preGuardarLocal(arr);
    await preSincronizar(arr, [String(x.fecha||'')]);
    admCerrarSheet(); admToast('Quitado. Llevas '+arr.length+'.','ok');
    preRefrescarTarjeta();
  }catch(e){
    var m=(e&&e.message)?e.message:'Error';
    admToast(/permission|insufficient/i.test(m)?'Sin permiso (revisa las reglas de Firestore).':m,'err');
  }
}

function _preHoja(mios){
  var lista = mios.length ? mios.map(_preFila).join('')
    : '<div class="adm-msg">Todavía no registras a nadie.</div>';
  var mods = PRE_MODELOS.map(function(m,i){
    return '<button type="button" class="crm-tipo-btn" id="pre-mod-'+i+'" style="padding:10px 8px" '
      +'onclick="_prePick(\'modelo\','+_admJsStr(m)+')"><div class="crm-tipo-label" style="font-size:12px">'
      +_admEsc(m.replace('iPhone 18 ',''))+'</div></button>';
  }).join('');
  var cols = PRE_COLORES.map(function(c,i){
    return '<button type="button" class="crm-tipo-btn" id="pre-col-'+i+'" style="padding:10px 8px" '
      +'onclick="_prePick(\'color\','+_admJsStr(c)+')"><div class="crm-tipo-label" style="font-size:12px">'
      +_admEsc(c)+'</div></button>';
  }).join('');
  return '<div class="adm-sheet-h">Pre-registro '+PRE_TITULO+'</div>'
    +'<div class="adm-sheet-sub">Registra a quien quiera apartar el suyo. Solo tú ves estos datos.</div>'
    +'<div class="adm-sheet-scroll">'
    +'<div style="margin-bottom:10px"><input id="pre-nombre" class="adm-input" type="text" autocomplete="off" maxlength="60" placeholder="Nombre del cliente" oninput="preValidar()"></div>'
    +'<div style="margin-bottom:12px"><input id="pre-tel" class="adm-input" type="tel" inputmode="numeric" autocomplete="off" maxlength="14" placeholder="Teléfono a 10 dígitos" oninput="preValidar()"></div>'
    +'<div class="adm-msg" style="padding:2px;font-weight:700;color:var(--hv2-ink2)">Modelo</div>'
    +'<div class="crm-tipo-selector" style="margin-bottom:12px">'+mods+'</div>'
    +'<div class="adm-msg" style="padding:2px;font-weight:700;color:var(--hv2-ink2)">Color</div>'
    +'<div class="crm-tipo-selector" style="margin-bottom:12px">'+cols+'</div>'
    +'<div class="adm-msg" style="padding:2px;font-weight:700;color:var(--hv2-ink2)">Tipo</div>'
    +'<div class="crm-tipo-selector" style="margin-bottom:10px">'
    +'<button type="button" class="crm-tipo-btn" id="pre-tipo-POSPAGO" onclick="_prePick(\'tipo\',\'POSPAGO\')"><div class="crm-tipo-label">POSPAGO</div><div class="crm-tipo-sub">Línea nueva</div></button>'
    +'<button type="button" class="crm-tipo-btn" id="pre-tipo-RENOVACION" onclick="_prePick(\'tipo\',\'RENOVACION\')"><div class="crm-tipo-label">RENOVACIÓN</div><div class="crm-tipo-sub">Ya tiene línea</div></button>'
    +'</div>'
    +'<div id="pre-cuenta-wrap" style="display:none;margin-bottom:10px"><input id="pre-cuenta" class="adm-input" type="text" inputmode="numeric" autocomplete="off" maxlength="20" placeholder="Número de cuenta (obligatorio)" oninput="preValidar()"></div>'
    +'<div class="adm-msg" style="margin-top:14px;font-weight:700;color:var(--hv2-ink2)">Tus pre-registros ('+mios.length+')</div>'
    + lista
    +'</div>'
    +'<button class="adm-sheet-cta" id="pre-guardar" disabled onclick="preGuardar()">Registrar interesado</button>';
}

async function preAbrir(){
  if(!preActivo()) return;
  _preTipo=null; _preModelo=null; _preColor=null; _preEditando=null;
  // Abre con el cache local para que sea instantaneo, y si el indice responde
  // se repinta. Asi funciona sin senal y se recupera en un telefono nuevo.
  admAbrirSheet(_preHoja(preLeerLocal()));
  var remoto=await preLeerIndice();
  if(remoto && remoto.length>=preLeerLocal().length){
    preGuardarLocal(remoto);
    var ov=document.getElementById('adm-sheet-ov');
    if(ov && ov.classList.contains('show')){
      var t=_preTipo, m=_preModelo, c=_preColor;
      admAbrirSheet(_preHoja(remoto));
      if(t)_prePick('tipo',t); if(m)_prePick('modelo',m); if(c)_prePick('color',c);
    }
  }
}

async function preGuardar(){
  if(!preValidar()) return;
  var btn=document.getElementById('pre-guardar');
  if(btn){ btn.disabled=true; btn.textContent='Guardando…'; }
  var nombre=String(document.getElementById('pre-nombre').value||'').trim();
  var tel=String(document.getElementById('pre-tel').value||'').replace(/\D/g,'');
  var cuenta=(_preTipo==='RENOVACION')?String(document.getElementById('pre-cuenta').value||'').trim():'';
  var att=String((asesorData&&asesorData.attuid)||'').toUpperCase();
  var tienda=String((asesorData&&(asesorData.tienda||asesorData.sucursal))||'');
  var region=(typeof regionCanon==='function')?regionCanon((asesorData&&asesorData.region)||''):String((asesorData&&asesorData.region)||'');
  // [v1.57] Fecha LOCAL. Una captura a las 19:00 en Mexico se guardaba con
  // fecha del dia siguiente y desaparecia del corte de hoy.
  var hoy=fechaToISO(new Date());
  var editando=_preEditando;
  var previo=editando?(preLeerLocal().filter(function(r){return r.id===editando;})[0]||null):null;
  var id=editando||(att+'_'+Date.now()+'_'+Math.random().toString(36).slice(2,10));
  var fila={id:id, nombre:nombre, tel:tel, tipo:_preTipo, cuenta:cuenta,
            modelo:_preModelo, color:_preColor, fecha:(previo&&previo.fecha)||hoy};
  try{
    await loadFirebase();
    await firestoreFns.setDoc(firestoreFns.doc(firestoreDB,'prerregistros_ip18',id), {
      id:id, attuid:att, nombre:nombre, telefono:tel, tipo:_preTipo, cuenta:cuenta,
      modelo:_preModelo, color:_preColor, tienda:tienda, region:region, fecha:hoy, ts:Date.now()
    });
    // Indice del asesor: su lista, en un solo documento.
    var arr=preLeerLocal().filter(function(r){ return r.id!==id; });
    arr.unshift(fila); arr=arr.slice(0,300);
    await firestoreFns.setDoc(firestoreFns.doc(firestoreDB,'prerregistros_idx',att),
      {attuid:att, items:arr, n:arr.length, ts:Date.now()});
    preGuardarLocal(arr);
    // Contadores agregados: lo unico que ve el mando.
    // [v1.47] Alta y edicion hacen lo MISMO: reescribir el resumen completo.
    // No hay deltas que cuadrar, asi que no hay forma de desfasarse.
    // Alta toca hoy; editar toca la fecha de ESE registro.
    await preSincronizar(arr, [fila.fecha]);
    _preEditando=null;
    admCerrarSheet();
    admToast(editando?'Registro actualizado.':('Interesado registrado. Llevas '+arr.length+'.'),'ok');
    // [v1.64] Forzado, por la misma razon que al cotizar.
    if(typeof refrescarContadoresHome === 'function') refrescarContadoresHome(true);
    else preRefrescarTarjeta();
  }catch(e){
    var msg=(e&&e.message)?e.message:'Error';
    admToast(/permission|insufficient/i.test(msg)?'Sin permiso (revisa las reglas de Firestore).':msg,'err');
    if(btn){ btn.disabled=false; btn.textContent='Registrar interesado'; }
  }
}

// ══ [v1.56] CREAR TIENDA ═══════════════════════════════════════════════════
// No existe una coleccion /tiendas: una tienda existe porque alguien trabaja
// ahi o porque un regional la tiene en sus tiendasAsignadas. Crear una tienda
// es, entonces, agregarla a las tiendasAsignadas de su regional. Nace vacia y
// lista para crear usuarios dentro — el buscador de sucursales ya contempla
// tiendas sin gente.
// Puede hacerlo regional, director y DN. El regional solo sobre si mismo.
var _admNuevaTiendaRegional=null;

// Pinta el boton una sola vez, junto al encabezado de la lista.
function _admPintarBotonTienda(listLabel){
  try{
    if(!listLabel || !admPuedeCrearTienda()) return;
    if(document.getElementById('adm-btn-tienda')) return;
    var host = listLabel.parentElement || listLabel;
    var b = document.createElement('button');
    b.id = 'adm-btn-tienda';
    b.className = 'adm-action';
    b.style.cssText = 'margin-left:10px;font-size:12px;padding:5px 10px;'
      + 'display:inline-block;width:auto;flex:0 0 auto;vertical-align:middle';
    b.textContent = 'Crear tienda';
    b.onclick = function(){ admSheetCrearTienda(); };
    host.appendChild(b);
  }catch(e){}
}

function admPuedeCrearTienda(){
  var r=_meRol();
  return _meEsSuper() || r==='regional' || r==='director' || r==='director_nacional';
}

// Nombres ya existentes, para avisar de parecidos antes de crear un fantasma.
function _admTiendasConocidas(){
  var set={};
  Object.keys(_admGente).forEach(function(id){
    var t=String((_admGente[id]||{}).tienda||'').trim(); if(t) set[t]=true;
    var a=(_admGente[id]||{}).tiendasAsignadas;
    if(Array.isArray(a)) a.forEach(function(x){ x=String(x||'').trim(); if(x) set[x]=true; });
  });
  return Object.keys(set).sort();
}
function _admNormTienda(s){
  return String(s||'').normalize('NFD').replace(/[\u0300-\u036f]/g,'')
    .toUpperCase().replace(/[^A-Z0-9]/g,'');
}

function admSheetCrearTienda(){
  if(!admPuedeCrearTienda()){ admToast('No tienes permiso para crear tiendas.','err'); return; }
  var rol=_meRol(), soyRegional=(rol==='regional');
  // Regionales a los que se le puede colgar la tienda.
  var regs=[];
  if(soyRegional){
    regs=[{id:_meAttuid(), nombre:String((asesorData&&asesorData.name)||_meAttuid()), region:_meRegion()}];
  } else {
    var misR=_misRegiones();
    Object.keys(_admGente).forEach(function(id){
      var d=_admGente[id]||{};
      if(String(d.rol||'').toLowerCase()!=='regional') return;
      var rg=(typeof regionCanon==='function')?regionCanon(d.region):String(d.region||'');
      if(!_meEsGlobal() && misR.indexOf(rg)<0) return;
      regs.push({id:String(id).toUpperCase(), nombre:String(d.nombre||id), region:rg});
    });
    regs.sort(function(a,b){ return String(a.region+a.nombre).localeCompare(String(b.region+b.nombre)); });
  }
  _admNuevaTiendaRegional = soyRegional ? _meAttuid() : null;
  var opts=regs.map(function(r){
    return '<div class="adm-opt" data-v="'+_admEsc(r.id)+'" onclick="admSelUnico(this);_admNuevaTiendaRegional='+_admJsStr(r.id)+';admValidarTienda()">'
      +'<span class="adm-opt-tick"><svg width="12" height="12" viewBox="0 0 24 24" fill="none"><path d="M5 13l4 4L19 7" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"/></svg></span>'
      +'<span class="adm-opt-name">'+_admEsc(r.nombre)+'</span>'
      +'<span class="adm-opt-cur" style="background:none;color:var(--hv2-ink3)">'+_admEsc(r.region||'—')+'</span></div>';
  }).join('');
  admAbrirSheet(
    '<div class="adm-sheet-h">Crear tienda</div>'
    +'<div class="adm-sheet-sub">La tienda nace vacía, asignada a un regional. Después creas usuarios dentro.</div>'
    +'<div class="adm-sheet-scroll">'
    +'<div style="margin-bottom:6px"><input id="adm-tienda-nom" class="adm-input" type="text" autocomplete="off" maxlength="80" placeholder="Nombre de la tienda" oninput="admValidarTienda()"></div>'
    +'<div id="adm-tienda-aviso" class="adm-msg" style="display:none"></div>'
    + (soyRegional
        ? ('<div class="adm-msg">Quedará en tu región, <b>'+_admEsc(_meRegion()||'—')+'</b>, asignada a ti.</div>')
        : ('<div class="adm-msg" style="margin-top:8px;font-weight:700;color:var(--hv2-ink2)">¿A qué regional se le asigna?</div>'+
           (opts||'<div class="adm-msg">No hay regionales en tu alcance.</div>')))
    +'</div>'
    +_admCampoPass()
    +'<button class="adm-sheet-cta" id="adm-cta" disabled onclick="admConfirmCrearTienda()">Crear tienda</button>'
  );
}

function admValidarTienda(){
  var el=document.getElementById('adm-tienda-nom');
  var nom=String((el&&el.value)||'').trim();
  var av=document.getElementById('adm-tienda-aviso');
  var cta=document.getElementById('adm-cta');
  var ok=nom.length>=5 && !!_admNuevaTiendaRegional;
  var msg='', bloquea=false;
  if(nom.length>=3){
    var n=_admNormTienda(nom), conocidas=_admTiendasConocidas();
    var exacta=conocidas.filter(function(t){ return _admNormTienda(t)===n; });
    if(exacta.length){
      msg='⚠ Ya existe <b>'+_admEsc(exacta[0])+'</b>. No se crea duplicada.';
      bloquea=true;
    } else {
      // Parecidas: una contiene a la otra. Atrapa acentos, espacios y typos.
      var pare=conocidas.filter(function(t){
        var m=_admNormTienda(t);
        return m.length>4 && (m.indexOf(n)>=0 || n.indexOf(m)>=0);
      }).slice(0,3);
      if(pare.length) msg='Se parece a: '+pare.map(_admEsc).join(' · ')+'. Revisa que no sea la misma.';
    }
  }
  if(av){ av.style.display=msg?'':'none'; av.innerHTML=msg; av.style.color=bloquea?'var(--hv2-bad)':'var(--hv2-ink3)'; }
  if(cta) cta.disabled=!(ok && !bloquea);
}

async function admConfirmCrearTienda(){
  var el=document.getElementById('adm-tienda-nom');
  var nom=String((el&&el.value)||'').trim().replace(/\s+/g,' ');
  var reg=_admNuevaTiendaRegional;
  if(!nom || !reg){ admToast('Falta el nombre o el regional.','err'); return; }
  var cta=document.getElementById('adm-cta'), lbl=cta?cta.textContent:'';
  if(cta){ cta.disabled=true; cta.textContent='Creando…'; }
  try{
    await loadFirebase();
    var ref=firestoreFns.doc(firestoreDB,'empleados',reg);
    var snap=await firestoreFns.getDoc(ref);
    if(!snap || !snap.exists()){ throw new Error('No se encontró al regional '+reg+'.'); }
    var d=snap.data()||{};
    var lista=Array.isArray(d.tiendasAsignadas)?d.tiendasAsignadas.map(String):[];
    var yaEsta=lista.filter(function(t){ return _admNormTienda(t)===_admNormTienda(nom); })[0];
    if(yaEsta){
      // [v1.59] Ya existe: no es un error, es que no se veia. Se refresca la
      // sesion y la lista para que aparezca, en vez de solo negarse.
      if(reg === _meAttuid() && asesorData){
        asesorData.tiendasAsignadas = lista.slice();
        try{ saveSesion(asesorData); }catch(e){}
      }
      if(_admGente[reg]) _admGente[reg].tiendasAsignadas=lista;
      admCerrarSheet();
      admToast('"'+yaEsta+'" ya estaba creada. Ya debe aparecer en la lista.','ok');
      if(typeof adminCargarEquipo==='function') adminCargarEquipo();
      return;
    }
    lista.push(nom); lista.sort();
    // La regla (5) de Firestore ya permite escribir tiendasAsignadas sola.
    await firestoreFns.updateDoc(ref, {tiendasAsignadas:lista});
    if(_admGente[reg]) _admGente[reg].tiendasAsignadas=lista;
    // [v1.59] TAMBIEN la sesion en memoria. _meTiendas() lee asesorData, no
    // Firestore: sin esto la tienda quedaba guardada pero invisible hasta
    // cerrar y volver a abrir sesion. Era el "la cree y no la veo".
    if(reg === _meAttuid() && asesorData){
      asesorData.tiendasAsignadas = lista.slice();
      try{ saveSesion(asesorData); }catch(e){}
    }
    admCerrarSheet();
    admToast('Tienda creada: '+nom,'ok');
    if(typeof adminCargarEquipo==='function') adminCargarEquipo();
  }catch(e){
    var m=(e&&e.message)?e.message:'Error';
    admToast(/permission|insufficient/i.test(m)?'Sin permiso (revisa las reglas de Firestore).':m,'err');
    if(cta){ cta.disabled=false; cta.textContent=lbl||'Crear tienda'; }
  }
}

// ══ [v1.56] ATTUID DUPLICADO ═══════════════════════════════════════════════
// Nunca se crea encima de alguien que ya existe: seria pisar su tienda, su rol
// y su contrasena. Se dice donde esta y, si cabe, se ofrece moverlo.
var _admDupCtx=null;

function admSheetDuplicado(attuid, d, tiendaDestino, regionDestino){
  attuid=String(attuid).toUpperCase();
  var rol=String(d.rol||'asesor').toLowerCase();
  var tActual=String(d.tienda||''), rActual=String(d.region||'');
  var activo=(d.activo!==false);
  var mismaTienda=(_admNormTienda(tActual)===_admNormTienda(tiendaDestino));
  // Solo se ofrece mover si es operativo y cae en el alcance de quien opera.
  var movible = !mismaTienda && (rol==='asesor'||rol==='gerente') && _admEnAlcance(d);
  _admDupCtx = movible ? {attuid:attuid, tienda:tiendaDestino, region:regionDestino} : null;
  admAbrirSheet(
    '<div class="adm-sheet-h">Ese ATTUID ya existe</div>'
    +'<div class="adm-sheet-sub"><b>'+_admEsc(attuid)+'</b> ya está dado de alta. No se crea encima.</div>'
    +'<div class="adm-sheet-scroll">'
    +'<div class="adm-opt" style="display:block;padding:13px">'
    +'<div style="font-weight:800;color:var(--hv2-ink);margin-bottom:6px">'+_admEsc(String(d.nombre||attuid))+'</div>'
    +'<div style="font-size:12px;color:var(--hv2-ink3);line-height:1.7">'
    +'Rol: <b>'+_admEsc(rol.toUpperCase())+'</b><br>'
    +'Tienda: <b>'+_admEsc(tActual||'—')+'</b><br>'
    +'Región: <b>'+_admEsc(rActual||'—')+'</b><br>'
    +'Estado: <b style="color:'+(activo?'var(--hv2-ok)':'var(--hv2-bad)')+'">'+(activo?'Activo':'Dado de baja')+'</b>'
    +'</div></div>'
    + (mismaTienda
        ? '<div class="adm-msg">Ya está en esta misma tienda. No hay nada que hacer.</div>'
        : (movible
            ? ('<div class="adm-msg">¿Es la misma persona? Puedes traerlo a <b>'+_admEsc(tiendaDestino)+'</b> en vez de crear otro registro.</div>')
            : ('<div class="adm-msg">Está fuera de tu alcance o es un mando. Pídelo a quien lo administra.</div>')))
    +'</div>'
    + (movible ? _admCampoPass() : '')
    + (movible
        ? '<button class="adm-sheet-cta" id="adm-cta" onclick="admConfirmTraerDuplicado()">Traerlo a esta tienda</button>'
        : '<button class="adm-sheet-cta" onclick="admCerrarSheet()">Entendido</button>')
  );
}

async function admConfirmTraerDuplicado(){
  var c=_admDupCtx;
  if(!c){ admCerrarSheet(); return; }
  var cta=document.getElementById('adm-cta'), lbl=cta?cta.textContent:'';
  if(cta){ cta.disabled=true; cta.textContent='Moviendo…'; }
  try{
    await loadFirebase();
    var cambio={tienda:c.tienda};
    // La region solo se toca si el destino trae una valida, para no ensuciar.
    if(c.region && (typeof REGIONES_MX==='undefined' || REGIONES_MX.indexOf(String(c.region).toUpperCase())>=0)){
      cambio.region=String(c.region).toUpperCase();
    }
    // Regla (4) de Firestore: hasOnly(['tienda','region']).
    await firestoreFns.updateDoc(firestoreFns.doc(firestoreDB,'empleados',c.attuid), cambio);
    if(_admGente[c.attuid]){ _admGente[c.attuid].tienda=c.tienda; if(cambio.region)_admGente[c.attuid].region=cambio.region; }
    _admDupCtx=null;
    admCerrarSheet();
    admToast(c.attuid+' movido a '+c.tienda,'ok');
    if(typeof adminCargarEquipo==='function') adminCargarEquipo();
  }catch(e){
    var m=(e&&e.message)?e.message:'Error';
    admToast(/permission|insufficient/i.test(m)?'Sin permiso (revisa las reglas de Firestore).':m,'err');
    if(cta){ cta.disabled=false; cta.textContent=lbl||'Traerlo a esta tienda'; }
  }
}

function admSelUnico(el){
  const box=el.parentElement;
  Array.prototype.forEach.call(box.querySelectorAll('.adm-opt'), function(o){ o.classList.remove('sel'); });
  el.classList.add('sel');
  _admSel=el.getAttribute('data-v');
  const cta=document.getElementById('adm-cta'); if(cta) cta.disabled=false;
}
// [v1.70] MOVER UN COLABORADOR DE TIENDA — ahora escribe DIRECTO.
// Antes pasaba por la Cloud Function adminAccess, que responde "internal" y
// dejaba a los regionales sin poder mover a su gente. Es el mismo camino que ya
// usan dar de baja, editar nombre y mover tienda entre regionales, y la regla
// (4) de Firestore ya permite exactamente estos dos campos: hasOnly(['tienda','region']).
//
// La region se ajusta a la de la tienda destino SOLO si es una region valida
// del catalogo; si no se puede determinar, se mueve unicamente la tienda y se
// deja la region como estaba, que es preferible a ensuciarla.
async function admConfirmMover(attuid){
  if(!_admSel){ admToast('Elige una tienda.','err'); return; }
  attuid=String(attuid).toUpperCase();
  var destino=String(_admSel);
  var cta=document.getElementById('adm-cta'), lbl=cta?cta.textContent:'';
  if(cta){ cta.disabled=true; cta.textContent='Moviendo…'; }
  try{
    await loadFirebase();
    var cambio={tienda:destino};
    // Region de la tienda destino, por mayoria de su gente. Misma fuente que
    // usa el arbol de Accesos.
    var votos={};
    Object.keys(_admGente).forEach(function(id){
      var d=_admGente[id]||{};
      if(String(d.tienda||'').trim()!==destino) return;
      var rg=(typeof _preRegionValida==='function')
        ? _preRegionValida(d.region)
        : ((typeof regionCanon==='function')?regionCanon(d.region):String(d.region||''));
      if(rg) votos[rg]=(votos[rg]||0)+1;
    });
    var mejor='', mx=-1;
    Object.keys(votos).forEach(function(r){ if(votos[r]>mx){mx=votos[r];mejor=r;} });
    if(mejor) cambio.region=mejor;
    await firestoreFns.updateDoc(firestoreFns.doc(firestoreDB,'empleados',attuid), cambio);
    if(_admGente[attuid]){
      _admGente[attuid].tienda=destino;
      if(cambio.region) _admGente[attuid].region=cambio.region;
    }
    admCerrarSheet();
    admToast('Colaborador movido a '+destino,'ok');
    if(typeof adminCargarEquipo==='function') adminCargarEquipo();
    var inp=document.getElementById('adm-attuid');
    if(inp && inp.value.trim() && typeof adminBuscar==='function') adminBuscar();
  }catch(e){
    var m=(e&&e.message)?e.message:'Error';
    admToast(/permission|insufficient/i.test(m)?'Sin permiso (revisa las reglas de Firestore).':m,'err');
    if(cta){ cta.disabled=false; cta.textContent=lbl||'Mover aquí'; }
  }
}

function admSheetMoverRegion(attuid){
  const d=_admGente[String(attuid).toUpperCase()]||{};
  const actual=String(d.region||'');
  const tick='<span class="adm-opt-tick"><svg width="12" height="12" viewBox="0 0 24 24" fill="none"><path d="M5 13l4 4L19 7" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"/></svg></span>';
  let opts=''; REGIONES_MX.forEach(function(r){ if(r!==actual) opts += '<div class="adm-opt" data-v="'+_admEsc(r)+'" onclick="admSelUnico(this)">'+tick+'<span class="adm-opt-name">'+_admEsc(r)+'</span></div>'; });
  admAbrirSheet(
    '<div class="adm-sheet-h">Mover de región</div>'
    +'<div class="adm-sheet-sub"><b>'+_admEsc(d.nombre||attuid)+'</b> (regional) · ahora en '+_admEsc(actual||'—')+'<br>Sus tiendas asignadas se vaciarán para reasignarlas en la nueva región.</div>'
    +'<div class="adm-label" style="margin:4px 2px 8px">Región destino</div>'
    +'<div class="adm-sheet-scroll">'+opts+'</div>'
    +_admCampoPass()
    +'<button class="adm-sheet-cta" id="adm-cta" disabled onclick="admConfirmMoverRegion(\''+attuid+'\')">Mover de región</button>'
  );
}
function admConfirmMoverRegion(attuid){
  const reg=_admSel||'';
  if(!reg || REGIONES_MX.indexOf(reg)<0){ admToast('Elige una región válida de la lista.','err'); return; }
  _admEjecutar({action:'mover',targetAttuid:attuid,destino:reg},'Regional movido a '+reg);
}

async function admSheetTiendas(attuid){
  const d=_admGente[String(attuid).toUpperCase()]||{};
  const region=String(d.region||'');
  const actuales=Array.isArray(d.tiendasAsignadas)?d.tiendasAsignadas.map(String):[];
  admAbrirSheet(
    '<div class="adm-sheet-h">Editar tiendas</div>'
    +'<div class="adm-sheet-sub"><b>'+_admEsc(d.nombre||attuid)+'</b> ('+_admEsc(String(d.rol||'regional'))+') · '+_admEsc(region||'—')
    + (String(d.rol||'').toLowerCase()==='gerente'
        ? ('<br>Marca las tiendas que verá además de la suya. Su tienda base sigue siendo <b>'+_admEsc(String(d.tienda||'—'))+'</b>.')
        : '<br>Marca las tiendas que llevará.')
    +'</div>'
    +'<div class="adm-sheet-scroll" id="adm-tiendas-list"><div class="adm-msg">Cargando tiendas…</div></div>'
    +_admCampoPass()
    +'<button class="adm-sheet-cta" id="adm-cta" onclick="admConfirmTiendas(\''+attuid+'\')">Guardar tiendas</button>'
  );
  try{
    await loadFirebase();
    const qs=await firestoreFns.getDocs(firestoreFns.query(firestoreFns.collection(firestoreDB,'empleados'), firestoreFns.where('region','==',region)));
    const set={}; qs.forEach(function(s){ const t=String((s.data()||{}).tienda||''); if(t)set[t]=true; });
    const tiendas=Object.keys(set).sort();
    const box=document.getElementById('adm-tiendas-list'); if(!box) return;
    if(!tiendas.length){ box.innerHTML='<div class="adm-msg">No se encontraron tiendas en '+_admEsc(region||'esta región')+'.</div>'; return; }
    let h='';
    tiendas.forEach(function(t){
      const on=actuales.indexOf(t)>=0;
      h+='<div class="adm-opt'+(on?' sel':'')+'" data-v="'+_admEsc(t)+'" onclick="this.classList.toggle(\'sel\')">'
        +'<span class="adm-opt-tick"><svg width="12" height="12" viewBox="0 0 24 24" fill="none"><path d="M5 13l4 4L19 7" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"/></svg></span>'
        +'<span class="adm-opt-name">'+_admEsc(t)+'</span></div>';
    });
    box.innerHTML=h;
  }catch(e){
    const box=document.getElementById('adm-tiendas-list'); if(box) box.innerHTML='<div class="adm-msg adm-err">No se pudieron cargar las tiendas.</div>';
  }
}
function admConfirmTiendas(attuid){
  const box=document.getElementById('adm-tiendas-list');
  const tiendas=[];
  if(box){ Array.prototype.forEach.call(box.querySelectorAll('.adm-opt.sel'), function(o){ tiendas.push(o.getAttribute('data-v')); }); }
  _admEjecutar({action:'asignar_tiendas',targetAttuid:attuid,tiendas:tiendas},'Tiendas actualizadas ('+tiendas.length+')');
}

// [v1.11.31] Borrado directo de operativos (asesor/gerente), igual que
// deshabilitar/reactivar. Mando se borra por backend (mas abajo, solo super).
async function _admEliminarDirecto(attuid){
  const cta=document.getElementById('adm-cta');
  let lbl=''; if(cta){ lbl=cta.textContent; cta.disabled=true; cta.textContent='Eliminando...'; }
  try{
    await loadFirebase();
    const ref=firestoreFns.doc(firestoreDB,'empleados',String(attuid).toUpperCase());
    await firestoreFns.deleteDoc(ref);
    admCerrarSheet();
    admToast('Colaborador eliminado','ok');
    adminCargarEquipo();
    const inp=document.getElementById('adm-attuid'); if(inp && inp.value.trim()) adminBuscar();
  }catch(e){
    const msg=(e && e.message)?e.message:'No se pudo eliminar. Revisa tu conexion.';
    admToast(/permission|insufficient/i.test(msg)?'Sin permiso para eliminar (revisa las reglas de Firestore).':msg,'err');
    if(cta){ cta.disabled=false; cta.textContent=lbl||'Eliminar definitivamente'; }
  }
}
function admSheetEliminar(attuid){
  const d=_admGente[String(attuid).toUpperCase()]||{};
  if(_admRol(d)==='regional'){ admSheetEliminarRegional(attuid); return; }
  const esMando=_admEsMando(d);
  admAbrirSheet(
    '<div class="adm-sheet-h">Eliminar del padrón</div>'
    +'<div class="adm-sheet-sub"><b>'+_admEsc(d.nombre||attuid)+'</b> · '+_admEsc(attuid)+'<br>Esto borra al colaborador de forma permanente. No se puede deshacer.</div>'
    +(esMando?_admCampoPass():'')
    +(esMando
      ?('<button class="adm-sheet-cta" id="adm-cta" style="background:#C0392B" onclick="_admEjecutar({action:\'eliminar\',targetAttuid:\''+attuid+'\'},\'Colaborador eliminado\')">Eliminar definitivamente</button>')
      :('<button class="adm-sheet-cta" id="adm-cta" style="background:#C0392B" onclick="_admEliminarDirecto(\''+attuid+'\')">Eliminar definitivamente</button>'))
  );
}
// ── ARRANQUE: verificar sesión y mostrar login si hace falta ────────────────
setTimeout(function(){
  asesorData=loadSesion();
  // [v1.7.1] Detectar sesiones de versiones anteriores que no traen tiendasAsignadas
  // ni el campo rol normalizado. Si existen, forzar relogin para evitar comportamiento
  // inconsistente entre roles.
  if(asesorData && asesorData.attuid && typeof asesorData.tiendasAsignadas==='undefined'){
    console.log('[Sesión] versión anterior detectada, forzando relogin');
    clearSesion();
    asesorData=null;
  }
  if(!asesorData || !asesorData.attuid){
    // Mostrar modal de login. No se puede cerrar sin loguearse.
    setTimeout(function(){
      document.getElementById('asesor-overlay').classList.add('show');
    },500);
  }else{
    updateAsesorChip(); updateDashHomeCard();
    if(typeof updateAdminHomeCard==='function') updateAdminHomeCard();
    // [v1.10.88] Revalidar acceso en segundo plano: si el colaborador fue dado
    // de baja (doc borrado o activo:false), cierra la sesión. Solo revoca ante
    // respuesta definitiva del servidor; sin internet no penaliza.
    setTimeout(function(){ if(typeof revalidarAccesoSesion==='function'){ _sesionRevalidadaDia = _hoyISO(); revalidarAccesoSesion(); } }, 1500);   // [v1.73.37] cuenta como la del día
    // Si hay sesión guardada, intentar vaciar cola al arrancar
    setTimeout(flushColaCotizaciones, 2000);
  }
},200);

// ── HARD REFRESH ────────────────────────────────────────────────────────────
function hardRefresh(){
  if(!confirm('¿Actualizar la app a la última versión?'))return;
  /* [v1.45] Antes se disparaban el unregister y el borrado de cachés y se
     recargaba a los 300 ms sin esperarlos. Con CACHE_ESTABLE en ~1.9 MB el
     borrado no alcanzaba a terminar: la recarga la atendía todavía el SW viejo
     y volvía a entregar el HTML anterior — por eso el aviso reaparecía.
     Ahora se ESPERA a que ambas cosas terminen, con un tope de 4 s por si
     alguna se cuelga. */
  var tareas=[];
  if('serviceWorker' in navigator){
    tareas.push(navigator.serviceWorker.getRegistrations()
      .then(function(rs){ return Promise.all(rs.map(function(r){ return r.unregister(); })); })
      .catch(function(){}));
  }
  if('caches' in window){
    tareas.push(caches.keys()
      .then(function(names){ return Promise.all(names.map(function(n){ return caches.delete(n); })); })
      .catch(function(){}));
  }
  var tope=new Promise(function(res){ setTimeout(res, 4000); });
  Promise.race([Promise.all(tareas), tope]).then(function(){
    try{ sessionStorage.removeItem('_swReloadCount'); }catch(e){}
    var url=window.location.href.split('?')[0].split('#')[0]+'?v='+Date.now();
    window.location.replace(url);
  });
}

// ── FLYER GENERATOR ────────────────────────────────────────────────────────
let lastGeneratedBlob=null;

/* ═══════════════════════════════════════════════════════════════════════════
   [v1.11.78] PIEZAS COMPARTIDAS DEL FLYER
   ---------------------------------------------------------------------------
   Estos bloques los usan TANTO buildFlyerHTML (cotización de un plan) COMO
   buildFlyerMultiHTML (comparativa de 2-3 planes). Viven aquí y NO duplicados
   dentro de cada una a propósito: si mañana cambia el pie legal, el encabezado,
   los colores de plan o el bloque de accesorios, se toca en UN solo lugar y las
   dos cotizaciones quedan iguales.
   ═══════════════════════════════════════════════════════════════════════════ */

var FLYER_PLAN_ACCENTS = {
  'Azul 1':'#0288D1','Azul 2':'#0288D1','Azul 3':'#0288D1',
  'Plata':'#546E7A','Oro':'#F9A825','Black':'#1C1C1E',
  'Platino':'#185FA5','Platino +':'#5E35B1','Diamante':'#5856D6','Titanio':'#878681'
};

function _flyerFmx(n){ return n.toLocaleString('es-MX'); }

function _flyerHead(){
  /* [v1.11.102] Fuera la marca AT&T de la cabecera por decisión de Diego: el
     flyer lo emite Prime MX, y la referencia a AT&T se queda donde toca —
     los nombres de plan ("AT&T Oro") y el pie legal. La fecha de generación
     vive en la línea legal desde la v1.11.89. */
  let h='<div class="flyer-v3-head">';
  h+='<div class="flyer-v3-brand"><span class="a">PR</span><span class="sep">|</span><span class="a">ME</span><span class="mx">MX</span></div>';
  h+='</div>';
  return h;
}

function _flyerGreet(state){
  const nombre=(state.cliente||'').trim().split(/\s+/).slice(0,2).join(' ')||''; // [v1.72.14] hasta 2 nombres
  let h='<div class="flyer-v3-greet">';
  if(nombre){
    h+='<div class="flyer-v3-greet-sub">Hola '+nombre+',</div>';
    h+='<div class="flyer-v3-greet-main">esta es tu cotización.</div>';
  } else {
    h+='<div class="flyer-v3-greet-main">Tu cotización personalizada</div>';
  }
  h+='</div>';
  return h;
}

/* subExtra: texto extra en la línea del almacenamiento. La comparativa lo usa
   para meter contado y plazo, que ahí no tienen sección propia. */
function _flyerProducto(state, subExtra){
  const dev=state.device;
  const img=IMG[dev.id]
    ? '<img src="'+IMG[dev.id]+'" alt="" class="flyer-v3-img">'
    : '<div class="flyer-v3-img-fallback">📱</div>';
  let h='<div class="flyer-v3-product">';
  h+='<div class="flyer-v3-img-wrap">'+img+'</div>';
  h+='<div class="flyer-v3-brand-name">'+dev.brand+'</div>';
  h+='<div class="flyer-v3-prod-name">'+dev.name+'</div>';
  h+='<div class="flyer-v3-prod-storage">'+dev.storage+(subExtra||'')+'</div>';
  h+='</div>';
  return h;
}

/* Accesorios: son del equipo, no del plan → idénticos en ambas cotizaciones. */
function _flyerAccesorios(){
  if(typeof cartAcc === 'undefined' || !cartAcc || !cartAcc.length) return '';
  const accTotal=cartAcc.reduce(function(s,a){return s+a.price;},0);
  let h='<div class="flyer-v3-accs">';
  h+='<div class="flyer-v3-accs-head">';
  h+='<div class="flyer-v3-accs-title">Accesorios sugeridos</div>';
  h+='<div class="flyer-v3-accs-total">$'+_flyerFmx(accTotal)+'</div>';
  h+='</div>';
  cartAcc.forEach(function(a){
    h+='<div class="flyer-v3-acc">';
    h+='<div class="flyer-v3-acc-name">'+a.name+'</div>';
    h+='<div class="flyer-v3-acc-price">$'+_flyerFmx(a.price)+'</div>';
    h+='</div>';
  });
  h+='<div class="flyer-v3-accs-note">Pago de contado · No incluido en mensualidad</div>';
  h+='</div>';
  return h;
}

function _flyerTitanio(restoExtra){
  let h='<div class="flyer-v3-titanio">';
  h+='<div class="flyer-v3-titanio-icon">✓</div>';
  h+='<div class="flyer-v3-titanio-info">';
  h+='<div class="flyer-v3-titanio-title">Beneficio Titanio</div>';
  h+='<div class="flyer-v3-titanio-desc">Cámbialo al año. Factura 13 por uno nuevo de la misma familia. <span class="rest">'+(restoExtra||'Sujeto a disponibilidad')+'</span></div>';
  h+='</div>';
  h+='</div>';
  return h;
}

/* discExtra: cláusula extra en la leyenda legal. La comparativa agrega
   "Sujeto a vigencias y disponibilidades". Si un día la quieres también en la
   cotización de un plan, se pasa el mismo texto desde buildFlyerHTML. */
function _flyerFooter(discExtra, conRedes){
  let h='<div class="flyer-v3-foot">';
  if(typeof asesorData !== 'undefined' && asesorData && asesorData.name){
    const _p=(typeof getPerfilEfectivo==='function')?getPerfilEfectivo():{
      name:asesorData.name, phone:asesorData.phone||'', sucursal:asesorData.sucursal||''
    };
    const initial=_p.name.charAt(0).toUpperCase();
    h+='<div class="flyer-v3-asesor">';
    if(_p.foto){
      h+='<div class="flyer-v3-asesor-avatar flyer-v3-asesor-avatar-foto"><img src="'+_p.foto+'" alt=""></div>';
    } else {
      h+='<div class="flyer-v3-asesor-avatar">'+initial+'</div>';
    }
    h+='<div class="flyer-v3-asesor-info">';
    h+='<div class="flyer-v3-asesor-lbl">Atendido por</div>';
    h+='<div class="flyer-v3-asesor-name">'+_p.name+'</div>';
    if(_p.phone||_p.sucursal){
      let extra='';
      if(_p.sucursal) extra=_p.sucursal;
      if(_p.phone) extra=(extra?extra+' · ':'')+_p.phone;
      h+='<div class="flyer-v3-asesor-extra">'+extra+'</div>';
    }
    h+='</div></div>';
  }
  /* [v1.11.89] Diego pidió pie más limpio: fuera la vigencia con fecha y el
     "generada por Prime MX el …"; entra "Consulta t\u00e9rminos y condiciones". */
  const _ini = conRedes
    ? '*Redes ilimitadas: aplican pol\u00edticas de uso justo AT&T \u00b7 **Pago inicial sujeto a aprobaci\u00f3n crediticia'
    : '* Pago inicial sujeto a aprobaci\u00f3n crediticia';
  h+='<div class="flyer-v3-disc">'+_ini+' \u00b7 '+(discExtra?discExtra+' \u00b7 ':'')+'Consulta t\u00e9rminos y condiciones \u00b7 Precios sujetos a cambio sin previo aviso</div>';
  h+='</div>';
  return h;
}

/* ═══════════════════════════════════════════════════════════════════════════
   [v1.11.78] COMPARADOR DE PLANES — opcional
   ---------------------------------------------------------------------------
   El asesor puede elegir hasta 2 planes extra y la imagen sale comparando el
   MISMO equipo en 2 o 3 planes. Si no elige nada, generateFlyerImage llama a
   buildFlyerHTML como siempre y el flyer sale idéntico al de antes.

   POR QUÉ resolvePrice Y NO PRICES[...] DIRECTO: en este catálogo un `null` NO
   siempre significa "el plan no aplica". resolvePrice implementa la regla de
   auto-rellenado: en Android, si hay precio en un plan/plazo inferior, ese null
   se resuelve como $0 (equipo incluido). Solo los iPhone (ids 'ip*') y el plan
   Titanio conservan el null como "no aplica".

   TOPE DE 3 COLUMNAS: el flyer mide 540px y html2canvas lo captura con ese
   ancho fijo. 540 - 56 de padding = 484px; con 2 gaps de 10px quedan ~155px por
   columna. Con 4 bajaría a 106px y los montos se romperían.
   ═══════════════════════════════════════════════════════════════════════════ */

function cotPlanAplica(deviceId, planName, plazo){
  if(typeof resolvePrice !== 'function') return false;
  return resolvePrice(deviceId, planName, String(plazo)) !== null;
}

/* Plazos con precio para ese plan, quitando el que ya ocupa la columna principal
   (para no repetir la misma combinación plan+plazo). */
function cotPlazosDe(plan){
  if(!cotState || !cotState.device) return [];
  const dev=cotState.device;
  return ['24','30','36'].filter(function(z){
    if(!cotPlanAplica(dev.id, plan, z)) return false;
    if(plan===cotState.plan && String(z)===String(cotState.plazo)) return false;
    return true;
  });
}

function cotBuildCmpPills(){
  const wrap=document.getElementById('cot-cmp-pills');
  if(!wrap) return;
  if(!cotState || !cotState.device){ wrap.innerHTML=''; return; }
  if(!cotState.comparar) cotState.comparar=[];
  let html='', disponibles=0;
  if(typeof PLANS_DATA !== 'undefined'){
    PLANS_DATA.forEach(function(p){
      /* [v1.11.79] El plan actual TAMBIÉN se ofrece: sirve para comparar el mismo
         plan a otro plazo (Black 24m contra Black 36m). Se descarta solo si no le
         queda ningún plazo libre. */
      if(!cotPlazosDe(p.name).length) return;
      disponibles++;
      const sel=cotState.comparar.filter(function(c){return c.plan===p.name;})[0];
      const label=sel ? p.name+' · '+sel.plazo+'m' : p.name;
      // [v1.73.23] Con el color de su plan (planCls), como los chips de la ficha.
      html+='<button class="cot-pill '+planCls(p.name)+(sel?' on':'')+'" onclick="cotToggleCmp(\''+p.name.replace(/'/g,"\\'")+'\')">'+label+'</button>';
    });
  }
  wrap.innerHTML=html;
  wrap.style.display = disponibles ? '' : 'none';
}

/* [v1.11.79] Un solo control, sin filas nuevas: cada toque avanza al siguiente
   plazo con precio y en el último lo quita. La etiqueta muestra el plazo que
   trae, así el asesor siempre ve qué va a salir en la imagen. */
function cotToggleCmp(plan){
  if(!cotState) return;
  if(!cotState.comparar) cotState.comparar=[];
  const disp=cotPlazosDe(plan);
  if(!disp.length) return;
  let i=-1;
  for(let k=0;k<cotState.comparar.length;k++){
    if(cotState.comparar[k].plan===plan){ i=k; break; }
  }
  if(i<0){
    /* Tope de 2 extra = 3 columnas. Sin leyenda: el tap simplemente no prende. */
    if(cotState.comparar.length>=2) return;
    cotState.comparar.push({plan:plan, plazo:parseInt(disp[0],10)});
  } else {
    const pos=disp.indexOf(String(cotState.comparar[i].plazo));
    if(pos>=0 && pos<disp.length-1){
      cotState.comparar[i].plazo=parseInt(disp[pos+1],10);
    } else {
      cotState.comparar.splice(i,1);
    }
  }
  cotBuildCmpPills();
}

/* Calcula, para UN plan, los mismos montos que buildFlyerHTML calcula para el
   plan único. Misma aritmética, mismos redondeos. */
function cotCalcPlan(state, planName, plazoOpt){
  const dev=state.device;
  const plazo=plazoOpt||state.plazo;   /* [v1.11.79] cada columna trae su propio plazo */
  const promo=resolvePrice(dev.id, planName, String(plazo));
  if(promo===null || promo===undefined) return null;
  let renta=0;
  if(typeof PLANS_DATA !== 'undefined'){
    for(let i=0;i<PLANS_DATA.length;i++){
      if(PLANS_DATA[i].name===planName){ renta=PLANS_DATA[i].renta; break; }
    }
  }
  const engPay=(state.engPct!==null)?Math.round(promo*state.engPct/100):(state.engCustom||0);
  const rentasGarantia=(state.rentas||0)*renta;
  const deposito=state.deposito||0;
  const totalInicial=engPay+rentasGarantia+deposito;
  const remanente=Math.max(0, promo-engPay);
  const equipoMensual=Math.round(remanente/plazo);
  const seguroPrice=state.seguro?getSeguroPrice(state.contado):0;
  const controlPrice=state.control?50:0;
  const totalMensual=renta+equipoMensual+seguroPrice+controlPrice;
  /* Portabilidad: 10% en Titanio, 0 en Platino +, 20% en el resto — igual que buildFlyerHTML */
  const portPct=portPctPlan(planName);
  const totalMensualPort=Math.round(renta*(1-portPct))+equipoMensual+seguroPrice+controlPrice;
  return { plan:planName, plazo:plazo, renta:renta, promo:promo, totalInicial:totalInicial,
           totalMensual:totalMensual, totalMensualPort:totalMensualPort };
}


// ── [v1.11.87] FLYER V4: GB + redes + beneficios (rediseño aprobado) ─────────
// Trazos: simple-icons v13 (LinkedIn del set histórico, ya retirado del paquete
// como Rappi/DiDi) + Rappi/DiDi procesados en base64 desde los logos oficiales.
// TODO inline (SVG path o data URI): html2canvas no toca red ni webfonts.
const FLYER_SOCIAL=[
  {n:'Facebook',bg:'#1877F2',d:'M9.101 23.691v-7.98H6.627v-3.667h2.474v-1.58c0-4.085 1.848-5.978 5.858-5.978.401 0 .955.042 1.468.103a8.68 8.68 0 0 1 1.141.195v3.325a8.623 8.623 0 0 0-.653-.036 26.805 26.805 0 0 0-.733-.009c-.707 0-1.259.096-1.675.309a1.686 1.686 0 0 0-.679.622c-.258.42-.374.995-.374 1.752v1.297h3.919l-.386 2.103-.287 1.564h-3.246v8.245C19.396 23.238 24 18.179 24 12.044c0-6.627-5.373-12-12-12s-12 5.373-12 12c0 5.628 3.874 10.35 9.101 11.647Z'},
  {n:'WhatsApp',bg:'#25D366',d:'M17.472 14.382c-.297-.149-1.758-.867-2.03-.967-.273-.099-.471-.148-.67.15-.197.297-.767.966-.94 1.164-.173.199-.347.223-.644.075-.297-.15-1.255-.463-2.39-1.475-.883-.788-1.48-1.761-1.653-2.059-.173-.297-.018-.458.13-.606.134-.133.298-.347.446-.52.149-.174.198-.298.298-.497.099-.198.05-.371-.025-.52-.075-.149-.669-1.612-.916-2.207-.242-.579-.487-.5-.669-.51-.173-.008-.371-.01-.57-.01-.198 0-.52.074-.792.372-.272.297-1.04 1.016-1.04 2.479 0 1.462 1.065 2.875 1.213 3.074.149.198 2.096 3.2 5.077 4.487.709.306 1.262.489 1.694.625.712.227 1.36.195 1.871.118.571-.085 1.758-.719 2.006-1.413.248-.694.248-1.289.173-1.413-.074-.124-.272-.198-.57-.347m-5.421 7.403h-.004a9.87 9.87 0 01-5.031-1.378l-.361-.214-3.741.982.998-3.648-.235-.374a9.86 9.86 0 01-1.51-5.26c.001-5.45 4.436-9.884 9.888-9.884 2.64 0 5.122 1.03 6.988 2.898a9.825 9.825 0 012.893 6.994c-.003 5.45-4.437 9.884-9.885 9.884m8.413-18.297A11.815 11.815 0 0012.05 0C5.495 0 .16 5.335.157 11.892c0 2.096.547 4.142 1.588 5.945L.057 24l6.305-1.654a11.882 11.882 0 005.683 1.448h.005c6.554 0 11.89-5.335 11.893-11.893a11.821 11.821 0 00-3.48-8.413Z'},
  {n:'Instagram',bg:'#E4405F',d:'M7.0301.084c-1.2768.0602-2.1487.264-2.911.5634-.7888.3075-1.4575.72-2.1228 1.3877-.6652.6677-1.075 1.3368-1.3802 2.127-.2954.7638-.4956 1.6365-.552 2.914-.0564 1.2775-.0689 1.6882-.0626 4.947.0062 3.2586.0206 3.6671.0825 4.9473.061 1.2765.264 2.1482.5635 2.9107.308.7889.72 1.4573 1.388 2.1228.6679.6655 1.3365 1.0743 2.1285 1.38.7632.295 1.6361.4961 2.9134.552 1.2773.056 1.6884.069 4.9462.0627 3.2578-.0062 3.668-.0207 4.9478-.0814 1.28-.0607 2.147-.2652 2.9098-.5633.7889-.3086 1.4578-.72 2.1228-1.3881.665-.6682 1.0745-1.3378 1.3795-2.1284.2957-.7632.4966-1.636.552-2.9124.056-1.2809.0692-1.6898.063-4.948-.0063-3.2583-.021-3.6668-.0817-4.9465-.0607-1.2797-.264-2.1487-.5633-2.9117-.3084-.7889-.72-1.4568-1.3876-2.1228C21.2982 1.33 20.628.9208 19.8378.6165 19.074.321 18.2017.1197 16.9244.0645 15.6471.0093 15.236-.005 11.977.0014 8.718.0076 8.31.0215 7.0301.0839m.1402 21.6932c-1.17-.0509-1.8053-.2453-2.2287-.408-.5606-.216-.96-.4771-1.3819-.895-.422-.4178-.6811-.8186-.9-1.378-.1644-.4234-.3624-1.058-.4171-2.228-.0595-1.2645-.072-1.6442-.079-4.848-.007-3.2037.0053-3.583.0607-4.848.05-1.169.2456-1.805.408-2.2282.216-.5613.4762-.96.895-1.3816.4188-.4217.8184-.6814 1.3783-.9003.423-.1651 1.0575-.3614 2.227-.4171 1.2655-.06 1.6447-.072 4.848-.079 3.2033-.007 3.5835.005 4.8495.0608 1.169.0508 1.8053.2445 2.228.408.5608.216.96.4754 1.3816.895.4217.4194.6816.8176.9005 1.3787.1653.4217.3617 1.056.4169 2.2263.0602 1.2655.0739 1.645.0796 4.848.0058 3.203-.0055 3.5834-.061 4.848-.051 1.17-.245 1.8055-.408 2.2294-.216.5604-.4763.96-.8954 1.3814-.419.4215-.8181.6811-1.3783.9-.4224.1649-1.0577.3617-2.2262.4174-1.2656.0595-1.6448.072-4.8493.079-3.2045.007-3.5825-.006-4.848-.0608M16.953 5.5864A1.44 1.44 0 1 0 18.39 4.144a1.44 1.44 0 0 0-1.437 1.4424M5.8385 12.012c.0067 3.4032 2.7706 6.1557 6.173 6.1493 3.4026-.0065 6.157-2.7701 6.1506-6.1733-.0065-3.4032-2.771-6.1565-6.174-6.1498-3.403.0067-6.156 2.771-6.1496 6.1738M8 12.0077a4 4 0 1 1 4.008 3.9921A3.9996 3.9996 0 0 1 8 12.0077'},
  {n:'Messenger',bg:'#0084FF',d:'M12 0C5.24 0 0 4.952 0 11.64c0 3.499 1.434 6.521 3.769 8.61a.96.96 0 0 1 .323.683l.065 2.135a.96.96 0 0 0 1.347.85l2.381-1.053a.96.96 0 0 1 .641-.046A13 13 0 0 0 12 23.28c6.76 0 12-4.952 12-11.64S18.76 0 12 0m6.806 7.44c.522-.03.971.567.63 1.094l-4.178 6.457a.707.707 0 0 1-.977.208l-3.87-2.504a.44.44 0 0 0-.49.007l-4.363 3.01c-.637.438-1.415-.317-.995-.966l4.179-6.457a.706.706 0 0 1 .977-.21l3.87 2.505c.15.097.344.094.491-.007l4.362-3.008a.7.7 0 0 1 .364-.13'},
  {n:'TikTok',bg:'#010101',d:'M12.525.02c1.31-.02 2.61-.01 3.91-.02.08 1.53.63 3.09 1.75 4.17 1.12 1.11 2.7 1.62 4.24 1.79v4.03c-1.44-.05-2.89-.35-4.2-.97-.57-.26-1.1-.59-1.62-.93-.01 2.92.01 5.84-.02 8.75-.08 1.4-.54 2.79-1.35 3.94-1.31 1.92-3.58 3.17-5.91 3.21-1.43.08-2.86-.31-4.08-1.03-2.02-1.19-3.44-3.37-3.65-5.71-.02-.5-.03-1-.01-1.49.18-1.9 1.12-3.72 2.58-4.96 1.66-1.44 3.98-2.13 6.15-1.72.02 1.48-.04 2.96-.04 4.44-.99-.32-2.15-.23-3.02.37-.63.41-1.11 1.04-1.36 1.75-.21.51-.15 1.07-.14 1.61.24 1.64 1.82 3.02 3.5 2.87 1.12-.01 2.19-.66 2.77-1.61.19-.33.4-.67.41-1.06.1-1.79.06-3.57.07-5.36.01-4.03-.01-8.05.02-12.07z'},
  {n:'X',bg:'#1D1D1F',d:'M14.234 10.162 22.977 0h-2.072l-7.591 8.824L7.251 0H.258l9.168 13.343L.258 24H2.33l8.016-9.318L16.749 24h6.993zm-2.837 3.299-.929-1.329L3.076 1.56h3.182l5.965 8.532.929 1.329 7.754 11.09h-3.182z'},
  {n:'Snapchat',bg:'#FFFC00',fg:'#1D1D1F',d:'M12.206.793c.99 0 4.347.276 5.93 3.821.529 1.193.403 3.219.299 4.847l-.003.06c-.012.18-.022.345-.03.51.075.045.203.09.401.09.3-.016.659-.12 1.033-.301.165-.088.344-.104.464-.104.182 0 .359.029.509.09.45.149.734.479.734.838.015.449-.39.839-1.213 1.168-.089.029-.209.075-.344.119-.45.135-1.139.36-1.333.81-.09.224-.061.524.12.868l.015.015c.06.136 1.526 3.475 4.791 4.014.255.044.435.27.42.509 0 .075-.015.149-.045.225-.24.569-1.273.988-3.146 1.271-.059.091-.12.375-.164.57-.029.179-.074.36-.134.553-.076.271-.27.405-.555.405h-.03c-.135 0-.313-.031-.538-.074-.36-.075-.765-.135-1.273-.135-.3 0-.599.015-.913.074-.6.104-1.123.464-1.723.884-.853.599-1.826 1.288-3.294 1.288-.06 0-.119-.015-.18-.015h-.149c-1.468 0-2.427-.675-3.279-1.288-.599-.42-1.107-.779-1.707-.884-.314-.045-.629-.074-.928-.074-.54 0-.958.089-1.272.149-.211.043-.391.074-.54.074-.374 0-.523-.224-.583-.42-.061-.192-.09-.389-.135-.567-.046-.181-.105-.494-.166-.57-1.918-.222-2.95-.642-3.189-1.226-.031-.063-.052-.15-.055-.225-.015-.243.165-.465.42-.509 3.264-.54 4.73-3.879 4.791-4.02l.016-.029c.18-.345.224-.645.119-.869-.195-.434-.884-.658-1.332-.809-.121-.029-.24-.074-.346-.119-1.107-.435-1.257-.93-1.197-1.273.09-.479.674-.793 1.168-.793.146 0 .27.029.383.074.42.194.789.3 1.104.3.234 0 .384-.06.465-.105l-.046-.569c-.098-1.626-.225-3.651.307-4.837C7.392 1.077 10.739.807 11.727.807l.419-.015h.06z'},
  {n:'Telegram',bg:'#26A5E4',d:'M11.944 0A12 12 0 0 0 0 12a12 12 0 0 0 12 12 12 12 0 0 0 12-12A12 12 0 0 0 12 0a12 12 0 0 0-.056 0zm4.962 7.224c.1-.002.321.023.465.14a.506.506 0 0 1 .171.325c.016.093.036.306.02.472-.18 1.898-.962 6.502-1.36 8.627-.168.9-.499 1.201-.82 1.23-.696.065-1.225-.46-1.9-.902-1.056-.693-1.653-1.124-2.678-1.8-1.185-.78-.417-1.21.258-1.91.177-.184 3.247-2.977 3.307-3.23.007-.032.014-.15-.056-.212s-.174-.041-.249-.024c-.106.024-1.793 1.14-5.061 3.345-.48.33-.913.49-1.302.48-.428-.008-1.252-.241-1.865-.44-.752-.245-1.349-.374-1.297-.789.027-.216.325-.437.893-.663 3.498-1.524 5.83-2.529 6.998-3.014 3.332-1.386 4.025-1.627 4.476-1.635z'},
  {n:'LinkedIn',bg:'#0A66C2',d:'M20.447 20.452h-3.554v-5.569c0-1.328-.027-3.037-1.852-3.037-1.853 0-2.136 1.445-2.136 2.939v5.667H9.351V9h3.414v1.561h.046c.477-.9 1.637-1.85 3.37-1.85 3.601 0 4.267 2.37 4.267 5.455v6.286zM5.337 7.433c-1.144 0-2.063-.926-2.063-2.065 0-1.138.92-2.063 2.063-2.063 1.14 0 2.064.925 2.064 2.063 0 1.139-.925 2.065-2.064 2.065zm1.782 13.019H3.555V9h3.564v11.452zM22.225 0H1.771C.792 0 0 .774 0 1.729v20.542C0 23.227.792 24 1.771 24h20.451C23.2 24 24 23.227 24 22.271V1.729C24 .774 23.2 0 22.225 0z'},
  {n:'Pinterest',bg:'#BD081C',d:'M12.017 0C5.396 0 .029 5.367.029 11.987c0 5.079 3.158 9.417 7.618 11.162-.105-.949-.199-2.403.041-3.439.219-.937 1.406-5.957 1.406-5.957s-.359-.72-.359-1.781c0-1.663.967-2.911 2.168-2.911 1.024 0 1.518.769 1.518 1.688 0 1.029-.653 2.567-.992 3.992-.285 1.193.6 2.165 1.775 2.165 2.128 0 3.768-2.245 3.768-5.487 0-2.861-2.063-4.869-5.008-4.869-3.41 0-5.409 2.562-5.409 5.199 0 1.033.394 2.143.889 2.741.099.12.112.225.085.345-.09.375-.293 1.199-.334 1.363-.053.225-.172.271-.401.165-1.495-.69-2.433-2.878-2.433-4.646 0-3.776 2.748-7.252 7.92-7.252 4.158 0 7.392 2.967 7.392 6.923 0 4.135-2.607 7.462-6.233 7.462-1.214 0-2.354-.629-2.758-1.379l-.749 2.848c-.269 1.045-1.004 2.352-1.498 3.146 1.123.345 2.306.535 3.55.535 6.607 0 11.985-5.365 11.985-11.987C23.97 5.39 18.592.026 11.985.026L12.017 0z'},
  {n:'Uber',bg:'#000000',d:'M0 7.97v4.958c0 1.867 1.302 3.101 3 3.101.826 0 1.562-.316 2.094-.87v.736H6.27V7.97H5.082v4.888c0 1.257-.85 2.106-1.947 2.106-1.11 0-1.946-.827-1.946-2.106V7.971H0zm7.44 0v7.925h1.13v-.725c.521.532 1.257.86 2.06.86a3.006 3.006 0 0 0 3.034-3.01 3.01 3.01 0 0 0-3.033-3.024 2.86 2.86 0 0 0-2.049.861V7.971H7.439zm9.869 2.038c-1.687 0-2.965 1.37-2.965 3 0 1.72 1.334 3.01 3.066 3.01 1.053 0 1.913-.463 2.49-1.233l-.826-.611c-.43.577-.996.847-1.664.847-.973 0-1.753-.7-1.912-1.64h4.697v-.373c0-1.72-1.222-3-2.886-3zm6.295.068c-.634 0-1.098.294-1.381.758v-.713h-1.131v5.774h1.142V12.61c0-.894.544-1.47 1.291-1.47H24v-1.065h-.396zm-6.319.928c.85 0 1.564.588 1.756 1.47H15.52c.203-.882.916-1.47 1.765-1.47zm-6.732.012c1.086 0 1.98.883 1.98 2.004a1.993 1.993 0 0 1-1.98 2.001A1.989 1.989 0 0 1 8.56 13.02a1.99 1.99 0 0 1 1.992-2.004z'},
  {n:'Uber Eats',bg:'#06C167',d:'M0 2.8645v4.9972c0 1.8834 1.3315 3.1297 3.0835 3.1297a2.9652 2.9652 0 0 0 2.1502-.876v.7425H6.445V2.8645H5.223v4.9339c0 1.2642-.8696 2.1198-1.9954 2.122-1.1386-.0023-1.997-.834-1.997-2.122V2.8645zm7.3625 0v7.9934h1.163v-.7318a2.9915 2.9915 0 0 0 2.1177.876c1.714.048 3.1295-1.3283 3.1295-3.0429s-1.4155-3.091-3.1295-3.0429a2.9674 2.9674 0 0 0-2.107.876V2.8645zm9.8857 2.0561c-1.6752-.0074-3.0369 1.3492-3.0356 3.0245 0 1.7366 1.3732 3.0373 3.1537 3.0373a3.123 3.123 0 0 0 2.5578-1.2438l-.8495-.6177a2.0498 2.0498 0 0 1-1.7083.8585c-.9763.0126-1.8147-.6915-1.971-1.6553h4.818v-.379c0-1.734-1.254-3.0238-2.9638-3.0245zm6.1632.0667a1.5943 1.5943 0 0 0-1.376.7657v-.7186h-1.163v5.8235h1.1741V7.5465c0-.9023.5581-1.4847 1.3268-1.4847h.4949V4.9886c-.1576.0013-.3186-.0009-.4568-.0013zm-6.2034.944a1.844 1.844 0 0 1 1.8337 1.486H15.424a1.844 1.844 0 0 1 1.784-1.486zm-6.6589.0056c1.1223-.0084 2.0365.8992 2.0364 2.0215-.0026 1.1203-.914 2.0258-2.0343 2.021a2.0151 2.0151 0 0 1-1.4159-.5987A2.0152 2.0152 0 0 1 8.55 7.9592a2.0152 2.0152 0 0 1 .5838-1.422 2.0152 2.0152 0 0 1 1.4153-.6003zM0 12.9864v7.9716h5.7222v-1.3666H1.5458v-1.971h4.0647v-1.314H1.5458v-1.9556h4.1764v-1.3644zm14.5608.4097v1.6861h-1.1519v1.338h1.1545v3.143c0 .7927.5712 1.4209 1.6005 1.4209h1.6425L17.8 19.646h-1.1412c-.3482 0-.5714-.1509-.5714-.464v-2.7683H17.8v-1.3316h-1.7062v-1.686zm-5.2974 1.5275c-1.7348-.0103-3.141 1.4035-3.1214 3.1382.0196 1.7346 1.4575 3.1163 3.1915 3.0668a2.9915 2.9915 0 0 0 1.912-.6655v.532h1.5175v-5.9129h-1.509v.5257a3.0047 3.0047 0 0 0-1.9205-.6835c-.0244-.0007-.0492-.0006-.0701-.0008zm11.771.0077c-1.5855 0-2.7002.6437-2.7002 1.8854 0 .8607.6132 1.4213 1.936 1.695l1.4478.3286c.5694.1095.7224.2585.7224.4906 0 .3701-.438.6022-1.1279.6022-.876 0-1.3774-.1907-1.5723-.8477h-1.533c.219 1.2307 1.1563 2.05 3.0484 2.05h.0022c1.752 0 2.7422-.819 2.7422-1.9534 0-.8059-.5847-1.4084-1.8089-1.6668l-1.2943-.2605c-.7511-.1358-.988-.2738-.988-.5454 0-.357.3616-.5757 1.0295-.5757.7227 0 1.2527.1925 1.406.8473h1.5175c-.0854-1.2286-.9899-2.0497-2.8273-2.0497zM9.467 16.1815c1.0092.0096 1.8188.8369 1.8067 1.8461.0014 1.0046-.8198 1.816-1.8243 1.8025-1.0075-.0048-1.8203-.8256-1.8155-1.833.0048-1.0076.8255-1.8204 1.833-1.8156z'},
  {n:'Waze',bg:'#33CCFF',d:'M13.218 0C9.915 0 6.835 1.49 4.723 4.148c-1.515 1.913-2.31 4.272-2.31 6.706v1.739c0 .894-.62 1.738-1.862 1.813-.298.025-.547.224-.547.522-.05.82.82 2.31 2.012 3.502.82.844 1.788 1.515 2.832 2.036a3 3 0 0 0 2.955 3.528 2.966 2.966 0 0 0 2.931-2.385h2.509c.323 1.689 2.086 2.856 3.974 2.21 1.64-.546 2.36-2.409 1.763-3.924a12.84 12.84 0 0 0 1.838-1.465 10.73 10.73 0 0 0 3.18-7.65c0-2.882-1.118-5.589-3.155-7.625A10.899 10.899 0 0 0 13.218 0zm0 1.217c2.558 0 4.967.994 6.78 2.807a9.525 9.525 0 0 1 2.807 6.78A9.526 9.526 0 0 1 20 17.585a9.647 9.647 0 0 1-6.78 2.807h-2.46a3.008 3.008 0 0 0-2.93-2.41 3.03 3.03 0 0 0-2.534 1.367v.024a8.945 8.945 0 0 1-2.41-1.788c-.844-.844-1.316-1.614-1.515-2.11a2.858 2.858 0 0 0 1.441-.846 2.959 2.959 0 0 0 .795-2.036v-1.789c0-2.11.696-4.197 2.012-5.861 1.863-2.385 4.62-3.726 7.6-3.726zm-2.41 5.986a1.192 1.192 0 0 0-1.191 1.192 1.192 1.192 0 0 0 1.192 1.193A1.192 1.192 0 0 0 12 8.395a1.192 1.192 0 0 0-1.192-1.192zm7.204 0a1.192 1.192 0 0 0-1.192 1.192 1.192 1.192 0 0 0 1.192 1.193 1.192 1.192 0 0 0 1.192-1.193 1.192 1.192 0 0 0-1.192-1.192zm-7.377 4.769a.596.596 0 0 0-.546.845 4.813 4.813 0 0 0 4.346 2.757 4.77 4.77 0 0 0 4.347-2.757.596.596 0 0 0-.547-.845h-.025a.561.561 0 0 0-.521.348 3.59 3.59 0 0 1-3.254 2.061 3.591 3.591 0 0 1-3.254-2.061.64.64 0 0 0-.546-.348z'},
  {n:'Rappi',bg:'#FF441F',img:'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAIEAAAAsCAYAAABCIttgAAALFUlEQVR42u2caaycZRXHf+edmbt07wUahEaoQI1BIVo1arRGcIkiIipR/CJxQxYJ0SiBDyyJBVyiQakFa4AEsBoVqSKC4AcsEkTElcWloCABCqWl613eeY8fnv/T+9zpTDv3dpZ7J/dNbtp7Z+ad5z3L/5zzP+d5jGl6uXsZKAMjZubJ3+YBFWAEGDWz4ZrPlIDczKptWFMFMN2/SP4+F5ij7x42s63Ja6bnqKafmU6XTUPlG2BRYO5+MPA64E3AMcDBEngO7AReAB4Dfg/8ycy26XNZK4We3s/dh4DjgTcAy4FDgQHJcwx4DvgH8Aet6YV4D8CjUc8aQX3ll8ws1++vAj4CvAc4GhgERoFCPwCZvC/Taw8D64FbzexJCT3T+yclfHc3M3N3L+mzhbsfoTWdJIMcBFw/RSLT+L25DPRXwI/NbKPu3SdkqM4awbjASzKAUXc/HPgccBqwRMrdIUHXrjlVagYs0r9PAVcDN5rZbgk9nwwyyIDMzKruPgh8GjgLeJnWM5oovtG6KkKIPuBZ4CbgOjN7VqElnw6oYNPAAMqJ958BfB44XDE/1xqtRuENb6efAWAucA9wpZndL6TJmvE+GQDy/hXAKoWj7YL7Zq8sQYkyMB94HPimmf0gcYCim8ZgXVT+Hvh396OBi4D3S8g7BfOTXaMlxpADi4GtwDeAG4CqvHtsH2uqCJH6gHOA86S8bbrvVGSW6burwAL9/hMZ6JP6Lu9W8mhdMoA0yToVuAw4TJ5WlZBacVUFxXOVK1xsZk83ShrdvWJmY+5+JHC58pGdMqiS7negV6F7LQL+C1wI3BERrxt5gnXY8w0oy9Pmyfs/KS/Y3aavLnT/IeAR4AIzu0/eN6bkrxwRwt1PlAEsk1FmDXKQqV4xUa2qyimA7wFfTRCoo0ljJ42gJKgddvdlgugTgZcSRbXzKsQxbAOuMLPrE24hxuzPAF8ScrwkFClqEsBWr6kEHAT8HLhI4WEg5T96wghqMu23AV9X2bdVwqeNgk6f1SX0ufK+VWa2090XA18BTpeRjCmztw4YaLz3QiHV+Wb2kIzTO4EIlkA17chQBW8I6j4sYS8U1PZ1AAHqCT1m6vcoHr8PWKk1FUki5x10xjGtaTPwZTO73d0HxIoWbdDLHp1bJEVSgqTVCaCQ4DzgAr20Q4roRlmUJagwKI8fVU5iCToWXVpfvwxilZmtTcvVVhrABJ27ez/weuBRM3sxZsgtsLI+Mxtx9/nAxcAZyrSrSf3czdLY65A9VlNmduPK5SCLgKuUv4y2SC8lcSVjCoHLgQczMxsB3gqscffFekP5QL1NBnCU6vNPKdHKJ0H8tDskRFTIEnRICaduXWWt5UXxFDe6+1LppdQCvYyp93ED8EYzq8by5z7gFOB6dz9KBE6l2S91d3P3zN3LCgFVd38XsE4GtiUR+uzVnJGaHOedwDp3f7vkmkk32SR0U0k4kNdIL+8Afgdggu4lwO3AkcB/FI9uiQRKwmZ5g9o/Nllydz8EOFvlVlkhoKvs5Ay9ImLmqmZyYA1wjZltTdC6bnMs0U0mvZQJ/ZgLgSOAvwEfBDZnqt2fI7RiI9X6XXe/1t2Xm9mYmeUiVTJ3L+nfzMzczArFqn53Pw34KXCukpsdNXF29pp8yCoraS2ALwoVThbplkv+Lr3EH0t0k8v714qbWaD7PaBKpGzuXhLMnAasVp1sevMLwG1Cib+b2fM11jYAHCXIPwlYoZd2Md7mLWb12TKjcLGMLiXeDmwANqZJo1BgCHgt8CHgBDn3Ln12LnCmmd3q7iVL+uZLgV8QhjZGpLxBQkduBPgfoTe+Sa/NB16hDHOhDGcbreX+Z6/6LGPkOVz51mPAE5J/P6ELe4z0g/6eJ879b+BU4PkJZJEMYbVYs82qnyNhkunmfUnS4np9VNAf2bjZq/25Qkpm9Unu/QliFNLLSE0+ViVQ1NcS+jZlIC/XJCHrgJMTyjSt53cLTqhTW896fuevUqJsTxLwWlIsDSclve8WOX1uZhOGJ0rA/Yox89i7bRpjfPqTzfCkz3sgZ7EGurE6YWQhgSb/Y8oaph5smvC5ORFOr2f1mZKkmWa4VSbf2ygpL1gnCtqoQ94UavbcDfxStOVYjxuBKaHqNo3d7isXuq8HNmikr9jLCKJ1mNmoEofY5Ml6LObHZxkkDH+er+y50qOG4EoatwNXqZQs6gkkGsJIkhvcrFqz18JCLsFUgJvM7AHgR6q/qz1oBDEXuM7MHq43WreXchNO+hDgFsLwx44eMQSTohcDDwIfk4cMEQY/j2HikKv3gAHMA/4MfFR63GuyeS+Yj1YiKvkS1ZrWAwKJlUy/yt3LzWyLnnUTYa4wS/iRXkCAisr6VWb2Eg024NSN9bFkNLO7CT3tRXR20qadgpkDfM3M7tEz5u7eZ2Z3AN8mMHHtnCvsVB5gqnyuNLMNovj3mSTVFZg6T6sVFhYxPhg5U/iBdEtYVbHxh8A1Unz0+Fx8+7cIA5+HKneYqYjnhM7wjYTxgBJhY2/RSEiNzUmTKAS++fuERsTzSSZdzBAjyAl06Z2EAZddjO9enjBa5+4H6VlXEhpolRmGADGfW08YStnJfnY4ZU3c1AlTLucR2MShxEumW5u4dj1xvn+I0A09k3Hqe8I+wLj/wMw2632/kTCjsfsMMIBCz3on8AUlvfsdIN6nEcR+NGEw4SnChswN8qoYd0rTzOuzpAqIM/03Aefo3IAs9uDrPG+uEmqTDOFnEmplmqNefJYh4C7gXLX9m9rR1JQXx4MWNJ60BLiC0IrcPo0y6bSRNZrU/VcruY2t1Or+PCMpkwfkUWczPu7VN82QLw6mLpSxX6J1ZnGjb0uMIBWOKodBCecsLSAdIe80bKZJavT+OcA/gUvN7K5k1KrpMwpq9kueQmi9Lif079PJ5GoXvT9WO7kM/SoNCJUms2ll0vE87tvTw58AXAocK1QY7UKeEDmMTALZTWiJfyduPmWKp4PUIOARhLG508U17OpSruAJB7AAeAi4TGVghSnsbJ6KEUSojAOMS4QIHydMJUVjSOOz1+QgxSS8PH1/elZBIQ/olzCGlcyt0YbTPQo8IImH5y2rp4K7rwQ+S9hHWdbz5gkS7m++omgisfUamcXfxxSi5gHPqARcG/eLqAqoTsWLDkhACWQeRzhh5L2KT8OMTx1Zwi/QpAdZzftTQyhJGGXCfsZ7geuADQpX5WZi/xRQIZJLJaHgJ4C3KPncTmBX4/BGI0SsNhHaPCHnSolDzSVMff0aWG1mj9TqYapQ2grh9CWh4FjgA4R9DMuSRG20Bs7qHfiQokZUdno+0SDjtO9GwllAtwF/VYnXJ+EVbdpXWTvGXSIcYHUK8G5gKePbzYeTUtobIEEtHZ8l748jfQNypCdF2q1PlN8SY7cWCihLSxJ3PxR4s0iX4wiNqAWJAURrr81gy8m64pF0o4K/jYqBDwD3JyeVNX0UTQuNIUuNTaesrRAyHA+8UjxDljxrUfP8UfGl5P/lhJt5HPgL8Fvg3tjraPX+RGuDgPbQtImAFsoIXk3o1L1cNe18WXuEwSig7RLCM4TNMI8q2386xuZ2CONAjJ/xyaw4in+YUHG5EPFgAvW+qKaSirF+i6D+KeBfUv4T0dCT72r5EXjWZk+JZVm1ASW9QHCXxsJhYIf2SDYyMKfLhz3twxhotDZt/p3P+LBOrPN3ATsbHKFTbvfzWgfhc0K238wDJYJ1puEhkE3mD9ERikk4j3cS4bp9etm+KOueG/VKDIN61VG3nvn/D1J4VPHEJlsAAAAASUVORK5CYII=',w:17},
  {n:'DiDi',bg:'#FF7C41',img:'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAADkAAAAwCAYAAACrF9JNAAAGo0lEQVR42t2aSYgk5RaFvxsRmVnV3U6tIoo+xVacXTQ4oIKNiKgLN7oRN6ILdeNOcOtWwZ3gRjcKutW1qLhwHhbvQb/ngDg8VN7raru1xsyI66LOba9BZFZlDV3VJgRVmZXxx3/uPffc4S9DL3cv9WsBGDBi97xMF4CbWT3NzZUAWgK32wCe8MOGLSSAYaU9wABY3syi2wgw9rlgZj6NJ83MGne/A7hLQOtdBrLRfgpgEXgWOO7uth6wlQCWwCHgWmBFi7GLgBYCasBxYJAY6OuKyfTlITCfPt8tIKsEcmkjN2cFK2W13eZJa11T0+Bv/6pOkX02ujbErlPJk34yPek7EKuWhMeTbhRSWe/4vptZMy1I1809Xc1JBlmnamxBpV29lZ505c+zgc+Aw3rva+Qq2yQdrfWMAHvI3WflzVHHOqVSzbvAfLXOh1dacAF43cwO71hguveA54BLldddzMpUPhP4AfgCWKqmiIeRFnN3H8haJzs2G6CvguVYUt1+Yk0D/Ab8GnuvpoiJQlQJwNstQN7aeBi7AGaAvWk/RcsQlqjt1ZSK6kBtZrW7N9N0AltI15HCJn72WrrgajL6CjOvpqTKbsmrRdKJqgWyTrHKtCB3a3HgHeps4yoeOwWBrmvPVaLiIDXLPoaezU50Ju5eJEpmVd+bphgZcKmrAaxgdTTQiMehouOA9HTzjtBT+4y87WOMHmBHUZUVshLKO5668C7+7wFmd0hoYvN94DT9vjKBtr9rVPKXm+cmNMvxfkal3U7EcAzdzhDI4YTatUggixxzc6LiouLTWjeVuvHyHZgalEBPeflCGZuURugoBo6a2SJQ5vj7TiCqjkAm5aAD7r7PzFyWPRmvWqHVB65qzaa6vFgD34YzMsivgZ8Uc3XHAq5gvhi4cgco2wD7gYMTWBTF+u/Al9IbL+SRysyOyZt7JizSKB5uCKu5e7HVHnX3iL9IHwNR7zLgHx2xmCueEjgC/DfCrkhBXQCfplKpblkoRGoBuNHdD+j9YBvKvVIGLPWMofrHe1sNNGlKcKJLAr6UN+sMMrqK/8ib1RgqmlRtP3C/Fqm3gbZ1yoOlma0AdwLXR1roYFgpQVoEPsgThSgGIsHOqZv2NUqpJeAW4B5tYDsKBGN1wr/i7lcDD6YEbx0dUoxGDusKvVktBMT/KJfeA35JG29XFUVKwg+5+7VmtuzuZcRn+9pACddXHA7dfT/wiNhzjD8H4O1et5EX3273u0Wr++8B/xPQvt4PWyDD6yv6zuPuflCDpZ4+i16ubFVV44CV7l65e6V7CzNbcPeLgKeAS4Cj+lszpiLrA98An0cmMLOhmdUZZJnQv6XYNG22N6HVORd4zN3vTPGdrbweT4ZxSjNbMrNFd78BeBq4QgbtWis0IjTkVT3/L6ddlugahyqFaHI78ETycJdsh2Fm9PMd4A0NkaJjCDWcdLBr6XTtAqnoIQH/VetXY7SiBvYBbwIvA7NmttDZj4kqZYrBCngUuC1x3lMMZCkPupwO/Ax8AnwE/MvM5tcRh3uA84GbWT0jPUspIFJUV8jEdZpSxjP63sjMRmObznTmZ0mSnwRu0gTMWx5qUzcM0JMI/CDafwf8X2ss6e/7JCbnqYo6IHCj1PZ1nUF6Mm5Paz4P/DucNBFkAlokr14s2h7QwwvWPoke6XuzArMsz6zob2UStp4+b1JunBTLniqvOeAFDbyj6V8bZJLxkPIRcBHwuADTylXeUdAHnVf48+S618EET8JTJwPYhGa4ThPyl8zsPQ2cT4wg4wxkLZARC/lB5wMPA9doM3XaYNESpjoVy5GGRq3+NRuoSIl+ppWfLeVmV9zPAS8CH+v7wxw27X+BsXUm6KhlIzHflqjnE+hla5x1TKpdm5YBgt5fAa8A/0yKGx70DU+75NkZPbgC7gYe0JRgTiKz1WORnH6CLe8oFx7VfkapONgSkBGnbmYjd78cuE+yP6PziWbKImCSsAzSGOMI8JqZfax0U2ehasfgZkDm/FgmmT8oz14hb0ahPKnyaTrOLGKcUWmdoQrtt4APzWxek4FRuq9RIVFvGuQk4KlSuQ64VeOJc9R8h2eWdeUyLo9ZBvp8QUX498D7ArcQz9vo2cum+0CBjRRQaeB7GXC1SrTzWD0vnG01ukOBOq6E/pM89w3wo4wX6rw87T8NbilIAR0I4LIkfKTP+xoh7pW3eklUaoGcB46ke6KIaKKl2wzArQRZpXgtUszFUcOoi2qpjy0Tta1V1Nsk5VzP6w80WO5xsGP3RwAAAABJRU5ErkJggg==',w:14}
];

function _flyerGb(plan){
  if(typeof PLANS_DATA==='undefined') return null;
  for(let i=0;i<PLANS_DATA.length;i++) if(PLANS_DATA[i].name===plan) return PLANS_DATA[i].gb||null;
  return null;
}


function _flyerTituloV4(state){
  /* [v1.11.89] Diego pidió quitar el nombre del equipo de aquí: ya vive en la
     tarjeta de producto de abajo. Queda título + "Preparada para" si hay
     cliente capturado (v1.11.88). */
  let h='<div style="text-align:center;padding:18px 26px 4px">';
  h+='<div style="font-size:24px;font-weight:800;letter-spacing:-.03em;color:#1D1D1F">Tu <span style="color:#0091C2">cotizaci\u00f3n</span> personalizada</div>';
  const _nom=(state.cliente||'').trim().split(/\s+/).slice(0,2).join(' ').replace(/[<>&]/g,''); // [v1.72.14] hasta 2 nombres
  if(_nom){
    h+='<div style="font-size:12px;color:#86868B;margin-top:7px">Preparada para <span style="font-weight:700;color:#1D1D1F">'+_nom+'</span></div>';
  }
  h+='</div>';
  return h;
}

function _flyerProdCardV4(state){
  const dev=state.device;
  const img=(typeof IMG!=='undefined' && IMG[dev.id])
    ? '<img src="'+IMG[dev.id]+'" alt="" style="max-width:100%;max-height:100%;object-fit:contain">'
    : '<svg width="36" height="36" viewBox="0 0 24 24" fill="none" stroke="#8492A3" stroke-width="1.6" stroke-linecap="round"><rect x="6" y="2.5" width="12" height="19" rx="2.5"/><path d="M10 18.5h4"/></svg>';
  let h='<div style="margin:14px 26px 0;background:#fff;border:1px solid #ECECEC;border-radius:14px;padding:14px 20px;display:flex;align-items:center;gap:20px">';
  h+='<div style="width:78px;height:96px;border-radius:12px;background:#F5F5F7;display:flex;align-items:center;justify-content:center;flex-shrink:0;overflow:hidden">'+img+'</div>';
  h+='<div>';
  h+='<div style="font-size:10px;color:#86868B;text-transform:uppercase;letter-spacing:1.4px;font-weight:700">'+dev.brand+'</div>';
  h+='<div style="font-size:21px;font-weight:800;letter-spacing:-.03em;color:#1D1D1F">'+dev.name+'</div>';
  h+='<div style="font-size:13px;color:#86868B;margin-top:2px">'+dev.storage+'</div>';
  h+='<div style="font-size:12px;color:#515154;margin-top:8px">Precio de contado: <s style="font-size:15px;color:#86868B;text-decoration-color:#E24B4A">$'+_flyerFmx(Math.round(state.contado))+'</s></div>';
  h+='</div></div>';
  return h;
}

function _flyerRedes(){
  let h='<div style="margin:12px 26px 0;background:#fff;border:1px solid #ECECEC;border-radius:12px;padding:11px 14px;text-align:center">';
  h+='<div style="font-size:10px;color:#515154;font-weight:600;margin-bottom:8px">Elige tus 6 redes ilimitadas* entre:</div>';
  h+='<div style="display:flex;align-items:center;justify-content:center;gap:6px;flex-wrap:wrap">';
  FLYER_SOCIAL.forEach(function(s){
    h+='<span style="width:24px;height:24px;border-radius:6px;background:'+s.bg+';display:inline-flex;align-items:center;justify-content:center;overflow:hidden">';
    if(s.img){
      h+='<img src="'+s.img+'" alt="'+s.n+'" style="width:'+(s.w||16)+'px;height:auto;display:block">';
    } else {
      h+='<svg width="16" height="16" viewBox="0 0 24 24" fill="'+(s.fg||'#fff')+'"><path d="'+s.d+'"/></svg>';
    }
    h+='</span>';
  });
  h+='</div></div>';
  return h;
}

function _flyerBeneficiosStrip(){
  const ic={
    tel:'<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="#fff" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M22 16.9v3a2 2 0 0 1-2.2 2 19.8 19.8 0 0 1-8.6-3.1 19.5 19.5 0 0 1-6-6A19.8 19.8 0 0 1 2.1 4.2 2 2 0 0 1 4.1 2h3a2 2 0 0 1 2 1.7c.1 1 .4 2 .7 2.9a2 2 0 0 1-.5 2.1L8 10a16 16 0 0 0 6 6l1.3-1.3a2 2 0 0 1 2.1-.5c.9.3 1.9.6 2.9.7a2 2 0 0 1 1.7 2z"/></svg>',
    esc:'<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="#fff" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z"/><path d="M9 12l2 2 4-4"/></svg>',
    ine:'<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="#fff" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="2" y="5" width="20" height="14" rx="2"/><circle cx="8" cy="11" r="2"/><path d="M5.5 15.5c.6-1.1 1.5-1.6 2.5-1.6s1.9.5 2.5 1.6M14 9h5M14 12h5M14 15h3"/></svg>'
  };
  const items=[
    [ic.tel,'Minutos y SMS<br>ilimitados MEX\u00b7EUA\u00b7CAN'],
    [ic.esc,'Sin tarjeta<br>de cr\u00e9dito'],
    [ic.ine,'Solo necesitas<br>tu INE vigente']
  ];
  let h='<div style="margin:10px 26px 0;background:#fff;border:1px solid #ECECEC;border-radius:12px;padding:12px 14px;display:grid;grid-template-columns:repeat(3,1fr);gap:8px">';
  items.forEach(function(it){
    h+='<div style="display:flex;align-items:center;gap:8px">';
    h+='<span style="width:32px;height:32px;border-radius:50%;background:#0091C2;display:flex;align-items:center;justify-content:center;flex-shrink:0">'+it[0]+'</span>';
    h+='<span style="font-size:10px;color:#1D1D1F;line-height:1.3">'+it[1]+'</span>';
    h+='</div>';
  });
  h+='</div>';
  return h;
}

function buildFlyerMultiHTML(state){
  /* [v1.11.87] Layout v4 aprobado por Diego: título central, tarjeta de
     producto, tarjetas de plan con header de color (FLYER_PLAN_ACCENTS),
     GB por plan (PLANS_DATA.gb), banda con el pool de 15 redes, franja de
     beneficios, y pie con vigencia REAL del equipo. La mecánica de columnas
     es la misma de v1.11.79: cotizador + comparadas, cada una plan+plazo,
     se descarta cualquiera sin precio, tope de 3. */
  const pedidas=[{plan:state.plan, plazo:state.plazo}].concat(state.comparar||[]);
  const cols=[];
  pedidas.forEach(function(q){
    const plan=q.plan, plazo=q.plazo||state.plazo;
    if(cols.some(function(c){return c.plan===plan && String(c.plazo)===String(plazo);})) return;
    const c=cotCalcPlan(state, plan, plazo);
    if(c) cols.push(c);
  });
  if(typeof PLAN_ORDER !== 'undefined'){
    cols.sort(function(x,y){
      const d=PLAN_ORDER.indexOf(x.plan)-PLAN_ORDER.indexOf(y.plan);
      return d!==0 ? d : (x.plazo-y.plazo);
    });
  }
  if(cols.length<2) return buildFlyerHTML(state);

  let h='<div class="flyer-v3">';
  h+=_flyerHead();
  h+=_flyerTituloV4(state);
  h+=_flyerProdCardV4(state);

  h+='<div style="padding:14px 26px 0;display:grid;grid-template-columns:repeat('+(cols.length===2?'2':'3')+',minmax(0,1fr));gap:10px">';
  let hayGratis=false;
  cols.forEach(function(c){
    const accent=FLYER_PLAN_ACCENTS[c.plan]||'#185FA5';
    const gb=_flyerGb(c.plan);
    const ahorro=Math.max(0, Math.round(state.contado - c.promo));
    h+='<div style="border-radius:12px;overflow:hidden;border:1px solid #ECECEC;background:#fff">';
    h+='<div style="background:'+accent+';color:#fff;text-align:center;padding:9px 6px;font-size:13px;font-weight:700">AT&amp;T '+c.plan+'</div>';
    h+='<div style="text-align:center;padding:9px 8px 7px">';
    if(gb) h+='<div style="font-size:19px;font-weight:800;letter-spacing:-.02em;color:#1D1D1F">'+gb+' GB</div>';
    h+='<div style="font-size:9.5px;color:#515154;margin-top:1px">6 redes ilimitadas* a elegir</div>';
    h+='<div style="font-size:9px;color:#86868B;margin-top:2px">$'+_flyerFmx(c.renta)+' renta \u00b7 '+c.plazo+' meses</div>';
    h+='</div>';
    h+='<div style="margin:0 8px 10px;background:#FAFAF8;border:1px solid #F0F0F0;border-radius:10px;padding:9px 10px 11px">';
    if(c.promo===0){
      hayGratis=true;
      h+='<div style="font-size:10px;color:#86868B">De: <s>$'+_flyerFmx(Math.round(state.contado))+'</s></div>';
      h+='<div style="font-size:18px;font-weight:800;letter-spacing:-.02em;color:#16A34A;line-height:1.15;margin-top:3px">Sin costo\u2020</div>';
    } else {
      h+='<div style="font-size:10px;color:#86868B">De: <s>$'+_flyerFmx(Math.round(state.contado))+'</s> &nbsp;A:</div>';
      h+='<div style="font-size:20px;font-weight:800;letter-spacing:-.03em;color:#0091C2;line-height:1.15">$'+_flyerFmx(Math.round(c.promo))+'</div>';
      if(ahorro>0){
        h+='<div style="display:inline-block;background:#1D1D1F;color:#34D399;font-size:9.5px;font-weight:700;padding:3px 8px;border-radius:6px;margin-top:5px">Ahorras $'+_flyerFmx(ahorro)+'</div>';
      }
    }
    h+='<div style="border-top:1px solid #ECECEC;margin-top:8px;padding-top:6px;font-size:9.5px;color:#515154">Pago inicial<br><span style="font-size:12px;font-weight:700;color:#1D1D1F">desde $'+_flyerFmx(c.totalInicial)+'<span style="font-size:9px;color:#86868B;vertical-align:super">**</span></span></div>';
    h+='<div style="border-top:1px solid #ECECEC;margin-top:6px;padding-top:6px;font-size:9.5px;color:#515154">Al mes</div>';
    h+='<div style="font-size:19px;font-weight:800;letter-spacing:-.03em;color:#0091C2;line-height:1.15">$'+_flyerFmx(c.totalMensual)+'</div>';
    if(state.port){
      h+='<div style="font-size:9px;color:#1A8038;font-weight:600;margin-top:3px;line-height:1.3">Con portabilidad<br>$'+_flyerFmx(c.totalMensualPort)+'/mes los primeros 6 meses</div>';
    }
    h+='</div></div>';
  });
  h+='</div>';

  if(hayGratis){
    h+='<div style="margin:10px 26px 0;font-size:9px;color:#86868B;font-style:italic;line-height:1.5">\u2020 Equipo sin costo sujeto a permanencia. Cancelaci\u00f3n anticipada genera cobro del equipo.</div>';
  }

  h+=_flyerRedes();
  h+=_flyerBeneficiosStrip();
  h+=_flyerAccesorios();
  if(cols.some(function(c){return c.plan==='Titanio';})){
    h+=_flyerTitanio('Aplica solo al plan Titanio \u00b7 Sujeto a disponibilidad');
  }
  h+=_flyerFooter(null, true);
  h+='</div>';
  return h;
}

function buildFlyerHTML(state){
  const dev=state.device;
  const fmx=function(n){return n.toLocaleString('es-MX');};
  
  const engPay=state.engPct!==null?Math.round(state.promo*state.engPct/100):(state.engCustom||0);
  const rentasGarantia=state.rentas*state.planRenta;
  const depositoGarantia=state.deposito||0;
  const totalInicial=engPay+rentasGarantia+depositoGarantia;
  let planEffective=state.planRenta;
  const _portPct = portPctPlan(state.plan);
  if(state.port) planEffective=Math.round(state.planRenta*(1-_portPct));
  const seguroPrice=state.seguro?getSeguroPrice(state.contado):0;
  const controlPrice=state.control?50:0;
  const remanente=Math.max(0,state.promo-engPay);
  const equipoMensual=Math.round(remanente/state.plazo);
  const totalMensualBase = state.planRenta + equipoMensual + seguroPrice + controlPrice;
  const totalMensualWithPort = planEffective + equipoMensual + seguroPrice + controlPrice;
  const portSavings = state.port ? (totalMensualBase - totalMensualWithPort) : 0;
  const totalMensual = totalMensualBase;
  
  const desc=pctMostrar((1-state.promo/state.contado)*100);
  // [v1.72] Redondeado, igual que en la comparativa. Sin esto la cotizacion
  // mostraba "Ahorras $3,119.9" cuando el promo traia decimales.
  const ahorro=Math.round(state.contado-state.promo);
  
  // [v1.11.78] Colores, encabezado, saludo y producto salieron a piezas
  // compartidas (ver arriba). La cotización comparativa usa las MISMAS.
  const planAccent = FLYER_PLAN_ACCENTS[state.plan]||'#185FA5';
  
  let h='<div class="flyer-v3">';
  h+=_flyerHead();
  h+=_flyerGreet(state);
  // ── [v1.65] EQUIPO Y PRECIO, LADO A LADO ────────────────────────────
  // Antes el equipo iba centrado con su foto de 200x200 y el precio venia
  // debajo en otro bloque. Ahora comparten renglon: la foto gana presencia y el
  // precio queda a su altura, que es como se lee una cotizacion.
  // _flyerProducto() se conserva intacta por si vuelve a hacer falta.
  const _dev=state.device;
  const _img=IMG[_dev.id]
    ? '<img src="'+IMG[_dev.id]+'" alt="" style="max-width:100%;max-height:100%;object-fit:contain">'
    : '<div style="font-size:64px;line-height:1">\uD83D\uDCF1</div>';
  h+='<div style="display:flex;gap:18px;align-items:center;padding:10px 28px 6px">';
  // [v1.68] Ya NO hace falta ampliar: los archivos de img/ se regeneraron sin
  // el margen blanco, asi que el equipo llena su caja por si solo — aqui, en el
  // grid, en la ficha, en momento y en las flash. Un solo cambio en los
  // archivos en vez de un truco de CSS repetido en cada vista.
  h+='<div style="width:180px;height:200px;flex-shrink:0;display:flex;align-items:center;justify-content:center">'+_img+'</div>';
  h+='<div style="flex:1;min-width:0;text-align:left">';
  h+='<div style="font-size:10px;letter-spacing:.16em;color:#86868B;text-transform:uppercase;font-weight:600">'+_dev.brand+'</div>';
  h+='<div style="font-size:21px;font-weight:800;color:#0B1A2B;line-height:1.15;margin-top:4px;letter-spacing:-.01em">'+_dev.name+'</div>';
  h+='<div style="font-size:13px;color:#86868B;margin-top:2px">'+_dev.storage+'</div>';
  h+='<div style="height:1px;background:#E8EBEF;margin:13px 0"></div>';
  h+='<div style="font-size:10px;letter-spacing:.14em;color:#86868B;text-transform:uppercase;font-weight:600">Precio del equipo</div>';
  if(state.contado>state.promo && state.promo>0){
    h+='<div style="font-size:13px;color:#A0A8B5;text-decoration:line-through;margin-top:4px">$'+fmx(state.contado)+'</div>';
  }
  if(state.promo === 0){
    h+='<div style="font-size:22px;font-weight:800;color:#16A34A;margin-top:3px;line-height:1.15">Incluido en el plan*</div>';
    h+='<div style="font-size:10px;line-height:1.35;font-style:italic;color:#6B7A90;margin-top:5px">*Equipo sin costo sujeto a permanencia. Cancelación anticipada genera cobro del equipo.</div>';
  } else {
    h+='<div style="display:flex;align-items:center;gap:8px;margin-top:2px;flex-wrap:wrap">';
    h+='<span style="font-size:29px;font-weight:800;color:#0B1A2B;letter-spacing:-.02em">$'+fmx(Math.round(state.promo))+'</span>';
    if(desc>=10){
      h+='<span style="background:'+planAccent+';color:#fff;font-size:12px;font-weight:700;padding:3px 10px;border-radius:13px">\u2212'+desc+'%</span>';
    }
    h+='</div>';
    if(ahorro>0){
      h+='<div style="font-size:13px;color:#16A34A;font-weight:600;margin-top:4px">Ahorras $'+fmx(ahorro)+'</div>';
    }
  }
  h+='</div></div>';

  // ── [v1.65] LAS DOS CIFRAS QUE EL CLIENTE PREGUNTA PRIMERO ──────────
  // Pago inicial y total mensual, grandes y lado a lado. Conservan el detalle
  // que ya traian debajo: de que se compone el enganche y de que el mensual.
  h+='<div style="display:flex;gap:11px;padding:14px 28px 4px">';
  h+='<div style="flex:1;border:1px solid #E8EBEF;border-radius:12px;padding:13px">';
  h+='<div style="font-size:10px;letter-spacing:.1em;color:#86868B;text-transform:uppercase;font-weight:600">Pago inicial</div>';
  h+='<div style="font-size:23px;font-weight:800;color:#0B1A2B;margin-top:6px;letter-spacing:-.01em">$'+fmx(totalInicial)+'<span style="font-size:13px;color:#A0A8B5">*</span></div>';
  let detH='';
  if(engPay>0) detH+='$'+fmx(engPay)+' enganche';
  if(rentasGarantia>0){if(detH) detH+='<br>';detH+='+ $'+fmx(rentasGarantia)+' ('+state.rentas+' renta'+(state.rentas>1?'s':'')+' garantía)';}
  if(depositoGarantia>0){if(detH) detH+='<br>';detH+='+ $'+fmx(depositoGarantia)+' depósito de garantía';}
  if(!detH) detH='Sin pago inicial';
  h+='<div style="font-size:11px;color:#6B7A90;line-height:1.45;margin-top:3px">'+detH+'</div>';
  h+='</div>';
  h+='<div style="flex:1;border:1px solid #E8EBEF;border-radius:12px;padding:13px">';
  h+='<div style="font-size:10px;letter-spacing:.1em;color:#86868B;text-transform:uppercase;font-weight:600">Total mensual</div>';
  h+='<div style="font-size:23px;font-weight:800;color:#0B1A2B;margin-top:6px;letter-spacing:-.01em">$'+fmx(totalMensual)+'<span style="font-size:13px;color:#A0A8B5">/mes</span></div>';
  h+='<div style="font-size:11px;color:#6B7A90;line-height:1.45;margin-top:3px">Durante '+state.plazo+' meses</div>';
  h+='</div></div>';

  // ── [v1.65] TU PLAN Y FINANCIAMIENTO ────────────────────────────────
  // Sustituye tres bloques que antes iban por separado: la tarjeta de plan con
  // la renta suelta, el banner de portabilidad y el total destacado al final.
  // Ahora es un desglose renglon por renglon, que es como el cliente lo lee:
  // de que se compone lo que va a pagar cada mes.
  //
  // OJO CON LA PORTABILIDAD: el descuento dura SOLO 6 MESES. Por eso NO va como
  // un renglon mas que se reste del total —eso prometeria un precio permanente
  // que no existe—, sino como una linea aparte DEBAJO del total, diciendo lo
  // que paga los primeros 6 meses y lo que paga despues.
  const rowStyle='display:flex;justify-content:space-between;align-items:center;padding:9px 0;font-size:13px;border-top:1px solid #E8EBEF';
  h+='<div class="flyer-v3-fin" style="margin:14px 0 0">';
  h+='<div style="font-size:15px;font-weight:800;color:#0B1A2B;letter-spacing:-.01em;margin-bottom:8px">Tu plan y financiamiento</div>';
  h+='<div style="border:1px solid #E8EBEF;border-radius:12px;padding:2px 14px 6px;border-left:3px solid '+planAccent+'">';
  h+='<div style="display:flex;align-items:center;gap:9px;padding:11px 0 9px">';
  h+='<span style="font-size:16px;font-weight:800;color:#0B1A2B">Plan '+state.plan+'</span>';
  h+='<span style="background:#F1F4F8;color:#55637A;font-size:11px;padding:3px 9px;border-radius:11px">'+state.plazo+' meses</span>';
  h+='</div>';
  h+='<div style="'+rowStyle+'"><span style="color:#55637A">Renta del plan</span><span style="font-weight:700;color:#0B1A2B">$'+fmx(state.planRenta)+'</span></div>';
  if(equipoMensual>0){
    h+='<div style="'+rowStyle+'"><span style="color:#55637A">Equipo a '+state.plazo+' meses</span><span style="font-weight:700;color:#0B1A2B">$'+fmx(equipoMensual)+'</span></div>';
  }
  if(seguroPrice>0){
    h+='<div style="'+rowStyle+'"><span style="color:#55637A">Seguro</span><span style="font-weight:700;color:#0B1A2B">$'+fmx(seguroPrice)+'</span></div>';
  }
  if(controlPrice>0){
    h+='<div style="'+rowStyle+'"><span style="color:#55637A">Control</span><span style="font-weight:700;color:#0B1A2B">$'+fmx(controlPrice)+'</span></div>';
  }
  h+='<div style="display:flex;justify-content:space-between;align-items:center;padding:10px 0 9px;font-size:14px;border-top:2px solid '+planAccent+'">';
  h+='<span style="font-weight:800;color:#0B1A2B">Total mensual</span>';
  h+='<span style="font-weight:800;color:#0B1A2B">$'+fmx(totalMensual)+'</span></div>';
  if(state.port && portSavings>0){
    h+='<div style="display:flex;justify-content:space-between;align-items:flex-start;padding:9px 0 10px;font-size:13px;border-top:1px solid #E8EBEF">';
    h+='<span style="color:#16A34A;line-height:1.4">Con portabilidad<br><span style="font-size:11px;color:#6B7A90">primeros 6 meses, '+Math.round(portPctPlan(state.plan)*100)+'% en el plan</span></span>';
    h+='<span style="font-weight:800;color:#16A34A;white-space:nowrap">$'+fmx(totalMensualWithPort)+'</span></div>';
  }
  h+='</div></div>';

  h+=_flyerAccesorios();
  
  if(state.plan==='Titanio') h+=_flyerTitanio();
  
  h+=_flyerFooter();
  
  h+='</div>';
  return h;
}

async function generateFlyerImage(){
  _flyerModo='cot'; // [v1.73.0] la vista previa vuelve a ser del flyer de cotización
  // [v1.9.22] Lazy-load vendors.js si no está cargado
  try{
    await loadVendors();
  }catch(e){
    alert(e.message);
    return;
  }
  
  const savedState = JSON.parse(JSON.stringify(cotState));
  cotClose();
  await new Promise(function(r){setTimeout(r,200);});
  cotState = savedState;
  
  const previewLoading = document.getElementById('flyer-preview-loading');
  const previewContainer = document.getElementById('flyer-preview-container');
  const shareBtn = document.getElementById('flyer-share-btn');
  
  previewLoading.style.display='block';
  previewContainer.innerHTML='';
  shareBtn.disabled=true;
  document.getElementById('flyer-preview-overlay').classList.add('show');
  
  const renderEl = document.getElementById('cot-flyer-render');
  // [v1.9.25.2] Wrap buildFlyerHTML por si falla con un dato faltante
  try{
    /* [v1.11.78] Con planes comparados → flyer comparativo. Sin ellos → el de
       siempre. Ambos devuelven raíz .flyer-v3, así que html2canvas no cambia. */
    renderEl.innerHTML = (cotState.comparar && cotState.comparar.length)
      ? buildFlyerMultiHTML(cotState)
      : buildFlyerHTML(cotState);
  }catch(buildErr){
    console.error('[flyer] buildFlyerHTML falló:', buildErr);
    const previewLoading2 = document.getElementById('flyer-preview-loading');
    if(previewLoading2){
      previewLoading2.innerHTML = '<div style="color:var(--ios-red)">Error armando la cotización: '+(buildErr && buildErr.message ? buildErr.message : 'desconocido')+'</div>';
    }
    return;
  }
  
  const imgs = renderEl.querySelectorAll('img');
  await Promise.all(Array.from(imgs).map(function(img){
    if(img.complete) return Promise.resolve();
    return new Promise(function(res){
      img.onload = res; img.onerror = res;
      setTimeout(res, 2000);
    });
  }));
  
  try{
    // [v1.9.25.1] Buscar .flyer-v3 (nuevo); fallback a .flyer-v2 por compat
    const flyerEl = renderEl.querySelector('.flyer-v3') || renderEl.querySelector('.flyer-v2');
    if(!flyerEl){
      throw new Error('No se pudo construir la cotización (flyerEl null)');
    }
    const canvas = await html2canvas(flyerEl, {
      scale: 2,
      backgroundColor: '#FAFAF8',
      logging: false,
      useCORS: true,
      allowTaint: true,
      width: 540,
      windowWidth: 540
    });
    
    const previewImg = document.createElement('img');
    previewImg.src = canvas.toDataURL('image/png');
    previewImg.style.cssText = 'max-width:100%;border-radius:18px;box-shadow:0 10px 30px rgba(0,0,0,0.15)';
    previewContainer.appendChild(previewImg);
    previewLoading.style.display='none';
    
    canvas.toBlob(function(blob){
      lastGeneratedBlob = blob;
      shareBtn.disabled = false;
    }, 'image/png');
  }catch(e){
    // [v1.9.25.2] Mensaje robusto: nunca mostrar "undefined"
    console.error('[flyer] html2canvas falló:', e);
    let errMsg = 'desconocido';
    if(e){
      if(typeof e === 'string') errMsg = e;
      else if(e.message) errMsg = e.message;
      else if(e.toString) errMsg = e.toString();
    }
    previewLoading.innerHTML = '<div style="color:var(--ios-red)">Error generando imagen: '+errMsg+'</div>';
  }
}

function closeFlyerPreview(){
  document.getElementById('flyer-preview-overlay').classList.remove('show');
  _flyerModo='cot'; // [v1.73.0]
}

async function shareFlyerImage(){
  // [v1.73.0] La vista previa también sirve a la hoja de recomendación.
  if(_flyerModo==='reco') return recoCompartirHoja();
  if(_flyerModo==='servicio') return svCompartirImagen();   // [v1.73.33] cotización de servicio
  if(!lastGeneratedBlob){alert('Imagen no lista');return;}
  
  const fileName = 'cotizacion-primemx-' + Date.now() + '.png';
  const file = new File([lastGeneratedBlob], fileName, {type: 'image/png'});
  let _registradaImagen = false;   // [v1.73.34]
  
  // [v1.10.12 BUG FIX] Armar listener visibilitychange ANTES de navigator.share
  // para que se dispare cuando el asesor regrese de WhatsApp.
  const _hasCRM = (typeof hasCRMAccess === 'function') && hasCRMAccess();
  if(_hasCRM){
    scheduleModalOnReturn(buildCotizacionParaCliente());
  }
  
  if(navigator.canShare && navigator.canShare({files: [file]})){
    // [v1.10.15 BUG CRÍTICO] Registrar ANTES de navigator.share.
    // ANTES (v1.10.12): se registraba DESPUÉS del await navigator.share().
    // Pero al momento de ejecutarse, la PWA ya estaba en background (Android
    // abrió el selector + WhatsApp/Business). La promesa de Firestore quedaba
    // PAUSADA por el navegador → cotización NO se persistía → no impactaba en
    // dashboard.
    // AHORA: registrarCotizacion encola síncronamente en localStorage ANTES
    // de cualquier cambio de app. Si el asesor cancela el share, revertimos.
    // Es el mismo patrón que usamos en flujo de texto desde v1.10.3.
    // [v1.73.34] Se registra ESTE mismo payload: antes registrarCotizacion armaba otro
    // con id distinto y, si el asesor cancelaba, la reversión no encontraba nada.
    const payloadPreShare = buildCotizacionPayload('imagen');
    const cotizacionId = payloadPreShare ? payloadPreShare.id : null;
    // Encolar y disparar persistencia (async, en background)
    _registradaImagen = true;
    registrarCotizacion('imagen', {payload: payloadPreShare}).catch(function(e){
      console.warn('[registrarCotizacion imagen pre-share] error:', e);
    });
    
    const vig = _vigilarSalidaDeApp();   // [v1.73.41]
    try{
      await navigator.share({
        files: [file],
        title: 'Cotización Prime MX',
        text: 'Cotización para ' + (cotState.device.name || 'tu equipo')
      });
      vig.soltar();
      // Share exitoso → la cotización ya está encolada/persistiéndose, todo bien
      closeFlyerPreview();
      // El listener visibilitychange ya está armado; al regresar abrirá el modal
      return;
    }catch(e){
      // [v1.10.15] Usuario canceló el share → REVERTIR la cotización encolada
      // para no contar una cotización que el cliente nunca recibió.
      // [v1.73.41] Si salió a otra app, sí la envió: se queda contada y se cierra
      // la vista previa, igual que cuando el sistema avisa que se compartió.
      if(e.name === 'AbortError'){
        _decidirCancelacion(vig, function(compartio){
          if(compartio){
            if(document.getElementById('flyer-preview-overlay').classList.contains('show') && _flyerModo === 'cot') closeFlyerPreview();
            return;
          }
          if(cotizacionId){
            revertirCotizacionEncolada(cotizacionId);
          }
          if(_hasCRM) cancelScheduledModal();
        });
        return;
      }
      vig.soltar();
      // Cualquier otro error: cancelar modal pero la cotización SÍ se cuenta
      // (porque algo intermedio falló, no fue cancelación deliberada del asesor)
      if(_hasCRM) cancelScheduledModal();
    }
  }
  
  // Fallback: descargar (cuando navigator.share no está disponible o falló por algo no-AbortError)
  const url = URL.createObjectURL(lastGeneratedBlob);
  const a = document.createElement('a');
  a.href = url; a.download = fileName;
  document.body.appendChild(a); a.click();
  document.body.removeChild(a);
  setTimeout(function(){URL.revokeObjectURL(url);}, 1000);
  // [v1.10.15] En el fallback de descarga directa, registrar AHORA
  // (sin cambio de app, sin background, no hay problema con await async)
  // [v1.73.34] Si ya se registró antes del selector (y el share falló por otra cosa
  // que no fue cancelar), no se vuelve a registrar.
  if(!_registradaImagen) registrarCotizacion('imagen').catch(function(e){
    console.warn('[registrarCotizacion imagen download] error final:', e);
  });
  // En fallback NO hay cambio de app → visibilitychange no se va a disparar.
  // Abrimos el modal CRM directamente.
  cancelScheduledModal();
  alert('📥 Imagen descargada\n\nAdjúntala al WhatsApp del cliente.');
  closeFlyerPreview();
  if(_hasCRM){
    setTimeout(function(){
      try{ openSaveClientModal(buildCotizacionParaCliente()); }catch(e){ console.warn('[CRM] modal:', e); }
    }, 400);
  }
}

// [v1.10.15] Revertir una cotización encolada (cuando el asesor cancela el share).
// Saca el item de la cola local en localStorage e intenta también borrar el doc
// de Firestore si ya alcanzó a crearse (best-effort, sin bloquear).
// [v1.73.41] ¿CANCELÓ O SÍ COMPARTIÓ? En algunos Android el sistema le avisa al
// navegador "cancelado" (AbortError) aunque el asesor sí eligió WhatsApp y envió
// (visto en un Honor con "Honor Share": la ejecutiva envió la imagen, regresó y la
// vista previa seguía abierta y su "cotizaste hoy" en 0). Desde v1.73.34 ese aviso
// borraba la cotización. Ahora, si mientras el selector estaba abierto TechGuide
// pasó a segundo plano (se fue a WhatsApp u otra app), se toma como ENVIADA y se
// cuenta; solo se revierte cuando el selector se cerró sin salir de TechGuide.
// Se decide 2 s después del aviso porque puede llegar antes de que la app pase a
// segundo plano; con la app en segundo plano el reloj se detiene y se decide al
// regresar. Si el sistema cierra la app antes, la cotización queda contada.
const SHARE_DECISION_MS = 2000;
function _vigilarSalidaDeApp(){
  let salio = document.visibilityState === 'hidden';
  const f = function(){ if(document.visibilityState === 'hidden') salio = true; };
  document.addEventListener('visibilitychange', f);
  return {
    salio: function(){ return salio || document.visibilityState === 'hidden'; },
    soltar: function(){ document.removeEventListener('visibilitychange', f); }
  };
}
// Tras un AbortError: cb(true) si sí se compartió (salió de la app), cb(false) si canceló.
function _decidirCancelacion(vig, cb){
  setTimeout(function(){
    const compartio = vig.salio();
    vig.soltar();
    // [v1.73.43] Diagnóstico: cuántos "cancelado" avisa cada modelo de teléfono y
    // cuántos se descontaron (cancelados) o se dejaron contados (abortSalio).
    _diagConteo(compartio ? 'abortSalio' : 'cancelados', _plataformaDiag());
    try{ cb(compartio); }catch(e){ console.warn('[compartir] decisión:', e); }
  }, SHARE_DECISION_MS);
}
// [v1.73.43] "android_ALI-NX1", "ios", … El modelo sale de userAgentData (Chrome en
// Android); el texto del navegador ya no lo trae.
var _modeloDiag = '';
try{
  if(typeof navigator !== 'undefined' && navigator.userAgentData && navigator.userAgentData.getHighEntropyValues){
    navigator.userAgentData.getHighEntropyValues(['model']).then(function(v){ _modeloDiag = (v && v.model) || ''; }).catch(function(){});
  }
}catch(e){}
function _plataformaDiag(){
  const ua = String((typeof navigator !== 'undefined' && navigator.userAgent) || '');
  const so = /iPhone|iPad|iPod/.test(ua) ? 'ios' : (/Android/.test(ua) ? 'android' : 'otro');
  return _kResumen(so + (_modeloDiag ? '_' + _modeloDiag : '')).slice(0, 60);
}
// Suma 1 en /resumenes/errores_{hoy}.{campo}.{clave}. Sin red o con error, se ignora.
function _diagConteo(campo, clave){
  try{
    if(!firestoreDB || !firestoreFns) return;
    const hoy = _hoyISO();
    firestoreFns.setDoc(firestoreFns.doc(firestoreDB, 'resumenes', 'errores_' + hoy), {
      tipo: 'errores', fecha: hoy, [campo]: {[clave || 'sin-dato']: firestoreFns.increment(1)}
    }, {merge: true}).catch(function(){});
  }catch(e){}
}

function revertirCotizacionEncolada(cotizacionId){
  if(!cotizacionId) return;
  // [v1.73.37] Bajar también el "cotizaste hoy" del asesor (solo si esta cotización
  // lo subió hoy), para que su número sea el mismo que ven su gerente y su regional.
  if(_cotContadasHoy[cotizacionId]){
    if(_cotContadasHoy[cotizacionId] === _hoyISO()) decrementarCotizacionesHoy();
    delete _cotContadasHoy[cotizacionId];
    if(typeof refrescarContadoresHome === 'function') refrescarContadoresHome(true);
  }
  // 1) Sacar de la cola local
  try{
    const cola = getColaCotizaciones();
    const filtrada = cola.filter(function(it){ return it.id !== cotizacionId; });
    setColaCotizaciones(filtrada);
    console.log('[Cotización] revertida de cola local:', cotizacionId);
  }catch(e){ console.warn('[revertir] cola:', e); }
  
  // 2) Best-effort: quitarla de Firestore por si ya alcanzó a persistir.
  // [v1.73.34] En una sola transacción: resta TODOS los contadores que sumó (los
  // mismos de _resumenCambios, con -1: antes se quedaban portabilidad, seguro,
  // control, accesorios y la hora) y borra la cotización. Solo resta si ya estaba
  // contada. Con red lenta la escritura puede llegar tarde: si todavía no existe
  // se vuelve a revisar a los ~6 y ~20 segundos.
  const esperas = [1500, 4500, 14000];
  const intentar = function(i){
    setTimeout(async function(){
      try{
        if(typeof loadFirebase === 'function') await loadFirebase();
        if(typeof firestoreDB === 'undefined' || !firestoreDB) return;
        const docRef = firestoreFns.doc(firestoreDB, 'cotizaciones', cotizacionId);
        const hecho = await firestoreFns.runTransaction(firestoreDB, async function(tx){
          const snap = await tx.get(docRef);
          if(!snap.exists()) return false;
          const data = snap.data();
          if(data.fecha && data.contabilizada === true){
            tx.set(firestoreFns.doc(firestoreDB, 'resumenes', data.fecha), _resumenCambios(data, -1), {merge: true});
            // [v1.73.38] También del conteo del asesor, si sumó ahí.
            if(data.conteoAsesor === true && data.attuid){
              tx.set(firestoreFns.doc(firestoreDB, 'resumenes', _docConteoAsesor(data.attuid)), _conteoAsesorCambios(data, -1), {merge: true});
            }
          }
          tx.delete(docRef);
          return true;
        });
        if(!hecho){
          if(i + 1 < esperas.length) intentar(i + 1);
          return;
        }
        console.log('[Cotización] revertida en Firestore:', cotizacionId);
        // Invalidar cache de dashboard
        if(typeof dashCache !== 'undefined'){
          Object.keys(dashCache).forEach(function(k){ delete dashCache[k]; });
        }
      }catch(e){
        console.warn('[revertir] Firestore (best-effort, no crítico):', e.message);
      }
    }, esperas[i]);
  };
  intentar(0);
}

function cotSendImage(){
  // [v1.9.22] No chequeamos vendors aquí — generateFlyerImage hace loadVendors()
  if(!cotState || !cotState.device){
    alert('Sin datos. Vuelve a abrir cotización.');
    return;
  }
  if(!cotValidarTipo()) return; // [v1.10.25] tipo obligatorio
  generateFlyerImage().catch(function(err){
    alert('Error: ' + err.message);
  });
}

/* ═══ [v1.73.33] COTIZACIÓN DE SERVICIO · AT&T Lite ═════════════════════════
   "Escoge la plataforma" → Servicio. Solo planes AT&T Lite, solo pospago (con
   servicio no se renueva) y con equipo propio: sin enganche, depósito, seguro,
   PDF, comisión ni comparar planes. Vive en su propio modal (#sv-overlay) con
   la piel del de equipo, así el flujo de equipo no se toca.
   Cuenta como cualquier cotización (total, tienda, asesor, plan, hora,
   portabilidad, control y Pospago) más su contador `servicio`; no suma en
   equipos. Con equipo = total − servicio. */
// <sv-puro>
// Parrilla tal cual del manual "Nuevas activaciones AT&T Lite" (a partir del 07-may-2026).
// La renta con portabilidad es la de su tabla, no se calcula. `base` = AT&T Lite: trae
// Add on Control incluido y 3 redes; las promociones "a partir de AT&T Lite 1" no le aplican.
var LITE_PLANES = [
  { id: 'lite',  nombre: 'AT&T Lite',   corto: 'Lite',   renta: 299, gb: 4,   redes: 3, rentaPort: 270, portPct: 10, base: true },
  { id: 'lite1', nombre: 'AT&T Lite 1', corto: 'Lite 1', renta: 349, gb: 12,  redes: 6, rentaPort: 315, portPct: 10 },
  { id: 'lite2', nombre: 'AT&T Lite 2', corto: 'Lite 2', renta: 449, gb: 20,  redes: 6, rentaPort: 360, portPct: 20 },
  { id: 'lite3', nombre: 'AT&T Lite 3', corto: 'Lite 3', renta: 549, gb: 30,  redes: 6, rentaPort: 440, portPct: 20 },
  { id: 'lite4', nombre: 'AT&T Lite 4', corto: 'Lite 4', renta: 669, gb: 50,  redes: 6, rentaPort: 502, portPct: 25 },
  { id: 'lite5', nombre: 'AT&T Lite 5', corto: 'Lite 5', renta: 999, gb: 120, redes: 6, rentaPort: 750, portPct: 25 }
];
var LITE_CONTROL = 50;   // Add on Control al mes, de AT&T Lite 1 a AT&T Lite 5
// Vigencias de los promocionales (todos extendidos al 31-dic-2026). Al vencer se apagan
// solos: sin descuento por portabilidad, Control a $50 y TikTok fuera de la lista.
// Si AT&T los extiende, solo se cambia `hasta`.
var LITE_PROMOS = {
  portabilidad:       { desde: '2026-05-07', hasta: '2026-12-31' },  // 10/20/25% x 6 meses, equipo propio
  controlSinCosto:    { desde: '2026-09-02', hasta: '2026-12-31' },  // 12 meses, Lite 1 a 5, solo con portabilidad
  tiktok:             { desde: '2026-08-06', hasta: '2026-12-31' },  // red ilimitada a elegir, Lite 1 a 5
  sinCargoActivacion: { desde: '2025-09-08', hasta: '2026-12-31' }   // activaciones con portabilidad
};
// Apps del catálogo Lite. Messenger y Uber Eats no van aparte: cuentan dentro de Facebook y Uber.
var LITE_REDES = ['Facebook', 'WhatsApp', 'X', 'Instagram', 'Google Maps', 'Uber', 'Telegram', 'Pinterest', 'LinkedIn', 'Snapchat', 'Waze', 'Rappi', 'DiDi'];
var SV_MESES = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic'];
function svVigente(p, hoy){ return !!p && hoy >= p.desde && hoy <= p.hasta; }
function svPlan(id){
  for(var i = 0; i < LITE_PLANES.length; i++){ if(LITE_PLANES[i].id === id) return LITE_PLANES[i]; }
  return null;
}
function svFechaCorta(iso){
  var p = String(iso || '').split('-');
  return p.length === 3 ? parseInt(p[2], 10) + ' ' + SV_MESES[parseInt(p[1], 10) - 1] + ' ' + p[0] : '';
}
// st = {plan, port, control, rentas}; hoy = 'AAAA-MM-DD' (fecha local). Todo lo que pintan el
// modal, el texto y la imagen, con las vigencias ya aplicadas. null mientras no haya plan.
function svCalcular(st, hoy){
  var pl = svPlan(st && st.plan);
  if(!pl) return null;
  var portDisp = svVigente(LITE_PROMOS.portabilidad, hoy);
  var port = !!st.port && portDisp;
  var incl = !!pl.base;
  var ctlPromo = !incl && svVigente(LITE_PROMOS.controlSinCosto, hoy);
  var ctlGratis = ctlPromo && port && !!st.control;
  var ctlCargo = (!incl && st.control && !ctlGratis) ? LITE_CONTROL : 0;
  var rentas = Math.max(0, Math.min(3, parseInt(st.rentas, 10) || 0));
  var tiktok = !incl && svVigente(LITE_PROMOS.tiktok, hoy);
  var vig = [];
  if(port) vig.push(LITE_PROMOS.portabilidad.hasta);
  if(ctlGratis) vig.push(LITE_PROMOS.controlSinCosto.hasta);
  if(tiktok) vig.push(LITE_PROMOS.tiktok.hasta);
  vig.sort();
  return {
    plan: pl, portDisponible: portDisp, port: port, portPct: pl.portPct,
    descuento: port ? pl.renta - pl.rentaPort : 0,
    controlIncluido: incl, control: incl || !!st.control, controlGratis: ctlGratis, controlCargo: ctlCargo,
    controlDesc: incl ? 'Incluido' : ((ctlPromo && port) ? 'Sin costo 12 meses' : '$' + LITE_CONTROL + '/mes'),
    controlPromo: ctlPromo,
    rentas: rentas, inicial: rentas * pl.renta,
    mensual: (port ? pl.rentaPort : pl.renta) + ctlCargo,   // lo que paga hoy (con portabilidad, los 6 meses)
    fija: pl.renta + ctlCargo,                              // sin descuento (después de los 6 meses)
    tiktok: tiktok,
    redes: LITE_REDES.concat(tiktok ? ['TikTok'] : []),
    sinCargoActivacion: port && svVigente(LITE_PROMOS.sinCargoActivacion, hoy),
    vigencia: vig.length ? vig[0] : null
  };
}
// Registro para /cotizaciones y /resumenes. Sin campos de equipo: persistirCotizacion
// y la reversión reconocen tipoCotizacion SERVICIO y no tocan los contadores de equipos.
function svArmarPayload(c, asesor, canal, ahora, rnd){
  if(!c || !asesor || !asesor.attuid) return null;
  var p2 = function(n){ return String(n).padStart(2, '0'); };
  return {
    id: [asesor.attuid, 'SERVICIO', c.plan.id, ahora.getTime(), rnd].join('_'),
    canal: canal,
    timestamp: ahora.toISOString(),
    fecha: ahora.getFullYear() + '-' + p2(ahora.getMonth() + 1) + '-' + p2(ahora.getDate()),
    horaLocal: ahora.getHours(),
    attuid: asesor.attuid,
    nombre: asesor.name || '',
    tienda: asesor.tienda || asesor.sucursal || '',
    region: asesor.region || '',
    rol: asesor.rol || 'asesor',
    tipoCotizacion: 'SERVICIO',
    plan: c.plan.nombre,
    planRenta: c.plan.renta,
    mensualidad: c.mensual,
    rentasGarantia: c.rentas,
    pagoInicial: c.inicial,
    conPortabilidad: c.port,
    conSeguro: false,
    conControl: c.control && !c.controlIncluido,   // en AT&T Lite viene en el plan, no se vende aparte
    conAccesorios: false,
    numAccesorios: 0,
    tipoOperacion: 'POSPAGO'
  };
}
// Mensaje de WhatsApp. Mismo tono y cierre que el de equipo.
function svTexto(c, cliente, perfil){
  var fmx = function(n){ return Number(n).toLocaleString('es-MX'); };
  var nom = String(cliente || '').trim().split(/\s+/).slice(0, 2).join(' ');
  var ases = String((perfil && perfil.name) || '').split(/\s+/)[0] || 'su asesor';
  var m = (nom ? '¡Hola ' + nom + '! 👋\n' : '¡Hola! 👋\n');
  m += 'Soy ' + ases + ' de AT&T. Le comparto su cotización personalizada:\n\n';
  m += '📶 *Plan ' + c.plan.nombre + '*\n';
  m += '• ' + c.plan.gb + ' GB de navegación libre\n';
  m += '• ' + c.plan.redes + ' redes sociales ilimitadas a elegir' + (c.tiktok ? ' (TikTok incluido)' : '') + '\n';
  m += '• Minutos y SMS ilimitados en México, Estados Unidos y Canadá\n';
  m += '• Sin plazos forzosos\n';
  if(c.port) m += '🔄 Con portabilidad: ' + c.portPct + '% de descuento en la renta x 6 meses\n';
  if(c.controlIncluido) m += '🔒 Control de datos incluido\n';
  else if(c.controlGratis) m += '🔒 Control de datos sin costo por 12 meses\n';
  else if(c.controlCargo) m += '🔒 Control de datos: $' + fmx(c.controlCargo) + '/mes\n';
  m += '🎁 1 GB extra por 7 días al activar' + (c.sinCargoActivacion ? ' y sin cargo por activación' : '') + '\n\n';
  m += '💵 *Pago inicial: $' + fmx(c.inicial) + '*\n';
  if(c.rentas > 0) m += '• ' + c.rentas + ' renta' + (c.rentas > 1 ? 's' : '') + ' en garantía\n';
  m += '📅 *Mensualidad: $' + fmx(c.mensual) + '*\n';
  if(c.port) m += '_(Después de 6 meses: $' + fmx(c.fija) + '/mes)_\n';
  m += '\n✅ Mi recomendación: avancemos hoy. ' + (c.port ? 'Su número se conserva y yo' : 'Yo') + ' me encargo de todo el proceso.\n\n';
  if(perfil && perfil.name){
    m += '*Atendido por:*\n👤 ' + perfil.name + '\n';
    if(perfil.phone) m += '📞 ' + perfil.phone + '\n';
    if(perfil.sucursal) m += '🏢 ' + perfil.sucursal + '\n';
    m += '\n';
  }
  m += '*Cotización generada por Prime MX*';
  return m;
}
// </sv-puro>

var svState = { plan: null, port: false, control: false, rentas: 0, cliente: '' };
var _svUltima = null;       // lo que lleva la imagen generada (para registrarla al compartir)
var _svGenerando = false;
const SV_PIN = { n: 'Google Maps', bg: '#FFFFFF', fg: '#EA4335', d: 'M12 2C8.13 2 5 5.13 5 9c0 5.25 7 13 7 13s7-7.75 7-13c0-3.87-3.13-7-7-7zm0 9.5a2.5 2.5 0 1 1 0-5 2.5 2.5 0 0 1 0 5z' };

function svCalcHoy(){ return svCalcular(svState, _hoyISO()); }
function svAbrir(){
  svState = { plan: null, port: false, control: false, rentas: 0, cliente: '' };
  const inp = document.getElementById('sv-cliente');
  if(inp) inp.value = '';
  svRender();
  document.getElementById('sv-overlay').classList.add('show');
}
function svCerrar(){
  const ov = document.getElementById('sv-overlay');
  if(ov) ov.classList.remove('show');
}
function svClienteOnInput(ev){ svState.cliente = (ev && ev.target ? ev.target.value : '').trim(); }
function svElegirPlan(id){
  svState.plan = id;
  const c = svCalcHoy();
  if(c && c.controlPromo && svState.port) svState.control = true;   // con portabilidad, Control sin costo
  svRender();
}
function svTogglePort(){
  const c0 = svCalcHoy();
  if(!c0 || !c0.portDisponible) return;
  svState.port = !svState.port;
  const c = svCalcHoy();
  if(c && c.controlPromo) svState.control = svState.port;   // el Control sin costo va con la portabilidad
  svRender();
}
function svToggleControl(){
  const c = svCalcHoy();
  if(!c || c.controlIncluido) return;   // en AT&T Lite viene incluido
  svState.control = !svState.control;
  svRender();
}
function svSetRentas(n){ svState.rentas = n; svRender(); }

function svRender(){
  const c = svCalcHoy();
  const fmx = function(n){ return n.toLocaleString('es-MX'); };
  const grid = document.getElementById('sv-planes');
  if(!grid) return;
  grid.innerHTML = LITE_PLANES.map(function(p){
    const on = p.id === svState.plan;
    return '<button type="button" class="sv-pl' + (on ? ' on' : '') + '" aria-pressed="' + on + '" onclick="svElegirPlan(\'' + p.id + '\')">'
      + '<span>' + p.corto + '</span><b>' + p.gb + ' GB</b><small>$' + fmx(p.renta) + '</small></button>';
  }).join('');
  ['sv-pago', 'sv-servicios', 'sv-resumen'].forEach(function(id){
    const el = document.getElementById(id);
    if(el) el.hidden = !c;
  });
  document.querySelectorAll('#sv-overlay .ct-acciones .cot-btn').forEach(function(b){ b.disabled = !c; });
  if(!c) return;
  document.querySelectorAll('#sv-rentas .cot-pill').forEach(function(b){
    const on = Number(b.getAttribute('data-n')) === c.rentas;
    b.classList.toggle('on', on);
    b.setAttribute('aria-pressed', String(on));
  });
  const port = document.getElementById('sv-port');
  port.hidden = !c.portDisponible;
  port.classList.toggle('on', c.port);
  port.setAttribute('aria-pressed', String(c.port));
  document.getElementById('sv-port-desc').textContent = c.portPct + '% x 6 meses';
  const ctl = document.getElementById('sv-control');
  ctl.classList.toggle('on', c.control);
  ctl.classList.toggle('fijo', c.controlIncluido);
  ctl.setAttribute('aria-pressed', String(c.control));
  document.getElementById('sv-control-desc').textContent = c.controlDesc;

  let r = '<div class="ct-totales"><div class="ct-total"><span>Pago inicial</span><b>$' + fmx(c.inicial) + '</b></div>'
    + '<div class="ct-total"><span>Mensualidad total</span><b>$' + fmx(c.mensual) + '</b></div></div><div class="ct-desglose">';
  if(c.rentas > 0) r += '<div class="cot-resumen-row"><span class="cot-resumen-label">' + c.rentas + ' renta' + (c.rentas > 1 ? 's' : '') + ' en garantía</span><span class="cot-resumen-val">$' + fmx(c.inicial) + '</span></div>';
  r += '<div class="cot-resumen-row' + (c.rentas > 0 ? ' ct-sep' : '') + '"><span class="cot-resumen-label">Renta ' + c.plan.nombre + '</span><span class="cot-resumen-val">$' + fmx(c.plan.renta) + '</span></div>';
  if(c.port) r += '<div class="cot-resumen-row discount"><span class="cot-resumen-label">Descuento portabilidad (-' + c.portPct + '%)</span><span class="cot-resumen-val">-$' + fmx(c.descuento) + '</span></div>';
  if(c.controlIncluido) r += '<div class="cot-resumen-row"><span class="cot-resumen-label">Control de datos</span><span class="cot-resumen-val">Incluido</span></div>';
  else if(c.controlGratis) r += '<div class="cot-resumen-row discount"><span class="cot-resumen-label">Control de datos (12 meses)</span><span class="cot-resumen-val">Sin costo</span></div>';
  else if(c.controlCargo) r += '<div class="cot-resumen-row"><span class="cot-resumen-label">Control de datos</span><span class="cot-resumen-val">+$' + fmx(c.controlCargo) + '</span></div>';
  r += '<div class="sv-incluye"><span><b>' + c.plan.gb + ' GB</b> · ' + c.plan.redes + ' redes sociales ilimitadas' + (c.tiktok ? ' · TikTok disponible' : '') + '</span>'
    + '<span>Minutos y SMS ilimitados MEX·EUA·CAN</span>'
    + '<span>1 GB extra por 7 días al activar' + (c.sinCargoActivacion ? ' · sin cargo por activación' : '') + '</span></div>';
  r += '</div>';
  if(c.port) r += '<div class="ct-port-nota">Descuento por 6 meses, después: $' + fmx(c.fija) + '/mes</div>';
  if(c.vigencia) r += '<div class="sv-vig">Promociones vigentes al ' + svFechaCorta(c.vigencia) + '</div>';
  document.getElementById('sv-resumen').innerHTML = r;
}

function svPayload(canal, c){
  const rnd = Math.random().toString(16).slice(2, 8);
  return svArmarPayload(c, asesorData, canal, new Date(), rnd);
}
function svClave(c){ return 'SV|' + (c && c.plan ? c.plan.id : ''); }
function svPerfil(){
  return (typeof getPerfilEfectivo === 'function') ? getPerfilEfectivo() : {
    name: (asesorData ? asesorData.name : ''), phone: (asesorData ? asesorData.phone : ''), sucursal: (asesorData ? asesorData.sucursal : '')
  };
}

// Texto por WhatsApp: igual que el de equipo, se espera a que la cotización quede
// registrada (o 6 s) antes de abrir el selector de compartir.
function svEnviarTexto(){
  const c = svCalcHoy();
  if(!c) return;
  const msg = svTexto(c, svState.cliente, svPerfil());
  const payload = svPayload('texto', c);
  const btn = document.querySelector('#sv-overlay button[onclick="svEnviarTexto()"]');
  let html0 = null;
  if(btn){
    html0 = btn.innerHTML;
    btn.innerHTML = '<span class="ct-spin" role="img" aria-label="Enviando"></span>';
    btn.style.pointerEvents = 'none';
  }
  const reg = registrarCotizacion('texto', { payload: payload, clave: svClave(c) }).catch(function(e){
    console.warn('[servicio texto] registro:', e);
    return false;
  });
  const tope = new Promise(function(res){ setTimeout(function(){ res('timeout'); }, 6000); });
  Promise.race([reg, tope]).then(function(){
    if(btn && html0 !== null){ btn.innerHTML = html0; btn.style.pointerEvents = ''; }
    enviarCotizacionTexto(msg, payload ? payload.id : null, false);
    svCerrar();
  });
}

// Imagen para el cliente: mismas piezas que la de equipo (cabecera, saludo y pie).
function svFlyerHTML(c, cliente){
  const fmx = function(n){ return n.toLocaleString('es-MX'); };
  const ACC = '#E8336F';
  const fila = 'display:flex;justify-content:space-between;align-items:center;padding:9px 0;font-size:13px;border-top:1px solid #E8EBEF';
  let h = '<div class="flyer-v3">' + _flyerHead() + _flyerGreet({ cliente: cliente });
  h += '<div style="margin:6px 26px 0;border-radius:16px;padding:18px 20px;background:linear-gradient(135deg,#EE4A9B 0%,#E2353F 100%);color:#FFFFFF;display:flex;align-items:center;justify-content:space-between;gap:12px">';
  h += '<div style="min-width:0"><div style="font-size:11px;letter-spacing:.16em;text-transform:uppercase;opacity:.9;font-weight:700">Plan</div><div style="font-size:28px;font-weight:900;letter-spacing:-.02em;line-height:1.05">' + c.plan.nombre + '</div></div>';
  h += '<div style="text-align:right;flex-shrink:0"><div style="font-size:40px;font-weight:900;letter-spacing:-.03em;line-height:1">' + c.plan.gb + '<span style="font-size:18px"> GB</span></div><div style="font-size:12px;opacity:.9;margin-top:3px">navegación libre</div></div></div>';
  h += '<div style="display:flex;gap:11px;padding:14px 26px 4px">';
  h += '<div style="flex:1;border:1px solid #E8EBEF;border-radius:12px;padding:13px"><div style="font-size:10px;letter-spacing:.1em;color:#86868B;text-transform:uppercase;font-weight:600">Pago inicial</div>';
  h += '<div style="font-size:23px;font-weight:800;color:#0B1A2B;margin-top:6px;letter-spacing:-.01em">$' + fmx(c.inicial) + '<span style="font-size:13px;color:#A0A8B5">**</span></div>';
  if(c.rentas > 0) h += '<div style="font-size:11px;color:#6B7A90;margin-top:3px">' + c.rentas + ' renta' + (c.rentas > 1 ? 's' : '') + ' en garantía</div>';
  h += '</div>';
  h += '<div style="flex:1;border:1px solid #E8EBEF;border-radius:12px;padding:13px"><div style="font-size:10px;letter-spacing:.1em;color:#86868B;text-transform:uppercase;font-weight:600">Total mensual</div>';
  h += '<div style="font-size:23px;font-weight:800;color:#0B1A2B;margin-top:6px;letter-spacing:-.01em">$' + fmx(c.fija) + '<span style="font-size:13px;color:#A0A8B5">/mes</span></div>';
  if(c.port) h += '<div style="font-size:11px;color:#16A34A;font-weight:700;margin-top:3px">$' + fmx(c.mensual) + ' los primeros 6 meses</div>';
  h += '</div></div>';
  h += '<div style="margin:14px 26px 0"><div style="font-size:15px;font-weight:800;color:#0B1A2B;letter-spacing:-.01em;margin-bottom:8px">Detalle del plan</div>';
  h += '<div style="border:1px solid #E8EBEF;border-radius:12px;padding:2px 14px 6px;border-left:3px solid ' + ACC + '">';
  h += '<div style="' + fila + ';border-top:0"><span style="color:#55637A">Renta ' + c.plan.nombre + '</span><span style="font-weight:700;color:#0B1A2B">$' + fmx(c.plan.renta) + '</span></div>';
  if(c.controlIncluido) h += '<div style="' + fila + '"><span style="color:#55637A">Control de datos</span><span style="font-weight:700;color:#0B1A2B">Incluido</span></div>';
  else if(c.controlGratis) h += '<div style="' + fila + '"><span style="color:#55637A;line-height:1.4">Control de datos<br><span style="font-size:11px;color:#6B7A90">12 meses</span></span><span style="font-weight:700;color:#16A34A">Sin costo</span></div>';
  else if(c.controlCargo) h += '<div style="' + fila + '"><span style="color:#55637A">Control de datos</span><span style="font-weight:700;color:#0B1A2B">$' + fmx(c.controlCargo) + '</span></div>';
  h += '<div style="display:flex;justify-content:space-between;align-items:center;padding:10px 0 9px;font-size:14px;border-top:2px solid ' + ACC + '"><span style="font-weight:800;color:#0B1A2B">Total mensual</span><span style="font-weight:800;color:#0B1A2B">$' + fmx(c.fija) + '</span></div>';
  if(c.port) h += '<div style="display:flex;justify-content:space-between;align-items:flex-start;padding:9px 0 10px;font-size:13px;border-top:1px solid #E8EBEF"><span style="color:#16A34A;line-height:1.4">Con portabilidad<br><span style="font-size:11px;color:#6B7A90">primeros 6 meses, ' + c.portPct + '% en la renta</span></span><span style="font-weight:800;color:#16A34A;white-space:nowrap">$' + fmx(c.mensual) + '</span></div>';
  h += '</div></div>';
  const iconos = c.redes.map(function(n){ return n === 'Google Maps' ? SV_PIN : FLYER_SOCIAL.find(function(s){ return s.n === n; }); }).filter(Boolean);
  h += '<div style="margin:12px 26px 0;background:#FFFFFF;border:1px solid #ECECEC;border-radius:12px;padding:11px 14px;text-align:center">';
  h += '<div style="font-size:10px;color:#515154;font-weight:600;margin-bottom:8px">' + c.plan.redes + ' redes sociales ilimitadas* a elegir entre:</div>';
  h += '<div style="display:flex;align-items:center;justify-content:center;gap:6px;flex-wrap:wrap">';
  iconos.forEach(function(s){
    h += '<span style="width:24px;height:24px;border-radius:6px;background:' + s.bg + ';' + (s.bg === '#FFFFFF' ? 'box-shadow:inset 0 0 0 1px #E3E6EA;' : '') + 'display:inline-flex;align-items:center;justify-content:center;overflow:hidden">';
    h += s.img ? '<img src="' + s.img + '" alt="' + s.n + '" style="width:' + (s.w || 16) + 'px;height:auto;display:block">'
      : '<svg width="16" height="16" viewBox="0 0 24 24" fill="' + (s.fg || '#fff') + '"><path d="' + s.d + '"/></svg>';
    h += '</span>';
  });
  h += '</div></div>';
  const ic = {
    tel: '<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="#fff" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M22 16.9v3a2 2 0 0 1-2.2 2 19.8 19.8 0 0 1-8.6-3.1 19.5 19.5 0 0 1-6-6A19.8 19.8 0 0 1 2.1 4.2 2 2 0 0 1 4.1 2h3a2 2 0 0 1 2 1.7c.1 1 .4 2 .7 2.9a2 2 0 0 1-.5 2.1L8 10a16 16 0 0 0 6 6l1.3-1.3a2 2 0 0 1 2.1-.5c.9.3 1.9.6 2.9.7a2 2 0 0 1 1.7 2z"/></svg>',
    lib: '<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="#fff" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="11" width="18" height="11" rx="2"/><path d="M7 11V7a5 5 0 0 1 9.9-1"/></svg>',
    gb: '<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="#fff" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M20 12v10H4V12M2 7h20v5H2zM12 22V7M12 7H7.5a2.5 2.5 0 0 1 0-5C11 2 12 7 12 7zM12 7h4.5a2.5 2.5 0 0 0 0-5C13 2 12 7 12 7z"/></svg>'
  };
  const items = [[ic.tel, 'Minutos y SMS<br>ilimitados MEX·EUA·CAN'], [ic.lib, 'Sin plazos<br>forzosos'], [ic.gb, '1 GB extra por<br>7 días al activar']];
  h += '<div style="margin:10px 26px 0;background:#FFFFFF;border:1px solid #ECECEC;border-radius:12px;padding:12px 14px;display:grid;grid-template-columns:repeat(3,1fr);gap:8px">';
  items.forEach(function(it){
    h += '<div style="display:flex;align-items:center;gap:8px"><span style="width:32px;height:32px;border-radius:50%;background:#0091C2;display:flex;align-items:center;justify-content:center;flex-shrink:0">' + it[0] + '</span>'
      + '<span style="font-size:10px;color:#1D1D1F;line-height:1.3">' + it[1] + '</span></div>';
  });
  h += '</div>';
  h += _flyerFooter('', true) + '</div>';
  return h;
}

async function svEnviarImagen(){
  if(_svGenerando) return;   // doble toque: una sola imagen
  const c = svCalcHoy();
  if(!c) return;
  _svGenerando = true;
  try{
    try{ await loadVendors(); }catch(e){ alert(e.message); return; }
    _svUltima = { c: c, cliente: svState.cliente };
    _flyerModo = 'servicio';
    svCerrar();
    const cargando = document.getElementById('flyer-preview-loading');
    const cont = document.getElementById('flyer-preview-container');
    const btn = document.getElementById('flyer-share-btn');
    cargando.innerHTML = '<div>Generando imagen...</div>';
    cargando.style.display = 'block';
    cont.innerHTML = '';
    btn.disabled = true;
    lastGeneratedBlob = null;
    document.getElementById('flyer-preview-overlay').classList.add('show');
    const render = document.getElementById('cot-flyer-render');
    render.innerHTML = svFlyerHTML(c, svState.cliente);
    await Promise.all(Array.from(render.querySelectorAll('img')).map(function(img){
      if(img.complete) return Promise.resolve();
      return new Promise(function(res){ img.onload = res; img.onerror = res; setTimeout(res, 2000); });
    }));
    const canvas = await html2canvas(render.querySelector('.flyer-v3'), { scale: 2, backgroundColor: '#FAFAF8', logging: false, useCORS: true, allowTaint: true, width: 540, windowWidth: 540 });
    const vista = document.createElement('img');
    vista.src = canvas.toDataURL('image/png');
    vista.style.cssText = 'max-width:100%;border-radius:18px;box-shadow:0 10px 30px rgba(0,0,0,0.15)';
    cont.appendChild(vista);
    cargando.style.display = 'none';
    canvas.toBlob(function(blob){ lastGeneratedBlob = blob; btn.disabled = false; }, 'image/png');
  }catch(e){
    console.error('[servicio] imagen:', e);
    const c2 = document.getElementById('flyer-preview-loading');
    if(c2) c2.innerHTML = '<div style="color:var(--ios-red)">Error generando imagen: ' + ((e && e.message) || 'desconocido') + '</div>';
  }finally{
    _svGenerando = false;
  }
}

// Compartir la imagen de servicio (shareFlyerImage la manda aquí). Se registra antes
// del selector de compartir; si el asesor cancela, se revierte con el MISMO id.
async function svCompartirImagen(){
  if(!lastGeneratedBlob || !_svUltima){ alert('Imagen no lista'); return; }
  const c = _svUltima.c;
  const nombre = 'cotizacion-servicio-primemx-' + Date.now() + '.png';
  const file = new File([lastGeneratedBlob], nombre, { type: 'image/png' });
  const payload = svPayload('imagen', c);
  const opc = { payload: payload, clave: svClave(c) };
  let registrada = false;
  if(navigator.canShare && navigator.canShare({ files: [file] })){
    registrada = true;
    registrarCotizacion('imagen', opc).catch(function(e){ console.warn('[servicio imagen] registro:', e); });
    const vig = _vigilarSalidaDeApp();   // [v1.73.41]
    try{
      await navigator.share({ files: [file], title: 'Cotización Prime MX', text: 'Cotización ' + c.plan.nombre });
      vig.soltar();
      closeFlyerPreview();
      return;
    }catch(e){
      if(e && e.name === 'AbortError'){
        // [v1.73.41] Si salió a otra app, sí la envió (ver _vigilarSalidaDeApp).
        _decidirCancelacion(vig, function(compartio){
          if(compartio){
            if(document.getElementById('flyer-preview-overlay').classList.contains('show') && _flyerModo === 'servicio') closeFlyerPreview();
            return;
          }
          if(payload) revertirCotizacionEncolada(payload.id);
        });
        return;
      }
      vig.soltar();
    }
  }
  // Sin share del sistema (escritorio) o falló: se descarga.
  const url = URL.createObjectURL(lastGeneratedBlob);
  const a = document.createElement('a');
  a.href = url; a.download = nombre;
  document.body.appendChild(a); a.click(); document.body.removeChild(a);
  setTimeout(function(){ URL.revokeObjectURL(url); }, 1000);
  if(!registrada) registrarCotizacion('imagen', opc).catch(function(e){ console.warn('[servicio imagen] registro:', e); });
  closeFlyerPreview();
  alert('📥 Imagen descargada\n\nAdjúntala al WhatsApp del cliente.');
}

if('serviceWorker' in navigator){
  navigator.serviceWorker.register('/techguide/sw.js')
    .then(function(reg){
      console.log('SW registered');
      /* [v1.33] Sondeo cada 5 minutos, no cada 30. Con precios que cambian a
         media jornada media hora es demasiado: el asesor cotizaba con datos
         viejos sin saberlo. Un reg.update() es una petición condicional de
         unos bytes, no pesa. */
      setInterval(function(){
        try{ reg.update(); }catch(e){ /* ignore */ }
      }, 5 * 60 * 1000);
      /* Y al volver del segundo plano: es cuando el asesor retoma la app y
         el momento natural para enterarse de que hay versión nueva. */
      document.addEventListener('visibilitychange', function(){
        if(!document.hidden){ try{ reg.update(); }catch(e){ /* ignore */ } }
      });
      /* [v1.73.29] El SW nuevo tarda unos segundos en bajar e instalarse. La revisión
         de "regresó a la app" corría ANTES de que terminara, no veía nada y el asesor
         se quedaba con la versión vieja (en el celular, que casi nunca se cierra, por
         días). Ahora, cuando el SW nuevo queda activo, se revisa otra vez. */
      reg.addEventListener('updatefound', function(){
        var w = reg.installing;
        if(!w) return;
        w.addEventListener('statechange', function(){
          if(w.state === 'activated') setTimeout(revisarVersionNueva, 300);
        });
      });
    })
    .catch(e=>console.log('SW error:',e));
  
  // [v1.10.30] ─── VERIFICACIÓN DE VERSIÓN HTML ↔ SW ──────────────────────
  // Causa raíz de los "asesores con versión vieja": el index.html se quedaba
  // cacheado por el navegador y corría código viejo aunque el SW avanzara.
  // SOLUCIÓN: el SW conoce su propio BUILD_ID. Al cargar, le preguntamos cuál
  // es. Si NO coincide con el window.BUILD_ID de este HTML, significa que
  // estamos corriendo un HTML viejo → se marca actualización disponible y se
  // recarga en momento seguro (lo que trae el index nuevo de la red).
  window._swUpdateDisponible = false;
  window._swBuildId = null; // BUILD_ID que reporta el SW
  
  function marcarActualizacionDisponible(reason){
    window._swUpdateDisponible = true;
    console.log('[SW] versión nueva lista, esperando momento seguro:', reason);
    /* [v1.12.8] Antes esto solo se escribía en consola: el asesor nunca se
       enteraba y seguía cotizando con precios viejos. Ahora se avisa en el
       home. La barra NO recarga sola — eso tumbaría una cotización a medias. */
    if(typeof mostrarAvisoActualizacion==='function') mostrarAvisoActualizacion();
    if(typeof marcarMenuActualizacion==='function') marcarMenuActualizacion(true);
  }
  
  // Preguntar al SW activo cuál es su BUILD_ID
  function verificarVersionSW(){
    if(!navigator.serviceWorker.controller) return;
    try{
      const canal = new MessageChannel();
      canal.port1.onmessage = function(ev){
        if(!ev || !ev.data) return;
        if(ev.data.type === 'BUILD_ID'){
          window._swBuildId = ev.data.buildId;
          const htmlBuild = window.BUILD_ID || '?';
          if(ev.data.buildId && ev.data.buildId !== htmlBuild){
            // El SW es más nuevo que este HTML → estamos corriendo HTML viejo
            console.log('[SW] desfase de versión: HTML='+htmlBuild+' SW='+ev.data.buildId);
            marcarActualizacionDisponible('build-mismatch');
          } else if(ev.data.buildId && ev.data.buildId === htmlBuild){
            // [v1.11.40] HTML y SW coinciden: NO hay actualizacion pendiente. Limpiar
            // cualquier bandera fantasma (p.ej. la que dejaba controllerchange al tomar
            // control el SW nuevo) para que no se dispare una recarga innecesaria.
            window._swUpdateDisponible = false;
            if(typeof marcarMenuActualizacion==='function') marcarMenuActualizacion(false);
            // [v1.11.28] reiniciar contador anti-loop para futuras actualizaciones.
            try{ sessionStorage.removeItem('_swReloadCount'); }catch(e){}
          }
        }
      };
      navigator.serviceWorker.controller.postMessage({type:'GET_BUILD_ID'}, [canal.port2]);
    }catch(e){ /* ignore */ }
  }
  // Verificar al cargar y cada vez que la app vuelve al primer plano
  setTimeout(verificarVersionSW, 1500);
  
  navigator.serviceWorker.addEventListener('message', function(event){
    if(!event || !event.data) return;
    if(event.data.type === 'SW_UPDATED'){
      // [v1.11.40] Verificar el desfase real antes de marcar (evita recarga fantasma
      // cuando el HTML ya coincide con el SW nuevo).
      setTimeout(revisarVersionNueva, 300);
    }
  });
  navigator.serviceWorker.addEventListener('controllerchange', function(){
    // [v1.11.40] NO marcar a ciegas. Cuando el SW nuevo toma control pero el HTML
    // que corre ya es la version nueva (caso normal: .html network-first), no hay
    // nada pendiente. Marcar a ciegas disparaba una recarga fantasma al volver a la
    // app. En su lugar verificamos el BUILD_ID real: solo marca si hay desfase.
    setTimeout(revisarVersionNueva, 300);
  });
}
// [v1.73.29] Verifica el BUILD_ID y, si el asesor abrió o regresó a la app hace poco
// (30 s), aplica la versión nueva en cuanto sea seguro, igual que al regresar.
window._regresoTs = Date.now();
function revisarVersionNueva(){
  if(typeof verificarVersionSW === 'function') verificarVersionSW();
  setTimeout(function(){
    if(window._swUpdateDisponible && Date.now() - (window._regresoTs || 0) < 30000 && typeof aplicarActualizacionSiSegura === 'function'){
      aplicarActualizacionSiSegura('sw-nuevo-al-regresar');
    }
  }, 500);
}

// [v1.10.26] Decide si es seguro recargar AHORA y, si lo es, recarga.
// [v1.10.30] Ahora también se dispara por desfase de BUILD_ID, no solo por
// el evento del SW. "Seguro" significa:
//   - hay una actualización pendiente
//   - NO hay ningún modal/overlay abierto
//   - NO hay cotizaciones en cola sin enviar
//   - el asesor NO viene de mandar una cotización (_pendingCRMModal null)
function aplicarActualizacionSiSegura(origen){
  if(!window._swUpdateDisponible) return false;

  // [v1.11.28] Guarda anti-loop: tope de auto-recargas por sesion de pestana.
  // Si una recarga no resuelve el desfase de version, no entrar en bucle;
  // tras el tope queda solo la recarga manual (chip Actualizar).
  var _swMaxReload = 3, _swRc = 0;
  try{ _swRc = parseInt(sessionStorage.getItem('_swReloadCount')||'0',10) || 0; }catch(e){}
  if(_swRc >= _swMaxReload){
    console.log('[SW] auto-recarga en pausa (tope alcanzado) - queda la manual');
    return false;
  }
  
  // ¿Hay algún modal/overlay abierto? Si sí, no es momento seguro.
  // cot-overlay / asesor-overlay / flyer-preview-overlay usan la clase 'show'.
  const overlaysShow = ['cot-overlay','sv-overlay','asesor-overlay','flyer-preview-overlay'];   // [v1.73.33] + servicio
  for(let i=0;i<overlaysShow.length;i++){
    const el = document.getElementById(overlaysShow[i]);
    if(el && el.classList.contains('show')){
      console.log('[SW] recarga pospuesta — modal abierto:', overlaysShow[i]);
      return false;
    }
  }
  // save-client-modal (.crm-modal-overlay) usa la clase 'crm-modal-open'
  const saveCli = document.getElementById('save-client-modal');
  if(saveCli && saveCli.classList.contains('crm-modal-open')){
    console.log('[SW] recarga pospuesta — modal guardar cliente abierto');
    return false;
  }
  // Modal de diagnóstico (inyectado en el body)
  if(document.getElementById('diag-overlay')){
    console.log('[SW] recarga pospuesta — diagnóstico abierto');
    return false;
  }
  // ¿El asesor está dentro de la pantalla del CRM?
  const crmScreen = document.getElementById('crm-screen');
  if(crmScreen && crmScreen.classList.contains('crm-screen-open')){
    console.log('[SW] recarga pospuesta — pantalla CRM activa');
    return false;
  }
  
  // ¿Cotizaciones en cola sin enviar?
  try{
    if(typeof getColaCotizaciones === 'function'){
      const cola = getColaCotizaciones();
      if(cola && cola.length > 0){
        console.log('[SW] recarga pospuesta — hay cola pendiente');
        return false;
      }
    }
  }catch(e){}
  
  // ¿El asesor viene de mandar una cotización? (modal CRM por aparecer)
  if(typeof _pendingCRMModal !== 'undefined' && _pendingCRMModal){
    console.log('[SW] recarga pospuesta — modal CRM pendiente');
    return false;
  }
  
  // Momento seguro confirmado → recargar
  // [v1.10.30] Recarga con cache-busting en la URL para forzar que el
  // navegador traiga el index.html nuevo de la red, no de su caché.
  if(window._swReloadScheduled) return true;
  window._swReloadScheduled = true;
  try{ sessionStorage.setItem('_swReloadCount', String(_swRc + 1)); }catch(e){}
  console.log('[SW] recargando en momento seguro:', origen);
  setTimeout(function(){
    try{
      const base = window.location.href.split('?')[0].split('#')[0];
      window.location.replace(base + '?_v=' + Date.now());
    }catch(e){
      window.location.reload();
    }
  }, 200);
  return true;
}

// [v1.10.26] Recarga al REGRESAR a la app (botón de inicio del teléfono).
// [v1.10.30] Al regresar también re-verificamos el BUILD_ID del SW, por si
// entró una versión nueva mientras la app estaba en segundo plano.
document.addEventListener('visibilitychange', function(){
  if(document.visibilityState !== 'visible') return;
  window._regresoTs = Date.now();   // [v1.73.29] para aplicar el SW que termine de instalarse en los próximos segundos
  setTimeout(function(){
    if(typeof verificarVersionSW === 'function') verificarVersionSW();
    // Dar un instante a que verificarVersionSW marque el flag, luego evaluar
    setTimeout(function(){
      aplicarActualizacionSiSegura('regreso-a-la-app');
    }, 500);
  }, 600);
});

// install banner removed

/* ── [v1.12.8] AVISO DE VERSIÓN NUEVA ─────────────────────────────────────
   Aparece en el home cuando el service worker ya bajó una versión distinta a
   la que corre. Se cierra con la ✕ y no vuelve en esa sesión, pero reaparece
   al día siguiente si sigue sin actualizar. */
function mostrarAvisoActualizacion(){
  if(document.getElementById('upd-bar')) return;
  /* [v1.73.29] Cerrar el aviso lo escondía toda la sesión, y en el celular la sesión
     dura días: las versiones siguientes ya no avisaban. Ahora solo esconde esa versión. */
  try{ var oc=sessionStorage.getItem('_updOculto'); if(oc && oc===String(window._swBuildId||'')) return; }catch(e){}
  /* [v1.12.12] La barra deja de vivir dentro del home y se monta en el body:
     antes, un asesor que entraba directo a cotizar y pasaba ahí la tarde
     nunca la veía, que es justo donde un precio viejo hace daño. */
  var d=document.createElement('div');
  d.id='upd-bar';
  d.className='upd-bar';
  d.innerHTML='<span class="upd-ico"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M21 12a9 9 0 1 1-2.6-6.4"/><path d="M21 3v6h-6"/></svg></span>'
    +'<span class="upd-txt">Actualizaci\u00f3n disponible</span>'
    +'<button class="upd-btn" onclick="aplicarActualizacion()">Actualizar</button>'
    +'<button class="upd-x" onclick="ocultarAvisoActualizacion()" aria-label="Cerrar">&#10005;</button>';
  document.body.appendChild(d);
  document.documentElement.classList.add('con-upd');
}

function ocultarAvisoActualizacion(){
  var d=document.getElementById('upd-bar');
  if(d) d.remove();
  document.documentElement.classList.remove('con-upd');
  try{ sessionStorage.setItem('_updOculto', String(window._swBuildId||'')); }catch(e){}
}
// [v1.73.29] Con versión nueva pendiente, "Actualizar app" del menú dice "Nueva".
function marcarMenuActualizacion(on){
  var b=document.getElementById('pmd-nuevo');
  if(b) b.hidden=!on;
}

function aplicarActualizacion(){
  var b=document.querySelector('.upd-btn');
  if(b){ b.textContent='Actualizando…'; b.disabled=true; }
  try{ sessionStorage.removeItem('_updOculto'); }catch(e){}
  /* [v1.72.7] Primero recarga normal (el SW nuevo ya trae todo). hardRefresh pedia confirmar y borraba
     TODO el cache (fotos, Firebase, app.js): queda de respaldo si ya hubo una recarga y el aviso sigue. */
  var n=0; try{ n=parseInt(sessionStorage.getItem('_swReloadCount')||'0',10)||0; sessionStorage.setItem('_swReloadCount', String(n+1)); }catch(e){}
  if(n<1) location.replace(location.href.split('?')[0].split('#')[0]+'?_v='+Date.now());
  else if(typeof hardRefresh==='function') hardRefresh();
  else location.reload(true);
}

/* [v1.12.10] El service worker solo revisaba versión al arrancar: un asesor
   con la app abierta toda la tarde nunca se enteraba. Ahora se pregunta cada
   5 minutos y también al volver del segundo plano. */
function buscarActualizacion(){
  if(!('serviceWorker' in navigator)) return;
  navigator.serviceWorker.getRegistration().then(function(reg){
    if(reg) reg.update().catch(function(){});
  }).catch(function(){});
  if(typeof verificarVersionSW==='function') verificarVersionSW();
}

document.addEventListener('visibilitychange', function(){
  if(document.hidden) return;
  if(window._swUpdateDisponible) mostrarAvisoActualizacion();
  else buscarActualizacion();
});

setInterval(function(){
  if(document.hidden) return;          // sin gastar batería en segundo plano
  if(window._swUpdateDisponible) mostrarAvisoActualizacion();
  else buscarActualizacion();
}, 5*60*1000);

setTimeout(buscarActualizacion, 8000); // un primer sondeo al entrar


/* ══ MI CATÁLOGO ══════════════════════════════════════════════════════════
   [v1.15.3] Enlace público del asesor para compartir por WhatsApp. Cada quien
   tiene el suyo: el catálogo es el mismo, cambia a quién contacta el cliente.

   El enlace lleva SOLO el ATTUID. Nombre, teléfono, tienda y foto viven en
   Firestore (/asesores_publicos/{attuid}) — antes viajaban en la URL y la
   foto en base64 producía enlaces de ~1,700 caracteres, ilegibles en WhatsApp.

   Los PRECIOS no viajan nunca: catalogo.html los lee en vivo de catalog.js,
   así que un enlace de hace tres semanas muestra lo vigente hoy.
   ═════════════════════════════════════════════════════════════════════════ */

function urlMiCatalogo(){
  var attuid = (asesorData && asesorData.attuid) || '';
  var u = new URL(location.href);
  var dir = u.pathname.replace(/[^/]*$/, '');   /* deja la carpeta, quita el archivo */
  var q = attuid ? '?a='+encodeURIComponent(attuid) : '';

  /* [v1.29] El TELÉFONO viaja en el enlace, no solo en Firestore. Son doce
     dígitos —el enlace sigue siendo corto— y elimina el punto de falla:
     si la tarjeta de Firestore no se guardó o quedó incompleta, el cliente
     igual puede llamar y escribir. Nombre, tienda y foto sí pueden venir de
     Firestore porque son cosméticos; el contacto no. */
  var p = (typeof getPerfilEfectivo==='function') ? getPerfilEfectivo() : {};
  var tel = String(p.phone||'').replace(/\D/g,'');
  if(tel.length===10) tel = '52'+tel;
  if(q && tel) q += '&t='+tel.slice(0,15);

  return u.origin + dir + 'catalogo.html' + q;
}

/* Recomprime la foto del perfil a 200px cuadrados (~12 KB), bien por debajo
   del tope de 40 KB que fijan las reglas de Firestore. Es asíncrona porque
   Image.onload lo es; por eso se lanza al arrancar la app y no al compartir. */
function prepararFotoPub(){
  try{
    if(typeof getPerfilEfectivo!=='function') return;
    var p = getPerfilEfectivo();
    if(!p.foto || p.foto.length < 40) return;
    var im = new Image();
    im.onload = function(){
      try{
        var c = document.createElement('canvas');
        c.width = c.height = 200;
        var g = c.getContext('2d');
        var lado = Math.min(im.width, im.height);   /* recorte cuadrado centrado */
        g.drawImage(im, (im.width-lado)/2, (im.height-lado)/2, lado, lado, 0, 0, 200, 200);
        var mini = c.toDataURL('image/jpeg', 0.72);
        if(mini.length < 38000) window._fotoPub = mini;
      }catch(e){}
    };
    im.src = p.foto;
  }catch(e){}
}

/* Escribe la tarjeta que el catálogo lee. Devuelve true si se guardó. */
async function guardarTarjetaPublica(){
  var attuid = (asesorData && asesorData.attuid) || '';
  if(!attuid) return false;
  var p = (typeof getPerfilEfectivo==='function') ? getPerfilEfectivo() : {};
  var tel = String(p.phone||'').replace(/\D/g,'');
  if(tel.length===10) tel = '52'+tel;          /* MX sin lada internacional */
  var datos = {
    attuid: attuid,
    nombre: String(p.name||'').slice(0,80),
    tienda: String(p.sucursal||'').slice(0,60),
    telefono: tel.slice(0,15),
    ts: new Date().toISOString()
  };
  if(window._fotoPub && window._fotoPub.length < 38000) datos.foto = window._fotoPub;
  try{
    /* Reusa loadFirebase() de la app: no hace falta otra instancia. */
    if(typeof loadFirebase !== 'function') return false;
    await loadFirebase();
    if(!firestoreDB || !firestoreFns || !firestoreFns.setDoc) return false;
    await firestoreFns.setDoc(
      firestoreFns.doc(firestoreDB, 'asesores_publicos', attuid),
      datos, { merge:true });
    return true;
  }catch(e){
    console.warn('[catalogo] no se guardó la tarjeta:', e && e.message);
    return false;
  }
}

async function abrirMiCatalogo(){
  var p = (typeof getPerfilEfectivo==='function') ? getPerfilEfectivo() : {};
  var tel = String(p.phone||'').replace(/\D/g,'');
  if(!tel){
    /* Sin teléfono el enlace sirve, pero el cliente no sabría a quién escribir. */
    if(typeof admToast==='function') admToast('Agrega tu teléfono en Perfil para que tus clientes puedan contactarte');
    else alert('Agrega tu teléfono en Perfil para que tus clientes puedan contactarte');
    if(typeof pmdGo==='function') setTimeout(function(){ pmdGo('perfil'); }, 900);
    return;
  }
  /* La foto puede no estar lista si el asesor entró y compartió de inmediato:
     se prepara y se espera un momento antes de guardar. */
  if(!window._fotoPub) {
    prepararFotoPub();
    await new Promise(function(r){ setTimeout(r, 700); });
  }
  await guardarTarjetaPublica();

  var url = urlMiCatalogo();
  var msg = 'Hola, te comparto el catálogo de equipos con plan AT&T. '
          + 'Ahí puedes ver precios, simular tu pago mensual y escribirme cualquier duda.\n\n' + url;
  /* Selector nativo del dispositivo, mismo criterio que enviarCotizacionTexto:
     antes wa.me forzaba WhatsApp Business. */
  if(navigator.share){
    navigator.share({ title:'Catálogo Prime MX', text:msg }).catch(function(){});
    return;
  }
  window.open('https://wa.me/?text='+encodeURIComponent(msg), '_blank', 'noopener');
}

/* La tarjeta se sincroniza sola una vez al día: si el asesor ya repartió su
   enlace y luego cambia foto o teléfono, el catálogo lo refleja sin que tenga
   que volver a compartir. */
if(typeof window!=='undefined' && typeof document!=='undefined'){
  setTimeout(function(){
    prepararFotoPub();
    setTimeout(function(){
      try{
        var hoy = new Date().toISOString().slice(0,10);
        if(localStorage.getItem('_tarjetaPub') === hoy) return;
        guardarTarjetaPublica().then(function(ok){
          if(ok){ try{ localStorage.setItem('_tarjetaPub', hoy); }catch(e){} }
        });
      }catch(e){}
    }, 2500);   /* después de que la foto esté recomprimida */
  }, 4000);
}

if(typeof window!=='undefined'){
  window.urlMiCatalogo = urlMiCatalogo;
  window.guardarTarjetaPublica = guardarTarjetaPublica;
  window.prepararFotoPub = prepararFotoPub;
  window.abrirMiCatalogo = abrirMiCatalogo;
}

// ═══ [v1.73.18] PRECALIFICACIÓN CREDITICIA (piloto) ══════════════════════════
// Motor y parámetros: precal/precalificacion.js y precal/config.json, copiados
// TAL CUAL del motor v2 auditado (41 pruebas, 18 mutaciones). Aquí solo van las
// pantallas: datos del cliente → preguntas → resultado → mis precalificaciones.
// Se cargan bajo demanda al abrir la pantalla: los demás asesores no bajan nada.
// Visible solo para DC499W y las plantillas de León Centro y Plaza Nogal León.
// Las precalificaciones se guardan en este teléfono, sin CURP ni fecha de nacimiento.
// <precal-puro>
var PRECAL_TIENDAS = ['PRM TDA LEON CENTRO', 'PRM TDA PLAZA NOGAL LEON'];
function precalNorm(s){
  return String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toUpperCase().replace(/\s+/g, ' ').trim();
}
// Plantilla de la tienda: su tienda o sucursal (no las tiendas asignadas de un regional).
function precalTiendaOK(ses){
  if(!ses) return false;
  var lista = PRECAL_TIENDAS.map(precalNorm);
  return [ses.tienda, ses.sucursal].some(function(t){ return t && lista.indexOf(precalNorm(t)) >= 0; });
}
// Rentas de PLANS_DATA (MODELO §12): hoy son las mismas de config.json.
function precalConfig(cfg, planes){
  var c = JSON.parse(JSON.stringify(cfg));
  Object.keys(c.planes).forEach(function(n){
    var p = (planes || []).filter(function(x){ return x.name === n; })[0];
    if(p && typeof p.renta === 'number') c.planes[n] = p.renta;
  });
  return c;
}
// Preguntas visibles según lo ya contestado. Etiquetas y opciones del mockup.
function precalPreguntas(s, C){
  var SN = [['si', 'Sí'], ['no', 'No']];
  var np = s.tramite === 'nueva' || s.tramite === 'portabilidad';
  var banda = C.bandas.filter(function(b){ return b.id === s.banda; })[0];
  var t = [{ k:'tramite', texto:'', ops:[['nueva', 'Línea nueva'], ['portabilidad', 'Portabilidad'], ['renovacion', 'Renovación'], ['adicional', 'Línea adicional']] }];
  if(np){
    t.push({ k:'planActual', texto:'Plan actual', ops:[['prepago', 'Prepago o sin línea'], ['pospago_menos12', 'Pospago, menos de 1 año'], ['pospago_12', 'Pospago, 1 año o más']] });
    t.push({ k:'adeudoATT', texto:'Adeudos con AT&T', ops:[['no', 'Sin adeudos'], ['si', 'Con adeudo'], ['nosabe', 'Lo desconoce']] });
  }
  if(s.tramite === 'renovacion') t.push({ k:'antig', texto:'Antigüedad de la línea', ops:[['a6', 'Menos de 6 meses'], ['a11', '6 a 11 meses'], ['a23', '1 a 2 años'], ['a24', 'Más de 2 años']] });
  if(s.tramite === 'adicional') t.push({ k:'pago', texto:'Pago mensual actual con AT&T', numero:true });
  if(s.tramite === 'renovacion' || s.tramite === 'adicional') t.push({ k:'cuenta', texto:'Estado de cuenta AT&T', ops:[['corriente', 'Al corriente'], ['uno', '1 pago tardío en el año'], ['dos', '2 o más pagos tardíos'], ['vencido', 'Con saldo vencido']] });
  var e = [{ k:'banda', texto:'Precio del equipo', ops:C.bandas.map(function(b){ return [b.id, b.etiqueta]; }) }];
  if(banda){
    e.push({ k:'plan', texto:'Plan', plan:true, ops:banda.planes.map(function(p){ return [p, p]; }) });
    if(banda.precioRef > 0) e.push({ k:'plazo', texto:'Plazo', ops:C.plazos.map(function(z){ return [z, z + ' meses']; }) });
  }
  var cr = [{ k:'tarjeta', texto:'Tarjeta de crédito', ops:[['banco', 'Bancaria'], ['departamental', 'Departamental o de tienda'], ['ambas', 'Ambas'], ['ninguna', 'No tiene']] }];
  if(s.tarjeta && s.tarjeta !== 'ninguna') cr.push({ k:'limite', texto:'Tarjeta cerca del límite de crédito', ops:SN });
  cr.push({ k:'vivienda', texto:'Crédito de vivienda o de auto', ops:[['ninguno', 'Ninguno'], ['vivienda', 'Vivienda'], ['auto', 'Auto (últimos 2 años)'], ['ambos', 'Ambos']] });
  cr.push({ k:'negado', texto:'Crédito negado en los últimos 6 meses', ops:SN });
  return [
    { titulo:'Tipo de trámite', preguntas:t },
    { titulo:'Equipo y plan', preguntas:e },
    { titulo:'Créditos', preguntas:cr },
    { titulo:'Historial de pagos', preguntas:[
      { k:'atraso', texto:'Pagos atrasados actualmente', ops:[['no', 'No'], ['menos1', 'Menos de 1 mes'], ['mas1', '1 mes o más']] },
      { k:'peor', texto:'Atrasos en los últimos 2 años', ops:[['ninguno', 'No'], ['d1_29', 'Menos de 1 mes'], ['d30_89', '1 a 3 meses'], ['d90', 'Más de 3 meses']] },
      { k:'otra', texto:'Adeudos con otra compañía de telefonía, internet o TV', ops:[['no', 'Sin adeudos'], ['si', 'Con adeudo'], ['nosabe', 'Lo desconoce']] }
    ] },
    { titulo:'Ingresos', preguntas:[
      { k:'ingreso', texto:'Ingreso mensual', ops:C.ingresos.map(function(i){ return [i.id, i.etiqueta]; }) },
      { k:'pagos', texto:'Pagos mensuales de créditos, sin AT&T', ops:C.pagosCreditos.map(function(x){ return [x.id, x.etiqueta]; }) },
      { k:'comprobante', texto:'Comprobante de domicilio a su nombre', ops:SN }
    ] }
  ];
}
// Preguntas visibles sin contestar (o con una respuesta que ya no aplica).
function precalFaltan(s, C){
  var out = [];
  precalPreguntas(s, C).forEach(function(sec){
    sec.preguntas.forEach(function(q){
      var v = s[q.k];
      var ok = q.numero ? (v !== '' && v !== null && v !== undefined && isFinite(Number(v)) && Number(v) >= 0)
        : q.ops.some(function(o){ return o[0] === v; });
      if(!ok) out.push(q.k);
    });
  });
  return out;
}
// Si cambia el precio y el plan elegido no existe en esa banda, el más cercano en renta (mockup).
function precalFijarEn(s, C, k, v){
  var n = Object.assign({}, s); n[k] = v;
  if(k === 'banda' && n.plan){
    var pl = C.bandas.filter(function(b){ return b.id === v; })[0].planes;
    if(pl.indexOf(n.plan) < 0) n.plan = pl.slice().sort(function(a, b){ return Math.abs(C.planes[a] - C.planes[s.plan]) - Math.abs(C.planes[b] - C.planes[s.plan]); })[0];
  }
  return n;
}
// Datos de identificación del paso 1. Solo se manda lo capturado.
function precalIdentidad(cli){
  var c = cli || {}, id = { consentimiento: !!c.ok };
  var curp = String(c.curp || '').trim().toUpperCase();
  if(curp) id.curp = curp;
  if(/^\d{4}$/.test(String(c.ine || '').trim())) id.ineVigencia = Number(c.ine);
  if(/^\d{4}-\d{2}-\d{2}$/.test(String(c.nac || ''))) id.fechaNacimientoINE = c.nac;
  return id;
}
// Respuestas → datos del motor. Misma conversión que datosDesde() del mockup.
function precalDatos(s, C, cli){
  var ANT = { a6: 3, a11: 9, a23: 18, a24: 30 };
  var TARDIOS = { corriente: 'ninguno', uno: 'uno', dos: 'dos', vencido: 'ninguno' };
  function de(lista, id){ return C[lista].filter(function(x){ return x.id === id; })[0]; }
  var banda = de('bandas', s.banda);
  var ing = de('ingresos', s.ingreso);
  var renov = s.tramite === 'renovacion', adic = s.tramite === 'adicional', cuenta = renov || adic;
  var d = {
    tramite: s.tramite, tarjeta: s.tarjeta,
    hipoteca: s.vivienda === 'vivienda' || s.vivienda === 'ambos', auto: s.vivienda === 'auto' || s.vivienda === 'ambos',
    otrosCreditos: [], pagosOtrosCreditos: de('pagosCreditos', s.pagos).valor,
    atraso: s.atraso, peorAtraso24: s.peor, quitas: 'no', adeudoOtra: s.otra,
    solicitudes6m: s.negado === 'si' ? 's1_2' : 'ninguna',
    ingreso: ing ? ing.valor : null, comprobante: s.comprobante === 'si',
    identidad: precalIdentidad(cli),
    pedido: { plan: s.plan, precioEquipo: banda.precioRef, plazo: banda.precioRef > 0 ? s.plazo : 36, enganche: 0 }
  };
  if(s.tarjeta !== 'ninguna') d.usoTarjetas = s.limite === 'si' ? 'umas70' : 'u30';
  if(s.negado === 'si') d.solicitudRechazada = true;
  if(renov) d.antiguedadMeses = ANT[s.antig];
  if(cuenta){ d.alCorrienteATT = s.cuenta !== 'vencido'; d.tardiosATT = TARDIOS[s.cuenta]; }
  if(adic) d.pagoActualATT = Math.max(0, Math.round(+s.pago || 0));
  if(!cuenta){ d.adeudoATT = s.adeudoATT; d.planActual = s.planActual; }
  return d;
}
function precalDinero(x){ return '$' + Math.round(x).toLocaleString('es-MX'); }
function precalEquipo(C, bi){
  var b = C.bandas[bi];
  return b.precioRef === 0 ? 'Sin equipo' : 'Equipo ' + b.etiqueta.charAt(0).toLowerCase() + b.etiqueta.slice(1);
}
function precalDocs(d){
  var docs = ['INE vigente'];
  if(d.tarjeta !== 'ninguna') docs.push('Tarjeta de crédito (últimos 4 dígitos)');
  if(d.hipoteca || d.auto) docs.push('Datos del crédito ' + (d.hipoteca && d.auto ? 'hipotecario y automotriz' : d.hipoteca ? 'hipotecario' : 'automotriz'));
  docs.push('Comprobante de domicilio');
  return docs;
}
// Lo que muestra el resultado. Mismos cálculos que valsResultado() del mockup.
function precalVista(r, d, C){
  function pct(p){ return Math.round(p * 100) + '%'; }
  var s = r.solicitado, v = {};
  v.perfil = r.perfil; v.decision = r.decision;
  v.bloqueado = r.bloqueos.length > 0;
  v.bloqueos = r.bloqueos.map(function(b){ return b.texto; });
  v.p = r.p; v.pct = r.p !== null ? pct(r.p) : '—';
  v.pedidoTxt = s.plan + ' · ' + precalEquipo(C, s.banda) + (s.plazo ? ' · ' + s.plazo + ' meses' : '');
  v.mensualidadTxt = precalDinero(s.mensualidad) + '/mes' + (r.grupo === 'adicional' ? ' · total con líneas actuales: ' + precalDinero(s.mensualidadEvaluada) : '');
  v.alt = null;
  if(r.alterna){
    var a = r.alterna;
    v.alt = { pct: pct(a.p), txt: a.plan + ' · ' + precalEquipo(C, a.banda) + (a.plazo ? ' · ' + a.plazo + ' meses' : ''), detalle: precalDinero(a.mensualidad) + '/mes' };
  }
  // Historial en escala Buró: 4 segmentos iguales, el rango se ubica dentro de cada banda.
  var H = C.historial, h = r.historial;
  function posicion(x, borde){
    for(var i = 0; i < H.bandas.length; i++){
      var b = H.bandas[i];
      if(x <= b.max) return (100 / H.bandas.length) * (i + (x - b.min + borde) / (b.max - b.min + 1));
    }
    return 100;
  }
  v.hist = { sin: h.sinHistorial, etiqueta: h.etiqueta, banda: h.banda, rango: '', x0: 0, ancho: 0, segmentos: [] };
  if(!h.sinHistorial){
    var x0 = posicion(h.min, 0), x1 = posicion(h.max, 1);
    v.hist.rango = h.min + ' – ' + h.max;
    v.hist.x0 = Number(x0.toFixed(1)); v.hist.ancho = Number(Math.max(2, x1 - x0).toFixed(1));
    v.hist.segmentos = H.bandas.map(function(b){ return { id: b.id, label: b.etiqueta, act: b.id === h.banda }; });
  }
  v.confianza = r.confianzaRespuestas.nivel;
  var mostrar = [s.banda]; if(r.alterna && r.alterna.banda !== s.banda) mostrar.push(r.alterna.banda);
  v.bandas = r.bloqueos.length ? [] : mostrar.map(function(bi){
    var filas = r.tabla.filter(function(f){ return f.banda === bi; }).sort(function(x, y){ return C.planes[y.plan] - C.planes[x.plan]; });
    var plazo = bi === s.banda ? s.plazo : Math.max.apply(null, C.plazos);
    return { titulo: precalEquipo(C, bi) + (C.bandas[bi].precioRef > 0 ? ' · ' + plazo + ' meses' : ''), filas: filas.map(function(f){
      var esPed = bi === s.banda && f.plan === s.plan;
      var esAlt = !!(r.alterna && bi === r.alterna.banda && f.plan === r.alterna.plan && r.alterna.tipo !== 'plazo');
      return { plan: f.plan, mens: precalDinero(f.mensualidad) + (esPed ? ' · solicitado' : esAlt ? ' · alterna' : ''), pct: pct(f.p), p: f.p, marca: esPed || esAlt };
    }) };
  });
  v.efectos = r.efectos.slice(0, 5).filter(function(e){ return e.puntos !== 0; }).map(function(e){
    return { etiqueta: e.etiqueta, pts: (e.puntos > 0 ? '+' : '−') + Math.abs(e.puntos), positivo: e.puntos > 0 };
  });
  v.avisos = r.avisos.map(function(x){ return x.texto; });
  v.docs = v.bloqueado ? [] : precalDocs(d);
  v.calibracionTxt = 'Modelo ' + r.versionConfig + ' · ' + r.calibracion.resultados + ' resultados';
  return v;
}
// Combinación que se ingresó a AT&T, para las filas de calibración.
function precalEnvio(rec, envio){
  var x = envio === 'alterna' ? rec.resumen.alt : envio === 'pedido' ? rec.resumen : null;
  return x ? { plan: x.plan, precioEquipo: x.precio, plazo: x.plazo || 36, enganche: x.enganche || 0 } : null;
}
// </precal-puro>

function _precalPuedeVer(){
  return ((typeof _meEsSuper === 'function') && _meEsSuper()) ||
    (typeof asesorData !== 'undefined' && precalTiendaOK(asesorData));
}
function updatePrecalCard(){
  var card = document.getElementById('precal-home-card');
  if(card) card.style.display = _precalPuedeVer() ? 'flex' : 'none';
}

var _precalMotor = null, _precalMotorP = null;
function _precalCargar(){
  if(_precalMotor) return Promise.resolve(_precalMotor);
  if(_precalMotorP) return _precalMotorP;
  var v = window.BUILD_ID || '0';
  var js = (typeof window.PrecalMotor !== 'undefined') ? Promise.resolve() : new Promise(function(ok, mal){
    var sc = document.createElement('script');
    sc.src = 'precal/precalificacion.js?v=' + v;
    sc.onload = ok;
    sc.onerror = function(){ mal(new Error('No se pudo cargar el motor')); };
    document.head.appendChild(sc);
  });
  var cfg = fetch('precal/config.json?v=' + v).then(function(r){
    if(!r.ok) throw new Error('No se pudo cargar la configuración');
    return r.json();
  });
  _precalMotorP = Promise.all([js, cfg]).then(function(x){
    _precalMotor = window.PrecalMotor.crear(precalConfig(x[1], PLANS_DATA));
    return _precalMotor;
  }).catch(function(e){ _precalMotorP = null; throw e; });
  return _precalMotorP;
}

var precalState = { vista: 'inicio', cli: {}, s: {}, marcar: false, res: null, filtro: 'pendientes', abierto: null, reg: {} };
var PRECAL_CLAVE = 'tg_precal_v1_';
function precalLista(){
  try{ var a = JSON.parse(localStorage.getItem(PRECAL_CLAVE + _meAttuid()) || '[]'); return Array.isArray(a) ? a : []; }
  catch(e){ return []; }
}
function precalGuardarLista(a){
  try{ localStorage.setItem(PRECAL_CLAVE + _meAttuid(), JSON.stringify(a.slice(0, 200))); return true; }
  catch(e){ return false; }
}
function _precalPendiente(x){ return !x.resumen.bloqueado && !x.registro; }
function _precalEsc(t){ return String(t === undefined || t === null ? '' : t).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;'); }
function _precalCuando(iso){
  var f = new Date(iso), hoy = new Date(), ayer = new Date();
  ayer.setDate(hoy.getDate() - 1);
  var hh = f.toLocaleTimeString('es-MX', { hour: '2-digit', minute: '2-digit', hour12: false });
  if(f.toDateString() === hoy.toDateString()) return 'Hoy ' + hh;
  if(f.toDateString() === ayer.toDateString()) return 'Ayer ' + hh;
  return f.toLocaleDateString('es-MX', { day: 'numeric', month: 'short' }).replace('.', '') + ' ' + hh;
}

var PC_ICO_PRECAL = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 3l7 3v6c0 4.5-3 7.5-7 9-4-1.5-7-4.5-7-9V6l7-3z"/><path d="M9 12l2 2 4-4"/></svg>';
var PC_ICO_DER = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M9 6l6 6-6 6"/></svg>';
var PC_ICO_ATRAS = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M15 5l-7 7 7 7"/></svg>';
var PC_ICO_CHECK = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5 12l5 5 9-10"/></svg>';
var PC_ICO_X = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18"/></svg>';
var PC_ICO_EXT = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M14 4h6v6M20 4l-9 9M18 14v6H4V6h6"/></svg>';
var PC_ICO_WA = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 5h16v11H9l-5 4z"/></svg>';

function precalAbrir(){
  if(!_precalPuedeVer()) return;
  precalState.vista = 'inicio';
  show('s-precal');
  _precalPintar();
}
function precalIr(vista){
  precalState.vista = vista;
  _precalPintar();
  var sc = document.querySelector('#s-precal .scroll-area');
  if(sc) sc.scrollTop = 0;
}
function precalNueva(){
  precalState.cli = {}; precalState.s = {}; precalState.marcar = false; precalState.res = null;
  precalIr('cliente');
}
function _precalTop(titulo, atras, avance){
  var h = '<div class="hv3-reco-top"><button type="button" class="hv3-atras" onclick="' + atras + '" aria-label="Regresar">' + PC_ICO_ATRAS + '</button><h1>' + titulo + '</h1></div>';
  if(avance) h += '<div class="pc-prog" aria-hidden="true"><i style="width:' + avance + '%"></i></div>';
  return h;
}
function _precalPintar(){
  var el = document.getElementById('precal-wrap');
  if(!el) return;
  if(!_precalMotor){
    el.innerHTML = _precalTop('Precalificar cliente', "show('s-home')") + '<div class="hv3-cred-vacio" id="pc-carga">Cargando…</div>';
    _precalCargar().then(_precalPintar).catch(function(e){
      var c = document.getElementById('pc-carga');
      if(c) c.textContent = e.message + '. Revisa tu conexión e intenta de nuevo.';
    });
    return;
  }
  var v = precalState.vista;
  el.innerHTML = v === 'cliente' ? _precalCliente() : v === 'preguntas' ? _precalPreguntasHTML() :
    v === 'resultado' ? _precalResultado() : v === 'lista' ? _precalListaHTML() : _precalInicio();
}

function _precalInicio(){
  var n = precalLista().filter(_precalPendiente).length;
  var h = _precalTop('Precalificar cliente', "show('s-home')");
  h += '<button type="button" class="pc-inicio" onclick="precalNueva()"><span class="pc-inicio-ic">' + PC_ICO_PRECAL + '</span><span class="pc-inicio-t">Precalificar cliente</span>' + PC_ICO_DER + '</button>';
  h += '<button type="button" class="pc-fila-lista" onclick="precalState.filtro=\'pendientes\';precalState.abierto=null;precalIr(\'lista\')"><span>Mis precalificaciones</span>' + (n ? '<b class="pc-badge">' + n + '</b>' : '') + PC_ICO_DER + '</button>';
  return h;
}

// ── Paso 1: datos del cliente ──
function _precalChips(){
  var c = precalState.cli, out = '';
  var curp = String(c.curp || '').trim().toUpperCase();
  if(curp){
    var vc = _precalMotor.validarCURP(curp, new Date());
    out += vc.valida ? '<span class="pc-ok">' + PC_ICO_CHECK + 'CURP válida</span>' : '<span class="pc-mal">' + PC_ICO_X + 'CURP: ' + _precalEsc(vc.motivo.toLowerCase()) + '</span>';
  }
  if(/^\d{4}$/.test(String(c.ine || '').trim())){
    out += Number(c.ine) >= new Date().getFullYear() ? '<span class="pc-ok">' + PC_ICO_CHECK + 'INE vigente</span>' : '<span class="pc-mal">' + PC_ICO_X + 'INE vencida</span>';
  }
  return out;
}
function precalCli(k, v, el){
  if(k === 'curp' || k === 'nombre'){ v = String(v).toUpperCase(); if(el && el.value !== v) el.value = v; }
  precalState.cli[k] = v;
  if(k === 'curp' || k === 'ine'){ var el = document.getElementById('pc-chips'); if(el) el.innerHTML = _precalChips(); }
}
function _precalCampo(k, etiqueta, attrs){
  var val = precalState.cli[k] || '';
  return '<label class="hv3-field"><span class="hv3-lbl">' + etiqueta + '</span><input class="pc-input" ' + attrs + ' value="' + _precalEsc(val) + '" oninput="precalCli(\'' + k + '\',this.value,this)"></label>';
}
function _precalCliente(){
  var c = precalState.cli;
  var h = _precalTop('Precalificar cliente', "precalIr('inicio')", 33);
  h += '<div class="hv3-form">';
  h += _precalCampo('nombre', 'Nombre', 'type="text" autocomplete="off" autocapitalize="characters"');
  h += _precalCampo('curp', 'CURP', 'type="text" autocomplete="off" autocapitalize="characters" maxlength="18" spellcheck="false" style="letter-spacing:.03em"');
  h += '<div class="hv3-2col">' + _precalCampo('nac', 'Fecha de nacimiento', 'type="date"') + _precalCampo('ine', 'Vigencia INE', 'type="text" inputmode="numeric" maxlength="4" autocomplete="off" placeholder="Año"') + '</div>';
  h += '<div class="pc-estado" id="pc-chips" aria-live="polite">' + _precalChips() + '</div>';
  h += '<a class="pc-link" href="https://listanominal.ine.mx/scpln/" target="_blank" rel="noopener">Verificar en Lista Nominal' + PC_ICO_EXT + '</a>';
  h += '</div>';
  h += '<div class="hv3-form">' + _precalCampo('tel', 'Teléfono', 'type="tel" inputmode="numeric" maxlength="10" autocomplete="off"');
  h += '<label class="pc-check"><input type="checkbox"' + (c.ok ? ' checked' : '') + ' onchange="precalState.cli.ok=this.checked"><span>El cliente autoriza el tratamiento de sus datos personales</span></label></div>';
  h += '<button type="button" class="hv3-btn pc-sig" onclick="precalIr(\'preguntas\')">Continuar</button>';
  return h;
}

// ── Paso 2: preguntas ──
function precalFijar(k, v){
  precalState.s = precalFijarEn(precalState.s, _precalMotor.config, k, v);
  _precalPintar();
}
function _precalPreguntasHTML(){
  var C = _precalMotor.config, s = precalState.s;
  var falta = precalState.marcar ? precalFaltan(s, C) : [];
  var h = _precalTop('Precalificar cliente', "precalIr('cliente')", 66);
  precalPreguntas(s, C).forEach(function(sec){
    h += '<section class="hv3-form pc-sec"><h2>' + sec.titulo + '</h2>';
    sec.preguntas.forEach(function(q){
      var cls = 'pc-q' + (falta.indexOf(q.k) >= 0 ? ' falta' : '');
      if(q.numero){
        h += '<label class="' + cls + '" id="pcq-' + q.k + '"><span>' + q.texto + '</span><div class="hv3-money"><span>$</span><input type="text" inputmode="numeric" autocomplete="off" value="' + _precalEsc(s[q.k] === undefined ? '' : s[q.k]) + '"'
          + ' oninput="this.value=this.value.replace(/[^0-9]/g,\'\');precalState.s.pago=this.value"></div></label>';
        return;
      }
      h += '<div class="' + cls + '" id="pcq-' + q.k + '" role="group" aria-label="' + _precalEsc(q.texto || sec.titulo) + '">' + (q.texto ? '<span>' + _precalEsc(q.texto) + '</span>' : '');
      h += '<div class="' + (q.plan ? 'hv3-planes' : 'pc-chips') + '">';
      q.ops.forEach(function(o){
        var val = typeof o[0] === 'number' ? o[0] : "'" + o[0] + "'";
        var cl = q.plan ? 'hv3-planbtn ' + ((typeof planVis === 'function' && planVis(o[0])) ? planVis(o[0]).cls : '') : 'pc-chip';
        h += '<button type="button" class="' + cl + '" aria-pressed="' + (s[q.k] === o[0]) + '" onclick="precalFijar(\'' + q.k + '\',' + val + ')">' + _precalEsc(o[1]) + '</button>';
      });
      h += '</div></div>';
    });
    h += '</section>';
  });
  h += '<span class="hv3-msg pc-msg" id="pc-msg" role="alert">' + (falta.length ? (falta.length === 1 ? 'Falta 1 respuesta' : 'Faltan ' + falta.length + ' respuestas') : '') + '</span>';
  h += '<button type="button" class="hv3-btn" onclick="precalCalcular()">Calcular</button>';
  return h;
}
function precalCalcular(){
  var C = _precalMotor.config, s = precalState.s;
  var falta = precalFaltan(s, C);
  if(falta.length){
    precalState.marcar = true;
    _precalPintar();
    var q = document.getElementById('pcq-' + falta[0]);
    if(q) q.scrollIntoView({ behavior: 'smooth', block: 'center' });
    return;
  }
  precalState.marcar = false;
  var d = precalDatos(s, C, precalState.cli);
  try{ precalState.res = { d: d, r: _precalMotor.evaluar(d, { hoy: new Date() }), err: null }; }
  catch(e){ precalState.res = { d: d, r: null, err: e.message }; }
  precalIr('resultado');
}

// ── Resultado ──
function _precalAnillo(v){
  var CIRC = 351.86, dash = v.p !== null ? (v.p * CIRC).toFixed(1) : '0';
  var lbl = v.p !== null ? 'Probabilidad estimada de aprobación ' + v.pct : 'Sin probabilidad: no procede';
  return '<svg class="pc-anillo" width="112" height="112" viewBox="0 0 132 132" role="img" aria-label="' + lbl + '">'
    + '<circle cx="66" cy="66" r="56" fill="none" class="pc-anillo-base" stroke-width="12"></circle>'
    + (v.p !== null ? '<circle cx="66" cy="66" r="56" fill="none" class="pc-anillo-p" stroke-width="12" stroke-linecap="round" stroke-dasharray="' + dash + ' ' + CIRC + '" transform="rotate(-90 66 66)"></circle>' : '')
    + '<text x="66" y="64" text-anchor="middle" dominant-baseline="middle" class="pc-anillo-n">' + v.pct + '</text>'
    + '<text x="66" y="92" text-anchor="middle" class="pc-anillo-l">probabilidad</text></svg>';
}
function _precalResultado(){
  var x = precalState.res, C = _precalMotor.config;
  var h = _precalTop('Resultado', "precalIr('preguntas')");
  if(!x) return h;
  if(x.err) return h + '<section class="pc-card"><p class="pc-error">' + _precalEsc(x.err) + '</p></section>';
  var v = precalVista(x.r, x.d, C);
  h += '<section class="pc-card pc-c-' + v.perfil + '"><div class="pc-res-top">' + _precalAnillo(v) + '<div class="pc-res-txt">'
    + '<span class="pc-perfil">Perfil ' + v.perfil + '</span><b>' + _precalEsc(v.pedidoTxt) + '</b><span>' + _precalEsc(v.mensualidadTxt) + '</span></div></div></section>';
  if(v.bloqueado){
    h += '<section class="pc-card pc-bloq"><h2>No procede</h2><ul>' + v.bloqueos.map(function(b){ return '<li>' + _precalEsc(b) + '</li>'; }).join('') + '</ul></section>';
  }
  if(v.alt){
    h += '<section class="pc-card pc-alt"><div class="pc-cab"><h2>Opción alterna</h2><b>' + v.alt.pct + '</b></div><span class="pc-alt-t">' + _precalEsc(v.alt.txt) + '</span><span class="pc-sub">' + v.alt.detalle + '</span></section>';
  }
  if(!v.bloqueado){
    h += '<section class="pc-card"><div class="pc-cab"><h2>Historial estimado</h2><span class="pc-sub">Escala Buró ' + C.historial.minimo + '–' + C.historial.maximo + '</span></div>';
    if(v.hist.sin) h += '<span class="pc-hist-sin">' + _precalEsc(v.hist.etiqueta) + '</span>';
    else {
      h += '<div class="pc-cab pc-h-' + v.hist.banda + '"><span class="pc-hist-et">' + _precalEsc(v.hist.etiqueta) + '</span><b class="pc-hist-r">' + v.hist.rango + '</b></div>';
      h += '<div class="pc-escala" aria-hidden="true">' + C.historial.bandas.map(function(){ return '<i></i>'; }).join('') + '<em class="pc-h-' + v.hist.banda + '" style="left:' + v.hist.x0 + '%;width:' + v.hist.ancho + '%"></em></div>';
      h += '<div class="pc-escala-l">' + v.hist.segmentos.map(function(g){ return '<span' + (g.act ? ' class="act pc-h-' + g.id + '"' : '') + '>' + _precalEsc(g.label) + '</span>'; }).join('') + '</div>';
    }
    h += '<div class="pc-conf"><span>Confiabilidad de las respuestas</span><b>' + v.confianza + '</b></div></section>';
    h += '<section class="pc-card"><h2>Probabilidad por plan</h2>';
    v.bandas.forEach(function(b){
      h += '<div class="pc-banda"><span class="pc-banda-t">' + _precalEsc(b.titulo) + '</span>';
      b.filas.forEach(function(f){
        var pv = (typeof planVis === 'function') ? planVis(f.plan) : null;
        h += '<div class="pc-fila ' + (pv ? pv.cls : '') + (f.marca ? ' marca' : '') + '"><div class="pc-fila-p"><b>' + f.plan + '</b><span>' + f.mens + '</span></div>'
          + '<div class="pc-barra"><i style="width:' + (f.p * 100).toFixed(1) + '%"></i></div><span class="pc-fila-n">' + f.pct + '</span></div>';
      });
      h += '</div>';
    });
    h += '</section>';
    if(v.efectos.length){
      h += '<section class="pc-card"><h2>Factores</h2><ul class="pc-fact">' + v.efectos.map(function(e){
        return '<li><span>' + _precalEsc(e.etiqueta) + '</span><b class="' + (e.positivo ? 'pos' : 'neg') + '">' + e.pts + '</b></li>';
      }).join('') + '</ul></section>';
    }
  }
  if(v.avisos.length) h += '<section class="pc-card"><h2>Observaciones</h2><ul class="pc-obs">' + v.avisos.map(function(a){ return '<li>' + _precalEsc(a) + '</li>'; }).join('') + '</ul></section>';
  if(v.docs.length){
    h += '<section class="pc-card"><h2>Documentos requeridos</h2><ul class="pc-docs">' + v.docs.map(function(t){ return '<li>' + PC_ICO_CHECK + '<span>' + t + '</span></li>'; }).join('') + '</ul>'
      + '<button type="button" class="pc-btn2" onclick="precalEnviarDocs()">' + PC_ICO_WA + 'Enviar lista por WhatsApp</button></section>';
  }
  h += '<span class="hv3-msg pc-msg" id="pc-guardar-msg" role="alert"></span><button type="button" class="hv3-btn" onclick="precalGuardar()">Guardar</button>';
  h += '<p class="pc-pie">' + _precalEsc(v.calibracionTxt) + '</p>';
  return h;
}
function precalEnviarDocs(){
  var x = precalState.res;
  if(!x || !x.r) return;
  var msg = 'Documentos para tu solicitud:\n' + precalDocs(x.d).map(function(t){ return '• ' + t; }).join('\n');
  var tel = String(precalState.cli.tel || '').replace(/\D/g, '');
  window.open('https://wa.me/' + (tel.length === 10 ? '52' + tel : '') + '?text=' + encodeURIComponent(msg), '_blank', 'noopener');
}
function precalGuardar(){
  var x = precalState.res;
  if(!x || !x.r) return;
  var r = x.r, s = r.solicitado, a = r.alterna, ahora = new Date().toISOString();
  var datos = JSON.parse(JSON.stringify(x.d));
  datos.identidad = { consentimiento: datos.identidad.consentimiento };
  if(typeof x.d.identidad.ineVigencia === 'number') datos.identidad.ineVigencia = x.d.identidad.ineVigencia;
  var rec = {
    id: 'pc' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6),
    fecha: ahora,
    nombre: String(precalState.cli.nombre || '').trim(),
    datos: datos,
    resumen: { p: r.p, perfil: r.perfil, decision: r.decision, bloqueado: r.bloqueos.length > 0, grupo: r.grupo,
      plan: s.plan, banda: s.banda, plazo: s.plazo, precio: s.precio, enganche: s.enganche,
      alt: a ? { plan: a.plan, banda: a.banda, plazo: a.plazo, precio: a.precio, enganche: a.enganche, p: a.p } : null },
    bitacora: _precalMotor.paraBitacora(r, ahora),
    registro: null
  };
  var lista = precalLista();
  lista.unshift(rec);
  if(!precalGuardarLista(lista)){ var m = document.getElementById('pc-guardar-msg'); if(m) m.textContent = 'No se pudo guardar en este teléfono'; return; }
  precalState.cli = {}; precalState.s = {}; precalState.res = null;
  precalState.filtro = 'pendientes'; precalState.abierto = rec.resumen.bloqueado ? null : rec.id; precalState.reg = {};
  if(rec.resumen.bloqueado) precalState.filtro = 'todas';
  precalIr('lista');
}

// ── Mis precalificaciones: registrar el resultado de AT&T ──
function _precalSub(x){
  var C = _precalMotor.config, r = x.resumen;
  var p = r.p !== null ? Math.round(r.p * 100) + '%' : 'No procede';
  var t = _precalCuando(x.fecha) + ' · ' + p + ' · ' + r.plan + ' · ' + precalEquipo(C, r.banda);
  if(x.registro){
    var R = { aprobado: 'Aprobada', otro: 'Aprobada con ' + (x.registro.plan || 'otro plan'), rechazado: 'Rechazada' };
    t += ' · ' + R[x.registro.resp];
  }
  return t;
}
function precalRegFijar(k, v){ precalState.reg[k] = v; _precalPintar(); }
function precalAbrirReg(id){
  precalState.abierto = precalState.abierto === id ? null : id;
  precalState.reg = {};
  _precalPintar();
}
function _precalOpciones(k, ops){
  var sel = precalState.reg[k];
  return '<div class="pc-chips">' + ops.map(function(o){
    return '<button type="button" class="pc-chip" aria-pressed="' + (sel === o[0]) + '" onclick="precalRegFijar(\'' + k + '\',\'' + o[0] + '\')">' + _precalEsc(o[1]) + '</button>';
  }).join('') + '</div>';
}
function _precalRegHTML(x){
  var C = _precalMotor.config, r = x.resumen, g = precalState.reg;
  var envios = [['pedido', 'Solicitado · ' + r.plan]];
  if(r.alt) envios.push(['alterna', 'Alterna · ' + r.alt.plan]);
  envios.push(['otro', 'Otra']);
  var h = '<div class="pc-reg"><div class="pc-q"><span>Solicitud ingresada</span>' + _precalOpciones('envio', envios) + '</div>';
  h += '<div class="pc-q"><span>Resultado de AT&amp;T</span>' + _precalOpciones('resp', [['aprobado', 'Aprobada'], ['otro', 'Aprobada con otro plan'], ['rechazado', 'Rechazada']]) + '</div>';
  if(g.resp === 'otro'){
    var e = precalEnvio(x, g.envio) || { precioEquipo: C.bandas[r.banda].precioRef };
    var bi = _precalMotor.bandaDePrecio(e.precioEquipo);
    h += '<div class="pc-q"><span>Plan aprobado</span>' + _precalOpciones('plan', C.bandas[bi].planes.map(function(p){ return [p, p]; })) + '</div>';
  }
  h += '<span class="hv3-msg" id="pc-reg-msg" role="alert"></span>';
  h += '<button type="button" class="hv3-btn" onclick="precalRegistrar(\'' + x.id + '\')">Guardar resultado</button></div>';
  return h;
}
function precalRegistrar(id){
  var g = precalState.reg, msg = document.getElementById('pc-reg-msg');
  if(!g.envio || !g.resp || (g.resp === 'otro' && !g.plan)){ if(msg) msg.textContent = 'Elige la solicitud y el resultado'; return; }
  var lista = precalLista(), x = lista.filter(function(y){ return y.id === id; })[0];
  if(!x) return;
  var e = precalEnvio(x, g.envio), filas = null;
  if(e){
    var resp = g.resp === 'otro' ? { contraoferta: { plan: g.plan, precioEquipo: e.precioEquipo, plazo: e.plazo, enganche: e.enganche } } : g.resp;
    try{ filas = _precalMotor.filasCalibracion(x.datos, e, resp, { hoy: new Date(x.fecha) }); }catch(err){ filas = null; }
  }
  x.registro = { envio: g.envio, resp: g.resp, plan: g.resp === 'otro' ? g.plan : null, fecha: new Date().toISOString(), filas: filas };
  x.bitacora.resultado = g.resp;
  if(!precalGuardarLista(lista)){ if(msg) msg.textContent = 'No se pudo guardar en este teléfono'; return; }
  precalState.abierto = null; precalState.reg = {};
  _precalPintar();
}
function _precalListaHTML(){
  var lista = precalLista(), pend = lista.filter(_precalPendiente);
  var ver = precalState.filtro === 'todas' ? lista : pend;
  var h = _precalTop('Mis precalificaciones', "precalIr('inicio')");
  h += '<div class="hv3-seg pc-seg" role="group" aria-label="Filtro">'
    + '<button type="button" aria-pressed="' + (precalState.filtro !== 'todas') + '" onclick="precalState.filtro=\'pendientes\';_precalPintar()">Pendientes · ' + pend.length + '</button>'
    + '<button type="button" aria-pressed="' + (precalState.filtro === 'todas') + '" onclick="precalState.filtro=\'todas\';_precalPintar()">Todas</button></div>';
  if(!ver.length) return h + '<div class="hv3-cred-vacio">' + (precalState.filtro === 'todas' ? 'Sin precalificaciones' : 'Sin pendientes') + '</div>';
  h += '<div class="pc-lista">';
  ver.forEach(function(x){
    var abierto = precalState.abierto === x.id && _precalPendiente(x);
    var cab = '<span class="pc-ini pc-c-' + x.resumen.perfil + '" role="img" aria-label="Perfil ' + x.resumen.perfil + '">' + x.resumen.perfil + '</span>'
      + '<span class="pc-item-t"><b>' + _precalEsc(x.nombre || 'Cliente sin nombre') + '</b><span>' + _precalEsc(_precalSub(x)) + '</span></span>';
    if(abierto) h += '<section class="pc-item abierto"><div class="pc-item-cab">' + cab + '</div>' + _precalRegHTML(x) + '</section>';
    else if(_precalPendiente(x)) h += '<button type="button" class="pc-item" onclick="precalAbrirReg(\'' + x.id + '\')"><span class="pc-item-cab">' + cab + PC_ICO_DER + '</span></button>';
    else h += '<div class="pc-item"><div class="pc-item-cab">' + cab + '</div></div>';
  });
  h += '</div>';
  return h;
}

// ═══ [v1.73.21] USO DE LA APP: CLICS POR HERRAMIENTA (panel Desarrollador) ════
// Diego quiere ver dónde se da más clic y qué herramientas no se usan.
// QUÉ SE GUARDA: solo cuántos clics recibió cada herramienta, por día, región y
// tienda. NO se guarda quién dio el clic, ni qué equipo, cliente o precio vio.
// CÓMO: cada clic suma en localStorage; al abrir la app un día nuevo se mandan
// los días anteriores en UNA escritura por día a /resumenes/uso_{fecha}_{región}
// (las reglas de /resumenes ya lo permiten, igual que el pre-registro).
// DC499W no se cuenta: sus pruebas no ensucian el dato.
// El panel lo ve solo DC499W (menú → Desarrollador).
// <uso-puro>
// [selector, clave, sección, etiqueta]. Gana la primera que coincide con el clic.
var USO_ZONAS = [
  ['[onclick^="abrirPlatSheet"]', 'ini_catalogo', 'Inicio', 'Catálogo'],
  ['[onclick="elegirPlataforma(\'servicio\')"]', 'ini_servicio', 'Inicio', 'Cotización de servicio'],
  ['.hv3-camp-card', 'ini_campana', 'Inicio', 'Campaña'],
  ['#momento-cards .hv3-tab', 'ini_mom_tab', 'Inicio', 'Equipos del momento · pestaña de plan'],
  ['#momento-cards .hv3-mcard', 'ini_mom_eq', 'Inicio', 'Equipos del momento · equipo'],
  ['#credito-cards .hv3-tab', 'ini_cred_tab', 'Inicio', 'Ajustados a crédito · pestaña de plan'],
  ['#credito-cards .hv3-mcard', 'ini_cred_eq', 'Inicio', 'Ajustados a crédito · equipo'],
  ['#reco-home .hv3-btn', 'ini_reco', 'Inicio', 'Recomendación · ver equipos'],
  ['#flash-card', 'ini_flash', 'Inicio', 'Ofertas flash'],
  ['#pmd-burger', 'menu_abrir', 'Menú', 'Abrir menú'],
  ['[onclick="pmdGo(\'perfil\')"]', 'menu_perfil', 'Menú', 'Perfil'],
  ['[onclick="pmdGo(\'momento\')"]', 'menu_momento', 'Menú', 'Equipos del momento'],
  ['[onclick="pmdGo(\'micatalogo\')"]', 'menu_micatalogo', 'Menú', 'Mi catálogo'],
  ['[onclick="pmdGo(\'topcomm\')"]', 'menu_topcomm', 'Menú', 'Top comisiones'],
  ['[onclick="pmdGo(\'descuentos\')"]', 'menu_descuentos', 'Menú', 'Descuentos'],
  ['[onclick="pmdGo(\'precal\')"]', 'menu_precal', 'Menú', 'Precalificar cliente'],
  ['[onclick="pmdGo(\'dash\')"]', 'menu_actividad', 'Menú', 'Actividad'],
  ['[onclick="pmdGo(\'calc\')"]', 'menu_calc', 'Menú', 'Calculadora'],
  ['[onclick="pmdGo(\'diag\')"]', 'menu_diag', 'Menú', 'Diagnóstico'],
  ['[onclick="pmdGo(\'accesos\')"]', 'menu_accesos', 'Menú', 'Accesos'],
  ['[onclick="pmdGo(\'vigencias\')"]', 'menu_vigencias', 'Menú', 'Vigencias'],
  ['[onclick="pmdGo(\'adopcion\')"]', 'menu_adopcion', 'Menú', 'Adopción'],
  ['#pmd-theme', 'menu_tema', 'Menú', 'Modo oscuro'],
  ['#pmd-desktop', 'menu_escritorio', 'Menú', 'Modo escritorio'],
  ['[onclick="pmdGo(\'refresh\')"]', 'menu_actualizar', 'Menú', 'Actualizar app'],
  ['[onclick="pmdGo(\'logout\')"]', 'menu_salir', 'Menú', 'Cerrar sesión'],
  ['#reco-res .hv3-compartir', 'reco_hoja', 'Recomendación', 'Hoja para WhatsApp'],
  ['#reco-res .hv3-rcard', 'reco_eq', 'Recomendación', 'Abrir equipo'],
  ['#reco-res .hv3-mas', 'reco_mas', 'Recomendación', 'Ver todos'],
  ['#reco-ctrl button', 'reco_filtros', 'Recomendación', 'Cambiar planes, plazo o marca'],
  ['[onclick^="setFilter"]', 'cat_marca', 'Catálogo', 'Filtro de marca'],
  ['#search-in', 'cat_buscar', 'Catálogo', 'Buscador'],
  ['#view-btn', 'cat_vista', 'Catálogo', 'Cambiar vista'],
  ['.d-card, .d-row', 'cat_eq', 'Catálogo', 'Abrir equipo'],
  ['[onclick^="goCompare"]', 'cat_comparar', 'Catálogo', 'Ver comparación'],
  ['#inv-btn', 'cat_inv_todos', 'Catálogo', 'Inventario · Todos los modelos'],
  ['#inv-tienda', 'cat_inv_tienda', 'Catálogo', 'Inventario · Cambiar tienda'],
  ['#hv2-disp-cta', 'ini_disponibilidad', 'Inicio', 'Disponibilidad'],
  ['.plan-chip', 'ficha_plan', 'Ficha', 'Elegir plan'],
  ['.plazo-btn', 'ficha_plazo', 'Ficha', 'Elegir plazo'],
  ['.storage-btn', 'ficha_cap', 'Ficha', 'Capacidad'],
  // [v1.73.23] Sin "Pestaña Planes": plan, plazo y precio quedan fijos arriba de la ficha.
  ['[onclick^="swTab(\'specs\'"]', 'ficha_t_specs', 'Ficha', 'Pestaña Especificaciones'],
  ['[onclick^="swTab(\'sell\'"]', 'ficha_t_argumentos', 'Ficha', 'Pestaña Argumentos'],
  ['[onclick^="swTab(\'sim\'"]', 'ficha_t_similares', 'Ficha', 'Pestaña Similares'],
  ['[onclick^="swTab(\'acc\'"]', 'ficha_t_accesorios', 'Ficha', 'Pestaña Accesorios'],
  ['[onclick^="swTab(\'tt\'"]', 'ficha_t_youtube', 'Ficha', 'Pestaña YouTube'],
  ['.tt-btn', 'ficha_video', 'Ficha', 'Ver video'],
  ['[onclick^="toggleAcc"]', 'ficha_accesorio', 'Ficha', 'Agregar accesorio'],
  ['#f-cmp-btn', 'ficha_comparar', 'Ficha', 'Agregar a comparar'],
  ['[onclick^="enviarCotizacion"]', 'ficha_cotizar', 'Ficha', 'Cotizar'],
  ['[onclick^="cotSetTipo"]', 'cot_tipo', 'Cotización', 'Tipo de operación'],
  ['#cot-port-switch', 'cot_port', 'Cotización', 'Portabilidad'],
  ['[onclick^="cotToggleSeguro"]', 'cot_seguro', 'Cotización', 'Seguro'],
  ['[onclick^="cotToggleControl"]', 'cot_control', 'Cotización', 'Control'],
  ['#comm-section', 'cot_comision', 'Cotización', 'Ver comisión'],
  ['[onclick^="cotSend()"]', 'cot_texto', 'Cotización', 'Enviar por texto'],
  ['[onclick^="cotSendImage"]', 'cot_imagen', 'Cotización', 'Generar imagen'],
  ['[onclick^="shareFlyerImage"]', 'cot_compartir', 'Cotización', 'Compartir imagen'],
  ['[onclick^="generateSpecsPDF"]', 'cot_pdf', 'Cotización', 'PDF de especificaciones'],
  ['[onclick^="svElegirPlan"]', 'sv_plan', 'Servicio', 'Elegir plan'],
  ['#sv-port', 'sv_port', 'Servicio', 'Portabilidad'],
  ['#sv-control', 'sv_control', 'Servicio', 'Control'],
  ['[onclick^="svEnviarTexto"]', 'sv_texto', 'Servicio', 'Enviar por texto'],
  ['[onclick^="svEnviarImagen"]', 'sv_imagen', 'Servicio', 'Generar imagen'],
  ['[onclick^="setTopCommPlan"]', 'top_plan', 'Top comisiones', 'Cambiar plan'],
  ['[onclick^="descSetPlan"], [onclick^="descSetPlazo"]', 'desc_filtro', 'Descuentos', 'Cambiar plan o plazo'],
  ['#s-calc input', 'calc_monto', 'Calculadora', 'Escribir presupuesto'],
  ['[onclick^="precalNueva"]', 'pc_nueva', 'Precalificación', 'Nueva precalificación'],
  ['[onclick^="precalCalcular"]', 'pc_calcular', 'Precalificación', 'Calcular'],
  ['[onclick^="precalGuardar"]', 'pc_guardar', 'Precalificación', 'Guardar'],
  ['[onclick^="precalRegistrar"]', 'pc_registrar', 'Precalificación', 'Registrar resultado de AT&T']
];
// Misma limpieza que los resúmenes de cotizaciones: sin . / [ ] $ # * ~ ` ni espacios.
function usoLlave(s){ return String(s || '').replace(/[\/\.\[\]\$#\*~`]/g, '_').replace(/\s+/g, '_'); }
function usoFechaLocal(d){
  d = d || new Date();
  return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
}
// Suma un clic al día en el registro local {dias:{AAAA-MM-DD:{clave:n}}}; guarda 14 días como máximo.
function usoSumar(reg, dia, clave){
  var r = (reg && reg.dias) ? reg : { dias: {} };
  var d = r.dias[dia] || (r.dias[dia] = {});
  d[clave] = (d[clave] || 0) + 1;
  var ds = Object.keys(r.dias).sort();
  while(ds.length > 14) delete r.dias[ds.shift()];
  return r;
}
// Documento de un día: por región (así ningún documento recibe a todo el país) y por tienda.
function usoDocumento(dia, conteos, region, tienda){
  var reg = String(region || '').trim(), tie = String(tienda || '').trim();
  var total = {}, porTienda = {};
  Object.keys(conteos).forEach(function(k){ if(conteos[k] > 0){ total[k] = conteos[k]; porTienda[k] = conteos[k]; } });
  var t = {}; t[usoLlave(tie || 'SIN TIENDA')] = porTienda;
  return { id: 'uso_' + dia + '_' + usoLlave(reg || 'SIN REGION'), data: { tipo: 'uso', fecha: dia, region: reg, total: total, tienda: t } };
}
// Suma los documentos del periodo con el filtro de región y tienda.
function usoAgregar(docs, f){
  f = f || {};
  var clics = {}, regiones = {}, tiendas = {}, dias = {}, total = 0;
  (docs || []).forEach(function(d){
    if(!d || d.tipo !== 'uso') return;
    if(f.desde && d.fecha < f.desde) return;
    if(f.hasta && d.fecha > f.hasta) return;
    var rk = d.region || 'SIN REGION';
    regiones[rk] = 1;
    if(f.region && rk !== f.region) return;
    Object.keys(d.tienda || {}).forEach(function(t){
      tiendas[t] = 1;
      if(f.tienda && t !== f.tienda) return;
      var m = d.tienda[t] || {};
      Object.keys(m).forEach(function(k){ clics[k] = (clics[k] || 0) + m[k]; total += m[k]; });
      dias[d.fecha] = 1;
    });
  });
  return { clics: clics, total: total, dias: Object.keys(dias).length,
    regiones: Object.keys(regiones).sort(), tiendas: Object.keys(tiendas).sort() };
}
// Periodos del panel en fechas locales AAAA-MM-DD.
function usoPeriodo(p, hoy){
  hoy = hoy || new Date();
  var y = hoy.getFullYear(), m = hoy.getMonth();
  if(p === 'mes') return { desde: usoFechaLocal(new Date(y, m, 1)), hasta: usoFechaLocal(hoy) };
  if(p === 'mespasado') return { desde: usoFechaLocal(new Date(y, m - 1, 1)), hasta: usoFechaLocal(new Date(y, m, 0)) };
  var d = new Date(y, m, hoy.getDate() - 6);
  return { desde: usoFechaLocal(d), hasta: usoFechaLocal(hoy) };
}
// </uso-puro>

var USO_CLICS_KEY = 'primemx_uso_clics_v1';
function usoLeerLocal(){ try{ var r = JSON.parse(localStorage.getItem(USO_CLICS_KEY) || 'null'); return (r && r.dias) ? r : { dias: {} }; }catch(e){ return { dias: {} }; } }
function usoGuardarLocal(r){ try{ localStorage.setItem(USO_CLICS_KEY, JSON.stringify(r)); }catch(e){} }
function usoContar(clave){
  try{
    if(typeof asesorData === 'undefined' || !asesorData || !asesorData.attuid) return;
    if(typeof _meEsSuper === 'function' && _meEsSuper()) return;   // DC499W no se cuenta
    usoGuardarLocal(usoSumar(usoLeerLocal(), usoFechaLocal(), clave));
  }catch(e){}
}
function usoZonaDe(el){
  if(!el || !el.closest) return null;
  for(var i = 0; i < USO_ZONAS.length; i++){ if(el.closest(USO_ZONAS[i][0])) return USO_ZONAS[i][1]; }
  return null;
}
if(typeof document !== 'undefined'){
  document.addEventListener('click', function(e){
    try{ var k = usoZonaDe(e.target); if(k) usoContar(k); }catch(err){}
  }, true);
}
// Manda los días anteriores a hoy (uno por escritura). Nunca rompe la app.
var _usoEnviando = false;
async function usoEnviar(){
  if(_usoEnviando) return;
  try{
    if(typeof asesorData === 'undefined' || !asesorData || !asesorData.attuid) return;
    if(!navigator.onLine) return;
    var reg = usoLeerLocal(), hoy = usoFechaLocal();
    var pend = Object.keys(reg.dias).filter(function(d){ return d < hoy && Object.keys(reg.dias[d]).length; }).sort();
    if(!pend.length) return;
    _usoEnviando = true;
    await loadFirebase();
    var region = (typeof regionCanon === 'function' && asesorData.region) ? regionCanon(asesorData.region) : (asesorData.region || '');
    var tienda = asesorData.tienda || asesorData.sucursal || '';
    for(var i = 0; i < pend.length; i++){
      var doc = usoDocumento(pend[i], reg.dias[pend[i]], region, tienda);
      var inc = function(o){ var r = {}; Object.keys(o).forEach(function(k){ r[k] = firestoreFns.increment(o[k]); }); return r; };
      var t = {}; Object.keys(doc.data.tienda).forEach(function(k){ t[k] = inc(doc.data.tienda[k]); });
      await firestoreFns.setDoc(firestoreFns.doc(firestoreDB, 'resumenes', doc.id),
        { tipo: 'uso', fecha: doc.data.fecha, region: doc.data.region, total: inc(doc.data.total), tienda: t }, { merge: true });
      var actual = usoLeerLocal(); delete actual.dias[pend[i]]; usoGuardarLocal(actual);
    }
  }catch(e){
    console.warn('[uso] clics no enviados:', e && e.message);   // se reintenta la próxima vez que abra
  }finally{ _usoEnviando = false; }
}

// ── Panel Desarrollador (solo DC499W) ──
function _usoPuedeVer(){ return (typeof _meEsSuper === 'function') && _meEsSuper(); }
function updateUsoClicsCard(){
  var card = document.getElementById('dev-home-card');
  if(card) card.style.display = _usoPuedeVer() ? 'flex' : 'none';
}
var usoPanel = { periodo: 'mes', region: '', tienda: '', docs: null, rango: '', error: '' };
// Lee los documentos de uso del rango (una lectura por día y región). Se puede sustituir en pruebas.
var usoLeerDocs = async function(desde, hasta){
  await loadFirebase();
  var col = firestoreFns.collection(firestoreDB, 'resumenes');
  var q = firestoreFns.query(col, firestoreFns.where(firestoreFns.documentId(), '>=', 'uso_' + desde),
    firestoreFns.where(firestoreFns.documentId(), '<=', 'uso_' + hasta + '_'));
  var out = []; (await firestoreFns.getDocs(q)).forEach(function(s){ out.push(s.data() || {}); });
  return out;
};
function usoAbrir(){
  if(!_usoPuedeVer()) return;
  show('s-uso');
  if(typeof invDevCargar === 'function') invDevCargar();   // [v1.73.26] inventario sin empatar
  usoCargar();
}
async function usoCargar(){
  var p = usoPeriodo(usoPanel.periodo), rango = p.desde + '|' + p.hasta;
  if(usoPanel.docs && usoPanel.rango === rango){ usoPintar(); return; }
  usoPanel.docs = null; usoPanel.error = ''; usoPanel.rango = rango;
  usoPintar();
  try{ usoPanel.docs = await usoLeerDocs(p.desde, p.hasta); }
  catch(e){ usoPanel.docs = []; usoPanel.error = 'No se pudo leer el uso: ' + ((e && e.message) || ''); }
  if(usoPanel.rango === rango) usoPintar();
}
function usoSetPeriodo(p){ usoPanel.periodo = p; usoCargar(); }
function usoSetRegion(r){ usoPanel.region = r; usoPanel.tienda = ''; usoPintar(); }
function usoSetTienda(t){ usoPanel.tienda = t; usoPintar(); }
function usoPintar(){
  var el = document.getElementById('uso-wrap');
  if(!el) return;
  var esc = function(t){ return String(t).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;'); };
  var nom = function(k){ return String(k).replace(/_/g, ' ').replace(/^PRM TDA /, ''); };   // nombre corto de tienda
  var h = '<div class="hv3-reco-top"><button type="button" class="hv3-atras" onclick="show(\'s-home\')" aria-label="Regresar">' + PC_ICO_ATRAS + '</button><h1>Uso de la app</h1></div>';
  if(typeof invDevHTML === 'function') h += invDevHTML();   // [v1.73.26]
  h += '<div class="hv3-seg uso-seg" role="group" aria-label="Periodo">';
  [['7d', '7 días'], ['mes', 'Este mes'], ['mespasado', 'Mes pasado']].forEach(function(o){
    h += '<button type="button" aria-pressed="' + (usoPanel.periodo === o[0]) + '" onclick="usoSetPeriodo(\'' + o[0] + '\')">' + o[1] + '</button>';
  });
  h += '</div>';
  if(!usoPanel.docs){ el.innerHTML = h + '<div class="hv3-cred-vacio">Cargando…</div>'; return; }
  var p = usoPeriodo(usoPanel.periodo);
  var todo = usoAgregar(usoPanel.docs, { desde: p.desde, hasta: p.hasta });
  var regTiendas = usoAgregar(usoPanel.docs, { desde: p.desde, hasta: p.hasta, region: usoPanel.region });
  var a = usoAgregar(usoPanel.docs, { desde: p.desde, hasta: p.hasta, region: usoPanel.region, tienda: usoPanel.tienda });
  var opR = '<option value="">Todas las regiones</option>' + todo.regiones.map(function(r){ return '<option value="' + esc(r) + '"' + (r === usoPanel.region ? ' selected' : '') + '>' + esc(r) + '</option>'; }).join('');
  var opT = '<option value="">Todas las tiendas</option>' + (usoPanel.region ? regTiendas.tiendas : []).map(function(t){ return '<option value="' + esc(t) + '"' + (t === usoPanel.tienda ? ' selected' : '') + '>' + esc(nom(t)) + '</option>'; }).join('');
  h += '<div class="uso-filtros">'
    + '<div class="hv3-pick"><span class="uso-sel">' + esc(usoPanel.region || 'Todas las regiones') + '</span>' + ICO_CHEVRON + '<select aria-label="Región" onchange="usoSetRegion(this.value)">' + opR + '</select></div>'
    + '<div class="hv3-pick' + (usoPanel.region ? '' : ' uso-off') + '"><span class="uso-sel">' + esc(usoPanel.tienda ? nom(usoPanel.tienda) : 'Todas las tiendas') + '</span>' + ICO_CHEVRON + '<select aria-label="Tienda" onchange="usoSetTienda(this.value)"' + (usoPanel.region ? '' : ' disabled') + '>' + opT + '</select></div></div>';
  if(usoPanel.error) h += '<p class="hv3-msg uso-err">' + esc(usoPanel.error) + '</p>';
  var usadas = USO_ZONAS.filter(function(z){ return a.clics[z[1]] > 0; }).length;
  h += '<div class="uso-resumen"><div><b>' + a.total.toLocaleString('es-MX') + '</b><span>clics</span></div><div><b>' + usadas + ' / ' + USO_ZONAS.length + '</b><span>herramientas con clics</span></div><div><b>' + a.dias + '</b><span>días con datos</span></div></div>';
  // [v1.73.22] Sin clics en el periodo también se listan todas las herramientas
  // (antes solo salía "Sin clics en el periodo" y no se veía cuáles).
  var max = Math.max.apply(null, USO_ZONAS.map(function(z){ return a.clics[z[1]] || 0; }));
  var secciones = [];
  USO_ZONAS.forEach(function(z){ if(secciones.indexOf(z[2]) < 0) secciones.push(z[2]); });
  // Más usadas: las 10 con más clics de todas las secciones.
  var top = USO_ZONAS.filter(function(z){ return a.clics[z[1]] > 0; }).sort(function(x, y){ return a.clics[y[1]] - a.clics[x[1]]; }).slice(0, 10);
  // La sección va debajo solo en "Más usadas"; dentro de su tarjeta sería repetirla.
  var fila = function(z, conSeccion){
    var n = a.clics[z[1]] || 0;
    return '<div class="uso-fila"><div class="uso-et"><b>' + esc(z[3]) + '</b>' + (conSeccion ? '<span>' + esc(z[2]) + '</span>' : '') + '</div><div class="uso-barra"><i style="width:' + (max ? (n * 100 / max).toFixed(1) : 0) + '%"></i></div><span class="uso-n">' + n.toLocaleString('es-MX') + '</span></div>';
  };
  if(top.length) h += '<section class="pc-card"><h2>Más usadas</h2>' + top.map(function(z){ return fila(z, true); }).join('') + '</section>';
  secciones.forEach(function(s){
    var zs = USO_ZONAS.filter(function(z){ return z[2] === s; }).sort(function(x, y){ return (a.clics[y[1]] || 0) - (a.clics[x[1]] || 0); });
    var con = zs.filter(function(z){ return a.clics[z[1]] > 0; });
    var sin = zs.filter(function(z){ return !(a.clics[z[1]] > 0); });
    h += '<section class="pc-card"><div class="pc-cab"><h2>' + esc(s) + '</h2><span class="pc-sub">' + con.reduce(function(t, z){ return t + a.clics[z[1]]; }, 0).toLocaleString('es-MX') + ' clics</span></div>';
    h += con.map(function(z){ return fila(z, false); }).join('');
    if(sin.length) h += '<div class="uso-sin"><span>Sin clics</span>' + sin.map(function(z){ return '<em>' + esc(z[3]) + '</em>'; }).join('') + '</div>';
    h += '</section>';
  });
  h += '<p class="uso-nota">Datos hasta el día anterior · sin datos de personas</p>';
  el.innerHTML = h;
}

// ═══ [v1.73.26] INVENTARIO POR TIENDA (Bajío) ══════════════════════════════════
// Copiloto lee cada día el correo de existencias y lo manda a la Cloud Function
// recibirExistencias, que escribe existencias/{org} (una tienda) y existencias/_meta.
// En el catálogo, quien tiene inventario de su tienda ve primero lo que hay en ella;
// el botón "Todos los modelos" muestra el catálogo completo. Cada equipo con piezas
// lleva su etiqueta ("3 pzas"). Se lee una vez por sesión: _meta y la tienda elegida.
// <inv-puro>
// Excepciones para los modelos del correo que no empatan solos con el catálogo.
// La llave es el modelo como viene en el correo (el 4G/5G, espacios y acentos no
// importan); el valor, el id del catálogo (o una lista de ids). null = no está en
// el catálogo a propósito: deja de salir como "sin empatar" en Desarrollador.
var INV_ALIAS = {
  // [v1.73.30] Inventario de Bajío del 28 nov.
  // El correo nombra el equipo junto con su regalo; en el catálogo es el paquete.
  'XIAOMI 17T PRO REDMI PAD 2 512GB 5G': 'x17tpro',
  // El catálogo lo nombra con su paquete ("Oppo Reno14 BDL Headphones").
  'OPPO RENO14 512GB 5G': 'opreno14',
  // El correo no trae la capacidad; el catálogo solo tiene la de 512 GB.
  'OPPO FIND X9 PRO 5G': 'opfindx9pro',
  // Fuera del catálogo por decisión (Samsung excluidos).
  'SAMSUNG GALAXY S26 PLUS 512GB': null,
  'SAMSUNG GALAXY A56 256GB': null,
  'SAMSUNG GALAXY A26 128GB': null,
  'SAMSUNG GALAXY A35 128GB': null,
  'SAMSUNG GALAXY A36 128GB': null,
  // [v1.73.31] Modelos que el catálogo no maneja (Diego, 28 nov): se callan en Desarrollador.
  // Siguen visibles a propósito los que el catálogo tiene en otra capacidad (Moto G47 256,
  // Reno 13 512, Galaxy A37 256, Xiaomi 15T 512, Redmi Note 15 Pro 512).
  'OPPO RENO13 PRO 512GB': null,
  'HONOR MAGIC7 LITE BDL 512GB': null,
  'XIAOMI REDMI 14T 512GB': null,
  'OPPO FIND X8 PRO 512GB': null,
  'XIAOMI REDMI NOTE 14 PRO 256GB': null,
  'APPLE IPHONE 13 128GB': null,
  'HONOR 400 512GB': null,
  'XIAOMI REDMI NOTE 14 256GB': null,
  'MOTOROLA MOTO G15 256GB': null,
  'HONOR 400 LITE 256GB': null,
  'SAMSUNG GALAXY S25 EDGE 256GB': null,
  'HONOR X6A 128GB': null,
  'XIAOMI REDMI 14C 128GB': null,
  'APPLE IPHONE 14 128GB': null,
  'APPLE IPHONE 16 PRO MAX 256GB': null,
  'GOOGLE PIXEL 9A 128GB': null,
  'HONOR 90 256GB': null,
  'HONOR X5 32GB': null,
  'HONOR X6B 256GB': null,
  'HONOR X7C 256GB': null,
  'HONOR X8C 512GB': null,
  'MOTOROLA EDGE 50 512GB': null,
  'MOTOROLA G54 256GB': null,
  'MOTOROLA G84 256GB': null,
  'OPPO A38 128GB': null,
  'OPPO A40 256GB': null,
  'OPPO A78 256GB': null,
  'OPPO A80 256GB': null,
  'OPPO RENO 10 256GB': null,
  'OPPO RENO 11 256GB': null,
  'SAMSUNG GALAXY A15 128GB': null,
  'SAMSUNG GALAXY A54 128GB': null,
  'XIAOMI NOTE 13 256GB': null,
  'XIAOMI NOTE 13 PRO 256GB': null
};
var INV_MESES = ['ene','feb','mar','abr','may','jun','jul','ago','sep','oct','nov','dic'];
function invSinAcentos(s){ return String(s == null ? '' : s).normalize('NFD').replace(/[̀-ͯ]/g, ''); }
// "PRM TDA León Centro" → "LEON CENTRO": mayúsculas, sin acentos ni "PRM TDA".
function invClaveTienda(s){
  return invSinAcentos(s).toUpperCase().replace(/[^A-Z0-9]+/g, ' ').trim().replace(/^PRM TDA(\s+|$)/, '').replace(/\s+/g, ' ');
}
// [v1.73.28] Nombre para mostrar: también sin "PRM" suelto ("PRM PLAZA FRAGARIA" → "PLAZA
// FRAGARIA"). Solo para mostrar: para emparejar se sigue usando invClaveTienda.
function invNombreTienda(s){ return invClaveTienda(s).replace(/^PRM(\s+|$)/, '') || invClaveTienda(s); }
// [v1.73.32] Disponibilidad: cada equipo del catálogo con piezas, con las tiendas propias
// aparte del resto de la región, de más a menos piezas. docs: [{org, tienda, porId, colores}].
function invDisponibilidad(docs, propias, q, cat){
  var ws = invSinAcentos(q).toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim().split(' ').filter(Boolean);
  var esP = {}; (propias || []).forEach(function(o){ esP[o] = 1; });
  var orden = function(a, b){ return (b.cant - a.cant) || (a.nombre < b.nombre ? -1 : a.nombre > b.nombre ? 1 : 0); };
  var suma = function(l){ return l.reduce(function(s, f){ return s + f.cant; }, 0); };
  var out = [];
  (cat || []).forEach(function(d){
    var txt = invSinAcentos(d.brand + ' ' + d.name + ' ' + d.storage).toLowerCase();
    if(!ws.every(function(w){ return txt.indexOf(w) >= 0; })) return;
    var tus = [], resto = [];
    (docs || []).forEach(function(x){
      var n = (x.porId || {})[d.id] || 0;
      if(!n) return;
      (esP[x.org] ? tus : resto).push({ org: x.org, nombre: invNombreTienda(x.tienda), cant: n, colores: (x.colores || {})[d.id] || [] });
    });
    if(!tus.length && !resto.length) return;
    tus.sort(orden); resto.sort(orden);
    out.push({ id: d.id, totTus: suma(tus), totResto: suma(resto), tus: tus, resto: resto });
  });
  return out.sort(function(a, b){ return (b.totTus - a.totTus) || (b.totResto - a.totResto); });
}
// Tiendas de la hoja: por nombre, y con buscador (todas las palabras, sin acentos).
function invFiltrarTiendas(lista, q){
  var ws = invSinAcentos(q).toUpperCase().replace(/[^A-Z0-9]+/g, ' ').trim().split(' ').filter(Boolean);
  return (lista || []).map(function(t){ return { org: t.org, nombre: invNombreTienda(t.tienda) }; })
    .filter(function(t){ return ws.every(function(w){ return t.nombre.indexOf(w) >= 0; }); })
    .sort(function(a, b){ return a.nombre < b.nombre ? -1 : a.nombre > b.nombre ? 1 : 0; });
}
// Marca + modelo + GB, sin red (4G/5G), sin espacios ni signos. "GALAXY" se quita
// porque el catálogo a veces lo trae ("Samsung Galaxy A27") y a veces no ("Samsung A17").
function invClaveModelo(s){
  var x = ' ' + invSinAcentos(s).toUpperCase() + ' ';
  // [v1.73.30] "MOTO" también se quita: el catálogo dice "Moto Edge 70" y el correo
  // "MOTOROLA EDGE 70" (y a veces "MOTOROLA MOTO G47").
  x = x.replace(/(\d+)\s*GB\b/g, '$1').replace(/\b[45]G\b/g, ' ').replace(/\bGALAXY\b/g, ' ').replace(/\bMOTO\b/g, ' ');
  return x.replace(/[^A-Z0-9]/g, '');
}
// [v1.73.30] Claves del equipo del catálogo:
//  - el nombre hasta " + " (paquetes con regalo: "Moto G77 + Moto Buds 2" es el G77;
//    el correo trae el equipo base);
//  - una clave por capacidad cuando el catálogo trae varias ("128 GB / 256 GB");
//  - lo que va después de "·" se queda: "256 GB · 12 GB RAM" es otra versión que el
//    correo no distingue, y no debe tomar las piezas de la normal.
function invClavesEquipo(d){
  var marca = invSinAcentos(d && d.brand).toUpperCase().trim();
  var nombre = invSinAcentos(d && d.name).toUpperCase().trim().split(' + ')[0].trim();
  if(marca && nombre.indexOf(marca + ' ') === 0) nombre = nombre.slice(marca.length + 1);
  var caps = String((d && d.storage) || '').split('/').map(function(x){ return x.trim(); });
  var ks = [];
  caps.forEach(function(c){ var k = invClaveModelo(marca + ' ' + nombre + ' ' + c); if(k && ks.indexOf(k) < 0) ks.push(k); });
  return ks;
}
function invClaveEquipo(d){ return invClavesEquipo(d)[0] || ''; }
// Red del modelo (4G/5G), solo para desempatar: el catálogo tiene dos equipos que
// difieren solo en eso (Oppo A5 Pro 4G y 5G).
function invRed(s){ var m = invSinAcentos(s).toUpperCase().match(/\b([45]G)\b/); return m ? m[1] : ''; }
// clave → [{id, red}] del catálogo (normalmente uno).
function invIndice(cat){
  var idx = {};
  (cat || []).forEach(function(d){ invClavesEquipo(d).forEach(function(k){ (idx[k] = idx[k] || []).push({ id: d.id, red: invRed(d.name) }); }); });
  return idx;
}
// Equipos de una tienda → piezas por id del catálogo y lo que no empató.
// [v1.73.27] Colores que trae el inventario: tono válido "#RRGGBB" o null (punto gris).
var INV_TONO_GRIS = '#C7C7CC';
function invTono(t){ var s = String(t == null ? '' : t).trim(); return /^#[0-9A-Fa-f]{6}$/.test(s) ? s.toUpperCase() : null; }
// Luminancia relativa (0 negro, 1 blanco) para darle borde al blanco y, en oscuro, al negro.
function invLum(hex){
  var h = invTono(hex) || INV_TONO_GRIS;
  var c = [1, 3, 5].map(function(i){ var v = parseInt(h.substr(i, 2), 16) / 255; return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); });
  return 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2];
}
// Nombre corto del color, sin prefijo: "Midnight Black" → "Black", "Black Titanium" →
// "Black", "Negro Medianoche" → "Negro". Busca la palabra de color (inglés o español);
// el material (Titanium/Titanio) solo si no hay otra. Sin palabra conocida, el nombre completo.
var INV_COLOR_BASE = ['BLACK','WHITE','BLUE','GREEN','PINK','PURPLE','GRAY','GREY','SILVER','GOLD','RED','ORANGE','YELLOW','VIOLET',
  'LAVENDER','BEIGE','BROWN','CREAM','MINT','TEAL','NAVY','CORAL','BRONZE','NEGRO','BLANCO','AZUL','VERDE','ROSA','MORADO','GRIS',
  'PLATA','PLATEADO','DORADO','ORO','ROJO','NARANJA','AMARILLO','VIOLETA','LILA','LAVANDA','CAFE','CREMA','MENTA','BRONCE'];
var INV_COLOR_MATERIAL = ['TITANIUM','TITANIO','GRAPHITE','GRAFITO'];
function invColorCorto(nombre){
  var w = String(nombre == null ? '' : nombre).trim().split(/\s+/);
  var k = function(x){ return invSinAcentos(x).toUpperCase().replace(/[^A-Z]/g, ''); };
  for(var i = w.length - 1; i >= 0; i--) if(INV_COLOR_BASE.indexOf(k(w[i])) >= 0) return w[i];
  for(var j = w.length - 1; j >= 0; j--) if(INV_COLOR_MATERIAL.indexOf(k(w[j])) >= 0) return w[j];
  return w.join(' ');
}
// Fila de colores: punto con su tono + nombre + piezas. cols = [{color, tono, cant}].
// corto: nombre sin prefijo; si dos colores del equipo quedan igual ("Sky Blue" y "Deep
// Blue"), esos dos van con su nombre completo para no confundirlos.
function invColoresHTML(cols, clase, corto){
  if(!cols || !cols.length) return '';
  var esc = function(t){ return String(t).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;'); };
  var nom = cols.map(function(c){ return corto ? invColorCorto(c.color) : String(c.color); });
  var rep = {}; nom.forEach(function(n){ var u = n.toUpperCase(); rep[u] = (rep[u] || 0) + 1; });
  return '<div class="inv-cols' + (clase ? ' ' + clase : '') + '">' + cols.map(function(c, i){
    var t = invTono(c.tono) || INV_TONO_GRIS, l = invLum(t), n = rep[nom[i].toUpperCase()] > 1 ? String(c.color) : nom[i];
    return '<span class="inv-col"><i class="inv-dot' + (l > 0.5 ? ' claro' : l < 0.03 ? ' oscuro' : '') + '" style="background:' + t + '" aria-hidden="true"></i>'
      + '<span class="inv-col-n">' + esc(n) + '</span><b>' + (Number(c.cant) || 0) + '</b></span>';
  }).join('') + '</div>';
}
function invEmparejar(equipos, idx, alias){
  var al = {};
  Object.keys(alias || {}).forEach(function(m){ al[invClaveModelo(m)] = alias[m]; });
  var porId = {}, sin = [], acum = {};
  (equipos || []).forEach(function(e){
    var cant = Number(e && e.cant) || 0, k = invClaveModelo(e && e.modelo), ids;
    if(Object.prototype.hasOwnProperty.call(al, k)){
      if(al[k] == null) return;                       // fuera del catálogo a propósito
      ids = [].concat(al[k]);
    } else {
      var c = idx[k] || [], red = invRed(e && e.modelo);
      // Dos equipos con la misma clave: decide la red que trae el correo.
      if(c.length > 1 && red){ var r = c.filter(function(x){ return x.red === red; }); if(r.length) c = r; }
      ids = c.map(function(x){ return x.id; });
    }
    if(!ids || !ids.length){ sin.push({ modelo: String(e && e.modelo || ''), cant: cant }); return; }
    ids.forEach(function(id){
      porId[id] = (porId[id] || 0) + cant;
      // [v1.73.27] Colores por equipo del catálogo, juntos por nombre (4G y 5G, alias…).
      if(!Array.isArray(e.colores)) return;
      var m = acum[id] || (acum[id] = {});
      e.colores.forEach(function(c){
        var n = Number(c && c.cant) || 0, nombre = String(c && c.color || '').trim();
        if(n <= 0 || !nombre) return;
        var x = m[nombre.toUpperCase()] || (m[nombre.toUpperCase()] = { color: nombre, tono: null, cant: 0 });
        x.cant += n;
        if(!x.tono) x.tono = invTono(c.tono);
      });
    });
  });
  // Solo si los colores suman las piezas del equipo; si no (uno de sus modelos vino sin
  // colores), ese equipo se ve sin colores. De más piezas a menos.
  var colores = {};
  Object.keys(acum).forEach(function(id){
    var l = Object.keys(acum[id]).map(function(k){ return acum[id][k]; });
    if(l.reduce(function(s, c){ return s + c.cant; }, 0) !== porId[id]) return;
    colores[id] = l.sort(function(a, b){ return (b.cant - a.cant) || (a.color < b.color ? -1 : a.color > b.color ? 1 : 0); });
  });
  return { porId: porId, sin: sin, colores: colores };
}
// Tiendas del inventario que ve cada quien. lista = _meta.listaTiendas.
// Asesor y gerente: la suya. Regional: las suyas (tiendasAsignadas) y la propia.
// Director: todas si su región es la del inventario. Director nacional y DC499W: todas.
function invTiendasVisibles(lista, u){
  lista = Array.isArray(lista) ? lista : [];
  if(u.global) return lista.slice();
  if(u.rol === 'director') return (u.regiones || []).indexOf(u.regionInv) >= 0 ? lista.slice() : [];
  var claves = [u.tienda].concat(u.rol === 'regional' ? (u.tiendasAsignadas || []) : []).map(invClaveTienda).filter(Boolean);
  return lista.filter(function(t){ return claves.indexOf(t.clave || invClaveTienda(t.tienda)) >= 0; });
}
function invFechaCorta(iso){
  var p = String(iso || '').slice(0, 10).split('-');
  if(p.length !== 3 || !INV_MESES[parseInt(p[1], 10) - 1]) return '';
  return parseInt(p[2], 10) + ' ' + INV_MESES[parseInt(p[1], 10) - 1];
}
function invPzas(n){ return n + (n === 1 ? ' pza' : ' pzas'); }
// Desarrollador: modelos sin empatar de todas las tiendas, con piezas y en cuántas tiendas.
function invSinEmpatar(docs, idx, alias){
  var m = {};
  (docs || []).forEach(function(d){
    invEmparejar(d.equipos, idx, alias).sin.forEach(function(s){
      var r = m[s.modelo] || (m[s.modelo] = { modelo: s.modelo, pzas: 0, tiendas: 0 });
      r.pzas += s.cant; r.tiendas++;
    });
  });
  return Object.keys(m).map(function(k){ return m[k]; }).sort(function(a, b){ return (b.pzas - a.pzas) || (a.modelo < b.modelo ? -1 : 1); });
}
// </inv-puro>

// Estado de la sesión. meta: undefined = sin leer; null = no hay inventario.
var invEstado = { de: '', meta: undefined, cargando: null, tiendas: [], org: '', docs: {}, todos: false, leidoTs: 0 };
// Lecturas de Firestore (se sustituyen en pruebas).
var invLeer = async function(id){
  await loadFirebase();
  var s = await firestoreFns.getDoc(firestoreFns.doc(firestoreDB, 'existencias', id));
  return s.exists() ? (s.data() || null) : null;
};
var invLeerTodos = async function(){
  await loadFirebase();
  var out = [];
  (await firestoreFns.getDocs(firestoreFns.collection(firestoreDB, 'existencias'))).forEach(function(s){ if(s.id !== '_meta') out.push(s.data() || {}); });
  return out;
};
var _invIdx = null;
function invIdx(){ return _invIdx || (_invIdx = invIndice(CAT.ios.concat(CAT.android))); }
// [v1.73.31] El inventario llega a media mañana y casi nadie cierra la app: al abrir el
// catálogo, si ya pasaron 30 min, se vuelve a leer _meta (una lectura). Solo si llegó un
// envío nuevo (otro "recibido") se vuelven a leer las tiendas.
var INV_REVISAR_MS = 30 * 60 * 1000;
function invCargar(){
  var yo = _meAttuid();
  if(invEstado.de !== yo){
    invEstado = { de: yo, meta: undefined, cargando: null, tiendas: [], org: '', docs: {}, todos: false, leidoTs: 0 };
    if(typeof dispPintarBoton === 'function') dispPintarBoton();
  }
  if(invEstado.cargando) return invEstado.cargando;
  if(!yo) return Promise.resolve(null);
  if(invEstado.meta !== undefined && Date.now() - (invEstado.leidoTs || 0) < INV_REVISAR_MS) return Promise.resolve(invEstado.meta);
  invEstado.cargando = (async function(){
    try{
      var meta = await invLeer('_meta');
      invEstado.leidoTs = Date.now();
      if(invEstado.meta && (!meta || meta.recibido !== invEstado.meta.recibido)) invEstado.docs = {};
      invEstado.meta = meta || null;
      if(!meta || !Array.isArray(meta.listaTiendas)){ invEstado.tiendas = []; return null; }
      var u = { rol: _meRol(), tienda: (asesorData && (asesorData.tienda || asesorData.sucursal)) || '', tiendasAsignadas: _meTiendas(),
        regiones: _misRegiones(), global: _meEsGlobal(), regionInv: regionCanon(meta.region || '') };
      invEstado.tiendas = invTiendasVisibles(meta.listaTiendas, u);
      var mia = invClaveTienda(u.tienda);
      var propia = invEstado.tiendas.filter(function(t){ return t.clave === mia; })[0];
      // Sin tienda propia en la lista: la primera por nombre, como aparece en la hoja.
      // Al revisar de nuevo se queda la tienda que ya tenía elegida.
      var sigue = invEstado.org && invEstado.tiendas.some(function(t){ return t.org === invEstado.org; });
      if(!sigue) invEstado.org = (propia || invFiltrarTiendas(invEstado.tiendas, '')[0] || {}).org || '';
      if(invEstado.org) await invDoc(invEstado.org);
      return meta;
    }catch(e){
      console.warn('[inventario]', e && e.message);
      invEstado.leidoTs = Date.now();
      if(invEstado.meta === undefined){ invEstado.meta = null; invEstado.tiendas = []; invEstado.org = ''; }
      return invEstado.meta;
    }finally{
      invEstado.cargando = null;
      if(typeof dispPintarBoton === 'function') dispPintarBoton();
    }
  })();
  return invEstado.cargando;
}
// [v1.73.32] DISPONIBILIDAD (regional, director, director nacional y DC499W, con tiendas
// en el inventario): busca un equipo y ve en qué tiendas hay, las suyas arriba y el resto
// de la región abajo. Lee todas las tiendas en una sola consulta, una vez por envío.
var invDisp = { recibido: null, docs: null, cargando: null, error: false };
var dispAbiertos = {}, dispTodo = {};
function dispPuede(){ return (_meEsGlobal() || ['regional', 'director'].indexOf(_meRol()) >= 0) && invEstado.tiendas.length > 0; }
function dispPintarBoton(){ var b = document.getElementById('hv2-disp-cta'); if(b) b.hidden = !dispPuede(); }
async function dispDocs(){
  await invCargar();
  var meta = invEstado.meta;
  if(!meta) return [];
  if(invDisp.docs && invDisp.recibido === meta.recibido) return invDisp.docs;
  if(invDisp.cargando) return invDisp.cargando;
  invDisp.cargando = (async function(){
    try{
      var todos = await invLeerTodos(), idx = invIdx();
      invDisp.docs = todos.map(function(d){ var e = invEmparejar(d.equipos, idx, INV_ALIAS); return { org: d.org, tienda: d.tienda, porId: e.porId, colores: e.colores }; });
      invDisp.recibido = meta.recibido; invDisp.error = false;
    }catch(e){ console.warn('[disponibilidad]', e && e.message); invDisp.error = true; }
    finally{ invDisp.cargando = null; }
    return invDisp.docs || [];
  })();
  return invDisp.cargando;
}
async function dispAbrir(){
  var ov = document.getElementById('disp-sheet'), q = document.getElementById('disp-busca'), r = document.getElementById('disp-res');
  if(!ov) return;
  if(q) q.value = '';
  dispAbiertos = {}; dispTodo = {};
  if(r) r.innerHTML = '<div class="inv-vacio">Cargando…</div>';
  ov.classList.add('open');
  await dispDocs();
  dispPintar();
}
function dispCerrar(e){
  if(e && e.target && !(e.target.classList && e.target.classList.contains('hv2-sheet-overlay'))) return;
  var ov = document.getElementById('disp-sheet');
  if(ov) ov.classList.remove('open');
}
function dispRegion(){
  var r = String((invEstado.meta && invEstado.meta.region) || '').toUpperCase();
  var m = { BAJIO: 'Bajío', PACIFICO: 'Pacífico', 'SUR PENINSULA': 'Sur Península' };
  return m[r] || (r.charAt(0) + r.slice(1).toLowerCase());
}
function dispToggle(id){ dispAbiertos[id] = !dispAbiertos[id]; dispPintar(); }
function dispMas(id){ dispTodo[id] = true; dispPintar(); }
function dispPintar(){
  var res = document.getElementById('disp-res'), q = document.getElementById('disp-busca');
  if(!res) return;
  var esc = function(t){ return String(t).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;'); };
  var cat = CAT.ios.concat(CAT.android);
  var lista = invDisponibilidad(invDisp.docs || [], invEstado.tiendas.map(function(t){ return t.org; }), q ? q.value : '', cat);
  if(!lista.length){ res.innerHTML = '<div class="inv-vacio">' + (invDisp.error && !invDisp.docs ? 'No se pudo cargar. Revisa tu conexión.' : 'Sin resultados') + '</div>'; return; }
  var reg = dispRegion(), auto = lista.length <= 2;
  var fila = function(f){ return '<div class="disp-fila"><b>' + esc(f.nombre) + '</b>' + (f.colores.length ? invColoresHTML(f.colores, 'disp-cols', true) : '<span class="disp-pz">' + invPzas(f.cant) + '</span>') + '</div>'; };
  res.innerHTML = lista.slice(0, 60).map(function(x){
    var d = cat.filter(function(e){ return e.id === x.id; })[0] || {};
    var abierta = auto || !!dispAbiertos[x.id];
    var resumen = x.totTus ? invPzas(x.totTus) + ' en tus tiendas' + (x.totResto ? ' · ' + x.totResto + ' en ' + reg : '') : invPzas(x.totResto) + ' en ' + reg;
    var h = '<div class="disp-card' + (abierta ? ' abierta' : '') + '"><button type="button" class="disp-cab" aria-expanded="' + abierta + '" data-id="' + esc(x.id) + '" onclick="dispToggle(this.dataset.id)">'
      + '<span class="disp-foto">' + imgI(x.id, '') + '</span><span class="disp-txt"><b>' + esc(d.name || '') + '</b><span>' + esc(d.storage || '') + ' · ' + resumen + '</span></span>'
      + '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M6 9l6 6 6-6"/></svg></button>';
    if(abierta){
      h += '<div class="disp-sec"><div class="disp-sec-t">Tus tiendas</div>' + (x.tus.length ? x.tus.map(fila).join('') : '<div class="disp-nada">Sin piezas</div>') + '</div>';
      if(x.resto.length){
        var ver = dispTodo[x.id] ? x.resto : x.resto.slice(0, 5);
        h += '<div class="disp-sec"><div class="disp-sec-t">Resto de ' + esc(reg) + '</div>' + ver.map(fila).join('')
          + (ver.length < x.resto.length ? '<button type="button" class="disp-mas" data-id="' + esc(x.id) + '" onclick="dispMas(this.dataset.id)">Ver las ' + x.resto.length + '</button>' : '') + '</div>';
      }
    }
    return h + '</div>';
  }).join('');
}
// Una lectura por tienda en la sesión.
async function invDoc(org){
  if(Object.prototype.hasOwnProperty.call(invEstado.docs, org)) return invEstado.docs[org];
  var d = null;
  try{ d = await invLeer(org); }catch(e){ d = null; }
  var emp = d ? invEmparejar(d.equipos, invIdx(), INV_ALIAS) : null;
  invEstado.docs[org] = d ? Object.assign({}, d, { porId: emp.porId, colores: emp.colores }) : null;
  return invEstado.docs[org];
}
function invActual(){ return invEstado.org ? (invEstado.docs[invEstado.org] || null) : null; }
function invCant(id){ var d = invActual(); return (d && d.porId && d.porId[id]) || 0; }
// [v1.73.27] Colores del equipo en la tienda elegida ([] si el inventario no los trae).
function invColores(id){ var d = invActual(); return (d && d.colores && d.colores[id]) || []; }
// Ficha: al pie del encabezado, en un renglón discreto, la tienda y cada color sin prefijo
// con sus piezas (sin total: es la suma). Solo si hay piezas y colores.
function invFichaHTML(id){
  var d = invActual(), n = invCant(id), cols = invColores(id);
  if(!d || !n || !cols.length) return '';
  var esc = function(t){ return String(t).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;'); };
  return '<div class="fx-inv" role="group" aria-label="Colores en la tienda"><span class="fx-inv-t">' + esc(invNombreTienda(d.tienda)) + '</span>'
    + invColoresHTML(cols, 'fx-inv-cols', true) + '</div>';
}
function invFiltrando(){ return !!invActual() && !invEstado.todos; }
// Botón, selector de tienda y fecha arriba del catálogo.
function invPintarControles(){
  var btn = document.getElementById('inv-btn'), info = document.getElementById('inv-info');
  var sel = document.getElementById('inv-tienda'), selN = document.getElementById('inv-tienda-n'), fecha = document.getElementById('inv-fecha');
  if(!btn || !info) return;
  var d = invActual(), hay = invEstado.tiendas.length > 0;
  btn.hidden = !d;
  btn.setAttribute('aria-pressed', String(!!invEstado.todos));
  // Con el botón al lado, el buscador se angosta: texto corto para que no se corte.
  var bus = document.getElementById('search-in');
  if(bus) bus.placeholder = d ? 'Buscar equipo...' : 'Buscar equipo o marca...';
  info.hidden = !hay;
  // Selector para quien ve más de una tienda (regional, director, nacional).
  var conSelector = invEstado.tiendas.length > 1 || ['regional', 'director', 'director_nacional'].indexOf(_meRol()) >= 0;
  if(sel) sel.hidden = !(hay && conSelector);
  var actual = invEstado.tiendas.filter(function(t){ return t.org === invEstado.org; })[0];
  if(selN) selN.textContent = actual ? invNombreTienda(actual.tienda) : '';
  if(sel) sel.setAttribute('aria-label', 'Tienda: ' + (actual ? invNombreTienda(actual.tienda) : ''));
  if(fecha) fecha.textContent = d ? 'Inventario al ' + invFechaCorta(d.fecha) : (hay ? 'Sin inventario de esta tienda' : '');
}
function invAlternar(){
  invEstado.todos = !invEstado.todos;
  invPintarControles();
  renderDevs();
}
// [v1.73.28] Hoja para escoger tienda, con buscador cuando son más de 5.
function invAbrirTiendas(){
  var ov = document.getElementById('inv-sheet'), q = document.getElementById('inv-busca'), w = document.getElementById('inv-busca-wrap');
  if(!ov) return;
  if(q) q.value = '';
  if(w) w.hidden = invEstado.tiendas.length <= 5;
  var hoja = ov.querySelector('.inv-sheet');
  if(hoja) hoja.classList.toggle('con-busca', invEstado.tiendas.length > 5);
  invPintarTiendas();
  ov.classList.add('open');
  var l = document.getElementById('inv-lista'), s = l && l.querySelector('.inv-opc.sel');
  if(s) s.scrollIntoView({ block: 'center' });
}
function invCerrarTiendas(e){
  if(e && e.target && !(e.target.classList && e.target.classList.contains('hv2-sheet-overlay'))) return;
  var ov = document.getElementById('inv-sheet');
  if(ov) ov.classList.remove('open');
}
function invPintarTiendas(){
  var l = document.getElementById('inv-lista'), q = document.getElementById('inv-busca');
  if(!l) return;
  var esc = function(t){ return String(t).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;'); };
  var ts = invFiltrarTiendas(invEstado.tiendas, q ? q.value : '');
  if(!ts.length){ l.innerHTML = '<div class="inv-vacio">Sin resultados</div>'; return; }
  l.innerHTML = '<div class="inv-grupo">' + ts.map(function(t){
    var on = t.org === invEstado.org;
    return '<button type="button" class="inv-opc' + (on ? ' sel' : '') + '" role="option" aria-selected="' + on + '" data-org="' + esc(t.org) + '" onclick="invElegirTienda(this.dataset.org)"><span>' + esc(t.nombre) + '</span>'
      + (on ? '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5 12.5l4.5 4.5L19 7.5"/></svg>' : '') + '</button>';
  }).join('') + '</div>';
}
function invElegirTienda(org){
  var ov = document.getElementById('inv-sheet');
  if(ov) ov.classList.remove('open');
  if(org && org !== invEstado.org) invElegir(org);
}
async function invElegir(org){
  invEstado.org = org;
  invPintarControles();
  await invDoc(org);
  invPintarControles();
  renderDevs();
}
// Al abrir el catálogo: por default, lo que hay en la tienda.
function invAlAbrirCatalogo(){
  invEstado.todos = false;
  invPintarControles();
  if(invEstado.meta === undefined || invEstado.de !== _meAttuid() || Date.now() - (invEstado.leidoTs || 0) >= INV_REVISAR_MS){
    invCargar().then(function(){
      var cat = document.getElementById('s-catalog');
      invPintarControles();
      if(cat && cat.classList.contains('active')) renderDevs();
    });
  }
}

// Desarrollador (solo DC499W): resumen del último inventario y modelos sin empatar.
var invDev = { meta: undefined, docs: null, error: '' };
async function invDevCargar(){
  invDev = { meta: undefined, docs: null, error: '' };
  try{
    invDev.meta = await invLeer('_meta');
    invDev.docs = await invLeerTodos();
  }catch(e){ invDev.meta = null; invDev.docs = []; invDev.error = 'No se pudo leer el inventario: ' + ((e && e.message) || ''); }
  var s = document.getElementById('s-uso');
  if(s && s.classList.contains('active') && typeof usoPintar === 'function') usoPintar();
}
function invDevHTML(){
  var esc = function(t){ return String(t).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;'); };
  var h = '<section class="inv-dev"><div class="pc-cab"><h2>Inventario de tiendas</h2>';
  if(invDev.meta === undefined || invDev.docs === null) return h + '</div><p class="inv-dev-nota">Cargando…</p></section>';
  if(invDev.error) return h + '</div><p class="inv-dev-nota">' + esc(invDev.error) + '</p></section>';
  if(!invDev.meta) return h + '</div><p class="inv-dev-nota">Sin inventario recibido todavía.</p></section>';
  var m = invDev.meta, rec = String(m.recibido || '');
  h += '<span class="pc-sub">Recibido ' + esc(invFechaCorta(rec || m.fecha)) + (rec.length >= 16 ? ' · ' + esc(rec.slice(11, 16)) : '') + '</span></div>';
  var sin = invSinEmpatar(invDev.docs, invIdx(), INV_ALIAS);
  h += '<div class="inv-dev-num"><div><span>Tiendas</span><b>' + (Number(m.tiendas) || 0) + '</b></div>'
    + '<div><span>Modelos</span><b>' + (Array.isArray(m.modelos) ? m.modelos.length : 0) + '</b></div>'
    + '<div class="' + (sin.length ? 'neg' : '') + '"><span>Sin empatar</span><b>' + sin.length + '</b></div></div>';
  if(sin.length){
    h += '<div class="inv-dev-lista">' + sin.map(function(s){
      return '<div class="inv-dev-fila"><code>' + esc(s.modelo) + '</code><span>' + invPzas(s.pzas) + ' · ' + s.tiendas + (s.tiendas === 1 ? ' tienda' : ' tiendas') + '</span></div>';
    }).join('') + '</div>';
    h += '<p class="inv-dev-nota">No aparecen en el inventario del catálogo hasta agregarlos a INV_ALIAS.</p>';
  }
  return h + '</section>';
}
