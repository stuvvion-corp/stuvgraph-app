package org.stuvvion.stuvgraph.app.core

import kotlin.test.Test
import kotlin.test.assertEquals
import kotlin.test.assertFalse
import kotlin.test.assertNull
import kotlin.test.assertTrue
import kotlinx.serialization.json.JsonObject
import org.stuvvion.stuvgraph.app.core.http.ApiJson
import org.stuvvion.stuvgraph.app.features.cms.CmsPermissions
import org.stuvvion.stuvgraph.app.features.cms.ContentTypeInfo
import org.stuvvion.stuvgraph.app.features.cms.EntryDraft

class EntryDraftTest {
    private fun json(s: String) = ApiJson.decodeFromString<JsonObject>(s)
    private val post = ApiJson.decodeFromString<ContentTypeInfo>(
        """{"apiId":"post","name":"Posts","kind":"COLLECTION","fields":[
            {"name":"title","label":"Título","type":"TEXT","required":true,"localized":true},
            {"name":"content","type":"RICH_TEXT","localized":true},
            {"name":"position","type":"INTEGER"},{"name":"kind","type":"JSON"}],
            "meta":{"fields":{"kind":{"ui":"select","options":[{"label":"Noticia","value":"news"},"otro"]}}}}""",
    )

    @Test
    fun defaultLocaleSendsEveryFilledValue() {
        val sent = EntryDraft.payload(post, json("""{"title":"Hola","content":"","position":2,"kind":null}"""), default = null)
        assertEquals(json("""{"title":"Hola","position":2}"""), sent)
    }

    @Test
    fun translationSendsOnlyTranslatedFieldsThatDiffer() {
        val base = json("""{"title":"Hola","content":"<p>Uno</p>","position":2}""")
        val sent = EntryDraft.payload(post, json("""{"title":"Hello","content":"<p>Uno</p>","position":3}"""), base)
        assertEquals(json("""{"title":"Hello"}"""), sent)
    }

    @Test
    fun emptyValuesInsideBlocksAreRemoved() {
        assertEquals(json("""{"sections":[{"__component":"hero","n":0}]}"""), EntryDraft.clean(json("""{"sections":[{"__component":"hero","title":"","n":0,"x":null}]}""")))
    }

    @Test
    fun slugMatchesTheWebEditor() {
        assertEquals("facturacion-electronica-en-ecuador", EntryDraft.slug("  Facturación Electrónica en Ecuador! "))
        assertEquals("nino-y-pinguino", EntryDraft.slug("Niño y Pingüino"))
    }

    @Test
    fun readsStudioWidgetsAndOptions() {
        assertEquals("select", post.widget("kind"))
        assertEquals(listOf("news" to "Noticia", "otro" to "otro"), post.options(post.fields.last()))
        assertNull(post.widget("title"))
    }

    @Test
    fun abilitiesAcceptWildcards() {
        val editor = CmsPermissions(listOf("drafts:read", "entries:*"), canManage = false)
        assertTrue(editor.can("entries:publish")); assertFalse(editor.can("observability:read"))
        assertTrue(CmsPermissions(listOf("*"), true).can("observability:read"))
    }
}
