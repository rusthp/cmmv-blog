import { Service, Logger, Config, Cron } from '@cmmv/core';
import { Repository } from '@cmmv/repository';

const CITO_BASE = 'https://api.citoapi.com/api/v1';

const GAME_ENDPOINTS: Record<string, { search: string; stats: string }> = {
    csgo:      { search: 'cs2/search',        stats: 'cs2/players/{slug}/stats' },
    lol:       { search: 'lol/search',         stats: 'lol/players/{slug}/stats' },
    dota2:     { search: 'dota2/search',       stats: 'dota2/players/{slug}/stats' },
};

@Service('blog_cito_stats')
export class CitoStatsService {
    private static readonly logger = new Logger('CitoStats');
    private static isRunning = false;

    private get apiKey(): string {
        return Config.get<string>('blog.citoApiKey', '') || process.env.CITO_API_KEY || '';
    }

    @Cron('15 */6 * * *')
    async cronEnrich() {
        await this.enrichAll();
    }

    async enrichAll(): Promise<{ enriched: number; errors: number; skipped: number }> {
        if (!this.apiKey) {
            CitoStatsService.logger.log('[cito] API key not configured, skipping');
            return { enriched: 0, errors: 0, skipped: 0 };
        }
        if (CitoStatsService.isRunning) return { enriched: 0, errors: 0, skipped: 0 };
        CitoStatsService.isRunning = true;

        let enriched = 0, errors = 0, skipped = 0;

        try {
            const playerEntity = this.getEntity('EsportsPlayersEntity');
            const statsEntity = this.getEntity('EsportsPlayerStatsEntity');
            if (!playerEntity || !statsEntity) return { enriched: 0, errors: 0, skipped: 0 };

            let offset = 0;
            const today = new Date().toISOString().split('T')[0];

            while (true) {
                const batch = await Repository.findAll(playerEntity, {
                    active: true,
                    limit: '100',
                    offset: String(offset),
                });
                const players: any[] = batch?.data || [];
                if (players.length === 0) break;

                for (const player of players) {
                    try {
                        const endpoints = GAME_ENDPOINTS[player.game];
                        if (!endpoints) { skipped++; continue; }

                        const existing = await Repository.findOne(statsEntity, {
                            playerExternalId: player.externalId,
                            dataSource: 'cito',
                            period: 'all_time',
                        });

                        if (existing && this.isRecent((existing as any).snapshotDate, 7)) {
                            skipped++;
                            continue;
                        }

                        const stats = await this.fetchPlayerStats(
                            player.nickname, player.slug, player.game, endpoints,
                        );

                        if (!stats) { skipped++; continue; }

                        const data = this.mapToEntity(stats, player, today);

                        if (existing) {
                            await Repository.update(statsEntity, { id: (existing as any).id }, data);
                        } else {
                            await Repository.insert(statsEntity, data);
                        }

                        enriched++;
                        await this.sleep(250);
                    } catch (e: any) {
                        errors++;
                        CitoStatsService.logger.log(
                            `[cito] Error enriching ${player.nickname}: ${e.message}`,
                        );
                    }
                }

                if (players.length < 100) break;
                offset += 100;
            }

            CitoStatsService.logger.log(
                `[cito] Enrichment done: ${enriched} enriched, ${errors} errors, ${skipped} skipped`,
            );
        } finally {
            CitoStatsService.isRunning = false;
        }

        return { enriched, errors, skipped };
    }

    private async fetchPlayerStats(
        nickname: string,
        slug: string,
        game: string,
        endpoints: { search: string; stats: string },
    ): Promise<any | null> {
        const searchResult = await this.citoGet(endpoints.search, { q: nickname });
        if (!searchResult) return null;

        const { citoSlug, searchHit } = this.extractCitoHit(searchResult, nickname, slug, game);
        if (!citoSlug) return null;

        const statsPath = endpoints.stats.replace('{slug}', encodeURIComponent(citoSlug));
        const stats = await this.citoGet(statsPath, {});
        const searchFallback = searchHit?.careerStats || {};
        return stats
            ? { ...stats, _game: game, _citoSlug: citoSlug, _searchFallback: searchFallback }
            : null;
    }

    private extractCitoHit(
        result: any, nickname: string, slug: string, game: string,
    ): { citoSlug: string | null; searchHit: any } {
        const nick = nickname.toLowerCase();
        const sl = slug.toLowerCase();
        let hit: any = null;

        if (game === 'csgo') {
            const players: any[] = result.players || [];
            hit = players.find((p: any) =>
                (p.nickname || '').toLowerCase() === nick ||
                (p.slug || '').toLowerCase() === sl
            );
        } else if (game === 'valorant') {
            const players: any[] = result.players || [];
            hit = players.find((p: any) =>
                (p.handle || '').toLowerCase() === nick
            );
        } else {
            const players: any[] = result.players || [];
            hit = players.find((p: any) =>
                (p.nickname || p.name || '').toLowerCase() === nick ||
                (p.slug || '').toLowerCase() === sl
            );
        }

        const citoSlug = hit?.slug || hit?.id || hit?.player_id || null;
        return { citoSlug, searchHit: hit };
    }

    private mapToEntity(stats: any, player: any, today: string): Record<string, any> {
        const game: string = stats._game;
        const base: Record<string, any> = {
            playerExternalId: player.externalId,
            game: player.game,
            period: 'all_time',
            dataSource: 'cito',
            snapshotDate: today,
        };

        if (game === 'csgo') return this.mapCs2(stats, base);
        if (game === 'lol') return this.mapLol(stats, base);
        if (game === 'dota2') return this.mapDota2(stats, base);
        return base;
    }

