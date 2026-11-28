/* ============================================================
   SAT BOLÍVAR · GIRD - Sistema de Alerta Temprana y Reporte Ciudadano
   Lógica Principal de Aplicación Cartográfica y Conexión Supabase
   ============================================================ */

const SUPABASE_URL = 'https://oabchjfytgaxkqkxodct.supabase.co';
const SUPABASE_ANON_KEY = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6Im9hYmNoamZ5dGdheGtxa3hvZGN0Iiwicm9sZSI6ImFub24iLCJpYXQiOjE3OTU4MTUwMDQsImV4cCI6MjExMTM5MTAwNH0.qYvGw9HoK31n9zlIa6fB3Xn3Ag0YT4hT5gNrQc3Pp_4';

// Coordenadas centrales de la Provincia de Bolívar (Guaranda / Bolívar)
const BOLIVAR_CENTER = [-1.6763, -79.1194];
const DEFAULT_ZOOM = 10;

// Inicialización del Mapa Leaflet
const map = L.map('map', {
    zoomControl: false,
    minZoom: 7,
    maxZoom: 19
}).setView(BOLIVAR_CENTER, DEFAULT_ZOOM);

L.control.zoom({ position: 'bottomright' }).addTo(map);

// Capas de Mapas Base: Estándar y Satelital
const voyagerLayer = L.tileLayer('https://server.arcgisonline.com/ArcGIS/rest/services/World_Street_Map/MapServer/tile/{z}/{y}/{x}', {
    attribution: 'Tiles &copy; Esri &mdash; Street Map',
    maxZoom: 19
});

const satelliteLayer = L.tileLayer('https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}', {
    attribution: 'Tiles &copy; Esri, Earthstar Geographics',
    maxZoom: 20
});

// Activar mapa Estándar por defecto
voyagerLayer.addTo(map);

// Grupos de Capas Leaflet
const bolivarLayerGroup = L.layerGroup().addTo(map);
const reportesLayerGroup = L.layerGroup().addTo(map);
let heatmapLayer = null;
let tempMarker = null;

// Almacenamiento Global de Datos
let allReportesData = [];
let bolivarPolygons = [];

// Instancias de Gráficos Chart.js
let chartInstanceType = null;
let chartInstanceSeverity = null;
let chartInstanceTime = null;

// -------------------------------------------------------------
// CONTROL DE MAPA BASE Y UI
// -------------------------------------------------------------
function toggleBasemapMenu() {
    document.getElementById('basemapMenu').classList.toggle('open');
}

function changeBasemap(layerName) {
    map.removeLayer(voyagerLayer);
    map.removeLayer(satelliteLayer);

    if (layerName === 'satellite') {
        satelliteLayer.addTo(map);
    } else {
        voyagerLayer.addTo(map);
    }
    document.getElementById('basemapMenu').classList.remove('open');
}

function togglePanel() {
    const panel = document.getElementById('mainPanel');
    const toggle = document.getElementById('panelToggle');
    panel.classList.toggle('open');
    toggle.innerHTML = panel.classList.contains('open') ? '<i class="fa-solid fa-xmark"></i>' : '<i class="fa-solid fa-bars"></i>';
}

function toggleDashboard() {
    const modal = document.getElementById('dashboardModal');
    if (modal.style.display !== 'flex') {
        actualizarDashboard();
        modal.style.display = 'flex';
    } else {
        modal.style.display = 'none';
    }
}

// -------------------------------------------------------------
// VALIDACIÓN GEOGRÁFICA EN BOLÍVAR (RAY CASTING POINT-IN-POLYGON)
// -------------------------------------------------------------
function isPointInPolygon(point, vs) {
    let x = point[0], y = point[1];
    let inside = false;
    for (let i = 0, j = vs.length - 1; i < vs.length; j = i++) {
        let xi = vs[i][0], yi = vs[i][1];
        let xj = vs[j][0], yj = vs[j][1];
        let intersect = ((yi > y) !== (yj > y)) && (x < (xj - xi) * (y - yi) / (yj - yi) + xi);
        if (intersect) inside = !inside;
    }
    return inside;
}

