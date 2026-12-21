# Pepirreal

App para tocar con la banda (play along) sobre estándares de jazz, al estilo de iReal Pro.
Funciona en el navegador, se instala como app (PWA) y tiene proyectos para Android e iPhone.

Está hecha a partir de **Jazzbook** (https://github.com/ytkimirti/jazzbook, licencia MIT),
que ya traía la biblioteca de unos 2.500 cifrados, la banda con piano, contrabajo y batería
de muestras reales, 35 estilos, editor, listas, transporte, cambio de tono, prácticas y
exportación a MIDI/WAV/PDF.

## Lo que añade Pepirreal

- **Ajustes para todas las canciones** (Ajustes → All songs): estilo, tempo (porcentaje del
  de cada canción o el mismo bpm para todas), número de vueltas y transporte, para toda la
  biblioteca a la vez. Lo que cambies en una canción concreta se guarda para ella y manda.
  Dos botones: volver a los ajustes de cada canción y borrar los guardados por canción.
  Código: `src/lib/songSettings.ts`.
- **Letra de acordes tipo iReal**: Ajustes → Chord font. Manuscrita (Petaluma Script, la
  predeterminada), Jazz (MuseJazz Text) o la limpia original (Open Sans). Las dos nuevas son
  libres (SIL Open Font License), en `src/fonts/`.
- **Abrir enlaces irealb://**: además de pegarlos o abrir un .html (Importar), ahora puedes
  arrastrar a la ventana una lista guardada (.html/.txt), y en Android e iPhone los enlaces
  `irealb://` e `irealbook://` abren directamente Pepirreal. Código: `src/lib/nativeLinks.ts`.
- **Categorías y 25.600 cifrados más**: Jazz, Brasileña, Latina, Pop, Rock, Funk/soul, Blues,
  Country, Reggae, Mundo, Clásica/cine… en la barra lateral. Los cifrados del foro de iReal vienen
  del dataset ChoCo (CC BY 4.0) en `public/data/genres.json`, generado con `scripts/build-genres.ts`;
  los géneros se deciden en `src/lib/genres.ts`.
- **Compases con 3 o 4 acordes a doble ancho** para que se lean bien (`src/components/ChartView.tsx`).
- **Deslizar** a izquierda o derecha sobre la partitura para pasar al tema siguiente o anterior de la lista.
- **Melodía desde MusicXML** (Practice → Melody): se guarda solo en el dispositivo, se dibuja con
  OpenSheetMusicDisplay, se transporta con el tono y la toca la banda (pista Melody del mezclador).
  Código: `src/lib/musicxml.ts`, `src/lib/melodyStore.ts`, `src/components/MelodyView.tsx`.
- **Listas con enlace propio**: `public/listas/<nombre>.html` se abre con `#lista=<nombre>`.
- **Logo**: un bemol del revés que forma una P (`public/favicon.svg` y los iconos de las apps).
- Rutas relativas: la misma compilación funciona en la raíz de una web, en una subcarpeta
  (por ejemplo GitHub Pages) y dentro de las apps.
- Nombre Pepirreal en la app, el instalador y la ventana.

## Probarla en el ordenador

Hace falta [Bun](https://bun.sh) (o Node 24 con npm).

```sh
bun install
bun run dev        # abre http://localhost:5173
bun test --timeout 30000   # 337 pruebas
bun run build      # versión final en dist/
```

## Android

Necesitas Android Studio. El identificador es `com.xaxiksi.pepirreal`.

```sh
bun run android       # compila, copia a android/ y abre Android Studio (▶ para instalar)
bun run android:apk   # o genera el APK de prueba en android/app/build/outputs/apk/debug/
```

## iPhone

Necesitas Xcode en el Mac.

```sh
bun run ios           # compila, copia a ios/ y abre Xcode
```

En Xcode elige tu equipo en Signing & Capabilities y pulsa ▶ con el iPhone conectado.
Con cuenta gratuita de Apple caduca a los 7 días: se renueva pulsando ▶ otra vez.

## Publicar la web

`dist/` es una web estática: vale GitHub Pages, Vercel o Netlify. Si la app de móvil tiene
que compartir enlaces con la dirección de la web, compila con
`VITE_PUBLIC_URL=https://tu-web/ bun run build`.

## Licencias

Código: MIT (Jazzbook, ytkimirti) más los cambios de Pepirreal. Sonidos y fuentes con sus
licencias propias (ver README.md, apartado Credits, y `src/fonts/`). La biblioteca de
cifrados viene de las listas que la comunidad comparte en el foro de iReal Pro (solo acordes).

## Ideas siguientes

- Traducir la interfaz al español.
- Icono y colores propios.
- Ajustes globales por estilo (por ejemplo, todas las bossas a un tempo y todas las baladas a otro).

## Dirección y melodía (21 dic 2026)
- La web está en https://papaparaz.github.io/pepirreal/ (repositorio papaparaz/pepirreal: código en main, web compilada en gh-pages). La dirección antigua /matriculas/pepirreal/ redirige aquí.
- Para publicar: `VITE_PUBLIC_URL=https://papaparaz.github.io/pepirreal/ bun run build` y subir dist/ (con un .nojekyll) a la rama gh-pages.
- La melodía de un tema (MusicXML o .mxl) se ve escrita debajo del cifrado, con los acordes encima, y se transporta con el tono. No suena salvo que se active en "Melody plays". Se añade arrastrando el archivo encima del tema abierto o desde Practice > Melody.

## Real Books (21 dic 2026)
- Ajustes > Real Books: se añaden los PDF propios (se quedan en el dispositivo, IndexedDB 'pepirreal.books'). Cuando el tema está en su tono original (y el libro es del tono del instrumento: C, B♭ o E♭) se ve la página del libro en vez del cifrado; botones Real Book / Cifrado.
- Índice de páginas (solo títulos y números) en public/data/realbooks.json, generado con `bun scripts/build-realbooks.ts <real-books-master-index> <real_book_finder>` a partir de github.com/Rafael-Bira/real-books-master-index y github.com/dPenedo/real_book_finder (edición antigua de los vol. 1-3).
- Si un PDF es de otra edición, se pasa de página hasta el tema y se pulsa «Es esta página»: la primera vez ajusta el desfase de todo el libro; después fija solo ese tema.
