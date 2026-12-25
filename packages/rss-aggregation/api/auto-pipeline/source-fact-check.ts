import { Application, Logger } from "@cmmv/core";

//@ts-ignore
import { AIContentService } from "@cmmv/ai-content";

/**
 * Checks a generated article against the source it was written from, before publishing.
 *
 * 1. Deterministic: every score, rating/decimal, percentage and money amount in the
 *    article must also appear in the source.
 * 2. AI reviewer: a second model call lists article sentences the source does not
 *    support (names, teams, roles, results, quotes, events).
 *
 * Unsupported sentences are removed when they can be found verbatim in the HTML —
 * removing text cannot introduce anything new. Anything that can't be removed safely
 * (or a reviewer failure) flags the item for manual review instead of publishing.
 */

const logger = new Logger("SourceFactCheck");

export interface SourceCheckResult {
    content: string;
    flagged: boolean;
    notes?: string;
    removed: string[];
}

const ENTITIES: Record<string, string> = { '&nbsp;': ' ', '&amp;': '&', '&quot;': '"', '&#39;': "'", '&lt;': '<', '&gt;': '>' };

function decode(text: string): string {
    return text.replace(/&(nbsp|amp|quot|#39|lt|gt);/g, m => ENTITIES[m] || m);
}

function toText(html: string): string {
    return decode(html.replace(/<[^>]+>/g, ' ')).replace(/\s+/g, ' ').trim();
}

// Lowercase, no accents, decimal comma -> dot, so "1,85" and "1.85" compare equal.
function normalize(text: string): string {
    return text.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '')
        .replace(/(\d),(\d)/g, '$1.$2');
}

function splitSentences(text: string): string[] {
    return text.split(/(?<=[.!?…])\s+(?=["“A-ZÀ-Ú0-9])/).map(s => s.trim()).filter(s => s.length > 0);
}

const esc = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

const SCORE = /\b(\d{1,2})\s*(?:a|x|×|-|–|:)\s*(\d{1,2})\b/g;
const DECIMAL = /\b\d+\.\d+\b/g;
const PERCENT = /\b(\d+(?:\.\d+)?)\s*%/g;
const MONEY = /(?:us\$|r\$|€|\$)\s*(\d[\d.]*)/g;

/**
 * Extract proper-noun entities (capitalized multi-word phrases) from plain text.
 * Returns unique entities lowercased for comparison.
 * Matches: "Sharks Esports", "Team Liquid", "TYLOO", etc.
 * Skips common stopwords and short noise.
 */
function extractEntities(text: string): Set<string> {
    const entities = new Set<string>();
    // Multi-word capitalized phrases (e.g. "Sharks Esports", "Team Liquid")
    const multiWord = Array.from(text.matchAll(/\b([A-ZÀ-Ú][a-zà-ú]+(?:\s+(?:de|da|do|the|of|and|e)\s+)?[A-ZÀ-Ú][A-Za-zÀ-ú]+(?:\s+[A-ZÀ-Ú][A-Za-zÀ-ú]+)*)\b/g));
    for (const m of multiWord) {
        const e = m[1].trim();
        if (e.length >= 4) entities.add(e.toLowerCase());
    }
    // ALL-CAPS words (org acronyms: FURIA, TYLOO, MIBR, LOUD)
    const allCaps = Array.from(text.matchAll(/\b([A-Z]{2,}[0-9]*)\b/g));
    for (const m of allCaps) {
        const e = m[1];
        if (e.length >= 2 && !ENTITY_STOPWORDS.has(e)) entities.add(e.toLowerCase());
    }
    return entities;
}

const ENTITY_STOPWORDS = new Set([
    'THE', 'AND', 'FOR', 'NOT', 'BUT', 'ALL', 'ARE', 'WAS', 'HAS', 'HAD',
    'WITH', 'THIS', 'THAT', 'FROM', 'WILL', 'BEEN', 'HAVE', 'DOES', 'DID',
    'HTML', 'JSON', 'HTTP', 'CSS', 'URL', 'API', 'SEO', 'RSS', 'PDF',
    'NA', 'EU', 'BR', 'US', 'UK', 'CS', 'CS2', 'LOL', 'VAL', 'MVP',
    'GG', 'BO3', 'BO5', 'ADR', 'KDA', 'KD', 'HP', 'DPS', 'FPS',
]);

/**
 * Layer 1.5 — Deterministic entity comparison.
 * Finds proper-noun entities in the article that don't appear anywhere in the source text.
 * These are likely hallucinated (e.g. "Sharks Esports" when source only says "Sharks").
 */
function unsupportedEntities(articleText: string, sourceText: string): string[] {
    const articleEntities = Array.from(extractEntities(articleText));
    const sourceNorm = sourceText.toLowerCase();
    const missing: string[] = [];
    for (const entity of articleEntities) {
        if (!sourceNorm.includes(entity)) missing.push(entity);
    }
    return missing;
}

/** Numeric claims in `sentence` (normalized) that don't appear in `source` (normalized). */
function unsupportedNumbers(sentence: string, source: string): string[] {
    const missing: string[] = [];
    for (const m of sentence.matchAll(SCORE)) {
        const [a, b] = [m[1], m[2]];
        const near = (x: string, y: string) =>
            new RegExp(`(?<![\\d.])${x}(?![\\d.])[^0-9]{0,40}(?<![\\d.])${y}(?![\\d.])`).test(source);
        if (!near(a, b) && !near(b, a)) missing.push(m[0]);
    }
    const tokens = [
        ...[...sentence.matchAll(DECIMAL)].map(m => m[0]),
        ...[...sentence.matchAll(PERCENT)].map(m => m[1]),
        ...[...sentence.matchAll(MONEY)].map(m => m[1].replace(/\.$/, '')),
    ];
    for (const t of tokens) {
        if (!new RegExp(`(?<![\\d])${esc(t)}(?![\\d])`).test(source)) missing.push(t);
    }
    return missing;
}

async function askReviewer(articleText: string, sourceText: string): Promise<string[]> {
    const ai: any = Application.resolveProvider(AIContentService);
    const prompt = `
You are a fact-checker for an eSports news site. Compare the ARTICLE with its SOURCE.

List every sentence of the ARTICLE that states a fact NOT supported by the SOURCE:
names, which team a player/coach belongs to, roles, nationalities, results, scores,
placements, dates, prizes, quotes, specific plays or events, history of teams/players.
Translation or paraphrase of something the SOURCE says is supported.
Do NOT list opinion, commentary, predictions, rhetorical questions or generic analysis that
assert no concrete fact — e.g. "Sinceramente?", "Mas calma lá.", "Resta saber se…",
"A pressão nos playoffs é outra.", "Confesso que fiquei surpreso." Only list sentences that
state something concrete about the real world that the SOURCE does not back up.

ENTITY DISAMBIGUATION (critical): Player nicknames/IGNs often match organization names.
If the SOURCE talks about a player named "Sharks" joining a team, but the ARTICLE says
the organization Sharks Esports merged/partnered with another org — that is a fabrication.
A player transfer is NOT an organizational merger. Flag any sentence that confuses a player
nickname with an organization name, or that invents organizational relationships (mergers,
partnerships, acquisitions) not stated in the SOURCE.

Copy each listed sentence EXACTLY as it appears in the ARTICLE (verbatim, same punctuation).
Return ONLY JSON: {"unsupported": ["sentence 1", "sentence 2"]}. Empty list if everything is supported.

SOURCE:
${sourceText}

ARTICLE:
${articleText}
`;
    const response: string = await ai.generateContent(prompt);
    const json = (response || '').match(/\{[\s\S]*\}/);
    if (!json) throw new Error('reviewer returned no JSON');
    const parsed = JSON.parse(json[0]);
    if (!Array.isArray(parsed.unsupported)) throw new Error('reviewer JSON has no "unsupported" list');
    return parsed.unsupported.filter((s: any) => typeof s === 'string' && s.trim().length > 0).map((s: string) => s.trim());
}

/**
 * Second pass over the first reviewer's flags. The single-shot "list every unsupported
 * sentence" prompt over-flags faithful articles (it blocked a verbatim-faithful championship
 * recap at 16/24). Re-judging each flagged sentence individually, with the source in focus,
 * reverses most of the noisy first-pass flags while keeping genuine fabrications. On any
 * failure it returns the original flags unchanged (fail-closed: keep blocking).
 */
async function confirmFlags(flagged: string[], sourceText: string): Promise<string[]> {
    if (flagged.length === 0) return flagged;
    try {
        const ai: any = Application.resolveProvider(AIContentService);
        const numbered = flagged.map((sentence, i) => `${i + 1}. ${sentence}`).join('\n');
        const prompt = `
You are a strict fact-checker for an eSports news site. For each numbered SENTENCE, decide
whether its concrete factual claims (names, which team a player belongs to, roles, results,
scores, placements, dates, prizes, quotes, specific plays/events) are STATED or DIRECTLY
IMPLIED by the SOURCE. A translation or paraphrase of the SOURCE counts as supported. A
sentence of pure opinion, analysis or a rhetorical question (asserting no concrete fact) also
counts as supported. Judge each sentence on its own against the SOURCE.

ENTITY DISAMBIGUATION: Player nicknames often match org names (e.g. "Sharks" the player vs
Sharks Esports the org). If a sentence confuses a player for an organization (turning a player
signing into a corporate merger), mark it as UNSUPPORTED.

Return ONLY JSON: {"unsupported": [<the numbers of the sentences the SOURCE does NOT support>]}.
Empty list if the SOURCE supports all of them.

SOURCE:
${sourceText}

SENTENCES:
${numbered}
`;
        const response: string = await ai.generateContent(prompt);
        const json = (response || '').match(/\{[\s\S]*\}/);
        if (!json) return flagged;
        const parsed = JSON.parse(json[0]);
        if (!Array.isArray(parsed.unsupported)) return flagged;
        const keep = new Set(
            parsed.unsupported.map((x: any) => Number(x)).filter((x: number) => Number.isInteger(x)),
        );
        return flagged.filter((_, i) => keep.has(i + 1));
    } catch {
        return flagged;
    }
}

const QUOTES: Record<string, string> = { '“': '"', '”': '"', '„': '"', '‘': "'", '’': "'" };

/** Visible text of `html` (tags skipped, entities decoded, whitespace collapsed, quotes unified)
 *  with, for every text char, the [start, end) range it came from in the HTML. */
function textMap(html: string): { text: string; from: number[]; to: number[] } {
    let text = '';
    const from: number[] = [], to: number[] = [];
    const push = (ch: string, a: number, b: number) => {
        if (/\s/.test(ch)) {
            if (text.endsWith(' ') || text.length === 0) return;
            ch = ' ';
        }
        text += QUOTES[ch] || ch; from.push(a); to.push(b);
    };
    for (let i = 0; i < html.length;) {
        if (html[i] === '<') {
            const close = html.indexOf('>', i);
            const end = close < 0 ? html.length : close + 1;
            push(' ', i, end);
            i = end;
        } else if (html[i] === '&') {
            const m = html.slice(i).match(/^&(nbsp|amp|quot|#39|lt|gt);/);
            if (m) { push(ENTITIES[m[0]], i, i + m[0].length); i += m[0].length; }
            else { push('&', i, i + 1); i++; }
        } else { push(html[i], i, i + 1); i++; }
    }
    return { text, from, to };
}

const unify = (s: string) => s.replace(/\s+/g, ' ').replace(/[“”„‘’]/g, c => QUOTES[c]).trim();

/** Removes the visible text of `sentence` from the HTML, keeping every tag in the removed
 *  range so markup stays balanced (inline formatting / list items are fine). */
function removeSentence(html: string, sentence: string): string | null {
    const { text, from, to } = textMap(html);
    const target = unify(sentence);
    const i = text.indexOf(target);
    if (i < 0 || !target) return null;
    const start = from[i], end = to[i + target.length - 1];
    const keptTags = (html.slice(start, end).match(/<[^>]+>/g) || []).join('');
    return html.slice(0, start) + keptTags + html.slice(end);
}

// Drop elements left with no text after removals (repeat for nesting, e.g. <li><strong></strong></li>).
function cleanupEmpty(html: string): string {
    let prev = '';
    while (prev !== html) {
        prev = html;
        html = html.replace(/<(strong|em|b|i|a|span|p|li|blockquote|ul|ol)\b[^>]*>(\s|&nbsp;)*<\/\1>/g, '');
    }
    return html.replace(/<p>\s+/g, '<p>').replace(/\s+<\/p>/g, '</p>');
}

export async function checkAgainstSource(params: {
    title: string;
    content: string;
    source: string;
}): Promise<SourceCheckResult> {
    const { title, source } = params;
    let content = params.content;
    const sourceText = toText(source).substring(0, 15000);
    const sourceNorm = normalize(sourceText);
    const notes: string[] = [];
    const removed: string[] = [];
    let flagged = false;

    if (sourceText.length < 200) {
        logger.log(`[fact-check] source text too short (${sourceText.length} chars), skipping verification`);
        return { content, flagged: false, notes: undefined, removed };
    }

    const titleMissing = unsupportedNumbers(normalize(title), sourceNorm);
    if (titleMissing.length) {
        flagged = true;
        notes.push(`title has numbers not in source: ${titleMissing.join(', ')}`);
    }

    // Layer 1 — deterministic numbers
    const toRemove = new Set<string>();
    for (const sentence of splitSentences(toText(content))) {
        const missing = unsupportedNumbers(normalize(sentence), sourceNorm);
        if (missing.length) toRemove.add(sentence);
    }

    // Layer 1.5 — deterministic entity comparison
    const articleText = toText(content);
    const novelEntities = unsupportedEntities(articleText, sourceText);
    if (novelEntities.length > 0) {
        logger.log(`[fact-check] novel entities not in source: ${novelEntities.join(', ')}`);
        if (novelEntities.length >= 3) {
            flagged = true;
            notes.push(`${novelEntities.length} entities in article not found in source: ${novelEntities.slice(0, 5).join(', ')}`);
        } else {
            for (const entity of novelEntities) {
                for (const sentence of splitSentences(articleText)) {
                    if (sentence.toLowerCase().includes(entity)) toRemove.add(sentence);
                }
            }
            notes.push(`novel entities flagged for removal: ${novelEntities.join(', ')}`);
        }
    }

    // Layer 2 — AI reviewer (fails closed: an unverified article is not published)
    try {
        const visible = textMap(content).text;
        // Confirm the first reviewer's flags one by one before acting on them: the
        // list-everything pass over-flags faithful articles (blocked a verbatim-faithful
        // recap at 16/24). confirmFlags fails closed, keeping the originals on error.
        const confirmed = await confirmFlags(await askReviewer(articleText, sourceText), sourceText);
        for (const s of confirmed) {
            if (visible.includes(unify(s))) toRemove.add(s);
            else notes.push(`reviewer flagged a sentence not found verbatim: "${s.substring(0, 80)}"`);
        }
    } catch (err: any) {
        flagged = true;
        notes.push(`AI reviewer failed: ${err?.message || err}`);
    }

    // A reviewer that rejects most of the article is unreliable (or the article is): keep it
    // intact for a human instead of shredding it, and don't publish.
    const totalSentences = splitSentences(toText(content)).length || 1;
    if (toRemove.size / totalSentences > 0.5) {
        return {
            content: params.content,
            flagged: true,
            notes: [`${toRemove.size}/${totalSentences} sentences unsupported by the source — sent to manual review`, ...notes].join(' | '),
            removed: [],
        };
    }

    for (const sentence of Array.from(toRemove)) {
        const next = removeSentence(content, sentence);
        if (next === null) {
            flagged = true;
            notes.push(`unsupported sentence could not be removed safely: "${sentence.substring(0, 80)}"`);
        } else {
            content = next;
            removed.push(sentence);
        }
    }

    // Unresolvable reviewer flags (not found verbatim) also block auto-publishing.
    if (notes.some(n => n.startsWith('reviewer flagged'))) flagged = true;

    content = cleanupEmpty(content);
    if (toText(content).length < 400) {
        flagged = true;
        notes.push('too little verified text left after removing unsupported sentences');
    }

    if (removed.length) logger.log(`removed ${removed.length} unsupported sentence(s)`);
    return { content, flagged, notes: notes.join(' | ') || undefined, removed };
}
