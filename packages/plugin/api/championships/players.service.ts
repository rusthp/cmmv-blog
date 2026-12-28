import { Service, Logger, Config, Cron } from '@cmmv/core';
import { Repository } from '@cmmv/repository';

const PANDASCORE_BASE = 'https://api.pandascore.co';
const SUPPORTED_GAMES = ['csgo', 'dota2', 'valorant', 'r6siege', 'lol'];

interface LiquipediaPlayerData {
    roles: string[];
    socials: Record<string, string>;
    nationality: string;
    birthday: string;
    realName: string;
}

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
    private static matchCache = new Map<string, { data: any; ts: number }>();
    private static tournamentCache = new Map<string, { data: any; ts: number }>();
    private static readonly CACHE_TTL = 3600_000; // 1 hour
    private static readonly CACHE_MAX_ENTRIES = 500;
    private static readonly MATCH_PAGE_SIZE = 15;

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

    @Cron('15 */2 * * *')
    async cronEnrichHistory() {
        PlayersService.logger.log('[liquipedia-history] Starting cron enrichment batch');
        const result = await this.enrichHistoryFromLiquipedia(undefined, 15);
        PlayersService.logger.log(`[liquipedia-history] Cron done: ${result.enriched} enriched, ${result.errors.length} errors`);
    }

    @Cron('45 */6 * * *')
    async cronEnrichRoles() {
        PlayersService.logger.log('[player-roles] Starting role enrichment batch');
        const result = await this.enrichRolesFromLiquipedia(10);
        PlayersService.logger.log(`[player-roles] Cron done: ${result.enriched} enriched, ${result.skipped} skipped, ${result.errors.length} errors`);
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
        const maxPages = Config.get<number>('blog.playerSyncMaxPages', 10);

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

        const rosterCount = await this.syncRostersFromTeams(game);
        total += rosterCount;

        PlayersService.logger.log(`[players] ${game}: synced ${total} players (incl. ${rosterCount} from team rosters)`);
        return total;
    }

    private static readonly TIER1_TEAM_SLUGS: Record<string, string[]> = {
        csgo: [
            'natus-vincere', 'spirit', 'faze', 'g2', 'vitality-cs-go',
            'mousesports-cs-go', 'heroic', 'furia', 'liquid-cs-go', 'complexity-gaming', 'cloud9',
            'eternal-fire', 'pain-gaming', 'imperial-esport', 'the-mongolz', 'virtus-pro',
            'big', 'flyquest', '3dmax', 'astralis', 'saw', 'betboom-team', '9z-team',
            'mibr', 'wildcard-gaming', 'gamerlegion', 'monte', 'nemiga',
            'falcons-esports', 'nrg', 'dundu',
        ],
        valorant: [
            'sentinels', 'loud', 'fnatic', 'drx', 'paper-rex', 'gen-g', 'team-heretics',
            'leviatan', 'edward-gaming', 'furia', 'nrg', 'cloud9', 'evil-geniuses',
            'team-liquid', '100-thieves', 'g2-esports', 'karmine-corp', 'fut-esports',
            'natus-vincere', 'bleed-esports', 'talon-esports', 'global-esports',
        ],
        lol: [
            't1', 'gen-g', 'hanwha-life-esports', 'dplus-kia', 'kt-rolster',
            'bilibili-gaming', 'jdg-intel', 'weibo-gaming', 'top-esports', 'lng-esports',
            'g2-esports', 'fnatic', 'mad-lions', 'team-vitality', 'sk-gaming',
            'cloud9', 'team-liquid', 'flyquest', '100-thieves', 'nrg',
            'loud', 'pain-gaming', 'red-canids', 'furia',
        ],
        dota2: [
            'team-spirit', 'team-liquid', 'gaimin-gladiators', 'tundra-esports',
            'betboom-team', 'xtreme-gaming', 'falcons-esports', 'heroic', 'nigma-galaxy',
            '1win', 'og', 'natus-vincere', 'virtus-pro', 'cloud9', 'beastcoast',
        ],
        r6siege: [
            'g2-esports', 'team-liquid', 'faze-clan', 'w7m-esports', 'natus-vincere',
            'heroic', 'spacestation-gaming', 'darkzero-esports', 'mibr', 'furia',
            'team-secret', 'team-bds', 'wolves-esports',
        ],
    };

    private async syncRostersFromTeams(game: string): Promise<number> {
        let synced = 0;

        const tier1Slugs = PlayersService.TIER1_TEAM_SLUGS[game] || [];
        for (const teamSlug of tier1Slugs) {
            try {
                const results = await this.pandascoreGet(
                    `/${game}/teams?filter[slug]=${encodeURIComponent(teamSlug)}&page[size]=1`
                );
                if (!Array.isArray(results) || results.length === 0) continue;

                const team = results[0];
                if (!Array.isArray(team.players)) continue;

                for (const p of team.players) {
                    try {
                        const fullPlayer = { ...p, current_team: { id: team.id, name: team.name, image_url: team.image_url, location: team.location } };
                        await this.upsertPlayer(fullPlayer, game);
                        synced++;
                    } catch (e: any) {
                        PlayersService.logger.log(`[players] roster upsert failed ${p.slug}: ${e.message}`);
                    }
                }
            } catch (e: any) {
                PlayersService.logger.log(`[players] tier1 team ${teamName} fetch failed: ${e.message}`);
            }
        }

        const maxTeamPages = 3;
        for (let page = 1; page <= maxTeamPages; page++) {
            const teams = await this.pandascoreGet(
                `/${game}/teams?page[size]=50&page[number]=${page}&sort=-modified_at`
            );

            if (!Array.isArray(teams) || teams.length === 0) break;

            for (const team of teams) {
                const roster = team.players;
                if (!Array.isArray(roster)) continue;

                for (const p of roster) {
                    try {
                        const fullPlayer = { ...p, current_team: { id: team.id, name: team.name, image_url: team.image_url, location: team.location } };
                        await this.upsertPlayer(fullPlayer, game);
                        synced++;
                    } catch (e: any) {
                        PlayersService.logger.log(`[players] roster upsert failed ${p.slug}: ${e.message}`);
                    }
                }
            }

            if (teams.length < 50) break;
        }

        return synced;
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
            const ex = existing as any;
            const betterSources = ['manual', 'editorial', 'liquipedia', 'liquipedia_checked', 'hltv'];
            const hasBetterRole = betterSources.includes(ex.roleSource);
            if (hasBetterRole || (ex.role && !role)) {
                delete data.role;
            }
            if (ex.socialJson && ex.socialJson !== '{}' && ex.socialJson !== '[]') {
                delete (data as any).socialJson;
            }
            if (ex.nationality && !data.nationality) {
                delete data.nationality;
            }
            if (ex.birthday && !data.birthday) {
                delete data.birthday;
            }
            await Repository.update(entity, { id: ex.id }, data);
        } else {
            const result = await Repository.insert(entity, data);
            if (!result.success) {
                PlayersService.logger.log(
                    `[players] insert failed ${p.slug}: ${result.message}`
                );
            }
        }

        if (team) {
            const modifiedAt = p.modified_at || team.modified_at || '';
            await this.upsertPlayerHistory(externalId, team, game, role, modifiedAt);
        }
    }

    private async upsertPlayerHistory(
        playerExternalId: string,
        team: any,
        game: string,
        role: string,
        modifiedAt: string = '',
    ): Promise<void> {
        const entity = this.getEntity('EsportsPlayerHistoryEntity');
        if (!entity) return;

        const teamExternalId = String(team.id);
        const teamNameLower = (team.name || '').toLowerCase();

        // Check if any record already exists for this player+team (any source, any leaveDate)
        const allForTeam = await Repository.findAll(entity, {
            playerExternalId,
            game,
            limit: '200',
        });

        const matchingTeam = (allForTeam?.data as any[] || []).find((h: any) =>
            h.teamExternalId === teamExternalId ||
            (h.teamName || '').toLowerCase() === teamNameLower
        );

        if (matchingTeam) {
            // If Draft5 or another source already has this team, just ensure it's open (current)
            if (matchingTeam.leaveDate) {
                await Repository.update(entity, { id: matchingTeam.id }, {
                    leaveDate: '',
                    eventType: 'joined',
                    teamLogo: team.image_url || matchingTeam.teamLogo || '',
                });
            }
            return;
        }

        const openStints = await Repository.findAll(entity, {
            playerExternalId,
            game,
            leaveDate: '',
        });

        const today = new Date().toISOString().split('T')[0];

        if (openStints?.data) {
            for (const stint of openStints.data as any[]) {
                if (stint.teamExternalId !== teamExternalId) {
                    await Repository.update(entity, { id: stint.id }, {
                        leaveDate: today,
                        eventType: 'left',
                    });
                }
            }
        }

        // Use modified_at from PandaScore as approximate join date (better than sync date)
        let joinDate = today;
        if (modifiedAt) {
            try {
                joinDate = new Date(modifiedAt).toISOString().split('T')[0];
            } catch {}
        }

        await Repository.insert(entity, {
            playerExternalId,
            teamExternalId,
            teamName: team.name || '',
            teamLogo: team.image_url || '',
            game,
            joinDate,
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
        region?: string; nationality?: string; search?: string; limit?: number; offset?: number;
        sort?: string; order?: string;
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
        if (filters.nationality && filters.nationality !== 'all') where.nationality = filters.nationality.toUpperCase();
        const REGION_COUNTRIES: Record<string, string[]> = {
            americas: ['US','CA','BR','AR','CL','CO','MX','PE','VE','UY','BO','EC','PY','PA','CR','DO','GT','HN','SV','NI','CU','HT','JM','TT','PR','BS','BB','GY','SR','BZ'],
            europe: ['RU','UA','DK','SE','NO','FI','DE','FR','GB','ES','PT','IT','NL','BE','PL','CZ','SK','AT','CH','HU','RO','BG','RS','HR','BA','SI','ME','MK','AL','GR','TR','LT','LV','EE','BY','MD','GE','AM','AZ','CY','MT','IS','IE','LU','XK'],
            asia: ['CN','KR','JP','IN','PH','ID','MY','SG','TH','VN','TW','HK','MN','KZ','UZ','PK','BD','LK','NP','MM','KH','LA','MO'],
            oceania: ['AU','NZ','FJ','PG'],
        };
        const regionCountries = filters.region ? REGION_COUNTRIES[filters.region] : null;
        if (filters.region && !regionCountries) where.region = filters.region;

        const ALLOWED_SORT: Record<string, string> = {
            nickname: 'nickname',
            currentTeamName: 'currentTeamName',
        };

        const sortBy = (filters.sort && ALLOWED_SORT[filters.sort]) || '';
        const sortOrder = filters.order === 'desc' ? 'DESC' : 'ASC';

        const applyRegionFilter = (rows: any[]) =>
            regionCountries ? rows.filter((p: any) => regionCountries.includes(p.region || p.nationality)) : rows;

        const tier1Set = new Set<string>();
        const gameSlugs = PlayersService.TIER1_TEAM_SLUGS[filters.game || ''] || [];
        for (const s of gameSlugs) tier1Set.add(s);
        if (!filters.game) {
            for (const slugs of Object.values(PlayersService.TIER1_TEAM_SLUGS)) {
                for (const s of slugs) tier1Set.add(s);
            }
        }

        const slugify = (n: string) => n.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');

        const defaultSort = (rows: any[]) => {
            if (sortBy) {
                return rows.sort((a: any, b: any) => {
                    const va = (a[sortBy] || '').toLowerCase();
                    const vb = (b[sortBy] || '').toLowerCase();
                    const cmp = va < vb ? -1 : va > vb ? 1 : 0;
                    return sortOrder === 'DESC' ? -cmp : cmp;
                });
            }
            return rows.sort((a: any, b: any) => {
                const aT1 = tier1Set.has(slugify(a.currentTeamName || '')) ? 0 : 1;
                const bT1 = tier1Set.has(slugify(b.currentTeamName || '')) ? 0 : 1;
                if (aT1 !== bT1) return aT1 - bT1;
                const aTeam = a.currentTeamName ? 0 : 1;
                const bTeam = b.currentTeamName ? 0 : 1;
                if (aTeam !== bTeam) return aTeam - bTeam;
                const aN = (a.nickname || '').toLowerCase();
                const bN = (b.nickname || '').toLowerCase();
                return aN < bN ? -1 : aN > bN ? 1 : 0;
            });
        };

        const allQueries: any = { ...where, limit: '99999', offset: '0', sortBy: 'nickname', sort: 'ASC' };
        const allResults = await Repository.findAll(entity, allQueries);
        let allData = applyRegionFilter(allResults?.data || []);

        if (filters.search) {
            const q = filters.search.toLowerCase();
            allData = allData.filter((p: any) =>
                (p.nickname || '').toLowerCase().includes(q) ||
                (p.firstName || '').toLowerCase().includes(q) ||
                (p.lastName || '').toLowerCase().includes(q) ||
                (p.currentTeamName || '').toLowerCase().includes(q)
            );
        }

        defaultSort(allData);

        const total = allData.length;
        const totalPages = Math.max(1, Math.ceil(total / limit));
        const data = allData.slice(offset, offset + limit);

        return { data, total, page, totalPages, limit };
    }

    async globalSearch(q: string, limit: number = 10): Promise<{ players: any[]; teams: any[]; posts: any[] }> {
        const ds = Repository.getInstance().dataSource;
        const like = `%${q.replace(/[%_]/g, '')}%`;

        const players = await ds.query(
            `SELECT nickname, slug, game, imageUrl, currentTeamName, currentTeamLogo, role
             FROM blog_esports_players
             WHERE active = 1 AND (nickname LIKE ? OR firstName LIKE ? OR lastName LIKE ?)
             ORDER BY
               CASE WHEN LOWER(nickname) = LOWER(?) THEN 0
                    WHEN LOWER(nickname) LIKE LOWER(? || '%') THEN 1
                    ELSE 2 END,
               nickname COLLATE NOCASE
             LIMIT ?`,
            [like, like, like, q, q, limit],
        );

        const teams = await ds.query(
            `SELECT name, slug, game, logoUrl, region
             FROM blog_esports_teams
             WHERE name LIKE ? OR slug LIKE ?
             ORDER BY
               CASE WHEN LOWER(name) = LOWER(?) THEN 0
                    WHEN LOWER(name) LIKE LOWER(? || '%') THEN 1
                    ELSE 2 END,
               name COLLATE NOCASE
             LIMIT ?`,
            [like, like, q, q, limit],
        );

        let posts: any[] = [];
        try {
            posts = await ds.query(
                `SELECT title, slug, image, publishDate
                 FROM blog_posts
                 WHERE status = 'published' AND (title LIKE ? OR content LIKE ?)
                 ORDER BY publishDate DESC
                 LIMIT ?`,
                [like, like, limit],
            );
        } catch {}

        return { players, teams, posts };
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
        const rows = results?.data || [];
        const seen = new Set<string>();
        return rows.filter((h: any) => {
            const key = `${h.teamExternalId}|${h.game}|${h.joinDate}`;
            if (seen.has(key)) return false;
            seen.add(key);
            return true;
        });
    }

    async getPlayerStats(playerExternalId: string): Promise<any[]> {
        const statsEntity = this.getEntity('EsportsPlayerStatsEntity');
        if (!statsEntity) return [];
        const results = await Repository.findAll(statsEntity, { playerExternalId });
        return results?.data || [];
    }

    async getTeamNames(game?: string): Promise<Array<{ name: string; count: number; tier1: boolean }>> {
        const ds = Repository.getInstance().dataSource;
        const params: any[] = [];
        let gameFilter = '';
        if (game && game !== 'all') {
            gameFilter = ' AND game = ?';
            params.push(game);
        }
        const rows: Array<{ name: string; count: number }> = await ds.query(
            `SELECT currentTeamName as name, COUNT(*) as count FROM blog_esports_players
             WHERE active = 1 AND currentTeamName IS NOT NULL AND currentTeamName != ''${gameFilter}
             GROUP BY currentTeamName ORDER BY count DESC`,
            params,
        );
        if (!rows) return [];

        const slugify = (n: string) => n.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
        const tier1Set = new Set<string>();
        const gameSlugs = PlayersService.TIER1_TEAM_SLUGS[game || ''] || [];
        for (const s of gameSlugs) tier1Set.add(s);
        if (!game || game === 'all') {
            for (const slugs of Object.values(PlayersService.TIER1_TEAM_SLUGS)) {
                for (const s of slugs) tier1Set.add(s);
            }
        }

        const result = rows.map(r => ({
            name: r.name,
            count: r.count,
            tier1: tier1Set.has(slugify(r.name)),
        }));

        result.sort((a, b) => {
            if (a.tier1 !== b.tier1) return a.tier1 ? -1 : 1;
            return b.count - a.count;
        });

        return result;
    }

    async getFreeAgents(game?: string, limit = 50, role?: string, nationality?: string): Promise<any[]> {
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
        if (role && role !== 'all') queries.role = role;
        if (nationality && nationality !== 'all') queries.nationality = nationality.toUpperCase();

        const results = await Repository.findAll(entity, queries);
        return results?.data || [];
    }

    async getNationalities(game?: string): Promise<Array<{ code: string; count: number }>> {
        const ds = Repository.getInstance().dataSource;
        const params: any[] = [];
        let gameFilter = '';
        if (game && game !== 'all') {
            gameFilter = ' AND game = ?';
            params.push(game);
        }
        const rows = await ds.query(
            `SELECT nationality as code, COUNT(*) as count FROM blog_esports_players
             WHERE active = 1 AND nationality IS NOT NULL AND nationality != ''${gameFilter}
             GROUP BY nationality ORDER BY count DESC`,
            params,
        );
        return rows || [];
    }

    // ─── Liquipedia History Enrichment ────────────────────────────

    private static readonly GAME_WIKI: Record<string, string> = {
        csgo: 'counterstrike',
        dota2: 'dota2',
        lol: 'leagueoflegends',
        valorant: 'valorant',
        r6siege: 'rainbowsix',
    };

    async enrichHistoryFromLiquipedia(game?: string, limit = 50): Promise<{ enriched: number; errors: string[] }> {
        const entity = this.getEntity('EsportsPlayersEntity');
        const histEntity = this.getEntity('EsportsPlayerHistoryEntity');
        if (!entity || !histEntity) return { enriched: 0, errors: ['entities not found'] };

        // Find players that still have pandascore-sourced history (unreliable dates)
        const pandaHistory = await Repository.findAll(histEntity, {
            dataSource: 'pandascore',
            limit: String(limit * 2),
            sortBy: 'createdAt',
            sort: 'ASC',
        });
        const pandaPlayerIds = new Set<string>();
        for (const h of (pandaHistory?.data || []) as any[]) {
            pandaPlayerIds.add(h.playerExternalId);
            if (pandaPlayerIds.size >= limit) break;
        }

        if (pandaPlayerIds.size === 0) return { enriched: 0, errors: [] };

        // Fetch player details for those with pandascore history
        const players: any[] = [];
        for (const externalId of pandaPlayerIds) {
            const p = await Repository.findOne(entity, { externalId });
            if (p && (!game || game === 'all' || (p as any).game === game)) {
                players.push(p);
            }
        }

        let enriched = 0;
        const errors: string[] = [];

        for (let i = 0; i < players.length; i++) {
            const player = players[i];
            try {
                const wiki = PlayersService.GAME_WIKI[player.game];
                if (!wiki) continue;

                const pageName = player.nickname || player.slug;
                if (!pageName) continue;

                // Respect Liquipedia rate limit: 5s between requests
                if (i > 0) await new Promise(r => setTimeout(r, 5000));

                const historyResult = await this.fetchLiquipediaHistory(wiki, pageName);
                if (historyResult === 'rate_limited') {
                    PlayersService.logger.log(`[liquipedia-history] Rate limited, stopping batch at ${i}/${players.length}`);
                    break;
                }
                if (historyResult.length === 0) {
                    const pHist = await Repository.findAll(histEntity, {
                        playerExternalId: player.externalId,
                        dataSource: 'pandascore',
                        limit: '100',
                    });
                    for (const h of (pHist?.data || []) as any[]) {
                        await Repository.update(histEntity, { id: h.id }, { dataSource: 'pandascore_checked' });
                    }
                    continue;
                }
                const history = historyResult;

                // Delete existing pandascore-sourced history (unreliable dates)
                const existing = await Repository.findAll(histEntity, {
                    playerExternalId: player.externalId,
                    limit: '100',
                });
                if (existing?.data) {
                    for (const h of existing.data as any[]) {
                        if (h.dataSource === 'pandascore') {
                            await Repository.delete(histEntity, { id: h.id });
                        }
                    }
                }

                // Insert Liquipedia history
                for (const h of history) {
                    await Repository.insert(histEntity, {
                        playerExternalId: player.externalId,
                        teamExternalId: h.teamSlug,
                        teamName: h.teamName,
                        teamLogo: '',
                        game: player.game,
                        joinDate: h.joinDate,
                        leaveDate: h.leaveDate,
                        role: '',
                        eventType: h.leaveDate ? 'left' : 'joined',
                        dataSource: 'liquipedia',
                    });
                }

                PlayersService.logger.log(`[liquipedia-history] enriched ${player.nickname}: ${history.length} entries`);
                enriched++;
            } catch (e: any) {
                errors.push(`${player.slug}: ${e.message}`);
            }
        }

        return { enriched, errors };
    }

    private async fetchLiquipediaHistory(
        wiki: string,
        playerName: string,
    ): Promise<Array<{ teamName: string; teamSlug: string; joinDate: string; leaveDate: string }> | 'rate_limited'> {
        // Try capitalized first (most pages), then original nickname (for names like NiKo, FalleN)
        const capitalized = playerName.charAt(0).toUpperCase() + playerName.slice(1);
        const candidates = [capitalized];
        if (playerName !== capitalized) candidates.push(playerName);

        for (const pageName of candidates) {
            const result = await this.fetchLiquipediaPage(wiki, pageName);
            if (result === 'rate_limited') return 'rate_limited';
            if (result.length > 0) return result;
            if (candidates.indexOf(pageName) < candidates.length - 1) {
                await new Promise(r => setTimeout(r, 3000));
            }
        }
        return [];
    }

    private async fetchLiquipediaPage(
        wiki: string,
        pageName: string,
    ): Promise<Array<{ teamName: string; teamSlug: string; joinDate: string; leaveDate: string }> | 'rate_limited'> {
        const url = `https://liquipedia.net/${wiki}/api.php?action=parse&page=${encodeURIComponent(pageName)}&prop=wikitext&format=json`;

        const res = await fetch(url, {
            headers: {
                'User-Agent': 'ProPlayNews/1.0 (https://proplaynews.com.br; admin@proplaynews.com.br)',
                'Accept-Encoding': 'gzip',
                'Accept': 'application/json',
            },
            signal: AbortSignal.timeout(10000),
        });

        if (res.status === 429) {
            PlayersService.logger.log(`[liquipedia-history] 429 rate limited for ${pageName}`);
            return 'rate_limited';
        }

        if (!res.ok) return [];

        const text = await res.text();
        let data: any;
        try {
            data = JSON.parse(text);
        } catch {
            PlayersService.logger.log(`[liquipedia-history] non-JSON response for ${pageName} (rate limited)`);
            return 'rate_limited';
        }

        if (data.error) return [];

        const wikitext = data.parse?.wikitext?.['*'] || '';
        return this.parseLiquipediaTeamHistory(wikitext);
    }

    private parseLiquipediaTeamHistory(
        wikitext: string,
    ): Array<{ teamName: string; teamSlug: string; joinDate: string; leaveDate: string }> {
        const results: Array<{ teamName: string; teamSlug: string; joinDate: string; leaveDate: string }> = [];
        const thRegex = /\{\{TH\|([^|]+)\|([^|}]+)(?:\|([^}]+))?\}\}/g;
        let m: RegExpExecArray | null;

        while ((m = thRegex.exec(wikitext)) !== null) {
            const dateRange = m[1].trim();
            const teamName = m[2].trim();
            const note = (m[3] || '').trim().toLowerCase();

            if (note === 'org') continue;

            // Split on em-dash (—) with optional spaces
            const parts = dateRange.split(/\s*—\s*/);
            if (parts.length < 2) continue;

            const joinRaw = parts[0].trim();
            const leaveRaw = parts[1].trim();

            const joinDate = this.normalizeLiquipediaDate(joinRaw);
            if (!joinDate) continue;

            const leaveDate = leaveRaw.includes('Present') ? '' : this.normalizeLiquipediaDate(leaveRaw);

            const teamSlug = teamName.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '');

            results.push({ teamName, teamSlug, joinDate, leaveDate: leaveDate || '' });
        }

        return results;
    }

    private normalizeLiquipediaDate(raw: string): string {
        const cleaned = raw.replace(/'''/g, '').trim();
        if (cleaned.includes('Present')) return '';
        if (/^\d{4}$/.test(cleaned)) return `${cleaned}-01-01`;
        // Replace unknown month/day segments: "??"->"01", "0?"->"01"
        const parts = cleaned.split('-');
        if (parts.length !== 3) return '';
        const year = parts[0].replace(/\?/g, '0');
        const month = parts[1].includes('?') ? '01' : parts[1];
        const day = parts[2].includes('?') ? '01' : parts[2];
        const normalized = `${year}-${month}-${day}`;
        if (!/^\d{4}-\d{2}-\d{2}$/.test(normalized)) return '';
        return normalized;
    }

    // ─── Player Matches & Tournaments (PandaScore, cached) ─────

    private static evictStaleCache(cache: Map<string, { data: any; ts: number }>) {
        if (cache.size <= PlayersService.CACHE_MAX_ENTRIES) return;
        const now = Date.now();
        for (const [k, v] of cache) {
            if (now - v.ts > PlayersService.CACHE_TTL) cache.delete(k);
        }
        if (cache.size > PlayersService.CACHE_MAX_ENTRIES) {
            const excess = cache.size - PlayersService.CACHE_MAX_ENTRIES;
            let deleted = 0;
            for (const k of cache.keys()) {
                if (deleted >= excess) break;
                cache.delete(k);
                deleted++;
            }
        }
    }

    async getPlayerMatches(externalId: string, game: string, limit = 15): Promise<any[]> {
        const safeLimit = Math.min(Math.max(limit || 15, 1), 50);
        const cacheKey = `${externalId}:${game}`;
        const cached = PlayersService.matchCache.get(cacheKey);
        if (cached && Date.now() - cached.ts < PlayersService.CACHE_TTL) return cached.data.slice(0, safeLimit);

        try {
            const past = await this.pandascoreGet(
                `/players/${externalId}/matches?sort=-begin_at&page[size]=${PlayersService.MATCH_PAGE_SIZE}&filter[status]=finished`
            );

            const matches = Array.isArray(past) ? past.map((m: any) => ({
                id: m.id,
                name: m.name || '',
                beginAt: m.begin_at || '',
                status: m.status || '',
                matchType: m.match_type || '',
                numberOfGames: m.number_of_games || 0,
                tournamentName: m.serie?.full_name || m.tournament?.name || m.league?.name || '',
                tournamentStage: m.tournament?.name || '',
                tournamentSlug: m.tournament?.slug || '',
                tournamentImage: m.tournament?.image_url || m.league?.image_url || '',
                opponents: (m.opponents || []).map((o: any) => ({
                    id: o.opponent?.id,
                    name: o.opponent?.name || '',
                    acronym: o.opponent?.acronym || '',
                    imageUrl: o.opponent?.image_url || '',
                })),
                results: (m.results || []).map((r: any) => ({
                    teamId: r.team_id,
                    score: r.score ?? 0,
                })),
                winnerId: m.winner_id,
                games: (m.games || []).map((g: any) => ({
                    id: g.id,
                    position: g.position,
                    status: g.status,
                    winnerId: g.winner?.id,
                    map: g.map?.name || '',
                })),
            })) : [];

            PlayersService.evictStaleCache(PlayersService.matchCache);
            PlayersService.matchCache.set(cacheKey, { data: matches, ts: Date.now() });
            return matches.slice(0, safeLimit);
        } catch (e: any) {
            PlayersService.logger.log(`[players] getPlayerMatches ${externalId}: ${e.message}`);
            return [];
        }
    }

    async getPlayerTournaments(externalId: string, game: string): Promise<any[]> {
        const cacheKey = `${externalId}:${game}`;
        const cached = PlayersService.tournamentCache.get(cacheKey);
        if (cached && Date.now() - cached.ts < PlayersService.CACHE_TTL) return cached.data;

        try {
            const data = await this.pandascoreGet(
                `/players/${externalId}/tournaments?sort=-begin_at&page[size]=50`
            );

            const tournaments = Array.isArray(data) ? data.map((t: any) => ({
                id: t.id,
                name: t.name || '',
                slug: t.slug || '',
                beginAt: t.begin_at || '',
                endAt: t.end_at || '',
                tier: t.tier || '',
                prizepool: t.prizepool || '',
                leagueName: t.league?.name || '',
                leagueImage: t.league?.image_url || '',
                serieFullName: t.serie?.full_name || '',
                teams: (t.teams || []).map((team: any) => ({
                    id: team.id,
                    name: team.name || '',
                    acronym: team.acronym || '',
                    imageUrl: team.image_url || '',
                })),
            })) : [];

            PlayersService.evictStaleCache(PlayersService.tournamentCache);
            PlayersService.tournamentCache.set(cacheKey, { data: tournaments, ts: Date.now() });
            return tournaments;
        } catch (e: any) {
            PlayersService.logger.log(`[players] getPlayerTournaments ${externalId}: ${e.message}`);
            return [];
        }
    }

    // ─── Liquipedia Full Enrichment (roles + socials + bio) ─────

    private static readonly SOCIAL_FIELDS = [
        'twitter', 'twitch', 'instagram', 'youtube', 'steam', 'facebook',
    ] as const;

    private static readonly ROLE_NORMALIZE: Record<string, string> = {
        'rifler': 'rifler',
        'awper': 'awper',
        'in-game leader': 'igl',
        'in-game_leader': 'igl',
        'entry fragger': 'entry',
        'entry_fragger': 'entry',
        'lurker': 'lurker',
        'support': 'support',
        'coach': 'coach',
        'analyst': 'analyst',
        'carry': 'carry',
        'mid': 'mid',
        'offlane': 'offlane',
        'offlaner': 'offlane',
        'soft support': 'soft_support',
        'hard support': 'hard_support',
        'position 4': 'soft_support',
        'position 5': 'hard_support',
        'duelist': 'duelist',
        'controller': 'controller',
        'sentinel': 'sentinel',
        'initiator': 'initiator',
        'flex': 'flex',
        'top': 'top',
        'jungle': 'jungle',
        'jungler': 'jungle',
        'adc': 'adc',
        'bot': 'adc',
    };

    async enrichRolesFromLiquipedia(limit = 10): Promise<{ enriched: number; skipped: number; errors: string[] }> {
        const entity = this.getEntity('EsportsPlayersEntity');
        if (!entity) return { enriched: 0, skipped: 0, errors: ['entity not found'] };

        const players: any[] = [];
        for (const game of SUPPORTED_GAMES) {
            const wiki = PlayersService.GAME_WIKI[game];
            if (!wiki) continue;

            const result = await Repository.findAll(entity, {
                game,
                limit: String(limit * 3),
                sortBy: 'updatedAt',
                sort: 'ASC',
            });

            const raw: any[] = result?.data || (Array.isArray(result) ? result : []);
            for (const p of raw) {
                const needsRole = !p.role && p.roleSource !== 'liquipedia_checked';
                const needsSocials = !p.socialJson || p.socialJson === '{}';
                if (needsRole || needsSocials) {
                    players.push(p);
                    if (players.length >= limit) break;
                }
            }
            if (players.length >= limit) break;
        }

        if (players.length === 0) return { enriched: 0, skipped: 0, errors: [] };

        let enriched = 0;
        let skipped = 0;
        const errors: string[] = [];

        for (let i = 0; i < players.length; i++) {
            const player = players[i];
            try {
                const wiki = PlayersService.GAME_WIKI[player.game];
                if (!wiki) continue;

                const pageName = player.nickname || player.slug;
                if (!pageName) continue;

                if (i > 0) await new Promise(r => setTimeout(r, 10000));

                const pageData = await this.fetchLiquipediaFullData(wiki, pageName);
                if (pageData === 'rate_limited') {
                    PlayersService.logger.log(`[player-enrich] Rate limited at ${i}/${players.length}, waiting 60s and retrying once`);
                    await new Promise(r => setTimeout(r, 60000));
                    const retry = await this.fetchLiquipediaFullData(wiki, pageName);
                    if (retry === 'rate_limited') {
                        PlayersService.logger.log(`[player-enrich] Still rate limited, stopping batch`);
                        break;
                    }
                    if (retry) {
                        await this.applyLiquipediaData(entity, player, retry);
                        enriched++;
                    } else {
                        await Repository.update(entity, { id: player.id }, {
                            roleSource: 'liquipedia_checked',
                            updatedAt: new Date().toISOString(),
                        });
                        skipped++;
                    }
                    continue;
                }

                if (!pageData) {
                    await Repository.update(entity, { id: player.id }, {
                        roleSource: 'liquipedia_checked',
                        updatedAt: new Date().toISOString(),
                    });
                    skipped++;
                    continue;
                }

                await this.applyLiquipediaData(entity, player, pageData);
                enriched++;
            } catch (e: any) {
                errors.push(`${player.nickname}: ${e.message}`);
            }
        }

        return { enriched, skipped, errors };
    }

    private async applyLiquipediaData(
        entity: any,
        player: any,
        data: LiquipediaPlayerData,
    ): Promise<void> {
        const update: Record<string, any> = { updatedAt: new Date().toISOString() };
        const parts: string[] = [];

        if (data.roles.length > 0) {
            update.role = data.roles[0];
            update.secondaryRole = data.roles.length > 1 ? data.roles[1] : '';
            update.roleSource = 'liquipedia';
            parts.push(`role=${data.roles.join('/')}`);
        } else if (!player.role) {
            update.roleSource = 'liquipedia_checked';
        }

        if (Object.keys(data.socials).length > 0) {
            let existing: Record<string, string> = {};
            if (player.socialJson) {
                try { existing = JSON.parse(player.socialJson); } catch {}
            }
            const merged = { ...existing, ...data.socials };
            update.socialJson = JSON.stringify(merged);
            parts.push(`socials=${Object.keys(data.socials).join(',')}`);
        }

        if (data.nationality && !player.nationality) {
            update.nationality = data.nationality;
            parts.push(`nat=${data.nationality}`);
        }

        if (data.birthday && !player.birthday) {
            update.birthday = data.birthday;
            parts.push(`bday=${data.birthday}`);
        }

        if (data.realName && !player.firstName) {
            const nameParts = data.realName.split(/\s+/);
            if (nameParts.length >= 2) {
                update.firstName = nameParts[0];
                update.lastName = nameParts.slice(1).join(' ');
            } else {
                update.firstName = data.realName;
            }
            parts.push(`name=${data.realName}`);
        }

        await Repository.update(entity, { id: player.id }, update);
        PlayersService.logger.log(`[player-enrich] ${player.nickname}: ${parts.join(', ') || 'checked'}`);
    }

    private async fetchLiquipediaFullData(
        wiki: string,
        playerName: string,
    ): Promise<LiquipediaPlayerData | null | 'rate_limited'> {
        const capitalized = playerName.charAt(0).toUpperCase() + playerName.slice(1);
        const candidates = [capitalized];
        if (playerName !== capitalized) candidates.push(playerName);

        for (const pageName of candidates) {
            const apiUrl = `https://liquipedia.net/${wiki}/api.php?action=parse&page=${encodeURIComponent(pageName)}&prop=wikitext&format=json`;
            try {
                const res = await fetch(apiUrl, {
                    headers: {
                        'User-Agent': 'ProPlayNews/1.0 (https://proplaynews.com.br; admin@proplaynews.com.br)',
                        'Accept-Encoding': 'gzip',
                        'Accept': 'application/json',
                    },
                    signal: AbortSignal.timeout(10000),
                });

                if (res.status === 429) return 'rate_limited';
                if (!res.ok) continue;

                const text = await res.text();
                let data: any;
                try { data = JSON.parse(text); } catch { return 'rate_limited'; }
                if (data.error) continue;

                const wikitext: string = data.parse?.wikitext?.['*'] || '';
                const parsed = this.parseFullWikitext(wikitext);
                if (parsed.roles.length > 0 || Object.keys(parsed.socials).length > 0) return parsed;
            } catch {
                continue;
            }

            if (candidates.indexOf(pageName) < candidates.length - 1) {
                await new Promise(r => setTimeout(r, 5000));
            }
        }

        return null;
    }

    private parseFullWikitext(wikitext: string): LiquipediaPlayerData {
        const result: LiquipediaPlayerData = {
            roles: [],
            socials: {},
            nationality: '',
            birthday: '',
            realName: '',
        };

        result.roles = this.parseRolesFromWikitext(wikitext);

        for (const field of PlayersService.SOCIAL_FIELDS) {
            const match = wikitext.match(new RegExp(`\\|\\s*${field}\\s*=\\s*([^\\n|}{]+)`, 'i'));
            if (match) {
                const val = match[1].trim();
                if (!val) continue;
                result.socials[field] = this.buildSocialUrl(field, val);
            }
        }

        const countryMatch = wikitext.match(/\|\s*(?:country|nationality)\s*=\s*([^\n|}{]+)/i);
        if (countryMatch) {
            const raw = countryMatch[1].trim().toUpperCase();
            if (/^[A-Z]{2}$/.test(raw)) result.nationality = raw;
            else result.nationality = this.countryNameToCode(raw) || '';
        }

        const bdayMatch = wikitext.match(/\|\s*birth_date\s*=\s*\{\{[^}]*\|(\d{4})\|(\d{1,2})\|(\d{1,2})\}\}/i);
        if (bdayMatch) {
            const y = bdayMatch[1];
            const m = bdayMatch[2].padStart(2, '0');
            const d = bdayMatch[3].padStart(2, '0');
            result.birthday = `${y}-${m}-${d}`;
        }

        const nameMatch = wikitext.match(/\|\s*(?:romanized_?name|name)\s*=\s*([^\n|}{]+)/i);
        if (nameMatch) {
            const name = nameMatch[1].trim();
            if (name && name.length > 1 && !name.includes('{{')) result.realName = name;
        }

        return result;
    }

    private static readonly SOCIAL_HOSTS: Record<string, string[]> = {
        twitter: ['x.com', 'twitter.com', 'www.twitter.com'],
        twitch: ['twitch.tv', 'www.twitch.tv'],
        instagram: ['instagram.com', 'www.instagram.com'],
        youtube: ['youtube.com', 'www.youtube.com', 'youtu.be'],
        steam: ['steamcommunity.com'],
        facebook: ['facebook.com', 'www.facebook.com'],
    };

    private buildSocialUrl(field: string, value: string): string {
        if (value.startsWith('http://') || value.startsWith('https://')) {
            try {
                const u = new URL(value);
                if (u.protocol !== 'https:') return '';
                const allowed = PlayersService.SOCIAL_HOSTS[field];
                if (!allowed || !allowed.includes(u.hostname)) return '';
                return value;
            } catch { return ''; }
        }
        if (!/^[A-Za-z0-9_.\-\/]+$/.test(value)) return '';
        switch (field) {
            case 'twitter': return `https://x.com/${value}`;
            case 'twitch': return `https://twitch.tv/${value}`;
            case 'instagram': return `https://instagram.com/${value}`;
            case 'youtube': return value.startsWith('UC') || value.startsWith('channel/')
                ? `https://youtube.com/channel/${value.replace('channel/', '')}`
                : `https://youtube.com/@${value}`;
            case 'steam': return /^\d+$/.test(value)
                ? `https://steamcommunity.com/profiles/${value}`
                : `https://steamcommunity.com/id/${value}`;
            case 'facebook': return `https://facebook.com/${value}`;
            default: return '';
        }
    }

    private static readonly COUNTRY_CODES: Record<string, string> = {
        'BRAZIL': 'BR', 'UNITED STATES': 'US', 'RUSSIA': 'RU', 'UKRAINE': 'UA',
        'DENMARK': 'DK', 'SWEDEN': 'SE', 'FRANCE': 'FR', 'GERMANY': 'DE',
        'POLAND': 'PL', 'FINLAND': 'FI', 'NORWAY': 'NO', 'CANADA': 'CA',
        'CHINA': 'CN', 'SOUTH KOREA': 'KR', 'KOREA': 'KR', 'JAPAN': 'JP',
        'PHILIPPINES': 'PH', 'INDONESIA': 'ID', 'TURKEY': 'TR', 'ISRAEL': 'IL',
        'ARGENTINA': 'AR', 'CHILE': 'CL', 'MEXICO': 'MX', 'PERU': 'PE',
        'AUSTRALIA': 'AU', 'UNITED KINGDOM': 'GB', 'NETHERLANDS': 'NL',
        'BELGIUM': 'BE', 'SPAIN': 'ES', 'PORTUGAL': 'PT', 'ITALY': 'IT',
        'CZECH REPUBLIC': 'CZ', 'CZECHIA': 'CZ', 'SLOVAKIA': 'SK',
        'AUSTRIA': 'AT', 'SWITZERLAND': 'CH', 'HUNGARY': 'HU', 'ROMANIA': 'RO',
        'BULGARIA': 'BG', 'SERBIA': 'RS', 'CROATIA': 'HR', 'GREECE': 'GR',
        'LATVIA': 'LV', 'LITHUANIA': 'LT', 'ESTONIA': 'EE', 'MONGOLIA': 'MN',
        'KAZAKHSTAN': 'KZ', 'UZBEKISTAN': 'UZ', 'INDIA': 'IN', 'PAKISTAN': 'PK',
        'SINGAPORE': 'SG', 'MALAYSIA': 'MY', 'THAILAND': 'TH', 'VIETNAM': 'VN',
        'TAIWAN': 'TW', 'HONG KONG': 'HK', 'COLOMBIA': 'CO', 'URUGUAY': 'UY',
        'BOLIVIA': 'BO', 'JORDAN': 'JO', 'LEBANON': 'LB', 'MOROCCO': 'MA',
        'BOSNIA AND HERZEGOVINA': 'BA', 'MONTENEGRO': 'ME', 'NORTH MACEDONIA': 'MK',
        'GEORGIA': 'GE', 'ARMENIA': 'AM', 'AZERBAIJAN': 'AZ', 'BELARUS': 'BY',
        'MOLDOVA': 'MD', 'ICELAND': 'IS', 'IRELAND': 'IE', 'NEW ZEALAND': 'NZ',
    };

    private countryNameToCode(name: string): string {
        return PlayersService.COUNTRY_CODES[name] || '';
    }

    private parseRolesFromWikitext(wikitext: string): string[] {
        const roles: string[] = [];

        const roleMatch = wikitext.match(/\|\s*role\s*=\s*([^\n|}{]+)/i);
        if (roleMatch) {
            const rawRoles = roleMatch[1].trim();
            const parts = rawRoles.split(/\s*,\s*|\s*&\s*|\s*\/\s*/);
            for (const part of parts) {
                const cleaned = part.replace(/\{\{[^}]*\}\}/g, '').replace(/\[\[([^\]|]*\|)?([^\]]*)\]\]/g, '$2').trim().toLowerCase();
                if (!cleaned) continue;
                const normalized = PlayersService.ROLE_NORMALIZE[cleaned] || cleaned;
                if (normalized && !roles.includes(normalized)) roles.push(normalized);
            }
        }

        const role2Match = wikitext.match(/\|\s*role2\s*=\s*([^\n|}{]+)/i);
        if (role2Match) {
            const cleaned = role2Match[1].replace(/\{\{[^}]*\}\}/g, '').replace(/\[\[([^\]|]*\|)?([^\]]*)\]\]/g, '$2').trim().toLowerCase();
            const normalized = PlayersService.ROLE_NORMALIZE[cleaned] || cleaned;
            if (normalized && !roles.includes(normalized)) roles.push(normalized);
        }

        return roles;
    }

    private getEntity(name: string): any {
        try {
            return Repository.getEntity(name);
        } catch {
            return null;
        }
    }
}
