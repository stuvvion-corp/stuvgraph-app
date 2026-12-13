/**
 * Herramientas SEO del CMS (verificador de URL, analizador de texto y generador de schema), con el mismo algoritmo,
 * pesos y mensajes. La descarga de páginas la hace la API (`POST /api/v1/seo/fetch`, con protección SSRF) y el análisis
 * del HTML se hace aquí con DOMParser.
 */
import { api } from '@/platform/api';

type Fetched = { status: number; html: string; finalUrl: string; millis: number; headers: Record<string, string>; redirects: number };

async function fetchPage(url: string): Promise<Fetched> {
    return (await api.post<{ data: Fetched }>('api/v1/seo/fetch', { url })).data;
}
async function tryFetch(url: string): Promise<Fetched | null> {
    try { return await fetchPage(url); } catch { return null; }
}

// ------------------------------------------------------------------ ContentAnalyzer

const STOP: Record<string, string[]> = {
    en: ['the', 'and', 'for', 'are', 'but', 'not', 'you', 'all', 'can', 'her', 'was', 'one', 'our', 'out', 'has', 'have', 'with', 'this', 'that', 'from', 'they', 'will', 'would', 'there', 'their', 'what', 'about', 'which', 'when', 'your', 'more', 'been', 'into', 'than', 'its', 'also', 'who', 'how', 'any', 'may', 'use', 'such', 'these', 'those', 'then', 'them', 'were', 'his', 'she', 'him', 'had', 'did', 'does', 'just', 'over', 'only', 'other', 'some', 'very'],
    es: ['que', 'los', 'las', 'del', 'por', 'con', 'una', 'para', 'como', 'más', 'pero', 'sus', 'les', 'sin', 'sobre', 'este', 'esta', 'estos', 'estas', 'entre', 'cuando', 'muy', 'también', 'desde', 'todo', 'nos', 'han', 'hay', 'son', 'fue', 'ser', 'está', 'esto', 'ese', 'esa', 'ellos', 'otros', 'otra', 'tiene', 'tienen', 'hacer', 'puede', 'pueden', 'cada', 'donde', 'porque', 'así', 'aunque', 'mismo', 'unos', 'unas', 'its', 'sea', 'sido', 'hasta', 'según'],
};
const round = (n: number, d = 0) => Math.round(n * 10 ** d) / 10 ** d;

