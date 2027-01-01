import {
    Service, Config
} from "@cmmv/core";

import {
    Repository
} from "@cmmv/repository";

@Service("sitemap")
export class SitemapService {

    /**
     * Generate the sitemap index
     * @returns {Promise<string>}
     */
    async generateSitemapIndex() {
        const apiUrl = Config.get<string>("blog.url", process.env.API_URL);
        let sitemapIndex = [`<?xml version="1.0" encoding="UTF-8"?>`];//<?xml-stylesheet type="text/xsl" href="//andreferreira.com.br/main-sitemap.xsl"?>
        sitemapIndex.push(`<sitemapindex xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">`);

        const PostsEntity = Repository.getEntity("PostsEntity");
        const CategoriesEntity = Repository.getEntity("CategoriesEntity");
        const TagsEntity = Repository.getEntity("TagsEntity");

        // Count posts and calculate pagination
        const postCount = await Repository.count(PostsEntity, {
            type: "post",
            status: "published",
            noindex: false
        });

        const pageCount = await Repository.count(PostsEntity, {
            type: "page",
            status: "published"
        });

        const postsPerSitemap = 1000;
        const postPages = Math.ceil(postCount / postsPerSitemap);
        const pagePages = Math.ceil(pageCount / postsPerSitemap);

        // Get latest posts for lastmod
        const latestPost = await Repository.findAll(PostsEntity, {
            type: "post",
            status: "published",
            sortBy: "publishedAt",
            sort: "desc",
            limit: 1
        }, [], {
            select: ["publishedAt"]
        });

        const latestPage = await Repository.findAll(PostsEntity, {
            type: "page",
            status: "published",
            sortBy: "publishedAt",
            sort: "desc",
            limit: 1
        }, [], {
            select: ["publishedAt"]
        });

        const category = await Repository.findAll(CategoriesEntity, {
            sortBy: "updatedAt",
            sort: "desc",
            limit: 1
        }, [], {
            select: ["updatedAt"]
        });

        const tag = await Repository.findAll(TagsEntity, {
            sortBy: "updatedAt",
            sort: "desc",
            limit: 1
        }, [], {
            select: ["updatedAt"]
        });

        // Add post sitemaps
        if(latestPost && latestPost.data.length > 0 && postPages > 0){
            if(postPages === 1) {
                sitemapIndex.push(
                    `\t<sitemap>`,
                        `\t\t<loc>${apiUrl}/post-sitemap.xml</loc>`,
                        `\t\t<lastmod>${latestPost.data[0]?.publishedAt.toISOString()}</lastmod>`,
                    `\t</sitemap>`
                );
            } else {
                for(let i = 1; i <= postPages; i++) {
                    sitemapIndex.push(
                        `\t<sitemap>`,
                            `\t\t<loc>${apiUrl}/post-sitemap-${i}.xml</loc>`,
                            `\t\t<lastmod>${latestPost.data[0]?.publishedAt.toISOString()}</lastmod>`,
                        `\t</sitemap>`
                    );
                }
            }
        }

        // Add page sitemaps
        if(latestPage && latestPage.data.length > 0 && pagePages > 0){
            if(pagePages === 1) {
                sitemapIndex.push(
                    `\t<sitemap>`,
                        `\t\t<loc>${apiUrl}/page-sitemap.xml</loc>`,
                        `\t\t<lastmod>${latestPage.data[0]?.publishedAt.toISOString()}</lastmod>`,
                    `\t</sitemap>`
                );
            } else {
                for(let i = 1; i <= pagePages; i++) {
                    sitemapIndex.push(
                        `\t<sitemap>`,
                            `\t\t<loc>${apiUrl}/page-sitemap-${i}.xml</loc>`,
                            `\t\t<lastmod>${latestPage.data[0]?.publishedAt.toISOString()}</lastmod>`,
                        `\t</sitemap>`
                    );
                }
            }
        }

        if(category && category.data.length > 0){
            sitemapIndex.push(
                `\t<sitemap>`,
                    `\t\t<loc>${apiUrl}/category-sitemap.xml</loc>`,
                    `\t\t<lastmod>${category.data[0].updatedAt.toISOString()}</lastmod>`,
                `\t</sitemap>`
            );
        }

        /*if(tag){
            sitemapIndex.push(
                `\t<sitemap>`,
                    `\t\t<loc>${apiUrl}/tag-sitemap.xml</loc>`,
                    `\t\t<lastmod>${tag.data[0].updatedAt.toISOString()}</lastmod>`,
                `\t</sitemap>`
            );
        }*/

        sitemapIndex.push(
            `\t<sitemap>`,
                `\t\t<loc>${apiUrl}/news-sitemap.xml</loc>`,
                `\t\t<lastmod>${new Date().toISOString()}</lastmod>`,
            `\t</sitemap>`
        );

        // Esports sitemap omitted: 1,800+ thin player/team pages kill crawl
        // budget on a new domain with 0 authority.  Re-enable once the domain
        // has enough indexed posts to justify the extra URLs.
        // sitemapIndex.push(
        //     `\t<sitemap>`,
        //         `\t\t<loc>${apiUrl}/esports-sitemap.xml</loc>`,
        //         `\t\t<lastmod>${new Date().toISOString()}</lastmod>`,
        //     `\t</sitemap>`
        // );

        sitemapIndex.push(`</sitemapindex>`);
        sitemapIndex.push(`<!-- XML Sitemap generated by CMMV - cmmv.io -->`);

        return sitemapIndex.join("\n");
    }

