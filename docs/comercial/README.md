# Material comercial

| Fichero | Qué es |
|---|---|
| `dossier-comercial.docx` / `.pdf` | Dossier de presentación del producto (10 páginas, A4) |
| `presentacion-comercial.pptx` | Presentación de 20 diapositivas (16:9) con notas del orador |
| `contenido.md` | Texto fuente de ambos: si cambia el producto, se cambia aquí y se regeneran |
| `imagenes/` | Recortes de `docs/capturas/` (simulación con datos aleatorios), incluidos móvil, Jornada, incidencias, documentos y zonas |
| `generador/` | Scripts que generan los ficheros |

Contacto para consultas: Ramon Sobrino Llorca. Las condiciones siguen "a consultar".

## Regenerar

Desde la raíz del repo, con Node 18+ y las dependencias instaladas en cualquier carpeta (`NODE_PATH`):

```bash
npm install --prefix /tmp/gen docx pptxgenjs react react-dom react-icons sharp
NODE_PATH=/tmp/gen/node_modules node docs/comercial/generador/dossier.js
NODE_PATH=/tmp/gen/node_modules node docs/comercial/generador/presentacion.js
```

La presentación aplica el tema con `apply_theme.js` de la skill de PowerPoint de Claude (`PPTX_SKILL_DIR`,
por defecto `/mnt/skills/public/pptx`). El PDF se obtiene del .docx con LibreOffice:
`soffice --headless --convert-to pdf docs/comercial/dossier-comercial.docx --outdir docs/comercial`.
