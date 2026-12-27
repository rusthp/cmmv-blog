import { Service, Logger, Cron } from '@cmmv/core';
import { Repository } from '@cmmv/repository';

const USER_AGENT = 'ProPlayNews/1.0 (https://proplaynews.com.br; admin@proplaynews.com.br)';
const RDY_BASE = 'https://rdy.gg';
const DRAFT5_BASE = 'https://draft5.gg';
const FETCH_TIMEOUT = 15000;
const DELAY_BETWEEN_REQUESTS = 3000;

@Service('blog_secondary_enrichment')
export class SecondaryEnrichmentService {
    private static readonly logger = new Logger('SecondaryEnrich');
    private static isRunning = false;
    private static rdyIdCache = new Map<string, number>();

    @Cron('30 */4 * * *')
    async cronEnrich() {
        const result = await this.enrichBatch(20);
        SecondaryEnrichmentService.logger.log(
            `[secondary] cron done: ${result.enriched} enriched, ${result.errors.length} errors`,
        );
    }

    async enrichBatch(limit = 20): Promise<{ enriched: number; errors: string[] }> {
        if (SecondaryEnrichmentService.isRunning) return { enriched: 0, errors: ['already running'] };
        SecondaryEnrichmentService.isRunning = true;

        try {
            return await this.doEnrichBatch(limit);
        } finally {
            SecondaryEnrichmentService.isRunning = false;
        }
    }

    private async doEnrichBatch(limit: number): Promise<{ enriched: number; errors: string[] }> {
        SecondaryEnrichmentService.logger.log(`[secondary] doEnrichBatch start, limit=${limit}`);
        const playerEntity = this.getEntity('EsportsPlayersEntity');
        const histEntity = this.getEntity('EsportsPlayerHistoryEntity');
        const statsEntity = this.getEntity('EsportsPlayerStatsEntity');
        if (!playerEntity || !histEntity || !statsEntity) {
            SecondaryEnrichmentService.logger.log('[secondary] entities not found!');
            return { enriched: 0, errors: ['entities not found'] };
        }

        if (SecondaryEnrichmentService.rdyIdCache.size === 0) {
            await this.buildRdyIdMapping();
        }
        SecondaryEnrichmentService.logger.log(`[secondary] rdyIdCache size=${SecondaryEnrichmentService.rdyIdCache.size}`);

        const players = await this.findPlayersNeedingEnrichment(playerEntity, histEntity, limit);
        SecondaryEnrichmentService.logger.log(
            `[secondary] found ${players.length} players: ${players.map((p: any) => p.nickname).join(', ')}`,
        );
        let enriched = 0;
        const errors: string[] = [];

        for (let i = 0; i < players.length; i++) {
            const player = players[i];
            if (i > 0) await this.delay(DELAY_BETWEEN_REQUESTS);

            try {
                const result = await this.enrichSinglePlayer(player, histEntity, statsEntity);
                if (result) enriched++;
            } catch (e: any) {
                errors.push(`${player.nickname}: ${e.message}`);
            }
        }

        return { enriched, errors };
    }

    private async findPlayersNeedingEnrichment(
        playerEntity: any,
        histEntity: any,
        limit: number,
    ): Promise<any[]> {
        const knownNicks = Array.from(SecondaryEnrichmentService.rdyIdCache.keys());

        const alreadyEnrichedRes = await Repository.findAll(histEntity, {
            dataSource: 'rdy.gg',
            limit: '10000',
        });
        const alreadyEnrichedIds = new Set<string>();
        for (const h of (alreadyEnrichedRes?.data || []) as any[]) {
            alreadyEnrichedIds.add(h.playerExternalId);
        }

        const draft5Res = await Repository.findAll(histEntity, {
            dataSource: 'draft5',
            limit: '10000',
        });
        for (const h of (draft5Res?.data || []) as any[]) {
            alreadyEnrichedIds.add(h.playerExternalId);
        }

        const csgoPlayers = await Repository.findAll(playerEntity, {
            game: 'csgo',
            limit: '5000',
            sortBy: 'createdAt',
            sort: 'DESC',
        });

        const knownSet = new Set(knownNicks);
        const withRdy: any[] = [];
        const withoutRdy: any[] = [];

        for (const p of (csgoPlayers?.data || []) as any[]) {
            if (alreadyEnrichedIds.has(p.externalId)) continue;
            const nick = (p.nickname || '').toLowerCase();
            if (knownSet.has(nick)) {
                withRdy.push(p);
            } else {
                withoutRdy.push(p);
            }
        }

        const players = withRdy.slice(0, limit);
        if (players.length < limit) {
            players.push(...withoutRdy.slice(0, limit - players.length));
        }

        return players;
    }

