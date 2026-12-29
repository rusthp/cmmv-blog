import { Service, Logger, Config, Cron } from '@cmmv/core';
import { Repository } from '@cmmv/repository';

/**
 * HLTV player ID mapping — nickname (lowercase) → HLTV numeric ID.
 * URL format: https://www.hltv.org/stats/players/{id}/{nickname}
 */
const HLTV_PLAYER_IDS: Record<string, number> = {
    // NaVi
    s1mple: 7998,
    b1t: 18987,
    aleksib: 10671,
    'w0nderful': 20127,
    im: 19261,
    electronic: 8918,
    perfecto: 16947,
    // FURIA
    fallen: 2023,
    kscerato: 15631,
    yuurih: 15632,
    yekindar: 13915,
    molodoy: 24144,
    art: 18457,
    // FaZe
    karrigan: 429,
    rain: 8183,
    broky: 18053,
    ropz: 11816,
    frozen: 15631,
    jboen: 22866,
    // G2
    niko: 3741,
    hunter: 2757,
    monesy: 20127,
    r1nkle: 20425,
    // Vitality
    zywoo: 11893,
    flamez: 15469,
    spinx: 17550,
    // MOUZ
    torzsi: 18072,
    xertion: 17742,
    // Spirit
    chopper: 6399,
    sh1ro: 16920,
    donk: 21585,
    magixx: 18782,
    zont1x: 21574,
    // Heroic
    brollan: 14960,
    susp: 20529,
    nilo: 20531,
    chr1zn: 23277,
    martinezsa: 23715,
    // Astralis
    siuhy: 17781,
    hooxi: 10695,
    cmtry: 24223,
    phzy: 23178,
    // BIG
    tabsen: 4494,
    blamef: 15165,
    faven: 17564,
    jdc: 18779,
    gr1ks: 24097,
    // Eternal Fire
    xantares: 7938,
    wicadia: 19673,
    calyx: 9662,
    // Virtus.pro
    mir: 11800,
    b1st: 20569,
    patsi: 15454,
    // MIBR
    insani: 20118,
    nqz: 19694,
    tomaszin: 18655,
    venomzera: 24210,
    lnz: 15163,
    // 9z
    dgt: 15878,
    meyern: 14504,
    luchov: 17093,
    max: 19371,
    history: 15957,
    // SAW
    mutiris: 1225,
    ewjerkz: 22284,
    story: 20804,
    nopeej: 22791,
    // GamerLegion
    rez: 9960,
    fl4mus: 20527,
    hypex: 22873,
    shalfey: 19404,
    tauson: 18763,
    // Monte
    sdy: 10420,
    br0: 23296,
    cypher: 15503,
    mantuu: 16218,
    // OG
    cadian: 7964,
    bodyy: 9459,
    // paiN
    biguzera: 19189,
    kauez: 18610,
    nekiz: 18229,
    // Liquid
    elige: 8738,
    naf: 8520,
    yekindar2: 13915,
    skullz: 18540,
    // BC.Game (s1mple's current team)
    magisk: 9032,
    senzu: 20903,
    mzinho: 21001,
    asap: 18545,
    // Other notable players
    device: 7592,
    dupreeh: 7398,
    glaive: 7412,
    xyp9x: 4954,
    stavn: 10994,
    twistzz: 10394,
    jame: 13776,
    ax1le: 18990,
    hobbit: 5765,
    es3tag: 8611,
    k0nfig: 9078,
    syrson: 16206,
    regali: 23451,
    jotta: 22295,
    mistem: 24213,
    coldzera: 9216,
    fer: 2922,
    chelo: 16419,
    // Fnatic
    // NiP
    // etc — extend as needed
};

interface HltvParsedStats {
    rating: number | null;
    ratingVersion: string;
    tRating: number | null;
    ctRating: number | null;
    dpr: number | null;
    kast: number | null;
    adr: number | null;
    kpr: number | null;
    mapsPlayed: number | null;
    firepowerScore: number | null;
    openingScore: number | null;
    tradingScore: number | null;
    closingScore: number | null;
    snipingScore: number | null;
}

@Service('blog_hltv_stats')
export class HltvStatsService {
    private static readonly logger = new Logger('HltvStats');
    private static isRunning = false;

    static log(msg: string) {
        try { HltvStatsService.logger.log(msg); } catch {}
    }

    @Cron('15 3 * * 1')
    async cronEnrich() {
        HltvStatsService.log('[hltv-stats] Starting weekly enrichment...');
        await this.enrichBatch(30);
    }

