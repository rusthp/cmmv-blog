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
                                flagged: sourceCheck.flagged || rankingCheck.flagged,
                                notes: [
                                    sourceCheck.notes,
                                    'notes' in rankingCheck ? rankingCheck.notes : undefined,
                                    result.expandedFromStub ? 'expanded from short source (<80 words)' : undefined,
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
            You are a senior eSports journalist writing for ProPlay News. Your job is to produce
            data-driven, factual articles that read like professional sports journalism — never
            generic filler. Every article must answer WHO, WHAT, WHEN, WHERE, WHY, HOW with
            concrete data from the source.

            LANGUAGE: Translate/write in ${language}.
            ${keywordContext}
            ${await promptService.getDefaultPrompt(promptId)}

            JOURNALISTIC STRUCTURE (inverted pyramid):
            1. LEDE (first paragraph): The most important fact — with the actual number, name, or result.
               BAD: "KSCERATO se consolidou como um dos melhores jogadores em clutches."
               GOOD: "KSCERATO venceu 87 clutches em 2026, liderando o ranking mundial à frente de donk (79) e ropz (74)."
            2. DATA BODY: Present ALL numbers, stats, rankings, scores, and comparisons from the source.
               Every stat in the source MUST appear in the article. Use specific numbers, not vague words
               like "impressionante", "excepcional", "se destaca". If the source says "115 clutches",
               write "115 clutches" — never "muitos clutches" or "um número expressivo de clutches".
            3. CONTEXT: Brief factual context ONLY from the source (team, tournament, time period).
            4. CLOSING: One sentence with what comes next or why it matters. No questions to the reader.

            FORBIDDEN PATTERNS (these make the article look like AI slop):
            - Vague adjectives without data: "desempenho excepcional", "impressionante", "se destaca",
              "reforça sua reputação", "alto nível técnico", "uma das mais temidas"
            - Explaining obvious concepts to the reader: "clutches são situações onde...",
              "opening kills são as primeiras abates de cada round..."
            - Rhetorical questions: "E você, já esperava?", "O que você acha?", "Será que..."
            - Filler sentences that add zero information: "Essa estatística reforça sua reputação",
              "Com esse desempenho, a equipe se mantém como uma das mais temidas"
            - Generic conclusions: "O futuro promete", "Resta aguardar", "O cenário está cada vez mais competitivo"
            - Repeating the same fact in different words across paragraphs
            - Sentences without a single number, name, date, or verifiable fact (unless transition)

            REQUIRED: Every paragraph must contain at least one specific fact (number, name, date,
            result, or direct quote) from the source. If a paragraph has no data, delete it.

            FACTUAL ACCURACY (critical):
            - Every claim must come directly from the source. Do NOT use your training knowledge for
              rosters, results, stats, or rankings — these change constantly.
            - If the source says a stat, include the EXACT number. Never round, approximate, or omit it.
            - ENTITY DISAMBIGUATION: "Sharks" the player ≠ Sharks Esports the org. "Team X signs Sharks"
              = player transfer, NOT organizational merger. Read full context.
            - If the source is ambiguous about a fact, omit it rather than guessing.
            - Analysis is allowed but must be clearly framed as analysis, never as a new fact.${isVeryShortSource ? `

            VERY SHORT SOURCE (< 80 words): The source is minimal — likely a headline + brief stat.
            Write 2-3 SHORT paragraphs (100-200 words max) that:
            1. State the core fact from the headline with any numbers present.
            2. Add ONE paragraph of factual context from the source only.
            3. Close with what this means going forward (one sentence).
            Do NOT pad with generic explanations of game mechanics or vague praise.
            A short, factual article is ALWAYS better than a long, empty one.` : isShortSource ? `

            SHORT SOURCE (< 500 words): TRANSLATION ONLY — do NOT add analysis, context, background,
            or any information not present in the source. Translate faithfully, restructure for
            readability, but add ZERO new content. Every sentence must map to something in the source.` : ''}

            CONTENT HYGIENE:
            - Strip all source self-promotion: "siga", "follow us", newsletters, Discord/Telegram invites,
              "Fonte:", author sign-offs, plugs for other sites/channels. ProPlay News must not promote competitors.
            - Do NOT output the raw SEO keyword string in body text — express the topic naturally.
            - ONLY use images from the original post — do not invent image URLs.

            SOURCE CONTENT:

            Title: ${contentToProcess.title}
            Category: ${contentToProcess.category || 'General'}
            Content: ${contentToProcess.content}

            Return JSON:
            {
              "title": "translated headline — must contain the key number/fact from the source",
              "content": "HTML with <h2>, <p>, <ul>/<li>. Every paragraph has data. No filler.",
              "suggestedTags": ["tag1", "tag2", "tag3", "tag4", "tag5"],
              "suggestedCategories": ["category1", "category2"],
              "metaTitle": "SEO title, max 60 chars, keyword near start, no brand suffix",
              "metaDescription": "120-155 chars, includes key stat, ends with benefit/CTA",
              "slug": "kebab-case-max-60-chars-keyword-first-no-stopwords"
            }

            TITLE RULES:
            - Include the key number or result: "KSCERATO lidera clutches em 2026 com 115 vitórias" not "KSCERATO se destaca em clutches"
            - Proper capitalization per ${language} convention. No trailing ellipsis.
            - Never output the raw SEO keyword string as the title.
            - Match score titles: vary the verb (vence, derrota, bate, supera, vira sobre, cai diante de).

            SEO RULES:
            - metaTitle: Key stat/fact near the start. Max 60 chars. Specific, not generic.
            - metaDescription: 120-155 chars. Include the main number. End with benefit/CTA.
            - slug: lowercase, hyphens, keyword first, max 60 chars, no stopwords.`;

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