    private async enrichSinglePlayer(
        player: any,
        histEntity: any,
        statsEntity: any,
    ): Promise<boolean> {
        const nickname = player.nickname || player.slug;
        if (!nickname) return false;

        let historyEnriched = false;
        let statsEnriched = false;

        const rdyId = SecondaryEnrichmentService.rdyIdCache.get(nickname.toLowerCase());
        SecondaryEnrichmentService.logger.log(
            `[secondary] processing ${nickname} (ext=${player.externalId}) rdyId=${rdyId || 'none'}`,
        );

        if (rdyId) {
            try {
                const rdyData = await this.scrapeRdyProfile(rdyId);
                SecondaryEnrichmentService.logger.log(
                    `[secondary] rdy.gg ${nickname}: history=${rdyData?.teamHistory?.length || 0} maps=${rdyData?.stats?.mapsPlayed || 0}`,
                );
                if (rdyData) {
                    if (rdyData.teamHistory.length > 0) {
                        await this.replaceHistory(player.externalId, rdyData.teamHistory, player.game, histEntity);
                        historyEnriched = true;
                    }
                    if (rdyData.stats.mapsPlayed > 0) {
                        await this.upsertStats(player.externalId, player.game, rdyData.stats, rdyData.mapStats, statsEntity);
                        statsEnriched = true;
                    }
                }
            } catch (e: any) {
                SecondaryEnrichmentService.logger.log(`[secondary] rdy.gg error for ${nickname}: ${e.message}`);
            }
        }

        if (!historyEnriched) {
            try {
                const draft5Data = await this.scrapeDraft5Profile(nickname);
                SecondaryEnrichmentService.logger.log(
                    `[secondary] draft5 ${nickname}: history=${draft5Data?.teamHistory?.length || 0}`,
                );
                if (draft5Data && draft5Data.teamHistory.length > 0) {
                    await this.replaceHistory(player.externalId, draft5Data.teamHistory, player.game, histEntity);
                    historyEnriched = true;
                }
            } catch (e: any) {
                SecondaryEnrichmentService.logger.log(`[secondary] draft5 error for ${nickname}: ${e.message}`);
            }
        }

        if (historyEnriched || statsEnriched) {
            SecondaryEnrichmentService.logger.log(
                `[secondary] enriched ${nickname}: history=${historyEnriched} stats=${statsEnriched}`,
            );
        } else {
            SecondaryEnrichmentService.logger.log(`[secondary] no data for ${nickname}, marking checked`);
            await this.markPandascoreChecked(player.externalId, histEntity);
        }

        return historyEnriched || statsEnriched;
    }

    // ─── rdy.gg ID Mapping ─────────────────────────────────

    private async buildRdyIdMapping(): Promise<void> {
        SecondaryEnrichmentService.logger.log('[secondary] building rdy.gg ID mapping from listing pages...');

        for (let page = 1; page <= 5; page++) {
            try {
                const html = await this.fetchPage(`${RDY_BASE}/en/cs2/players?page=${page}`);
                if (!html) break;

                const nameRegex = /<a[^>]*href="[^"]*\/cs2\/players\/(\d+)"[^>]*>([^<]*)</g;
                let m: RegExpExecArray | null;
                while ((m = nameRegex.exec(html)) !== null) {
                    const id = parseInt(m[1], 10);
                    const name = m[2].trim();
                    if (name && id && !isNaN(id)) {
                        SecondaryEnrichmentService.rdyIdCache.set(name.toLowerCase(), id);
                    }
                }

                if (page > 1) await this.delay(2000);
            } catch (e: any) {
                SecondaryEnrichmentService.logger.log(`[secondary] rdy listing page ${page}: ${e.message}`);
                break;
            }
        }