    /**
     * Get the post sitemap
     * @returns {Promise<string>}
     */
    async getPostSitemap(type: string = "post", page: number = 1){
        const apiUrl = Config.get<string>("blog.url", process.env.API_URL);
        let sitemapIndex = [`<?xml version="1.0" encoding="UTF-8"?>`];//<?xml-stylesheet type="text/xsl" href="//andreferreira.com.br/main-sitemap.xsl"?>
        sitemapIndex.push(`<urlset xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance" xmlns:image="http://www.google.com/schemas/sitemap-image/1.1" xsi:schemaLocation="http://www.sitemaps.org/schemas/sitemap/0.9 http://www.sitemaps.org/schemas/sitemap/0.9/sitemap.xsd http://www.google.com/schemas/sitemap-image/1.1 http://www.google.com/schemas/sitemap-image/1.1/sitemap-image.xsd" xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">`);

        const PostsEntity = Repository.getEntity("PostsEntity");

        const postsPerPage = 1000;
        const offset = (page - 1) * postsPerPage;

        const posts = await Repository.findAll(PostsEntity, {
            type: type,
            status: "published",
            noindex: false,
            sortBy: "publishedAt",
            sort: "desc",
            limit: postsPerPage,
            offset: offset
        }, [], {
            select: ["publishedAt", "slug", "featureImage", "featureImageAlt", "featureImageCaption"]
        });

        if(type === "page" && page === 1)
            sitemapIndex.push(`<url>`, `<loc>${apiUrl}/</loc>`, `</url>`);

        if(posts){
            for(const post of posts.data){
                // Use the stored cover URL as-is. Running it through getImageUrl here threw on
                // posts without a cover (500 for the whole page) and re-downloaded every
                // external cover on each request (alt text landed in `height` → sharp failed →
                // nothing cached), so the oldest sitemap page took ~3 min and hit the proxy timeout.
                const featureImage: string | null =
                    typeof post.featureImage === "string" && post.featureImage.startsWith("http")
                        ? post.featureImage.replace(/&(?!amp;)/g, "&amp;")
                        : null;

                try{
                    sitemapIndex.push(
                        `\t<url>`,
                            `\t\t<loc>${apiUrl}/post/${post.slug}</loc>`,
                            `\t\t<lastmod>${post.publishedAt.toISOString()}</lastmod>`,
                            `\t\t<changefreq>weekly</changefreq>`,
                            `\t\t<priority>0.8</priority>`,
                            ...(featureImage ? [
                                `\t\t<image:image>`,
                                    `\t\t\t<image:loc>${featureImage}</image:loc>`,
                                `\t\t</image:image>`
                            ] : []),
                        `\t</url>`
                    );
                }catch(e){}
            }
        }

        sitemapIndex.push(`</urlset>`);
        sitemapIndex.push(`<!-- XML Sitemap generated by CMMV - cmmv.io -->`);

        return sitemapIndex.join("\n");
    }

