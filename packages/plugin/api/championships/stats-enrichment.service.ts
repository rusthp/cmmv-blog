import { Service, Logger, Cron } from '@cmmv/core';
import { Repository } from '@cmmv/repository';

@Service('blog_stats_enrichment')
export class StatsEnrichmentService {
    private static readonly logger = new Logger('StatsEnrichment');
    private static isRunning = false;

    @Cron('45 */6 * * *')
    async cronEnrich() {
        await this.enrichAll();
    }

    async enrichAll(): Promise<{ players: number; errors: number }> {
        if (StatsEnrichmentService.isRunning) return { players: 0, errors: 0 };
        StatsEnrichmentService.isRunning = true;

        let players = 0;
        let errors = 0;

        try {
            const result = await this.deriveStatsFromMatches();
            players = result.players;
            errors = result.errors;
            StatsEnrichmentService.logger.log(
                `[stats] Enrichment complete: ${players} players updated, ${errors} errors`
            );
        } catch (e: any) {
            StatsEnrichmentService.logger.log(`[stats] enrichAll failed: ${e.message}`);
        } finally {
            StatsEnrichmentService.isRunning = false;
        }

        return { players, errors };
    }

    private async deriveStatsFromMatches(): Promise<{ players: number; errors: number }> {
        const statsEntity = this.getEntity('EsportsPlayerStatsEntity');
        const playerEntity = this.getEntity('EsportsPlayersEntity');
        const matchEntity = this.getEntity('EsportsMatchesEntity');
        if (!statsEntity || !playerEntity || !matchEntity) return { players: 0, errors: 0 };

        const { byId, byName } = await this.buildTeamStats(matchEntity);

        let offset = 0;
        let players = 0;
        let errors = 0;
        const today = new Date().toISOString().split('T')[0];

        while (true) {
            const batch = await Repository.findAll(playerEntity, {
                active: true,
                limit: '200',
                offset: String(offset),
            });
            const rows: any[] = batch?.data || [];
            if (rows.length === 0) break;

            for (const player of rows) {
                try {
                    if (!player.currentTeamExternalId && !player.currentTeamName) continue;

                    const stats = byId.get(player.currentTeamExternalId)
                        || byName.get(this.normalizeTeamName(player.currentTeamName));
                    if (!stats || stats.total === 0) continue;

                    const existing = await Repository.findOne(statsEntity, {
                        playerExternalId: player.externalId,
                        period: 'all_time',
                    });

                    const data: Record<string, any> = {
                        playerExternalId: player.externalId,
                        game: player.game,
                        period: 'all_time',
                        dataSource: 'derived',
                        matchesPlayed: stats.total,
                        matchesWon: stats.wins,
                        winRate: stats.total > 0
                            ? Math.round((stats.wins / stats.total) * 1000) / 10
                            : 0,
                        mapsPlayed: stats.totalMaps,
                        snapshotDate: today,
                    };

                    if (existing) {
                        await Repository.update(statsEntity, { id: (existing as any).id }, data);
                    } else {
                        await Repository.insert(statsEntity, data);
                    }

                    players++;
                } catch (e: any) {
                    errors++;
                }
            }

            if (rows.length < 200) break;
            offset += 200;
        }

        return { players, errors };
    }

    private async buildTeamStats(matchEntity: any): Promise<{
        byId: Map<string, { total: number; wins: number; losses: number; totalMaps: number }>;
        byName: Map<string, { total: number; wins: number; losses: number; totalMaps: number }>;
    }> {
        type TeamStat = { total: number; wins: number; losses: number; totalMaps: number };
        const byId = new Map<string, TeamStat>();
        const byName = new Map<string, TeamStat>();

        const addStat = (id: string, name: string, maps: number, won: boolean, lost: boolean) => {
            if (!byId.has(id)) byId.set(id, { total: 0, wins: 0, losses: 0, totalMaps: 0 });
            const s = byId.get(id)!;
            s.total++; s.totalMaps += maps;
            if (won) s.wins++;
            if (lost) s.losses++;

            if (name) {
                const norm = this.normalizeTeamName(name);
                if (!byName.has(norm)) byName.set(norm, { total: 0, wins: 0, losses: 0, totalMaps: 0 });
                const sn = byName.get(norm)!;
                sn.total++; sn.totalMaps += maps;
                if (won) sn.wins++;
                if (lost) sn.losses++;
            }
        };

        let offset = 0;
        while (true) {
            const batch = await Repository.findAll(matchEntity, {
                status: 'finished',
                limit: '1000',
                offset: String(offset),
            });
            const rows: any[] = batch?.data || [];
            if (rows.length === 0) break;

            for (const m of rows) {
                const t1 = m.team1ExternalId;
                const t2 = m.team2ExternalId;
                if (!t1 && !t2) continue;

                const maps = m.numberOfGames || 1;
                const winner = m.winnerExternalId;

                if (t1) addStat(t1, m.team1Name, maps, winner === t1, winner === t2);
                if (t2) addStat(t2, m.team2Name, maps, winner === t2, winner === t1);
            }

            if (rows.length < 1000) break;
            offset += 1000;
        }

        return { byId, byName };
    }

    private normalizeTeamName(name: string): string {
        return (name || '').toLowerCase().replace(/[^a-z0-9]/g, '').trim();
    }

    private getEntity(name: string): any {
        try { return Repository.getEntity(name); } catch { return null; }
    }
}