export function words(text: string): string[] {
    return text.toLowerCase().match(/[\p{L}\p{N}][\p{L}\p{N}'’-]*/gu) ?? [];
}

function topTerms(ws: string[], lang: string) {
    const stop = new Set(STOP[lang] ?? STOP.en);
    const total = Math.max(1, ws.length);
    const uni = new Map<string, number>(); const bi = new Map<string, number>();
    let prev: string | null = null;
    for (const w of ws) {
        const keep = [...w].length >= 3 && !stop.has(w) && !/^\d+$/.test(w);
        if (keep) {
            uni.set(w, (uni.get(w) ?? 0) + 1);
            if (prev !== null) bi.set(`${prev} ${w}`, (bi.get(`${prev} ${w}`) ?? 0) + 1);
        }
        prev = keep ? w : null;
    }
    const rank = (m: Map<string, number>, min: number, limit: number) => [...m.entries()].filter(([, c]) => c >= min).sort((a, b) => b[1] - a[1]).slice(0, limit)
        .map(([term, count]) => ({ term, count, density: round(count / total * 100, 2) }));
    return [...rank(uni, 2, 10), ...rank(bi, 2, 5)];
}

function keywordStats(ws: string[], keyword: string) {
    const needle = words(keyword).join(' ');
    const hay = ` ${ws.join(' ')} `;
    let count = 0;
    if (needle) { let i = hay.indexOf(` ${needle} `); while (i !== -1) { count++; i = hay.indexOf(` ${needle} `, i + needle.length + 1); } }
    return {
        term: needle, count,
        density: ws.length === 0 ? 0 : round(count * Math.max(1, needle.split(' ').length) / ws.length * 100, 2),
        in_first_100: needle !== '' && ` ${ws.slice(0, 100).join(' ')} `.includes(` ${needle} `),
    };
}

function syllables(word: string, lang: string) {
    let w = word.replace(/[^\p{L}]/gu, '');
    if (!w) return 0;
    if (lang === 'es') return Math.max(1, (w.match(/[aeiouáéíóúü]+/gu) ?? []).length);
    w = w.replace(/(?:[^laeiouy]es|ed|[^laeiouy]e)$/u, '').replace(/^y/u, '');
    return Math.max(1, (w.match(/[aeiouy]{1,2}/gu) ?? []).length);
}

const readabilityLabel = (s: number) => (s >= 80 ? 'Very easy' : s >= 65 ? 'Easy' : s >= 50 ? 'Fairly difficult' : s >= 30 ? 'Difficult' : 'Very difficult');

export function analyze(raw: string, keyword?: string | null, hint?: string | null) {
    const text = raw.replace(/\s+/gu, ' ').trim();
    const ws = words(text);
    const count = ws.length;
    const h = (hint ?? '').slice(0, 2).toLowerCase();
    const sample = ws.slice(0, 400);
    const lang = ['es', 'en'].includes(h) ? h : sample.filter((w) => STOP.es.includes(w)).length > sample.filter((w) => STOP.en.includes(w)).length ? 'es' : 'en';
    const sentences = text.split(/(?<=[.!?…])\s+|\n+/u).filter((s) => s.trim() !== '');
    const sc = Math.max(1, sentences.length);
    const syl = ws.reduce((s, w) => s + syllables(w, lang), 0);
    const score = count === 0 ? null : lang === 'es' ? 206.84 - 0.6 * (syl / count * 100) - 1.02 * (sc / count * 100) : 206.835 - 1.015 * (count / sc) - 84.6 * (syl / count);
    return {
        language: lang, words: count, characters: [...text].length, sentences: sentences.length, avg_sentence_words: round(count / sc, 1),
        reading_time_min: Math.max(1, Math.ceil(count / 200)),
        readability: score === null ? null : { score: round(score, 1), label: readabilityLabel(score) },
        keywords: topTerms(ws, lang),
        keyword: keyword && keyword.trim() ? keywordStats(ws, keyword.trim()) : null,
    };
}

// ------------------------------------------------------------------ SchemaGenerator

export const SCHEMA_TYPES = ['Article', 'Product', 'FAQPage', 'Organization', 'LocalBusiness', 'BreadcrumbList', 'WebSite'];

const list = (v: unknown): string[] | null => {
    const items = (Array.isArray(v) ? v.map(String) : String(v ?? '').split(/[\n,]+/)).map((s) => s.trim()).filter(Boolean);
    return items.length ? items : null;
};
const entity = (type: string, name?: string | null, url?: string | null, logo?: string | null) =>
    !name || !String(name).trim() ? null : cleanObj({ '@type': type, name, url: url ?? null, logo: logo ? { '@type': 'ImageObject', url: logo } : null });

function cleanObj(v: any): any {
    if (Array.isArray(v)) return v.map(cleanObj).filter((x) => !(x === null || x === '' || (Array.isArray(x) && !x.length) || (typeof x === 'object' && x && !Array.isArray(x) && !Object.keys(x).length)));
    if (v && typeof v === 'object') {
        const out: Record<string, any> = {};
        Object.entries(v).forEach(([k, x]) => {
            const c = x && typeof x === 'object' ? cleanObj(x) : x;
            if (c === null || c === undefined || c === '' || (Array.isArray(c) && !c.length) || (typeof c === 'object' && !Array.isArray(c) && !Object.keys(c).length)) return;
            out[k] = c;
        });
        return out;
    }
    return v;
}

export function schema(type: string, d: Record<string, any>) {
    const s: Record<string, any> = {
        Article: () => ({
            headline: d.headline, description: d.description, image: list(d.image), datePublished: d.datePublished, dateModified: d.dateModified ?? d.datePublished,
            author: entity('Person', d.author, d.authorUrl), publisher: entity('Organization', d.publisher, null, d.publisherLogo),
            mainEntityOfPage: d.url ? { '@type': 'WebPage', '@id': d.url } : null,
        }),
        Product: () => ({
            name: d.name, description: d.description, image: list(d.image), sku: d.sku, brand: entity('Brand', d.brand),
            offers: d.price !== undefined && d.price !== null && d.price !== '' ? cleanObj({ '@type': 'Offer', price: String(d.price), priceCurrency: d.currency ?? 'USD', availability: `https://schema.org/${(d.inStock ?? true) ? 'InStock' : 'OutOfStock'}`, url: d.url ?? null }) : null,
        }),
        FAQPage: () => ({
            mainEntity: ((d.questions ?? []) as any[]).filter((q) => q && String(q.question ?? '').trim() && String(q.answer ?? '').trim())
                .map((q) => ({ '@type': 'Question', name: String(q.question), acceptedAnswer: { '@type': 'Answer', text: String(q.answer) } })),
        }),
        Organization: () => ({ name: d.name, url: d.url, logo: d.logo, sameAs: list(d.sameAs), contactPoint: d.phone ? { '@type': 'ContactPoint', telephone: d.phone, contactType: 'customer service' } : null }),
        LocalBusiness: () => ({
            name: d.name, url: d.url, image: list(d.image), telephone: d.phone, priceRange: d.priceRange,
            address: d.street || d.city ? cleanObj({ '@type': 'PostalAddress', streetAddress: d.street, addressLocality: d.city, addressRegion: d.region, postalCode: d.postalCode, addressCountry: d.country }) : null,
        }),
        BreadcrumbList: () => ({ itemListElement: ((d.items ?? []) as any[]).map((it, i) => ({ '@type': 'ListItem', position: i + 1, name: String(it?.name ?? ''), item: it?.url ?? null })) }),
        WebSite: () => ({ name: d.name, url: d.url, potentialAction: d.searchUrl ? { '@type': 'SearchAction', target: { '@type': 'EntryPoint', urlTemplate: d.searchUrl }, 'query-input': 'required name=search_term_string' } : null }),
    };
    if (!s[type]) throw new Error(`Unsupported schema type [${type}].`);
    return { '@context': 'https://schema.org', '@type': type, ...cleanObj(s[type]()) };
}

// ------------------------------------------------------------------ SeoChecker

const AI_BOTS = ['GPTBot', 'ClaudeBot', 'PerplexityBot', 'Google-Extended', 'CCBot'];
const CATEGORIES: Record<string, string> = {
    meta: 'Meta & page basics', content: 'Content quality', links: 'Links & images', technical: 'Technical & server', social: 'Social & structured data', ai: 'AI search visibility',
};
type Check = { id: string; status: 'pass' | 'warn' | 'fail' | 'info'; label: string; detail: string | null; fix: string | null; weight: number };

export function robotsBlocks(robots: string, agentName: string): boolean {
    const groups: { agents: string[]; rules: [string, string][] }[] = [];
    let prevAgent = false;
    for (const raw of robots.split(/\r?\n/)) {
        const line = raw.replace(/#.*/, '').trim();
        if (!line || !line.includes(':')) continue;
        const idx = line.indexOf(':');
        const key = line.slice(0, idx).trim().toLowerCase(); const value = line.slice(idx + 1).trim();
        if (key === 'user-agent') {
            if (!prevAgent) groups.push({ agents: [], rules: [] });
            groups[groups.length - 1].agents.push(value.toLowerCase());
            prevAgent = true; continue;
        }
        prevAgent = false;
        if (groups.length && (key === 'allow' || key === 'disallow')) groups[groups.length - 1].rules.push([key, value]);
    }
    const agent = agentName.toLowerCase();
    const g = groups.find((x) => x.agents.includes(agent)) ?? groups.find((x) => x.agents.includes('*'));
    if (!g) return false;
    return g.rules.some(([k, v]) => k === 'disallow' && v === '/') && !g.rules.some(([k, v]) => k === 'allow' && v === '/');
}

const normalizeUrl = (u: string) => (/^[a-z][a-z0-9+.-]*:\/\//i.test(u.trim()) ? u.trim() : `https://${u.trim()}`).split('#')[0];

export async function check(rawUrl: string, kw?: string | null): Promise<Record<string, any>> {
    const url = normalizeUrl(rawUrl);
    const page = await fetchPage(url);
    const u = new URL(page.finalUrl);
    const origin = `${u.protocol}//${u.host}`;
    const host = u.hostname.toLowerCase().replace(/^www\./, '');
    const keyword = kw && kw.trim() ? kw.trim() : null;

    const robots = await tryFetch(`${origin}/robots.txt`);
    const robotsBody = robots?.status === 200 ? robots.html : '';
    const sitemapUrl = robotsBody.match(/^\s*sitemap:\s*(\S+)/im)?.[1] ?? `${origin}/sitemap.xml`;
    const [sitemap, llms] = await Promise.all([tryFetch(sitemapUrl), tryFetch(`${origin}/llms.txt`)]);

    const headers = Object.fromEntries(Object.entries(page.headers ?? {}).map(([k, v]) => [k.toLowerCase(), v]));
    const isHtml = (headers['content-type'] ?? 'text/html').toLowerCase().includes('html');
    const doc = new DOMParser().parseFromString(isHtml ? page.html : '<html><body></body></html>', 'text/html');
    const q = (sel: string) => doc.querySelector(sel);
    const attr = (sel: string, a: string) => (q(sel)?.getAttribute(a) ?? '').trim();
    const metaByName = (name: string) => [...doc.querySelectorAll('meta[name]')].find((m) => m.getAttribute('name')!.toLowerCase() === name)?.getAttribute('content')?.trim() ?? '';

    const checks: Record<string, Check[]> = Object.fromEntries(Object.keys(CATEGORIES).map((k) => [k, []]));
    const add = (cat: string, id: string, status: Check['status'], label: string, detail: string | null = null, fix: string | null = null, weight = 1) => { checks[cat].push({ id, status, label, detail, fix, weight }); };

    // Datos estructurados antes de quitar los <script>
    const json: unknown[] = [];
    doc.querySelectorAll('script[type="application/ld+json"]').forEach((s) => { try { const v = JSON.parse(s.textContent ?? ''); if (v && typeof v === 'object') json.push(v); } catch { /* inválido */ } });
    const types = new Set<string>();
    const walk = (n: any) => { if (!n || typeof n !== 'object') return; if (n['@type']) ([] as any[]).concat(n['@type']).forEach((t) => types.add(String(t))); Object.values(n).forEach(walk); };
    walk(json);
    const typeList = [...types];

    const headings = [...doc.querySelectorAll('h1,h2,h3,h4,h5,h6')].map((h) => ({ level: Number(h.tagName[1]), text: (h.textContent ?? '').replace(/\s+/gu, ' ').trim().slice(0, 140) })).filter((h) => h.text);
    const linksData = (() => {
        let internal = 0, external = 0, nofollow = 0, empty = 0;
        doc.querySelectorAll('a[href]').forEach((a) => {
            const href = (a.getAttribute('href') ?? '').trim();
            if (!href || /^(#|javascript:|mailto:|tel:)/i.test(href)) return;
            let lh: string | null = null;
            try { lh = /^[a-z][a-z0-9+.-]*:\/\//i.test(href) || href.startsWith('//') ? new URL(href, origin).hostname : null; } catch { lh = null; }
            const isExt = lh !== null && lh.toLowerCase().replace(/^www\./, '') !== host;
            if (isExt) external++; else internal++;
            if ((a.getAttribute('rel') ?? '').toLowerCase().includes('nofollow')) nofollow++;
            const hasText = (a.textContent ?? '').trim() !== '' || a.querySelector('img[alt]:not([alt=""])') !== null || a.hasAttribute('aria-label');
            if (!hasText) empty++;
        });
        return { internal, external, nofollow, empty };
    })();
    const images = [...doc.querySelectorAll('img')];
    const lang = attr('html', 'lang');
    const hasCharset = !!q('meta[charset]') || (headers['content-type'] ?? '').toLowerCase().includes('charset');
    const hasViewport = !!q('meta[name="viewport"]');
    const hasIcon = [...doc.querySelectorAll('link[rel]')].some((l) => l.getAttribute('rel')!.toLowerCase().includes('icon'));
    const canonical = attr('link[rel="canonical"]', 'href');
    const og = ['title', 'description', 'image'].filter((p) => attr(`meta[property="og:${p}"]`, 'content') !== '');
    const twitter = attr('meta[name="twitter:card"]', 'content');
    const hreflang = doc.querySelectorAll('link[hreflang]').length;
    const freshness = metaByName('author') !== '' || attr('meta[property="article:published_time"]', 'content') !== '' || !!q('time[datetime]') || JSON.stringify(json).includes('datePublished');

    doc.querySelectorAll('script,style,noscript,template,svg').forEach((n) => n.remove());
    const text = (doc.body?.textContent ?? '').replace(/\s+/gu, ' ').trim();
    const analysis = analyze(text, keyword, lang);
    const wordsCount = analysis.words;
    const title = (doc.querySelector('title')?.textContent ?? '').trim();
    const description = metaByName('description');
    const h1s = headings.filter((h) => h.level === 1);

    // META
    const len = [...title].length;
    if (!title) add('meta', 'title', 'fail', 'Page title', 'The page has no <title>.', 'Add a unique, descriptive title of 30–60 characters.', 3);
    else if (len < 30 || len > 60) add('meta', 'title', 'warn', 'Page title length', `${len} characters: “${title}”`, 'Keep titles between 30 and 60 characters so they are not cut off in results.', 3);
    else add('meta', 'title', 'pass', 'Page title', `${len} characters: “${title}”`, null, 3);
    if (keyword !== null) {
        if (title.toLowerCase().includes(keyword.toLowerCase())) add('meta', 'title_keyword', 'pass', 'Keyword in title', `“${keyword}” appears in the title.`);
        else add('meta', 'title_keyword', 'warn', 'Keyword in title', `“${keyword}” is not in the title.`, 'Include your main keyword, ideally near the start of the title.');
    }
    const dl = [...description].length;
    if (!description) add('meta', 'description', 'fail', 'Meta description', 'The page has no meta description.', 'Write a 70–160 character summary that makes people want to click.', 3);
    else if (dl < 70 || dl > 160) add('meta', 'description', 'warn', 'Meta description length', `${dl} characters.`, 'Aim for 70–160 characters.', 3);
    else add('meta', 'description', 'pass', 'Meta description', `${dl} characters.`, null, 3);
    if (canonical) add('meta', 'canonical', 'pass', 'Canonical URL', canonical);
    else add('meta', 'canonical', 'warn', 'Canonical URL', 'No canonical link found.', 'Add <link rel="canonical"> to avoid duplicate-content issues.');
    if (metaByName('robots').toLowerCase().includes('noindex')) add('meta', 'noindex', 'fail', 'Indexing', 'The page is set to noindex and will not appear in search.', 'Remove noindex if this page should rank.', 3);
    else add('meta', 'noindex', 'pass', 'Indexing', 'The page can be indexed.', null, 2);
    if (lang) add('meta', 'lang', 'pass', 'Page language', lang, null, 0.5);
    else add('meta', 'lang', 'warn', 'Page language', 'The <html> tag has no lang attribute.', 'Add lang="en" (or your language) to <html>.', 0.5);
    if (hasCharset) add('meta', 'charset', 'pass', 'Character encoding', 'Declared.', null, 0.5);
    else add('meta', 'charset', 'warn', 'Character encoding', 'No charset declared.', 'Add <meta charset="utf-8">.', 0.5);
    if (hasViewport) add('meta', 'viewport', 'pass', 'Mobile viewport', 'Present.', null, 2);
    else add('meta', 'viewport', 'fail', 'Mobile viewport', 'No viewport meta tag.', 'Add <meta name="viewport" content="width=device-width, initial-scale=1">.', 2);
    if (hasIcon) add('meta', 'favicon', 'pass', 'Favicon', 'Present.', null, 0.5);
    else add('meta', 'favicon', 'warn', 'Favicon', 'No favicon link found.', 'Add a favicon so your brand shows in browser tabs and results.', 0.5);

    // CONTENT
    if (wordsCount < 150) add('content', 'word_count', 'fail', 'Amount of content', `${wordsCount} words.`, 'Thin pages rarely rank. Aim for at least 300 useful words.', 2);
    else if (wordsCount < 300) add('content', 'word_count', 'warn', 'Amount of content', `${wordsCount} words.`, 'Expand the page to 300+ words that answer the visitor’s question.', 2);
    else add('content', 'word_count', 'pass', 'Amount of content', `${wordsCount} words (~${analysis.reading_time_min} min read).`, null, 2);
    if (h1s.length === 0) add('content', 'h1', 'fail', 'Main heading (H1)', 'No H1 found.', 'Add exactly one H1 that describes the page.', 3);
    else if (h1s.length > 1) add('content', 'h1', 'warn', 'Main heading (H1)', `${h1s.length} H1 headings found.`, 'Use a single H1 per page.', 3);
    else add('content', 'h1', 'pass', 'Main heading (H1)', `“${h1s[0].text}”`, null, 3);
    let skips = 0; let prev = 0;
    headings.forEach((h) => { if (prev > 0 && h.level > prev + 1) skips++; prev = h.level; });
    if (skips === 0) add('content', 'heading_order', 'pass', 'Heading structure', `${headings.length} headings in a logical order.`, null, 1);
    else add('content', 'heading_order', 'warn', 'Heading structure', `${skips} heading level(s) are skipped (e.g. H2 → H4).`, 'Do not skip levels; nest headings H1 → H2 → H3.');
    if (keyword !== null && analysis.keyword) {
        const k = analysis.keyword;
        if (h1s.length && h1s[0].text.toLowerCase().includes(keyword.toLowerCase())) add('content', 'h1_keyword', 'pass', 'Keyword in H1', 'Found.');
        else add('content', 'h1_keyword', 'warn', 'Keyword in H1', 'Your keyword is not in the H1.', 'Use the keyword naturally in the main heading.');
        if (k.count === 0) add('content', 'keyword_density', 'fail', 'Keyword usage', `“${keyword}” never appears in the text.`, 'Mention the keyword where it fits naturally.', 2);
        else if (k.density < 0.5 || k.density > 3) add('content', 'keyword_density', 'warn', 'Keyword usage', `${k.count} times (${k.density}%).`, 'A healthy density is roughly 0.5–3%. Avoid stuffing.', 2);
        else add('content', 'keyword_density', 'pass', 'Keyword usage', `${k.count} times (${k.density}%)${k.in_first_100 ? ', including the first 100 words.' : '.'}`, null, 2);
    }
    if (analysis.readability) {
        const r = analysis.readability;
        if (r.score < 30) add('content', 'readability', 'warn', 'Readability', `${r.label} (score ${r.score}).`, 'Use shorter sentences and simpler words.');
        else add('content', 'readability', 'pass', 'Readability', `${r.label} (score ${r.score}).`);
    }
    const bodyLen = new Blob([page.html]).size;
    const ratio = bodyLen > 0 ? round(new Blob([text]).size / bodyLen * 100, 1) : 0;
    if (ratio < 10) add('content', 'text_ratio', 'warn', 'Text-to-HTML ratio', `${ratio}% of the page is visible text.`, 'Reduce inline scripts/markup or add more real content.', 0.5);
    else add('content', 'text_ratio', 'pass', 'Text-to-HTML ratio', `${ratio}%.`, null, 0.5);

    // LINKS & IMAGES
    const { internal, external, nofollow, empty } = linksData;
    if (internal === 0) add('links', 'internal_links', 'warn', 'Internal links', 'No internal links.', 'Link to related pages so visitors and crawlers can keep exploring.');
    else add('links', 'internal_links', 'pass', 'Internal links', `${internal} internal, ${external} external (${nofollow} nofollow).`);
    if (empty > 0) add('links', 'anchors', 'warn', 'Link text', `${empty} link(s) have no text.`, 'Give every link descriptive anchor text.');
    else add('links', 'anchors', 'pass', 'Link text', 'All links have text.', null, 0.5);
    const noAlt = images.filter((i) => !i.hasAttribute('alt')).length;
    const noSize = images.filter((i) => !(i.hasAttribute('width') && i.hasAttribute('height'))).length;
    if (images.length === 0) add('links', 'images_alt', 'info', 'Image alt text', 'The page has no images.');
    else if (noAlt > 0) add('links', 'images_alt', 'fail', 'Image alt text', `${noAlt} of ${images.length} images have no alt attribute.`, 'Describe each image in its alt text (use alt="" for purely decorative ones).', 2);
    else add('links', 'images_alt', 'pass', 'Image alt text', `All ${images.length} images have alt attributes.`, null, 2);
    if (images.length > 0) {
        if (noSize > 0) add('links', 'images_size', 'warn', 'Image dimensions', `${noSize} image(s) have no width/height, which causes layout shift.`, 'Set width and height on <img> to reserve space (better CLS).', 0.5);
        else add('links', 'images_size', 'pass', 'Image dimensions', 'All images declare their size.', null, 0.5);
    }

    // TECHNICAL
    if (page.finalUrl.startsWith('https://')) add('technical', 'https', 'pass', 'HTTPS', 'The page is served over a secure connection.', null, 3);
    else add('technical', 'https', 'fail', 'HTTPS', 'The page is served over plain HTTP.', 'Install a certificate and redirect HTTP to HTTPS.', 3);
    if (page.status === 200) add('technical', 'status', 'pass', 'HTTP status', '200 OK', null, 2);
    else add('technical', 'status', 'fail', 'HTTP status', String(page.status), 'The page should answer with 200.', 2);
    const hops = page.redirects ?? 0;
    if (hops >= 3) add('technical', 'redirects', 'warn', 'Redirects', `${hops} redirects before the final page.`, 'Link directly to the final URL.');
    else add('technical', 'redirects', 'pass', 'Redirects', hops === 0 ? 'No redirects.' : `${hops} redirect(s).`);
    const ttfb = page.millis;
    const ttfbStatus = ttfb <= 800 ? 'pass' : ttfb <= 1800 ? 'warn' : 'fail';
    add('technical', 'ttfb', ttfbStatus, 'Server response time', `${ttfb} ms to first byte.`, ttfbStatus === 'pass' ? null : 'Use caching or a CDN; aim for under 800 ms.', 2);
    const enc = (headers['content-encoding'] ?? '').toLowerCase();
    if (['gzip', 'br', 'deflate', 'zstd'].includes(enc)) add('technical', 'compression', 'pass', 'Compression', `${enc} enabled.`, null, 1);
    else add('technical', 'compression', 'warn', 'Compression', 'The HTML is not compressed.', 'Enable gzip or brotli on your server/CDN.', 1);
    const kb = Math.round(bodyLen / 1024);
    if (kb > 500) add('technical', 'html_size', 'warn', 'HTML size', `${kb} KB.`, 'Keep the HTML document well under 500 KB.', 0.5);
    else add('technical', 'html_size', 'pass', 'HTML size', `${kb} KB.`, null, 0.5);
    if (headers['cache-control']) add('technical', 'cache', 'pass', 'Caching headers', headers['cache-control'], null, 0.5);
    else add('technical', 'cache', 'warn', 'Caching headers', 'No Cache-Control header.', 'Send Cache-Control so browsers and CDNs can reuse the page.', 0.5);
    if ((headers['x-robots-tag'] ?? '').toLowerCase().includes('noindex')) add('technical', 'x_robots', 'fail', 'X-Robots-Tag header', 'The server sends noindex.', 'Remove the noindex header if the page should rank.', 3);
    if (robots?.status !== 200) add('technical', 'robots_txt', 'warn', 'robots.txt', 'No robots.txt found.', 'Add /robots.txt and reference your sitemap in it.');
    else if (robotsBlocks(robotsBody, '*')) add('technical', 'robots_txt', 'fail', 'robots.txt', 'robots.txt blocks all crawlers from the entire site.', 'Remove “Disallow: /” for User-agent: *.', 3);
    else add('technical', 'robots_txt', 'pass', 'robots.txt', 'Found and crawlable.');
    const sitemapBody = sitemap?.status === 200 ? sitemap.html : '';
    if (sitemapBody.includes('<urlset') || sitemapBody.includes('<sitemapindex')) add('technical', 'sitemap', 'pass', 'XML sitemap', `${(sitemapBody.match(/<loc>/g) ?? []).length} URLs listed at ${sitemap!.finalUrl}.`, null, 1.5);
    else add('technical', 'sitemap', 'warn', 'XML sitemap', 'No valid sitemap found.', 'Publish /sitemap.xml and list it in robots.txt.', 1.5);

    // SOCIAL
    if (og.length === 3) add('social', 'open_graph', 'pass', 'Open Graph tags', 'og:title, og:description and og:image are set.');
    else add('social', 'open_graph', og.length === 0 ? 'fail' : 'warn', 'Open Graph tags', `${og.length} of 3 Open Graph tags are set.`, 'Add og:title, og:description and og:image for rich link previews.');
    if (twitter) add('social', 'twitter_card', 'pass', 'Twitter/X card', 'Present.', null, 0.5);
    else add('social', 'twitter_card', 'warn', 'Twitter/X card', 'No twitter:card tag.', 'Add <meta name="twitter:card" content="summary_large_image">.', 0.5);
    if (typeList.length) add('social', 'json_ld', 'pass', 'Structured data (JSON-LD)', typeList.join(', '), null, 2);
    else add('social', 'json_ld', 'warn', 'Structured data (JSON-LD)', 'No schema.org data found.', 'Add JSON-LD (Article, Product, Organization, FAQ…). Use the Schema generator tool.', 2);
    if (hreflang > 0) add('social', 'hreflang', 'info', 'Languages (hreflang)', `${hreflang} alternate language version(s).`);

    // AI
    if (llms?.status === 200 && llms.html.trim() && !llms.html.toLowerCase().includes('<html')) add('ai', 'llms_txt', 'pass', 'llms.txt', 'Found: gives AI assistants a curated map of your site.');
    else add('ai', 'llms_txt', 'warn', 'llms.txt', 'No /llms.txt file.', 'Publish /llms.txt summarising your site and key pages for AI assistants.');
    const blocked = robotsBody ? AI_BOTS.filter((b) => robotsBlocks(robotsBody, b)) : [];
    if (!blocked.length) add('ai', 'ai_bots', 'pass', 'AI crawlers', 'No major AI crawler is blocked in robots.txt.', null, 1.5);
    else add('ai', 'ai_bots', 'warn', 'AI crawlers', `Blocked: ${blocked.join(', ')}.`, 'If you want to be cited in AI answers, allow these crawlers (or ignore this if blocking is intentional).', 1.5);
    if (typeList.some((t) => ['Organization', 'LocalBusiness', 'Person', 'Product', 'Article', 'BlogPosting', 'NewsArticle', 'WebSite'].includes(t))) add('ai', 'entity', 'pass', 'Entity markup', 'Your brand/content is described with schema.org entities.');
    else add('ai', 'entity', 'warn', 'Entity markup', 'No Organization/Article/Product entity markup.', 'Entity markup helps AI systems understand who you are and what the page is about.');
    const questions = headings.filter((h) => h.text.endsWith('?')).length;
    if (questions >= 2 || typeList.includes('FAQPage')) add('ai', 'faq', 'pass', 'Question-style content', 'FAQ/Q&A content that AI answers can quote.', null, 0.5);
    else add('ai', 'faq', 'info', 'Question-style content', 'No Q&A sections found.', 'Answering real questions under H2/H3 headings makes your content easier to cite.');
    if (freshness) add('ai', 'authorship', 'pass', 'Author & date signals', 'Author or publication date found.', null, 1);
    else add('ai', 'authorship', 'warn', 'Author & date signals', 'No author or date information.', 'Show who wrote the page and when it was published/updated (trust signals).', 1);

    // Informe
    const factor: Record<string, number> = { pass: 1, warn: 0.5, fail: 0 };
    let earned = 0, possible = 0;
    const summary = { passed: 0, warnings: 0, failed: 0 };
    const categories = Object.entries(CATEGORIES).map(([key, label]) => {
        let ce = 0, cp = 0;
        checks[key].forEach((c) => {
            if (c.status in factor) { ce += factor[c.status] * c.weight; cp += c.weight; }
            if (c.status === 'pass') summary.passed++; else if (c.status === 'warn') summary.warnings++; else if (c.status === 'fail') summary.failed++;
        });
        earned += ce; possible += cp;
        return { key, label, score: cp > 0 ? Math.round(ce / cp * 100) : null, checks: checks[key] };
    });
    const score = possible > 0 ? Math.round(earned / possible * 100) : 0;
    return {
        url, final_url: page.finalUrl, fetched_at: new Date().toISOString(), keyword,
        stats: { words: wordsCount, html_kb: kb, response_ms: ttfb, internal_links: internal, external_links: external, images: images.length, images_without_alt: noAlt, headings: headings.length, structured_data: typeList.length },
        headings: headings.slice(0, 40), keywords: analysis.keywords, keyword_stats: analysis.keyword, readability: analysis.readability, redirects: hops,
        score, grade: score >= 90 ? 'A' : score >= 80 ? 'B' : score >= 65 ? 'C' : score >= 50 ? 'D' : 'F', summary, categories,
    };
}
