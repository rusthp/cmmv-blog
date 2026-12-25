import { Service, Logger, Cron } from '@cmmv/core';
import { Repository } from '@cmmv/repository';

const VLR_STATS_URL = 'https://www.vlr.gg/stats';
const ENRICH_COOLDOWN_DAYS = 7;
const MAX_PAGES = 15;

interface VlrPlayerRow {
    nickname: string;
    vlrId: string;
    team: string;
    maps: number;
    rounds: number;
    rating: number;
    acs: number;
    kd: number;
    kast: number;
    adr: number;
    kpr: number;
    apr: number;
    hsPercent: number;
    clutchPercent: number;
    totalKills: number;
    totalDeaths: number;
    totalAssists: number;
    firstKills: number;
    firstDeaths: number;
}

@Service('blog_vlr_stats')
export class VlrStatsService {
    private static readonly logger = new Logger('VlrStats');
    private static isRunning = false;

    @Cron('45 */8 * * *')
    async cronEnrich() {
        await this.enrichAll();
    }

    async enrichAll(): Promise<{ players: number; errors: number; skipped: number }> {
        if (VlrStatsService.isRunning) return { players: 0, errors: 0, skipped: 0 };
        VlrStatsService.isRunning = true;

        let players = 0;
        let errors = 0;
        let skipped = 0;

        try {
            const playerEntity = this.getEntity('EsportsPlayersEntity');
            const statsEntity = this.getEntity('EsportsPlayerStatsEntity');
            if (!playerEntity || !statsEntity) return { players: 0, errors: 0, skipped: 0 };

            const vlrRows = await this.fetchStatsPage();
            if (vlrRows.length === 0) {
                VlrStatsService.logger.log('[vlr-stats] No rows fetched from vlr.gg');
                return { players: 0, errors: 0, skipped: 0 };
            }

            VlrStatsService.logger.log(`[vlr-stats] Fetched ${vlrRows.length} rows from vlr.gg`);

            const nickMap = new Map<string, VlrPlayerRow>();
            for (const row of vlrRows) {
                const key = row.nickname.toLowerCase().replace(/\s+/g, '');
                nickMap.set(key, row);
            }

            const cutoff = new Date();
            cutoff.setDate(cutoff.getDate() - ENRICH_COOLDOWN_DAYS);
            const cutoffStr = cutoff.toISOString().split('T')[0];
            const today = new Date().toISOString().split('T')[0];

            let offset = 0;
            while (true) {
                const batch = await Repository.findAll(playerEntity, {
                    game: 'valorant',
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
                            dataSource: 'vlr',
                        });
                        if (existing && (existing as any).snapshotDate >= cutoffStr) {
                            skipped++;
                            continue;
                        }

                        const nick = (player.nickname || '').toLowerCase().replace(/\s+/g, '');
                        const slug = (player.slug || '').toLowerCase().replace(/-/g, '');
                        const vlrRow = nickMap.get(nick) || nickMap.get(slug);
                        if (!vlrRow) {
                            skipped++;
                            continue;
                        }

                        const data: Record<string, any> = {
                            playerExternalId: player.externalId,
                            game: 'valorant',
                            period: 'all_time',
                            dataSource: 'vlr',
                            rating: vlrRow.rating,
                            mapsPlayed: vlrRow.maps,
                            matchesPlayed: vlrRow.maps,
                            kd: vlrRow.kd,
                            kast: vlrRow.kast,
                            adr: vlrRow.adr,
                            killsPerRound: vlrRow.kpr,
                            headshotPct: vlrRow.hsPercent,
                            clutchPct: vlrRow.clutchPercent,
                            totalKills: vlrRow.totalKills,
                            totalDeaths: vlrRow.totalDeaths,
                            totalAssists: vlrRow.totalAssists,
                            openingKillPct: vlrRow.maps > 0 ? Math.round((vlrRow.firstKills / vlrRow.rounds) * 1000) / 10 : 0,
                            snapshotDate: today,
                        };

                        if (existing) {
                            await Repository.update(statsEntity, { id: (existing as any).id }, data);
                        } else {
                            await Repository.insert(statsEntity, data);
                        }

                        await this.storeVlrId(player, vlrRow.vlrId, playerEntity);
                        players++;
                    } catch (e: any) {
                        errors++;
                        VlrStatsService.logger.log(`[vlr-stats] error ${player.nickname}: ${e.message}`);
                    }
                }

                if (rows.length < 100) break;
                offset += 100;
            }

