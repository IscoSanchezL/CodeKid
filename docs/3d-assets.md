# Recursos 3D de CodeKid

El tablero de los retos es una escena Three.js (`src/components/scene3d/`). Si el navegador no soporta WebGL (o con `?2d` en la URL) se usa el tablero SVG anterior.

## Modelos
- Carpeta de ejecución: `public/assets/3d/*.glb` (≈ 3,7 MB en total, 70 modelos). Nada se descarga de enlaces externos al jugar.
- `public/assets/3d/inventory.json` y `ATTRIBUTION.md`: autor, licencia (CC0), commit fijado, SHA-256, tamaño y triángulos de cada modelo.
- Fuente: https://github.com/Papyszoo/CC0-Public-Domain-Models (Quaternius y Kenney, CC0), a un commit fijo por paquete.

## Pipeline (solo desarrollo; no hace falta Blender)
1. `scripts/3d/models.json`: lista de modelos y commit de cada paquete.
2. `node scripts/3d/fetch-models.mjs`: descarga a `.cache/3d-raw/` y verifica SHA-256 y cabecera GLB.
3. `node scripts/3d/optimize-models.mjs`: glTF Transform (WebP, dedup, Meshopt, sin mapas de normales; follaje en blanco para teñirlo por bioma) → `public/assets/3d/`.

## Qué es procedural y por qué
Isla (terreno, acantilado y roca), camino, agua, nubes, montañas, cristales, volcán, torre de hielo y dulces se generan por código porque no hay modelos CC0 equivalentes accesibles. Si se consiguen modelos propios (Blender → GLB), se añaden a `models.json` y al `catalog.ts`.

## Pantalla de selección de misiones (`/nivel/[nivel]`)
`LevelWorld` (`src/components/map/level-world.tsx`) dibuja la isla 3D del bioma del planeta con un pedestal por reto
(`scene3d/level-scene.ts`) y una tarjeta HTML anclada a cada pedestal. Las tarjetas son enlaces normales a `/nivel/{nivel}/{reto}`;
el estado (bloqueada, nueva, siguiente, completada, perfecta) se calcula con las estrellas y el desbloqueo de siempre.
En móvil se muestra un banner 3D con la lista debajo; sin WebGL (o con `?2d`) solo la lista.

## Mapa principal: archipiélago (Fase 3)

`/mapa` es una escena Three.js (`src/components/scene3d/archipelago.ts`) con las diez islas de los mundos. Cada isla se construye con la misma tubería que los retos (`buildWorld` con `quality.lite`, que omite el paisaje lejano porque el mapa lo pone una sola vez), escalada a 0,42, con la silueta propia de `archipelago-layout.ts` y el bioma de su mundo (`biomeFor`). Se unen con piedras flotantes cuyo color depende del progreso real (`segmentStates`). Estados e interacciones:

- Estado de cada isla = `useMapState` (`unlocked`, `done`, `current`): bloqueada (desaturada, niebla y candado), actual (haz de luz, anillo, flecha, robot), superada (estrella dorada, ruta dorada).
- Etiquetas HTML ancladas (enlaces a `/nivel/{n}`, botón de modo avanzado incluido). Sin WebGL o con `?2d`: lista de tarjetas.
- Móvil (<760 px): composición vertical en zigzag con el mundo 1 arriba; la pantalla se centra en el mundo actual.
- El viaje del robot al abrirse un mundo nuevo usa la misma clave `codekid:map:rocket` que el cohete anterior.
- Sin recursos externos: globos, nubes, cascadas y piedras son procedurales; la vegetación, los hitos y los edificios son los GLB locales de `public/assets/3d`.
