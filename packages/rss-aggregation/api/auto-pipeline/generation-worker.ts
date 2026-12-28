import { Logger, Config, Application } from "@cmmv/core";
import { Repository } from "@cmmv/repository";
import { PIPELINE_STATE, GeneratedContent, computePriority } from "./pipeline-constants";
import { sanitizeArticleContent } from "./content-sanitizer";
import { checkRankingFacts } from "./ranking-fact-check";
import { checkAgainstSource } from "./source-fact-check";

//@ts-ignore
import { AIContentService } from "@cmmv/ai-content";
//@ts-ignore
import { PromptsServiceTools } from "@cmmv/blog/prompts/prompts.service";
//@ts-ignore
import { PostsPublicService } from "@cmmv/blog/posts/posts.service";
import { notifyDiscord, DISCORD_COLOR } from "@cmmv/blog/utils/discord.utils";

/**
 * Worker responsible for generating AI content from classified feed items.
 * Single pass grounded in the source article (the old "continuation" pass invented facts).
 */
export class GenerationWorker {
    private static readonly logger = new Logger("GenerationWorker");
    private static isRunning = false;
    private static activeAIJobs = 0;

    async run(): Promise<void> {
        if (GenerationWorker.isRunning) {
            GenerationWorker.logger.log("[pipeline] generateWorker already running, skipping");
            return;
        }

        GenerationWorker.isRunning = true;

        try {
            const FeedRawEntity = Repository.getEntity("FeedRawEntity");
            const maxConcurrent = Config.get<number>("blog.autoPipelineMaxConcurrentAI", 2);
            const maxPerCycle = Config.get<number>("blog.autoPipelineMaxPostsPerCycle", 3);
            const maxAttempts = Config.get<number>("blog.autoPipelineMaxAttempts", 3);
            const promptId = Config.get<string>("blog.autoPipelinePromptId", "");

            GenerationWorker.logger.log("[pipeline] generateWorker: Starting generation cycle");

            // The posting worker publishes at most blog.autoPipelineMaxPostsPerDay; don't spend
            // AI generating articles beyond what is already queued for that.
            const maxPerDay = Config.get<number>("blog.autoPipelineMaxPostsPerDay", 3);
            const ready = await Repository.findAll(FeedRawEntity, {
                pipelineState: PIPELINE_STATE.GENERATED,
                limit: 1
            });
            if ((ready?.count || 0) >= maxPerDay) {
                GenerationWorker.logger.log(`[pipeline] generateWorker: ${ready?.count} items already generated (daily limit ${maxPerDay}), skipping`);
                return;
            }

            // Prefer KEYWORD_DONE items; fall back to CLASSIFIED if keyword engine hasn't run yet
            let classifiedItems = await Repository.findAll(FeedRawEntity, {
                pipelineState: PIPELINE_STATE.KEYWORD_DONE,
                rejected: false,
                limit: Math.max(maxPerCycle * 20, 60),
                sortBy: "relevance",
                sort: "DESC"
            });

            if (!classifiedItems || classifiedItems.data.length === 0) {
                classifiedItems = await Repository.findAll(FeedRawEntity, {
                    pipelineState: PIPELINE_STATE.CLASSIFIED,
                    rejected: false,
                    limit: Math.max(maxPerCycle * 20, 60),
                    sortBy: "relevance",
                    sort: "DESC"
                });
            }

            if (!classifiedItems || classifiedItems.data.length === 0) {
                GenerationWorker.logger.log("[pipeline] generateWorker: No items to generate");
                return;
            }

            // Priority queue: generate the highest-priority items first so a championship win or
            // roster move from today isn't buried behind a ~440-deep keyword_done backlog drained
            // at a few per day. Event type + freshness drive the order; relevance and recency break
            // near-ties. truePubDate is mostly null -> freshnessScore falls back to pubDate.
            if (classifiedItems?.data?.length) {
                const ts = (x: any) => new Date(x.truePubDate || x.pubDate || x.createdAt || 0).getTime();
                classifiedItems.data.sort((a: any, b: any) =>
                    (computePriority(b) - computePriority(a)) ||
                    (b.relevance - a.relevance) ||
                    (ts(b) - ts(a)));
                classifiedItems.data = classifiedItems.data.slice(0, maxPerCycle);
            }

            GenerationWorker.logger.log(`[pipeline] generateWorker: Processing ${classifiedItems.data.length} items`);

            for (const raw of classifiedItems.data) {
                if (GenerationWorker.activeAIJobs >= maxConcurrent) {
                    GenerationWorker.logger.log(`[pipeline] generateWorker: Rate limit reached (${maxConcurrent} concurrent), stopping`);
                    break;
                }

                const fromState = raw.pipelineState === PIPELINE_STATE.KEYWORD_DONE
                    ? PIPELINE_STATE.KEYWORD_DONE
                    : PIPELINE_STATE.CLASSIFIED;

                try {
                    const locked = await this.transitionState(
                        raw.id,
                        fromState,
                        PIPELINE_STATE.GENERATING,
                        { aiAttempts: raw.aiAttempts || 0 }
                    );

                    if (!locked) continue;

                    GenerationWorker.activeAIJobs++;

                    try {
                        const result = await this.generateContentForRaw(raw, promptId);

                        if (result) {
                            // Verify against the full source before anything else sees the text.
                            const sourceCheck = await checkAgainstSource({
                                title: result.title || '',
                                content: result.content || '',
                                source: raw.content || '',
                            }).catch((err) => ({
                                content: result.content,
                                flagged: true,
                                notes: `source fact-check crashed: ${err}`,
                                removed: [] as string[],
                            }));
                            result.content = sourceCheck.content;
                            for (const sentence of sourceCheck.removed) {
                                this.pipelineLog(raw.id, `removed unsupported sentence: "${sentence.substring(0, 120)}"`);
                            }

                            // Deterministic hygiene: drop source self-promo and raw-keyword
                            // filler the model may have left in, so stored content (and the
                            // distribution channels that read it) is clean, not just the page.
                            result.content = sanitizeArticleContent(result.content || '', raw.seoMainKeyword);

                            const rankingCheck = await checkRankingFacts({
                                title: result.title || '',
                                content: result.content || '',
                                category: raw.category || '',
                            }).catch((err) => {
                                this.pipelineLog(raw.id, `ranking fact-check crashed (non-fatal, publishing normally): ${err}`);
                                return { flagged: false } as const;
                            });

                            const factCheck = {
                                flagged: sourceCheck.flagged || rankingCheck.flagged || !!result.expandedFromStub,
                                notes: [
                                    sourceCheck.notes,
                                    'notes' in rankingCheck ? rankingCheck.notes : undefined,
                                    result.expandedFromStub ? 'expanded from very short source (<80 words) — AI-added context needs review' : undefined,
                                ].filter(Boolean).join(' | ') || undefined,
                            };

                            const updatePayload: Record<string, any> = {
                                pipelineState: factCheck.flagged ? PIPELINE_STATE.NEEDS_REVIEW : PIPELINE_STATE.GENERATED,
                                title: result.title,
                                content: result.content,
                                suggestedTags: result.tags || [],
                                suggestedCategories: result.categories || [],
                                factCheckFlag: factCheck.flagged,
                                factCheckNotes: factCheck.notes || null,
                            };

                            if (result.metaTitle) updatePayload.seoMetaTitle = result.metaTitle;
                            if (result.metaDescription) updatePayload.seoMetaDescription = result.metaDescription;
                            if (result.slug) updatePayload.seoSlug = result.slug;

                            await Repository.updateOne(
                                FeedRawEntity,
                                Repository.queryBuilder({ id: raw.id }),
                                updatePayload
                            );

                            if (factCheck.flagged) {
                                this.pipelineLog(raw.id, `FLAGGED for review — fact-check: ${factCheck.notes}`);
                                void notifyDiscord('proplay', {
                                    title: `⚠️ Matéria barrada na checagem de fatos`,
                                    description: result.title || raw.title || raw.id,
                                    color: DISCORD_COLOR.WARN,
                                    url: raw.link || undefined,
                                    fields: [
                                        { name: 'Motivo', value: factCheck.notes || 'sem detalhes' },
                                        { name: 'Frases removidas', value: String(sourceCheck.removed.length), inline: true },
                                        { name: 'Estado', value: 'needs_review (não publicada)', inline: true },
                                    ],
                                });
                            } else {
                                this.pipelineLog(raw.id, `generated: title="${result.title?.substring(0, 50)}..."`);
                            }
                        } else {
                            await this.handleFailure(raw.id, PIPELINE_STATE.GENERATING, "AI returned no content", maxAttempts);
                        }
                    } finally {
                        GenerationWorker.activeAIJobs--;
                    }
                } catch (error) {
                    GenerationWorker.activeAIJobs = Math.max(0, GenerationWorker.activeAIJobs - 1);
                    await this.handleFailure(
                        raw.id,
                        PIPELINE_STATE.GENERATING,
                        error instanceof Error ? error.message : String(error),
                        maxAttempts
                    );
                }
            }

            GenerationWorker.logger.log("[pipeline] generateWorker: Generation cycle complete");
        } catch (error) {
            GenerationWorker.logger.error(
                `[pipeline] generateWorker: Unexpected error: ${error instanceof Error ? error.message : String(error)}`
            );
        } finally {
            GenerationWorker.isRunning = false;
        }
    }