            VlrStatsService.logger.log(
                `[vlr-stats] Enrichment complete: ${players} updated, ${errors} errors, ${skipped} skipped`
            );
        } finally {
            VlrStatsService.isRunning = false;
        }

        return { players, errors, skipped };
    }

    private async fetchStatsPage(): Promise<VlrPlayerRow[]> {
        const allRows: VlrPlayerRow[] = [];
        const cookie = await this.getVlrCookie();

        for (let page = 1; page <= MAX_PAGES; page++) {
            try {
                const rows = await this.fetchPage(page, cookie);
                if (rows.length === 0) break;
                allRows.push(...rows);
                VlrStatsService.logger.log(`[vlr-stats] page ${page}: ${rows.length} rows (total: ${allRows.length})`);
                await this.sleep(2000);
            } catch (e: any) {
                VlrStatsService.logger.log(`[vlr-stats] page ${page} error: ${e.message}`);
                break;
            }
        }

        return allRows;
    }

    private async getVlrCookie(): Promise<string> {
        const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36';
        try {
            const res = await fetch(VLR_STATS_URL, {
                headers: { 'User-Agent': UA },
                redirect: 'manual',
                signal: AbortSignal.timeout(10000),
            });
            const setCookie = res.headers.get('set-cookie') || '';
            const match = setCookie.match(/abok=\d+/);
            return match ? match[0] : '';
        } catch {
            return '';
        }
    }

    private async fetchPage(page: number, cookie: string): Promise<VlrPlayerRow[]> {
        const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36';
        const url = `${VLR_STATS_URL}/?event_group_id=all&event_id=all&region=all&country=all&min_rounds=50&min_rating=1400&agent=all&map_id=all&timespan=all&page=${page}`;

        const response = await fetch(url, {
            headers: {
                'User-Agent': UA,
                Accept: 'text/html',
                ...(cookie ? { Cookie: cookie } : {}),
            },
            signal: AbortSignal.timeout(30000),
        });

        if (!response.ok) {
            VlrStatsService.logger.log(`[vlr-stats] HTTP ${response.status} page ${page}`);
            return [];
        }

        const html = await response.text();
        return this.parseStatsTable(html);
    }

    private parseStatsTable(html: string): VlrPlayerRow[] {
        const rows: VlrPlayerRow[] = [];

        const tbodyMatch = html.match(/<tbody[^>]*>([\s\S]*?)<\/tbody>/i);
        if (!tbodyMatch) return rows;

        const trRegex = /<tr[^>]*>([\s\S]*?)<\/tr>/gi;
        let trMatch: RegExpExecArray | null;

        while ((trMatch = trRegex.exec(tbodyMatch[1])) !== null) {
            const tr = trMatch[1];

            const playerLink = tr.match(/\/player\/(\d+)\/([\w-]+)/);
            if (!playerLink) continue;

            const nameMatch = tr.match(/st-pl-name[^"]*"[^>]*>([^<]+)/);
            const nickname = nameMatch ? nameMatch[1].trim() : playerLink[2];

            const teamMatch = tr.match(/st-pl-country[^"]*"[^>]*>([^<]+)/);
            const team = teamMatch ? teamMatch[1].trim() : '';

            const cols = this.extractDataCols(tr);

            const p = (key: string) => {
                const v = cols[key];
                if (v === undefined) return 0;
                const cleaned = v.replace(/[%,]/g, '').trim();
                const n = parseFloat(cleaned);
                return isNaN(n) ? 0 : n;
            };

            try {
                rows.push({
                    vlrId: playerLink[1],
                    nickname,
                    team,
                    maps: p('maps'),
                    rounds: p('rnd'),
                    rating: p('rating'),
                    acs: p('acs'),
                    kd: p('kd'),
                    kast: p('kast'),
                    adr: p('adr'),
                    kpr: p('kpr'),
                    apr: p('apr'),
                    hsPercent: p('hsp'),
                    clutchPercent: p('clp'),
                    totalKills: p('k'),
                    totalDeaths: p('d'),
                    totalAssists: p('a'),
                    firstKills: p('fk'),
                    firstDeaths: p('fd'),
                });
            } catch {}
        }

        return rows;
    }

    private extractDataCols(tr: string): Record<string, string> {
        const cols: Record<string, string> = {};
        const tdRegex = /<td[^>]*data-col="([^"]+)"[^>]*>([\s\S]*?)<\/td>/gi;
        let m: RegExpExecArray | null;
        while ((m = tdRegex.exec(tr)) !== null) {
            cols[m[1]] = m[2].replace(/<[^>]+>/g, '').replace(/\s+/g, ' ').trim();
        }
        return cols;
    }

    private async storeVlrId(player: any, vlrId: string, playerEntity: any): Promise<void> {
        let ids: Record<string, any> = {};
        if (player.externalIds) {
            try {
                const parsed = JSON.parse(player.externalIds);
                if (typeof parsed === 'object' && !Array.isArray(parsed)) ids = parsed;
            } catch {}
        }
        if (ids.vlr_id === vlrId) return;
        ids.vlr_id = vlrId;
        ids.pandascore = player.externalId;
        await Repository.update(playerEntity, { id: player.id }, {
            externalIds: JSON.stringify(ids),
        });
    }

    private sleep(ms: number): Promise<void> {
        return new Promise(r => setTimeout(r, ms));
    }

    private getEntity(name: string): any {
        try { return Repository.getEntity(name); } catch { return null; }
    }
}
