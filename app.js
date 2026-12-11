/* =====================================================================
   Madera CWP — control de estibas de roble y teca
   App web estática (celular y PC) sobre Supabase.
   ===================================================================== */
'use strict';
const C = window.CONFIG;
const sb = supabase.createClient(C.SUPABASE_URL, C.SUPABASE_ANON_KEY);
const $app = document.getElementById('app');
let PERFIL = null;
let CACHE = {};

/* ---------- utilidades ---------- */
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const num = (n, d = 0) => n == null || n === '' ? '' : Number(n).toLocaleString('es-CO', {maximumFractionDigits: d});
const pesos = n => '$' + num(n);
const fecha = s => s ? new Date(/^\d{4}-\d{2}-\d{2}$/.test(s) ? s + 'T12:00' : s).toLocaleDateString('es-CO', {day:'2-digit', month:'short', year:'numeric'}) : '';
const fechaHora = s => s ? new Date(s).toLocaleString('es-CO', {day:'2-digit', month:'short', hour:'2-digit', minute:'2-digit'}) : '';
const dias = s => s ? Math.floor((Date.now() - new Date(s).getTime()) / 86400000) : '';
const ahoraLocal = () => new Date(Date.now() - new Date().getTimezoneOffset() * 60000).toISOString().slice(0, 16);
const aISO = v => v ? new Date(v).toISOString() : new Date().toISOString();
const val = id => { const e = document.getElementById(id); return e ? e.value.trim() : ''; };
const numVal = id => { const v = val(id).replace(',', '.'); return v === '' ? null : Number(v); };
const hoyISO = () => new Date(Date.now() - new Date().getTimezoneOffset() * 60000).toISOString().slice(0, 10);
const campoFecha = (id, etiqueta = 'Fecha') => `<label>${etiqueta}</label><input id="${id}" type="date" value="${hoyISO()}" max="${hoyISO()}">`;
/* fecha elegida: si es hoy se usa la hora actual; si es otro día, mediodía de ese día */
const fechaVal = id => { const v = val(id); if (!v || v === hoyISO()) return null; return new Date(v + 'T12:00:00').toISOString(); };
const hoy0 = () => { const d = new Date(); d.setHours(0,0,0,0); return d.toISOString(); };
const ESPESORES = [1, 1.5, 2, 2.5];
const HORNOS = ['Horno 1', 'Horno 2', 'Horno 3'];
const LARGOS = [3, 4, 5, 6, 7, 8, 9, 10];
const CLIENTES = ['MUEBLES TAMARA', 'INDUSTRIAS METALMAD', 'ARTECOSTA', 'MUEBLES Y AMBIENTES', 'CESMAR', 'TUCURINCA', 'CASTOR'];
const ROLES = {ADMIN:'Administración', RECEPCION:'Recepción', COMPRAS:'Compras, recepción y secado', SECADO:'Secado (Macondo)',
               ALMACEN_B9:'Yalero (Bodega 9)', PRODUCCION:'Producción', MONTACARGAS:'Montacargas', CONSULTA:'Consulta (solo panel)'};
const ESTADOS = {HUMEDA:'Húmeda – por liquidar', AUTORIZADA:'Húmeda – lista para Macondo', EN_TRANSITO:'En camino a Macondo',
  EN_MACONDO:'En Macondo', EN_HORNO:'En horno', SECA_MACONDO:'Seca en Macondo', EN_B9:'En bodega 9', AGOTADA:'Agotada'};

function toast(msg, tipo = 'ok', ms = 4500) {
  const t = document.getElementById('toast');
  t.textContent = msg; t.className = tipo; t.style.display = 'block';
  clearTimeout(t._h); t._h = setTimeout(() => t.style.display = 'none', ms);
}
async function q(p) {
  const {data, error} = await p;
  if (error) { toast(error.message, 'error', 7000); throw error; }
  return data;
}
const rpc = (fn, args) => q(sb.rpc(fn, args));
async function todo(tabla, select = '*', mod = x => x) {
  let out = [];
  for (let i = 0; ; i += 1000) {
    const data = await q(mod(sb.from(tabla).select(select)).range(i, i + 999));
    out = out.concat(data);
    if (data.length < 1000) break;
  }
  return out;
}
function abrirModal(html) { document.getElementById('modalCuerpo').innerHTML = html; document.getElementById('modal').classList.remove('oculto'); }
function cerrarModal() { document.getElementById('modal').classList.add('oculto'); document.getElementById('modalCuerpo').innerHTML = ''; }
document.getElementById('modal').addEventListener('click', e => { if (e.target.id === 'modal') cerrarModal(); });

function ocupado(btn, si) { if (!btn) return; btn.disabled = si; if (si) { btn.dataset.t = btn.textContent; btn.textContent = 'Guardando…'; } else if (btn.dataset.t) btn.textContent = btn.dataset.t; }
async function conBoton(btn, fn) { ocupado(btn, true); try { await fn(); } catch (e) { console.error(e); } finally { ocupado(btn, false); } }

/* Acciones por delegación: <button data-acc="nombre" data-x="..."> */
const ACC = {};
document.addEventListener('click', e => {
  const el = e.target.closest('[data-acc]');
  if (!el) return;
  const f = ACC[el.dataset.acc];
  if (f) { e.preventDefault(); f(el, e); }
});

function pestanas(lista, activa, prefijo) {
  return `<div class="pestanas">${lista.map(([id, txt]) =>
    `<button class="${id === activa ? 'activo' : ''}" data-acc="ir" data-ruta="${prefijo}/${id}">${txt}</button>`).join('')}</div>`;
}
function opciones(id, valores, activo, sufijo = '') {
  return `<div class="opciones" id="${id}">${valores.map(v =>
    `<button type="button" class="${String(v) === String(activo) ? 'activo' : ''}" data-acc="opcion" data-grupo="${id}" data-v="${v}">${v}${sufijo}</button>`).join('')}</div>`;
}
ACC.opcion = el => {
  document.querySelectorAll(`#${el.dataset.grupo} button`).forEach(b => b.classList.toggle('activo', b === el));
  document.getElementById(el.dataset.grupo).dataset.valor = el.dataset.v;
  document.getElementById(el.dataset.grupo).dispatchEvent(new Event('cambio'));
};
const opcionVal = id => document.getElementById(id)?.dataset.valor ?? document.querySelector(`#${id} .activo`)?.dataset.v ?? null;
const chip = s => `<span class="chip ${esc(s)}">${esc(s)}</span>`;

/* ---------- escáner de código de barras ---------- */
function escanear() {
  return new Promise(resolve => {
    abrirModal(`<h3>Apunte la cámara al código de la estiba</h3><p class="nota">La etiqueta está en el centro del costado izquierdo.</p>
      <div id="lector"></div><button class="boton sec" id="cancelarLector">Cancelar</button>`);
    let listo = false;
    const lector = new Html5Qrcode('lector');
    const fin = v => {
      if (listo) return; listo = true;
      lector.stop().catch(() => {}).finally(() => { cerrarModal(); resolve(v); });
    };
    document.getElementById('cancelarLector').onclick = () => fin(null);
    lector.start({facingMode: 'environment'}, {fps: 10, qrbox: {width: 280, height: 140}},
      txt => fin(txt.trim().toUpperCase()), () => {})
      .catch(err => { listo = true; cerrarModal(); toast('No se pudo abrir la cámara: ' + err, 'error'); resolve(null); });
  });
}

/* ---------- fotos e impresión ---------- */
async function comprimir(file) {
  const img = await createImageBitmap(file);
  const k = Math.min(1, 1600 / Math.max(img.width, img.height));
  const c = document.createElement('canvas');
  c.width = Math.round(img.width * k); c.height = Math.round(img.height * k);
  c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
  return new Promise(r => c.toBlob(r, 'image/jpeg', 0.75));
}
async function subirFoto(inputId, carpeta) {
  const f = document.getElementById(inputId)?.files?.[0];
  if (!f) return null;
  const ruta = `${carpeta}/${Date.now()}_${Math.random().toString(36).slice(2, 7)}.jpg`;
  await q(sb.storage.from('soportes').upload(ruta, await comprimir(f), {contentType: 'image/jpeg'}));
  return ruta;
}
async function verFoto(ruta) {
  const d = await q(sb.storage.from('soportes').createSignedUrl(ruta, 600));
  window.open(d.signedUrl, '_blank');
}
ACC.verFoto = el => verFoto(el.dataset.ruta);

function imprimir(titulo, cuerpo, css = '') {
  const w = window.open('', '_blank');
  if (!w) { toast('Permita las ventanas emergentes para imprimir', 'alerta'); return; }
  w.document.write(`<!DOCTYPE html><html><head><meta charset="utf-8"><title>${esc(titulo)}</title>
    <meta name="viewport" content="width=device-width,initial-scale=1">
    <style>body{font-family:Arial,sans-serif;margin:16px;color:#111}table{border-collapse:collapse;width:100%}
    td,th{border:1px solid #999;padding:6px;font-size:13px;text-align:left}h1{font-size:20px}${css}</style></head>
    <body>${cuerpo}<script>setTimeout(()=>print(),400)<\/script></body></html>`);
  w.document.close();
}
function barrasSVG(codigo) {
  const s = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  JsBarcode(s, codigo, {format: 'CODE128', width: 2.4, height: 70, fontSize: 22, margin: 4});
  return s.outerHTML;
}
function imprimirEtiqueta(e) {
  imprimir('Etiqueta ' + e.codigo, `<div class="et">
    <div class="cod">${esc(e.codigo)}</div>${barrasSVG(e.codigo)}
    <div class="dat"><b>${esc(e.especie)}</b> · ${num(e.espesor, 2)}" · ${num(e.largo, 1)} pies · ${num(e.tablas)} tablas · <b>${num(e.pies)} pies</b></div>
    <div class="dat">${esc(e.proveedor)} · ${fecha(e.fecha)}</div>
    <div class="ley">PEGAR EN EL CENTRO DEL COSTADO IZQUIERDO DE LA ESTIBA</div></div>`,
    `@page{size:100mm 50mm;margin:2mm}body{margin:0}.et{width:96mm;text-align:center}.cod{font-size:28px;font-weight:800}
     .et svg{width:90mm;height:auto}.dat{font-size:12px}.ley{font-size:9px;font-weight:700;margin-top:2px}`);
}
function whatsapp(texto) { window.open('https://wa.me/?text=' + encodeURIComponent(texto), '_blank'); }
/* Después de cada movimiento: aviso listo para el grupo de WhatsApp */
function avisoGrupo(titulo, texto) {
  CACHE.avisoGrupo = texto;
  abrirModal(`<div class="aviso verde">${esc(titulo)}</div><p class="nota">Documento para el grupo de WhatsApp:</p>
    ${vistaDoc(docDeTexto(texto))}
    <button class="boton verde" data-acc="enviarGrupo">Compartir PDF</button><button class="boton sec" data-acc="cerrar">Cerrar</button>`);
}
ACC.enviarGrupo = btn => conBoton(btn, async () => { await compartirPDF(docDeTexto(CACHE.avisoGrupo)); cerrarModal(); });

