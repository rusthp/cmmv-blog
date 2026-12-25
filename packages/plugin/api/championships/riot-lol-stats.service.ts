import { Service, Logger, Config, Cron } from '@cmmv/core';
import { Repository } from '@cmmv/repository';

const RIOT_ACCOUNT_BASE = 'https://americas.api.riotgames.com';
const RIOT_BR_BASE = 'https://br1.api.riotgames.com';
const ENRICH_COOLDOWN_DAYS = 7;

@Service('blog_riot_lol_stats')
export class RiotLolStatsService {
    private static readonly logger = new Logger('RiotLolStats');
    private static isRunning = false;
    private failedLookups = new Set<string>();

    private get apiKey(): string {
        return Config.get<string>('blog.riotApiKey', '') || process.env.RIOT_API_KEY || '';
    }

    @Cron('30 */8 * * *')
    async cronEnrich() {
        await this.enrichAll();
    }

    async enrichAll(): Promise<{ players: number; errors: number; skipped: number }> {
        if (!this.apiKey) {
            RiotLolStatsService.logger.log('[riot] API key not configured, skipping');
            return { players: 0, errors: 0, skipped: 0 };
        }
        if (RiotLolStatsService.isRunning) return { players: 0, errors: 0, skipped: 0 };
        RiotLolStatsService.isRunning = true;

        let players = 0;
        let errors = 0;
        let skipped = 0;

        try {
            const playerEntity = this.getEntity('EsportsPlayersEntity');
            const statsEntity = this.getEntity('EsportsPlayerStatsEntity');
            if (!playerEntity || !statsEntity) return { players: 0, errors: 0, skipped: 0 };

            let offset = 0;
            const cutoff = new Date();
            cutoff.setDate(cutoff.getDate() - ENRICH_COOLDOWN_DAYS);
            const cutoffStr = cutoff.toISOString().split('T')[0];

            while (true) {
                const batch = await Repository.findAll(playerEntity, {
                    game: 'lol',
                    active: true,
                    limit: '100',
                    offset: String(offset),
                });
                const rows: any[] = batch?.data || [];
                if (rows.length === 0) break;

                for (const player of rows) {
                    try {
                        if (this.failedLookups.has(player.externalId)) {
                            skipped++;
                            continue;
                        }

                        const existing = await Repository.findOne(statsEntity, {
                            playerExternalId: player.externalId,
                            dataSource: 'riot',
                        });
                        if (existing && (existing as any).snapshotDate >= cutoffStr) {
                            skipped++;
                            continue;
                        }

                        const result = await this.enrichPlayer(player, statsEntity, playerEntity);
                        if (result) players++;
                        else skipped++;
                    } catch (e: any) {
                        errors++;
                        RiotLolStatsService.logger.log(`[riot] error ${player.nickname}: ${e.message}`);
                    }
                }

                if (rows.length < 100) break;
                offset += 100;
            }

            RiotLolStatsService.logger.log(
                `[riot] Enrichment complete: ${players} updated, ${errors} errors, ${skipped} skipped`
            );
        } finally {
            RiotLolStatsService.isRunning = false;
        }

        return { players, errors, skipped };
    }

    private async enrichPlayer(player: any, statsEntity: any, playerEntity: any): Promise<boolean> {
        let puuid = this.getPuuidFromExternalIds(player.externalIds);

        if (!puuid) {
            puuid = await this.findPuuid(player.nickname);
            if (!puuid) {
                this.failedLookups.add(player.externalId);
                return false;
            }
            await this.storePuuid(player, puuid, playerEntity);
        }

        await this.sleep(1200);

        const rankedEntries = await this.riotGet(
            `${RIOT_BR_BASE}/lol/league/v4/entries/by-puuid/${puuid}`
        );
        if (!Array.isArray(rankedEntries)) return false;

        const soloQ = rankedEntries.find((e: any) => e.queueType === 'RANKED_SOLO_5x5');
        const flexQ = rankedEntries.find((e: any) => e.queueType === 'RANKED_FLEX_SR');
        const primary = soloQ || flexQ;

        if (!primary) return false;

        const wins = primary.wins || 0;
        const losses = primary.losses || 0;
        const total = wins + losses;
        const today = new Date().toISOString().split('T')[0];

        const data: Record<string, any> = {
            playerExternalId: player.externalId,
            game: 'lol',
            period: 'all_time',
            dataSource: 'riot',
            matchesPlayed: total,
            matchesWon: wins,
            winRate: total > 0 ? Math.round((wins / total) * 1000) / 10 : 0,
            rankingPosition: this.tierToNumber(primary.tier, primary.rank),
            snapshotDate: today,
            mapStatsJson: JSON.stringify({
                tier: primary.tier,
                rank: primary.rank,
                lp: primary.leaguePoints,
                queueType: primary.queueType,
            }),
        };

        const existing = await Repository.findOne(statsEntity, {
            playerExternalId: player.externalId,
            dataSource: 'riot',
        });

        if (existing) {
            await Repository.update(statsEntity, { id: (existing as any).id }, data);
        } else {
            await Repository.insert(statsEntity, data);
        }

        return true;
    }