function validarUbicacionBolivar(lat, lng) {
    if (bolivarPolygons.length === 0) return true;
    const punto = [lng, lat];
    let estaDentro = false;

    for (let geojson of bolivarPolygons) {
        if (geojson.type === 'Polygon') {
            if (isPointInPolygon(punto, geojson.coordinates[0])) { estaDentro = true; break; }
        } else if (geojson.type === 'MultiPolygon') {
            for (let polyCoords of geojson.coordinates) {
                if (isPointInPolygon(punto, polyCoords[0])) { estaDentro = true; break; }
            }
        }
    }
    return estaDentro;
}

// -------------------------------------------------------------
// PARSEO Y NORMALIZACIÓN DE GEOMETRÍA
// -------------------------------------------------------------
function parseGeom(item) {
    if (item.latitud && item.longitud) {
        return { lat: parseFloat(item.latitud), lng: parseFloat(item.longitud) };
    }
    let g = item.geom || item.geometry || item.geojson;
    if (typeof g === 'string') {
        try { g = JSON.parse(g); } catch (e) { }
    }
    if (g && g.coordinates) {
        return { lat: g.coordinates[1], lng: g.coordinates[0] };
    }
    return null;
}

function encontrarFecha(item) {
    if (item.date && typeof item.date === 'string' && item.date.length >= 10) {
        const parts = item.date.split('-');
        return new Date(parts[0], parts[1] - 1, parts[2]);
    }
    const fechaFallback = item.fecha_reporte || item.created_at;
    if (fechaFallback) {
        const d = new Date(fechaFallback);
        if (!isNaN(d)) return d;
    }
    return null;
}

// Colores por nivel de alerta
function getColorPorNivel(nivel) {
    switch (nivel) {
        case 'Crítico': return '#ef4444'; // Rojo
        case 'Alto':    return '#f97316'; // Naranja
        case 'Medio':   return '#eab308'; // Amarillo
        case 'Bajo':    return '#10b981'; // Verde
        default:        return '#0284c7'; // Azul
    }
}

// -------------------------------------------------------------
// RENDERIZADO DE MARCADORES Y MAPA DE CALOR
// -------------------------------------------------------------
function renderizarReportes(datosFiltrados = null) {
    reportesLayerGroup.clearLayers();
    const datos = datosFiltrados || allReportesData;

    datos.forEach(item => {
        const geom = parseGeom(item);
        if (geom) {
            const color = getColorPorNivel(item.nivel_alerta);
            const marker = L.circleMarker([geom.lat, geom.lng], {
                radius: 7,
                fillColor: color,
                color: '#ffffff',
                weight: 1.5,
                opacity: 1,
                fillOpacity: 0.85
            });

            const fecha = encontrarFecha(item);
            const fechaStr = fecha ? fecha.toLocaleDateString('es-EC') : 'Reciente';
            const horaStr = item.hora || '';
            const afectados = parseInt(item.afectados || 0);
            const heridos = parseInt(item.heridos || 0);

            let popupContent = `
                <div style="font-family:'Montserrat',sans-serif; min-width:200px;">
                    <div style="display:flex; justify-content:space-between; align-items:center; border-bottom:1px solid #cbd5e1; padding-bottom:4px; margin-bottom:6px;">
                        <strong style="color:${color}; font-size:12px;">${item.tipo_evento || 'Amenaza GIRD'}</strong>
                        <span style="font-size:9px; background:${color}; color:white; padding:1px 6px; border-radius:10px; font-weight:700;">${item.nivel_alerta || 'Alerta'}</span>
                    </div>
                    <div style="font-size:11px; color:#334155; margin-bottom:4px;">
                        <strong>Fecha:</strong> ${fechaStr} ${horaStr ? '· ' + horaStr : ''}
                    </div>
                    ${afectados > 0 ? `<div style="font-size:11px; color:#ea580c;"><strong>Afectados:</strong> ${afectados} pers.</div>` : ''}
                    ${heridos > 0 ? `<div style="font-size:11px; color:#dc2626;"><strong>Heridos:</strong> ${heridos}</div>` : ''}
                    <div style="font-size:11px; margin-top:6px; color:#1e293b; background:#f1f5f9; padding:6px; border-radius:4px; max-height:80px; overflow-y:auto;">
                        ${item.descripcion || 'Sin descripción adicional.'}
                    </div>
                    <div style="font-size:9.5px; color:#64748b; margin-top:6px;">
                        Coord: ${geom.lat.toFixed(5)}, ${geom.lng.toFixed(5)}
                    </div>
                </div>
            `;

            marker.bindPopup(popupContent);
            marker.addTo(reportesLayerGroup);
        }
    });

    actualizarHeatmap(datos);
    actualizarDashboard(datos);
}

