/*
 * Edición visual de StuvGraph. Cárgalo en tu sitio solo en modo vista previa:
 *   <script src="https://studio.stuvvion.com/visual-editing.js" defer></script>
 * y marca cada texto con el nombre de su campo: <h1 data-sg-field="title">.
 * Fuera del marco del estudio no hace nada. Solo envía el nombre del campo, y solo al origen desde el que se cargó.
 */
(function () {
    if (window.parent === window || !document.currentScript) return;
    var studio = new URL(document.currentScript.src).origin;
    var style = document.createElement('style');
    style.textContent = '[data-sg-field]{cursor:pointer}[data-sg-field]:hover{outline:2px solid #4f46e5;outline-offset:2px}';
    document.head.appendChild(style);
    document.addEventListener('click', function (e) {
        var el = e.target instanceof Element && e.target.closest('[data-sg-field]');
        if (!el) return;
        e.preventDefault();
        e.stopPropagation();
        window.parent.postMessage({ source: 'stuvgraph', field: el.getAttribute('data-sg-field') }, studio);
    }, true);
})();
