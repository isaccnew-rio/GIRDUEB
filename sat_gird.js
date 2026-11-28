/* ============================================================
   SAT BOLÍVAR · GIRD - Módulo SIRA (Agente IA y Geoprocesamiento Turf.js)
   ============================================================ */

/* ============================================================
   1. AGENTE INTELIGENTE SIRA (SISTEMA DE INTELIGENCIA PARA RIESGO)
   ============================================================ */

function toggleMira() {
    const p = document.getElementById('miraPanel');
    const f = document.getElementById('miraFab');
    p.classList.toggle('mira-hidden');
    f.style.display = p.classList.contains('mira-hidden') ? 'flex' : 'none';
}

function switchMiraTab(tab) {
    const panels = {
        chat: document.getElementById('miraTabPanelChat'),
        az: document.getElementById('miraTabPanelAZ')
    };
    const tabs = {
        chat: document.getElementById('miraTabChat'),
        az: document.getElementById('miraTabAZ')
    };

    Object.keys(panels).forEach(k => {
        if (k === tab) {
            panels[k].classList.remove('mira-tab-panel--hidden');
            tabs[k].classList.add('active');
        } else {
            panels[k].classList.add('mira-tab-panel--hidden');
            tabs[k].classList.remove('active');
        }
    });
}

function miraChip(txt) {
    document.getElementById('miraInput').value = txt;
    miraSend();
}

function miraSend() {
    const input = document.getElementById('miraInput');
    const query = input.value.trim();
    if (!query) return;

    input.value = '';
    m_renderMsg(query, 'user');
    m_showTyping();

    setTimeout(() => {
        m_hideTyping();
        const respuesta = siraProcesarConsulta(query);
        m_renderMsg(respuesta, 'bot');
    }, 450);
}

function m_renderMsg(html, remitente) {
    const body = document.getElementById('miraBody');
    const welcome = body.querySelector('.mira-welcome');
    if (welcome) welcome.remove();

    const d = document.createElement('div');
    d.className = `mira-msg mira-msg-${remitente}`;
    d.innerHTML = `<div class="mira-bubble">${html}</div>`;
    body.appendChild(d);
    body.scrollTop = body.scrollHeight;
}

function m_showTyping() {
    const body = document.getElementById('miraBody');
    const d = document.createElement('div');
    d.className = 'mira-msg mira-msg-bot mira-typing-wrap';
    d.innerHTML = '<div class="mira-bubble" style="color:#94a3b8;">Analizando datos de amenazas territoriales...</div>';
    body.appendChild(d);
    body.scrollTop = body.scrollHeight;
}

function m_hideTyping() {
    const t = document.querySelector('.mira-typing-wrap');
    if (t) t.remove();
}

