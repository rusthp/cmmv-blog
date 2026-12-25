import { Service, Logger, Config, Cron } from '@cmmv/core';
import { Repository } from '@cmmv/repository';

const PANDASCORE_BASE = 'https://api.pandascore.co';
const SUPPORTED_GAMES = ['csgo', 'dota2', 'valorant', 'r6siege', 'lol'];

const GAME_ROLE_MAP: Record<string, string[]> = {
    csgo: ['awper', 'rifler', 'entry', 'igl', 'support', 'lurker', 'coach'],
    valorant: ['duelist', 'controller', 'sentinel', 'initiator', 'flex', 'igl'],
    lol: ['top', 'jungle', 'mid', 'adc', 'support'],
    dota2: ['carry', 'mid', 'offlane', 'soft_support', 'hard_support'],
    r6siege: ['entry', 'support', 'flex', 'igl', 'anchor'],
};

@Service('blog_players')
export class PlayersService {
    private static readonly logger = new Logger('PlayersService');
    private static isRunning = false;

    private get apiToken(): string {
        return Config.get<string>('blog.pandascoreToken', '');
    }

    private get headers() {
        return {
            Authorization: `Bearer ${this.apiToken}`,
            Accept: 'application/json',
        };
    }

    @Cron('30 */3 * * *')
    async cronSyncPlayers() {
        if (!this.apiToken) return;
        if (!Config.get<boolean>('blog.playerSyncEnabled', true)) return;
        await this.syncPlayers();
    }

    async syncPlayers(): Promise<{ synced: number; errors: number }> {
        if (PlayersService.isRunning) {
            PlayersService.logger.log('[players] sync already running, skipping');
            return { synced: 0, errors: 0 };
        }

        PlayersService.isRunning = true;
        let synced = 0;
        let errors = 0;

        try {
            for (const game of SUPPORTED_GAMES) {
                try {
                    const count = await this.syncPlayersForGame(game);
                    synced += count;
                } catch (e: any) {
                    PlayersService.logger.log(`[players] syncPlayers/${game}: ${e.message}`);
                    errors++;
                }
            }

            PlayersService.logger.log(`[players] sync complete: ${synced} players synced, ${errors} errors`);
        } finally {
            PlayersService.isRunning = false;
        }

        return { synced, errors };
    }

    private async syncPlayersForGame(game: string): Promise<number> {
        let total = 0;
        const maxPages = Config.get<number>('blog.playerSyncMaxPages', 3);

        for (let page = 1; page <= maxPages; page++) {
            const data = await this.pandascoreGet(
                `/${game}/players?page[size]=100&page[number]=${page}&sort=-modified_at`
            );

            if (!Array.isArray(data) || data.length === 0) break;

            for (const p of data) {
                try {
                    await this.upsertPlayer(p, game);
                    total++;
                } catch (e: any) {
                    PlayersService.logger.log(`[players] upsert failed ${p.slug}: ${e.message}`);
                }
            }

            if (data.length < 100) break;
        }

        PlayersService.logger.log(`[players] ${game}: synced ${total} players`);
        return total;
    }

    private async upsertPlayer(p: any, game: string): Promise<void> {
        const entity = this.getEntity('EsportsPlayersEntity');
        if (!entity) return;

        const externalId = String(p.id);
        const existing = await Repository.findOne(entity, { externalId });

        const team = p.current_team;
        const role = this.normalizeRole(p.role || '', game);

        const data: Record<string, any> = {
            externalId,
            dataSource: 'pandascore',
            nickname: p.name || p.slug || '',
            slug: p.slug || String(p.id),
            firstName: p.first_name || '',
            lastName: p.last_name || '',
            game,
            role,
            status: this.deriveStatus(p),
            imageUrl: p.image_url || '',
            nationality: p.nationality || '',
            birthday: p.birthday || '',
            currentTeamExternalId: team ? String(team.id) : '',
            currentTeamName: team?.name || '',
            currentTeamLogo: team?.image_url || '',
            region: team?.location || p.nationality || '',
            active: true,
            featured: false,
        };

        if (existing) {
            await Repository.update(entity, { id: (existing as any).id }, data);
        } else {
            const result = await Repository.insert(entity, data);
            if (!result.success) {
                PlayersService.logger.log(
                    `[players] insert failed ${p.slug}: ${result.message}`
                );
            }
        }

        if (team) {
            await this.upsertPlayerHistory(externalId, team, game, role);
        }
    }

