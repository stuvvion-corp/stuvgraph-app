package org.stuvvion.stuvgraph.app.features.content

import androidx.compose.ui.text.AnnotatedString
import androidx.compose.ui.text.SpanStyle
import androidx.compose.ui.text.buildAnnotatedString
import androidx.compose.ui.text.font.FontStyle
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextDecoration
import androidx.compose.ui.unit.em

private val TOKEN = Regex("<!--.*?-->|<(script|style)\\b.*?</\\1>|<(/?)([a-zA-Z][a-zA-Z0-9]*)[^>]*>|[^<]+|<", setOf(RegexOption.IGNORE_CASE, RegexOption.DOT_MATCHES_ALL))
private val ENTITY = Regex("&(#x?[0-9a-fA-F]+|[a-zA-Z]+);")
private val NAMED = mapOf(
    "amp" to "&", "lt" to "<", "gt" to ">", "quot" to "\"", "apos" to "'", "nbsp" to "\u00A0", "hellip" to "…", "mdash" to "—", "ndash" to "–",
    "aacute" to "á", "eacute" to "é", "iacute" to "í", "oacute" to "ó", "uacute" to "ú", "ntilde" to "ñ",
)
private val STYLES = mapOf(
    "strong" to SpanStyle(fontWeight = FontWeight.Bold), "b" to SpanStyle(fontWeight = FontWeight.Bold), "th" to SpanStyle(fontWeight = FontWeight.Bold),
    "em" to SpanStyle(fontStyle = FontStyle.Italic), "i" to SpanStyle(fontStyle = FontStyle.Italic), "u" to SpanStyle(textDecoration = TextDecoration.Underline),
    "a" to SpanStyle(textDecoration = TextDecoration.Underline), "s" to SpanStyle(textDecoration = TextDecoration.LineThrough),
    "h1" to SpanStyle(fontWeight = FontWeight.Bold, fontSize = 1.5.em), "h2" to SpanStyle(fontWeight = FontWeight.Bold, fontSize = 1.3.em), "h3" to SpanStyle(fontWeight = FontWeight.Bold, fontSize = 1.15.em),
    "h4" to SpanStyle(fontWeight = FontWeight.Bold), "h5" to SpanStyle(fontWeight = FontWeight.Bold), "h6" to SpanStyle(fontWeight = FontWeight.Bold),
)
private val BLOCKS = setOf("p", "div", "h1", "h2", "h3", "h4", "h5", "h6", "ul", "ol", "li", "blockquote", "table", "tr", "section", "pre", "figure", "hr")

/** Vista aproximada de un HTML: títulos, negritas, listas y enlaces. Nunca ejecuta ni carga nada; las imágenes se indican con texto. */
internal fun htmlPreview(html: String): AnnotatedString = buildAnnotatedString {
    val open = ArrayDeque<String>()
    var breaks = 0 // saltos de línea al final de lo escrito
    var written = false
    fun newline(n: Int) { if (written) while (breaks < n) { append('\n'); breaks++ } }
    fun write(s: String) { append(s); written = true; breaks = 0 }
    TOKEN.findAll(html).forEach { t ->
        val name = t.groupValues[3].lowercase()
        when {
            t.value.startsWith("<!--") || t.groupValues[1].isNotEmpty() -> Unit
            name.isEmpty() -> {
                val text = decode(t.value).replace(Regex("[ \\t\\r\\n]+"), " ").let { if (breaks > 0 || !written) it.trimStart(' ') else it }
                if (text.isNotEmpty()) write(text)
            }
            name == "br" -> { append('\n'); breaks++ }
            name == "img" -> { newline(1); write("[imagen]"); newline(1) }
            t.groupValues[2].isEmpty() -> {
                if (name in BLOCKS) newline(if (name == "li" || name == "tr") 1 else 2)
                if (name == "li") write("•  ")
                STYLES[name]?.let { pushStyle(it); open.addLast(name) }
            }
            else -> {
                if (name in STYLES && name in open) { while (open.last() != name) { pop(); open.removeLast() }; pop(); open.removeLast() }
                if (name in BLOCKS) newline(if (name == "li" || name == "tr") 1 else 2)
                if (name == "td" || name == "th") write("   ")
            }
        }
    }
}.let { it.subSequence(0, it.text.trimEnd().length) }

private fun decode(s: String): String = ENTITY.replace(s) { m ->
    val e = m.groupValues[1]
    val code = if (e.startsWith("#x") || e.startsWith("#X")) e.drop(2).toIntOrNull(16) else if (e.startsWith("#")) e.drop(1).toIntOrNull() else null
    when { code != null && code in 1..0xFFFF -> code.toChar().toString(); else -> NAMED[e] ?: m.value }
}
