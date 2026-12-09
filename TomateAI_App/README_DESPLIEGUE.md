# TomateAI · Aplicación Autónoma (Proyecto Tomate Grupo 4)

Esta carpeta **`TomateAI_App`** es **100% independiente**: contiene los modelos entrenados en formato **ONNX**, el motor **ONNX Runtime WebAssembly**, las métricas oficiales del proyecto (`NB01`–`NB08`) y 8 imágenes reales de prueba. **No necesita Python, GPU, internet ni acceso a las carpetas originales (`01_Dataset`, `03_Modelos`, etc.).**

---

## 1. Cómo usarla en cualquier laptop Windows (1 clic, sin instalar nada)

1. Copia únicamente esta carpeta `TomateAI_App` a cualquier ubicación (Escritorio, Documentos, USB o la laptop de otro compañero).
2. Haz doble clic en **`Abrir_TomateAI.bat`**.
3. Se abrirá automáticamente en Microsoft Edge (o tu navegador predeterminado) usando el servidor HTTP nativo de Windows (`server.ps1`).
4. Para cerrar la aplicación, cierra la ventana del navegador y la ventana negra de consola.

---

## 2. Uso por distintos usuarios y exportación de reportes

- En la esquina superior derecha puedes **cambiar de usuario** (`Estudiante`, `Docente / Investigador`, `Productor Agrícola`) o **crear nuevos perfiles**.
- Cada usuario conserva su propio **historial local**, notas de campo y configuración.
- Desde la pestaña **📋 Historial y Reportes** puedes:
  - **Exportar CSV** compatible directamente con Microsoft Excel (acentos UTF-8 BOM).
  - **Generar Reporte PDF** (impresión directa a *Guardar como PDF* con imagen original, mapa de madurez y tabla de conteos).
  - **Exportar / Importar Respaldo JSON** para trasladar tu historial de una laptop a otra.

---

## 3. Cómo publicarla online para que cualquier persona la abra desde un enlace

Como toda la aplicación es estática (HTML + CSS + JS + WASM + ONNX), puedes publicarla gratis sin servidor backend:

- **Netlify Drop:** Arrastra la carpeta `TomateAI_App` completa a <https://app.netlify.com/drop> y obtendrás un enlace HTTPS instantáneo para abrirla desde cualquier laptop, Mac, Linux o celular.
- **GitHub Pages / Vercel:** Sube el contenido de `TomateAI_App` a un repositorio y activa Pages/Deploy en la raíz.
