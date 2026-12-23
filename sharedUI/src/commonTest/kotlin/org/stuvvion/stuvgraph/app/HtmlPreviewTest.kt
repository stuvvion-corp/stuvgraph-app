package org.stuvvion.stuvgraph.app

import androidx.compose.ui.text.font.FontWeight
import kotlin.test.Test
import kotlin.test.assertEquals
import org.stuvvion.stuvgraph.app.features.content.htmlPreview

class HtmlPreviewTest {
    @Test
    fun keepsStructureAndDecodesEntities() {
        val r = htmlPreview("<h2>Gu&iacute;a</h2>\n<p>Uno &amp; <strong>dos</strong></p><ul><li>A</li><li>B</li></ul><p>Fin</p>")
        assertEquals("Guía\n\nUno & dos\n\n•  A\n•  B\n\nFin", r.text)
        assertEquals(listOf("Guía", "dos"), r.spanStyles.filter { it.item.fontWeight == FontWeight.Bold }.map { r.text.substring(it.start, it.end) })
    }

    @Test
    fun ignoresScriptsAndBrokenMarkup() {
        assertEquals("Hola", htmlPreview("<script>alert(1)</script><p>Ho<b>la</p></i>").text)
        assertEquals("3 < 4", htmlPreview("3 < 4").text)
        assertEquals("", htmlPreview("").text)
    }
}