// Motor de Respuestas Analíticas SIRA
function siraProcesarConsulta(q) {
    const clean = q.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "");

    const total = allReportesData.length;
    let criticos = 0, altos = 0, afectadosTot = 0, heridosTot = 0;
    const conteoTipo = {};

    allReportesData.forEach(r => {
        if (r.nivel_alerta === 'Crítico') criticos++;
        if (r.nivel_alerta === 'Alto') altos++;
        afectadosTot += parseInt(r.afectados || 0);
        heridosTot += parseInt(r.heridos || 0);

        const t = r.tipo_evento || 'Otro';
        conteoTipo[t] = (conteoTipo[t] || 0) + 1;
    });

    // 1. Resumen General
    if (clean.includes('resumen') || clean.includes('general') || clean.includes('estado')) {
        return `<strong>Resumen de Amenazas · Provincia de Bolívar</strong><br><br>` +
            `• Total Eventos Registrados: <span class="mira-stat">${total}</span><br>` +
            `• Nivel Crítico (Emergencia): <span class="mira-warn">${criticos}</span><br>` +
            `• Nivel Alto (Peligro): <span style="color:#f97316; font-weight:700;">${altos}</span><br>` +
            `• Población Afectada: <span class="mira-stat">${afectadosTot}</span> personas<br>` +
            `• Heridos reportados: <span class="mira-warn">${heridosTot}</span>.`;
    }

    // 2. Mayor Amenaza / Amenaza más frecuente
    if (clean.includes('mayor') || clean.includes('frecuente') || clean.includes('comun') || clean.includes('peligrosa')) {
        let maxCount = 0, maxTipo = 'Ninguna registrada';
        Object.entries(conteoTipo).forEach(([k, v]) => {
            if (v > maxCount) { maxCount = v; maxTipo = k; }
        });
        return `<strong>Análisis de Frecuencia de Amenazas</strong><br><br>` +
            `El evento adverso más recurrente en la provincia es <strong>${maxTipo}</strong> con <span class="mira-stat">${maxCount} reportes</span>.<br><br>` +
            `<em>Nota técnica: En Bolívar las pendientes pronunciadas de la cordillera occidental favorecen movimientos en masa durante lluvias prolongadas.</em>`;
    }

    // 3. Nivel de Alerta
    if (clean.includes('alerta') || clean.includes('semaforo') || clean.includes('critico')) {
        let estadoProvincial = 'AMARILLO (Vigilancia)';
        if (criticos > 0) estadoProvincial = 'ROJO (Emergencia Activa)';
        else if (altos > 0) estadoProvincial = 'NARANJA (Peligro Inminente)';
        else if (total === 0) estadoProvincial = 'VERDE (Normalidad)';

        return `<strong>Semáforo Provincial de Alerta Temprana</strong><br><br>` +
            `• Estado General: <strong>${estadoProvincial}</strong><br>` +
            `• Eventos Críticos Activos: <span class="mira-warn">${criticos}</span><br>` +
            `• Eventos en Nivel Alto: <span style="color:#f97316; font-weight:700;">${altos}</span><br><br>` +
            `Todas las alertas se transmiten en tiempo real al canal del bot @GIRDGEO19_bot.`;
    }

    // 4. Recomendaciones ante Deslizamientos / Lluvias
    if (clean.includes('desliz') || clean.includes('lluvia') || clean.includes('aluv') || clean.includes('recomend')) {
        return `<strong>Protocolo Ante Deslizamientos e Inestabilidad de Laderas</strong><br><br>` +
            `1. Identificación: Si observa agrietamiento en el suelo, inclinación de postes o árboles, evacúe de inmediato.<br>` +
            `2. Rutas de Evacuación: Diríjase a zonas altas estables, lejos de la trayectoria del flujo de lodo o rocas.<br>` +
            `3. Vías: Evite transitar de noche por las carreteras de montaña en caso de lluvia torrencial.<br>` +
            `4. Reporte: Emplee el formulario con GPS en este geoportal para alertar a los organismos de socorro.`;
    }

    // 5. Inundaciones
    if (clean.includes('inund') || clean.includes('rio') || clean.includes('caluma') || clean.includes('echeandia')) {
        return `<strong>Protocolo Ante Inundaciones y Crecidas Fluviales</strong><br><br>` +
            `• Sectores Vulnerables: Cuencas bajas de los ríos de la provincia.<br>` +
            `• Acciones Inmediatas: Desconecte el suministro eléctrico y trasládese a pisos superiores o zonas libres de anegamiento.<br>` +
            `• Monitoreo: Vigile el incremento súbito de turbiedad o ramas en los ríos ribereños.`;
    }

    // Respuesta por defecto
    return `<strong>Asistente SIRA · GIRD Bolívar</strong><br><br>` +
        `Puedo ayudarte a analizar la situación de emergencias en la Provincia de Bolívar:<br>` +
        `• Escribe <em>"resumen general"</em> para ver estadísticas y personas afectadas.<br>` +
        `• Escribe <em>"amenaza mas frecuente"</em> para consultar la tipología con mayor recurrencia.<br>` +
        `• Escribe <em>"nivel de alerta actual"</em> para el semáforo provincial.<br>` +
        `• Escribe <em>"recomendaciones deslizamiento"</em> para pautas preventivas de Protección Civil.`;
}


/* ============================================================
   2. ANÁLISIS ESPACIAL ZONAL (TURF.JS + LEAFLET HEAT)
   ============================================================ */

let az_modo = null;
let az_bufLayer = null;
let az_drawGeom = null;
let az_filt = [];
let az_ptLayer = null;
let az_kdeLayer = null;
let az_rectStart = null;
let az_rectRect = null;