    private async findPuuid(nickname: string): Promise<string | null> {
        const variants = this.generateRiotIdVariants(nickname);

        for (const { gameName, tagLine } of variants) {
            try {
                await this.sleep(1200);
                const account = await this.riotGet(
                    `${RIOT_ACCOUNT_BASE}/riot/account/v1/accounts/by-riot-id/${encodeURIComponent(gameName)}/${encodeURIComponent(tagLine)}`
                );
                if (account && account.puuid) return account.puuid;
            } catch {
                // Not found with this variant
            }
        }

        return null;
    }

    private generateRiotIdVariants(nickname: string): Array<{ gameName: string; tagLine: string }> {
        const variants: Array<{ gameName: string; tagLine: string }> = [];
        if (nickname.includes('#')) {
            const [name, tag] = nickname.split('#', 2);
            variants.push({ gameName: name, tagLine: tag });
        }
        variants.push({ gameName: nickname, tagLine: 'KR' });
        variants.push({ gameName: nickname, tagLine: 'BR1' });
        variants.push({ gameName: nickname, tagLine: 'NA1' });
        variants.push({ gameName: nickname, tagLine: 'EUW' });
        variants.push({ gameName: nickname, tagLine: 'LAN' });
        variants.push({ gameName: nickname, tagLine: 'LAS' });
        variants.push({ gameName: nickname, tagLine: 'JP1' });
        variants.push({ gameName: nickname, tagLine: 'OCE' });
        return variants;
    }

    private getPuuidFromExternalIds(externalIds: string | null): string | null {
        if (!externalIds) return null;
        try {
            const parsed = JSON.parse(externalIds);
            if (typeof parsed === 'object' && !Array.isArray(parsed)) {
                return parsed.riot_puuid || null;
            }
            if (Array.isArray(parsed)) {
                const riot = parsed.find((e: any) => e.source === 'riot');
                return riot?.id || null;
            }
        } catch {}
        return null;
    }

    private async storePuuid(player: any, puuid: string, playerEntity: any): Promise<void> {
        let ids: Record<string, string> = {};
        if (player.externalIds) {
            try {
                const parsed = JSON.parse(player.externalIds);
                if (typeof parsed === 'object' && !Array.isArray(parsed)) {
                    ids = parsed;
                }
            } catch {}
        }
        ids.riot_puuid = puuid;
        ids.pandascore = player.externalId;
        await Repository.update(playerEntity, { id: player.id }, {
            externalIds: JSON.stringify(ids),
        });
    }

    private tierToNumber(tier: string, rank: string): number {
        const tiers: Record<string, number> = {
            CHALLENGER: 1, GRANDMASTER: 2, MASTER: 3,
            DIAMOND: 4, EMERALD: 5, PLATINUM: 6,
            GOLD: 7, SILVER: 8, BRONZE: 9, IRON: 10,
        };
        const ranks: Record<string, number> = { I: 0, II: 1, III: 2, IV: 3 };
        const t = tiers[(tier || '').toUpperCase()] || 10;
        const r = ranks[(rank || '').toUpperCase()] || 0;
        return t * 10 + r;
    }

    private async riotGet(url: string, retries = 2): Promise<any> {
        for (let attempt = 0; attempt <= retries; attempt++) {
            try {
                const response = await fetch(url, {
                    headers: {
                        'X-Riot-Token': this.apiKey,
                        Accept: 'application/json',
                    },
                    signal: AbortSignal.timeout(15000),
                });

                if (response.status === 429) {
                    const retryAfter = parseInt(response.headers.get('Retry-After') || '5', 10);
                    RiotLolStatsService.logger.log(`[riot] rate limited, waiting ${retryAfter}s`);
                    await this.sleep(retryAfter * 1000);
                    continue;
                }

                if (response.status === 404) return null;

                if (!response.ok) {
                    const body = await response.text().catch(() => '');
                    throw new Error(`Riot ${response.status}: ${body.substring(0, 200)}`);
                }

                return await response.json();
            } catch (error: any) {
                if (attempt === retries) throw error;
                await this.sleep((attempt + 1) * 1500);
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
