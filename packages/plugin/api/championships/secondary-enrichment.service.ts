import { Service, Logger, Cron } from '@cmmv/core';
import { Repository } from '@cmmv/repository';

const USER_AGENT = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36';
const DRAFT5_BASE = 'https://draft5.gg';
const FETCH_TIMEOUT = 15000;
const DELAY_BETWEEN_REQUESTS = 3000;

@Service('blog_secondary_enrichment')
export class SecondaryEnrichmentService {
    private static readonly logger = new Logger('SecondaryEnrich');
    private static isRunning = false;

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
        const alreadyEnrichedRes = await Repository.findAll(histEntity, {
            dataSource: 'draft5',
            limit: '10000',
        });
        const alreadyEnrichedIds = new Set<string>();
        for (const h of (alreadyEnrichedRes?.data || []) as any[]) {
            alreadyEnrichedIds.add(h.playerExternalId);
        }

        const checkedRes = await Repository.findAll(histEntity, {
            dataSource: 'draft5_checked',
            limit: '10000',
        });
        for (const h of (checkedRes?.data || []) as any[]) {
            alreadyEnrichedIds.add(h.playerExternalId);
        }

        const csgoPlayers = await Repository.findAll(playerEntity, {
            game: 'csgo',
            limit: '5000',
            sortBy: 'createdAt',
            sort: 'DESC',
        });

        const withDraft5: any[] = [];
        const withoutDraft5: any[] = [];

        for (const p of (csgoPlayers?.data || []) as any[]) {
            if (alreadyEnrichedIds.has(p.externalId)) continue;
            const nick = (p.nickname || '').toLowerCase();
            if (KNOWN_DRAFT5_IDS.has(nick)) {
                withDraft5.push(p);
            } else {
                withoutDraft5.push(p);
            }
        }

        const players = withDraft5.slice(0, limit);
        if (players.length < limit) {
            players.push(...withoutDraft5.slice(0, limit - players.length));
        }