function actualizarHeatmap(datos) {
    let puntos = [];
    datos.forEach(item => {
        const geom = parseGeom(item);
        if (geom) {
            let peso = 1.0;
            if (item.nivel_alerta === 'Crítico') peso = 3.0;
            else if (item.nivel_alerta === 'Alto') peso = 2.0;
            else if (item.nivel_alerta === 'Medio') peso = 1.0;
            else peso = 0.5;
            puntos.push([geom.lat, geom.lng, peso]);
        }
    });

    if (heatmapLayer) map.removeLayer(heatmapLayer);
    if (puntos.length > 0 && typeof L.heatLayer === 'function') {
        heatmapLayer = L.heatLayer(puntos, {
            radius: 35,
            blur: 20,
            maxZoom: 16,
            max: 3.0,
            minOpacity: 0.4,
            gradient: { 0.2: '#06b6d4', 0.5: '#f59e0b', 0.8: '#f97316', 1.0: '#ef4444' }
        });
        if (document.getElementById('heatmapToggle')?.checked) {
            heatmapLayer.addTo(map);
        }
    }
}

// -------------------------------------------------------------
// FILTRADO DINÁMICO
// -------------------------------------------------------------
function aplicarFiltros() {
    const tipo = document.getElementById('filterTipo').value;
    const fInicio = document.getElementById('dateStart').value;
    const fFin = document.getElementById('dateEnd').value;

    const start = fInicio ? new Date(fInicio) : new Date('2000-01-01');
    let end = fFin ? new Date(fFin) : new Date();
    end.setHours(23, 59, 59, 999);

    const filtrados = allReportesData.filter(item => {
        if (tipo !== 'todos' && item.tipo_evento !== tipo) return false;
        const f = encontrarFecha(item);
        if (f && (f < start || f > end)) return false;
        return true;
    });

    renderizarReportes(filtrados);
}

