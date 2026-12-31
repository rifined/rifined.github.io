# rifined.github.io

Portfolio of Aleksandr Belousov, graphic designer in New York.

A static one-page site with no build step, served by GitHub Pages from `main`.

- `index.html`: the landing ring, selected work, archive, about and contact
- `style.css`: all styles. The accent is orange `#FE480C` and the type is Instrument Sans (Google Fonts)
- `hero3d.js`: the 3D objects orbiting the name (three.js 0.160.0 from jsDelivr, pinned through the import map)
- `preview3d.js`: the 3D logo that follows the cursor over Selected work
- `main.js`: the top bar state, the one-project-open rule and the looping clips
- `models/`: GLB files made with `tools/export_models.py` (Blender batch export and logo tracing)
- `img/`: case images (new ones are WebP) and two silent clips. Keep each image under about 350 KB
- `files/`: the resume PDF. Copy the current one from `Job/` before each publish
- `robots.txt`, `sitemap.xml`, `404.html`, `og.jpg`: indexing and link previews

The page sets a Content-Security-Policy in a meta tag. If you change the import map, update its sha256 hash in that policy, or the 3D scripts will be blocked.

Preview locally:

    python3 -m http.server 8765

The previous site is kept under the git tag `old-site-2025`.