    async enrichBatch(limit: number = 30): Promise<{ enriched: number; errors: number; skipped: number }> {
        if (HltvStatsService.isRunning) return { enriched: 0, errors: 0, skipped: 0 };
        HltvStatsService.isRunning = true;

        let enriched = 0;
        let errors = 0;
        let skipped = 0;

        try {
            const playerEntity = this.getEntity('EsportsPlayersEntity');
            const statsEntity = this.getEntity('EsportsPlayerStatsEntity');
            if (!playerEntity || !statsEntity) return { enriched: 0, errors: 0, skipped: 0 };

            const candidates = await this.findCandidates(playerEntity, statsEntity, limit);
            HltvStatsService.log(`[hltv-stats] Found ${candidates.length} candidates for enrichment`);

            for (const player of candidates) {
                const nickname = (player.nickname || '').toLowerCase();
                const hltvId = this.resolveHltvId(player);
                if (!hltvId) {
                    skipped++;
                    continue;
                }

                try {
                    const markdown = await this.fetchPlayerStats(hltvId, nickname);
                    if (!markdown) {
                        skipped++;
                        continue;
                    }

                    const parsed = this.parseStatsMarkdown(markdown);
                    if (!parsed.rating && !parsed.adr && !parsed.kpr) {
                        skipped++;
                        continue;
                    }

                    await this.upsertStats(statsEntity, player.externalId, player.game, parsed);
                    enriched++;
                    HltvStatsService.log(`[hltv-stats] Enriched ${player.nickname}: rating=${parsed.rating}, adr=${parsed.adr}`);

                    await this.delay(3000 + Math.random() * 2000);
                } catch (e: any) {
                    errors++;
                    HltvStatsService.log(`[hltv-stats] Error enriching ${player.nickname}: ${e.message}`);
                }
            }
        } finally {
            HltvStatsService.isRunning = false;
        }

        HltvStatsService.log(`[hltv-stats] Batch complete: ${enriched} enriched, ${errors} errors, ${skipped} skipped`);
        return { enriched, errors, skipped };
    }

    async enrichSinglePlayer(nickname: string, player?: any): Promise<HltvParsedStats | null> {
        const hltvId = player
            ? this.resolveHltvId(player)
            : HLTV_PLAYER_IDS[nickname.toLowerCase()];
        if (!hltvId) return null;

        const markdown = await this.fetchPlayerStats(hltvId, nickname.toLowerCase());
        if (!markdown) return null;

        return this.parseStatsMarkdown(markdown);
    }

    async insertFromMarkdown(
        playerExternalId: string,
        game: string,
        markdown: string,
        period: string = 'all_time',
    ): Promise<boolean> {
        const statsEntity = this.getEntity('EsportsPlayerStatsEntity');
        if (!statsEntity) return false;

        const parsed = this.parseStatsMarkdown(markdown);
        if (!parsed.rating && !parsed.adr && !parsed.kpr) return false;

        await this.upsertStats(statsEntity, playerExternalId, game, parsed, period);
        return true;
    }

    // ─── Parsing ─────────────────────────────────────────────────

    parseStatsMarkdown(markdown: string): HltvParsedStats {
        const result: HltvParsedStats = {
            rating: null, ratingVersion: '1.0',
            tRating: null, ctRating: null,
            dpr: null, kast: null, adr: null, kpr: null,
            mapsPlayed: null,
            firepowerScore: null, openingScore: null,
            tradingScore: null, closingScore: null, snipingScore: null,
        };

        const num = (pattern: RegExp): number | null => {
            const m = markdown.match(pattern);
            if (!m) return null;
            const v = parseFloat(m[1]);
            return isNaN(v) ? null : v;
        };

        // Maps played — "1,961 maps" or "1961 maps"
        const mapsMatch = markdown.match(/([\d,]+)\s+maps\b/);
        if (mapsMatch) result.mapsPlayed = parseInt(mapsMatch[1].replace(/,/g, ''));

        // Rating — "1.23\n\nRating 1.0" pattern
        const ratingMatch = markdown.match(/([\d.]+)\s*\n+\s*Rating\s+(\d\.\d)/);
        if (ratingMatch) {
            result.rating = parseFloat(ratingMatch[1]);
            result.ratingVersion = ratingMatch[2];
        }

        // T Rating — "1.14\n\nT Rating"
        const tRatingMatch = markdown.match(/([\d.]+)\s*\n+\s*T Rating/);
        if (tRatingMatch) result.tRating = parseFloat(tRatingMatch[1]);

        // CT Rating — "1.32\n\nCT Rating"
        const ctRatingMatch = markdown.match(/([\d.]+)\s*\n+\s*CT Rating/);
        if (ctRatingMatch) result.ctRating = parseFloat(ctRatingMatch[1]);

        // DPR — "0.63\n\nDPR"
        const dprMatch = markdown.match(/([\d.]+)\s*\n+\s*DPR\b/);
        if (dprMatch) result.dpr = parseFloat(dprMatch[1]);

        // KAST — "74.0%\n\nKAST"
        const kastMatch = markdown.match(/([\d.]+)%\s*\n+\s*KAST\b/);
        if (kastMatch) result.kast = parseFloat(kastMatch[1]);

        // ADR — "84.6\n\nADR"
        const adrMatch = markdown.match(/([\d.]+)\s*\n+\s*ADR\b/);
        if (adrMatch) result.adr = parseFloat(adrMatch[1]);

        // KPR — "0.84\n\nKPR"
        const kprMatch = markdown.match(/([\d.]+)\s*\n+\s*KPR\b/);
        if (kprMatch) result.kpr = parseFloat(kprMatch[1]);

        // Scores — "76/100\n\nFirepower"
        const scorePattern = (label: string): number | null => {
            const m = markdown.match(new RegExp(`(\\d+)/100\\s*\\n+\\s*${label}\\b`));
            return m ? parseInt(m[1]) : null;
        };

        result.firepowerScore = scorePattern('Firepower');
        result.openingScore = scorePattern('Opening');
        result.tradingScore = scorePattern('Trading');
        result.closingScore = scorePattern('Closing');
        result.snipingScore = scorePattern('Sniping');

        return result;
    }

