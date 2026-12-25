import { Service, Logger, Config, Cron } from '@cmmv/core';
import { Repository } from '@cmmv/repository';

const CITO_BASE = 'https://citoapi.com/api';

const GAME_ENDPOINTS: Record<string, { search: string; stats: string }> = {
    csgo:      { search: 'cs2/search',        stats: 'cs2/player-stats' },
    valorant:  { search: 'valorant/players',   stats: 'valorant/player-matches' },
    lol:       { search: 'lol/search',         stats: 'lol/player-stats' },
    dota2:     { search: 'dota2/search',       stats: 'dota2/player-stats' },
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
                        await this.sleep(500);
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

        const citoSlug = this.extractCitoSlug(searchResult, nickname, slug, game);
        if (!citoSlug) return null;

        const stats = await this.citoGet(endpoints.stats, { player: citoSlug });
        return stats ? { ...stats, _game: game, _citoSlug: citoSlug } : null;
    }

    private extractCitoSlug(
        result: any, nickname: string, slug: string, game: string,
    ): string | null {
        const nick = nickname.toLowerCase();
        const sl = slug.toLowerCase();

        if (game === 'csgo') {
            const players: any[] = result.players || [];
            const hit = players.find((p: any) =>
                (p.nickname || '').toLowerCase() === nick ||
                (p.slug || '').toLowerCase() === sl
            );
            return hit?.slug || hit?.id || null;
        }

        if (game === 'valorant') {
            const players: any[] = result.players || [];
            const hit = players.find((p: any) =>
                (p.handle || '').toLowerCase() === nick
            );
            return hit?.slug || hit?.player_id || null;
        }

        // lol, dota2
        const players: any[] = result.players || [];
        const hit = players.find((p: any) =>
            (p.nickname || p.name || '').toLowerCase() === nick ||
            (p.slug || '').toLowerCase() === sl
        );
        return hit?.slug || hit?.id || null;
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
        const maps: any[] = stats.maps || [];
        if (maps.length === 0) return base;

        const len = maps.length;
        const sum = (key: string) => maps.reduce((s: number, m: any) => s + (m[key] || 0), 0);
        const avg = (key: string) => sum(key) / len;

        const totalKills = sum('kills');
        const totalDeaths = sum('deaths');

        return {
            ...base,
            rating: Math.round(avg('rating') * 100) / 100,
            mapsPlayed: len,
            kd: totalDeaths > 0 ? Math.round((totalKills / totalDeaths) * 100) / 100 : 0,
            adr: Math.round(avg('adr') * 10) / 10,
            kast: Math.round(avg('kast') * 1000) / 10,
            headshotPct: Math.round(avg('headshotPercent') * 1000) / 10,
            totalKills,
            totalDeaths,
            totalAssists: sum('assists'),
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
        const raw = stats.rawStats || {};
        return {
            ...base,
            matchesPlayed: stats.games || 0,
            kda: raw.kda != null ? Math.round(raw.kda * 100) / 100 : undefined,
            goldPerMin: raw.gpm != null ? Math.round(raw.gpm) : undefined,
            dmgPerMin: raw.xpm != null ? Math.round(raw.xpm) : undefined,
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
                signal: AbortSignal.timeout(10_000),
            });

            if (!resp.ok) {
                CitoStatsService.logger.log(`[cito] API ${resp.status} for ${capability}`);
                return null;
            }

            return await resp.json();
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