    private async upsertPlayerHistory(
        playerExternalId: string,
        team: any,
        game: string,
        role: string
    ): Promise<void> {
        const entity = this.getEntity('EsportsPlayerHistoryEntity');
        if (!entity) return;

        const teamExternalId = String(team.id);

        const existing = await Repository.findOne(entity, {
            playerExternalId,
            teamExternalId,
            leaveDate: '',
        });

        if (existing) return;

        const openStints = await Repository.findAll(entity, {
            playerExternalId,
            leaveDate: '',
        });

        if (openStints?.data) {
            for (const stint of openStints.data as any[]) {
                if (stint.teamExternalId !== teamExternalId) {
                    await Repository.update(entity, { id: stint.id }, {
                        leaveDate: new Date().toISOString().split('T')[0],
                        eventType: 'left',
                    });
                }
            }
        }

        await Repository.insert(entity, {
            playerExternalId,
            teamExternalId,
            teamName: team.name || '',
            teamLogo: team.image_url || '',
            game,
            joinDate: new Date().toISOString().split('T')[0],
            leaveDate: '',
            role,
            eventType: 'joined',
            dataSource: 'pandascore',
        });
    }

    private deriveStatus(p: any): string {
        if (p.current_team) return 'active';
        if (p.role === 'retired' || (p.name || '').toLowerCase().includes('retired')) return 'retired';
        return 'free_agent';
    }

    private normalizeRole(raw: string, game: string): string {
        if (!raw) return '';
        const lower = raw.toLowerCase().trim();
        const valid = GAME_ROLE_MAP[game] || [];
        if (valid.includes(lower)) return lower;

        const aliases: Record<string, string> = {
            'in-game leader': 'igl',
            'in game leader': 'igl',
            'sniper': 'awper',
            'lurk': 'lurker',
            'hard carry': 'carry',
            'position 1': 'carry',
            'position 2': 'mid',
            'position 3': 'offlane',
            'position 4': 'soft_support',
            'position 5': 'hard_support',
            'bot': 'adc',
            'ad carry': 'adc',
        };

        return aliases[lower] || lower;
    }

    private async pandascoreGet(path: string, retries = 2): Promise<any> {
        const url = `${PANDASCORE_BASE}${path}`;

        for (let attempt = 0; attempt <= retries; attempt++) {
            try {
                const response = await fetch(url, {
                    headers: this.headers,
                    signal: AbortSignal.timeout(15000),
                });

                if (response.status === 429) {
                    const waitTime = (attempt + 1) * 2000;
                    PlayersService.logger.log(`[players] rate limited, waiting ${waitTime}ms`);
                    await new Promise(r => setTimeout(r, waitTime));
                    continue;
                }

                if (!response.ok) {
                    const body = await response.text().catch(() => '');
                    throw new Error(`PandaScore ${response.status} ${path}: ${body.substring(0, 200)}`);
                }

                return await response.json();
            } catch (error: any) {
                if (attempt === retries) throw error;
                await new Promise(r => setTimeout(r, (attempt + 1) * 1000));
            }
        }

        throw new Error(`PandaScore request failed after ${retries} retries: ${path}`);
    }

