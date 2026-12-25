import { Service, Logger, Cron } from '@cmmv/core';
import { Repository } from '@cmmv/repository';

const OPENDOTA_BASE = 'https://api.opendota.com/api';
const ENRICH_COOLDOWN_DAYS = 7;

@Service('blog_opendota_stats')
export class OpenDotaStatsService {
    private static readonly logger = new Logger('OpenDotaStats');
    private static isRunning = false;
    private proPlayersCache: Map<string, number> | null = null;
    private proCacheTimestamp = 0;

    @Cron('0 */12 * * *')
    async cronEnrich() {
        await this.enrichAll();
    }

    async enrichAll(): Promise<{ players: number; errors: number; skipped: number }> {
        if (OpenDotaStatsService.isRunning) return { players: 0, errors: 0, skipped: 0 };
        OpenDotaStatsService.isRunning = true;

        let players = 0;
        let errors = 0;
        let skipped = 0;

        try {
            const playerEntity = this.getEntity('EsportsPlayersEntity');
            const statsEntity = this.getEntity('EsportsPlayerStatsEntity');
            if (!playerEntity || !statsEntity) return { players: 0, errors: 0, skipped: 0 };

            const proMap = await this.getProPlayersMap();

            let offset = 0;
            const cutoff = new Date();
            cutoff.setDate(cutoff.getDate() - ENRICH_COOLDOWN_DAYS);
            const cutoffStr = cutoff.toISOString().split('T')[0];

            while (true) {
                const batch = await Repository.findAll(playerEntity, {
                    game: 'dota2',
                    active: true,
                    limit: '100',
                    offset: String(offset),
                });
                const rows: any[] = batch?.data || [];
                if (rows.length === 0) break;

                for (const player of rows) {
                    try {
                        const existing = await Repository.findOne(statsEntity, {
                            playerExternalId: player.externalId,
                            dataSource: 'opendota',
                        });
                        if (existing && (existing as any).snapshotDate >= cutoffStr) {
                            skipped++;
                            continue;
                        }

                        const accountId = this.findAccountId(player, proMap);
                        if (!accountId) {
                            skipped++;
                            continue;
                        }

                        const enriched = await this.enrichPlayer(player, accountId, statsEntity, playerEntity);
                        if (enriched) players++;
                        else skipped++;
                    } catch (e: any) {
                        errors++;
                        OpenDotaStatsService.logger.log(`[opendota] error ${player.nickname}: ${e.message}`);
                    }
                }

                if (rows.length < 100) break;
                offset += 100;
            }

            OpenDotaStatsService.logger.log(
                `[opendota] Enrichment complete: ${players} updated, ${errors} errors, ${skipped} skipped`
            );
        } finally {
            OpenDotaStatsService.isRunning = false;
        }

        return { players, errors, skipped };
    }

    private async enrichPlayer(
        player: any,
        accountId: number,
        statsEntity: any,
        playerEntity: any,
    ): Promise<boolean> {
        await this.sleep(1200);
        const wl = await this.odGet(`/players/${accountId}/wl`);
        if (!wl) return false;

        await this.sleep(1200);
        const totals = await this.odGet(`/players/${accountId}/totals`);

        await this.sleep(1200);
        const heroes = await this.odGet(`/players/${accountId}/heroes?limit=5`);

        const wins = wl.win || 0;
        const losses = wl.lose || 0;
        const total = wins + losses;
        const today = new Date().toISOString().split('T')[0];

        const data: Record<string, any> = {
            playerExternalId: player.externalId,
            game: 'dota2',
            period: 'all_time',
            dataSource: 'opendota',
            matchesPlayed: total,
            matchesWon: wins,
            winRate: total > 0 ? Math.round((wins / total) * 1000) / 10 : 0,
            snapshotDate: today,
        };

        if (Array.isArray(totals)) {
            const findTotal = (field: string) => {
                const entry = totals.find((t: any) => t.field === field);
                return entry ? { sum: entry.sum || 0, n: entry.n || 0 } : null;
            };

            const kills = findTotal('kills');
            const deaths = findTotal('deaths');
            const assists = findTotal('assists');
            const gpm = findTotal('gold_per_min');
            const heroDmg = findTotal('hero_damage');
            const duration = findTotal('duration');

            if (kills && deaths && assists) {
                data.totalKills = kills.sum;
                data.totalDeaths = deaths.sum;
                data.totalAssists = assists.sum;
                const d = deaths.sum || 1;
                data.kda = Math.round(((kills.sum + assists.sum) / d) * 100) / 100;
            }

            if (gpm && gpm.n > 0) {
                data.goldPerMin = Math.round((gpm.sum / gpm.n) * 10) / 10;
            }

            if (heroDmg && duration && duration.sum > 0) {
                const totalMinutes = duration.sum / 60;
                data.dmgPerMin = Math.round((heroDmg.sum / totalMinutes) * 10) / 10;
            }
        }

        if (Array.isArray(heroes) && heroes.length > 0) {
            const topHeroes = heroes.slice(0, 5).map((h: any) => ({
                heroId: h.hero_id,
                games: h.games,
                winRate: h.games > 0 ? Math.round((h.win / h.games) * 1000) / 10 : 0,
            }));
            data.agentStatsJson = JSON.stringify(topHeroes);
        }

        const existing = await Repository.findOne(statsEntity, {
            playerExternalId: player.externalId,
            dataSource: 'opendota',
        });

        if (existing) {
            await Repository.update(statsEntity, { id: (existing as any).id }, data);
        } else {
            await Repository.insert(statsEntity, data);
        }

        // Store OpenDota account ID in externalIds + Steam profile
        await this.storeAccountId(player, accountId, playerEntity);
        await this.storeSteamProfile(player, accountId, playerEntity);

        return true;
    }

