# Guía de Despliegue: GitHub Pages + Google Apps Script

Esta app funciona 100% sin servidor propio usando **GitHub Pages** (HTTPS gratis para instalar como PWA y usar la cámara QR) y **Google Apps Script + Google Sheets + Google Drive** como base de datos y almacenamiento.

## Paso 1: Configurar Google Sheets + Drive + Apps Script
1. Crea una nueva hoja de cálculo en **Google Sheets** (ej. `Reto Creativo Club - Embajadores`).
2. Ve a **Extensiones > Apps Script**.
3. Borra el contenido por defecto y pega todo el código de [`apps-script/Code.gs`](./apps-script/Code.gs).
4. Guarda el proyecto y en el menú superior selecciona la función **`setup`** y haz clic en **Ejecutar** (acepta los permisos de Sheets y Drive). Esto creará automáticamente las pestañas `Configuracion`, `Embajadores`, `Encuentros` e `Inscripciones`, más la carpeta `RCC_Embajadores_Archivos` en tu Google Drive.
5. Haz clic en **Implementar > Nueva implementación**:
   * Tipo: **Aplicación web**
   * Ejecutar como: **Yo**
   * Quién tiene acceso: **Cualquier usuario**
6. Copia la **URL de la aplicación web** (termina en `/exec`).

## Paso 2: Conectar la URL a la App
Tienes dos formas:
* **Fija para todos los embajadores (recomendado):** Pega la URL `/exec` en [`js/api.js`](./js/api.js) dentro de `DEFAULT_APPS_SCRIPT_URL = 'TU_URL_AQUI';` antes de subir a GitHub.
* **Desde la app:** Entra en **Coord.** (PIN `2026`) y pega la URL en el campo de conexión Apps Script.

## Paso 3: Publicar en GitHub Pages (HTTPS)
1. Sube toda la carpeta `reto-creativo-embajadores` a un repositorio de **GitHub** (por ejemplo, `rcc-embajadores`).
2. En tu repositorio de GitHub, ve a **Settings > Pages**.
3. En **Source**, selecciona `Deploy from a branch` → rama `main` → carpeta `/ (root)` y guarda.
4. En ~1 minuto tendrás tu enlace HTTPS oficial (ej. `https://tuusuario.github.io/rcc-embajadores/`).
5. Comparte ese enlace con tus embajadores para que la descarguen/instalen en su celular desde Chrome (Android) o Safari (iPhone).