function azActivarModo(modo) {
    if (az_modo === modo) {
        azDesactivarModo();
        return;
    }

    az_modo = modo;
    const btnP = document.getElementById('az-btn-punto');
    const btnR = document.getElementById('az-btn-rect');
    const bufRow = document.getElementById('azBufferRow');
    const st = document.getElementById('azStatus');

    btnP?.classList.toggle('active', modo === 'punto');
    btnR?.classList.toggle('active', modo === 'rect');
    bufRow?.classList.toggle('visible', modo === 'punto');

    if (modo === 'punto') {
        st.textContent = 'Haz clic en el mapa de Bolívar para definir el punto central del buffer';
        st.className = 'az-status active';
        map.getContainer().style.cursor = 'crosshair';
    } else {
        st.textContent = 'Arrastra con el ratón en el mapa para trazar el polígono de afectación';
        st.className = 'az-status active';
        map.getContainer().style.cursor = 'crosshair';
        map.dragging.disable();
        map.on('mousedown', azRectStart);
    }
}

function azDesactivarModo() {
    az_modo = null;
    document.getElementById('az-btn-punto')?.classList.remove('active');
    document.getElementById('az-btn-rect')?.classList.remove('active');
    const st = document.getElementById('azStatus');
    if (st) {
        st.textContent = 'Selecciona un modo para iniciar el análisis espacial';
        st.className = 'az-status';
    }
    map.getContainer().style.cursor = '';
    map.dragging.enable();
    map.off('mousedown', azRectStart);
    map.off('mousemove', azRectDrag);
    map.off('mouseup', azRectEnd);
    if (az_rectRect) { map.removeLayer(az_rectRect); az_rectRect = null; }
}

function azOnMapClick(e) {
    if (az_modo !== 'punto') return;
    const lat = e.latlng.lat;
    const lng = e.latlng.lng;

    if (!validarUbicacionBolivar(lat, lng)) {
        azSetStatus('El punto se encuentra fuera de la Provincia de Bolívar', 'warning');
        return;
    }

    const radM = parseFloat(document.getElementById('azBufferInput').value) || 500;
    const pt_tf = turf.point([lng, lat]);
    const buf_tf = turf.buffer(pt_tf, radM, { units: 'meters' });
    az_drawGeom = buf_tf;

    if (az_bufLayer) map.removeLayer(az_bufLayer);
    az_bufLayer = L.geoJSON(buf_tf, {
        style: { color: '#06b6d4', weight: 2.5, fillColor: '#06b6d4', fillOpacity: 0.15, dashArray: '6, 4' }
    }).addTo(map);

    map.fitBounds(az_bufLayer.getBounds(), { padding: [30, 30] });
    azSetStatus(`Buffer de ${radM}m generado. Evaluando amenazas...`, 'active');
    azFiltrarYRenderizar(buf_tf);
    azDesactivarModo();
}

function azRectStart(e) {
    az_rectStart = e.latlng;
    map.on('mousemove', azRectDrag);
    map.on('mouseup', azRectEnd);
}

function azRectDrag(e) {
    if (!az_rectStart) return;
    if (az_rectRect) map.removeLayer(az_rectRect);
    az_rectRect = L.rectangle([az_rectStart, e.latlng], {
        color: '#06b6d4', weight: 2, fillColor: '#06b6d4', fillOpacity: 0.12, dashArray: '6, 4'
    }).addTo(map);
}

function azRectEnd(e) {
    map.off('mousemove', azRectDrag);
    map.off('mouseup', azRectEnd);
    map.dragging.enable();

    if (!az_rectStart || !az_rectRect) return;

    const s = az_rectStart;
    const f = e.latlng;

    const minLng = Math.min(s.lng, f.lng);
    const minLat = Math.min(s.lat, f.lat);
    const maxLng = Math.max(s.lng, f.lng);
    const maxLat = Math.max(s.lat, f.lat);

    const bbox_tf = turf.bboxPolygon([minLng, minLat, maxLng, maxLat]);
    az_drawGeom = bbox_tf;

    map.removeLayer(az_rectRect);
    az_rectRect = null;
    if (az_bufLayer) map.removeLayer(az_bufLayer);
    az_bufLayer = L.geoJSON(bbox_tf, {
        style: { color: '#06b6d4', weight: 2.5, fillColor: '#06b6d4', fillOpacity: 0.15, dashArray: '6, 4' }
    }).addTo(map);

    az_rectStart = null;
    azSetStatus(`Área delimitada. Evaluando amenazas...`, 'active');
    azFiltrarYRenderizar(bbox_tf);
    azDesactivarModo();
}