    /**
     * Get the category sitemap
     * @returns {Promise<string>}
     */
    async getCategorySitemap(){
        const apiUrl = Config.get<string>("blog.url", process.env.API_URL);
        let sitemapIndex = [`<?xml version="1.0" encoding="UTF-8"?>`];//<?xml-stylesheet type="text/xsl" href="//andreferreira.com.br/main-sitemap.xsl"?>
        sitemapIndex.push(`<urlset xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance" xmlns:image="http://www.google.com/schemas/sitemap-image/1.1" xsi:schemaLocation="http://www.sitemaps.org/schemas/sitemap/0.9 http://www.sitemaps.org/schemas/sitemap/0.9/sitemap.xsd http://www.google.com/schemas/sitemap-image/1.1 http://www.google.com/schemas/sitemap-image/1.1/sitemap-image.xsd" xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">`);

        const CategoriesEntity = Repository.getEntity("CategoriesEntity");

        const categories = await Repository.findAll(CategoriesEntity, {
            sortBy: "updatedAt",
            sort: "desc",
            limit: 100000
        });

        if(categories){
            for(const category of categories.data){
                try{
                    sitemapIndex.push(`<url>`,
                        `<loc>${apiUrl}/category/${category.slug}</loc>`,
                        `<lastmod>${category.updatedAt.toISOString()}</lastmod>`,
                        `<changefreq>daily</changefreq>`,
                        `<priority>0.6</priority>`,
                    `</url>`);
                }catch(e){}
            }
        }

        sitemapIndex.push(`</urlset>`);
        sitemapIndex.push(`<!-- XML Sitemap generated by CMMV - cmmv.io -->`);

        return sitemapIndex.join("\n");
    }