/* ---------- Documentos en tabla y PDF ---------- */
// Convierte un mensaje de texto en {titulo, antes[], cols[], filas[][], total, despues[]}
function docDeTexto(texto) {
  const lineas = texto.split('\n').map(x => x.trim()).filter(Boolean);
  const doc = {titulo: lineas.shift().replace(/\*/g, ''), antes: [], filas: [], total: '', despues: []};
  const ORDEN = ['Código', 'Especie', 'Espesor', 'Largo', 'Tablas', 'Pies', 'PKT', 'Detalle'];
  const regs = [];
  for (const l of lineas) {
    const t = l.replace(/\*/g, '');
    if (/^(CLT?\d+|[A-Z]{1,4}\d{2,})\b/.test(t) && (t.includes(' · ') || t.includes('→') || t.includes('(sin PKT)'))) {
      const r = {}, [cod, ...resto] = t.split(' · ');
      const m0 = cod.match(/^(\S+)\s*(?:→\s*(\S+)|\(sin PKT\))?/); r['Código'] = m0[1]; if (cod.includes('→')) r.PKT = m0[2]; else if (cod.includes('sin PKT')) r.PKT = 'sin PKT';
      const det = [];
      resto.forEach(p => {
        let m;
        if ((m = p.match(/^(ROBLE|TECA)\s+([\d.,]+)"\s*×\s*([\d.,]+)'$/))) { r.Especie = m[1]; r.Espesor = m[2].replace('.', ',') + '"'; r.Largo = m[3] + "'"; }
        else if ((m = p.match(/^([\d.]+(?:,\d+)?) pies( secos)?$/))) r.Pies = m[1];
        else if ((m = p.match(/^([\d.]+) tablas$/))) r.Tablas = m[1];
        else det.push(p);
      });
      if (det.length) r.Detalle = det.join(' · ');
      regs.push(r);
    } else if (/^(Total:|\d+ estibas)/i.test(t)) doc.total = t;
    else (regs.length ? doc.despues : doc.antes).push(t);
  }
  doc.cols = ORDEN.filter(c => regs.some(r => r[c] != null));
  doc.filas = regs.map(r => doc.cols.map(c => r[c] ?? ''));
  return doc;
}
function vistaDoc(d) {
  return `<div style="background:#fff;border:1px solid #ddd;border-radius:10px;padding:10px;font-size:13px">
    <b>${esc(d.titulo)}</b>${d.antes.map(x => `<div>${esc(x)}</div>`).join('')}
    ${d.filas.length ? `<div class="desliza"><table class="tabla" style="margin:6px 0"><tr><th>#</th>${d.cols.map(c => `<th>${c}</th>`).join('')}</tr>
    ${d.filas.map((f, i) => `<tr><td>${i + 1}</td>${f.map(v => `<td>${esc(v)}</td>`).join('')}</tr>`).join('')}
    <tr style="font-weight:bold"><td>TOTAL</td>${totalesDoc(d.cols, d.filas).map(v => `<td>${esc(v)}</td>`).join('')}</tr></table></div>` : ''}
    ${d.total && !d.filas.length ? `<b>${esc(d.total)}</b>` : ''}${d.despues.map(x => `<div class="nota">${esc(x)}</div>`).join('')}</div>`;
}
async function cargarJsPDF() {
  const js = src => new Promise((ok, mal) => { const s = document.createElement('script'); s.src = src; s.onload = ok; s.onerror = mal; document.head.appendChild(s); });
  if (!window.jspdf) await js('https://cdnjs.cloudflare.com/ajax/libs/jspdf/2.5.1/jspdf.umd.min.js');
  if (!window.jspdf.jsPDF.API.autoTable) await js('https://cdnjs.cloudflare.com/ajax/libs/jspdf-autotable/3.8.2/jspdf.plugin.autotable.min.js');
  return window.jspdf.jsPDF;
}
// d: {titulo, antes[], cols[], filas[][], total, despues[], extra: [{cols, filas}] , pie: [[etiqueta, valor]]}
// Fila de totales: cuenta de estibas y suma de Pies, Tablas y Valor
function totalesDoc(cols, filas) {
  const n = v => Number(String(v).replace(/[$.\s]/g, '').replace(',', '.')) || 0;
  return cols.map((c, i) => c === 'Código' ? `${filas.length} estibas`
    : ['Pies', 'Tablas'].includes(c) ? num(filas.reduce((a, f) => a + n(f[i]), 0))
    : c === 'Valor' ? pesos(filas.reduce((a, f) => a + n(f[i]), 0)) : '');
}
async function pdfDoc(d) {
  const JsPDF = await cargarJsPDF(), pdf = new JsPDF({unit: 'mm', format: 'letter'});
  const W = pdf.internal.pageSize.getWidth();
  pdf.setFont('helvetica', 'bold'); pdf.setFontSize(9); pdf.text('COLOMBIAN WOODS PREMIUM S.A.', W / 2, 12, {align: 'center'});
  pdf.setFontSize(13); pdf.text(pdf.splitTextToSize(d.titulo, W - 28), W / 2, 19, {align: 'center'});
  let y = 27; pdf.setFont('helvetica', 'normal'); pdf.setFontSize(10);
  d.antes.forEach(x => { pdf.text(pdf.splitTextToSize(x, W - 28), 14, y); y += 5; });
  const tabla = (cols, filas, foot) => {
    if (!filas.length) return;
    pdf.autoTable({startY: y + 2, head: [cols], body: filas, foot: foot ? [foot] : undefined, theme: 'grid', margin: {left: 14, right: 14},
      styles: {fontSize: 9, cellPadding: 1.6, textColor: 20, lineColor: 80, lineWidth: 0.2, halign: 'center'},
      headStyles: {fillColor: 255, textColor: 0, fontStyle: 'bold'}, footStyles: {fillColor: 255, textColor: 0, fontStyle: 'bold'}});
    y = pdf.lastAutoTable.finalY + 4;
  };
  if (d.filas.length) tabla(['#', ...d.cols], d.filas.map((f, i) => [i + 1, ...f]), ['TOTAL', ...totalesDoc(d.cols, d.filas)]);
  (d.extra || []).forEach(t => tabla(t.cols, t.filas, t.foot));
  pdf.setFontSize(10);
  if (d.total && !d.filas.length) { pdf.setFont('helvetica', 'bold'); pdf.text(d.total, 14, y + 1); y += 7; pdf.setFont('helvetica', 'normal'); }
  (d.pie || []).forEach(([k, v]) => { pdf.rect(14, y - 4, 60, 8); pdf.rect(74, y - 4, 50, 8); pdf.setFont('helvetica', 'bold'); pdf.text(k, 16, y + 1); pdf.setFont('helvetica', 'normal'); pdf.text(v || '', 122, y + 1, {align: 'right'}); y += 8; });
  if (d.pie) y += 3;
  d.despues.forEach(x => { pdf.text(pdf.splitTextToSize(x, W - 28), 14, y); y += 5; });
  pdf.setFontSize(7.5); pdf.setTextColor(110);
  pdf.text(`Generado por ${PERFIL?.nombre || ''} · ${new Date().toLocaleString('es-CO')}`, 14, pdf.internal.pageSize.getHeight() - 8);
  return pdf;
}
async function compartirPDF(d, nombre) {
  const pdf = await pdfDoc(d);
  nombre = (nombre || d.titulo).replace(/[^\wáéíóúñÁÉÍÓÚÑ.\- ]+/g, '').trim().slice(0, 60) + '.pdf';
  const archivo = new File([pdf.output('blob')], nombre, {type: 'application/pdf'});
  if (navigator.canShare && navigator.canShare({files: [archivo]})) {
    try { await navigator.share({files: [archivo], title: d.titulo}); return; } catch (e) { if (e.name === 'AbortError') return; }
  }
  pdf.save(nombre); toast('PDF descargado: adjúntelo en el grupo de WhatsApp');
}
// Comparte un texto como PDF en tabla (reemplaza el envío de texto plano)
const compartir = texto => compartirPDF(docDeTexto(texto));

const firma = () => `\n— ${PERFIL.nombre}, ${new Date().toLocaleString('es-CO', {day:'2-digit', month:'short', hour:'2-digit', minute:'2-digit'})}`;

/* ---------- datos maestros (en memoria) ---------- */
async function maestros(forzar = false) {
  if (CACHE.maestros && !forzar) return CACHE.maestros;
  const [especies, proveedores, precios, parametros] = await Promise.all([
    q(sb.from('especie').select('*').order('especie_id')),
    q(sb.from('proveedor').select('*').order('nombre')),
    q(sb.from('precio_madera').select('*')),
    q(sb.from('parametro').select('*')),
  ]);
  const par = Object.fromEntries(parametros.map(p => [p.clave, p.valor]));
  CACHE.maestros = {especies, proveedores, precios, par,
    especieId: n => especies.find(e => e.nombre === n)?.especie_id,
    especieNom: id => especies.find(e => e.especie_id === id)?.nombre};
  return CACHE.maestros;
}
function precioLista(m, proveedorId, especieId, espesor, largo) {
  const hoy = new Date().toISOString().slice(0, 10);
  const c = m.precios.filter(p => (p.proveedor_id === proveedorId || p.proveedor_id == null) && p.especie_id === especieId
    && Number(p.espesor_pulg) === Number(espesor) && Number(largo) >= Number(p.largo_min) && Number(largo) <= Number(p.largo_max)
    && p.vigente_desde <= hoy);
  c.sort((a, b) => (a.proveedor_id == null) - (b.proveedor_id == null) || (b.vigente_desde > a.vigente_desde ? 1 : -1));
  return c[0] ? Number(c[0].precio_pie) : null;
}

/* =====================================================================
   ACCESO
   ===================================================================== */
const emailDe = u => u.trim().toLowerCase().replace(/\s+/g, '.') + '@' + C.DOMINIO_USUARIOS;

function vistaLogin(registro = false) {
  document.getElementById('titulo').textContent = 'Madera CWP';
  $app.innerHTML = `<div class="acceso tarjeta"><div class="logo">🪵</div>
    <h2 style="text-align:center">${registro ? 'Crear mi usuario' : 'Ingresar'}</h2>
    ${registro ? `<label>Nombre completo</label><input id="lNombre" autocomplete="name">` : ''}
    <label>Usuario</label><input id="lUsuario" autocapitalize="none" autocomplete="username" placeholder="ej. juan.perez">
    <label>Contraseña</label><input id="lClave" type="password" autocomplete="${registro ? 'new-password' : 'current-password'}">
    <button class="boton" data-acc="${registro ? 'registrar' : 'entrar'}">${registro ? 'Crear usuario' : 'Entrar'}</button>
    <button class="boton sec" data-acc="${registro ? 'irLogin' : 'irRegistro'}">${registro ? 'Ya tengo usuario' : 'Es mi primera vez: crear usuario'}</button>
    ${registro ? '<p class="nota">Después de crearlo, la administradora debe asignarle su rol para que pueda trabajar.</p>' : ''}</div>`;
}
ACC.irRegistro = () => vistaLogin(true);
ACC.irLogin = () => vistaLogin(false);
ACC.entrar = btn => conBoton(btn, async () => {
  if (!val('lUsuario') || !val('lClave')) return toast('Escriba usuario y contraseña', 'alerta');
  const {error} = await sb.auth.signInWithPassword({email: emailDe(val('lUsuario')), password: val('lClave')});
  if (error) return toast('Usuario o contraseña incorrectos', 'error');
  await iniciar();
});
ACC.registrar = btn => conBoton(btn, async () => {
  if (!val('lNombre') || !val('lUsuario')) return toast('Escriba su nombre y un usuario', 'alerta');
  if (val('lClave').length < 6) return toast('La contraseña debe tener mínimo 6 caracteres', 'alerta');
  const {error} = await sb.auth.signUp({email: emailDe(val('lUsuario')), password: val('lClave'),
    options: {data: {nombre: val('lNombre')}}});
  if (error) return toast(error.message.includes('registered') ? 'Ese usuario ya existe' : error.message, 'error');
  await iniciar();
});
document.getElementById('btnSalir').onclick = async () => { await sb.auth.signOut(); PERFIL = null; CACHE = {}; location.hash = ''; vistaLogin(); };
document.getElementById('btnInicio').onclick = () => { location.hash = '#/'; };

async function iniciar() {
  const {data: {session}} = await sb.auth.getSession();
  if (!session) return vistaLogin();
  const {data} = await sb.from('perfiles').select('*').eq('id', session.user.id).maybeSingle();
  PERFIL = data;
  if (!PERFIL || !PERFIL.rol || !PERFIL.activo) {
    $app.innerHTML = `<div class="acceso tarjeta"><div class="logo">⏳</div><h2 style="text-align:center">Usuario pendiente</h2>
      <p>Hola ${esc(PERFIL?.nombre || '')}. Su usuario <b>${esc(PERFIL?.usuario || '')}</b> está creado, pero todavía no tiene rol asignado
      ${PERFIL && !PERFIL.activo ? '(o fue desactivado)' : ''}.</p><p>Pida a la administradora que le asigne su rol y vuelva a entrar.</p>
      <button class="boton" data-acc="recargar">Ya me asignaron, entrar</button></div>`;
    return;
  }
  rutear();
}
ACC.recargar = () => iniciar();

/* =====================================================================
   MENÚ Y RUTAS
   ===================================================================== */
const TODOS = Object.keys(ROLES);
const MODULOS = [
  {id: 'panel', nombre: 'Panel y semáforos', icono: '📊', roles: ['ADMIN', 'CONSULTA', 'ALMACEN_B9'], f: vPanel},
  {id: 'recepcion', nombre: 'Recibir madera', icono: '🪵', roles: ['RECEPCION', 'COMPRAS'], f: vRecepcion},
  {id: 'despacho', nombre: 'Despachar a Macondo', icono: '🚚', roles: ['ALMACEN_B9', 'SECADO'], f: vDespacho},
  {id: 'compras', nombre: 'Liquidaciones', icono: '💵', roles: ['COMPRAS'], f: vCompras},
  {id: 'secado', nombre: 'Secado (Macondo)', icono: '🔥', roles: ['SECADO', 'COMPRAS'], f: vSecado},
  {id: 'b9', nombre: 'Bodega 9', icono: '🏭', roles: ['ALMACEN_B9'], f: vB9},
  {id: 'produccion', nombre: 'Producción', icono: '📋', roles: ['PRODUCCION'], f: vProduccion},
  {id: 'entregas', nombre: 'Entregas montacargas', icono: '🚜', roles: ['MONTACARGAS', 'ALMACEN_B9'], f: vEntregas},
  {id: 'traza', nombre: 'Buscar estiba', icono: '🔎', roles: TODOS, f: vTraza},
  {id: 'config', nombre: 'Configuración', icono: '⚙️', roles: ['ADMIN'], f: vConfig},
];
const puede = m => PERFIL && (PERFIL.rol === 'ADMIN' || m.roles.includes(PERFIL.rol));
ACC.ir = el => { location.hash = '#/' + el.dataset.ruta; };
window.addEventListener('hashchange', () => PERFIL && rutear());

async function rutear() {
  const [mod, sub, extra] = location.hash.replace(/^#\/?/, '').split('/');
  const m = MODULOS.find(x => x.id === mod);
  window.scrollTo(0, 0);
  if (!document.getElementById('lector')) cerrarModal();
  if (!m || !puede(m)) {
    const mios = MODULOS.filter(puede);
    if (mios.length === 2 && !mod) { location.hash = '#/' + mios[0].id; return; }
    document.getElementById('titulo').textContent = 'Madera CWP';
    $app.innerHTML = `<p class="nota">${esc(PERFIL.nombre)} · ${esc(ROLES[PERFIL.rol])}</p>
      <div class="mosaico">${mios.map(x => `<button data-acc="ir" data-ruta="${x.id}"><span>${x.icono}</span>${x.nombre}</button>`).join('')}</div>`;
    return;
  }
  document.getElementById('titulo').textContent = m.nombre;
  $app.innerHTML = '<p class="cargando">Cargando…</p>';
  try { await m.f(sub, extra); } catch (e) { console.error(e); $app.innerHTML = `<div class="aviso rojo">No se pudo cargar: ${esc(e.message || e)}</div>`; }
}

/* =====================================================================
   RECEPCIÓN
   ===================================================================== */
async function vRecepcion(sub = 'recibir') {
  const t = pestanas([['recibir', 'Recibir estiba'], ['hoy', 'Recibidas hoy']], sub, 'recepcion');
  if (sub === 'hoy') return vRecibidasHoy(t);
  const m = await maestros(true);
  const provs = m.proveedores.filter(p => p.activo && p.nombre !== 'DEVOLUCIONES PRODUCCION');
  $app.innerHTML = t + `<div class="tarjeta">
    <label>Proveedor</label>
    <div class="fila"><select id="rProv"><option value="">— Seleccione —</option>${provs.map(p => `<option value="${p.proveedor_id}">${esc(p.nombre)}</option>`).join('')}</select>
    <button class="boton sec chico" style="flex:0 0 auto" data-acc="nuevoProveedor">+ Nuevo</button></div>
    <label>Especie</label>${opciones('rEsp', m.especies.map(e => e.nombre), 'ROBLE')}
    <label>Código escrito con marcador en la estiba</label><input id="rCodigo" autocapitalize="characters" placeholder="">
    <p class="nota" id="rSugerido"></p>
    <label>Espesor (pulgadas)</label>${opciones('rEspesor', ESPESORES, '', '"')}
    <label>Largo (pies)</label>${opciones('rLargo', LARGOS, '')}
    <div class="fila"><div><label>N.º de tablas</label><input id="rTablas" inputmode="numeric"></div>
    <div><label>Pies medidos</label><input id="rPies" inputmode="decimal"></div></div>
    <div id="rPrecio" class="aviso amarillo">Seleccione proveedor, espesor y largo para ver el precio.</div>
    <div id="rNegociado" class="oculto"><label>Precio negociado por pie (compra puntual)</label><input id="rPrecioNeg" inputmode="numeric"></div>
    <label>Observaciones</label><input id="rObs">
    ${campoFecha('rFecha', 'Fecha de la compra')}
    <button class="boton" data-acc="registrarEstiba">Registrar y generar código</button></div>`;
  const recalcular = () => {
    const prov = Number(val('rProv')), esp = m.especieId(opcionVal('rEsp')), espe = opcionVal('rEspesor'), lar = opcionVal('rLargo');
    const pies = numVal('rPies'), box = document.getElementById('rPrecio'), neg = document.getElementById('rNegociado');
    if (!prov || !espe || !lar) { box.className = 'aviso amarillo'; box.textContent = 'Seleccione proveedor, espesor y largo para ver el precio.'; neg.classList.add('oculto'); return; }
    const p = precioLista(m, prov, esp, espe, lar);
    CACHE.precioActual = p;
    if (p) {
      neg.classList.add('oculto');
      box.className = 'aviso verde';
      box.textContent = `Precio de lista: ${pesos(p)} por pie${pies ? ' · Valor estimado: ' + pesos(Math.round(p * pies)) : ''}`;
    } else {
      neg.classList.remove('oculto');
      const pn = numVal('rPrecioNeg');
      box.className = 'aviso amarillo';
      box.textContent = 'Este proveedor no tiene precio de lista para esa medida. Escriba el precio negociado.' + (pn && pies ? ' Valor estimado: ' + pesos(Math.round(pn * pies)) : '');
    }
  };
  const sugerir = () => { const e = m.especies.find(x => x.nombre === opcionVal('rEsp'));
    document.getElementById('rCodigo').placeholder = 'ej. ' + e.prefijo + (e.ultimo_consecutivo + 1);
    document.getElementById('rSugerido').textContent = `Último registrado de ${e.nombre}: ${e.prefijo}${e.ultimo_consecutivo}. Escriba exactamente el código que está en la estiba y en el cuaderno.`; };
  document.getElementById('rEsp').addEventListener('cambio', sugerir); sugerir();
  ['rProv', 'rPies', 'rPrecioNeg'].forEach(id => document.getElementById(id).addEventListener('input', recalcular));
  ['rEsp', 'rEspesor', 'rLargo'].forEach(id => document.getElementById(id).addEventListener('cambio', recalcular));
}
ACC.nuevoProveedor = () => {
  abrirModal(`<h3>Nuevo proveedor (compra puntual)</h3><label>Nombre</label><input id="npNombre">
    <label>NIT o cédula</label><input id="npNit"><label>Teléfono</label><input id="npTel" inputmode="tel">
    <button class="boton" data-acc="guardarProveedorNuevo">Guardar</button><button class="boton sec" data-acc="cerrar">Cancelar</button>`);
};
ACC.cerrar = () => cerrarModal();
ACC.guardarProveedorNuevo = btn => conBoton(btn, async () => {
  if (!val('npNombre')) return toast('Escriba el nombre', 'alerta');
  const d = await q(sb.from('proveedor').insert({nombre: val('npNombre').toUpperCase(), nit: val('npNit') || null, telefono: val('npTel') || null}).select().single());
  cerrarModal(); toast('Proveedor creado'); await vRecepcion('recibir');
  document.getElementById('rProv').value = d.proveedor_id;
  document.getElementById('rProv').dispatchEvent(new Event('input'));
});
ACC.registrarEstiba = btn => conBoton(btn, async () => {
  const m = await maestros();
  const prov = Number(val('rProv')), esp = opcionVal('rEsp'), espe = opcionVal('rEspesor'), lar = opcionVal('rLargo');
  const tablas = numVal('rTablas'), pies = numVal('rPies'), neg = numVal('rPrecioNeg');
  const cod = val('rCodigo').toUpperCase().replace(/\s/g, '');
  if (!cod) return toast('Escriba el código que está escrito en la estiba', 'alerta');
  if (!prov || !espe || !lar || !tablas || !pies) return toast('Complete proveedor, espesor, largo, tablas y pies', 'alerta');
  const lista = precioLista(m, prov, m.especieId(esp), espe, lar);
  if (!lista && !neg) return toast('Escriba el precio negociado', 'alerta');
  const codigo = await rpc('fn_registrar_estiba', {p_proveedor: prov, p_especie: esp, p_espesor: Number(espe), p_largo: Number(lar),
    p_tablas: tablas, p_pies: pies, p_usuario: PERFIL.usuario_id, p_obs: val('rObs') || null, p_origen: 'COMPRA_HUMEDA',
    p_precio_negociado: lista ? null : neg, p_codigo: cod, p_fecha: fechaVal('rFecha')});
  const et = {codigo, especie: esp, espesor: espe, largo: lar, tablas, pies, proveedor: m.proveedores.find(p => p.proveedor_id === prov)?.nombre, fecha: new Date()};
  CACHE.ultimaEtiqueta = et;
  abrirModal(`<p class="nota" style="text-align:center">Estiba registrada</p><div class="codigo">${esc(codigo)}</div>
    <p style="text-align:center">${esc(esp)} · ${espe}" · ${lar} pies · ${tablas} tablas · ${num(pies)} pies</p>
    <div class="aviso amarillo">Verifique que el código esté escrito en el <b>centro del costado izquierdo</b> de la estiba.</div>
    <button class="boton" data-acc="otraEstiba">Registrar otra estiba</button>
    <button class="boton sec" data-acc="imprimirUltima">🖨️ Imprimir etiqueta (opcional)</button>`);
});
ACC.imprimirUltima = () => imprimirEtiqueta(CACHE.ultimaEtiqueta);
ACC.otraEstiba = () => { cerrarModal(); vRecepcion('recibir'); };

async function vSobrante(t) {
  const m = await maestros(true);
  $app.innerHTML = t + `<div class="tarjeta"><div class="aviso amarillo">Madera que sobró de producción y se volvió a medir en el inventario.
    Recibe código nuevo, <b>no genera liquidación</b> y entra directo a Bodega 9 como madera seca.</div>
    <label>Especie</label>${opciones('sbEsp', m.especies.map(e => e.nombre), 'ROBLE')}
    <label>Código nuevo escrito en la estiba</label><input id="sbCod" autocapitalize="characters"><p class="nota" id="sbSug"></p>
    <label>Espesor (pulgadas)</label>${opciones('sbEspesor', ESPESORES, '', '"')}
    <label>Largo (pies)</label>${opciones('sbLargo', LARGOS, '')}
    <div class="fila"><div><label>N.º de tablas</label><input id="sbTablas" inputmode="numeric"></div><div><label>Pies medidos</label><input id="sbPies" inputmode="decimal"></div></div>
    <label>Código de la estiba de donde salió (opcional)</label><input id="sbOrigen" autocapitalize="characters">
    <label>Observaciones</label><input id="sbObs">${campoFecha('sbFecha', 'Fecha del inventario / medición')}
    <button class="boton" data-acc="guardarSobrante">Registrar sobrante en Bodega 9</button></div>`;
  const sug = () => { const e = m.especies.find(x => x.nombre === opcionVal('sbEsp'));
    document.getElementById('sbCod').placeholder = 'ej. ' + e.prefijo + (e.ultimo_consecutivo + 1);
    document.getElementById('sbSug').textContent = `Último registrado de ${e.nombre}: ${e.prefijo}${e.ultimo_consecutivo}.`; };
  document.getElementById('sbEsp').addEventListener('cambio', sug); sug();
}
ACC.guardarSobrante = btn => conBoton(btn, async () => {
  const cod = val('sbCod').toUpperCase().replace(/\s/g, ''), esp = opcionVal('sbEsp'), espe = opcionVal('sbEspesor'), lar = opcionVal('sbLargo');
  if (!cod) return toast('Escriba el código nuevo que se marcó en la estiba', 'alerta');
  if (!espe || !lar || !numVal('sbTablas') || !numVal('sbPies')) return toast('Complete espesor, largo, tablas y pies', 'alerta');
  const c = await rpc('fn_registrar_sobrante', {p_especie: esp, p_codigo: cod, p_espesor: Number(espe), p_largo: Number(lar), p_tablas: numVal('sbTablas'),
    p_pies: numVal('sbPies'), p_usuario: PERFIL.usuario_id, p_estiba_origen: val('sbOrigen') || null, p_obs: val('sbObs') || null, p_fecha: fechaVal('sbFecha')});
  const txt = `*Sobrante de producción ingresado a Bodega 9*\n${c} · ${esp} ${espe}" × ${lar}' · ${num(numVal('sbTablas'))} tablas · ${num(numVal('sbPies'))} pies` +
    (val('sbOrigen') ? `\nViene de ${val('sbOrigen').toUpperCase()}` : '') + '\nSin liquidación (devolución).' + firma();
  vB9('sobrante');
  avisoGrupo(`${c} registrado en Bodega 9`, txt);
});
async function vRecibidasHoy(t) {
  const d = await q(sb.from('estiba').select('codigo,espesor_pulg,largo_pies,num_tablas,pies_humedos,precio_pie,valor_compra,fecha_recepcion,proveedor(nombre),especie(nombre)')
    .gte('fecha_recepcion', hoy0()).order('fecha_recepcion', {ascending: false}));
  CACHE.hoy = d;
  $app.innerHTML = t + `<p class="nota">${d.length} estibas · ${num(d.reduce((s, x) => s + Number(x.pies_humedos), 0))} pies</p>
    ${d.length ? '<button class="boton verde" data-acc="resumenHoy" style="margin:0 0 12px">Compartir resumen del día en el grupo</button>' : ''}
    <ul class="lista">${d.map((x, i) => `<li><div class="crece"><b>${esc(x.codigo)}</b> · ${esc(x.especie.nombre)} ${num(x.espesor_pulg, 2)}" × ${num(x.largo_pies, 1)}'<br>
    <span class="nota">${esc(x.proveedor.nombre)} · ${num(x.num_tablas)} tablas · ${num(x.pies_humedos)} pies · ${pesos(x.valor_compra)}</span></div>
    <button class="boton sec chico" data-acc="reimprimir" data-i="${i}">🖨️</button></li>`).join('') || '<li>Sin estibas hoy</li>'}</ul>`;
}
ACC.resumenHoy = () => { const d = CACHE.hoy;
  compartir(`*CWP – Madera recibida hoy ${fecha(new Date())}*\n` + d.map(x => `${x.codigo} · ${x.especie.nombre} ${x.espesor_pulg}" × ${x.largo_pies}' · ${num(x.pies_humedos)} pies · ${x.proveedor.nombre}`).join('\n') +
  `\n*Total: ${d.length} estibas · ${num(d.reduce((s, x) => s + Number(x.pies_humedos), 0))} pies*` + firma()); };
ACC.reimprimir = el => { const x = CACHE.hoy[el.dataset.i];
  imprimirEtiqueta({codigo: x.codigo, especie: x.especie.nombre, espesor: x.espesor_pulg, largo: x.largo_pies, tablas: x.num_tablas, pies: x.pies_humedos, proveedor: x.proveedor.nombre, fecha: x.fecha_recepcion}); };

/* =====================================================================
   DESPACHO HÚMEDO A MACONDO
   ===================================================================== */
async function vDespacho(sub = 'nuevo') {
  const t = pestanas([['nuevo', 'Nuevo despacho'], ['remisiones', 'Remisiones']], sub, 'despacho');
  if (sub === 'remisiones') {
    const r = await q(sb.from('remision_macondo').select('remision_id,consecutivo,fecha_despacho,placa,conductor,firmado_por,fecha_firma,remision_macondo_detalle(estiba_id)')
      .neq('conductor', 'MIGRACION').order('remision_id', {ascending: false}).limit(40));
    $app.innerHTML = t + `<ul class="lista">${r.map(x => `<li><div class="crece"><b>Remisión ${x.consecutivo}</b> · ${fechaHora(x.fecha_despacho)}<br>
      <span class="nota">${x.remision_macondo_detalle.length} estibas · llevó ${esc(x.conductor || '')}</span><br>
      ${x.fecha_firma ? `<span class="chip VERDE">Recibida: ${esc(x.firmado_por)}</span>` : '<span class="chip AMARILLO">Sin confirmar</span>'}</div>
      <button class="boton sec chico" data-acc="verRemision" data-id="${x.remision_id}">Ver</button></li>`).join('') || '<li>Sin remisiones</li>'}</ul>`;
    return;
  }
  const d = await q(sb.from('estiba').select('codigo,espesor_pulg,largo_pies,pies_humedos,fecha_recepcion,proveedor(nombre),especie(nombre)')
    .in('estado', ['HUMEDA', 'AUTORIZADA']).order('fecha_recepcion').order('codigo'));
  $app.innerHTML = t + `<div class="tarjeta"><p class="nota">Estibas húmedas en patio. Toque las que lleva a Macondo (las más viejas primero).</p>
    <div class="barra-fija"><p id="dResumen" class="aviso verde">0 estibas seleccionadas</p>
    <button class="boton sec chico" data-acc="todasDespacho">Seleccionar todas</button> <button class="boton sec chico" data-acc="escanearDespacho">📷 Escanear</button></div>
    <div class="grilla">${d.map(x => `<label class="ficha"><input type="checkbox" class="dSel" value="${esc(x.codigo)}" data-pies="${x.pies_humedos}">
      <b>${esc(x.codigo)}</b> · ${num(x.pies_humedos)} p<br>${esc(x.especie.nombre)} ${num(x.espesor_pulg, 2)}" × ${num(x.largo_pies, 1)}'<br>
      <span class="nota">${esc(x.proveedor.nombre)} · ${dias(x.fecha_recepcion)} d</span></label>`).join('') || '<p>No hay estibas húmedas en patio</p>'}</div>
    <p class="nota">Lleva las estibas a Macondo: <b>${esc(PERFIL.nombre)}</b></p>
    ${campoFecha('dFecha', 'Fecha del despacho')}
    <button class="boton" data-acc="crearDespacho">Generar remisión</button></div>`;
  const resumen = () => {
    const s = [...document.querySelectorAll('.dSel:checked')];
    document.getElementById('dResumen').textContent = `${s.length} estibas seleccionadas · ${num(s.reduce((a, c) => a + Number(c.dataset.pies), 0))} pies`;
  };
  document.querySelectorAll('.dSel').forEach(c => c.addEventListener('change', resumen));
  CACHE.resumenDespacho = resumen;
}
ACC.todasDespacho = () => {
  const c = [...document.querySelectorAll('.dSel')], todas = c.every(x => x.checked);
  c.forEach(x => x.checked = !todas); CACHE.resumenDespacho();
};
ACC.escanearDespacho = async () => {
  const c = await escanear(); if (!c) return;
  const box = [...document.querySelectorAll('.dSel')].find(x => x.value === c);
  if (!box) return toast(`La estiba ${c} no está en la lista de húmedas en patio`, 'error');
  box.checked = true; CACHE.resumenDespacho(); toast(`${c} agregada`);
};
ACC.crearDespacho = btn => conBoton(btn, async () => {
  const cods = [...document.querySelectorAll('.dSel:checked')].map(x => x.value);
  if (!cods.length) return toast('Seleccione al menos una estiba', 'alerta');
  const id = await rpc('fn_despachar_macondo', {p_codigos: cods, p_placa: null, p_conductor: PERFIL.nombre, p_fecha: fechaVal('dFecha')});
  toast('Remisión generada'); await mostrarRemision(id); vDespacho('nuevo');
});
ACC.verRemision = el => mostrarRemision(Number(el.dataset.id));
async function mostrarRemision(id) {
  const r = await q(sb.from('remision_macondo').select('*,remision_macondo_detalle(estiba(codigo,espesor_pulg,largo_pies,num_tablas,pies_humedos,especie(nombre)))').eq('remision_id', id).single());
  const est = r.remision_macondo_detalle.map(x => x.estiba);
  const total = est.reduce((s, e) => s + Number(e.pies_humedos), 0);
  CACHE.remision = {r, est, total};
  abrirModal(`<h3>Remisión ${r.consecutivo} – CWP → Macondo</h3><p>${fechaHora(r.fecha_despacho)} · ${est.length} estibas · <b>${num(total)} pies</b></p>
    <div class="desliza"><table class="tabla"><tr><th>Código</th><th>Especie</th><th>Esp.</th><th>Largo</th><th>Pies</th></tr>
    ${est.map(e => `<tr><td>${esc(e.codigo)}</td><td>${esc(e.especie.nombre)}</td><td>${num(e.espesor_pulg, 2)}"</td><td>${num(e.largo_pies, 1)}'</td><td>${num(e.pies_humedos)}</td></tr>`).join('')}</table></div>
    <button class="boton verde" data-acc="whatsRemision">Compartir PDF</button>
    <button class="boton sec" data-acc="imprimirRemision">🖨️ Imprimir (opcional)</button>
    <button class="boton sec" data-acc="cerrar">Cerrar</button>`);
}
ACC.imprimirRemision = () => {
  const {r, est, total} = CACHE.remision;
  imprimir('Remisión ' + r.consecutivo, `<h1>COLOMBIAN WOODS PREMIUM S.A. – Remisión de madera húmeda N.º ${r.consecutivo}</h1>
    <p>Destino: MACONDO (secado) · Fecha: ${fechaHora(r.fecha_despacho)} · Entregó: ${esc(r.conductor || '')}</p>
    <table><tr><th>#</th><th>Código</th><th>Especie</th><th>Espesor</th><th>Largo</th><th>Tablas</th><th>Pies</th></tr>
    ${est.map((e, i) => `<tr><td>${i + 1}</td><td>${esc(e.codigo)}</td><td>${esc(e.especie.nombre)}</td><td>${num(e.espesor_pulg, 2)}"</td><td>${num(e.largo_pies, 1)}'</td><td>${num(e.num_tablas)}</td><td>${num(e.pies_humedos)}</td></tr>`).join('')}
    <tr><th colspan="6">TOTAL</th><th>${num(total)}</th></tr></table>
    <p style="margin-top:50px">Recibido por Macondo: ______________________ Fecha y hora: ______________</p>`);
};
ACC.whatsRemision = () => {
  const {r, est, total} = CACHE.remision;
  compartir(`*CWP – Remisión ${r.consecutivo} a Macondo*\n${fechaHora(r.fecha_despacho)}\nEntregó: ${r.conductor || ''}\n` +
    est.map(e => `${e.codigo} · ${e.especie.nombre} ${e.espesor_pulg}" × ${e.largo_pies}' · ${num(e.pies_humedos)} pies`).join('\n') +
    `\n*Total: ${est.length} estibas · ${num(total)} pies*\nFavor confirmar recibido respondiendo este mensaje.`);
};

/* =====================================================================
   COMPRAS / LIQUIDACIONES
   ===================================================================== */
async function vCompras(sub = 'pendientes', extra) {
  const t = pestanas([['pendientes', 'Por liquidar'], ['liquidaciones', 'Liquidaciones']], sub, 'compras');
  if (sub === 'liquidaciones') {
    const d = (await q(sb.from('liquidacion').select('liquidacion_id,consecutivo,fecha,estado,comprobante_pago,proveedor(nombre),estiba(valor_compra)').order('liquidacion_id', {ascending: false}).limit(80)))
      .filter(x => x.comprobante_pago !== 'PAGADO ANTES DE LA HERRAMIENTA');
    const col = {ENVIADA: 'AMARILLO', AUTORIZADA: 'VERDE', PAGADA: 'gris', RECHAZADA: 'ROJO'};
    $app.innerHTML = t + `<ul class="lista">${d.map(x => `<li><div class="crece"><b>Liquidación ${x.consecutivo}</b> · ${esc(x.proveedor.nombre)}<br>
      <span class="nota">${fecha(x.fecha)} · ${x.estiba.length} estibas · ${pesos(x.estiba.reduce((s, e) => s + Number(e.valor_compra), 0))}</span><br>
      <span class="chip ${col[x.estado]}">${x.estado}</span></div><button class="boton sec chico" data-acc="verLiq" data-c="${x.consecutivo}">Ver</button></li>`).join('') || '<li>Sin liquidaciones</li>'}</ul>`;
    return;
  }
  const d = await q(sb.from('estiba').select('codigo,pies_humedos,valor_compra,precio_fuente,proveedor_id,proveedor(nombre)').in('origen', ['COMPRA_HUMEDA', 'COMPRA_SECA']).neq('estado', 'AGOTADA').is('liquidacion_id', null));
  const g = {};
  d.forEach(x => { const k = x.proveedor_id; g[k] = g[k] || {nombre: x.proveedor.nombre, n: 0, pies: 0, valor: 0, neg: 0}; g[k].n++; g[k].pies += Number(x.pies_humedos); g[k].valor += Number(x.valor_compra); if (x.precio_fuente === 'NEGOCIADO') g[k].neg++; });
  $app.innerHTML = t + `<ul class="lista">${Object.entries(g).map(([id, x]) => `<li><div class="crece"><b>${esc(x.nombre)}</b><br>
    <span class="nota">${x.n} estibas · ${num(x.pies)} pies · ${pesos(x.valor)}${x.neg ? ` · ${x.neg} con precio negociado` : ''}</span></div>
    <button class="boton chico" data-acc="generarLiq" data-p="${id}" data-n="${esc(x.nombre)}">Liquidar</button></li>`).join('') || '<li>No hay estibas pendientes de liquidar</li>'}</ul>`;
}
ACC.generarLiq = el => abrirModal(`<h3>Liquidar a ${esc(el.dataset.n)}</h3><label>Descuentos (retenciones, rechazos) en pesos</label>
  <input id="lqDesc" inputmode="numeric" value="0"><button class="boton" data-acc="confirmarLiq" data-p="${el.dataset.p}">Generar liquidación</button>
  <button class="boton sec" data-acc="cerrar">Cancelar</button>`);
ACC.confirmarLiq = btn => conBoton(btn, async () => {
  const id = await rpc('fn_generar_liquidacion', {p_proveedor: Number(btn.dataset.p), p_descuentos: numVal('lqDesc') || 0});
  const l = await q(sb.from('liquidacion').select('consecutivo').eq('liquidacion_id', id).single());
  cerrarModal(); toast('Liquidación generada'); verLiquidacion(l.consecutivo);
});
ACC.verLiq = el => verLiquidacion(Number(el.dataset.c));
async function verLiquidacion(consec) {
  const d = await q(sb.from('v_liquidacion').select('*').eq('liquidacion', consec).order('codigo'));
  const l = await q(sb.from('liquidacion').select('*').eq('consecutivo', consec).single());
  CACHE.liq = {d, l};
  const h = d[0] || {};
  abrirModal(`<h3>Liquidación ${consec} · ${esc(h.proveedor || '')}</h3><p><span class="chip ${{ENVIADA: 'AMARILLO', AUTORIZADA: 'VERDE', PAGADA: 'gris', RECHAZADA: 'ROJO'}[l.estado]}">${esc(l.estado)}</span></p>
    <div class="desliza"><table class="tabla"><tr><th>Código</th><th>Especie</th><th>Esp.</th><th>Largo</th><th>Tablas</th><th>Pies</th><th>$/pie</th><th>Valor</th></tr>
    ${d.map(x => `<tr><td>${PERFIL.rol === 'ADMIN' ? `<a href="#/traza//${esc(x.codigo)}" title="Corregir">✏️ ${esc(x.codigo)}</a>` : esc(x.codigo)}</td><td>${esc(x.especie)}</td><td>${num(x.espesor_pulg, 2)}"</td><td>${num(x.largo_pies, 1)}'</td><td>${x.num_tablas ?? ''}</td><td>${num(x.pies_humedos)}</td>
    <td>${pesos(x.precio_pie)}${x.precio_fuente === 'NEGOCIADO' ? ' *' : ''}</td><td>${pesos(x.valor_compra)}</td></tr>`).join('')}</table></div>
    <div class="cifras" style="margin-top:10px"><div class="cifra"><b>${pesos(h.valor_bruto)}</b><span>Valor bruto</span></div>
    <div class="cifra"><b>${pesos(h.descuentos)}</b><span>Descuentos</span></div><div class="cifra"><b>${pesos(h.valor_neto)}</b><span>Neto a pagar</span></div></div>
    <p class="nota">* precio negociado</p>
    ${l.estado === 'ENVIADA' ? `<button class="boton verde" data-acc="autorizarLiq" data-id="${l.liquidacion_id}">El proveedor autorizó</button>` : ''}
    ${l.estado === 'AUTORIZADA' ? `<label>Comprobante de pago</label><input id="lqComp"><button class="boton verde" data-acc="pagarLiq" data-id="${l.liquidacion_id}">Registrar pago</button>` : ''}
    ${l.estado === 'PAGADA' ? `<div class="aviso verde">Pagada el ${fecha(l.fecha_pago)} · Comprobante ${esc(l.comprobante_pago)}</div>` : ''}
    <button class="boton" data-acc="whatsLiq">Compartir PDF</button><button class="boton sec" data-acc="imprimirLiq">🖨️ Imprimir</button>
    <button class="boton sec" data-acc="cerrar">Cerrar</button>`);
}
ACC.autorizarLiq = btn => conBoton(btn, async () => { await rpc('fn_autorizar_liquidacion', {p_liq: Number(btn.dataset.id)}); toast('Autorizada: las estibas quedan listas para Macondo'); verLiquidacion(CACHE.liq.l.consecutivo); });
ACC.pagarLiq = btn => conBoton(btn, async () => {
  if (!val('lqComp')) return toast('Escriba el comprobante', 'alerta');
  await rpc('fn_pagar_liquidacion', {p_liq: Number(btn.dataset.id), p_comprobante: val('lqComp')}); toast('Pago registrado'); verLiquidacion(CACHE.liq.l.consecutivo);
});
const textoLiq = () => { const {d, l} = CACHE.liq, h = d[0] || {};
  return `*CWP – Liquidación ${l.consecutivo}*\nProveedor: ${h.proveedor}\nFecha: ${fecha(l.fecha)}\n` +
    d.map(x => `${x.codigo} · ${x.especie} ${x.espesor_pulg}" × ${x.largo_pies}' · ${num(x.pies_humedos)} pies × ${pesos(x.precio_pie)} = ${pesos(x.valor_compra)}`).join('\n') +
    `\nBruto: ${pesos(h.valor_bruto)}\nDescuentos: ${pesos(h.descuentos)}\n*Neto: ${pesos(h.valor_neto)}*\nFavor confirmar si está de acuerdo.`; };
ACC.whatsLiq = btn => conBoton(btn, async () => {
  const {d, l} = CACHE.liq, h = d[0] || {};
  const cat = {};
  d.forEach(x => { const nom = `${new Set(d.map(z => z.especie)).size > 1 ? x.especie + ' ' : ''}${Number(x.largo_pies) >= 7 ? 'Larga' : 'Corta'} ${Number(x.espesor_pulg) <= 1 ? '1"' : '1,5" a 2,5"'}${x.precio_fuente === 'NEGOCIADO' ? ' (negociado)' : ''}`;
    const k = nom + '|' + x.precio_pie; cat[k] = cat[k] || [nom, 0, Number(x.precio_pie), 0]; cat[k][1] += Number(x.pies_humedos); cat[k][3] += Number(x.valor_compra); });
  const pies = d.reduce((a, x) => a + Number(x.pies_humedos), 0);
  await compartirPDF({titulo: `COMPRA DE MADERA EN TABLAS · Liquidación N.º ${l.consecutivo}`,
    antes: [`Proveedor: ${h.proveedor || ''}`, `Estado: HÚMEDA · ${[...new Set(d.map(x => x.especie))].join(' y ')}`, `Fecha: ${fecha(l.fecha)}`],
    cols: ['Código', 'Pies', 'Largo', 'Esp.', 'Tablas', '$/pie', 'Valor'],
    filas: d.map(x => [x.codigo, num(x.pies_humedos), num(x.largo_pies, Number(x.largo_pies) % 1 ? 1 : 0), num(x.espesor_pulg, 1), x.num_tablas ?? '', pesos(x.precio_pie), pesos(x.valor_compra)]),
    extra: [{cols: ['Grupo', 'Pies', 'Precio', 'Total'], filas: Object.values(cat).map(c => [c[0], num(c[1]), pesos(c[2]), pesos(c[3])]), foot: ['Total', num(pies), '', pesos(h.valor_bruto)]}],
    total: '', pie: [['Descuento flete', ''], ['Descuento coteros', ''], ['SALDO A PAGAR', '']],
    despues: ['Descuentos y saldo los diligencia Tesorería.', 'Favor confirmar si está de acuerdo.']}, `Liquidacion ${l.consecutivo} ${h.proveedor || ''}`);
});
ACC.imprimirLiq = async () => {
  const {d, l} = CACHE.liq, h = d[0] || {};
  const fe = await q(sb.from('estiba').select('fecha_recepcion').eq('liquidacion_id', l.liquidacion_id));
  const fs = fe.map(x => x.fecha_recepcion).sort(), f1 = fecha(fs[0]), f2 = fecha(fs[fs.length - 1]);
  const esp = [...new Set(d.map(x => x.especie))].join(' y ');
  const n2 = v => num(v, Number(v) % 1 ? 1 : 0), m = v => pesos(v);
  // Resumen por largo y espesor
  const res = {};
  d.forEach(x => { const k = `${Number(x.largo_pies)}|${Number(x.espesor_pulg)}`; res[k] = (res[k] || 0) + Number(x.pies_humedos); });
  const filasRes = Object.entries(res).sort((a, b) => { const [la, ea] = a[0].split('|').map(Number), [lb, eb] = b[0].split('|').map(Number); return la - lb || ea - eb; });
  // Precios por categoría
  const cat = {};
  d.forEach(x => {
    const larga = Number(x.largo_pies) >= 7, uno = Number(x.espesor_pulg) <= 1;
    const nom = `${new Set(d.map(z => z.especie)).size > 1 ? x.especie + ' ' : ''}${larga ? 'Larga' : 'Corta'} ${uno ? '1"' : '1,5" a 2,5"'}${x.precio_fuente === 'NEGOCIADO' ? ' (negociado)' : ''}`;
    const k = nom + '|' + x.precio_pie;
    cat[k] = cat[k] || {nom, precio: Number(x.precio_pie), pies: 0, total: 0, larga, uno};
    cat[k].pies += Number(x.pies_humedos); cat[k].total += Number(x.valor_compra);
  });
  const cats = Object.values(cat).sort((a, b) => (a.uno - b.uno) || (a.larga - b.larga) || a.precio - b.precio);
  const pies = d.reduce((a, x) => a + Number(x.pies_humedos), 0);
  const piesLarga = d.filter(x => Number(x.largo_pies) >= 7).reduce((a, x) => a + Number(x.pies_humedos), 0);
  const pct = v => pies ? Math.round(100 * v / pies) + '%' : '0%';
  const css = `@page{size:letter;margin:10mm}body{margin:0;font-size:11px}
    .enc{text-align:center;font-weight:bold;line-height:1.5;margin-bottom:10px}.enc div:first-child{font-size:15px}
    .cols{display:flex;gap:14px;align-items:flex-start}.izq{flex:0 0 46%}.der{flex:1}
    td,th{border:1px solid #444;padding:2px 5px;font-size:10.5px;text-align:center}th{font-weight:bold}
    .tit{border:2px solid #000;text-align:center;font-weight:bold;padding:5px;font-size:11px}
    .r{text-align:right}.tot td{font-weight:bold}.cat td:first-child{font-weight:bold;text-align:left}
    .saldo td{font-weight:bold;font-size:12px}.blanco td{height:22px}.blanco td:last-child{width:45%}.prom td{border:none;text-align:left;font-weight:bold}
    table{margin-bottom:10px}`;
  const cuerpo = `<div class="enc"><div>COMPRA DE MADERA EN TABLAS</div><div>PROVEEDOR : ${esc(h.proveedor || '')}</div>
    <div>ESTADO : HÚMEDA · ${esc(esp)}</div><div>FECHA : ${f1 === f2 ? f1 : f1 + ' al ' + f2} · LIQUIDACIÓN N.º ${l.consecutivo}</div></div>
    <div class="cols"><div class="izq"><div class="tit">COMPRA Y CODIFICACIÓN DE MADERA</div>
    <table><tr><th>#</th><th>COD</th><th>PIES TAB</th><th>LAR</th><th>ESP</th><th>CANT</th></tr>
    ${d.map((x, i) => `<tr><td>${i + 1}</td><td>${esc(x.codigo)}</td><td>${num(x.pies_humedos)}</td><td>${n2(x.largo_pies)}</td><td>${num(x.espesor_pulg, 1)}</td><td>${x.num_tablas ?? ''}</td></tr>`).join('')}
    <tr class="tot"><td></td><td>TOTAL</td><td>${num(pies)}</td><td></td><td></td><td>${num(d.reduce((a, x) => a + Number(x.num_tablas || 0), 0))}</td></tr></table></div>
    <div class="der"><div class="tit">RESUMEN</div>
    <table><tr><th>Largo</th><th>Esp</th><th>FT</th></tr>
    ${filasRes.map(([k, v], i) => { const [la, e] = k.split('|'); return `<tr><td>${n2(la)}</td><td>${num(e, 1)}</td><td class="r">${num(v)}</td></tr>`; }).join('')}
    <tr class="tot"><td colspan="2">TOTAL</td><td class="r">${num(pies)}</td></tr></table>
    <table class="cat"><tr><th></th><th>Pies</th><th>Precio</th><th>Total</th></tr>
    ${cats.map(c => `<tr><td>${c.nom}</td><td class="r">${num(c.pies)}</td><td class="r">${m(c.precio)}</td><td class="r">${m(c.total)}</td></tr>`).join('')}
    <tr class="tot"><td>Total</td><td class="r">${num(pies)}</td><td></td><td class="r">${m(h.valor_bruto)}</td></tr></table>
    <table class="prom"><tr><td>PROMEDIO CORTA</td><td>${pct(pies - piesLarga)}</td></tr><tr><td>PROMEDIO LARGA</td><td>${pct(piesLarga)}</td></tr>
    <tr><td>PROMEDIO COMPRA</td><td>${m(pies ? Math.round(h.valor_bruto / pies) : 0)}</td></tr></table>
    <table class="cat blanco"><tr><td>DESCUENTO FLETE</td><td></td></tr><tr><td>DESCUENTO COTEROS</td><td></td></tr>
    <tr class="saldo"><td>SALDO A PAGAR</td><td></td></tr></table><p style="font-size:9.5px">Descuentos y saldo los diligencia Tesorería.</p>
    <p style="font-size:10px">Estado: ${esc(l.estado)}${l.fecha_pago ? ' · Pagada ' + fecha(l.fecha_pago) + ' · Comp. ' + esc(l.comprobante_pago || '') : ''}</p></div></div>`;
  imprimir(`Liquidación ${l.consecutivo} ${h.proveedor || ''}`, cuerpo, css);
};

/* =====================================================================
   SECADO (lo registra personal de CWP con los reportes de Macondo)
   ===================================================================== */
async function vSecado(sub = 'remisiones') {
  const t = pestanas([['remisiones', 'Recibido Macondo'], ['horno', 'Ingreso a cámara'], ['hornos', 'Cámaras en secado'], ['seco', 'Despacho seco']], sub, 'secado');
  const m = await maestros();
  if (sub === 'remisiones') {
    const r = await q(sb.from('remision_macondo').select('remision_id,consecutivo,fecha_despacho,placa,remision_macondo_detalle(estiba(codigo,pies_humedos))').is('fecha_firma', null).order('remision_id'));
    $app.innerHTML = t + `<p class="nota">Remisiones enviadas que Macondo aún no ha confirmado.</p><ul class="lista">${r.map(x => {
      const pies = x.remision_macondo_detalle.reduce((s, d) => s + Number(d.estiba.pies_humedos), 0);
      return `<li><div class="crece"><b>Remisión ${x.consecutivo}</b> · ${fechaHora(x.fecha_despacho)}<br><span class="nota">${x.remision_macondo_detalle.length} estibas · ${num(pies)} pies · hace ${dias(x.fecha_despacho)} días</span></div>
      <button class="boton chico" data-acc="confirmarRem" data-id="${x.remision_id}" data-c="${x.consecutivo}">Confirmar</button></li>`; }).join('') || '<li>Todo confirmado</li>'}</ul>`;
    return;
  }
  if (sub === 'horno') {
    const d = await q(sb.from('estiba').select('codigo,espesor_pulg,largo_pies,pies_humedos,especie(nombre)').eq('estado', 'EN_MACONDO').order('codigo'));
    $app.innerHTML = t + `<div class="tarjeta"><p class="nota">Con el reporte de Macondo: escriba la cámara de secado y marque los códigos que ingresaron (o escanéelos). Escriba al lado de cada una su código PKT de Macondo.</p>
      <button class="boton sec" data-acc="exportarHumedoMacondo" style="margin-bottom:10px">⬇️ Exportar a Excel lo húmedo en Macondo</button>
      <label>Horno de Macondo</label>${opciones('hHorno', HORNOS, '')}
      <label>N.º de reporte Macondo (opcional)</label><input id="hCarga">
      <button class="boton azul" data-acc="escHorno" style="margin-bottom:10px">📷 Escanear o escribir código</button>
      <ul class="lista">${d.map(x => `<li><input type="checkbox" class="hSel" value="${esc(x.codigo)}"><div class="crece"><b>${esc(x.codigo)}</b> · ${esc(x.especie.nombre)} ${num(x.espesor_pulg, 2)}" × ${num(x.largo_pies, 1)}' · ${num(x.pies_humedos)} pies
      <input class="hCons" data-c="${esc(x.codigo)}" placeholder="PKT de Macondo (ej. PKT1234)" autocapitalize="characters" style="margin-top:6px"></div></li>`).join('') || '<li>No hay estibas en patio de Macondo</li>'}</ul>
      <label>Fecha y hora de ingreso (reportada)</label><input id="hFecha" type="datetime-local" value="${ahoraLocal()}">
      <button class="boton" data-acc="ingresoHorno">Registrar ingreso a cámara</button></div>`;
    document.querySelectorAll('.hCons').forEach(i => i.addEventListener('input', () => { const c = document.querySelector(`.hSel[value="${i.dataset.c}"]`); if (i.value) c.checked = true; }));
    return;
  }
  if (sub === 'hornos') {
    const d = await q(sb.from('carga_horno').select('carga_id,horno,consecutivo_carga_macondo,fecha_encendido,carga_horno_detalle(consecutivo_macondo,estiba(codigo,pies_humedos,espesor_pulg,largo_pies,especie(nombre)))').is('fecha_apagado', null).order('fecha_encendido'));
    const relacion = det => {
      const g = {};
      det.forEach(x => { const e = x.estiba, k = `${e.especie.nombre}|${Number(e.espesor_pulg)}|${Number(e.largo_pies)}`;
        (g[k] = g[k] || {esp: e.especie.nombre, espesor: Number(e.espesor_pulg), largo: Number(e.largo_pies), cods: [], pies: 0});
        g[k].cods.push(e.codigo + (x.consecutivo_macondo && x.consecutivo_macondo !== 'SIN PKT' && x.consecutivo_macondo !== e.codigo ? ` (${x.consecutivo_macondo})` : '')); g[k].pies += Number(e.pies_humedos); });
      return Object.values(g).sort((a, b) => a.esp.localeCompare(b.esp) || a.espesor - b.espesor || a.largo - b.largo);
    };
    $app.innerHTML = t + (d.map(x => { const r = relacion(x.carga_horno_detalle), tp = r.reduce((s, y) => s + y.pies, 0);
      return `<div class="tarjeta"><div style="display:flex;gap:10px;align-items:center"><div class="crece" style="flex:1"><b>${esc(x.horno)}</b>${x.consecutivo_carga_macondo ? ' · ' + esc(x.consecutivo_carga_macondo) : ''}<br>
      <span class="nota">Ingresó ${fechaHora(x.fecha_encendido)} · <b>${dias(x.fecha_encendido)} días</b> · ${x.carga_horno_detalle.length} estibas · ${num(tp)} pies</span></div>
      <div style="display:flex;flex-direction:column;gap:6px"><button class="boton chico" data-acc="apagarHorno" data-id="${x.carga_id}" data-h="${esc(x.horno)}">Terminó secado</button>
      <button class="boton sec chico" data-acc="cambiarHorno" data-id="${x.carga_id}">${HORNOS.includes(x.horno) ? 'Cambiar horno' : 'Asignar horno'}</button>
      ${PERFIL.rol === 'ADMIN' ? `<button class="boton sec chico" data-acc="corregirCarga" data-id="${x.carga_id}" data-h="${esc(x.horno)}" data-e="${x.fecha_encendido}" data-a="">✏️ Fechas</button>` : ''}</div></div>
      <details style="margin-top:10px"><summary style="cursor:pointer;font-weight:700;color:var(--madera2)">Ver relación por espesor y largo</summary>
      <div style="margin-top:8px">${r.map(y => `<div style="border-top:1px solid var(--linea);padding:8px 0">
        <b>${esc(y.esp)} ${num(y.espesor, 2)}" × ${num(y.largo, 1)}'</b> · ${y.cods.length} estiba${y.cods.length > 1 ? 's' : ''} · <b>${num(y.pies)} pies</b>
        <div class="nota" style="margin-top:2px">${esc(y.cods.join(' · '))}</div></div>`).join('')}
      <div style="border-top:2px solid var(--madera2);padding:8px 0;font-weight:800">Total: ${x.carga_horno_detalle.length} estibas · ${num(tp)} pies</div></div></details></div>`; }).join('') || '<div class="aviso verde">No hay cámaras en secado.</div>');
    if (PERFIL.rol === 'ADMIN') {
      const desde = new Date(Date.now() - 45 * 864e5).toISOString();
      const fin = await q(sb.from('carga_horno').select('carga_id,horno,consecutivo_carga_macondo,fecha_encendido,fecha_apagado,carga_horno_detalle(estiba(pies_humedos))')
        .not('fecha_apagado', 'is', null).gte('fecha_apagado', desde).order('fecha_apagado', {ascending: false}));
      $app.insertAdjacentHTML('beforeend', `<h3>Cargas terminadas (últimos 45 días)</h3><ul class="lista">${fin.map(x => `<li><div class="crece"><b>${esc(x.horno)}</b>${x.consecutivo_carga_macondo ? ' · ' + esc(x.consecutivo_carga_macondo) : ''}<br>
        <span class="nota">Ingreso ${fechaHora(x.fecha_encendido)} → fin ${fechaHora(x.fecha_apagado)} · ${Math.round((new Date(x.fecha_apagado) - new Date(x.fecha_encendido)) / 864e5)} días · ${x.carga_horno_detalle.length} estibas · ${num(x.carga_horno_detalle.reduce((a, y) => a + Number(y.estiba.pies_humedos), 0))} pies</span></div>
        <button class="boton sec chico" data-acc="corregirCarga" data-id="${x.carga_id}" data-h="${esc(x.horno)}" data-e="${x.fecha_encendido}" data-a="${x.fecha_apagado}">✏️ Fechas</button></li>`).join('') || '<li>Sin cargas terminadas</li>'}</ul>`);
    }
    return;
  }
  const d = await q(sb.from('estiba').select('codigo,consecutivo_macondo,espesor_pulg,largo_pies,pies_humedos,especie(nombre)').eq('estado', 'SECA_MACONDO').order('codigo'));
  $app.innerHTML = t + `<div class="tarjeta"><p class="nota">Según el documento de Macondo, toque las estibas que despachó secas.</p>
    <div class="barra-fija"><p id="sResumen" class="aviso verde">0 estibas seleccionadas</p></div>
    <div class="grilla">${d.map(x => `<label class="ficha"><input type="checkbox" class="sSel" value="${esc(x.codigo)}" data-pies="${x.pies_humedos}">
      <b>${esc(x.codigo)}</b> · ${num(x.pies_humedos)} p<br>${esc(x.especie.nombre)} ${num(x.espesor_pulg, 2)}" × ${num(x.largo_pies, 1)}'<br>
      <span class="nota">PKT ${esc(x.consecutivo_macondo || '—')}</span></label>`).join('') || '<p>No hay estibas secas en Macondo</p>'}</div>
    <label>N.º de documento de Macondo</label><input id="sDoc">${campoFecha('sFecha', 'Fecha del despacho de Macondo')}<label>Foto del documento (opcional)</label><input id="sFoto" type="file" accept="image/*" capture="environment">
    <button class="boton" data-acc="despachoSeco">Registrar despacho seco</button></div>`;
  document.querySelectorAll('.sSel').forEach(c => c.addEventListener('change', () => {
    const sel = [...document.querySelectorAll('.sSel:checked')];
    document.getElementById('sResumen').textContent = `${sel.length} estibas seleccionadas · ${num(sel.reduce((a, x) => a + Number(x.dataset.pies), 0))} pies`;
  }));
}
ACC.confirmarRem = el => abrirModal(`<h3>Confirmar recibido · Remisión ${el.dataset.c}</h3>
  <label>Nombre de quien confirmó en Macondo</label><input id="cfNombre"><label>Fecha y hora del recibido</label><input id="cfFecha" type="datetime-local" value="${ahoraLocal()}">
  <label>Captura del WhatsApp donde Macondo confirma (opcional)</label><input id="cfFoto" type="file" accept="image/*">
  <button class="boton" data-acc="guardarConfRem" data-id="${el.dataset.id}" data-c="${el.dataset.c}">Confirmar</button><button class="boton sec" data-acc="cerrar">Cancelar</button>`);
ACC.guardarConfRem = btn => conBoton(btn, async () => {
  if (!val('cfNombre')) return toast('Escriba quién confirmó en Macondo', 'alerta');
  const foto = await subirFoto('cfFoto', 'remisiones');
  await rpc('fn_confirmar_remision', {p_rem: Number(btn.dataset.id), p_firmado_por: val('cfNombre'), p_fecha: aISO(val('cfFecha')), p_foto: foto});
  vSecado('remisiones');
  avisoGrupo('Recibido confirmado', `*Macondo recibió la remisión ${btn.dataset.c}*\nConfirmó: ${val('cfNombre')}` + firma());
});
ACC.ingresoHorno = btn => conBoton(btn, async () => {
  const sel = [...document.querySelectorAll('.hSel:checked')].map(c => c.value);
  if (!sel.length) return toast('Marque las estibas', 'alerta');
  const cons = sel.map(c => document.querySelector(`.hCons[data-c="${c}"]`).value.trim().toUpperCase() || c);
  if (cons.some((x, i) => x === sel[i]) && !confirm('Hay estibas marcadas sin código PKT de Macondo. ¿Registrar así de todas formas?')) return;
  const horno = opcionVal('hHorno');
  if (!horno) return toast('Escoja el horno de Macondo', 'alerta');
  await rpc('fn_ingreso_horno', {p_horno: horno, p_carga_macondo: val('hCarga') || null, p_codigos: sel, p_consec_macondo: cons, p_encendido: aISO(val('hFecha'))});
  const txt = `*Ingreso a secado – Macondo ${horno}*${val('hCarga') ? ' · reporte ' + val('hCarga') : ''}\nIngreso: ${fechaHora(aISO(val('hFecha')))}\n` + sel.map((c, i) => cons[i] !== c ? `${c} → ${cons[i]}` : `${c} (sin PKT)`).join('\n') + `\n*${sel.length} estibas*` + firma();
  vSecado('horno'); avisoGrupo(`${sel.length} estibas en ${horno}`, txt);
});
ACC.escHorno = async () => {
  const c = (await escanear()) || prompt('Código de la estiba'); if (!c) return;
  const box = document.querySelector(`.hSel[value="${c.toUpperCase().trim()}"]`);
  if (!box) return toast(`${c} no está en la lista de estibas en Macondo`, 'error');
  box.checked = true; toast(`${c.toUpperCase()} marcada`);
};
ACC.cambiarHorno = el => abrirModal(`<h3>¿En qué horno está esta carga?</h3>${opciones('chHorno', HORNOS, '')}
  <button class="boton" data-acc="guardarHorno" data-id="${el.dataset.id}">Guardar</button><button class="boton sec" data-acc="cerrar">Cancelar</button>`);
ACC.guardarHorno = btn => conBoton(btn, async () => {
  if (!opcionVal('chHorno')) return toast('Escoja el horno', 'alerta');
  await rpc('fn_cambiar_camara', {p_carga: Number(btn.dataset.id), p_horno: opcionVal('chHorno')});
  cerrarModal(); toast('Horno asignado'); vSecado('hornos');
});
const aLocal = iso => { if (!iso) return ''; const d = new Date(iso); return new Date(d - d.getTimezoneOffset() * 6e4).toISOString().slice(0, 16); };
ACC.corregirCarga = btn => abrirModal(`<h3>Corregir fechas · ${esc(btn.dataset.h)}</h3>
  <label>Ingreso a horno</label><input id="ccEnc" type="datetime-local" value="${aLocal(btn.dataset.e)}">
  ${btn.dataset.a ? `<label>Fin de secado (Macondo apagó)</label><input id="ccApa" type="datetime-local" value="${aLocal(btn.dataset.a)}">` : ''}
  <label>Motivo de la corrección</label><input id="ccMot" placeholder="Ej.: Macondo apagó el 30-nov, se registró tarde">
  <p class="nota">El ingreso no puede ser antes de la remisión a Macondo y el fin no puede ser después del primer despacho seco de esa carga. Todo cambio queda registrado.</p>
  <button class="boton" data-acc="guardarCarga" data-id="${btn.dataset.id}">Guardar corrección</button><button class="boton sec" data-acc="cerrar">Cancelar</button>`);
ACC.guardarCarga = btn => conBoton(btn, async () => {
  if (!val('ccMot')) return toast('Escriba el motivo de la corrección', 'alerta');
  const apa = document.getElementById('ccApa');
  const r = await rpc('fn_corregir_carga', {p_carga: Number(btn.dataset.id), p_encendido: aISO(val('ccEnc')), p_apagado: apa ? aISO(apa.value) : null, p_motivo: val('ccMot')});
  cerrarModal(); toast(r); vSecado('hornos');
});
ACC.apagarHorno = el => abrirModal(`<h3>Fin de secado · ${esc(el.dataset.h)}</h3><label>Fecha y hora en que Macondo apagó / terminó (reportada)</label><input id="apFecha" type="datetime-local" value="${ahoraLocal()}">
  <button class="boton" data-acc="guardarApagado" data-id="${el.dataset.id}" data-h="${esc(el.dataset.h)}">Registrar fin de secado</button><button class="boton sec" data-acc="cerrar">Cancelar</button>`);
ACC.guardarApagado = btn => conBoton(btn, async () => {
  await rpc('fn_apagar_horno', {p_carga: Number(btn.dataset.id), p_apagado: aISO(val('apFecha'))});
  const txt = `*Fin de secado – Macondo ${btn.dataset.h}*\nTerminó: ${fechaHora(aISO(val('apFecha')))}\nLas estibas quedan secas en Macondo, pendientes de despacho a CWP.` + firma();
  vSecado('hornos'); avisoGrupo('Fin de secado registrado', txt);
});
ACC.despachoSeco = btn => conBoton(btn, async () => {
  const sel = [...document.querySelectorAll('.sSel:checked')].map(c => c.value);
  if (!sel.length) return toast('Marque las estibas', 'alerta');
  if (!val('sDoc')) return toast('Escriba el número de documento de Macondo', 'alerta');
  const pies = sel.map(c => Number(document.querySelector(`.sSel[value="${c}"]`).dataset.pies));
  const hum = sel.map(() => null);
  const rec = await rpc('fn_despacho_seco', {p_documento: val('sDoc'), p_codigos: sel, p_pies_secos: pies, p_humedad: hum, p_fecha: fechaVal('sFecha')});
  const foto = await subirFoto('sFoto', 'despachos_secos');
  if (foto) await rpc('fn_soporte_despacho_seco', {p_rec: rec, p_foto: foto});
  const txt = `*Macondo despacha madera seca – documento ${val('sDoc')}*\n` + sel.map((c, i) => `${c} · ${num(pies[i])} pies secos${hum[i] != null ? ' · ' + hum[i] + '% hum.' : ''}`).join('\n') +
    `\n*Total: ${sel.length} estibas · ${num(pies.reduce((a, b) => a + b, 0))} pies*\nPendiente de recibido en Bodega 9.` + firma();
  vSecado('seco'); avisoGrupo('Despacho seco registrado', txt);
});

/* =====================================================================
   BODEGA 9
   ===================================================================== */
async function vB9(sub = 'recibir') {
  const t = pestanas([['recibir', 'Recibir madera seca'], ['inventario', 'Inventario seco'], ['sobrante', 'Sobrante de producción']], sub, 'b9');
  if (sub === 'sobrante') return vSobrante(t);
  if (sub === 'inventario') {
    const d = await todo('v_saldo_b9', '*', x => x.gt('saldo_pies', 0).order('fecha_entrada_b9'));
    CACHE.inv = d;
    $app.innerHTML = t + `<div class="fila"><select id="iEsp"><option value="">Todas las especies</option><option>ROBLE</option><option>TECA</option></select>
      <select id="iEspesor"><option value="">Todos los espesores</option>${ESPESORES.map(e => `<option value="${e}">${e}"</option>`).join('')}</select>
      <select id="iLargo"><option value="">Todos los largos</option>${LARGOS.map(e => `<option value="${e}">${e}'</option>`).join('')}</select></div><div id="iRes"></div>`;
    const pintar = () => {
      const f = d.filter(x => (!val('iEsp') || x.especie === val('iEsp')) && (!val('iEspesor') || Number(x.espesor_pulg) === Number(val('iEspesor'))) && (!val('iLargo') || Number(x.largo_pies) === Number(val('iLargo'))));
      document.getElementById('iRes').innerHTML = `<p class="aviso verde">${f.length} estibas · ${num(f.reduce((s, x) => s + Number(x.saldo_pies), 0))} pies</p>
        <div class="desliza"><table class="tabla"><tr><th>Código</th><th>Especie</th><th>Esp.</th><th>Largo</th><th>Saldo</th><th>Entró</th><th>Sin mover</th></tr>
        ${f.map(x => `<tr><td>${esc(x.codigo)}</td><td>${esc(x.especie)}</td><td>${num(x.espesor_pulg, 2)}"</td><td>${num(x.largo_pies, 1)}'</td><td>${num(x.saldo_pies)}</td><td>${fecha(x.fecha_entrada_b9)}</td><td>${dias(x.ultimo_movimiento)} d</td></tr>`).join('')}</table></div>`;
    };
    ['iEsp', 'iEspesor', 'iLargo'].forEach(i => document.getElementById(i).addEventListener('change', pintar)); pintar();
    return;
  }
  const r = await q(sb.from('recepcion_seca').select('recepcion_id,documento_macondo,fecha_despacho,recepcion_seca_detalle(pies_secos,humedad_pct,estiba(codigo,pies_humedos,espesor_pulg,largo_pies,especie(nombre)))').is('fecha_recibido', null).order('recepcion_id'));
  $app.innerHTML = t + `${r.map(x => `<div class="tarjeta"><b>Documento Macondo ${esc(x.documento_macondo)}</b> · ${fechaHora(x.fecha_despacho)}
    <div class="desliza" style="margin-top:8px"><table class="tabla"><tr><th>Código</th><th>Especie</th><th>Esp.</th><th>Largo</th><th>Pies</th></tr>
    ${x.recepcion_seca_detalle.map(d => `<tr><td>${esc(d.estiba.codigo)}</td><td>${esc(d.estiba.especie.nombre)}</td><td>${num(d.estiba.espesor_pulg, 2)}"</td><td>${num(d.estiba.largo_pies, 1)}'</td><td>${num(d.pies_secos)}</td></tr>`).join('')}</table></div>
    <button class="boton verde" data-acc="recibirB9" data-id="${x.recepcion_id}" data-doc="${esc(x.documento_macondo)}">Recibido a satisfacción</button>
    <button class="boton sec" data-acc="novedadB9" data-id="${x.recepcion_id}" data-doc="${esc(x.documento_macondo)}">Recibir con novedad</button></div>`).join('') || '<div class="aviso verde">No hay despachos secos pendientes por recibir.</div>'}`;
}
ACC.recibirB9 = el => abrirModal(`<h3>Recibido a satisfacción · ${esc(el.dataset.doc)}</h3>${campoFecha('rbFecha', 'Fecha en que llegó a Bodega 9')}
  <button class="boton verde" data-acc="confirmarRecibido" data-id="${el.dataset.id}" data-doc="${esc(el.dataset.doc)}">Confirmar recibido</button><button class="boton sec" data-acc="cerrar">Cancelar</button>`);
ACC.confirmarRecibido = btn => conBoton(btn, async () => {
  await rpc('fn_recibir_seca_b9', {p_rec: Number(btn.dataset.id), p_usuario: PERFIL.usuario_id, p_satisfaccion: true, p_obs: null, p_fecha: fechaVal('rbFecha')});
  vB9('recibir'); avisoGrupo('Madera seca ingresada a Bodega 9', `*Recibido a satisfacción en Bodega 9*\nDocumento Macondo ${btn.dataset.doc}` + firma());
});
ACC.novedadB9 = el => abrirModal(`<h3>Recibir con novedad</h3><div class="aviso amarillo">La madera NO entrará al inventario de Bodega 9 hasta que gerencia resuelva la novedad.</div>
  <label>Describa la novedad</label><textarea id="nvObs" rows="3"></textarea>${campoFecha('nvFecha')}
  <button class="boton rojo" data-acc="guardarNovedad" data-id="${el.dataset.id}" data-doc="${esc(el.dataset.doc)}">Registrar novedad</button><button class="boton sec" data-acc="cerrar">Cancelar</button>`);
ACC.guardarNovedad = btn => conBoton(btn, async () => {
  if (!val('nvObs')) return toast('Describa la novedad', 'alerta');
  await rpc('fn_recibir_seca_b9', {p_rec: Number(btn.dataset.id), p_usuario: PERFIL.usuario_id, p_satisfaccion: false, p_obs: val('nvObs'), p_fecha: fechaVal('nvFecha')});
  vB9('recibir'); avisoGrupo('Novedad registrada', `*NOVEDAD en recibido de madera seca*\nDocumento Macondo ${btn.dataset.doc}\n${val('nvObs')}` + firma());
});

/* =====================================================================
   PRODUCCIÓN
   ===================================================================== */
async function vProduccion(sub = 'plan') {
  if (sub !== 'cerradas') sub = 'plan';
  const t = pestanas([['plan', 'OP abiertas'], ['cerradas', 'OP cerradas']], sub, 'produccion');
  const cerr = sub === 'cerradas';
  const ops = await q(sb.from('orden_produccion').select('*').in('estado', cerr ? ['CERRADA'] : ['PLANEADA', 'EN_PROCESO'])
    .order('fecha_programada', {ascending: !cerr}).limit(cerr ? 100 : 1000));
  {
    const ids = ops.map(o => o.op);
    const items = ids.length ? await q(sb.from('op_item').select('*').in('op', ids).order('item_id')) : [];
    const sal = ids.length ? await q(sb.from('movimiento_b9').select('op,pies,estiba!movimiento_b9_estiba_id_fkey(espesor_pulg,especie(nombre))').eq('tipo', 'SALIDA_OP').in('op', ids)) : [];
    $app.innerHTML = t + (cerr ? '<h3>Últimas OP cerradas</h3>' : '<button class="boton" data-acc="nuevaOP">+ Nueva OP</button><h3>OP abiertas</h3>') + `${ops.map(o => {
      const it = items.filter(x => x.op === o.op), sx = sal.filter(x => x.op === o.op && x.estiba), g = {};
      sx.forEach(x => { const k = `${x.estiba.especie.nombre} ${num(x.estiba.espesor_pulg, 2)}"`; g[k] = g[k] || {n: 0, p: 0}; g[k].n++; g[k].p += Math.abs(Number(x.pies)); });
      return `<div class="tarjeta"><b>OP ${esc(o.op)}</b> <span class="nota">· ${fecha(o.fecha_programada)} · ${{EN_PROCESO: 'En proceso', PLANEADA: 'Planeada', CERRADA: 'Cerrada'}[o.estado] || o.estado}</span>
      ${it.length ? `<table class="tabla" style="margin-top:8px;width:100%;min-width:0;table-layout:fixed;font-size:13px"><tr><th style="width:36%">Cliente</th><th>Producto</th><th class="derecha" style="width:52px">Cant.</th><th style="width:34px"></th></tr>${it.map(x => `<tr><td style="white-space:normal;word-break:break-word">${esc(x.cliente)}</td><td style="white-space:normal;word-break:break-word">${esc(x.producto)}</td>
        <td class="derecha"><a href="javascript:void 0" data-acc="cantItem" data-id="${x.item_id}" data-op="${esc(o.op)}" data-c="${x.cantidad}" title="Cambiar cantidad">${num(x.cantidad)}</a></td>
        <td style="text-align:center">${cerr ? '' : `<a href="javascript:void 0" data-acc="quitarItem" data-id="${x.item_id}" data-op="${esc(o.op)}" data-n="${it.length}" title="Quitar producto" style="color:#b3261e;font-weight:bold">✕</a>`}</td></tr>`).join('')}</table>`
        : `<p class="nota">${esc(o.cliente || '')} · ${esc(o.referencia || '')} · ${num(o.cantidad)} und</p>`}
      <p class="nota" style="margin-top:8px"><b>Madera entregada:</b> ${Object.entries(g).map(([k, v]) => `${k}: ${v.n} estibas · ${num(v.p)} pies`).join(' | ') || 'todavía nada'}</p>
      <div style="display:flex;gap:8px;margin-top:6px;flex-wrap:wrap">${cerr ? `<button class="boton sec chico" data-acc="reabrirOP" data-op="${esc(o.op)}">Reabrir OP</button>` : `<button class="boton sec chico" data-acc="agregarItem" data-op="${esc(o.op)}">+ Producto</button><button class="boton sec chico" data-acc="cerrarOP" data-op="${esc(o.op)}">Cerrar OP</button>`}
      ${sx.length || cerr ? '' : `<button class="boton sec chico" style="color:#b3261e;border-color:#b3261e" data-acc="eliminarOP" data-op="${esc(o.op)}">Eliminar OP</button>`}</div></div>`; }).join('') || `<p class="nota">No hay OP ${cerr ? 'cerradas' : 'abiertas'}.</p>`}`;
    return;
  }
  const sols = await q(sb.from('solicitud_madera').select('*,especie(nombre)').eq('estado', 'ABIERTA').order('fecha', {ascending: false}));
  $app.innerHTML = t + `<div class="tarjeta"><label>OP</label><select id="pOp"><option value="">— Seleccione —</option>${ops.map(o => `<option value="${esc(o.op)}">${esc(o.op)} · ${esc(o.cliente)} · ${esc(o.referencia)}</option>`).join('')}</select>
    ${ops.length ? '' : '<p class="nota">No hay OP abiertas: créelas en la pestaña Plan / OP.</p>'}
    <label>Especie</label>${opciones('pEsp', m.especies.map(e => e.nombre), 'ROBLE')}
    <label>Espesor</label>${opciones('pEspesor', ESPESORES, '', '"')}
    <label>Largo (opcional)</label>${opciones('pLargo', ['Cualquiera', ...LARGOS], 'Cualquiera')}
    <label>Pies que necesita</label><input id="pPies" inputmode="decimal">
    <button class="boton" data-acc="pedirMadera">Enviar solicitud a Bodega 9</button></div>
    <h3>Solicitudes abiertas</h3><ul class="lista">${sols.map(s => `<li><div class="crece"><b>${esc(s.op)}</b> · ${esc(s.especie.nombre)} ${num(s.espesor_pulg, 2)}"${s.largo_pies ? ' × ' + num(s.largo_pies, 1) + "'" : ''} · ${num(s.pies_solicitados)} pies<br>
    <span class="nota">${fechaHora(s.fecha)}</span></div><button class="boton sec chico" data-acc="anularSol" data-id="${s.solicitud_id}">Anular</button></li>`).join('') || '<li>Sin solicitudes abiertas</li>'}</ul>`;
}
ACC.pedirMadera = btn => conBoton(btn, async () => {
  const m = await maestros(), lar = opcionVal('pLargo');
  if (!val('pOp') || !opcionVal('pEspesor') || !numVal('pPies')) return toast('Complete OP, espesor y pies', 'alerta');
  await q(sb.from('solicitud_madera').insert({op: val('pOp'), especie_id: m.especieId(opcionVal('pEsp')), espesor_pulg: Number(opcionVal('pEspesor')),
    largo_pies: lar === 'Cualquiera' ? null : Number(lar), pies_solicitados: numVal('pPies'), solicitado_por: PERFIL.usuario_id}));
  const txt = `*Producción pide madera*\nOP ${val('pOp')} · ${opcionVal('pEsp')} ${opcionVal('pEspesor')}"${lar === 'Cualquiera' ? '' : ' × ' + lar + "'"} · ${num(numVal('pPies'))} pies` + firma();
  vProduccion('pedir'); avisoGrupo('Solicitud enviada a Bodega 9', txt);
});
ACC.anularSol = btn => conBoton(btn, async () => { await q(sb.from('solicitud_madera').update({estado: 'ANULADA'}).eq('solicitud_id', Number(btn.dataset.id))); toast('Solicitud anulada'); vProduccion('pedir'); });
ACC.eliminarOP = btn => conBoton(btn, async () => {
  if (!confirm('¿Eliminar la OP ' + btn.dataset.op + ' y sus productos? No se puede deshacer.')) return;
  await rpc('fn_eliminar_op', {p_op: btn.dataset.op}); toast('OP eliminada'); vProduccion('plan');
});
ACC.reabrirOP = btn => conBoton(btn, async () => { if (!confirm('¿Reabrir la OP ' + btn.dataset.op + '?')) return;
  const mv = await q(sb.from('movimiento_b9').select('movimiento_id').eq('op', btn.dataset.op).limit(1));
  await q(sb.from('orden_produccion').update({estado: mv.length ? 'EN_PROCESO' : 'PLANEADA'}).eq('op', btn.dataset.op)); toast('OP reabierta'); vProduccion('plan'); });
ACC.cerrarOP = btn => conBoton(btn, async () => { if (!confirm('¿Cerrar la OP ' + btn.dataset.op + '?')) return; await q(sb.from('orden_produccion').update({estado: 'CERRADA'}).eq('op', btn.dataset.op)); toast('OP cerrada'); vProduccion('plan'); });
const filaItem = () => `<div class="tarjeta itemF" style="padding:10px;margin:8px 0"><label>Cliente</label><select class="itCli">${CLIENTES.map(c => `<option>${c}</option>`).join('')}</select>
  <div class="fila"><div style="flex:2"><label>Producto</label><input class="itProd"></div><div><label>Cantidad</label><input class="itCant" inputmode="numeric"></div></div></div>`;
ACC.nuevaOP = () => {
  abrirModal(`<h3>Nueva OP</h3><div class="fila"><div><label>Número de OP</label><input id="opNum" autocapitalize="characters"></div>
    <div><label>Fecha programada</label><input id="opFecha" type="date" value="${hoyISO()}"></div></div>
    <p class="nota">Agregue cada producto con su cliente y cantidad. La madera la carga el yalero al hacer la salida a producción.</p>
    <div id="opItems">${filaItem()}</div><button class="boton sec chico" data-acc="masItem">+ Otro producto</button>
    <button class="boton" data-acc="guardarOP">Guardar OP</button><button class="boton sec" data-acc="cerrar">Cancelar</button>`);
};
// Mantiene el resumen de la OP (cliente, referencia, cantidad) al día con sus productos
async function resumirOP(op) {
  const it = await q(sb.from('op_item').select('cliente,producto,cantidad').eq('op', op));
  if (!it.length) return;
  const cl = [...new Set(it.map(x => x.cliente))];
  await q(sb.from('orden_produccion').update({cliente: cl.length > 1 ? 'VARIOS' : cl[0], referencia: it.map(x => x.producto).join(', ').slice(0, 200),
    cantidad: it.reduce((a, x) => a + x.cantidad, 0)}).eq('op', op));
}
ACC.agregarItem = btn => {
  CACHE.opItem = btn.dataset.op;
  abrirModal(`<h3>Agregar productos a OP ${esc(btn.dataset.op)}</h3><div id="opItems">${filaItem()}</div>
    <button class="boton sec chico" data-acc="masItem">+ Otro producto</button>
    <button class="boton" data-acc="guardarItems">Guardar</button><button class="boton sec" data-acc="cerrar">Cancelar</button>`);
};
ACC.guardarItems = btn => conBoton(btn, async () => {
  const op = CACHE.opItem;
  const items = [...document.querySelectorAll('.itemF')].map(f => ({op, cliente: f.querySelector('.itCli').value, producto: f.querySelector('.itProd').value.trim(),
    cantidad: Number(f.querySelector('.itCant').value.replace(/\D/g, ''))})).filter(x => x.producto || x.cantidad);
  if (!items.length || items.some(x => !x.producto || !x.cantidad)) return toast('Cada producto necesita nombre y cantidad', 'alerta');
  await q(sb.from('op_item').insert(items)); await resumirOP(op);
  cerrarModal(); toast('Productos agregados'); vProduccion('plan');
});
ACC.quitarItem = async btn => {
  if (Number(btn.dataset.n) <= 1) return toast('Es el único producto de la OP. Si no va, elimine o cierre la OP.', 'alerta');
  if (!confirm('¿Quitar este producto de la OP ' + btn.dataset.op + '?')) return;
  await q(sb.from('op_item').delete().eq('item_id', Number(btn.dataset.id))); await resumirOP(btn.dataset.op);
  toast('Producto quitado'); vProduccion('plan');
};
ACC.cantItem = async btn => {
  const v = prompt('Nueva cantidad', btn.dataset.c); if (v == null) return;
  const n = Number(String(v).replace(/\D/g, '')); if (!n) return toast('Cantidad no válida', 'alerta');
  await q(sb.from('op_item').update({cantidad: n}).eq('item_id', Number(btn.dataset.id))); await resumirOP(btn.dataset.op);
  toast('Cantidad actualizada'); vProduccion('plan');
};
ACC.masItem = () => document.getElementById('opItems').insertAdjacentHTML('beforeend', filaItem());
ACC.guardarOP = btn => conBoton(btn, async () => {
  const op = val('opNum').toUpperCase();
  const items = [...document.querySelectorAll('.itemF')].map(f => ({op, cliente: f.querySelector('.itCli').value, producto: f.querySelector('.itProd').value.trim(),
    cantidad: Number(f.querySelector('.itCant').value.replace(/\D/g, ''))})).filter(x => x.producto || x.cantidad);
  if (!op) return toast('Escriba el número de OP', 'alerta');
  if (!items.length || items.some(x => !x.producto || !x.cantidad)) return toast('Cada producto necesita nombre y cantidad', 'alerta');
  const clientes = [...new Set(items.map(x => x.cliente))];
  await q(sb.from('orden_produccion').insert({op, cliente: clientes.length > 1 ? 'VARIOS' : clientes[0],
    referencia: items.map(x => x.producto).join(', ').slice(0, 200), cantidad: items.reduce((a, x) => a + x.cantidad, 0), fecha_programada: val('opFecha') || hoyISO()}));
  await q(sb.from('op_item').insert(items));
  cerrarModal(); toast('OP creada'); vProduccion('plan');
});

/* =====================================================================
   ENTREGAS (montacargas): propone la estiba seca más vieja (FIFO)
   ===================================================================== */
async function vEntregas(sub = 'salida', extra) {
  const t = pestanas([['salida', 'Salida a producción'], ['historial', 'Salidas recientes']], sub, 'entregas');
  if (sub === 'atender' && extra) return atenderSolicitud(Number(extra));
  if (sub === 'historial') return vHistorialSalidas(t);
  return vSalida(t);
}
async function vSalida(t) {
  const m = await maestros();
  const ops = await q(sb.from('orden_produccion').select('op,cliente,referencia').in('estado', ['PLANEADA', 'EN_PROCESO']).order('op', {ascending: false}));
  $app.innerHTML = t + `<div class="tarjeta">
    <label>OP</label><select id="slOp"><option value="">— Seleccione —</option>${ops.map(o => `<option value="${esc(o.op)}">${esc(o.op)} · ${esc(o.cliente)} · ${esc(o.referencia)}</option>`).join('')}</select>
    ${ops.length ? '' : '<p class="aviso amarillo">No hay OP abiertas. Deben crearse primero en Producción › Plan / OP.</p>'}
    <label>Especie</label>${opciones('slEsp', m.especies.map(e => e.nombre), 'ROBLE')}
    <label>Espesor</label>${opciones('slEspesor', ESPESORES, '', '"')}
    <label>Largo</label>${opciones('slLargo', ['Todos', ...LARGOS], 'Todos')}
    ${campoFecha('slFecha', 'Fecha de la salida')}</div>
    <div id="slLista"><p class="nota">Escoja el espesor para ver las estibas secas disponibles.</p></div>`;
  ['slEsp', 'slEspesor', 'slLargo'].forEach(id => document.getElementById(id).addEventListener('cambio', cargarDisponibles));
}
async function cargarDisponibles() {
  const esp = opcionVal('slEsp'), espe = opcionVal('slEspesor'), lar = opcionVal('slLargo'), box = document.getElementById('slLista');
  if (!espe) return;
  box.innerHTML = '<p class="cargando">Buscando…</p>';
  const d = await todo('v_saldo_b9', 'codigo,largo_pies,saldo_pies,fecha_entrada_b9,proveedor', x => {
    x = x.gt('saldo_pies', 0).eq('especie', esp).eq('espesor_pulg', Number(espe));
    if (lar !== 'Todos') x = x.eq('largo_pies', Number(lar));
    return x.order('fecha_entrada_b9').order('codigo');
  });
  CACHE.disponibles = d;
  box.innerHTML = `<div class="tarjeta"><b>${d.length} estibas secas de ${esc(esp)} ${espe}"${lar !== 'Todos' ? ' × ' + lar + "'" : ''}</b>
    <span class="nota"> · ${num(d.reduce((a, x) => a + Number(x.saldo_pies), 0))} pies · la más vieja primero</span>
    <div class="grilla">${d.map((x, i) => `<label class="ficha"><input type="checkbox" class="slSel" value="${esc(x.codigo)}" data-pies="${x.saldo_pies}" data-i="${i}">
      <b>${esc(x.codigo)}</b> · ${num(x.saldo_pies)} p<br>Largo ${num(x.largo_pies, 1)}'${i === 0 ? ' <span class="chip VERDE">Primero</span>' : ''}<br>
      <span class="nota">En B9 hace ${dias(x.fecha_entrada_b9)} d</span></label>`).join('') || '<p>No hay estibas secas de esta medida.</p>'}</div>
    <p id="slResumen" class="aviso verde">0 estibas seleccionadas</p>
    <button class="boton verde" data-acc="registrarSalida">Registrar salida a producción</button></div>`;
  document.querySelectorAll('.slSel').forEach(c => c.addEventListener('change', () => {
    const sel = [...document.querySelectorAll('.slSel:checked')];
    document.getElementById('slResumen').textContent = `${sel.length} estibas seleccionadas · ${num(sel.reduce((a, x) => a + Number(x.dataset.pies), 0))} pies`;
  }));
}
ACC.registrarSalida = btn => conBoton(btn, async () => {
  const m = await maestros(), lar = opcionVal('slLargo');
  const sel = [...document.querySelectorAll('.slSel:checked')].sort((a, b) => a.dataset.i - b.dataset.i);
  let op = val('slOp');
  if (!op) return toast('Escoja la OP', 'alerta');
  if (!sel.length) return toast('Seleccione las estibas que entrega', 'alerta');
  const total = sel.reduce((a, x) => a + Number(x.dataset.pies), 0);
  const alertas = await rpc('fn_salida_produccion', {p_op: op, p_codigos: sel.map(c => c.value), p_fecha: fechaVal('slFecha')}) || [];
  const txt = `*Salida de madera a producción*\nOP ${op} · ${opcionVal('slEsp')} ${opcionVal('slEspesor')}"\n` +
    sel.map(c => `${c.value} · ${num(c.dataset.pies)} pies`).join('\n') + `\n*Total: ${sel.length} estibas · ${num(total)} pies*` +
    (alertas.length ? `\n⚠️ No se entregó la más vieja en ${alertas.length} caso(s)` : '') + firma();
  await cargarDisponibles();
  avisoGrupo(alertas.length ? 'Salida registrada con alerta FIFO' : 'Salida registrada', txt);
});
ACC.anularSalida = btn => conBoton(btn, async () => {
  if (!confirm(`¿Anular la salida de ${btn.dataset.c}? La estiba vuelve a Bodega 9.`)) return;
  toast(await rpc('fn_anular_salida', {p_mov: Number(btn.dataset.id)})); vEntregas('historial');
});
async function vHistorialSalidas(t) {
  const d = await q(sb.from('movimiento_b9').select('movimiento_id,fecha,pies,op,cumple_fifo,estiba!movimiento_b9_estiba_id_fkey(codigo,espesor_pulg,largo_pies,especie(nombre))')
    .eq('tipo', 'SALIDA_OP').order('fecha', {ascending: false}).limit(60));
  $app.innerHTML = t + `<ul class="lista">${d.filter(x => x.estiba).map(x => `<li><div class="crece"><b>${esc(x.estiba.codigo)}</b> · ${esc(x.estiba.especie?.nombre || '')} ${num(x.estiba.espesor_pulg, 2)}" × ${num(x.estiba.largo_pies, 1)}' · ${num(Math.abs(x.pies))} pies<br>
    <span class="nota">OP ${esc(x.op)} · ${fechaHora(x.fecha)}</span></div>${x.cumple_fifo === false ? '<span class="chip AMARILLO">FIFO</span>' : ''}
    <button class="boton sec chico" style="color:#b3261e;border-color:#b3261e" data-acc="anularSalida" data-id="${x.movimiento_id}" data-c="${esc(x.estiba.codigo)}">Anular</button></li>`).join('') || '<li>Sin salidas registradas</li>'}</ul>`;
}
async function atenderSolicitud(id) {
  const s = await q(sb.from('solicitud_madera').select('*,especie(nombre),orden_produccion(cliente,referencia)').eq('solicitud_id', id).single());
  if (s.estado !== 'ABIERTA') { $app.innerHTML = `<div class="aviso verde">Solicitud ya atendida.</div><button class="boton" data-acc="ir" data-ruta="entregas">Volver</button>`; return; }
  CACHE.solActual = s;
  const p = await rpc('fn_proponer_estibas', {p_solicitud: id});
  const ent = -(await q(sb.from('movimiento_b9').select('pies').eq('solicitud_id', id))).reduce((a, mv) => a + Number(mv.pies), 0);
  $app.innerHTML = `<button class="boton sec chico" data-acc="ir" data-ruta="entregas">← Solicitudes</button>
    <div class="tarjeta" style="margin-top:10px"><b>${esc(s.op)}</b> · ${esc(s.orden_produccion?.cliente || '')}<br>${esc(s.especie.nombre)} ${num(s.espesor_pulg, 2)}"${s.largo_pies ? ' × ' + num(s.largo_pies, 1) + "'" : ''}
    · pedido <b>${num(s.pies_solicitados)} pies</b> · entregado ${num(ent)} · falta <b>${num(Math.max(0, s.pies_solicitados - ent))}</b></div>
    ${p.length ? `<div class="tarjeta"><p class="nota">Entregue ESTA estiba (la seca más vieja):</p><div class="codigo">${esc(p[0].codigo)}</div>
    <p style="text-align:center">${num(p[0].saldo_pies)} pies · en bodega desde ${fecha(p[0].fecha_entrada_b9)}</p>
    <div class="aviso amarillo">La etiqueta está en el centro del costado izquierdo.</div>
    ${p.length > 1 ? `<p class="nota">Después: ${p.slice(1).map(x => `${esc(x.codigo)} (${num(x.saldo_pies)})`).join(' · ')}</p>` : ''}</div>`
    : '<div class="aviso rojo">No hay estibas secas disponibles de esa especie y medida.</div>'}
    <div class="tarjeta"><button class="boton azul" data-acc="escEntrega">📷 Escanear estiba que entrego</button>
    <label>o escriba el código</label><input id="enCod" autocapitalize="characters" value="">
    <label>Pies entregados (vacío = la estiba completa)</label><input id="enPies" inputmode="decimal">${campoFecha('enFecha', 'Fecha de la entrega')}
    <button class="boton verde" data-acc="entregar" data-id="${id}">Confirmar entrega</button></div>`;
}
ACC.nuevoPedido = async () => {
  const m = await maestros();
  const ops = await q(sb.from('orden_produccion').select('op,cliente,referencia').in('estado', ['PLANEADA', 'EN_PROCESO']).order('op', {ascending: false}));
  abrirModal(`<h3>Pedido de producción</h3><p class="nota">Lo que producción le pidió (en persona o por el grupo).</p>
    <label>OP</label><select id="npOp"><option value="">— Seleccione —</option>${ops.map(o => `<option value="${esc(o.op)}">${esc(o.op)} · ${esc(o.cliente)} · ${esc(o.referencia)}</option>`).join('')}<option value="__nueva">+ OP nueva…</option></select>
    <div id="npNueva" class="oculto"><label>Número de OP</label><input id="npNum" autocapitalize="characters">
      <label>Cliente</label><select id="npCli">${CLIENTES.map(c => `<option>${c}</option>`).join('')}</select><label>Referencia</label><input id="npRef"></div>
    <label>Especie</label>${opciones('npEsp', m.especies.map(e => e.nombre), 'ROBLE')}
    <label>Espesor</label>${opciones('npEspesor', ESPESORES, '', '"')}
    <label>Largo (opcional)</label>${opciones('npLargo', ['Cualquiera', ...LARGOS], 'Cualquiera')}
    <label>Pies que pidieron</label><input id="npPies" inputmode="decimal">
    <button class="boton" data-acc="guardarPedido">Registrar y ver qué estiba entregar</button><button class="boton sec" data-acc="cerrar">Cancelar</button>`);
  document.getElementById('npOp').addEventListener('change', e => document.getElementById('npNueva').classList.toggle('oculto', e.target.value !== '__nueva'));
};
ACC.guardarPedido = btn => conBoton(btn, async () => {
  const m = await maestros(), lar = opcionVal('npLargo');
  let op = val('npOp');
  if (!op || !opcionVal('npEspesor') || !numVal('npPies')) return toast('Complete OP, espesor y pies', 'alerta');
  if (op === '__nueva') {
    op = val('npNum').toUpperCase();
    if (!op || !val('npRef')) return toast('Escriba número de OP y referencia', 'alerta');
    await q(sb.from('orden_produccion').insert({op, cliente: val('npCli'), referencia: val('npRef'), cantidad: 0, fecha_programada: new Date().toISOString().slice(0, 10)}));
  }
  const s = await q(sb.from('solicitud_madera').insert({op, especie_id: m.especieId(opcionVal('npEsp')), espesor_pulg: Number(opcionVal('npEspesor')),
    largo_pies: lar === 'Cualquiera' ? null : Number(lar), pies_solicitados: numVal('npPies'), solicitado_por: PERFIL.usuario_id}).select('solicitud_id').single());
  cerrarModal(); location.hash = '#/entregas/atender/' + s.solicitud_id;
});
ACC.escEntrega = async () => { const c = await escanear(); if (c) document.getElementById('enCod').value = c; };
ACC.entregar = btn => conBoton(btn, async () => {
  if (!val('enCod')) return toast('Escanee o escriba el código', 'alerta');
  const r = await rpc('fn_entregar_estiba', {p_solicitud: Number(btn.dataset.id), p_codigo: val('enCod').toUpperCase(), p_pies: numVal('enPies'), p_usuario: PERFIL.usuario_id, p_obs: null, p_fecha: fechaVal('enFecha')});
  const cod = val('enCod').toUpperCase(), op = CACHE.solActual?.op || '';
  await atenderSolicitud(Number(btn.dataset.id));
  avisoGrupo(r, `*Entrega de madera a producción*\nOP ${op} · estiba ${cod}${numVal('enPies') ? ' · ' + num(numVal('enPies')) + ' pies' : ''}${r.includes('ALERTA') ? '\n⚠️ ' + r : ''}` + firma());
});

/* =====================================================================
   TRAZABILIDAD
   ===================================================================== */
async function vTraza(sub, codigo) {
  $app.innerHTML = `<div class="tarjeta"><label>Código de la estiba</label><div class="fila"><input id="tzCod" autocapitalize="characters" value="${esc(codigo || '')}">
    <button class="boton azul chico" style="flex:0 0 auto" data-acc="escTraza">📷</button></div><button class="boton" data-acc="buscarTraza">Buscar</button></div><div id="tzRes"></div>`;
  if (codigo) buscarTraza(codigo);
}
ACC.escTraza = async () => { const c = await escanear(); if (c) { document.getElementById('tzCod').value = c; buscarTraza(c); } };
ACC.buscarTraza = () => buscarTraza(val('tzCod').toUpperCase());
ACC.corregirEstiba = () => {
  const e = CACHE.estibaEdit;
  abrirModal(`<h3>Corregir ${esc(e.codigo)}</h3>
    <div class="fila"><div><label>Tablas</label><input id="ceTab" inputmode="numeric" value="${e.num_tablas}"></div><div><label>Pies</label><input id="cePies" inputmode="decimal" value="${Number(e.pies_humedos)}"></div></div>
    <div class="fila"><div><label>Espesor (")</label><input id="ceEsp" inputmode="decimal" value="${Number(e.espesor_pulg)}"></div><div><label>Largo (')</label><input id="ceLar" inputmode="decimal" value="${Number(e.largo_pies)}"></div></div>
    <label>Precio por pie</label><input id="cePre" inputmode="numeric" value="${Number(e.precio_pie)}">
    <label>Motivo de la corrección</label><input id="ceMot" placeholder="Ej.: se digitaron 115 tablas, son 31">
    <p class="nota">Si la liquidación ya está autorizada o pagada, solo se pueden corregir tablas, espesor y largo. Todo cambio queda registrado.</p>
    <button class="boton" data-acc="guardarCorreccion">Guardar corrección</button><button class="boton sec" data-acc="cerrar">Cancelar</button>`);
};
ACC.guardarCorreccion = btn => conBoton(btn, async () => {
  const n = id => { const v = val(id).replace(/\./g, '').replace(',', '.'); return v === '' ? null : Number(v); };
  const d = id => { const v = val(id).replace(',', '.'); return v === '' ? null : Number(v); };
  if (!val('ceMot')) return toast('Escriba el motivo de la corrección', 'alerta');
  const r = await rpc('fn_corregir_estiba', {p_codigo: CACHE.estibaEdit.codigo, p_tablas: n('ceTab'), p_pies: d('cePies'), p_espesor: d('ceEsp'),
    p_largo: d('ceLar'), p_precio: n('cePre'), p_motivo: val('ceMot')});
  cerrarModal(); toast(r); buscarTraza(CACHE.estibaEdit.codigo);
});
async function buscarTraza(c) {
  const d = await q(sb.from('v_trazabilidad').select('*').eq('codigo', c));
  const box = document.getElementById('tzRes');
  if (!d.length) { box.innerHTML = '<div class="aviso rojo">No existe una estiba con ese código.</div>'; return; }
  const x = d[0];
  const est = await q(sb.from('estiba').select('estiba_id,codigo,num_tablas,pies_humedos,espesor_pulg,largo_pies,precio_pie').eq('codigo', c).single());
  CACHE.estibaEdit = est;
  const mv = await q(sb.from('movimiento_b9').select('fecha,tipo,pies,op,cumple_fifo').eq('estiba_id', est.estiba_id).order('fecha'));
  let cor = [];
  try { cor = await q(sb.from('correccion_estiba').select('fecha,campo,antes,despues,motivo').eq('estiba_id', est.estiba_id).order('fecha', {ascending: false})); } catch (e) {}
  const paso = (t, v) => v ? `<li><div class="crece"><b>${t}</b><br><span class="nota">${v}</span></div></li>` : '';
  box.innerHTML = `<div class="tarjeta"><div class="codigo">${esc(x.codigo)}</div><p style="text-align:center">${esc(x.especie)} · ${esc(x.proveedor)} · <b>${esc(ESTADOS[x.estado] || x.estado)}</b></p>
    <p style="text-align:center" class="nota">${num(est.espesor_pulg, 2)}" × ${num(est.largo_pies, 1)}' · ${num(est.num_tablas)} tablas · ${num(est.pies_humedos)} pies · ${pesos(est.precio_pie)}/pie</p>
    ${PERFIL.rol === 'ADMIN' ? '<button class="boton sec" data-acc="corregirEstiba">✏️ Corregir datos</button>' : ''}</div>
    ${cor.length ? `<h3>Correcciones</h3><ul class="lista">${cor.map(k => `<li><div class="crece"><b>${esc(k.campo)}</b>: ${esc(k.antes)} → ${esc(k.despues)}<br><span class="nota">${fechaHora(k.fecha)} · ${esc(k.motivo)}</span></div></li>`).join('')}</ul>` : ''}
    <ul class="lista">${paso('Recibida en CWP', `${fechaHora(x.fecha_recepcion)} · ${num(x.pies_humedos)} pies húmedos`)}
    ${paso('Liquidación', x.liquidacion ? `N.º ${x.liquidacion} · ${x.estado_liquidacion}` : '')}
    ${paso('Remisión a Macondo', x.remision_macondo ? `N.º ${x.remision_macondo} · recibida ${fechaHora(x.recibido_macondo)}` : '')}
    ${paso('Horno', x.horno ? `${esc(x.horno)} · PKT ${esc(x.consecutivo_macondo || '—')} · ${fechaHora(x.fecha_encendido)} → ${fechaHora(x.fecha_apagado) || 'encendido'}` : '')}
    ${paso('Entrada a Bodega 9', x.entrada_b9 ? `${fechaHora(x.entrada_b9)} · ${num(x.pies_secos)} pies` : (x.pies_secos ? `${num(x.pies_secos)} pies secos` : ''))}
    ${paso('Usada en OP', esc(x.ops))}</ul>
    ${mv.length ? `<h3>Movimientos en Bodega 9</h3><div class="desliza"><table class="tabla"><tr><th>Fecha</th><th>Tipo</th><th>Pies</th><th>OP</th><th>FIFO</th></tr>
    ${mv.map(m => `<tr><td>${fechaHora(m.fecha)}</td><td>${m.tipo}</td><td>${num(m.pies)}</td><td>${esc(m.op || '')}</td><td>${m.cumple_fifo == null ? '' : m.cumple_fifo ? '✔' : '✘'}</td></tr>`).join('')}</table></div>` : ''}`;
}

/* =====================================================================
   PANEL DE GERENCIA
   ===================================================================== */
function macondoDetalle(cargas, enMac) {
  const caja = (titulo, lista, campo = 'pies_humedos') => {
    const pies = lista.reduce((s, e) => s + Number(e[campo] || e.pies_humedos || 0), 0);
    const porEsp = {}; lista.forEach(e => porEsp[e.especie.nombre] = (porEsp[e.especie.nombre] || 0) + Number(e[campo] || e.pies_humedos || 0));
    return `<div class="cifra"><b>${num(pies)}</b><span>${esc(titulo)} · ${lista.length} estibas</span>
      <div class="nota" style="font-size:12px;margin-top:4px">${Object.entries(porEsp).map(([k, v]) => `${k.toLowerCase()} ${num(v)}`).join(' · ')}</div></div>`;
  };
  const porHorno = {};
  cargas.forEach(c => c.carga_horno_detalle.forEach(d => { if (d.estiba.estado === 'EN_HORNO') (porHorno[c.horno] = porHorno[c.horno] || []).push(d.estiba); }));
  const nombres = [...HORNOS, ...Object.keys(porHorno).filter(h => !HORNOS.includes(h)).sort()];
  return nombres.map(h => caja(h === 'Cámara por confirmar' ? 'Horno por confirmar' : h, porHorno[h] || [])).join('') +
    caja('Húmedo sin ingresar a horno', enMac.filter(e => ['EN_TRANSITO', 'EN_MACONDO'].includes(e.estado))) +
    caja('Seco en Macondo por despachar', enMac.filter(e => e.estado === 'SECA_MACONDO'), 'pies_secos');
}
async function vPanel() {
  const [cargas, enMac, hum, sec, mac, inv, pend, fifo, neg] = await Promise.all([
    q(sb.from('carga_horno').select('horno,carga_horno_detalle(estiba(pies_humedos,estado,especie(nombre)))').is('fecha_apagado', null)),
    todo('estiba', 'estado,pies_humedos,pies_secos,especie(nombre)', x => x.in('estado', ['EN_TRANSITO', 'EN_MACONDO', 'SECA_MACONDO'])),
    todo('v_semaforo_humedas'), todo('v_semaforo_secas'), todo('v_semaforo_macondo'), todo('v_inventario'),
    q(sb.from('v_pendientes_macondo').select('*')),
    q(sb.from('v_cumplimiento_fifo').select('*').limit(6)), q(sb.from('v_compras_negociadas').select('*').limit(20))]);
  CACHE.sem = {hum, sec, mac};
  const cuenta = l => ['VERDE', 'AMARILLO', 'ROJO'].map(c => `<div style="background:var(--${c.toLowerCase()})">${l.filter(x => x.semaforo === c).length}<small>${c.toLowerCase()}</small></div>`).join('');
  const grupo = e => ['HUMEDA', 'AUTORIZADA'].includes(e) ? 'humedo' : e === 'EN_B9' ? 'seco' : 'macondo';
  const tot = {};
  inv.forEach(x => { tot[x.especie] = tot[x.especie] || {humedo: 0, macondo: 0, seco: 0}; tot[x.especie][grupo(x.estado)] += Number(x.pies || 0); });
  $app.innerHTML = `<div class="semaforos">
    <div class="tarjeta semaforo" data-acc="verSem" data-s="hum"><b>Húmedas sin enviar a Macondo</b><div class="cuentas">${cuenta(hum)}</div></div>
    <div class="tarjeta semaforo" data-acc="verSem" data-s="sec"><b>Secas sin movimiento en B9</b><div class="cuentas">${cuenta(sec)}</div></div>
    <div class="tarjeta semaforo" data-acc="verSem" data-s="mac"><b>Estibas en Macondo</b><div class="cuentas">${cuenta(mac)}</div></div></div>
    <h3>Macondo en detalle</h3><div class="cifras">${macondoDetalle(cargas, enMac)}</div>
    <h3>Inventario en pies</h3>${Object.entries(tot).map(([e, v]) => `<div class="tarjeta"><b>${esc(e)}</b><div class="cifras" style="margin-top:8px">
      <div class="cifra"><b>${num(v.humedo)}</b><span>Húmedo en patio</span></div><div class="cifra"><b>${num(v.macondo)}</b><span>En Macondo</span></div>
      <div class="cifra"><b>${num(v.seco)}</b><span>Seco en Bodega 9</span></div><div class="cifra"><b>${num(v.humedo + v.macondo + v.seco)}</b><span>Total</span></div></div>
      <div style="margin-top:12px">${opciones('mz_' + e, ['Todo', 'Húmedo', 'Macondo', 'Seco B9'], 'Todo')}</div><div id="tz_${e}" style="margin-top:10px"></div></div>`).join('')}
    <h3>Pendientes con Macondo</h3><ul class="lista">${pend.map(p => `<li><div class="crece"><b>${esc(p.pendiente)}</b> · ${esc(p.documento)}<br><span class="nota">desde ${fechaHora(p.desde)} (${dias(p.desde)} días) · ${p.estibas} estibas</span></div></li>`).join('') || '<li>Sin pendientes</li>'}</ul>
    <h3>Cumplimiento FIFO del montacargas</h3><ul class="lista">${fifo.map(x => `<li><div class="crece">Semana ${fecha(x.semana)} · ${x.fifo_ok} de ${x.entregas} entregas</div><b>${x.pct_fifo}%</b></li>`).join('') || '<li>Sin entregas aún</li>'}</ul>
    <h3>Compras con precio negociado</h3><ul class="lista">${neg.map(x => `<li><div class="crece"><b>${esc(x.codigo)}</b> · ${esc(x.proveedor)} · ${fecha(x.fecha)}<br><span class="nota">${pesos(x.precio_negociado)} vs lista ${x.mejor_precio_lista ? pesos(x.mejor_precio_lista) : '—'} · ${num(x.pies_humedos)} pies</span></div></li>`).join('') || '<li>Ninguna</li>'}</ul>
    <button class="boton azul" data-acc="exportar">⬇️ Exportar todo a Excel</button>`;
  Object.keys(tot).forEach(e => {
    const pintar = () => document.getElementById('tz_' + e).innerHTML = matrizInventario(inv, e, opcionVal('mz_' + e));
    document.getElementById('mz_' + e).addEventListener('cambio', pintar); pintar();
  });
}
function matrizInventario(inv, especie, etapa) {
  const grupo = e => ['HUMEDA', 'AUTORIZADA'].includes(e) ? 'Húmedo' : e === 'EN_B9' ? 'Seco B9' : 'Macondo';
  const filas = inv.filter(x => x.especie === especie && (etapa === 'Todo' || grupo(x.estado) === etapa));
  const espesores = [...new Set(filas.map(x => Number(x.espesor_pulg)))].sort((a, b) => a - b);
  const largos = [...new Set(filas.map(x => Number(x.largo_pies)))].sort((a, b) => a - b);
  const val = (es, la) => filas.filter(x => Number(x.espesor_pulg) === es && Number(x.largo_pies) === la).reduce((s, x) => s + Number(x.pies || 0), 0);
  if (!filas.length) return '<p class="nota">Sin inventario en esta etapa.</p>';
  const totLargo = largos.map(la => espesores.reduce((s, es) => s + val(es, la), 0));
  return `<div class="desliza"><table class="tabla"><tr><th>Espesor</th>${largos.map(l => `<th class="derecha">${num(l, 1)}'</th>`).join('')}<th class="derecha">Total</th></tr>
    ${espesores.map(es => { const fila = largos.map(la => val(es, la)); return `<tr><th>${num(es, 2)}"</th>${fila.map(v => `<td class="derecha">${v ? num(v) : '·'}</td>`).join('')}<th class="derecha">${num(fila.reduce((a, b) => a + b, 0))}</th></tr>`; }).join('')}
    <tr><th>Total</th>${totLargo.map(v => `<th class="derecha">${num(v)}</th>`).join('')}<th class="derecha">${num(totLargo.reduce((a, b) => a + b, 0))}</th></tr></table></div>`;
}
ACC.verSem = el => {
  const l = CACHE.sem[el.dataset.s], orden = {ROJO: 0, AMARILLO: 1, VERDE: 2};
  const titulos = {hum: 'Húmedas sin enviar a Macondo', sec: 'Secas sin movimiento en B9', mac: 'Estibas en Macondo'};
  const det = x => el.dataset.s === 'hum' ? `${x.dias_sin_enviar} días · ${esc(x.bloqueo)}` : el.dataset.s === 'sec' ? `${x.dias_sin_movimiento} días sin movimiento · ${num(x.saldo_pies)} pies` : `${x.dias_en_macondo} días · ${esc(ESTADOS[x.estado] || x.estado)}`;
  abrirModal(`<h3>${titulos[el.dataset.s]}</h3><ul class="lista">${[...l].sort((a, b) => orden[a.semaforo] - orden[b.semaforo]).map(x =>
    `<li>${chip(x.semaforo)}<div class="crece"><b>${esc(x.codigo)}</b> · ${esc(x.especie)} ${num(x.espesor_pulg, 2)}" × ${num(x.largo_pies, 1)}'<br><span class="nota">${det(x)}</span></div></li>`).join('') || '<li>Nada</li>'}</ul>
    <button class="boton sec" data-acc="cerrar">Cerrar</button>`);
};
const cargarXLSX = async () => { if (!window.XLSX) await new Promise((ok, mal) => { const s = document.createElement('script'); s.src = 'https://cdn.sheetjs.com/xlsx-0.20.3/package/dist/xlsx.full.min.js'; s.onload = ok; s.onerror = mal; document.head.appendChild(s); }); };
ACC.exportarHumedoMacondo = btn => conBoton(btn, async () => {
  await cargarXLSX();
  const d = await todo('estiba', 'estiba_id,codigo,estado,espesor_pulg,largo_pies,num_tablas,pies_humedos,especie(nombre),remision_macondo_detalle(remision_macondo(consecutivo,fecha_despacho,fecha_firma))',
    x => x.in('estado', ['EN_TRANSITO', 'EN_MACONDO']).order('codigo'));
  if (!d.length) return toast('Macondo no tiene madera húmeda', 'alerta');
  const filas = d.map(x => {
    const r = (x.remision_macondo_detalle || []).map(y => y.remision_macondo).filter(Boolean).sort((a, b) => b.fecha_despacho.localeCompare(a.fecha_despacho))[0] || {};
    return {'Código CWP': x.codigo, 'PKT Macondo': '', 'Especie': x.especie.nombre, 'Espesor (pulg)': Number(x.espesor_pulg), 'Largo (pies)': Number(x.largo_pies),
      'Tablas': x.num_tablas, 'Pies': Number(x.pies_humedos), 'Remisión': r.consecutivo ?? '', 'Fecha remisión': r.fecha_despacho ? fecha(r.fecha_despacho) : '',
      'Estado': x.estado === 'EN_MACONDO' ? 'Recibido por Macondo' : 'En camino (sin confirmar recibido)', 'Días en Macondo': r.fecha_despacho ? dias(r.fecha_despacho) : ''};
  });
  filas.push({'Código CWP': `TOTAL: ${d.length} estibas`, 'Pies': d.reduce((a, x) => a + Number(x.pies_humedos), 0), 'Tablas': d.reduce((a, x) => a + Number(x.num_tablas || 0), 0)});
  const ws = XLSX.utils.json_to_sheet(filas);
  ws['!cols'] = [14, 14, 9, 13, 12, 8, 9, 10, 15, 32, 15].map(w => ({wch: w}));
  const wb = XLSX.utils.book_new(); XLSX.utils.book_append_sheet(wb, ws, 'Húmedo en Macondo');
  XLSX.writeFile(wb, `humedo_en_macondo_${hoyISO()}.xlsx`);
  toast(`Excel descargado: ${d.length} estibas`);
});
ACC.exportar = btn => conBoton(btn, async () => {
  if (!window.XLSX) await new Promise((ok, mal) => { const s = document.createElement('script'); s.src = 'https://cdn.sheetjs.com/xlsx-0.20.3/package/dist/xlsx.full.min.js'; s.onload = ok; s.onerror = mal; document.head.appendChild(s); });
  const hojas = [['Inventario', 'v_inventario'], ['Estibas', 'v_trazabilidad'], ['Bodega 9', 'v_saldo_b9'], ['Movimientos B9', 'movimiento_b9'],
    ['Liquidaciones', 'v_liquidacion'], ['Semaforo humedas', 'v_semaforo_humedas'], ['Semaforo secas', 'v_semaforo_secas'],
    ['Semaforo Macondo', 'v_semaforo_macondo'], ['Consumo OP', 'v_consumo_op'], ['Precios', 'precio_madera']];
  const wb = XLSX.utils.book_new();
  for (const [n, t] of hojas) XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(await todo(t)), n);
  XLSX.writeFile(wb, `madera_cwp_${new Date().toISOString().slice(0, 10)}.xlsx`);
  toast('Archivo descargado');
});

/* =====================================================================
   CONFIGURACIÓN (solo administradora)
   ===================================================================== */
async function vConfig(sub = 'usuarios') {
  const t = pestanas([['usuarios', 'Usuarios'], ['precios', 'Precios'], ['proveedores', 'Proveedores'], ['parametros', 'Parámetros']], sub, 'config');
  const m = await maestros(true);
  if (sub === 'usuarios') {
    const u = await q(sb.from('perfiles').select('*').order('creado'));
    $app.innerHTML = t + `<button class="boton" data-acc="crearUsuario">+ Crear usuario para un operario</button>
      <p class="nota">Las personas sin rol no ven nada. Para quitar el acceso, desmarque "Activo". Si alguien olvida su contraseña, cree un usuario nuevo y desactive el anterior.</p>
      <ul class="lista">${u.map(x => `<li><div class="crece"><b>${esc(x.nombre)}</b> · <span class="nota">usuario: ${esc(x.usuario)}</span>
      <div class="fila" style="margin-top:6px"><select class="uRol" data-id="${x.id}"><option value="">Sin rol</option>${Object.entries(ROLES).map(([k, v]) => `<option value="${k}" ${x.rol === k ? 'selected' : ''}>${v}</option>`).join('')}</select>
      <label style="flex:0 0 auto;margin:0;display:flex;gap:6px;align-items:center"><input type="checkbox" class="uAct" data-id="${x.id}" ${x.activo ? 'checked' : ''}>Activo</label></div></div>
      <button class="boton chico" data-acc="guardarUsuario" data-id="${x.id}">Guardar</button></li>`).join('')}</ul>`;
    return;
  }
  if (sub === 'precios') {
    const p = await q(sb.from('precio_madera').select('*,proveedor(nombre),especie(nombre)').order('proveedor_id').order('especie_id').order('espesor_pulg').order('largo_min'));
    $app.innerHTML = t + `<button class="boton" data-acc="nuevoPrecio">+ Agregar precio</button>
      <p class="nota">Corta = 3 a 6,9 pies · Larga = 7 a 99 pies. Para cambiar un precio desde una fecha, agregue uno nuevo con su fecha de vigencia: el sistema usa el más reciente.</p>
      <div class="desliza"><table class="tabla"><tr><th>Proveedor</th><th>Especie</th><th>Espesor</th><th>Largo</th><th>$/pie</th><th>Desde</th><th></th></tr>
      ${p.map(x => `<tr><td>${esc(x.proveedor?.nombre || 'GENERAL')}</td><td>${esc(x.especie.nombre)}</td><td>${num(x.espesor_pulg, 2)}"</td><td>${num(x.largo_min, 1)}–${num(x.largo_max, 1)}</td>
      <td><input class="pPrecio" data-id="${x.precio_id}" value="${Number(x.precio_pie)}" inputmode="numeric" style="width:100px;padding:6px"></td><td>${x.vigente_desde}</td>
      <td><button class="boton chico" data-acc="guardarPrecio" data-id="${x.precio_id}">✔</button> <button class="boton rojo chico" data-acc="borrarPrecio" data-id="${x.precio_id}">✘</button></td></tr>`).join('')}</table></div>`;
    return;
  }
  if (sub === 'proveedores') {
    $app.innerHTML = t + `<button class="boton" data-acc="nuevoProveedor">+ Agregar proveedor</button><ul class="lista">${m.proveedores.map(x => `<li><div class="crece"><b>${esc(x.nombre)}</b><br>
      <div class="fila"><input class="pvNit" data-id="${x.proveedor_id}" value="${esc(x.nit || '')}" placeholder="NIT"><input class="pvTel" data-id="${x.proveedor_id}" value="${esc(x.telefono || '')}" placeholder="Teléfono"></div>
      <label style="margin:6px 0 0;display:flex;gap:6px;align-items:center"><input type="checkbox" class="pvAct" data-id="${x.proveedor_id}" ${x.activo ? 'checked' : ''}>Activo</label></div>
      <button class="boton chico" data-acc="guardarProv" data-id="${x.proveedor_id}">Guardar</button></li>`).join('')}</ul>`;
    return;
  }
  const par = await q(sb.from('parametro').select('*').order('clave'));
  $app.innerHTML = t + `<ul class="lista">${par.map(x => `<li><div class="crece"><b>${esc(x.descripcion || x.clave)}</b><br><input class="parV" data-k="${esc(x.clave)}" value="${esc(x.valor)}"></div>
    <button class="boton chico" data-acc="guardarPar" data-k="${esc(x.clave)}">Guardar</button></li>`).join('')}</ul>`;
}
ACC.guardarUsuario = btn => conBoton(btn, async () => {
  const id = btn.dataset.id;
  await q(sb.from('perfiles').update({rol: document.querySelector(`.uRol[data-id="${id}"]`).value || null, activo: document.querySelector(`.uAct[data-id="${id}"]`).checked}).eq('id', id));
  toast('Usuario actualizado');
});
ACC.crearUsuario = () => abrirModal(`<h3>Crear usuario</h3><label>Nombre completo</label><input id="cuNombre"><label>Usuario (para entrar)</label><input id="cuUsuario" autocapitalize="none" placeholder="ej. juan.perez">
  <label>Contraseña inicial (mínimo 6)</label><input id="cuClave"><label>Rol</label><select id="cuRol">${Object.entries(ROLES).filter(([k]) => k !== 'ADMIN').map(([k, v]) => `<option value="${k}">${v}</option>`).join('')}<option value="ADMIN">Administración</option></select>
  <button class="boton" data-acc="guardarNuevoUsuario">Crear</button><button class="boton sec" data-acc="cerrar">Cancelar</button>`);
ACC.guardarNuevoUsuario = btn => conBoton(btn, async () => {
  if (!val('cuNombre') || !val('cuUsuario') || val('cuClave').length < 6) return toast('Complete nombre, usuario y contraseña de 6+ caracteres', 'alerta');
  // cliente aparte para no cerrar la sesión de la administradora
  const tmp = supabase.createClient(C.SUPABASE_URL, C.SUPABASE_ANON_KEY, {auth: {persistSession: false, autoRefreshToken: false, storageKey: 'tmp-alta'}});
  const {error} = await tmp.auth.signUp({email: emailDe(val('cuUsuario')), password: val('cuClave'), options: {data: {nombre: val('cuNombre')}}});
  if (error) return toast(error.message.includes('registered') ? 'Ese usuario ya existe' : error.message, 'error');
  const usuario = emailDe(val('cuUsuario')).split('@')[0];
  await q(sb.from('perfiles').update({rol: val('cuRol')}).eq('usuario', usuario));
  cerrarModal();
  toast(`Usuario creado. Entregue a ${val('cuNombre')}: usuario "${usuario}" y su contraseña`, 'ok', 9000);
  vConfig('usuarios');
});
ACC.guardarPrecio = btn => conBoton(btn, async () => {
  const v = Number(document.querySelector(`.pPrecio[data-id="${btn.dataset.id}"]`).value);
  if (!(v > 0)) return toast('Precio inválido', 'alerta');
  await q(sb.from('precio_madera').update({precio_pie: v}).eq('precio_id', Number(btn.dataset.id))); toast('Precio actualizado'); CACHE.maestros = null;
});
ACC.borrarPrecio = btn => conBoton(btn, async () => {
  if (!confirm('¿Eliminar este precio?')) return;
  await q(sb.from('precio_madera').delete().eq('precio_id', Number(btn.dataset.id))); toast('Precio eliminado'); vConfig('precios');
});
ACC.nuevoPrecio = async () => {
  const m = await maestros(true);
  abrirModal(`<h3>Agregar precio</h3><label>Proveedor</label><select id="npProv"><option value="">General (cualquier proveedor)</option>${m.proveedores.map(p => `<option value="${p.proveedor_id}">${esc(p.nombre)}</option>`).join('')}</select>
    <label>Especie</label><select id="npEsp">${m.especies.map(e => `<option value="${e.especie_id}">${e.nombre}</option>`).join('')}</select>
    <label>Espesor</label><select id="npEspesor">${ESPESORES.map(e => `<option value="${e}">${e}"</option>`).join('')}</select>
    <label>Largo</label><select id="npLargo"><option value="3|6.9">Corta (3 a 6 pies)</option><option value="7|99">Larga (7 pies o más)</option><option value="0|99">Cualquier largo</option></select>
    <label>Precio por pie</label><input id="npPrecio" inputmode="numeric"><label>Vigente desde</label><input id="npDesde" type="date" value="${new Date().toISOString().slice(0, 10)}">
    <button class="boton" data-acc="guardarNuevoPrecio">Guardar</button><button class="boton sec" data-acc="cerrar">Cancelar</button>`);
};
ACC.guardarNuevoPrecio = btn => conBoton(btn, async () => {
  const [mn, mx] = val('npLargo').split('|').map(Number);
  if (!(numVal('npPrecio') > 0)) return toast('Escriba el precio', 'alerta');
  await q(sb.from('precio_madera').insert({proveedor_id: val('npProv') ? Number(val('npProv')) : null, especie_id: Number(val('npEsp')), espesor_pulg: Number(val('npEspesor')),
    largo_min: mn, largo_max: mx, precio_pie: numVal('npPrecio'), vigente_desde: val('npDesde')}));
  cerrarModal(); toast('Precio agregado'); vConfig('precios');
});
ACC.guardarProv = btn => conBoton(btn, async () => {
  const id = btn.dataset.id;
  await q(sb.from('proveedor').update({nit: document.querySelector(`.pvNit[data-id="${id}"]`).value || null, telefono: document.querySelector(`.pvTel[data-id="${id}"]`).value || null,
    activo: document.querySelector(`.pvAct[data-id="${id}"]`).checked}).eq('proveedor_id', Number(id)));
  toast('Proveedor actualizado'); CACHE.maestros = null;
});
ACC.guardarPar = btn => conBoton(btn, async () => {
  await q(sb.from('parametro').update({valor: document.querySelector(`.parV[data-k="${btn.dataset.k}"]`).value}).eq('clave', btn.dataset.k)); toast('Parámetro actualizado'); CACHE.maestros = null;
});

/* ---------- arranque ---------- */
if (!C.SUPABASE_URL || C.SUPABASE_URL.startsWith('PEGAR')) {
  $app.innerHTML = '<div class="aviso rojo">Falta configurar la conexión a Supabase en config.js</div>';
} else {
  iniciar();
}
if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').catch(() => {});

/* Si hay una versión nueva publicada, recarga sola (evita pantallas viejas en caché) */
(function revisarVersion() {
  const actual = (document.querySelector('script[src*="app.js"]')?.src.match(/v=(\d+)/) || [])[1];
  if (!actual || location.protocol === 'file:') return;
  const revisar = () => fetch(location.pathname + '?nc=' + Date.now(), {cache: 'no-store'}).then(r => r.text()).then(h => {
    const nueva = (h.match(/app\.js\?v=(\d+)/) || [])[1];
    if (nueva && nueva !== actual) {
      let n = 0; try { n = Number(sessionStorage.getItem('recarga_' + nueva) || 0); sessionStorage.setItem('recarga_' + nueva, n + 1); } catch (e) {}
      if (n < 2) location.replace(location.pathname + '?v=' + nueva + location.hash);
    }
  }).catch(() => {});
  revisar(); setInterval(revisar, 10 * 60 * 1000);
  document.addEventListener('visibilitychange', () => { if (!document.hidden) revisar(); });
})();
