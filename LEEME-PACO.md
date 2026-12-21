# Pepirreal para Paco (Windows y Android)

Pepirreal es una app para tocar con la banda (play along) sobre estándares, al estilo de iReal Pro:
unos 28.000 cifrados ordenados por categorías, banda con piano, contrabajo y batería, cambio de tono
y tempo para todas las canciones a la vez, importación de listas `irealb://` y melodía desde MusicXML.

Puedes probarla ya en el navegador del móvil o del PC: https://papaparaz.github.io/matriculas/pepirreal/

## 1. Lo que necesitas en Windows

1. **Node.js 24** (LTS): https://nodejs.org (marca la opción de instalar las herramientas que pide).
2. **Bun** (opcional, más rápido que npm). Abre PowerShell y escribe:
   `powershell -c "irm bun.sh/install.ps1 | iex"`
3. **Git**: https://git-scm.com
4. Para la app de Android: **Android Studio**: https://developer.android.com/studio
5. Para seguir mejorándola con IA: **Claude Code** (en la app de escritorio de Claude o en la terminal).

## 2. Ponerla en marcha

Descomprime el zip, por ejemplo en `C:\Pepirreal`, abre PowerShell en esa carpeta y escribe:

```
bun install
bun run dev
```

(Con npm: `npm install` y `npm run dev`.) Se abre en http://localhost:5173

## 3. Seguir desarrollándola con tu Claude

Abre la carpeta con Claude Code y pídele cosas en español, por ejemplo:
"traduce la interfaz al español" o "añade un botón para…". El archivo `LEEME.md` explica
lo que añadió Pepirreal y dónde está cada cosa en el código. Para comprobar que todo sigue
bien: `bun test --timeout 60000` y `bun run build`.

## 4. Hacer el APK de Android

1. Antes de nada, cambia el identificador de la app por uno tuyo en `capacitor.config.ts`
   (`appId: 'com.xaxiksi.pepirreal'`, por ejemplo `com.paco.pepirreal`) y también en
   `android/app/build.gradle` (`applicationId` y `namespace`).
2. En PowerShell:
   ```
   bun run build
   npx cap sync android
   npx cap open android
   ```
   Se abre Android Studio. Conecta el móvil por USB (con la depuración USB activada) y pulsa ▶.
3. Si solo quieres el APK: en Android Studio, Build > Build App Bundle(s) / APK(s) > Build APK(s).
   O en PowerShell: `cd android` y luego `.\gradlew.bat assembleDebug`. El APK queda en
   `android\app\build\outputs\apk\debug\app-debug.apk`.

En el móvil, los enlaces `irealb://` (listas de iReal que te pasen por WhatsApp o correo) se abren
con Pepirreal.

## 5. Publicarla en tu propia web (opcional)

La carpeta `dist` que crea `bun run build` es una web estática: puedes subirla a GitHub Pages,
Netlify o Vercel. Si la app del móvil tiene que compartir enlaces a tu web, compila con
`$env:VITE_PUBLIC_URL="https://tu-web/"; bun run build`.

## Licencias

El código parte de Jazzbook (licencia MIT). Los sonidos, las fuentes de acordes (SIL OFL) y los
cifrados del foro (dataset ChoCo, CC BY 4.0) tienen sus propias licencias: mira README.md y LEEME.md.
Las melodías que importes con MusicXML se quedan solo en tu dispositivo.