// -------------------------------------------------------------
// ACTUALIZACIÓN DE DASHBOARD Y KPIS
// -------------------------------------------------------------
function actualizarDashboard(datosCustom = null) {
    const datos = datosCustom || allReportesData;

    let total = datos.length;
    let criticos = 0;
    let afectados = 0;
    let heridos = 0;

    const porTipo = {};
    const porSeveridad = { 'Crítico': 0, 'Alto': 0, 'Medio': 0, 'Bajo': 0 };
    const porMes = {};

    datos.forEach(item => {
        const nivel = item.nivel_alerta || 'Medio';
        if (nivel === 'Crítico' || nivel === 'Alto') criticos++;
        afectados += parseInt(item.afectados || 0);
        heridos += parseInt(item.heridos || 0);

        const tipo = item.tipo_evento || 'Otro';
        porTipo[tipo] = (porTipo[tipo] || 0) + 1;
        porSeveridad[nivel] = (porSeveridad[nivel] || 0) + 1;

        const d = encontrarFecha(item);
        if (d) {
            const key = `${d.getFullYear()}-${(d.getMonth() + 1).toString().padStart(2, '0')}`;
            porMes[key] = (porMes[key] || 0) + 1;
        }
    });

    // Actualizar tarjetas KPI
    document.getElementById('kpiTotalEventos').textContent = total;
    document.getElementById('kpiCriticos').textContent = criticos;
    document.getElementById('kpiAfectados').textContent = afectados;
    document.getElementById('kpiHeridos').textContent = heridos;

    // Gráfico de Tipología (Doughnut)
    if (chartInstanceType) chartInstanceType.destroy();
    const ctxType = document.getElementById('typeChart')?.getContext('2d');
    if (ctxType) {
        chartInstanceType = new Chart(ctxType, {
            type: 'doughnut',
            data: {
                labels: Object.keys(porTipo).length ? Object.keys(porTipo) : ['Sin registros'],
                datasets: [{
                    data: Object.values(porTipo).length ? Object.values(porTipo) : [1],
                    backgroundColor: ['#ef4444', '#f97316', '#eab308', '#06b6d4', '#8b5cf6', '#10b981', '#3b82f6'],
                    borderWidth: 0
                }]
            },
            options: {
                responsive: true,
                maintainAspectRatio: true,
                aspectRatio: 2,
                plugins: {
                    legend: {
                        position: 'right',
                        labels: { color: '#cbd5e1', font: { size: 9 }, boxWidth: 10 }
                    }
                }
            }
        });
    }

    // Gráfico de Severidad (Semáforo Bar)
    if (chartInstanceSeverity) chartInstanceSeverity.destroy();
    const ctxSev = document.getElementById('severityChart')?.getContext('2d');
    if (ctxSev) {
        chartInstanceSeverity = new Chart(ctxSev, {
            type: 'bar',
            data: {
                labels: ['Crítico', 'Alto', 'Medio', 'Bajo'],
                datasets: [{
                    label: 'Eventos',
                    data: [porSeveridad['Crítico'], porSeveridad['Alto'], porSeveridad['Medio'], porSeveridad['Bajo']],
                    backgroundColor: ['#ef4444', '#f97316', '#eab308', '#10b981'],
                    borderRadius: 4
                }]
            },
            options: {
                responsive: true,
                maintainAspectRatio: true,
                aspectRatio: 2,
                scales: {
                    y: { beginAtZero: true, ticks: { color: '#94a3b8' }, grid: { color: '#1e293b' } },
                    x: { ticks: { color: '#cbd5e1' }, grid: { display: false } }
                },
                plugins: { legend: { display: false } }
            }
        });
    }

    // Gráfico Cronológico
    if (chartInstanceTime) chartInstanceTime.destroy();
    const ctxTime = document.getElementById('timeChart')?.getContext('2d');
    if (ctxTime) {
        const sortedMonths = Object.keys(porMes).sort();
        chartInstanceTime = new Chart(ctxTime, {
            type: 'line',
            data: {
                labels: sortedMonths.length ? sortedMonths : ['Actual'],
                datasets: [{
                    label: 'Amenazas Reportadas',
                    data: sortedMonths.length ? sortedMonths.map(m => porMes[m]) : [total],
                    borderColor: '#06b6d4',
                    backgroundColor: 'rgba(6, 182, 212, 0.15)',
                    fill: true,
                    tension: 0.3,
                    pointBackgroundColor: '#06b6d4'
                }]
            },
            options: {
                responsive: true,
                maintainAspectRatio: true,
                aspectRatio: 2.8,
                scales: {
                    y: { beginAtZero: true, ticks: { color: '#94a3b8' }, grid: { color: '#1e293b' } },
                    x: { ticks: { color: '#cbd5e1' }, grid: { display: false } }
                },
                plugins: { legend: { labels: { color: '#cbd5e1' } } }
            }
        });
    }
}