    private mapCs2(stats: any, base: Record<string, any>): Record<string, any> {
        const totals = stats.totals || {};
        const rows: any[] = stats.rows || [];
        const mapsPlayed = stats.maps || rows.length || 0;

        if (mapsPlayed === 0 && !totals.kills) return base;

        const totalKills = totals.kills || 0;
        const totalDeaths = totals.deaths || 0;

        const avgFromRows = (key: string) => {
            const vals = rows.filter((r: any) => r[key] != null);
            if (vals.length === 0) return undefined;
            return vals.reduce((s: number, r: any) => s + r[key], 0) / vals.length;
        };

        const fallback = stats._searchFallback || {};
        const rating = avgFromRows('rating') ?? fallback.rating ?? fallback.lastKnownRating;
        const adr = avgFromRows('adr');
        const kast = avgFromRows('kast');
        const clutches = stats.clutches || {};

        return {
            ...base,
            rating: rating != null ? Math.round(rating * 100) / 100 : undefined,
            mapsPlayed,
            matchesPlayed: totals.matches || 0,
            kd: totalDeaths > 0 ? Math.round((totalKills / totalDeaths) * 100) / 100 : 0,
            adr: adr != null ? Math.round(adr * 10) / 10 : undefined,
            kast: kast != null ? Math.round(kast * 1000) / 10 : undefined,
            headshotPct: totals.headshotPercentMapAverage != null
                ? Math.round(totals.headshotPercentMapAverage * 1000) / 10
                : totals.headshotPercent != null
                    ? Math.round(totals.headshotPercent * 1000) / 10
                    : undefined,
            totalKills,
            totalDeaths,
            totalAssists: totals.assists || 0,
            openingKillPct: totals.openingKills != null && mapsPlayed > 0
                ? Math.round((totals.openingKills / mapsPlayed) * 100) / 100
                : undefined,
            clutchPct: clutches.winPercent != null
                ? Math.round(clutches.winPercent * 10) / 10
                : undefined,
        };
    }

    private mapLol(stats: any, base: Record<string, any>): Record<string, any> {
        return {
            ...base,
            matchesPlayed: stats.gamesPlayed || 0,
            matchesWon: stats.wins || 0,
            winRate: stats.winRate != null
                ? Math.round(stats.winRate * 1000) / 10
                : 0,
            kda: stats.avgKda != null
                ? Math.round(stats.avgKda * 100) / 100
                : undefined,
            csPerMin: stats.avgCsPerMin != null
                ? Math.round(stats.avgCsPerMin * 10) / 10
                : undefined,
            dmgPerMin: stats.avgDamagePerMin != null
                ? Math.round(stats.avgDamagePerMin)
                : undefined,
            visionScore: stats.avgVisionScore != null
                ? Math.round(stats.avgVisionScore * 10) / 10
                : undefined,
            killParticipation: stats.killParticipation != null
                ? Math.round(stats.killParticipation * 1000) / 10
                : undefined,
        };
    }

    private mapDota2(stats: any, base: Record<string, any>): Record<string, any> {
        const raw = stats.rawStats || stats.raw_stats || {};
        const games = stats.games || raw.games || 0;
        if (games === 0 && !raw.kda) return base;

        const fallback = stats._searchFallback || {};
        return {
            ...base,
            matchesPlayed: games,
            matchesWon: raw.wins || stats.wins || 0,
            winRate: games > 0 && (raw.wins || stats.wins)
                ? Math.round(((raw.wins || stats.wins) / games) * 1000) / 10
                : undefined,
            kda: raw.kda != null ? Math.round(raw.kda * 100) / 100
                : fallback.kda != null ? Math.round(fallback.kda * 100) / 100
                : undefined,
            goldPerMin: raw.gpm != null ? Math.round(raw.gpm)
                : raw.gold_per_min != null ? Math.round(raw.gold_per_min)
                : undefined,
            dmgPerMin: raw.xpm != null ? Math.round(raw.xpm)
                : raw.xp_per_min != null ? Math.round(raw.xp_per_min)
                : undefined,
        };
    }

    private isRecent(dateStr: string, days: number): boolean {
        if (!dateStr) return false;
        const diff = Date.now() - new Date(dateStr).getTime();
        return diff < days * 86_400_000;
    }

    private async citoGet(capability: string, params: Record<string, any>): Promise<any | null> {
        const url = new URL(`${CITO_BASE}/${capability}`);
        for (const [k, v] of Object.entries(params)) {
            if (v != null) url.searchParams.set(k, String(v));
        }

        try {
            const resp = await fetch(url.toString(), {
                headers: { 'x-api-key': this.apiKey, Accept: 'application/json' },
                signal: AbortSignal.timeout(15_000),
            });

            if (!resp.ok) {
                CitoStatsService.logger.log(`[cito] API ${resp.status} for ${capability}`);
                return null;
            }

            const json = await resp.json();
            return json?.data ?? json;
        } catch (e: any) {
            CitoStatsService.logger.log(`[cito] fetch error ${capability}: ${e.message}`);
            return null;
        }
    }

    private sleep(ms: number): Promise<void> {
        return new Promise(r => setTimeout(r, ms));
    }

    private getEntity(name: string): any {
        try { return Repository.getEntity(name); } catch { return null; }
    }
}