    /**
     * Generate AI content for a raw feed item (2-pass: generate + continue).
     */
    private async generateContentForRaw(
        raw: any,
        promptId: string,
    ): Promise<GeneratedContent | null> {
        const promptService: any = Application.resolveProvider(PromptsServiceTools);
        const aiContentService: any = Application.resolveProvider(AIContentService);
        const language = Config.get("blog.language");
        const maxAttempts = Config.get<number>("blog.autoPipelineMaxAttempts", 3);

        // The source used to be cut at 2,000 chars (for Groq's TPM limit), so the model wrote
        // without most of the article and filled the gaps itself — e.g. scores listed after the
        // stats tables never reached it. DeepSeek (the working provider) takes far more context.
        const MAX_CONTENT_CHARS = 12000;
        const contentToProcess = {
            title: raw.title,
            content: raw.content
                ? raw.content.length > MAX_CONTENT_CHARS
                    ? raw.content.substring(0, MAX_CONTENT_CHARS) + '...[truncated]'
                    : raw.content
                : '',
            category: raw.category,
        };

        // ── Detect short sources ──
        const sourceWordCount = (contentToProcess.content || '').split(/\s+/).filter(Boolean).length;
        const isVeryShortSource = sourceWordCount < 80;
        const isShortSource = !isVeryShortSource && sourceWordCount < 500;

        // ── Inject keyword context if available ──
        const keywordContext = raw.seoMainKeyword
            ? `\n            TARGET SEO KEYWORD: "${raw.seoMainKeyword}"
            KEYWORD VARIATIONS: ${(raw.seoKeywordVariations || []).join(', ')}
            SEO SCORE: ${raw.seoScore ?? 50}/100 (lower = easier to rank — this is a ${(raw.seoScore ?? 50) < 40 ? 'high-opportunity, low-competition' : 'competitive'} keyword)

            IMPORTANT: Build this article around the target keyword above. Use its meaning/topic naturally in the title, first paragraph, and subheadings.
            The metaTitle MUST include the same topic as: "${raw.seoMainKeyword}", but NEVER copy that lowercase keyword string verbatim —
            rewrite it as a properly capitalized, punctuated phrase.`
            : '';

        // ── Pass 1: Generate initial content ──
        const prompt = `
            You are a content generator for a news aggregation platform that uses the TipTap editor.

            Please transform the following content by:
            1. Translating it to ${language}
            ${keywordContext}
            ${await promptService.getDefaultPrompt(promptId)}

            End with a short, natural closing line. Avoid cliché openers like "In conclusion," or "To summarize,".

            - ONLY use images that exist in the original post - DO NOT create or generate new images that don't exist

            FACTUAL ACCURACY (critical for an eSports news site):
            - NEVER invent or alter match scores, tournament standings/rankings, placements, prize amounts, dates, or player/team
              attributions. Every factual claim (who won, what position a team holds, what the score was) must come directly from
              the source content below — do not extrapolate, guess, or "fill in" numbers that aren't stated.
            - Which team a player/coach plays for, their role, nationality or past results: ONLY as stated in the source. Do not
              use your own memory — rosters change constantly and your knowledge may be outdated. If the source doesn't say, don't say it.
            - Do not describe specific plays, clutches, quotes or performances that the source doesn't describe.
            - If the source content is ambiguous or incomplete about a specific stat, omit that detail rather than inventing one.
            - ENTITY DISAMBIGUATION (critical): Player nicknames / in-game names (IGNs) often match organization names
              (e.g. a player named "Sharks" is NOT the org Sharks Esports; "Cloud9" the player is NOT Cloud9 the team).
              When the source mentions a name that could be a player nickname OR an organization, READ THE FULL CONTEXT
              to determine which one it is. A "signing", "joining", "added to roster" refers to a PLAYER, not a merger
              between organizations. NEVER turn a player transfer into an organizational merger, partnership, or acquisition.
              If the source says "Team X signs Sharks" — that means Team X signed a player nicknamed Sharks, NOT that
              Team X merged with Sharks Esports. When in doubt, keep the source's exact framing.
            - Analysis, context, and opinion may be added, but never disguised as a new fact (result, ranking, score) not present
              in the source.
            - Length follows the source: a short source makes a short article. Never pad with filler or repeated points.${isVeryShortSource ? `

            VERY SHORT SOURCE MODE (< 80 words): This source is extremely short — likely just a headline and summary.
            Translate it, then EXPAND to 3-5 paragraphs (150-300 words) by:
            1. Explaining what this news means and why it matters to esports/gaming fans.
            2. Adding relevant context that is COMMONLY KNOWN and verifiable (e.g. what the platform/company is, recent related events).
            3. Discussing potential impact or what readers should expect next.
            Do NOT invent specific facts, stats, quotes, dates, or names not in the source. Clearly frame added context
            as background ("vale lembrar que...", "essa mudança acontece em um momento em que..."), not as new reporting.
            The result must feel like a complete, informative short article — not a 2-line stub.` : isShortSource ? `

            SHORT SOURCE MODE (< 500 words): This source is short. Your job is TRANSLATION ONLY — do NOT add
            analysis, context, background, opinion, or any information not present in the source. Translate faithfully,
            restructure for readability if needed, but add ZERO new facts or commentary. Every sentence in your output
            must map to something in the source.` : ''}

            CONTENT HYGIENE — STRIP SOURCE SELF-PROMOTION (critical):
            - This is a rewrite published by ProPlay News, NOT the original outlet. Remove every call to follow,
              subscribe to, watch or visit the source or any third party: "siga o/a ... nas redes sociais",
              "follow us on", newsletter / Discord / Telegram / WhatsApp invites, "Fonte:", "Source:", author or
              outlet sign-offs, and plugs for other brands, sites or channels (a source's own social handles,
              YouTube / TikTok / Spotify / Twitch channels, "produções da ..."). The reader must NEVER be told to
              follow or consume the original source — ProPlay News must not promote a competitor inside its own article.
            - You MAY keep a factual attribution only if the default prompt requires one, but as a plain neutral
              mention — never as a "follow them" call to action.

            KEYWORD IN BODY (critical):
            - Do NOT output the raw SEO keyword string (the lowercase internal metadata, e.g. "liquid g2 game changers
              championship 2026") anywhere in the body text, headings or closing line. It is targeting metadata, not
              reader-facing copy. Express the topic as natural, properly capitalized and punctuated prose instead.

            Here is the content to transform:

            Title: ${contentToProcess.title}

            Category: ${contentToProcess.category || 'General'}

            Content: ${contentToProcess.content}

            Return the transformed content in JSON format with the following fields:
            {
              "title": "translated and rewritten title",
              "content": "HTML-formatted content with proper tags",
              "suggestedTags": ["tag1", "tag2", "tag3", "tag4", "tag5"],
              "suggestedCategories": ["categoryName1", "categoryName2"],
              "metaTitle": "SEO title with primary long-tail keyword, max 60 characters, no brand suffix",
              "metaDescription": "Compelling meta description with primary keyword, 120-155 characters, includes a call-to-action or key insight",
              "slug": "url-friendly-slug-with-primary-keyword-in-kebab-case-max-60-chars"
            }

            TITLE RULES (applies to "title" and "metaTitle"):
            - Write a proper news headline: correct capitalization (title case or sentence case per ${language} convention), full punctuation, no trailing ellipsis.
            - NEVER output the raw SEO keyword string as-is — it is lowercase internal metadata, not headline copy.
            - Never truncate mid-word; keep it a complete, readable sentence/phrase.
            - Example GOOD: "CS2: Nova Atualização de Abril Traz Mudanças no Mirage". Example BAD: "cs2 atualização abril 2026 mirage".

            SEO RULES for metaTitle, metaDescription, and slug:
            - metaTitle: Include the primary long-tail keyword's topic near the start, properly capitalized and punctuated. Max 60 chars. No brand suffix. Be specific (e.g., "CS2 April 2026 Update: Mirage Changes and Recoil Fix" not "cs2 update").
            - metaDescription: 120-155 chars. Include primary keyword naturally. End with a benefit or call-to-action ("Learn what changed", "See the full patch notes", "Find out who moved").
            - slug: lowercase, hyphens only, primary keyword first, max 60 chars, no stopwords (the, a, an, in, of, for). Example: "cs2-april-2026-update-mirage-changes" not "the-latest-cs2-update-from-valve".`;

        this.pipelineLog(raw.id, `generating (attempt ${(raw.aiAttempts || 0) + 1}/${maxAttempts})`);
        const generatedText = await aiContentService.generateContent(prompt);

        if (!generatedText) throw new Error('No content generated by AI (pass 1)');

        const sanitizedResponse = generatedText
            .replace(/\r\n/g, '\n')
            .replace(/[\x00-\x08\x0b\x0c\x0e-\x1f\x7f]/g, '');
        const jsonMatch = sanitizedResponse.match(/\{[\s\S]*\}/);
        const jsonContent = jsonMatch
            ? jsonMatch[0].replace(/\n/g, ' ').replace(/\r/g, ' ').replace(/\t/g, ' ')
            : null;

        if (!jsonContent) throw new Error('No JSON content found in AI response (pass 1)');

        const parsedContent = JSON.parse(jsonContent);

        if (parsedContent.title && parsedContent.title.length > 100) {
            const cut = parsedContent.title.substring(0, 97);
            const lastSpace = cut.lastIndexOf(' ');
            parsedContent.title = (lastSpace > 60 ? cut.substring(0, lastSpace) : cut) + '...';
        }

        // No "continuation" pass: it asked the model to write at least as much again from the
        // generated text alone (no source), so it padded with invented facts — e.g. insani
        // (MIBR) described as a FURIA player with made-up clutches. Pass 1 is grounded in the
        // source; a shorter faithful article beats a long fabricated one (and padding is what
        // Google's Aug-2026 spam update penalized).

        // Rewrite "Leia também: <título>" style cross-references into internal links when a
        // matching local post exists, and strip the link (keep the text) when it doesn't — the
        // source article's original HTML can carry a live outbound link to the competitor site
        // that scraped/wrote it, which the generation prompt is instructed to preserve as a real
        // <a> tag otherwise.
        try {
            const postsPublicService: any = Application.resolveProvider(PostsPublicService);
            parsedContent.content = await postsPublicService.resolveInternalCrossReferences(parsedContent.content);
        } catch (crossRefError) {
            this.pipelineLog(raw.id, `cross-reference resolution failed (non-fatal): ${crossRefError}`);
        }

        // Validate and trim SEO fields
        const metaTitle = typeof parsedContent.metaTitle === 'string'
            ? parsedContent.metaTitle.trim().substring(0, 60)
            : undefined;

        const metaDescription = typeof parsedContent.metaDescription === 'string'
            ? parsedContent.metaDescription.trim().substring(0, 155)
            : undefined;

        const slug = typeof parsedContent.slug === 'string'
            ? parsedContent.slug.trim().toLowerCase().replace(/[^a-z0-9-]/g, '-').replace(/-+/g, '-').substring(0, 60)
            : undefined;

        return {
            title: parsedContent.title,
            content: parsedContent.content,
            tags: parsedContent.suggestedTags || [],
            categories: parsedContent.suggestedCategories || [],
            metaTitle,
            metaDescription,
            slug,
            expandedFromStub: isVeryShortSource,
        };
    }