// -------------------------------------------------------------
// CARGA INICIAL DESDE SUPABASE (CON INTERACTIVE: FALSE EN POLÍGONO)
// -------------------------------------------------------------
async function cargarLímitesBolivar() {
    try {
        const res = await fetch(`${SUPABASE_URL}/rest/v1/limites_cantonales?select=*`, {
            headers: {
                'apikey': SUPABASE_ANON_KEY,
                'Authorization': `Bearer ${SUPABASE_ANON_KEY}`
            }
        });
        const data = await res.json();
        if (data && data.length > 0) {
            bolivarLayerGroup.clearLayers();
            bolivarPolygons = [];

            data.forEach(item => {
                let geom = item.geometry || item.geom;
                if (typeof geom === 'string') geom = JSON.parse(geom);
                if (geom) {
                    // interactive: false permite que los clics pasen directamente al mapa para tomar coordenadas
                    const geoLayer = L.geoJSON(geom, {
                        interactive: false,
                        style: {
                            color: '#8b5cf6',
                            weight: 2.5,
                            fillColor: '#8b5cf6',
                            fillOpacity: 0.08,
                            dashArray: '6, 6'
                        }
                    });
                    geoLayer.addTo(bolivarLayerGroup);
                    bolivarPolygons.push(geom);
                    map.fitBounds(geoLayer.getBounds(), { padding: [20, 20] });
                }
            });
            document.getElementById('status').textContent = 'Provincia de Bolívar sincronizada';
        } else {
            cargarLímitesLocalesFallback();
        }
    } catch (e) {
        console.warn('Cargando límites desde fallback local...', e);
        cargarLímitesLocalesFallback();
    }
}

async function cargarLímitesLocalesFallback() {
    try {
        const res = await fetch('bolivar_limites.geojson');
        const data = await res.json();
        bolivarLayerGroup.clearLayers();
        bolivarPolygons = [];

        // interactive: false para no bloquear clics del usuario
        const geoLayer = L.geoJSON(data, {
            interactive: false,
            style: {
                color: '#8b5cf6',
                weight: 2.5,
                fillColor: '#8b5cf6',
                fillOpacity: 0.08,
                dashArray: '6, 6'
            }
        });
        geoLayer.addTo(bolivarLayerGroup);
        if (data.features && data.features[0]) {
            bolivarPolygons.push(data.features[0].geometry);
        }
        map.fitBounds(geoLayer.getBounds(), { padding: [20, 20] });
    } catch (err) {
        console.error('Error cargando límites locales:', err);
    }
}

async function cargarReportesGIRD() {
    try {
        const res = await fetch(`${SUPABASE_URL}/rest/v1/gird_reportes?select=*&order=fecha_reporte.desc`, {
            headers: {
                'apikey': SUPABASE_ANON_KEY,
                'Authorization': `Bearer ${SUPABASE_ANON_KEY}`
            }
        });
        allReportesData = await res.json();
        if (!Array.isArray(allReportesData)) allReportesData = [];
        renderizarReportes();
    } catch (e) {
        console.error('Error cargando reportes GIRD:', e);
        allReportesData = [];
    }
}

// -------------------------------------------------------------
// FORMULARIO Y REGISTRO DE REPORTES CIUDADANOS
// -------------------------------------------------------------
function mostrarEstadoForm(mensaje, tipo) {
    const el = document.getElementById('formStatus');
    el.textContent = mensaje;
    el.className = `form-status ${tipo}`;
    el.style.display = 'block';
    setTimeout(() => { el.style.display = 'none'; }, 4000);
}

function obtenerUbicacion() {
    if (navigator.geolocation) {
        mostrarEstadoForm('Obteniendo coordenadas GPS...', 'success');
        navigator.geolocation.getCurrentPosition(
            p => {
                const lat = p.coords.latitude;
                const lng = p.coords.longitude;
                document.getElementById('latitud').value = lat.toFixed(6);
                document.getElementById('longitud').value = lng.toFixed(6);

                if (!validarUbicacionBolivar(lat, lng)) {
                    mostrarEstadoForm('Tu ubicación actual está fuera de la Provincia de Bolívar.', 'error');
                } else {
                    mostrarEstadoForm('Ubicación capturada con éxito.', 'success');
                }

                map.setView([lat, lng], 14);
                if (tempMarker) map.removeLayer(tempMarker);
                tempMarker = L.marker([lat, lng]).addTo(map).bindPopup('Ubicación de Reporte').openPopup();
            },
            err => {
                mostrarEstadoForm('No se pudo acceder al GPS. Haz clic en el mapa.', 'error');
            },
            { enableHighAccuracy: true, timeout: 8000 }
        );
    } else {
        alert('Geolocalización no soportada por el navegador.');
    }
}