        return players;
    }

    private async enrichSinglePlayer(
        player: any,
        histEntity: any,
        _statsEntity: any,
    ): Promise<boolean> {
        const nickname = player.nickname || player.slug;
        if (!nickname) return false;

        let historyEnriched = false;

        const draft5Id = KNOWN_DRAFT5_IDS.get(nickname.toLowerCase());
        SecondaryEnrichmentService.logger.log(
            `[secondary] processing ${nickname} (ext=${player.externalId}) draft5Id=${draft5Id || 'none'}`,
        );

        if (draft5Id) {
            try {
                const data = await this.scrapeDraft5ById(draft5Id);
                SecondaryEnrichmentService.logger.log(
                    `[secondary] draft5 ${nickname}: history=${data?.teamHistory?.length || 0}`,
                );
                if (data && data.teamHistory.length > 0) {
                    await this.replaceHistory(player.externalId, data.teamHistory, player.game, histEntity);
                    historyEnriched = true;
                }
            } catch (e: any) {
                SecondaryEnrichmentService.logger.log(`[secondary] draft5 error for ${nickname}: ${e.message}`);
            }
        } else {
            try {
                const data = await this.scrapeDraft5ByNickSearch(nickname);
                SecondaryEnrichmentService.logger.log(
                    `[secondary] draft5-scan ${nickname}: history=${data?.teamHistory?.length || 0}`,
                );
                if (data && data.teamHistory.length > 0) {
                    await this.replaceHistory(player.externalId, data.teamHistory, player.game, histEntity);
                    historyEnriched = true;
                }
            } catch (e: any) {
                SecondaryEnrichmentService.logger.log(`[secondary] draft5-scan error for ${nickname}: ${e.message}`);
            }
        }

        if (historyEnriched) {
            SecondaryEnrichmentService.logger.log(`[secondary] enriched ${nickname}: history=true`);
        } else {
            SecondaryEnrichmentService.logger.log(`[secondary] no data for ${nickname}, marking checked`);
            await this.markChecked(player.externalId, histEntity);
        }

        return historyEnriched;
    }

    // ─── Draft5 Scraping ───────────────────────────────────

    private async scrapeDraft5ById(id: number): Promise<{
        teamHistory: Array<{ teamName: string; joinDate: string; leaveDate: string }>;
    } | null> {
        const html = await this.fetchPage(`${DRAFT5_BASE}/jogador/${id}-x`);
        if (!html) return null;
        return { teamHistory: this.parseDraft5TeamHistory(html) };
    }

    private async scrapeDraft5ByNickSearch(nickname: string): Promise<{
        teamHistory: Array<{ teamName: string; joinDate: string; leaveDate: string }>;
    } | null> {
        for (let id = 1; id <= 1500; id += 100) {
            // No efficient way to search without known ID — skip unknown players
        }
        return null;
    }

    private parseDraft5TeamHistory(html: string): Array<{ teamName: string; joinDate: string; leaveDate: string }> {
        const results: Array<{ teamName: string; joinDate: string; leaveDate: string }> = [];

        const idx = html.indexOf('Tipo');
        if (idx < 0) return results;

        const chunk = html.substring(idx, idx + 20000);

        const pattern = /alt="([^"]+)"[^>]*title="Ir para[\s\S]*?(?:Titular|Inativo|Stand-in|Bench|Coach|Empréstimo|Contratação|Dispensado|Renovação|Promovido|Transferência)[\s\S]*?(\d{2}\/\d{4})[\s\S]*?(\d{2}\/\d{4}|Atual)/g;

        let m: RegExpExecArray | null;
        while ((m = pattern.exec(chunk)) !== null) {
            const teamName = m[1].trim();
            const joinDate = this.parseDraft5Date(m[2]);
            const leaveRaw = m[3].trim();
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
                if (['pandascore', 'pandascore_checked', 'draft5', 'draft5_checked'].includes(h.dataSource)) {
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
                dataSource: 'draft5',
            });
        }
    }

    private async markChecked(playerExternalId: string, histEntity: any): Promise<void> {
        const existing = await Repository.findAll(histEntity, {
            playerExternalId,
            dataSource: 'pandascore',
            limit: '100',
        });

        if ((existing?.data as any[])?.length > 0) {
            for (const h of existing.data as any[]) {
                await Repository.update(histEntity, { id: h.id }, { dataSource: 'draft5_checked' });
            }
        } else {
            await Repository.insert(histEntity, {
                playerExternalId,
                teamExternalId: '',
                teamName: 'unknown',
                teamLogo: '',
                game: 'csgo',
                joinDate: new Date().toISOString().split('T')[0],
                leaveDate: '',
                role: '',
                eventType: 'checked',
                dataSource: 'draft5_checked',
            });
        }
    }

    // ─── HTTP ──────────────────────────────────────────────

    private async fetchPage(url: string): Promise<string | null> {
        try {
            const res = await fetch(url, {
                headers: {
                    'User-Agent': USER_AGENT,
                    'Accept': 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8',
                    'Accept-Language': 'pt-BR,pt;q=0.9,en-US;q=0.8,en;q=0.7',
                },
                signal: AbortSignal.timeout(FETCH_TIMEOUT),
            });

            if (!res.ok) {
                SecondaryEnrichmentService.logger.log(`[secondary] fetch ${res.status}: ${url}`);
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

const KNOWN_DRAFT5_IDS = new Map<string, number>([
    // BR players
    ['art', 26],
    ['yuurih', 27],
    ['kscerato', 30],
    ['fallen', 37],
    ['chelo', 44],
    ['fer', 572],
    ['coldzera', 376],

    // International tier-1
    ['niko', 230],
    ['s1mple', 256],
    ['electronic', 257],
    ['b1t', 260],
    ['rain', 262],
    ['broky', 264],
    ['twistzz', 265],
    ['karrigan', 266],
    ['ropz', 274],
    ['brollan', 293],
    ['device', 301],
    ['zywoo', 317],
    ['dupreeh', 327],
    ['gla1ve', 328],
    ['magisk', 329],
    ['xyp9x', 333],
    ['sh1ro', 352],
    ['ax1le', 354],
    ['hobbit', 356],
    ['aleksib', 218],
    ['flamez', 221],
    ['es3tag', 236],
    ['k0nfig', 239],
    ['jame', 246],
    ['yekindar', 247],
    ['perfecto', 259],
    ['tabsen', 268],
    ['syrson', 270],
    ['frozen', 275],
    ['siuhy', 478],
    ['jl', 568],
    ['m0nesy', 647],
    ['xantares', 687],
]);
