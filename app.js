/* ============================================================================
   Observatorio privado de Rumbo al examen.
   Los datos llegan EN VIVO de Supabase (proyecto rumbo-pper) con la función
   admin_observatorio(), que solo responde a la cuenta de administrador. En esta
   web no se guarda ningún dato: sin sesión no hay nada que ver.
   assets/ es el kit común y no se toca.
   ========================================================================== */
(function () {
  'use strict';

  var SUPA = { url: 'https://fcmestnnsmfkatrjfayf.supabase.co', key: 'sb_publishable_57SfQ-bNfLtWiIDth2vr-w_ZDZl-uuV' };
  var sb = window.supabase && window.supabase.createClient(SUPA.url, SUPA.key,
    { auth: { persistSession: true, autoRefreshToken: true, storageKey: 'rumbo-observatorio' } });

  var F = Obs.fmt, esc = Obs.esc;
  var REDES = { instagram: 'Instagram', tiktok: 'TikTok', youtube: 'YouTube', facebook: 'Facebook' };
  var CURSOS = { pnb: 'PNB', per: 'PER', pper: 'PPER', py: 'Patrón de Yate', cy: 'Capitán de Yate' };
  var MESES = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic'];
  var ORIGENES = { google: 'Google', bing: 'Bing', 'otros buscadores': 'Otros buscadores', 'asistentes IA': 'Asistentes de IA',
    instagram: 'Instagram', tiktok: 'TikTok', youtube: 'YouTube', facebook: 'Facebook', whatsapp: 'WhatsApp', x: 'X',
    practica: 'Práctica pública', directo: 'Directo', 'otras webs': 'Otras webs' };

  var FUENTE_APP = { txt: 'Base de datos de Rumbo al examen', url: 'https://rumboalexamen.es/' };
  var FUENTE_UP = { txt: 'Upload-Post · estadísticas de cada red', url: 'https://www.upload-post.com/' };
  var FUENTE_GSC = { txt: 'Google Search Console', url: 'https://search.google.com/search-console' };
  var VIVO = { txt: 'En vivo', tipo: 'live' };

  /* ------------------------------------------------------------ Utilidades */
  var num = function (v) { var n = Number(v); return isFinite(n) ? n : 0; };
  var suma = function (a, f) { return (a || []).reduce(function (s, x) { return s + num(f ? f(x) : x); }, 0); };
  var iso = function (d) { return d.toISOString().slice(0, 10); };
  var dia0 = function (s) { return new Date(String(s).slice(0, 10) + 'T12:00:00Z'); };
  var lblDia = function (s) { var d = dia0(s); return d.getUTCDate() + ' ' + MESES[d.getUTCMonth()]; };
  var lblMes = function (s) { var p = String(s).split('-'); return MESES[+p[1] - 1] + ' ' + p[0].slice(2); };
  var fechaHora = function (s) {
    if (!s) return '—';
    var d = new Date(s);
    return d.toLocaleDateString('es-ES', { day: 'numeric', month: 'short', year: '2-digit' }) + ' ' +
      d.toLocaleTimeString('es-ES', { hour: '2-digit', minute: '2-digit' });
  };
  /* los últimos n días que acaban en «hoy» (fecha del servidor) */
  function dias(n, hoy) {
    var fin = dia0(hoy), out = [];
    for (var i = n - 1; i >= 0; i--) out.push(iso(new Date(fin.getTime() - i * 864e5)));
    return out;
  }
  /* suma de filas {dia, n} entre dos fechas (incluidas) */
  function entre(filas, desde, hasta, filtro) {
    return suma((filas || []).filter(function (x) {
      var d = String(x.dia).slice(0, 10);
      return d >= desde && d <= hasta && (!filtro || filtro(x));
    }), function (x) { return x.n; });
  }
  function variacion(a, b) { return b ? (a - b) / b * 100 : null; }
  function metrica(m, ks) { for (var i = 0; i < ks.length; i++) { var v = m && m[ks[i]]; if (v !== '' && v != null && isFinite(Number(v))) return Number(v); } return null; }
  var vistas = function (m) { return metrica(m, ['views', 'plays', 'video_views', 'impressions', 'reach']); };
  var gustas = function (m) { return metrica(m, ['likes', 'like_count', 'likeCount', 'reactions']); };
  var comentarios = function (m) { return metrica(m, ['comments', 'comments_count', 'commentCount', 'comment_count']); };
  var compartidos = function (m) { return metrica(m, ['shares', 'share_count', 'shares_count']); };
  var seguidores = function (d) { return metrica(d, ['followers', 'followers_count', 'subscriberCount', 'subscribers', 'fan_count', 'follower_count']); };
  /* vistas a las 24 h: interpola entre la medición anterior y la siguiente */
  function a24(p) {
    var h = (p.h || []).filter(function (x) { return x && x.m; }).sort(function (a, b) { return a.horas - b.horas; });
    var antes = h.filter(function (x) { return x.horas <= 24; }).pop(), despues = h.filter(function (x) { return x.horas >= 24; })[0];
    if (!antes && !despues) return null;
    if (!despues) return null;
    if (!antes || despues.horas === antes.horas) return vistas(despues.m);
    var a = vistas(antes.m), b = vistas(despues.m);
    return a == null || b == null ? null : Math.round(a + (b - a) * (24 - antes.horas) / (despues.horas - antes.horas));
  }
  function contar(lista, clave) {
    var o = {};
    (lista || []).forEach(function (x) { var k = typeof clave === 'function' ? clave(x) : x[clave]; o[k] = (o[k] || 0) + 1; });
    return o;
  }
  /* objeto {clave: n} → spec de barras horizontales ordenadas */
  function ranking(obj, nombres, serie, formato) {
    var pares = Object.keys(obj || {}).map(function (k) { return [k, num(obj[k])]; })
      .filter(function (p) { return p[1] > 0; }).sort(function (a, b) { return a[1] - b[1]; });
    return { type: 'barh', xType: 'cat', yFormat: formato || 'num',
      x: pares.map(function (p) { return (nombres && nombres[p[0]]) || p[0]; }),
      series: [{ name: serie, data: pares.map(function (p) { return p[1]; }) }] };
  }
  function donut(obj, nombres, formato) {
    var ks = Object.keys(obj || {}).filter(function (k) { return num(obj[k]) > 0; });
    return { type: 'donut', yFormat: formato || 'num',
      x: ks.map(function (k) { return (nombres && nombres[k]) || k; }),
      series: [{ name: 'Total', data: ks.map(function (k) { return num(obj[k]); }) }] };
  }
  function tabla(cabeceras, filas, vacio) {
    return '<div class="obs-table-wrap"><table class="obs-table"><thead><tr>' +
      cabeceras.map(function (c) { return '<th class="' + (c.izq ? 'izq' : '') + '">' + esc(c.t) + '</th>'; }).join('') +
      '</tr></thead><tbody>' +
      (filas.length ? filas.map(function (f) {
        return '<tr>' + f.map(function (v, i) { return '<td class="' + (cabeceras[i].izq ? 'izq' : '') + '">' + v + '</td>'; }).join('') + '</tr>';
      }).join('') : '<tr><td class="vacio" colspan="' + cabeceras.length + '">' + esc(vacio || 'Sin datos todavía.') + '</td></tr>') +
      '</tbody></table></div>';
  }
  function bloque(titulo, sub, cuerpo) {
    return '<div class="rb-bloque"><h3>' + esc(titulo) + '</h3>' + (sub ? '<div class="rb-sub">' + esc(sub) + '</div>' : '') + cuerpo + '</div>';
  }
  var horas = function (h) { return h == null ? '—' : (h < 1 ? Math.round(h * 60) + ' min' : (h < 48 ? F.num(h, 1) + ' h' : F.num(h / 24, 1) + ' días')); };
  var mediana = function (a) { if (!a.length) return null; var s = a.slice().sort(function (x, y) { return x - y; }); var m = Math.floor(s.length / 2); return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2; };

  /* ======================================================== Secciones ==== */
  function secciones(D) {
    var C = D.control || {}, A = C.ahora || {}, R = D.redes || {}, hoy = C.hoy || iso(new Date());
    var d28 = dias(28, hoy), d56 = dias(56, hoy);
    var ini28 = d28[0], fin28 = d28[27], iniPrev = d56[0], finPrev = d56[27];
    var semanas = C.semanas || [], meses = C.meses || [], embudo = R.embudo || [];
    var pubs = R.publicaciones || [], perfil = R.perfil || [];
    var sols = D.solicitudes || [], cobros = D.cobros || [];
    var origen = D.origen_dia || [], visOrig = D.visitas_dia_origen || [];
    var llegadas = origen.filter(function (x) { return x.evento === 'llega'; });
    var altasRed = origen.filter(function (x) { return x.evento === 'alta'; });
    var seo = C.seo_dia || [];
    var seo28 = function (k, desde, hasta) { return suma(seo.filter(function (x) { return x.dia >= desde && x.dia <= hasta; }), function (x) { return x[k]; }); };
    var vistasTot = suma(pubs, function (p) { return vistas(p.m); });

    /* --- dinero por mes */
    var mX = meses.map(function (m) { return lblMes(m.mes); });
    var mIng = meses.map(function (m) { return num(m.ingresos); });
    var mGas = meses.map(function (m) { return +(num(m.gastos) + num(m.ia_eur)).toFixed(2); });
    var mRes = meses.map(function (m, i) { return +(mIng[i] - mGas[i]).toFixed(2); });
    var ult = meses.length - 1;

    /* --- semanas */
    var sX = semanas.map(function (s) { return lblDia(s.semana); });
    var eX = embudo.map(function (s) { return lblDia(s.semana); });

    return [

      /* ------------------------------------------------------- Resumen --- */
      { id: 'resumen', nombre: 'Resumen', titulo: 'Rumbo al examen de un vistazo',
        desc: 'Cifras clave del negocio: alumnos, dinero, visitas a la web y lo que llega desde las redes. Cada sección de arriba desglosa una parte. Las comparaciones son con los 28 días anteriores.',
        render: function () {
          var vis = entre(visOrig, ini28, fin28), visP = entre(visOrig, iniPrev, finPrev);
          var lle = entre(llegadas, ini28, fin28), lleP = entre(llegadas, iniPrev, finPrev);
          var cl = seo28('clics', ini28, fin28), clP = seo28('clics', iniPrev, finPrev);
          return {
            hero: { valor: num(A.ingresos_total), formato: F.eur, label: 'Ingresos cobrados desde el inicio',
              extra: [
                { label: 'Alumnos con acceso', valor: num(A.con_acceso), formato: F.num },
                { label: 'Cuentas creadas', valor: num(A.cuentas), formato: F.num },
                { label: 'Solicitudes pendientes', valor: num(A.pendientes), formato: F.num }
              ] },
            kpis: [
              { label: 'Visitas a la web (28 días)', valor: vis, delta: variacion(vis, visP), deltaRef: 'vs 28 días antes' },
              { label: 'Llegadas desde las redes (28 días)', valor: lle, delta: variacion(lle, lleP), deltaRef: 'vs 28 días antes' },
              { label: 'Vistas de los vídeos (todas las redes)', valor: vistasTot },
              { label: 'Clics desde Google (28 días)', valor: cl, delta: variacion(cl, clP), deltaRef: 'vs 28 días antes' }
            ],
            cards: [
              { titulo: 'Del primer contacto al cobro', sub: 'Por semana (lunes a domingo)', chips: [VIVO], fuente: FUENTE_APP, ancho: 'full',
                spec: { type: 'bar', xType: 'cat', x: eX, yFormat: 'num', series: [
                  { name: 'Llegadas desde redes', data: embudo.map(function (s) { return suma(Object.keys(s.llegan || {}).map(function (k) { return s.llegan[k]; })); }) },
                  { name: 'Cuentas nuevas', data: embudo.map(function (s) { return num(s.cuentas); }) },
                  { name: 'Solicitudes', data: embudo.map(function (s) { return num(s.solicitudes); }) },
                  { name: 'Cobros', data: embudo.map(function (s) { return num(s.cobros); }) }
                ] } },
              { titulo: 'Ingresos y gastos', sub: 'Por mes, en euros', chips: [VIVO], fuente: FUENTE_APP,
                spec: { type: 'bar', xType: 'cat', x: mX, yFormat: 'eur', series: [
                  { name: 'Ingresos', data: mIng }, { name: 'Gastos', data: mGas }] } },
              { titulo: 'Alumnos con acceso', sub: 'Al final de cada semana', chips: [VIVO], fuente: FUENTE_APP,
                spec: { type: 'line', xType: 'cat', x: sX, yFormat: 'num', desdeCero: true,
                  series: [{ name: 'Alumnos con acceso', data: semanas.map(function (s) { return num(s.activos); }) }] } }
            ]
          };
        } },

      /* --------------------------------------------------- Solicitudes --- */
      { id: 'solicitudes', nombre: 'Solicitudes', titulo: 'Solicitudes de acceso',
        desc: 'Cada alumno que pide acceso a un curso genera una solicitud con su referencia RAE. Aquí se ve cuántas llegan, cuántas se aprueban y cuánto tardas en responder.',
        render: function () {
          var est = contar(sols, 'estado');
          var resp = sols.filter(function (s) { return s.resuelta; }).map(function (s) { return (Date.parse(s.resuelta) - Date.parse(s.creada)) / 36e5; });
          var filas = sols.map(function (s) {
            var h = s.resuelta ? (Date.parse(s.resuelta) - Date.parse(s.creada)) / 36e5 : null;
            return [fechaHora(s.creada), esc(s.ref || '—'), esc(s.nombre || '—'), esc(CURSOS[s.curso] || s.curso),
              '<span class="rb-estado ' + esc(s.estado) + '">' + esc(s.estado) + '</span>',
              s.importe == null ? '—' : F.eur(num(s.importe), 2), horas(h), s.amigo ? 'Sí' : ''];
          });
          return {
            kpis: [
              { label: 'Solicitudes recibidas', valor: sols.length },
              { label: 'Aprobadas', valor: est.aprobada || 0 },
              { label: 'Pendientes ahora', valor: est.pendiente || 0 },
              { label: 'Rechazadas', valor: est.rechazada || 0 },
              { label: 'Tiempo de respuesta (mediana)', valor: mediana(resp), formato: horas },
              { label: 'Con código de amigo', valor: sols.filter(function (s) { return s.amigo; }).length }
            ],
            cards: [
              { titulo: 'Solicitudes por semana', sub: 'Recibidas, rechazadas y accesos nuevos', chips: [VIVO], fuente: FUENTE_APP, ancho: 'full',
                spec: { type: 'bar', xType: 'cat', x: sX, yFormat: 'num', series: [
                  { name: 'Recibidas', data: semanas.map(function (s) { return num(s.solicitudes); }) },
                  { name: 'Accesos nuevos', data: semanas.map(function (s) { return num(s.altas); }) },
                  { name: 'Rechazadas', data: semanas.map(function (s) { return num(s.rechazadas); }) }
                ] } },
              { titulo: 'Por curso', sub: 'Todas las solicitudes', chips: [VIVO], fuente: FUENTE_APP,
                spec: donut(contar(sols, 'curso'), CURSOS) },
              { titulo: 'Alumnos con acceso por curso', sub: 'Hoy', chips: [VIVO], fuente: FUENTE_APP,
                spec: donut(A.por_curso || {}, CURSOS) },
              { titulo: 'Altas y bajas de alumnos', sub: 'Por semana. Baja = acceso que terminó sin renovar', chips: [VIVO], fuente: FUENTE_APP,
                spec: { type: 'bar', xType: 'cat', x: sX, yFormat: 'num', series: [
                  { name: 'Altas', data: semanas.map(function (s) { return num(s.altas); }) },
                  { name: 'Bajas', data: semanas.map(function (s) { return num(s.bajas); }) }] } },
              { titulo: 'Accesos que caducan', sub: 'Por mes: renovaciones que puedes esperar', chips: [VIVO], fuente: FUENTE_APP,
                spec: { type: 'bar', xType: 'cat', x: (D.caducidades || []).map(function (c) { return lblMes(c.mes); }), yFormat: 'num',
                  vacioTxt: 'Ningún acceso caduca próximamente.',
                  series: [{ name: 'Accesos que caducan', data: (D.caducidades || []).map(function (c) { return num(c.n); }) }] } }
            ],
            extra: bloque('Todas las solicitudes', 'La más reciente arriba', tabla([
              { t: 'Fecha', izq: true }, { t: 'Referencia', izq: true }, { t: 'Alumno', izq: true }, { t: 'Curso', izq: true },
              { t: 'Estado', izq: true }, { t: 'Importe' }, { t: 'Respuesta' }, { t: 'Amigo' }], filas, 'Aún no hay solicitudes.'))
          };
        } },

      /* -------------------------------------------------- Contabilidad --- */
      { id: 'contabilidad', nombre: 'Contabilidad', titulo: 'Ingresos, gastos y resultado',
        desc: 'Ingresos = cobros apuntados al aprobar una solicitud pagada. Gastos = los que apuntas abajo (los mensuales se repiten solos cada mes) más el coste del asistente de IA, si lo hubiera. Es una cuenta de caja sencilla, no contabilidad oficial.',
        render: function () {
          var ing12 = suma(mIng), gas12 = suma(mGas);
          var porCurso = {};
          cobros.forEach(function (c) { porCurso[c.curso] = (porCurso[c.curso] || 0) + num(c.importe); });
          var porCat = {}, G = C.gastos || [];
          var mesIni = meses.length ? meses[0].mes : hoy.slice(0, 7), mesFin = hoy.slice(0, 7);
          G.forEach(function (g) {
            var veces = 1;
            if (g.mensual) {
              var a = String(g.fecha).slice(0, 7), b = g.hasta ? String(g.hasta).slice(0, 7) : mesFin;
              if (a < mesIni) a = mesIni; if (b > mesFin) b = mesFin;
              veces = a > b ? 0 : (+b.slice(0, 4) - +a.slice(0, 4)) * 12 + (+b.slice(5) - +a.slice(5)) + 1;
            } else if (String(g.fecha).slice(0, 7) < mesIni) veces = 0;
            porCat[g.categoria] = (porCat[g.categoria] || 0) + veces * num(g.importe);
          });
          var desc = suma(sols, function (s) { return num(s.descuento) + num(s.saldo_usado); });
          var filasCobros = cobros.map(function (c) {
            return [fechaHora(c.fecha), esc(c.ref || '—'), esc(c.nombre || '—'), esc(CURSOS[c.curso] || c.curso), F.eur(num(c.importe), 2)];
          });
          var filasGastos = G.map(function (g) {
            return [esc(lblDia(g.fecha) + ' ' + String(g.fecha).slice(2, 4)), esc(g.concepto), esc(g.categoria),
              g.mensual ? 'Mensual' + (g.hasta ? ' hasta ' + esc(lblMes(String(g.hasta).slice(0, 7))) : '') : 'Puntual', F.eur(num(g.importe), 2)];
          });
          var form = '<form class="rb-form" id="rb-gasto">' +
            '<label>Concepto<input name="concepto" maxlength="120" required placeholder="Upload-Post"></label>' +
            '<label>Categoría<select name="categoria">' + ['suscripciones', 'publicidad', 'dominio y web', 'material', 'gestoría e impuestos', 'otros']
              .map(function (c) { return '<option>' + c + '</option>'; }).join('') + '</select></label>' +
            '<label>Importe (€)<input name="importe" type="number" step="0.01" min="0" required></label>' +
            '<label>Fecha<input name="fecha" type="date" required value="' + esc(hoy) + '"></label>' +
            '<label class="rb-check"><input name="mensual" type="checkbox">Mensual</label>' +
            '<button type="submit" class="obs-btn">Añadir</button></form><div class="rb-aviso" id="rb-gasto-aviso"></div>';
          return {
            hero: { valor: ing12 - gas12, formato: function (v) { return F.eur(v, 2); }, label: 'Resultado de los últimos 12 meses',
              extra: [
                { label: 'Ingresos', valor: ing12, formato: function (v) { return F.eur(v, 2); } },
                { label: 'Gastos', valor: gas12, formato: function (v) { return F.eur(v, 2); } },
                { label: 'Cobro medio', valor: cobros.length ? suma(cobros, function (c) { return c.importe; }) / cobros.length : null, formato: function (v) { return F.eur(v, 2); } }
              ] },
            kpis: [
              { label: 'Ingresos este mes', valor: mIng[ult], formato: function (v) { return F.eur(v, 2); }, delta: ult > 0 ? variacion(mIng[ult], mIng[ult - 1]) : null, deltaRef: 'vs mes anterior' },
              { label: 'Gastos este mes', valor: mGas[ult], formato: function (v) { return F.eur(v, 2); }, invertir: true, delta: ult > 0 ? variacion(mGas[ult], mGas[ult - 1]) : null, deltaRef: 'vs mes anterior' },
              { label: 'Resultado este mes', valor: mRes[ult], formato: function (v) { return F.eur(v, 2); } },
              { label: 'Cobros este mes', valor: ult >= 0 ? num(meses[ult].cobros) : 0 },
              { label: 'Descuentos por amigos', valor: desc, formato: function (v) { return F.eur(v, 2); } }
            ],
            cards: [
              { titulo: 'Ingresos y gastos', sub: 'Por mes, en euros', chips: [VIVO], fuente: FUENTE_APP,
                spec: { type: 'bar', xType: 'cat', x: mX, yFormat: 'eur', series: [{ name: 'Ingresos', data: mIng }, { name: 'Gastos', data: mGas }] } },
              { titulo: 'Resultado', sub: 'Ingresos menos gastos, por mes', chips: [VIVO], fuente: FUENTE_APP,
                spec: { type: 'bar', xType: 'cat', x: mX, yFormat: 'eur', series: [{ name: 'Resultado', data: mRes }] } },
              { titulo: 'Ingresos por curso', sub: 'Todos los cobros', chips: [VIVO], fuente: FUENTE_APP,
                spec: (function (s) { s.vacioTxt = 'Aún no hay cobros.'; return s; })(donut(porCurso, CURSOS, 'eur')) },
              { titulo: 'Gastos por categoría', sub: 'Últimos 12 meses', chips: [VIVO], fuente: FUENTE_APP,
                spec: (function (s) { s.vacioTxt = 'Aún no has apuntado gastos. Puedes hacerlo abajo.'; return s; })(donut(porCat, null, 'eur')) }
            ],
            extra: bloque('Cobros', 'Se apuntan solos al aprobar una solicitud pagada', tabla([
                { t: 'Fecha', izq: true }, { t: 'Referencia', izq: true }, { t: 'Alumno', izq: true }, { t: 'Curso', izq: true }, { t: 'Importe' }],
                filasCobros, 'Aún no hay cobros.')) +
              bloque('Gastos', 'Apunta aquí lo que pagas (Upload-Post, dominio, publicidad…). Marca «Mensual» si se repite cada mes.',
                form + tabla([{ t: 'Fecha', izq: true }, { t: 'Concepto', izq: true }, { t: 'Categoría', izq: true }, { t: 'Tipo', izq: true }, { t: 'Importe' }],
                  filasGastos, 'Aún no hay gastos apuntados.'))
          };
        } },

      /* ---------------------------------------------- Redes y vídeos --- */
      { id: 'redes', nombre: 'Redes y vídeos', titulo: 'Los vídeos en cada red',
        desc: 'Vistas e interacción de cada vídeo publicado automáticamente, según las estadísticas que da cada red a través de Upload-Post. Las cifras de un vídeo se miden cada hora durante sus primeras 72 horas, luego cada 6 horas y desde las 2 semanas una vez al día.',
        render: function () {
          var rk = Object.keys(REDES);
          var porRed = function (f) { return rk.map(function (r) { return suma(pubs.filter(function (p) { return p.red === r; }), function (p) { return f(p.m); }); }); };
          var vR = porRed(vistas);
          var con24 = pubs.map(a24).filter(function (v) { return v != null; });
          /* vistas por semana de publicación y red (12 semanas) */
          var lunes = function (s) { var d = dia0(s); var w = (d.getUTCDay() + 6) % 7; return iso(new Date(d.getTime() - w * 864e5)); };
          var semPub = dias(84, hoy).map(lunes).filter(function (v, i, a) { return a.indexOf(v) === i; });
          var fechasPerfil = perfil.map(function (p) { return String(p.fecha).slice(0, 10); }).filter(function (v, i, a) { return a.indexOf(v) === i; }).sort();
          var seg = rk.map(function (r) {
            return { name: REDES[r], data: fechasPerfil.map(function (f) {
              var x = perfil.filter(function (p) { return p.red === r && String(p.fecha).slice(0, 10) === f; })[0];
              return x ? seguidores(x.d) : null; }) };
          }).filter(function (s) { return s.data.some(function (v) { return v != null; }); });
          var ultSeg = {};
          rk.forEach(function (r) { var xs = perfil.filter(function (p) { return p.red === r; }); if (xs.length) ultSeg[r] = seguidores(xs[xs.length - 1].d); });
          var vacio = 'Aún no hay vídeos publicados. En cuanto salga el primero, sus cifras aparecen aquí en una hora.';
          var filas = pubs.map(function (p) {
            var t = String(p.texto || '').replace(/\s+/g, ' ').slice(0, 70);
            return [fechaHora(p.publicado), esc(REDES[p.red] || p.red), esc(t || '—'), F.num(vistas(p.m)), F.num(a24(p)),
              F.num(gustas(p.m)), F.num(comentarios(p.m)), F.num(compartidos(p.m)),
              p.url ? '<a href="' + esc(p.url) + '" target="_blank" rel="noopener">Abrir</a>' : ''];
          });
          return {
            nota: pubs.length ? null : 'Todavía no hay vídeos publicados por la tarea automática. Las gráficas se rellenan solas cuando empiecen a salir.',
            hero: { valor: suma(vR), label: 'Vistas de todos los vídeos',
              extra: [
                { label: 'Vídeos publicados', valor: pubs.length },
                { label: 'Vistas por vídeo (media)', valor: pubs.length ? suma(vR) / pubs.length : null },
                { label: 'Vistas a las 24 h (media)', valor: con24.length ? suma(con24) / con24.length : null }
              ] },
            kpis: rk.map(function (r, i) {
              return { label: REDES[r] + ': vistas', valor: vR[i] };
            }).concat([{ label: 'Seguidores (todas las redes)', valor: Object.keys(ultSeg).length ? suma(Object.keys(ultSeg).map(function (k) { return ultSeg[k]; })) : null }]),
            cards: [
              { titulo: 'Vistas por semana de publicación', sub: 'Vistas acumuladas de los vídeos publicados cada semana', chips: [VIVO], fuente: FUENTE_UP, ancho: 'full',
                spec: { type: 'stack', xType: 'cat', x: semPub.map(lblDia), yFormat: 'num', vacioTxt: vacio,
                  series: pubs.length ? rk.map(function (r) {
                    return { name: REDES[r], data: semPub.map(function (s) {
                      return suma(pubs.filter(function (p) { return p.red === r && p.publicado && lunes(p.publicado) === s; }), function (p) { return vistas(p.m); }); }) };
                  }) : [] } },
              { titulo: 'Vistas por red', sub: 'Todos los vídeos', chips: [VIVO], fuente: FUENTE_UP,
                spec: (function (s) { s.vacioTxt = vacio; return s; })(ranking(rk.reduce(function (o, r, i) { o[r] = vR[i]; return o; }, {}), REDES, 'Vistas')) },
              { titulo: 'Interacción por red', sub: 'Me gusta, comentarios y compartidos', chips: [VIVO], fuente: FUENTE_UP,
                spec: { type: 'bar', xType: 'cat', x: rk.map(function (r) { return REDES[r]; }), yFormat: 'num', vacioTxt: vacio,
                  series: pubs.length ? [{ name: 'Me gusta', data: porRed(gustas) }, { name: 'Comentarios', data: porRed(comentarios) }, { name: 'Compartidos', data: porRed(compartidos) }] : [] } },
              { titulo: 'Seguidores por red', sub: 'Una medición al día', chips: [VIVO], fuente: FUENTE_UP, ancho: 'full',
                spec: { type: 'line', xType: 'cat', x: fechasPerfil.map(lblDia), yFormat: 'num',
                  vacioTxt: 'Las cifras de seguidores se recogen una vez al día desde que se active la tarea de redes.', series: seg } }
            ],
            extra: bloque('Todos los vídeos', 'El más reciente arriba. «A las 24 h» = vistas que tenía al cumplir un día', tabla([
              { t: 'Publicado', izq: true }, { t: 'Red', izq: true }, { t: 'Texto', izq: true }, { t: 'Vistas' }, { t: 'A las 24 h' },
              { t: 'Me gusta' }, { t: 'Comentarios' }, { t: 'Compartidos' }, { t: '' }], filas, 'Aún no hay vídeos publicados.'))
          };
        } },

      /* ------------------------------------------- Llegadas por enlace --- */
      { id: 'llegadas', nombre: 'Llegadas por enlace', titulo: 'Quién entra a la app desde cada red',
        desc: 'El enlace del perfil de cada red lleva su marca (rumboalexamen.es/ig, /tt, /yt y /fb). Cada vez que alguien entra por uno de ellos se apunta una llegada, y si crea cuenta en esa misma visita, una alta. Es anónimo: no se guarda quién es.',
        render: function () {
          var rk = Object.keys(REDES), d60 = dias(60, hoy);
          var de = function (r) { return function (x) { return x.origen === 'red-' + r; }; };
          var tot = function (lista, r, desde, hasta) { return entre(lista, desde || '0000', hasta || '9999', de(r)); };
          var filas = rk.map(function (r) {
            var l = tot(llegadas, r), a = tot(altasRed, r);
            return [esc(REDES[r]), F.num(tot(llegadas, r, dias(7, hoy)[0], hoy)), F.num(tot(llegadas, r, ini28, fin28)), F.num(l), F.num(a), l ? F.pct(a / l * 100) : '—'];
          });
          var lleTot = entre(llegadas, '0000', '9999'), altTot = entre(altasRed, '0000', '9999');
          return {
            kpis: rk.map(function (r) {
              var a = tot(llegadas, r, ini28, fin28), b = tot(llegadas, r, iniPrev, finPrev);
              return { label: 'Desde ' + REDES[r] + ' (28 días)', valor: a, delta: variacion(a, b), deltaRef: 'vs 28 días antes' };
            }).concat([
              { label: 'Cuentas creadas al llegar', valor: altTot },
              { label: 'De llegada a cuenta', valor: lleTot ? altTot / lleTot * 100 : null, formato: function (v) { return F.pct(v); } }
            ]),
            cards: [
              { titulo: 'Llegadas por día y red', sub: 'Últimos 60 días', chips: [VIVO], fuente: FUENTE_APP, ancho: 'full',
                spec: { type: 'stack', xType: 'cat', x: d60.map(lblDia), yFormat: 'num', vacioTxt: 'Aún nadie ha entrado por los enlaces de las redes.',
                  series: rk.map(function (r) {
                    return { name: REDES[r], data: d60.map(function (d) { return entre(llegadas, d, d, de(r)); }) };
                  }).filter(function (s) { return suma(s.data) > 0; }) } },
              { titulo: 'Llegadas por red', sub: 'Últimos 28 días', chips: [VIVO], fuente: FUENTE_APP,
                spec: (function (s) { s.vacioTxt = 'Sin llegadas en los últimos 28 días.'; return s; })(ranking(rk.reduce(function (o, r) { o[r] = tot(llegadas, r, ini28, fin28); return o; }, {}), REDES, 'Llegadas')) },
              { titulo: 'Práctica pública (sin cuenta)', sub: 'Por semana: la ven, la hacen y crean cuenta', chips: [VIVO], fuente: FUENTE_APP,
                spec: { type: 'bar', xType: 'cat', x: eX, yFormat: 'num', series: [
                  { name: 'La ven', data: embudo.map(function (s) { return num(s.practica_vista); }) },
                  { name: 'La empiezan', data: embudo.map(function (s) { return num(s.practica_hecha); }) },
                  { name: 'Crean cuenta', data: embudo.map(function (s) { return num(s.altas_practica); }) }] } }
            ],
            extra: bloque('Resumen por red', 'Llegadas y cuentas creadas desde el enlace de cada perfil', tabla([
              { t: 'Red', izq: true }, { t: '7 días' }, { t: '28 días' }, { t: 'Total' }, { t: 'Cuentas creadas' }, { t: 'Conversión' }], filas))
          };
        } },

      /* ----------------------------------------------------- Web y SEO --- */
      { id: 'web', nombre: 'Web y SEO', titulo: 'Visitas a la web y posición en Google',
        desc: 'Visitas: contador propio sin cookies (se suma 1 por página, origen y tipo de aparato; no se guarda nada de la persona). Google: datos de Search Console, que van con 2 o 3 días de retraso. En la posición media, cuanto más bajo, mejor.',
        render: function () {
          var d90 = dias(90, hoy), vd = {};
          (C.visitas_dia || []).forEach(function (v) { vd[String(v.dia).slice(0, 10)] = num(v.n); });
          var imp = seo28('impresiones', ini28, fin28), cl = seo28('clics', ini28, fin28);
          var impP = seo28('impresiones', iniPrev, finPrev), clP = seo28('clics', iniPrev, finPrev);
          var seoX = seo.map(function (s) { return lblDia(s.dia); });
          var conImp = seo.filter(function (s) { return s.dia >= ini28 && s.impresiones > 0; });
          var pos = conImp.length ? suma(conImp, function (s) { return s.posicion * s.impresiones; }) / suma(conImp, function (s) { return s.impresiones; }) : null;
          var top = C.seo_top || [];
          var filaTop = function (s) { return [esc(s.clave), F.num(num(s.clics)), F.num(num(s.impresiones)), s.impresiones ? F.pct(s.clics / s.impresiones * 100) : '—', s.posicion == null ? '—' : F.num(+s.posicion, 1)]; };
          var cab = [{ t: '', izq: true }, { t: 'Clics' }, { t: 'Impresiones' }, { t: 'CTR' }, { t: 'Posición' }];
          var periodo = top.length && top[0].desde ? lblDia(top[0].desde) + ' – ' + lblDia(top[0].hasta) : 'últimos 28 días';
          return {
            kpis: [
              { label: 'Visitas a la web (28 días)', valor: entre(visOrig, ini28, fin28), delta: variacion(entre(visOrig, ini28, fin28), entre(visOrig, iniPrev, finPrev)), deltaRef: 'vs 28 días antes' },
              { label: 'Impresiones en Google (28 días)', valor: imp, delta: variacion(imp, impP), deltaRef: 'vs 28 días antes' },
              { label: 'Clics desde Google (28 días)', valor: cl, delta: variacion(cl, clP), deltaRef: 'vs 28 días antes' },
              { label: 'CTR en Google (28 días)', valor: imp ? cl / imp * 100 : null, formato: function (v) { return F.pct(v); } },
              { label: 'Posición media en Google', valor: pos, formato: function (v) { return v == null ? '—' : F.num(v, 1); } }
            ],
            cards: [
              { titulo: 'Visitas a la web', sub: 'Por día, últimos 90 días', chips: [VIVO], fuente: FUENTE_APP, ancho: 'full',
                spec: { type: 'area', xType: 'cat', x: d90.map(lblDia), yFormat: 'num',
                  series: [{ name: 'Visitas', data: d90.map(function (d) { return vd[d] || 0; }) }] } },
              { titulo: 'De dónde llegan', sub: 'Visitas de los últimos 28 días', chips: [VIVO], fuente: FUENTE_APP,
                spec: (function (s) { s.vacioTxt = 'Sin visitas en los últimos 28 días.'; return s; })(ranking((function () { var o = Object.assign({}, C.visitas_origen || {}); delete o.interno; return o; })(), ORIGENES, 'Visitas')) },
              { titulo: 'Páginas más vistas', sub: 'Últimos 28 días', chips: [VIVO], fuente: FUENTE_APP,
                spec: (function (s) { s.vacioTxt = 'Sin visitas en los últimos 28 días.'; return s; })(ranking(C.visitas_pagina || {}, { app: 'App', per: 'Guía PER', pnb: 'Guía PNB', pper: 'Guía PPER', py: 'Guía Patrón de Yate', cy: 'Guía Capitán de Yate' }, 'Visitas')) },
              { titulo: 'Desde qué aparato', sub: 'Últimos 28 días', chips: [VIVO], fuente: FUENTE_APP,
                spec: (function (s) { s.vacioTxt = 'Sin visitas en los últimos 28 días.'; return s; })(donut(C.visitas_disp || {}, { movil: 'Móvil', tableta: 'Tableta', ordenador: 'Ordenador' })) },
              { titulo: 'Impresiones en Google', sub: 'Veces que la web salió en una búsqueda, por día', chips: [{ txt: 'Diario' }], fuente: FUENTE_GSC,
                spec: { type: 'bar', xType: 'cat', x: seoX, yFormat: 'num', vacioTxt: 'Aún no hay datos de Search Console.',
                  series: seo.length ? [{ name: 'Impresiones', data: seo.map(function (s) { return num(s.impresiones); }) }] : [] } },
              { titulo: 'Clics desde Google', sub: 'Por día', chips: [{ txt: 'Diario' }], fuente: FUENTE_GSC,
                spec: { type: 'bar', xType: 'cat', x: seoX, yFormat: 'num', vacioTxt: 'Aún no hay datos de Search Console.',
                  series: seo.length ? [{ name: 'Clics', data: seo.map(function (s) { return num(s.clics); }) }] : [] } },
              { titulo: 'Posición media en Google', sub: 'Por día. Cuanto más bajo, mejor (1 = primer resultado)', chips: [{ txt: 'Diario' }], fuente: FUENTE_GSC,
                spec: { type: 'line', xType: 'cat', x: seoX, yFormat: 'dec1', vacioTxt: 'Aún no hay datos de Search Console.',
                  series: seo.length ? [{ name: 'Posición media', data: seo.map(function (s) { return s.posicion == null ? null : +(+s.posicion).toFixed(1); }) }] : [] } }
            ],
            extra: bloque('Búsquedas por las que sales en Google', periodo,
                tabla([{ t: 'Búsqueda', izq: true }].concat(cab.slice(1)), top.filter(function (s) { return s.tipo === 'consulta'; }).map(filaTop), 'Aún no hay búsquedas registradas.')) +
              bloque('Páginas de la web en Google', periodo,
                tabla([{ t: 'Página', izq: true }].concat(cab.slice(1)), top.filter(function (s) { return s.tipo === 'pagina'; }).map(filaTop), 'Aún no hay páginas registradas.'))
          };
        } }
    ];
  }

  /* ============================================================ Acceso === */
  var acceso = document.getElementById('acceso'), app = document.getElementById('obs-app');

  function mostrarAcceso(msg) {
    app.innerHTML = '';
    acceso.hidden = false;
    document.getElementById('acceso-error').textContent = msg || '';
    document.getElementById('acceso-btn').disabled = false;
  }

  function cargando() {
    acceso.hidden = true;
    app.innerHTML = '<div class="acceso"><div class="obs-msg">Cargando datos…</div></div>';
  }

  async function cargar() {
    cargando();
    var r = await sb.rpc('admin_observatorio');
    if (r.error) {
      var noAdmin = /administrador|permission|JWT/i.test(r.error.message || '');
      if (noAdmin) await sb.auth.signOut();
      mostrarAcceso(noAdmin ? 'Esta cuenta no tiene permiso para ver el observatorio.' : 'No se pudieron cargar los datos: ' + r.error.message);
      return;
    }
    montar(r.data);
  }

  function montar(D) {
    acceso.hidden = true;
    var hash = location.hash;
    Obs.init({
      titulo: 'Observatorio · Rumbo al examen',
      subtitulo: 'Privado. Solicitudes, contabilidad, redes, llegadas a la app y SEO',
      secciones: secciones(D),
      datos: D,
      controles: '<button type="button" class="obs-btn" id="rb-recargar">Actualizar</button>' +
        '<button type="button" class="obs-btn" id="rb-salir">Salir</button>',
      fuentes: [FUENTE_APP, FUENTE_UP, FUENTE_GSC],
      metodologia: 'Los datos se leen en el momento de abrir la página desde la base de datos de la app, con una función que solo ' +
        'responde a la cuenta de administrador. Las cifras de las redes las recoge cada hora la tarea del ordenador (Upload-Post) y las de ' +
        'Google, una vez al día (Search Console). Esta web no guarda ningún dato.',
      pie: 'Panel privado para la gestión de Rumbo al examen. No se indexa en buscadores.'
    });
    if (hash) location.hash = hash;
    Obs.estado('Datos de ' + new Date(D.generado || Date.now()).toLocaleString('es-ES', { dateStyle: 'medium', timeStyle: 'short' }), 'live');
    document.getElementById('rb-recargar').addEventListener('click', function () { if (window.__DATOS_PRUEBA) montar(window.__DATOS_PRUEBA); else cargar(); });
    document.getElementById('rb-salir').addEventListener('click', async function () { if (sb) await sb.auth.signOut(); mostrarAcceso(''); });
  }

  /* El formulario de gastos se pinta al abrir la sección: se engancha por delegación */
  document.addEventListener('submit', async function (ev) {
    if (!ev.target || ev.target.id !== 'rb-gasto') return;
    ev.preventDefault();
    var f = ev.target, aviso = document.getElementById('rb-gasto-aviso');
    var fila = { concepto: f.concepto.value.trim(), categoria: f.categoria.value, importe: Number(f.importe.value),
      fecha: f.fecha.value, mensual: f.mensual.checked };
    if (!fila.concepto || !(fila.importe >= 0)) { aviso.textContent = 'Revisa el concepto y el importe.'; return; }
    if (window.__DATOS_PRUEBA) { aviso.textContent = 'Modo prueba: no se guarda.'; return; }
    aviso.textContent = 'Guardando…';
    var r = await sb.from('gastos').insert(fila);
    if (r.error) { aviso.textContent = 'No se pudo guardar: ' + r.error.message; return; }
    location.hash = 'contabilidad';
    cargar();
  });

  document.getElementById('acceso-form').addEventListener('submit', async function (ev) {
    ev.preventDefault();
    var btn = document.getElementById('acceso-btn'), err = document.getElementById('acceso-error');
    btn.disabled = true; err.textContent = '';
    var r = await sb.auth.signInWithPassword({ email: document.getElementById('acceso-email').value.trim(),
      password: document.getElementById('acceso-clave').value });
    if (r.error) { btn.disabled = false; err.textContent = 'Correo o contraseña incorrectos.'; return; }
    document.getElementById('acceso-clave').value = '';
    cargar();
  });

  (async function arrancar() {
    if (window.__DATOS_PRUEBA) { montar(window.__DATOS_PRUEBA); return; }
    if (!sb) { mostrarAcceso('No se pudo cargar la conexión. Revisa tu conexión a internet.'); return; }
    var s = await sb.auth.getSession();
    if (s.data && s.data.session) cargar(); else mostrarAcceso('');
  })();
})();