// Clic en el mapa para ubicar el reporte (funciona sin interferencia del límite)
map.on('click', e => {
    if (typeof az_modo !== 'undefined' && az_modo) {
        if (typeof azOnMapClick === 'function') azOnMapClick(e);
        return;
    }

    const lat = e.latlng.lat;
    const lng = e.latlng.lng;

    document.getElementById('latitud').value = lat.toFixed(6);
    document.getElementById('longitud').value = lng.toFixed(6);

    if (tempMarker) map.removeLayer(tempMarker);
    tempMarker = L.marker([lat, lng]).addTo(map).bindPopup('Punto seleccionado').openPopup();

    if (!validarUbicacionBolivar(lat, lng)) {
        mostrarEstadoForm('Coordenada fuera de los límites de la Provincia de Bolívar.', 'error');
    }
});

// Envío del Formulario
document.getElementById('reportForm')?.addEventListener('submit', async function (e) {
    e.preventDefault();

    const lat = parseFloat(document.getElementById('latitud').value);
    const lon = parseFloat(document.getElementById('longitud').value);

    if (isNaN(lat) || isNaN(lon)) {
        mostrarEstadoForm('Selecciona una ubicación válida en el mapa.', 'error');
        return;
    }

    if (!validarUbicacionBolivar(lat, lon)) {
        mostrarEstadoForm('El punto se encuentra fuera de la Provincia de Bolívar.', 'error');
        return;
    }

    const payload = {
        tipo_evento: document.getElementById('tipoReporte').value,
        nivel_alerta: document.getElementById('nivelAlerta').value,
        afectados: parseInt(document.getElementById('afectados').value || 0),
        heridos: parseInt(document.getElementById('heridos').value || 0),
        descripcion: document.getElementById('descripcion').value || 'Sin descripción',
        latitud: lat,
        longitud: lon,
        canton: 'Bolívar'
    };

    try {
        mostrarEstadoForm('Enviando reporte a Central GIRD...', 'success');
        const res = await fetch(`${SUPABASE_URL}/rest/v1/gird_reportes`, {
            method: 'POST',
            headers: {
                'apikey': SUPABASE_ANON_KEY,
                'Authorization': `Bearer ${SUPABASE_ANON_KEY}`,
                'Content-Type': 'application/json',
                'Prefer': 'return=representation'
            },
            body: JSON.stringify(payload)
        });

        if (!res.ok) throw new Error('Error en el servidor Supabase');

        mostrarEstadoForm('Reporte registrado y notificado vía Telegram!', 'success');
        document.getElementById('reportForm').reset();
        if (tempMarker) map.removeLayer(tempMarker);

        await cargarReportesGIRD();
    } catch (err) {
        console.error(err);
        mostrarEstadoForm('Error al enviar el reporte. Verifique la conexión.', 'error');
    }
});

// Event Listeners para Capas
document.getElementById('bolivarLayer')?.addEventListener('change', e => {
    e.target.checked ? map.addLayer(bolivarLayerGroup) : map.removeLayer(bolivarLayerGroup);
});
document.getElementById('reportesLayer')?.addEventListener('change', e => {
    e.target.checked ? map.addLayer(reportesLayerGroup) : map.removeLayer(reportesLayerGroup);
});
document.getElementById('heatmapToggle')?.addEventListener('change', e => {
    if (heatmapLayer) e.target.checked ? map.addLayer(heatmapLayer) : map.removeLayer(heatmapLayer);
});

