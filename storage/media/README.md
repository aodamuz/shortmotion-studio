# Almacenamiento de Media del Servidor (Astro Server Mode)

Los recursos multimedia se almacenan fuera de `public/` en `storage/media/` y se sirven de forma controlada mediante el endpoint de servidor `/api/media/*` y el catálogo dinámico `/api/assets.json`:

- `images/` — Imágenes de producto, overlays, fotos (`.png`, `.jpg`, `.jpeg`, `.webp`, `.gif`, `.avif`, `.svg`)
- `backgrounds/` — Fondos para escenas en 9:16 o 16:9 (imágenes o videos en bucle)
- `videos/` — Clips de video (`.mp4`, `.webm`, `.mov`, `.m4v`, `.ogv`)
- `audio/` — Pistas musicales y efectos de sonido (`.mp3`, `.wav`, `.m4a`, `.ogg`, `.aac`, `.flac`)

También puedes subir archivos directamente desde el panel **Audio & Media** (`POST /api/upload-asset`).