        KNOWN_RDY_IDS.forEach((id, nick) => {
            SecondaryEnrichmentService.rdyIdCache.set(nick.toLowerCase(), id);
        });

        SecondaryEnrichmentService.logger.log(
            `[secondary] rdy.gg mapping: ${SecondaryEnrichmentService.rdyIdCache.size} players`,
        );
    }

    // ─── rdy.gg Profile Scraping ───────────────────────────

    private async scrapeRdyProfile(id: number): Promise<{
        teamHistory: Array<{ teamName: string; joinDate: string; leaveDate: string }>;
        stats: { kd: number; adr: number; hsPct: number; mapsPlayed: number; killsPerRound: number; deathsPerRound: number };
        mapStats: Array<{ map: string; kd: number; adr: number }>;
    } | null> {
        const html = await this.fetchPage(`${RDY_BASE}/en/cs2/players/${id}`);
        if (!html) return null;

        return {
            teamHistory: this.parseRdyTeamHistory(html),
            stats: this.parseRdyStats(html),
            mapStats: this.parseRdyMapStats(html),
        };
    }

    private parseRdyTeamHistory(html: string): Array<{ teamName: string; joinDate: string; leaveDate: string }> {
        const results: Array<{ teamName: string; joinDate: string; leaveDate: string }> = [];

        const entryRegex = /data-team-id="\d+">([^<]+)<\/div><\/a>(\d{2}\/\d{2}\/\d{4})(?:<!--\s*-->)?\s*[–—-]\s*(?:<!--\s*-->)?((?:\d{2}\/\d{2}\/\d{4})|(?:until now|até agora|present|ahora))/gi;
        let m: RegExpExecArray | null;
        while ((m = entryRegex.exec(html)) !== null) {
            const teamName = m[1].trim();
            const joinDate = this.parseRdyDate(m[2]);
            const leaveRaw = m[3].trim().toLowerCase();
            const leaveDate = (leaveRaw.includes('now') || leaveRaw.includes('agora') || leaveRaw.includes('present'))
                ? '' : this.parseRdyDate(m[3]);

            if (teamName && joinDate) {
                results.push({ teamName, joinDate, leaveDate });
            }
        }

        return results;
    }

    private parseRdyStats(html: string): { kd: number; adr: number; hsPct: number; mapsPlayed: number; killsPerRound: number; deathsPerRound: number } {
        const extract = (label: string): string | null => {
            const regex = new RegExp(label + '</div>[\\s\\S]*?<div[^>]*>([\\d.]+%?)</div>');
            const match = html.match(regex);
            return match ? match[1] : null;
        };

        const kd = extract('K/D');
        const adr = extract('ADR');
        const maps = extract('Maps played');
        const hs = extract('Headshot %');
        const kpr = extract('Kills / round');
        const dpr = extract('Deaths / round');

        return {
            kd: kd ? parseFloat(kd) : 0,
            adr: adr ? parseFloat(adr) : 0,
            hsPct: hs ? parseInt(hs, 10) : 0,
            mapsPlayed: maps ? parseInt(maps, 10) : 0,
            killsPerRound: kpr ? parseFloat(kpr) : 0,
            deathsPerRound: dpr ? parseFloat(dpr) : 0,
        };
    }

    private parseRdyMapStats(html: string): Array<{ map: string; kd: number; adr: number }> {
        const results: Array<{ map: string; kd: number; adr: number }> = [];
        const CS2_MAPS = ['Inferno', 'Mirage', 'Nuke', 'Dust2', 'Ancient', 'Anubis', 'Vertigo', 'Overpass', 'Cache', 'Train'];

        for (const mapName of CS2_MAPS) {
            const regex = new RegExp(
                mapName + '</div>[\\s\\S]*?<div[^>]*>([\\d.]+)</div>[\\s\\S]*?<div[^>]*>([\\d.]+)</div>',
            );
            const match = html.match(regex);
            if (match) {
                results.push({
                    map: mapName.toLowerCase(),
                    kd: parseFloat(match[1]),
                    adr: parseFloat(match[2]),
                });
            }
        }

        return results;
    }

    private parseRdyDate(raw: string): string {
        const m = raw.match(/(\d{2})\/(\d{2})\/(\d{4})/);
        if (!m) return '';
        return `${m[3]}-${m[2]}-${m[1]}`;
    }

    // ─── Draft5 Profile Scraping ───────────────────────────

    private async scrapeDraft5Profile(nickname: string): Promise<{
        teamHistory: Array<{ teamName: string; joinDate: string; leaveDate: string }>;
    } | null> {
        const searchResult = await this.searchDraft5Player(nickname);
        if (!searchResult) return null;

        const html = await this.fetchPage(`${DRAFT5_BASE}${searchResult}`);
        if (!html) return null;

        return { teamHistory: this.parseDraft5TeamHistory(html) };
    }

    private async searchDraft5Player(nickname: string): Promise<string | null> {
        const html = await this.fetchPage(
            `${DRAFT5_BASE}/pesquisa?q=${encodeURIComponent(nickname)}`,
        );
        if (!html) return null;

        const escaped = nickname.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
        const regex = new RegExp(`/jogador/\\d+-${escaped}(?=["\\'\\s?#])`, 'i');
        const match = html.match(regex);
        return match ? match[0] : null;
    }

    private parseDraft5TeamHistory(html: string): Array<{ teamName: string; joinDate: string; leaveDate: string }> {
        const results: Array<{ teamName: string; joinDate: string; leaveDate: string }> = [];

        const sectionMatch = html.match(/Hist[óo]rico de Equipe[\s\S]*?<table[\s\S]*?<\/table>/i);
        if (!sectionMatch) return results;
        const section = sectionMatch[0];

        const rowRegex = /<tr[^>]*>[\s\S]*?<\/tr>/gi;
        let rm: RegExpExecArray | null;
        while ((rm = rowRegex.exec(section)) !== null) {
            const row = rm[0];
            const cells = row.match(/<td[^>]*>([\s\S]*?)<\/td>/gi);
            if (!cells || cells.length < 4) continue;

            const teamMatch = cells[0].match(/>([^<]+)</);
            const joinMatch = cells[2].match(/(\d{2}\/\d{4})/);
            const leaveMatch = cells[3].match(/(\d{2}\/\d{4})|Atual/);

            if (!teamMatch || !joinMatch) continue;

            const teamName = teamMatch[1].trim();
            const joinDate = this.parseDraft5Date(joinMatch[1]);
            const leaveRaw = leaveMatch ? leaveMatch[0].trim() : 'Atual';
            const leaveDate = leaveRaw === 'Atual' ? '' : this.parseDraft5Date(leaveRaw);

            if (teamName && joinDate) {
                results.push({ teamName, joinDate, leaveDate });
            }
        }

        return results;
    }

    private parseDraft5Date(raw: string): string {
        const m = raw.match(/(\d{2})\/(\d{4})/);
        if (!m) return '';
        return `${m[2]}-${m[1]}-01`;
    }

    // ─── DB Operations ─────────────────────────────────────

    private async replaceHistory(
        playerExternalId: string,
        history: Array<{ teamName: string; joinDate: string; leaveDate: string }>,
        game: string,
        histEntity: any,
    ): Promise<void> {
        const existing = await Repository.findAll(histEntity, {
            playerExternalId,
            limit: '200',
        });

        if (existing?.data) {
            for (const h of existing.data as any[]) {
                if (h.dataSource === 'pandascore' || h.dataSource === 'pandascore_checked') {
                    await Repository.delete(histEntity, { id: h.id });
                }
            }
        }

        for (const h of history) {
            const teamSlug = h.teamName.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '');
            await Repository.insert(histEntity, {
                playerExternalId,
                teamExternalId: teamSlug,
                teamName: h.teamName,
                teamLogo: '',
                game,
                joinDate: h.joinDate,
                leaveDate: h.leaveDate,
                role: '',
                eventType: h.leaveDate ? 'left' : 'joined',
                dataSource: 'rdy_gg',
            });
        }
    }

    private async upsertStats(
        playerExternalId: string,
        game: string,
        stats: { kd: number; adr: number; hsPct: number; mapsPlayed: number; killsPerRound: number; deathsPerRound: number },
        mapStats: Array<{ map: string; kd: number; adr: number }>,
        statsEntity: any,
    ): Promise<void> {
        const period = 'last_6_months';
        const existing = await Repository.findOne(statsEntity, {
            playerExternalId,
            period,
            dataSource: 'rdy_gg',
        });

        const data: Record<string, any> = {
            playerExternalId,
            game,
            period,
            dataSource: 'rdy_gg',
            kd: stats.kd || null,
            adr: stats.adr || null,
            headshotPct: stats.hsPct ? stats.hsPct / 100 : null,
            mapsPlayed: stats.mapsPlayed,
            killsPerRound: stats.killsPerRound || null,
            deathsPerRound: stats.deathsPerRound || null,
            mapStatsJson: mapStats.length > 0 ? JSON.stringify(mapStats) : null,
            snapshotDate: new Date().toISOString().split('T')[0],
        };

        if (existing) {
            await Repository.update(statsEntity, { id: (existing as any).id }, data);
        } else {
            await Repository.insert(statsEntity, data);
        }
    }

    private async markPandascoreChecked(playerExternalId: string, histEntity: any): Promise<void> {
        const existing = await Repository.findAll(histEntity, {
            playerExternalId,
            dataSource: 'pandascore',
            limit: '100',
        });
        for (const h of (existing?.data || []) as any[]) {
            await Repository.update(histEntity, { id: h.id }, { dataSource: 'pandascore_checked' });
        }
    }

    // ─── HTTP ──────────────────────────────────────────────

    private async fetchPage(url: string): Promise<string | null> {
        try {
            const res = await fetch(url, {
                headers: {
                    'User-Agent': USER_AGENT,
                    'Accept': 'text/html,application/xhtml+xml',
                    'Accept-Language': 'en-US,en;q=0.9',
                },
                signal: AbortSignal.timeout(FETCH_TIMEOUT),
            });

            if (!res.ok) {
                if (res.status === 429) {
                    SecondaryEnrichmentService.logger.log(`[secondary] 429 rate limited: ${url}`);
                    return null;
                }
                return null;
            }

            return await res.text();
        } catch (e: any) {
            SecondaryEnrichmentService.logger.log(`[secondary] fetch failed ${url}: ${e.message}`);
            return null;
        }
    }

    private delay(ms: number): Promise<void> {
        return new Promise(r => setTimeout(r, ms));
    }

    private getEntity(name: string): any {
        try { return Repository.getEntity(name); } catch { return null; }
    }
}