// -------------------------------------------------------------
// EXPORTACIÓN OFICIAL: FICHA TÉCNICA EVIN EN PDF (jsPDF)
// -------------------------------------------------------------
async function descargarPDF() {
    if (!window.jspdf) {
        alert("Librería jsPDF no disponible.");
        return;
    }
    const lat = document.getElementById('latitud').value;
    const lng = document.getElementById('longitud').value;

    const { jsPDF } = window.jspdf;
    const doc = new jsPDF();

    // Encabezado Corporativo GIRD
    doc.setFillColor(15, 23, 42);
    doc.rect(0, 0, 210, 32, 'F');
    doc.setFillColor(239, 68, 68);
    doc.rect(0, 32, 210, 3, 'F');

    doc.setTextColor(255, 255, 255);
    doc.setFont("helvetica", "bold");
    doc.setFontSize(18);
    doc.text("SISTEMA DE ALERTA TEMPRANA · GIRD BOLÍVAR", 105, 16, { align: "center" });

    doc.setFontSize(10);
    doc.setFont("helvetica", "normal");
    doc.text("Informe Técnico de Situación Inicial de Emergencia (Ficha EVIN)", 105, 25, { align: "center" });

    // Metadata
    doc.setTextColor(100);
    doc.setFontSize(9);
    doc.text(`Fecha y Hora de Emisión: ${new Date().toLocaleString('es-EC')}`, 20, 44);
    doc.text(`Jurisdicción: Provincia de Bolívar (Ecuador)`, 20, 50);
    doc.line(20, 53, 190, 53);

    let y = 62;
    doc.setTextColor(15, 23, 42);
    doc.setFontSize(13);
    doc.setFont("helvetica", "bold");
    doc.text("1. DATOS DEL EVENTO ADVERSO REPORTADO", 20, y);
    y += 8;

    const tipo = document.getElementById('tipoReporte')?.value || "No especificado";
    const nivel = document.getElementById('nivelAlerta')?.value || "Medio";
    const afect = document.getElementById('afectados')?.value || "0";
    const her = document.getElementById('heridos')?.value || "0";
    const desc = document.getElementById('descripcion')?.value || "Sin descripción proporcionada.";

    doc.setFontSize(10);
    doc.setFont("helvetica", "normal");
    doc.text(`• Tipo de Amenaza: ${tipo}`, 24, y); y += 6;
    doc.text(`• Nivel de Alerta: ${nivel.toUpperCase()}`, 24, y); y += 6;
    doc.text(`• Coordenadas Geográficas: Latitud ${lat || '-1.6763'} | Longitud ${lng || '-79.1194'}`, 24, y); y += 6;
    doc.text(`• Personas/Familias Afectadas: ${afect} | Heridos: ${her}`, 24, y); y += 8;

    doc.setFont("helvetica", "bold");
    doc.text("Descripción del Incidente y Daños Preliminares:", 24, y); y += 5;
    doc.setFont("helvetica", "normal");
    doc.setFillColor(248, 250, 252);
    doc.rect(24, y, 166, 26, 'F');
    doc.text(doc.splitTextToSize(desc, 158), 28, y + 8);
    y += 35;

    // Resumen Estadístico Provincial
    doc.setFont("helvetica", "bold");
    doc.setFontSize(13);
    doc.text("2. RESUMEN DE AMENAZAS EN LA PROVINCIA DE BOLÍVAR", 20, y);
    y += 8;

    doc.setFillColor(241, 245, 249);
    doc.rect(20, y, 170, 36, 'F');
    doc.setDrawColor(203, 213, 225);
    doc.rect(20, y, 170, 36, 'S');

    doc.setFontSize(10);
    doc.text(`• Total Eventos Registrados en la Red: ${allReportesData.length}`, 26, y + 10);
    const criticosCount = allReportesData.filter(r => r.nivel_alerta === 'Crítico' || r.nivel_alerta === 'Alto').length;
    doc.text(`• Incidentes en Nivel Alto / Crítico: ${criticosCount}`, 26, y + 18);
    doc.text(`• Sistema de Notificación Inmediata: Conectado a Telegram @GIRDGEO19_bot`, 26, y + 26);

    y += 46;

    // Directrices de Respuesta
    doc.setFont("helvetica", "bold");
    doc.setFontSize(13);
    doc.text("3. MEDIDAS Y RECOMENDACIONES DE MITIGACIÓN", 20, y);
    y += 7;

    doc.setFontSize(9);
    doc.setFont("helvetica", "normal");
    const recomendaciones = [
        "1. Activar brigadas de monitoreo en quebradas y laderas inestables con precipitación sostenida.",
        "2. Evacuar preventivamente a familias ubicadas en márgenes de ríos y zonas de pendiente pronunciada.",
        "3. Mantener enlace permanente con el COE Cantonal y autoridades locales de Gestión de Riesgos.",
        "4. Enviar actualización cartográfica con fotos georreferenciadas si la situación empeora."
    ];
    recomendaciones.forEach(r => {
        doc.text(r, 24, y);
        y += 6;
    });

    // Pie de página
    doc.setFontSize(8);
    doc.setTextColor(148, 163, 184);
    doc.text("Documento emitido por la Plataforma Geoespacial SAT Bolívar · GIRD", 105, 285, { align: "center" });

    doc.save(`Informe_GIRD_Bolivar_${Date.now()}.pdf`);
}