    // ─── DB ──────────────────────────────────────────────────────

    private resolveHltvId(player: any): number | null {
        const nickname = (player.nickname || '').toLowerCase();
        const dictId = HLTV_PLAYER_IDS[nickname];
        if (dictId) return dictId;

        if (player.externalIds) {
            try {
                const ids = typeof player.externalIds === 'string'
                    ? JSON.parse(player.externalIds)
                    : player.externalIds;
                if (ids?.hltv) return Number(ids.hltv);
            } catch {}
        }

        return null;
    }

    private async findCandidates(
        playerEntity: any,
        statsEntity: any,
        limit: number,
    ): Promise<any[]> {
        const allPlayers = await Repository.findAll(playerEntity, {
            game: 'csgo',
            active: true,
            limit: '500',
            sortBy: 'nickname',
            sort: 'ASC',
        });

        const rows: any[] = allPlayers?.data || [];
        const candidates: any[] = [];

        for (const p of rows) {
            if (!this.resolveHltvId(p)) continue;

            const existing = await Repository.findOne(statsEntity, {
                playerExternalId: p.externalId,
                dataSource: 'hltv',
            });

            if (!existing || !(existing as any).rating) {
                candidates.push(p);
            }

            if (candidates.length >= limit) break;
        }

        return candidates;
    }

    private async upsertStats(
        statsEntity: any,
        playerExternalId: string,
        game: string,
        parsed: HltvParsedStats,
        period: string = 'all_time',
    ): Promise<void> {
        const today = new Date().toISOString().split('T')[0];

        const data: Record<string, any> = {
            playerExternalId,
            game,
            period,
            dataSource: 'hltv',
            snapshotDate: today,
        };

        if (parsed.rating !== null) data.rating = parsed.rating;
        if (parsed.adr !== null) data.adr = parsed.adr;
        if (parsed.kast !== null) data.kast = parsed.kast;
        if (parsed.kpr !== null) data.killsPerRound = parsed.kpr;
        if (parsed.dpr !== null) data.deathsPerRound = parsed.dpr;
        if (parsed.mapsPlayed !== null) data.mapsPlayed = parsed.mapsPlayed;

        if (parsed.kpr !== null && parsed.dpr !== null && parsed.dpr > 0) {
            data.kd = Math.round((parsed.kpr / parsed.dpr) * 100) / 100;
        }

        // Store HLTV-specific scores in mapStatsJson
        const hltvScores: Record<string, any> = {};
        if (parsed.firepowerScore !== null) hltvScores.firepower = parsed.firepowerScore;
        if (parsed.openingScore !== null) hltvScores.opening = parsed.openingScore;
        if (parsed.tradingScore !== null) hltvScores.trading = parsed.tradingScore;
        if (parsed.closingScore !== null) hltvScores.closing = parsed.closingScore;
        if (parsed.snipingScore !== null) hltvScores.sniping = parsed.snipingScore;
        if (parsed.tRating !== null) hltvScores.tRating = parsed.tRating;
        if (parsed.ctRating !== null) hltvScores.ctRating = parsed.ctRating;
        if (parsed.ratingVersion) hltvScores.ratingVersion = parsed.ratingVersion;

        if (Object.keys(hltvScores).length > 0) {
            data.mapStatsJson = JSON.stringify(hltvScores);
        }

        const existing = await Repository.findOne(statsEntity, {
            playerExternalId,
            period,
            dataSource: 'hltv',
        });

        if (existing) {
            await Repository.update(statsEntity, { id: (existing as any).id }, data);
        } else {
            await Repository.insert(statsEntity, data);
        }
    }

    // ─── HTTP (direct, may fail due to Cloudflare) ───────────────

    private async fetchPlayerStats(hltvId: number, nickname: string): Promise<string | null> {
        const url = `https://www.hltv.org/stats/players/${hltvId}/${nickname}`;

        try {
            const res = await fetch(url, {
                headers: {
                    'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36',
                    'Accept': 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8',
                    'Accept-Language': 'en-US,en;q=0.9',
                },
            });

            if (!res.ok) return null;

            const text = await res.text();
            if (text.includes('Just a moment') || text.length < 1000) return null;

            return text;
        } catch {
            return null;
        }
    }

    private getEntity(name: string): any {
        try { return Repository.getEntity(name); } catch { return null; }
    }

    private delay(ms: number): Promise<void> {
        return new Promise(r => setTimeout(r, ms));
    }
}
