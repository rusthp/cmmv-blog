import { Logger, Config, Application } from "@cmmv/core";
import { Repository } from "@cmmv/repository";
import { PIPELINE_STATE, computePriority } from "./pipeline-constants";
import { ImagePipelineWorker } from "./image-pipeline";
import { proxyManager } from '../proxy/proxy-manager';

/**
 * Worker responsible for creating blog posts from generated feed items.
 * Handles: category resolution, tag sanitization, slug generation,
 * adaptive scheduling, excerpt building, and post creation.
 */
export class PostingWorker {
    private static readonly logger = new Logger("PostingWorker");
    private static isRunning = false;
    /** Titles currently in-flight across all concurrent invocations (normalized). */
    private static readonly processingTitles = new Set<string>();
    /** Image CDNs that block this server behind a Cloudflare challenge (which also defeats
     *  the wsrv.nl proxy), so the source photo must be borrowed from a sibling feed. */
    private static readonly BLOCKED_IMAGE_HOSTS = ["hltv.org", "img-cdn.hltv.org"];
    private static lastSitemapPing = 0;

    constructor(private readonly imagePipeline: ImagePipelineWorker) {}

    async run(): Promise<void> {
        if (PostingWorker.isRunning) {
            PostingWorker.logger.log("[pipeline] postWorker already running, skipping");
            return;
        }

        PostingWorker.isRunning = true;

        try {
            const FeedRawEntity = Repository.getEntity("FeedRawEntity");
            const PostsEntity = Repository.getEntity("PostsEntity");
            const MetaEntity = Repository.getEntity("MetaEntity");
            const CategoriesEntity = Repository.getEntity("CategoriesEntity");
            const maxPerCycle = Config.get<number>("blog.autoPipelineMaxPostsPerCycle", 3);
            const maxAttempts = Config.get<number>("blog.autoPipelineMaxAttempts", 3);
            const siteName = Config.get<string>("blog.autoPipelineSiteName", "CMMV");

            PostingWorker.logger.log("[pipeline] postWorker: Starting posting cycle");

            const remainingToday = await PostingWorker.remainingPostsToday();
            if (remainingToday <= 0) {
                PostingWorker.logger.log("[pipeline] postWorker: Daily post limit reached, skipping");
                return;
            }

            const generatedItems = await Repository.findAll(FeedRawEntity, {
                pipelineState: PIPELINE_STATE.GENERATED,
                limit: Math.max(maxPerCycle * 20, 60),
                sortBy: "relevance",
                sort: "DESC"
            }, ['channel'] as any);

            if (!generatedItems || generatedItems.data.length === 0) {
                PostingWorker.logger.log("[pipeline] postWorker: No generated items to post");
                return;
            }

            // Priority queue: event type (champion ≫ roster > result > other) + freshness drive
            // the order, so a title win or signing from today jumps ahead of an older same-relevance
            // preview; relevance and recency only break near-ties. Then cap to the daily budget.
            {
                const ts = (x: any) => new Date(x.truePubDate || x.pubDate || x.createdAt || 0).getTime();
                generatedItems.data.sort((a: any, b: any) =>
                    (computePriority(b) - computePriority(a)) ||
                    (b.relevance - a.relevance) ||
                    (ts(b) - ts(a)));
                generatedItems.data = generatedItems.data.slice(0, Math.min(maxPerCycle, remainingToday));
            }

            const backlogCount = generatedItems.data.length;
            PostingWorker.logger.log(`[pipeline] postWorker: Creating ${backlogCount} posts (backlog=${backlogCount})`);

            for (const raw of generatedItems.data) {
                try {
                    // Fast-path: if FeedRaw already has a postRef, it was linked in a previous cycle
                    if (raw.postRef) {
                        await Repository.updateOne(
                            FeedRawEntity,
                            Repository.queryBuilder({ id: raw.id }),
                            { pipelineState: PIPELINE_STATE.DONE }
                        );
                        PostingWorker.logger.log(`[pipeline][WARN] Item ${raw.id} already has postRef=${raw.postRef}, marking DONE.`);
                        continue;
                    }

                    const locked = await this.transitionState(
                        raw.id,
                        PIPELINE_STATE.GENERATED,
                        PIPELINE_STATE.POSTING
                    );

                    if (!locked) continue;

                    // Resolve author
                    const authorId = await this.resolveAuthor();
                    if (!authorId) {
                        await this.handleFailure(raw.id, PIPELINE_STATE.POSTING, "No author found", maxAttempts);
                        continue;
                    }

                    // Adaptive scheduling
                    const publishAt = await this.getNextPublishTime(backlogCount);

                    // Resolve categories
                    const categories = await this.resolveCategories(
                        raw.suggestedCategories || [],
                        CategoriesEntity,
                        raw.title
                    );

                    // Duplicate check — process-level in-flight guard first,
                    // then DB lookup. Both checks together prevent the race condition
                    // where two workers process different FeedRaw items with the same
                    // title concurrently: neither sees the other's DB write yet, but
                    // the in-memory Set blocks the second one immediately.
                    const normalizedTitle = this.normalizeTitle(raw.title || '');
                    if (PostingWorker.processingTitles.has(normalizedTitle)) {
                        PostingWorker.logger.log(
                            `[pipeline][WARN] In-flight duplicate for "${raw.title}". Skipping.`
                        );
                        await Repository.updateOne(
                            FeedRawEntity,
                            Repository.queryBuilder({ id: raw.id }),
                            { pipelineState: PIPELINE_STATE.GENERATED }
                        );
                        continue;
                    }
                    PostingWorker.processingTitles.add(normalizedTitle);

                    const duplicatePost = await this.findDuplicatePost(PostsEntity, raw.title);

                    if (duplicatePost) {
                        PostingWorker.logger.log(
                            `[pipeline][WARN] Duplicate detected for "${raw.title}" (matched: "${duplicatePost.title}"). Skipping.`
                        );
                        PostingWorker.processingTitles.delete(normalizedTitle);
                        await Repository.updateOne(
                            FeedRawEntity,
                            Repository.queryBuilder({ id: raw.id }),
                            { pipelineState: PIPELINE_STATE.DONE, postRef: duplicatePost.id }
                        );
                        continue;
                    }

                    // Generate slug (after dedup check to avoid unnecessary work)
                    const slug = this.generateSlug(raw.title);

                    // Slug-based dedup: AI-generated seoSlug is deterministic, so two
                    // FeedRaw items about the same story from different feeds produce the
                    // same slug. The title-similarity check above may miss them when the
                    // wording differs enough to drop Jaccard below the threshold.
                    const candidateSlug = raw.seoSlug || slug;
                    const slugDupe = await Repository.findOne(PostsEntity, { slug: candidateSlug });
                    if (slugDupe) {
                        PostingWorker.logger.log(
                            `[pipeline][WARN] Slug duplicate for "${raw.title}" (slug="${candidateSlug}" matches post ${slugDupe.id}). Skipping.`
                        );
                        PostingWorker.processingTitles.delete(normalizedTitle);
                        await Repository.updateOne(
                            FeedRawEntity,
                            Repository.queryBuilder({ id: raw.id }),
                            { pipelineState: PIPELINE_STATE.DONE, postRef: slugDupe.id }
                        );
                        continue;
                    }

                    // Validate feature image with multi-fallback strategy
                    let validatedImage = '';

                    // Use article link as Referer (CDNs check the page that embeds the image,
                    // not just the domain root). Fall back to channel domain if no link.
                    const articleReferer = raw.link || undefined;
                    const channelReferer = raw?.channel?.url
                        ? (() => { try { const u = new URL(raw.channel.url); return `${u.protocol}//${u.hostname}/`; } catch { return undefined; } })()
                        : undefined;
                    const imageReferer = articleReferer || channelReferer;

                    // Step 1: Try the featureImage from RSS/parser (skip generic placeholders)
                    if (raw.featureImage && !PostingWorker.isGenericPlaceholder(raw.featureImage)) {
                        try {
                            validatedImage = await this.imagePipeline.validateAndResolveImage(
                                raw.featureImage, raw.title || '', imageReferer
                            );
                        } catch (e: any) {
                            PostingWorker.logger.log(
                                `[pipeline][WARN] RSS featureImage failed for ${raw.id}: ${e.message}`
                            );
                        }
                    } else if (raw.featureImage) {
                        PostingWorker.logger.log(
                            `[pipeline] Skipping generic placeholder image for ${raw.id}: ${raw.featureImage.substring(0, 80)}`
                        );
                    }

                    // Step 2: If no image yet, scrape og:image from the article page
                    if (!validatedImage && raw.link) {
                        try {
                            const scraped = await this.scrapeImageFromArticle(raw.link);
                            if (scraped) {
                                PostingWorker.logger.log(
                                    `[pipeline] Scraped image from article page for ${raw.id}: ${scraped}`
                                );
                                validatedImage = await this.imagePipeline.validateAndResolveImage(
                                    scraped, raw.title || '', imageReferer
                                );
                            }
                        } catch (e: any) {
                            PostingWorker.logger.log(
                                `[pipeline][WARN] Article scrape failed for ${raw.id}: ${e.message}`
                            );
                        }
                    }

                    // Step 3: Try extracting the first large image from the generated content
                    if (!validatedImage && raw.content) {
                        const contentImg = this.extractFirstContentImage(raw.content);
                        if (contentImg) {
                            try {
                                PostingWorker.logger.log(
                                    `[pipeline] Trying content image for ${raw.id}: ${contentImg}`
                                );
                                validatedImage = await this.imagePipeline.validateAndResolveImage(
                                    contentImg, raw.title || ''
                                );
                            } catch (e: any) {
                                PostingWorker.logger.log(
                                    `[pipeline][WARN] Content image failed for ${raw.id}: ${e.message}`
                                );
                            }
                        }
                    }

                    // Step 3.5: Same event, reachable CDN. When the article image sits on a blocked
                    // CDN (HLTV), another ingested feed usually covers the same event with an og:image
                    // on a reachable host; borrow that real photo before resorting to a screenshot.
                    if (!validatedImage) {
                        try {
                            validatedImage = await this.findSiblingImage(raw);
                        } catch (e: any) {
                            PostingWorker.logger.log(`[pipeline][WARN] sibling-image lookup failed for ${raw.id}: ${e.message}`);
                        }
                    }

                    // Step 3.7: Use esports player photo when the title mentions a known player
                    if (!validatedImage) {
                        try {
                            validatedImage = await this.findPlayerImage(raw.title || '');
                            if (validatedImage) {
                                PostingWorker.logger.log(
                                    `[pipeline] Using player photo for ${raw.id}: ${validatedImage.substring(0, 80)}`
                                );
                            }
                        } catch (e: any) {
                            PostingWorker.logger.log(`[pipeline][WARN] player-image lookup failed for ${raw.id}: ${e.message}`);
                        }
                    }

                    // Step 4: Take a screenshot of the article page
                    if (!validatedImage && raw.link) {
                        try {
                            PostingWorker.logger.log(
                                `[pipeline] Taking screenshot of ${raw.link} for ${raw.id}`
                            );
                            validatedImage = await this.imagePipeline.captureScreenshot(
                                raw.link, raw.title || ''
                            );
                        } catch (e: any) {
                            PostingWorker.logger.log(
                                `[pipeline][WARN] Screenshot failed for ${raw.id}: ${e.message}`
                            );
                        }
                    }

                    // (No "reuse a similar image from other posts" step: it put photos of unrelated
                    // stories on articles — e.g. Liquid's women's team on a KSCERATO post. A generic
                    // placeholder is honest; someone else's photo is not.)

                    // Step 6: Last resort — placeholder
                    if (!validatedImage) {
                        try {
                            validatedImage = await this.imagePipeline.createAndSavePlaceholder(raw.title || 'Post');
                            PostingWorker.logger.log(
                                `[pipeline] Using placeholder for ${raw.id} (all image sources failed)`
                            );
                        } catch {
                            PostingWorker.logger.log(
                                `[pipeline][WARN] Placeholder generation also failed for post ${raw.id}`
                            );
                        }
                    }

                    // Sanitize tags
                    const allCategoryNames = await this.getCategoryNames(categories, CategoriesEntity);
                    const tags = this.sanitizeTags(raw.suggestedTags || [], allCategoryNames);

                    // Build excerpt
                    const excerpt = this.buildExcerpt(raw.content, 140);

                    // Validate content images & append source
                    let processedContent = await this.imagePipeline.validateContentImages(raw.content);

                    if (raw.link) {
                        try {
                            const srcUrl = new URL(raw.link);
                            if (srcUrl.protocol === 'https:' || srcUrl.protocol === 'http:') {
                                const safeHref = srcUrl.href.replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]!));
                                const safeName = (raw?.channel?.name || siteName).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]!));
                                processedContent += `<br><br><p><strong>Fonte:</strong> <a href="${safeHref}" target="_blank" rel="noopener nofollow noreferrer">${safeName}</a></p>`;
                            }
                        } catch {}
                    }

                    // SEO metadata — prefer AI-generated fields, fall back to heuristic
                    const aiMetaTitle: string | undefined = raw.seoMetaTitle;
                    const aiMetaDesc: string | undefined = raw.seoMetaDescription;
                    const aiSlug: string | undefined = raw.seoSlug;

                    // metaTitle: AI-generated > branded truncation
                    const metaTitle = aiMetaTitle
                        ? `${aiMetaTitle} | ${siteName}`.substring(0, 100)
                        : raw.title?.length > 85
                            ? raw.title.substring(0, 85) + '...'
                            : `${raw.title} | ${siteName}`;

                    // metaDescription: AI-generated > excerpt
                    const metaDescription = aiMetaDesc || excerpt;

                    // slug: AI-generated > existing slug
                    const finalSlug = aiSlug || slug;

                    // Create post (always scheduled)
                    const postData: any = {
                        title: raw.title,
                        slug: finalSlug,
                        content: processedContent,
                        status: 'cron',
                        type: 'post',
                        author: authorId,
                        authors: [authorId],
                        featureImage: validatedImage,
                        featureImageAlt: raw.title || '',
                        tags,
                        categories,
                        excerpt,
                        metaTitle,
                        metaDescription,
                        metaKeywords: tags.join(', '),
                        sourceFeedRaw: raw.id,
                        canonicalUrl: raw.link || null,
                        publishedAt: null,
                        autoPublishAt: publishAt,
                        pushNotification: false,
                        deleted: false,
                        visibility: 'public',
                    };

                    let post: any;
                    try {
                        post = await Repository.insert(PostsEntity, postData);
                    } catch (insertErr: any) {
                        const msg = String(insertErr?.message || insertErr);
                        if (msg.includes('UNIQUE') || msg.includes('unique') || msg.includes('duplicate')) {
                            PostingWorker.logger.log(
                                `[pipeline][WARN] DB UNIQUE violation on insert for "${raw.title}" — concurrent worker won the race. Marking DONE.`
                            );
                            PostingWorker.processingTitles.delete(normalizedTitle);
                            const existing = await Repository.findOne(PostsEntity, { title: raw.title });
                            await Repository.updateOne(
                                FeedRawEntity,
                                Repository.queryBuilder({ id: raw.id }),
                                { pipelineState: PIPELINE_STATE.DONE, postRef: existing?.id ?? null }
                            );
                            continue;
                        }
                        throw insertErr;
                    }

                    if (post && post.data) {
                        await Repository.insert(MetaEntity, {
                            post: post.data.id,
                            metaTitle,
                            metaDescription,
                            ogTitle: (aiMetaTitle || raw.title)?.substring(0, 100),
                            ogDescription: metaDescription,
                            ogImage: validatedImage,
                            twitterTitle: (aiMetaTitle || raw.title)?.substring(0, 100),
                            twitterDescription: metaDescription,
                            twitterImage: validatedImage,
                        });

                        await Repository.updateOne(
                            FeedRawEntity,
                            Repository.queryBuilder({ id: raw.id }),
                            { pipelineState: PIPELINE_STATE.DONE, postRef: post.data.id }
                        );

                        PostingWorker.processingTitles.delete(normalizedTitle);

                        const publishDate = new Date(publishAt).toISOString();
                        this.pipelineLog(raw.id,
                            `done: postId=${post.data.id}, status=cron, publishAt=${publishDate}, categories=${categories.length}, tags=${tags.length}`
                        );

                        this.pingSitemapAsync();
                    } else {
                        PostingWorker.processingTitles.delete(normalizedTitle);
                        await this.handleFailure(raw.id, PIPELINE_STATE.POSTING, "Post creation returned no data", maxAttempts);
                    }
                } catch (error) {
                    // Ensure the title lock is always released, even on unexpected errors
                    if (raw?.title) {
                        PostingWorker.processingTitles.delete(this.normalizeTitle(raw.title));
                    }
                    await this.handleFailure(
                        raw.id,
                        PIPELINE_STATE.POSTING,
                        error instanceof Error ? error.message : String(error),
                        maxAttempts
                    );
                }
            }

            PostingWorker.logger.log("[pipeline] postWorker: Posting cycle complete");
        } catch (error) {
            PostingWorker.logger.error(
                `[pipeline] postWorker: Unexpected error: ${error instanceof Error ? error.message : String(error)}`
            );
        } finally {
            PostingWorker.isRunning = false;
        }
    }

    // ─── Daily Volume Cap ─────────────────────────────────────

    // Pipeline posts (sourceFeedRaw set, incl. scheduled "cron" ones) created in the last
    // 24h count against blog.autoPipelineMaxPostsPerDay. Mass-rewritten volume is what the
    // Aug-2026 Google spam update penalized, so the pipeline publishes only its best items.
    static async remainingPostsToday(): Promise<number> {
        const PostsEntity = Repository.getEntity("PostsEntity");
        const maxPerDay = Config.get<number>("blog.autoPipelineMaxPostsPerDay", 3);
        const since = Date.now() - 24 * 60 * 60 * 1000;

        const recent = await Repository.findAll(PostsEntity, {
            limit: 100,
            sortBy: 'createdAt',
            sort: 'DESC'
        }, [], {
            select: ['id', 'sourceFeedRaw', 'createdAt']
        } as any);

        const createdToday = (recent?.data || []).filter((p: any) =>
            p.sourceFeedRaw && new Date(p.createdAt).getTime() >= since
        ).length;

        return maxPerDay - createdToday;
    }

    // ─── Google Sitemap Ping ─────────────────────────────────

    private pingSitemapAsync(): void {
        const now = Date.now();
        if (now - PostingWorker.lastSitemapPing < 10 * 60 * 1000) return;
        PostingWorker.lastSitemapPing = now;

        const siteUrl = Config.get<string>("blog.url", process.env.API_URL || "");
        if (!siteUrl) return;

        const pingUrl = `https://www.google.com/ping?sitemap=${encodeURIComponent(`${siteUrl}/sitemap.xml`)}`;
        fetch(pingUrl).catch(() => {});
        PostingWorker.logger.log(`[pipeline] Pinged Google sitemap: ${siteUrl}/sitemap.xml`);
    }

    // ─── Adaptive Smart Scheduling ────────────────────────────

    private async getNextPublishTime(backlogCount: number = 0): Promise<number> {
        const PostsEntity = Repository.getEntity("PostsEntity");
        const baseInterval = Config.get<number>("blog.autoPipelineBaseIntervalMinutes", 60);
        const minInterval = Config.get<number>("blog.autoPipelineMinIntervalMinutes", 20);
        const factor = Config.get<number>("blog.autoPipelineBacklogFactor", 5);
        const startHour = Config.get<number>("blog.autoPipelineScheduleStartHour", 7);
        const endHour = Config.get<number>("blog.autoPipelineScheduleEndHour", 23);
        const maxAheadHours = Config.get<number>("blog.autoPipelineMaxScheduleAheadHours", 24);
        const safetyWindow = 5 * 60 * 1000;

        const adaptiveMinutes = Math.max(baseInterval - backlogCount * factor, minInterval);
        const intervalMs = adaptiveMinutes * 60 * 1000;

        PostingWorker.logger.log(
            `[pipeline] scheduling: base=${baseInterval}m, backlog=${backlogCount}, adaptive=${adaptiveMinutes}m`
        );

        const lastScheduled = await Repository.findAll(PostsEntity, {
            status: 'cron',
            deleted: false,
            limit: 1,
            sortBy: 'autoPublishAt',
            sort: 'DESC'
        });

        let nextTime: number;

        if (lastScheduled && lastScheduled.data.length > 0 && lastScheduled.data[0].autoPublishAt) {
            const lastTime = typeof lastScheduled.data[0].autoPublishAt === 'number'
                ? lastScheduled.data[0].autoPublishAt
                : new Date(lastScheduled.data[0].autoPublishAt).getTime();

            const maxAheadMs = Date.now() + maxAheadHours * 60 * 60 * 1000;
            nextTime = Math.min(Math.max(lastTime + intervalMs, Date.now() + safetyWindow), maxAheadMs);
        } else {
            nextTime = Date.now() + safetyWindow;
        }

        // Blackout period check (handles overnight ranges, e.g. 23h-7h)
        const date = new Date(nextTime);
        const hour = date.getHours();
        const inBlackout = startHour <= endHour
            ? hour >= endHour || hour < startHour
            : hour >= endHour && hour < startHour;

        if (inBlackout) {
            date.setHours(startHour, 0, 0, 0);
            if (date.getTime() <= nextTime) date.setDate(date.getDate() + 1);
            nextTime = date.getTime();
            PostingWorker.logger.log(
                `[pipeline] scheduling: hit blackout period (${endHour}h-${startHour}h), moved to ${date.toISOString()}`
            );
        }

        return nextTime;
    }

    // ─── Author Resolution ────────────────────────────────────

    private async resolveAuthor(): Promise<string | null> {
        const configAuthor = Config.get<string>("blog.autoPipelineDefaultAuthor", "");
        if (configAuthor) return configAuthor;

        const UserEntity = Repository.getEntity("UserEntity");
        const user = await Repository.findOne(UserEntity, {});
        return user ? user.id : null;
    }

    // ─── Category Resolution (Fuzzy Match) ────────────────────

    private normalizeForMatch(text: string): string {
        return text
            .toLowerCase()
            .normalize('NFD')
            .replace(/[\u0300-\u036f]/g, '')
            .replace(/s$/, '')
            .trim();
    }

    private async resolveCategories(
        suggested: string[],
        CategoriesEntity: any,
        rawTitle?: string,
    ): Promise<string[]> {
        const defaultCategories = Config.get<string[]>("blog.autoPipelineDefaultCategories", []);

        let candidates = [...new Set([...suggested, ...defaultCategories])];

        const KEYWORD_MAP: Record<string, string> = {
            'vct': 'Valorant',
            'valorant': 'Valorant',
            'cs2': 'CS2',
            'cs:go': 'CS2',
            'counter-strike': 'CS2',
            'lol': 'League of Legends',
            'league of legends': 'League of Legends',
            'r6': 'Rainbow Six Siege',
            'rainbow six': 'Rainbow Six Siege',
            'fortnite': 'Fortnite',
            'dota': 'Dota 2',
            'dota 2': 'Dota 2',
            'rocket league': 'Rocket League',
            'overwatch': 'Overwatch 2',
        };

        if (rawTitle) {
            const lowerTitle = rawTitle.toLowerCase();
            for (const [key, categoryName] of Object.entries(KEYWORD_MAP)) {
                if (lowerTitle.includes(key)) {
                    candidates.push(categoryName);
                }
            }

            // Only tag as Campeonatos when the title mentions a known esports
            // tournament term AND a game/esports keyword — prevents generic tech
            // news containing "final", "series", etc. from being miscategorized.
            const t = lowerTitle.normalize('NFD').replace(/[\u0300-\u036f]/g, '');
            const GAME_KEYWORDS = /cs2|counter.?strike|valorant|\bvct\b|\blol\b|league of legends|dota|r6|rainbow.?six|overwatch|fortnite|rocket league|esport|e-sport/;
            const TOURNAMENT_KEYWORDS = /campeonato|\bmajor\b|masters|championship|\bcup\b|\bcopa\b|\bliga\b|circuit|\biem\b|\bpgl\b|\bblast\b|\bvct\b|playoffs|semifinal|quartas de final|grand ?final|fase de grupos|classificat|qualifier|qualify|campea|conquist(a|ou)|e campe|invitational|showdown|decider|dreamhack|thunderpick|\bcct\b|\besl\b|elisa|yalla|gamers club|estadual|municipal|regional|interestadual|amador|universitari|interescolar|\btorneio\b|\btaca\b|seletiva/;
            if (TOURNAMENT_KEYWORDS.test(t) && GAME_KEYWORDS.test(t)) {
                candidates.push('Campeonatos');
            }
            if (/(gamescom|brasil game show|\bbgs\b|comic ?con|watch part|fan fest|fan ?meet|\bexpo\b|convention|convencao|meetup|evento de|encontro de f)/.test(t)) {
                candidates.push('Eventos');
            }
        }

        candidates = [...new Set(candidates)];

        const validCategoryIds: string[] = [];
        const allCategoriesResponse = await Repository.findAll(CategoriesEntity, { limit: 100 });
        const allCategories = allCategoriesResponse?.data || [];

        for (const candidate of candidates) {
            const normalizedCandidate = this.normalizeForMatch(candidate);

            let match = allCategories.find((c: any) =>
                this.normalizeForMatch(c.name || c.label || "") === normalizedCandidate
            );

            if (!match) {
                match = allCategories.find((c: any) => {
                    const catName = this.normalizeForMatch(c.name || c.label || "");
                    return catName.includes(normalizedCandidate) || normalizedCandidate.includes(catName);
                });
            }

            if (match) {
                validCategoryIds.push(match.id);
            }
        }

        if (validCategoryIds.length === 0) {
            const fallback = allCategories.find((c: any) =>
                (c.name || c.label) === 'Geral'
            );
            if (fallback) {
                validCategoryIds.push(fallback.id);
            } else if (allCategories.length > 0) {
                validCategoryIds.push(allCategories[0].id);
            }
        }

        return [...new Set(validCategoryIds)];
    }

    private async getCategoryNames(categoryIds: string[], CategoriesEntity: any): Promise<string[]> {
        try {
            if (!categoryIds || categoryIds.length === 0) return [];
            const names: string[] = [];
            for (const id of categoryIds) {
                const cat: any = await Repository.findOne(CategoriesEntity, { id });
                if (cat) names.push(cat.name.toLowerCase());
            }
            return names;
        } catch {
            return [];
        }
    }

    // ─── Tag Sanitization ─────────────────────────────────────

    sanitizeTags(tags: string[], categoryNames: string[]): string[] {
        if (!tags || tags.length === 0) return [];

        const seen = new Set<string>();
        const normalizedCategoryNames = categoryNames.map(c => c.toLowerCase().trim());

        return tags
            .map(tag => tag.toLowerCase().trim())
            .filter(tag => {
                if (tag.length < 3) return false;
                if (seen.has(tag)) return false;
                seen.add(tag);
                if (normalizedCategoryNames.includes(tag)) return false;
                return true;
            })
            .slice(0, 8);
    }

    // ─── Excerpt Builder ──────────────────────────────────────

    buildExcerpt(content: string, maxLength: number = 140): string {
        if (!content) return '';

        let text = content.replace(/<[^>]*>/g, '').trim();
        text = text.replace(/\s+/g, ' ');
        text = text.replace(/[\u{1F600}-\u{1F9FF}\u{2600}-\u{26FF}\u{2700}-\u{27BF}]/gu, '');

        if (text.length <= maxLength) return text;

        const truncated = text.substring(0, maxLength);
        const lastSpace = truncated.lastIndexOf(' ');
        return (lastSpace > maxLength * 0.6 ? truncated.substring(0, lastSpace) : truncated).trim() + '...';
    }

    // ─── Slug Generation ──────────────────────────────────────

    generateSlug(title: string): string {
        if (!title) return `post-${Date.now()}`;

        let slug = title
            .toLowerCase()
            .normalize('NFD')
            .replace(/[\u0300-\u036f]/g, '')
            .replace(/[^a-z0-9\s-]/g, '')
            .replace(/\s+/g, '-')
            .replace(/-+/g, '-')
            .replace(/^-|-$/g, '')
            .substring(0, 95);

        const suffix = Date.now().toString(36).slice(-4);
        return `${slug}-${suffix}`;
    }

    // ─── Duplicate Detection ───────────────────────────────────

    /**
     * Normalizes a title for fuzzy comparison:
     * lowercase, strip accents, collapse whitespace, remove punctuation.
     */
    private normalizeTitle(title: string): string {
        return title
            .toLowerCase()
            .normalize('NFD')
            .replace(/[\u0300-\u036f]/g, '') // strip accents
            .replace(/[^a-z0-9\s]/g, '')     // remove punctuation
            .replace(/\s+/g, ' ')            // collapse whitespace
            .trim();
    }

    private titleToWordSet(normalizedTitle: string): Set<string> {
        const STOP_WORDS = new Set([
            'a', 'o', 'e', 'de', 'do', 'da', 'dos', 'das', 'em', 'no', 'na', 'nos', 'nas',
            'um', 'uma', 'para', 'por', 'com', 'que', 'se', 'ao', 'aos',
            'the', 'an', 'and', 'or', 'for', 'to', 'of', 'in', 'on', 'at',
            'is', 'are', 'was', 'be', 'by', 'as', 'it', 'its', 'with', 'from',
        ]);
        return new Set(
            normalizedTitle
                .split(/\s+/)
                .filter(w => w.length > 2 && !STOP_WORDS.has(w))
        );
    }

    /**
     * Finds a duplicate post by normalized title similarity.
     * Checks recent posts (last 500) for exact normalized match and Jaccard similarity.
     */
    private async findDuplicatePost(PostsEntity: any, title: string): Promise<any | null> {
        if (!title) return null;

        const normalizedInput = this.normalizeTitle(title);

        // First: exact title match (fast DB query)
        const exactMatch = await Repository.findOne(PostsEntity, { title });
        if (exactMatch) return exactMatch;

        // Second: check recent posts for normalized title match
        const recentPosts = await Repository.findAll(PostsEntity, {
            limit: 500,
            sortBy: 'createdAt',
            sort: 'DESC',
        });

        if (recentPosts?.data) {
            for (const post of recentPosts.data) {
                if (this.normalizeTitle(post.title || '') === normalizedInput) {
                    return post;
                }
            }

            // Third: Jaccard similarity check (catches same-story different-wording)
            const JACCARD_THRESHOLD = 0.70;
            const inputWords = this.titleToWordSet(normalizedInput);
            if (inputWords.size >= 3) {
                for (const post of recentPosts.data) {
                    const postWords = this.titleToWordSet(this.normalizeTitle(post.title || ''));
                    if (postWords.size < 3) continue;
                    const intersection = new Set([...inputWords].filter(w => postWords.has(w)));
                    const union = new Set([...inputWords, ...postWords]);
                    if (intersection.size / union.size >= JACCARD_THRESHOLD) return post;
                }
            }
        }

        return null;
    }

    // ─── Image Scraping Fallbacks ──────────────────────────────

    /**
     * Scrapes og:image, twitter:image, JSON-LD image, or first large <img>
     * from the article page when RSS didn't provide a feature image.
     */
    private isBlockedImageHost(url: string): boolean {
        try { return PostingWorker.BLOCKED_IMAGE_HOSTS.includes(new URL(url).hostname.replace(/^www\./, "")); }
        catch { return false; }
    }

    private static readonly GENERIC_PLACEHOLDER_PATTERNS = [
        /vlr\.gg\/img\/vlr\/card\.png/i,
        /hltv\.org\/img\/static\/.*logo/i,
        /thespike\.gg\/img\/.*default/i,
        /\/default[-_]?(og|share|card|thumb|image|cover)\.(png|jpg|webp)/i,
        /\/og[-_]?(default|image|card)\.(png|jpg|webp)/i,
        /\/social[-_]?(share|card|default)\.(png|jpg|webp)/i,
    ];

    private static isGenericPlaceholder(url: string): boolean {
        return PostingWorker.GENERIC_PLACEHOLDER_PATTERNS.some(p => p.test(url));
    }

    /**
     * Finds a real cover photo for an event whose own article image cannot be fetched
     * (HLTV behind Cloudflare). Scans recently ingested feed items for the best
     * title-matched sibling with a non-blocked featureImage and resolves that. Requires
     * >=2 shared significant title words (team+event co-occurrence), so it will not grab an
     * unrelated photo; validateAndResolveImage adds a cross-topic guard on top.
     */
    private async findSiblingImage(raw: any): Promise<string> {
        if (!raw?.title) return "";
        const FeedRawEntity = Repository.getEntity("FeedRawEntity");
        const targetWords = this.titleToWordSet(this.normalizeTitle(raw.title));
        if (targetWords.size < 2) return "";

        const rawCats = new Set((raw.suggestedCategories || []).map((c: string) => c.toLowerCase()));

        const since = Date.now() - 5 * 24 * 60 * 60 * 1000;
        const candidates = await Repository.findAll(FeedRawEntity, {
            limit: 400,
            sortBy: "createdAt",
            sort: "DESC",
        });

        const scored: { img: string; overlap: number; ts: number }[] = [];
        for (const c of candidates?.data || []) {
            if (c.id === raw.id || !c.featureImage || this.isBlockedImageHost(c.featureImage)) continue;
            const ts = new Date(c.truePubDate || c.pubDate || c.createdAt || 0).getTime();
            if (ts && ts < since) continue;
            if (rawCats.size > 0) {
                const candCats = new Set((c.suggestedCategories || []).map((x: string) => x.toLowerCase()));
                const hasCommonCat = [...rawCats].some(cat => candCats.has(cat));
                if (!hasCommonCat) continue;
            }
            const words = this.titleToWordSet(this.normalizeTitle(c.title || ""));
            let overlap = 0;
            for (const w of targetWords) if (words.has(w)) overlap++;
            if (overlap >= 2) scored.push({ img: c.featureImage, overlap, ts });
        }
        scored.sort((a, b) => (b.overlap - a.overlap) || (b.ts - a.ts));

        for (const cand of scored.slice(0, 5)) {
            try {
                const resolved = await this.imagePipeline.validateAndResolveImage(cand.img, raw.title || "");
                if (resolved) {
                    PostingWorker.logger.log(`[pipeline] Using sibling-feed image (overlap=${cand.overlap}) for ${raw.id}: ${cand.img.substring(0, 80)}`);
                    return resolved;
                }
            } catch { /* try next candidate */ }
        }
        return "";
    }

    /**
     * Looks for a known esports player whose nickname appears in the article title
     * and returns their profile photo, resolved and saved locally.
     */
    private async findPlayerImage(title: string): Promise<string> {
        if (!title) return "";
        const PlayersEntity = Repository.getEntity("EsportsPlayersEntity");
        if (!PlayersEntity) return "";

        const words = title.split(/[\s,.:;!?()[\]{}'"—–\-\/|]+/).filter(w => w.length >= 2);
        if (words.length === 0) return "";

        for (const word of words) {
            if (/^\d+$/.test(word)) continue;
            if (['foi', 'com', 'por', 'mais', 'top', 'que', 'uma', 'dos', 'das', 'para', 'sobre'].includes(word.toLowerCase())) continue;

            const player = await Repository.findOne(PlayersEntity, { nickname: word });
            if (!player?.imageUrl) continue;
            if (this.isBlockedImageHost(player.imageUrl)) continue;

            try {
                const resolved = await this.imagePipeline.validateAndResolveImage(player.imageUrl, title);
                if (resolved) return resolved;
            } catch { /* try next word */ }
        }
        return "";
    }

    private async scrapeImageFromArticle(url: string): Promise<string> {
        try {
            const controller = new AbortController();
            const timeoutId = setTimeout(() => controller.abort(), 8000);

            const response = await proxyManager.fetch(url, {
                headers: {
                    'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36',
                    'Accept': 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8',
                    'Accept-Language': 'pt-BR,pt;q=0.9,en-US;q=0.8,en;q=0.7',
                },
                signal: controller.signal,
                redirect: 'follow',
                follow: 10,
            });

            clearTimeout(timeoutId);
            if (!response.ok) return '';

            // node-fetch v2: use text() with 100KB limit via size option
            const html = (await response.text()).substring(0, 100000);

            const decode = (s: string) => s
                .replace(/&amp;/g, '&').replace(/&lt;/g, '<')
                .replace(/&gt;/g, '>').replace(/&quot;/g, '"');

            // 1) og:image (skip generic placeholders)
            const ogMatch = html.match(/<meta[^>]+property=["']og:image["'][^>]+content=["']([^"']+)["']/i)
                         || html.match(/<meta[^>]+content=["']([^"']+)["'][^>]+property=["']og:image["']/i);
            if (ogMatch?.[1]) {
                const resolved = this.resolveUrl(decode(ogMatch[1]), url);
                if (!PostingWorker.isGenericPlaceholder(resolved)) return resolved;
            }

            // 2) twitter:image (skip generic placeholders)
            const twMatch = html.match(/<meta[^>]+name=["']twitter:image["'][^>]+content=["']([^"']+)["']/i)
                         || html.match(/<meta[^>]+content=["']([^"']+)["'][^>]+name=["']twitter:image["']/i);
            if (twMatch?.[1]) {
                const resolved = this.resolveUrl(decode(twMatch[1]), url);
                if (!PostingWorker.isGenericPlaceholder(resolved)) return resolved;
            }

            // 3) JSON-LD image
            const ldMatch = html.match(/<script[^>]+type=["']application\/ld\+json["'][^>]*>([\s\S]*?)<\/script>/i);
            if (ldMatch?.[1]) {
                try {
                    const ld = JSON.parse(ldMatch[1]);
                    const ldImage = ld.image?.url || ld.image?.[0]?.url || ld.image?.[0] || ld.image || ld.thumbnailUrl;
                    if (ldImage && typeof ldImage === 'string') {
                        const resolved = this.resolveUrl(decode(ldImage), url);
                        if (!PostingWorker.isGenericPlaceholder(resolved)) return resolved;
                    }
                } catch {}
            }

            // 4) First large <img> in the page body
            const imgMatches = [...html.matchAll(/<img[^>]+src=["']([^"']+)["'][^>]*>/gi)];
            for (const m of imgMatches) {
                const src = decode(m[1]);
                // Skip tiny icons, tracking pixels, avatars, logos
                if (/logo|icon|avatar|badge|emoji|pixel|tracker|ads|banner.*ad/i.test(src)) continue;
                if (/\.(svg|gif)$/i.test(src)) continue;
                // Check if width/height attributes suggest a real image (> 200px)
                const widthMatch = m[0].match(/width=["']?(\d+)/i);
                const heightMatch = m[0].match(/height=["']?(\d+)/i);
                if (widthMatch && parseInt(widthMatch[1]) < 100) continue;
                if (heightMatch && parseInt(heightMatch[1]) < 100) continue;
                return this.resolveUrl(src, url);
            }
        } catch {}

        return '';
    }

    /**
     * Extracts the first significant image URL from HTML content.
     */
    private extractFirstContentImage(content: string): string {
        if (!content) return '';

        const imgMatches = [...content.matchAll(/<img[^>]+src=["']([^"']+)["'][^>]*>/gi)];
        for (const m of imgMatches) {
            const src = m[1];
            if (/logo|icon|avatar|badge|emoji|pixel|tracker/i.test(src)) continue;
            if (/\.(svg|gif)$/i.test(src)) continue;
            if (src.startsWith('data:')) continue;
            return src;
        }

        return '';
    }

    /**
     * Resolves a potentially relative URL against a base URL.
     */
    private resolveUrl(imageUrl: string, baseUrl: string): string {
        if (!imageUrl) return '';
        if (imageUrl.startsWith('http://') || imageUrl.startsWith('https://')) return imageUrl;
        try {
            return new URL(imageUrl, baseUrl).toString();
        } catch {
            return imageUrl;
        }
    }

    // ─── Contextual Image Fallback ────────────────────────────

    // ─── Helpers ──────────────────────────────────────────────

    private pipelineLog(rawId: string, message: string) {
        PostingWorker.logger.log(`[pipeline][${rawId}] ${message}`);
    }

    private pipelineError(rawId: string, message: string) {
        PostingWorker.logger.error(`[pipeline][${rawId}] ${message}`);
    }

    private async transitionState(
        rawId: string,
        fromState: string,
        toState: string,
        extraData?: Record<string, any>,
    ): Promise<boolean> {
        const FeedRawEntity = Repository.getEntity("FeedRawEntity");
        const ds = Repository.getInstance().dataSource;

        const extra = extraData || {};
        const setClauses = ['pipelineState = ?'];
        const params: any[] = [toState];
        for (const [k, v] of Object.entries(extra)) {
            setClauses.push(`${k} = ?`);
            params.push(v);
        }
        params.push(rawId, fromState);

        await ds.query(
            `UPDATE rss_aggregation_feed_raw SET ${setClauses.join(', ')}, updatedAt = datetime('now') WHERE id = ? AND pipelineState = ?`,
            params,
        );

        const after = await Repository.findOne(FeedRawEntity, { id: rawId });
        if (!after || after.pipelineState !== toState) {
            this.pipelineError(rawId, `State transition failed: expected '${fromState}' but CAS did not match`);
            return false;
        }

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
            const retryState = PIPELINE_STATE.GENERATED;
            await Repository.updateOne(
                FeedRawEntity,
                Repository.queryBuilder({ id: rawId }),
                { pipelineState: retryState, aiAttempts: attempts }
            );
            this.pipelineLog(rawId, `Attempt ${attempts}/${maxAttempts} failed, reset to '${retryState}' for retry. Error: ${error}`);
        }
    }
}