const KNOWN_RDY_IDS = new Map<string, number>([
    ['zywoo', 108],
    ['m0nesy', 242],
    ['donk', 2024],
    ['insani', 1704],
    ['molodoy', 17941],
    ['w0nderful', 258],
    ['fl4mus', 1399],
    ['kscerato', 71],
    ['magnojez', 6340],
    ['staehr', 2133],
    ['910', 14313],
    ['xertion', 1962],
    ['dumau', 34],
    ['flamez', 547],
    ['krabeni', 6357],
    ['kyousuke', 17348],
    ['latto', 49],
    ['nertz', 1319],
    ['phzy', 233],
    ['yekindar', 52],
    ['blamef', 642],
    ['blitz', 1219],
    ['dem0n', 6133],
    ['makazze', 6868],
    ['aleksib', 572],
    ['s1mple', 7],
    ['fallen', 1],
    ['niko', 182],
    ['device', 150],
    ['ropz', 2062],
    ['karrigan', 544],
    ['electronic', 240],
    ['sh1ro', 262],
    ['ax1le', 263],
    ['hobbit', 251],
    ['twistzz', 2075],
    ['rain', 177],
    ['broky', 2096],
    ['frozen', 2097],
    ['hunter', 183],
    ['monesy', 242],
    ['spinx', 6341],
    ['perfecto', 1398],
    ['bit', 258],
    ['jl', 2112],
    ['im', 1332],
    ['art', 29],
    ['yuurih', 32],
    ['chelo', 33],
    ['vini', 54],
    ['brehze', 2063],
    ['jks', 2064],
    ['stewie2k', 2061],
    ['jw', 149],
    ['magisk', 148],
    ['autimatic', 2060],
    ['tabsen', 643],
    ['siuhy', 6339],
    ['degster', 6340],
    ['b1t', 1400],
]);