    // ─── Helpers ──────────────────────────────────────────────

    private pipelineLog(rawId: string, message: string) {
        GenerationWorker.logger.log(`[pipeline][${rawId}] ${message}`);
    }

    private pipelineError(rawId: string, message: string) {
        GenerationWorker.logger.error(`[pipeline][${rawId}] ${message}`);
    }

    private async transitionState(
        rawId: string,
        fromState: string,
        toState: string,
        extraData?: Record<string, any>,
    ): Promise<boolean> {
        const FeedRawEntity = Repository.getEntity("FeedRawEntity");
        const raw = await Repository.findOne(FeedRawEntity, { id: rawId, pipelineState: fromState });

        if (!raw) {
            this.pipelineError(rawId, `State transition failed: expected '${fromState}' but item not found in that state`);
            return false;
        }

        await Repository.updateOne(
            FeedRawEntity,
            Repository.queryBuilder({ id: rawId }),
            { pipelineState: toState, ...extraData }
        );

        this.pipelineLog(rawId, `${fromState} → ${toState}`);
        return true;
    }

    private async handleFailure(rawId: string, currentState: string, error: string, maxAttempts: number): Promise<void> {
        const FeedRawEntity = Repository.getEntity("FeedRawEntity");
        const raw = await Repository.findOne(FeedRawEntity, { id: rawId });
        if (!raw) return;

        const attempts = (raw.aiAttempts || 0) + 1;

        if (attempts >= maxAttempts) {
            await this.transitionState(rawId, currentState, PIPELINE_STATE.FAILED, { aiAttempts: attempts });
            this.pipelineError(rawId, `Max attempts (${maxAttempts}) reached. Marked as failed. Error: ${error}`);
        } else {
            // Retry to KEYWORD_DONE if keywords were already generated, otherwise CLASSIFIED
            const retryState = raw.seoMainKeyword ? PIPELINE_STATE.KEYWORD_DONE : PIPELINE_STATE.CLASSIFIED;
            await Repository.updateOne(
                FeedRawEntity,
                Repository.queryBuilder({ id: rawId }),
                { pipelineState: retryState, aiAttempts: attempts }
            );
            this.pipelineLog(rawId, `Attempt ${attempts}/${maxAttempts} failed, reset to '${retryState}' for retry. Error: ${error}`);
        }
    }
}