// -------------------------------------------------------------
// EXPORTACIÓN GEOJSON (DATOS ABIERTOS EPSG:4326)
// -------------------------------------------------------------
function descargarGeoJSON() {
    if (allReportesData.length === 0) {
        alert("No hay reportes cargados para exportar.");
        return;
    }

    const features = allReportesData.map(item => {
        const geom = parseGeom(item);
        return geom ? {
            type: "Feature",
            geometry: {
                type: "Point",
                coordinates: [geom.lng, geom.lat]
            },
            properties: { ...item }
        } : null;
    }).filter(Boolean);

    const geojson = {
        type: "FeatureCollection",
        metadata: {
            titulo: "Datos Abiertos - Sistema de Alerta Temprana GIRD Bolívar",
            descripcion: "Inventario geoespacial de amenazas y reportes ciudadanos de la Provincia de Bolívar.",
            sistema_coordenadas: "WGS 84 (EPSG:4326)",
            fecha_exportacion: new Date().toISOString()
        },
        crs: {
            type: "name",
            properties: { name: "urn:ogc:def:crs:OGC:1.3:CRS84" }
        },
        features: features
    };

    const blob = new Blob([JSON.stringify(geojson, null, 2)], { type: "application/geo+json" });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = `gird_reportes_bolivar_${new Date().toISOString().split('T')[0]}.geojson`;
    a.click();
}

// -------------------------------------------------------------
// EXPORTACIÓN CSV
// -------------------------------------------------------------
function descargarCSV() {
    if (allReportesData.length === 0) {
        alert("No hay datos para exportar.");
        return;
    }

    const columnas = ['id', 'tipo_evento', 'nivel_alerta', 'afectados', 'heridos', 'fallecidos', 'descripcion', 'latitud', 'longitud', 'canton', 'date', 'hora'];
    let csvContent = columnas.join(',') + '\n';

    allReportesData.forEach(item => {
        const fila = columnas.map(col => {
            let val = item[col];
            if (val === null || val === undefined) return '""';
            return `"${String(val).replace(/"/g, '""')}"`;
        });
        csvContent += fila.join(',') + '\n';
    });

    const blob = new Blob(["\uFEFF" + csvContent], { type: 'text/csv;charset=utf-8;' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = `gird_reportes_bolivar_${new Date().toISOString().split('T')[0]}.csv`;
    a.click();
}

// -------------------------------------------------------------
// INICIALIZACIÓN GENERAL
// -------------------------------------------------------------
async function init() {
    await cargarLímitesBolivar();
    await cargarReportesGIRD();
}

window.addEventListener('DOMContentLoaded', init);