    private findAccountId(player: any, proMap: Map<string, number>): number | null {
        // Check externalIds first
        if (player.externalIds) {
            try {
                const parsed = JSON.parse(player.externalIds);
                if (typeof parsed === 'object' && !Array.isArray(parsed) && parsed.opendota_account_id) {
                    return parsed.opendota_account_id;
                }
            } catch {}
        }

        // Match by nickname in pro players list
        const nick = (player.nickname || '').toLowerCase();
        if (proMap.has(nick)) return proMap.get(nick)!;

        // Try firstName + lastName
        const fullName = `${player.firstName || ''} ${player.lastName || ''}`.trim().toLowerCase();
        if (fullName && proMap.has(fullName)) return proMap.get(fullName)!;

        return null;
    }

    private async storeAccountId(player: any, accountId: number, playerEntity: any): Promise<void> {
        let ids: Record<string, any> = {};
        if (player.externalIds) {
            try {
                const parsed = JSON.parse(player.externalIds);
                if (typeof parsed === 'object' && !Array.isArray(parsed)) {
                    ids = parsed;
                }
            } catch {}
        }
        if (ids.opendota_account_id === accountId) return;
        ids.opendota_account_id = accountId;
        ids.pandascore = player.externalId;
        await Repository.update(playerEntity, { id: player.id }, {
            externalIds: JSON.stringify(ids),
        });
    }

    private async storeSteamProfile(player: any, accountId: number, playerEntity: any): Promise<void> {
        try {
            await this.sleep(1200);
            const profile = await this.odGet(`/players/${accountId}`);
            if (!profile?.profile) return;

            let social: Record<string, string> = {};
            if (player.socialJson) {
                try { social = JSON.parse(player.socialJson); } catch {}
            }

            const p = profile.profile;
            let changed = false;
            if (p.profileurl && !social.steam) {
                try {
                    const parsed = new URL(p.profileurl);
                    if (parsed.protocol === 'https:' && parsed.hostname === 'steamcommunity.com') {
                        social.steam = p.profileurl;
                        changed = true;
                    }
                } catch {}
            }
            if (p.avatarfull && !player.imageUrl) {
                await Repository.update(playerEntity, { id: player.id }, { imageUrl: p.avatarfull });
            }

            if (changed) {
                await Repository.update(playerEntity, { id: player.id }, {
                    socialJson: JSON.stringify(social),
                });
            }
        } catch {}
    }

    private async getProPlayersMap(): Promise<Map<string, number>> {
        const now = Date.now();
        if (this.proPlayersCache && now - this.proCacheTimestamp < 24 * 60 * 60 * 1000) {
            return this.proPlayersCache;
        }

        const map = new Map<string, number>();

        try {
            await this.sleep(1200);
            const pros = await this.odGet('/proPlayers');
            if (Array.isArray(pros)) {
                for (const p of pros) {
                    if (!p.account_id) continue;
                    if (p.name) map.set(p.name.toLowerCase(), p.account_id);
                    if (p.personaname) map.set(p.personaname.toLowerCase(), p.account_id);
                }
            }
            OpenDotaStatsService.logger.log(`[opendota] Pro players cache: ${map.size} entries`);
        } catch (e: any) {
            OpenDotaStatsService.logger.log(`[opendota] Failed to fetch pro players: ${e.message}`);
        }

        this.proPlayersCache = map;
        this.proCacheTimestamp = now;
        return map;
    }

    private async odGet(path: string, retries = 2): Promise<any> {
        const url = `${OPENDOTA_BASE}${path}`;

        for (let attempt = 0; attempt <= retries; attempt++) {
            try {
                const response = await fetch(url, {
                    headers: { Accept: 'application/json' },
                    signal: AbortSignal.timeout(15000),
                });

                if (response.status === 429) {
                    const wait = (attempt + 1) * 5000;
                    OpenDotaStatsService.logger.log(`[opendota] rate limited, waiting ${wait}ms`);
                    await this.sleep(wait);
                    continue;
                }

                if (response.status === 404) return null;

                if (!response.ok) {
                    const body = await response.text().catch(() => '');
                    throw new Error(`OpenDota ${response.status}: ${body.substring(0, 200)}`);
                }

                return await response.json();
            } catch (error: any) {
                if (attempt === retries) throw error;
                await this.sleep((attempt + 1) * 2000);
            }
        }
        return null;
    }

    private sleep(ms: number): Promise<void> {
        return new Promise(r => setTimeout(r, ms));
    }

    private getEntity(name: string): any {
        try { return Repository.getEntity(name); } catch { return null; }
    }
}
