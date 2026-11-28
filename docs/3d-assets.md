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