    async getPlayers(filters: {
        game?: string; role?: string; status?: string;
        region?: string; search?: string; limit?: number; offset?: number;
    } = {}): Promise<{ data: any[]; total: number; page: number; totalPages: number; limit: number }> {
        const entity = this.getEntity('EsportsPlayersEntity');
        if (!entity) return { data: [], total: 0, page: 1, totalPages: 0, limit: 30 };

        const limit = Math.min(Math.max(filters.limit || 30, 1), 100);
        const offset = Math.max(filters.offset || 0, 0);
        const page = Math.floor(offset / limit) + 1;

        const ROLE_ALIASES: Record<string, Record<string, string>> = {
            lol: { support: 'sup', jungle: 'jun' },
            dota2: { carry: '1', mid: '2', offlane: '3', soft_support: '4', hard_support: '5' },
        };

        const where: any = { active: true };
        if (filters.game && filters.game !== 'all') where.game = filters.game;
        if (filters.role && filters.role !== 'all') {
            const gameAliases = filters.game ? ROLE_ALIASES[filters.game] : null;
            where.role = gameAliases?.[filters.role] ?? filters.role;
        }
        if (filters.status && filters.status !== 'all') where.status = filters.status;
        const REGION_COUNTRIES: Record<string, string[]> = {
            americas: ['US','CA','BR','AR','CL','CO','MX','PE','VE','UY','BO','EC','PY','PA','CR','DO','GT','HN','SV','NI','CU','HT','JM','TT','PR','BS','BB','GY','SR','BZ'],
            europe: ['RU','UA','DK','SE','NO','FI','DE','FR','GB','ES','PT','IT','NL','BE','PL','CZ','SK','AT','CH','HU','RO','BG','RS','HR','BA','SI','ME','MK','AL','GR','TR','LT','LV','EE','BY','MD','GE','AM','AZ','CY','MT','IS','IE','LU','XK'],
            asia: ['CN','KR','JP','IN','PH','ID','MY','SG','TH','VN','TW','HK','MN','KZ','UZ','PK','BD','LK','NP','MM','KH','LA','MO'],
            oceania: ['AU','NZ','FJ','PG'],
        };
        const regionCountries = filters.region ? REGION_COUNTRIES[filters.region] : null;
        if (filters.region && !regionCountries) where.region = filters.region;

        const applyRegionFilter = (rows: any[]) =>
            regionCountries ? rows.filter((p: any) => regionCountries.includes(p.region || p.nationality)) : rows;

        if (filters.search) {
            const countQueries: any = { ...where, limit: '99999', offset: '0', sortBy: 'nickname', sort: 'ASC' };
            const allResults = await Repository.findAll(entity, countQueries);
            const allData = applyRegionFilter(allResults?.data || []);
            const q = filters.search.toLowerCase();
            const filtered = allData.filter((p: any) =>
                (p.nickname || '').toLowerCase().includes(q) ||
                (p.firstName || '').toLowerCase().includes(q) ||
                (p.lastName || '').toLowerCase().includes(q) ||
                (p.currentTeamName || '').toLowerCase().includes(q)
            );
            const total = filtered.length;
            const totalPages = Math.max(1, Math.ceil(total / limit));
            const data = filtered.slice(offset, offset + limit);
            return { data, total, page, totalPages, limit };
        }

        const countQueries: any = { ...where, limit: '99999', offset: '0' };
        const countResults = await Repository.findAll(entity, countQueries);
        const total = applyRegionFilter(countResults?.data || []).length;

        if (regionCountries) {
            const allQueries: any = { ...where, limit: '99999', offset: '0', sortBy: 'nickname', sort: 'ASC' };
            const allResults = await Repository.findAll(entity, allQueries);
            const filtered = applyRegionFilter(allResults?.data || []);
            const totalPages = Math.max(1, Math.ceil(filtered.length / limit));
            const data = filtered.slice(offset, offset + limit);
            return { data, total: filtered.length, page, totalPages, limit };
        }

        const queries: any = {
            ...where,
            limit: String(limit),
            offset: String(offset),
            sortBy: 'nickname',
            sort: 'ASC',
        };

        const results = await Repository.findAll(entity, queries);
        const data = results?.data || [];
        const totalPages = Math.max(1, Math.ceil(total / limit));

        return { data, total, page, totalPages, limit };
    }

    async getPlayerBySlug(slug: string): Promise<any | null> {
        const entity = this.getEntity('EsportsPlayersEntity');
        if (!entity) return null;
        return await Repository.findOne(entity, { slug });
    }

    async getPlayerHistory(playerExternalId: string): Promise<any[]> {
        const histEntity = this.getEntity('EsportsPlayerHistoryEntity');
        if (!histEntity) return [];
        const results = await Repository.findAll(histEntity, {
            playerExternalId,
            sortBy: 'joinDate',
            sort: 'DESC',
        });
        return results?.data || [];
    }

    async getPlayerStats(playerExternalId: string): Promise<any[]> {
        const statsEntity = this.getEntity('EsportsPlayerStatsEntity');
        if (!statsEntity) return [];
        const results = await Repository.findAll(statsEntity, { playerExternalId });
        return results?.data || [];
    }

    async getFreeAgents(game?: string, limit = 50): Promise<any[]> {
        const entity = this.getEntity('EsportsPlayersEntity');
        if (!entity) return [];

        const queries: any = {
            status: 'free_agent',
            active: true,
            limit: String(limit),
            sortBy: 'nickname',
            sort: 'ASC',
        };
        if (game && game !== 'all') queries.game = game;

        const results = await Repository.findAll(entity, queries);
        return results?.data || [];
    }

    private getEntity(name: string): any {
        try {
            return Repository.getEntity(name);
        } catch {
            return null;
        }
    }
}
