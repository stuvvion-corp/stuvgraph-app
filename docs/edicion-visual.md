# Edición visual

En un post o una página ya creados, «Edit visually» muestra el sitio del cliente al lado del editor (pantallas anchas). Usa la misma dirección de vista previa que «Preview on site» (`Ajustes › General`).

## Qué necesita el sitio

1. En modo vista previa, cargar el script y marcar los textos con el nombre de su campo:

```html
<script src="https://studio.stuvvion.com/visual-editing.js" defer></script>
<h1 data-sg-field="title">…</h1>
<div data-sg-field="content">…</div>
```

2. Permitir que el estudio lo muestre en un marco: `Content-Security-Policy: frame-ancestors 'self' https://studio.stuvvion.com` y sin `X-Frame-Options`.
3. La cookie de vista previa debe ser `SameSite=None; Secure; Partitioned`, porque dentro del marco es una cookie de terceros.

Al tocar un texto marcado, el editor va a su campo. «Save draft and refresh» guarda los cambios sin publicarlos y recarga el sitio.
