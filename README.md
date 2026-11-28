# SAT Bolívar · Geoportal de Alerta Temprana y Reporte Ciudadano (GIRD)

Sistema de Alerta Temprana (SAT) y Plataforma de Reporte Ciudadano para la **Gestión Integral del Riesgo de Desastres (GIRD)** en la **Provincia de Bolívar, Ecuador**, respaldado por **Supabase (`GIRD19UEB`)** y un bot automatizado de **Telegram (`@GIRDGEO19_bot`)**.

---

## 1. Arquitectura y Componentes del Sistema

```
[ Ciudadano / Técnico COE ] 
          │
          ▼
[ Geoportal Web (Leaflet + Turf.js + Chart.js) ]
  ├── Mapa Base (Mapa Estándar / Vista Satelital de Alta Resolución)
  ├── Capa Vectorial: Límites de Bolívar (Capa no interactiva para captura directa de clics)
  ├── Validación Espacial: Ray-Casting Point-in-Polygon (restringido a Bolívar)
  ├── Agente SIRA: IA de Consultas + Geoprocesamiento Zonal (Turf.js)
  └── Exportaciones: Ficha EVIN (PDF) + GeoJSON + CSV SIG
          │
          ▼ (POST REST API con RLS)
[ Supabase Proyecto: GIRD19UEB ]
  ├── Tabla 'limites_cantonales' (Geometría oficial Bolívar DPA 02)
  ├── Tabla 'gird_reportes' (Almacén de eventos adversos)
  └── Triggers PL/pgSQL:
        ├── trigger_generar_geom_gird_reportes (Point EPSG:4326 PostGIS)
        └── trigger_enviar_telegram_gird (HTTP POST a Telegram API)
                │
                ▼
      [ Bot de Telegram: @GIRDGEO19_bot ]
         (Notificación en tiempo real al COE Provincial)
```

---

## 2. Estructura de Archivos en `geoportal/`

* `index.html`: Estructura semántica limpia, interfaz minimalista sin sobrecarga de iconos, selectores de mapas base (Estándar y Satelital), panel de reportes, modal de dashboard y agente analítico SIRA.
* `style.css`: Sistema de diseño profesional oscuro (*Dark Mode* / *Glassmorphism*), paleta estandarizada de alertas de Protección Civil y diseño responsivo móvil/escritorio.
* `app.js`: Lógica principal del mapa (Leaflet), conexión a Supabase, capa de límites de Bolívar con `interactive: false` (permitiendo clics inmediatos en cualquier punto), validación territorial, dashboard estadístico Chart.js y exportación multiformato (PDF Ficha EVIN, GeoJSON y CSV).
* `sat_gird.js`: 
  1. **Agente SIRA**: Motor analítico en lenguaje natural sobre amenazas, semáforo de alerta provincial y medidas preventivas.
  2. **Análisis Espacial Zonal (Turf.js)**: Buffer métrico por punto y trazado de polígonos/rectángulos con estimación de densidad KDE local.
* `bolivar_limites.geojson`: Respaldo local de la geometría provincial para garantizar operatividad *offline*.

---

## 3. Configuración de Base de Datos (Supabase `GIRD19UEB`)

* **URL del Proyecto**: `https://oabchjfytgaxkqkxodct.supabase.co`
* **Publishable / Anon Key**: `sb_publishable_QIhep4nJ_QUIsMS9-a9cDg_orB5D77w`

---

## 4. Integración con Telegram (`@GIRDGEO19_bot`)

Al ingresar un nuevo reporte ciudadano desde la web, el trigger `trigger_enviar_telegram_gird` emite de forma instantánea una notificación con formato de emergencia:

* **Token del Bot**: `9222640862:AAFrqRnK0C7DFFv3sMUsT1VFKrJYDjEV93Y`
* **Chat ID Destino**: `5240059118`
* **Formato del Mensaje**:
  * Semáforo de alerta (Crítico, Alto, Medio, Bajo)
  * Tipo de amenaza
  * Afectados, heridos y fallecidos
  * Descripción de los daños
  * Enlace georreferenciado directo a Google Maps