    async getNewsSitemap(){
        const apiUrl = Config.get<string>("blog.url", process.env.API_URL);
        const publicationName = Config.get<string>("blog.title", "ProPlay News");
        const language = Config.get<string>("blog.language", "pt");
        let xml = [`<?xml version="1.0" encoding="UTF-8"?>`];
        xml.push(`<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:news="http://www.google.com/schemas/sitemap-news/0.9" xmlns:image="http://www.google.com/schemas/sitemap-image/1.1">`);

        const PostsEntity = Repository.getEntity("PostsEntity");
        const twoDaysAgo = new Date(Date.now() - 48 * 60 * 60 * 1000);

        const posts = await Repository.findAll(PostsEntity, {
            type: "post",
            status: "published",
            noindex: false,
            sortBy: "publishedAt",
            sort: "desc",
            limit: 100
        }, [], {
            select: ["publishedAt", "slug", "title", "featureImage", "featureImageAlt"]
        });

        if(posts){
            for(const post of posts.data){
                try{
                    const pubDate = new Date(post.publishedAt);
                    if(pubDate < twoDaysAgo) continue;

                    const featureImage: string | null =
                        typeof post.featureImage === "string" && post.featureImage.startsWith("http")
                            ? post.featureImage.replace(/&(?!amp;)/g, "&amp;")
                            : null;

                    const safeTitle = (post.title || '')
                        .replace(/&/g, '&amp;').replace(/</g, '&lt;')
                        .replace(/>/g, '&gt;').replace(/"/g, '&quot;');

                    xml.push(
                        `\t<url>`,
                            `\t\t<loc>${apiUrl}/post/${post.slug}</loc>`,
                            `\t\t<news:news>`,
                                `\t\t\t<news:publication>`,
                                    `\t\t\t\t<news:name>${publicationName}</news:name>`,
                                    `\t\t\t\t<news:language>${language}</news:language>`,
                                `\t\t\t</news:publication>`,
                                `\t\t\t<news:publication_date>${pubDate.toISOString()}</news:publication_date>`,
                                `\t\t\t<news:title>${safeTitle}</news:title>`,
                            `\t\t</news:news>`,
                            ...(featureImage ? [
                                `\t\t<image:image>`,
                                    `\t\t\t<image:loc>${featureImage}</image:loc>`,
                                `\t\t</image:image>`
                            ] : []),
                        `\t</url>`
                    );
                }catch(e){}
            }
        }

        xml.push(`</urlset>`);
        return xml.join("\n");
    }

    async getEsportsSitemap(){
        const apiUrl = Config.get<string>("blog.url", process.env.API_URL);
        let xml = [`<?xml version="1.0" encoding="UTF-8"?>`];
        xml.push(`<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">`);

        const now = new Date().toISOString();

        const staticPages = [
            { loc: '/noticias', freq: 'daily', priority: '0.9' },
            { loc: '/partidas', freq: 'hourly', priority: '0.8' },
            { loc: '/ranking', freq: 'daily', priority: '0.8' },
            { loc: '/jogadores', freq: 'daily', priority: '0.7' },
            { loc: '/free-agents', freq: 'daily', priority: '0.7' },
            { loc: '/campeonatos', freq: 'daily', priority: '0.7' },
        ];

        for (const p of staticPages) {
            xml.push(
                `\t<url>`,
                    `\t\t<loc>${apiUrl}${p.loc}</loc>`,
                    `\t\t<lastmod>${now}</lastmod>`,
                    `\t\t<changefreq>${p.freq}</changefreq>`,
                    `\t\t<priority>${p.priority}</priority>`,
                `\t</url>`
            );
        }

        try {
            const PlayersEntity = Repository.getEntity("EsportsPlayersEntity");
            const players = await Repository.findAll(PlayersEntity, {
                limit: 5000, sortBy: "updatedAt", sort: "desc"
            }, [], { select: ["slug", "updatedAt", "imageUrl", "currentTeamName"] });

            const StatsEntity = Repository.getEntity("EsportsPlayerStatsEntity");
            const statsResult = await Repository.findAll(StatsEntity, {
                limit: 50000
            }, [], { select: ["playerExternalId"] });
            const statsSet = new Set(
                (statsResult?.data || []).map((s: any) => s.playerExternalId)
            );

            const allPlayers = await Repository.findAll(PlayersEntity, {
                limit: 5000
            }, [], { select: ["externalId", "slug"] });
            const extIdBySlug = new Map(
                (allPlayers?.data || []).map((p: any) => [p.slug, p.externalId])
            );

            if (players?.data) {
                for (const p of players.data) {
                    try {
                        const hasImage = p.imageUrl && p.imageUrl !== '';
                        const hasTeam = p.currentTeamName && p.currentTeamName !== '';
                        const hasStats = statsSet.has(extIdBySlug.get(p.slug));
                        if (!hasImage && !hasTeam && !hasStats) continue;
                        const mod = p.updatedAt ? new Date(p.updatedAt).toISOString() : now;
                        xml.push(
                            `\t<url>`,
                                `\t\t<loc>${apiUrl}/jogador/${encodeURIComponent(p.slug)}</loc>`,
                                `\t\t<lastmod>${mod}</lastmod>`,
                                `\t\t<changefreq>weekly</changefreq>`,
                                `\t\t<priority>${hasStats ? '0.7' : '0.5'}</priority>`,
                            `\t</url>`
                        );
                    } catch(e) {}
                }
            }
        } catch(e) {}

        try {
            const TeamsEntity = Repository.getEntity("EsportsTeamsEntity");
            const teams = await Repository.findAll(TeamsEntity, {
                limit: 2000, sortBy: "updatedAt", sort: "desc"
            }, [], { select: ["slug", "updatedAt"] });

            if (teams?.data) {
                for (const t of teams.data) {
                    try {
                        const mod = t.updatedAt ? new Date(t.updatedAt).toISOString() : now;
                        xml.push(
                            `\t<url>`,
                                `\t\t<loc>${apiUrl}/time/${encodeURIComponent(t.slug)}</loc>`,
                                `\t\t<lastmod>${mod}</lastmod>`,
                                `\t\t<changefreq>weekly</changefreq>`,
                                `\t\t<priority>0.6</priority>`,
                            `\t</url>`
                        );
                    } catch(e) {}
                }
            }
        } catch(e) {}

        xml.push(`</urlset>`);
        xml.push(`<!-- XML Sitemap generated by CMMV - cmmv.io -->`);
        return xml.join("\n");
    }

    /**
     * Get the tags sitemap
     * @returns {Promise<string>}
     */
    async getTagsSitemap(){
        const apiUrl = Config.get<string>("blog.url", process.env.API_URL);
        let sitemapIndex = [`<?xml version="1.0" encoding="UTF-8"?>`];//<?xml-stylesheet type="text/xsl" href="//andreferreira.com.br/main-sitemap.xsl"?>
        sitemapIndex.push(`<urlset xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance" xmlns:image="http://www.google.com/schemas/sitemap-image/1.1" xsi:schemaLocation="http://www.sitemaps.org/schemas/sitemap/0.9 http://www.sitemaps.org/schemas/sitemap/0.9/sitemap.xsd http://www.google.com/schemas/sitemap-image/1.1 http://www.google.com/schemas/sitemap-image/1.1/sitemap-image.xsd" xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">`);

        const TagsEntity = Repository.getEntity("TagsEntity");

        const tags = await Repository.findAll(TagsEntity, {
            sortBy: "updatedAt",
            sort: "desc",
            limit: 100000
        }, [], {
            select: ["updatedAt", "slug"]
        });

        if(tags){
            for(const tag of tags.data){
                try{
                    sitemapIndex.push(`<url>`,
                        `<loc>${apiUrl}/tag/${tag.slug}</loc>`,
                        `<lastmod>${tag.updatedAt.toISOString()}</lastmod>`,
                        `<changefreq>weekly</changefreq>`,
                        `<priority>0.5</priority>`,
                    `</url>`);
                }catch(e){}
            }
        }

        sitemapIndex.push(`</urlset>`);
        sitemapIndex.push(`<!-- XML Sitemap generated by CMMV - cmmv.io -->`);

        return sitemapIndex.join("\n");
    }
}