function azFiltrarYRenderizar(zonaTurf) {
    azLimpiarCapas();

    az_filt = allReportesData.filter(item => {
        const g = parseGeom(item);
        if (!g) return false;
        const pt = turf.point([g.lng, g.lat]);
        return turf.booleanPointInPolygon(pt, zonaTurf);
    });

    if (az_filt.length === 0) {
        azSetStatus('Sin amenazas registradas dentro del área seleccionada', 'warning');
        azMostrarToggleCapas(false);
        return;
    }

    az_ptLayer = L.layerGroup();
    az_filt.forEach(item => {
        const g = parseGeom(item);
        if (!g) return;
        L.circleMarker([g.lat, g.lng], {
            radius: 8,
            fillColor: '#06b6d4',
            color: '#0891b2',
            weight: 2,
            opacity: 1,
            fillOpacity: 0.9
        })
        .bindPopup(`<b>Zona Filtrada · Impacto Local</b><br>Amenaza: ${item.tipo_evento}<br>Nivel: ${item.nivel_alerta}<br><span style="font-size:10px; color:#06b6d4;">${az_filt.length} evento(s) en esta zona</span>`)
        .addTo(az_ptLayer);
    });
    az_ptLayer.addTo(map);

    // KDE Local
    const hPts = az_filt.map(item => {
        const g = parseGeom(item);
        return g ? [g.lat, g.lng, 1.5] : null;
    }).filter(Boolean);

    if (hPts.length > 0 && typeof L.heatLayer === 'function') {
        az_kdeLayer = L.heatLayer(hPts, {
            radius: 35,
            blur: 20,
            maxZoom: 17,
            max: 2.5,
            minOpacity: 0.4,
            gradient: { 0.2: '#06b6d4', 0.6: '#f59e0b', 1.0: '#ef4444' }
        });
        az_kdeLayer.addTo(map);
    }

    azMostrarToggleCapas(true);
    azSetStatus(`${az_filt.length} amenaza(s) identificada(s) en el área de impacto`, 'success');
}

function azSetStatus(msg, cls) {
    const el = document.getElementById('azStatus');
    if (el) {
        el.textContent = msg;
        el.className = `az-status ${cls}`;
    }
}

function azMostrarToggleCapas(show) {
    const rowF = document.getElementById('azLayerRowFiltrados');
    const rowK = document.getElementById('azLayerRowKDE');
    if (rowF) rowF.style.display = show ? 'flex' : 'none';
    if (rowK) rowK.style.display = show ? 'flex' : 'none';

    if (show) {
        const c1 = document.getElementById('azFiltradosToggle');
        const c2 = document.getElementById('azKdeToggle');
        if (c1) c1.checked = true;
        if (c2) c2.checked = true;
    }
}

document.getElementById('azFiltradosToggle')?.addEventListener('change', e => {
    if (az_ptLayer) e.target.checked ? map.addLayer(az_ptLayer) : map.removeLayer(az_ptLayer);
});
document.getElementById('azKdeToggle')?.addEventListener('change', e => {
    if (az_kdeLayer) e.target.checked ? map.addLayer(az_kdeLayer) : map.removeLayer(az_kdeLayer);
});

function azLimpiarCapas() {
    if (az_ptLayer) { map.removeLayer(az_ptLayer); az_ptLayer = null; }
    if (az_kdeLayer) { map.removeLayer(az_kdeLayer); az_kdeLayer = null; }
    az_filt = [];
}

function azLimpiar() {
    azDesactivarModo();
    azLimpiarCapas();
    if (az_bufLayer) { map.removeLayer(az_bufLayer); az_bufLayer = null; }
    if (az_rectRect) { map.removeLayer(az_rectRect); az_rectRect = null; }
    az_drawGeom = null;
    az_rectStart = null;
    azMostrarToggleCapas(false);
    azSetStatus('Análisis espacial reiniciado. Selecciona un modo', 'az-status');
}
