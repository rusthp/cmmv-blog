import { Service, Logger, Config, Cron } from '@cmmv/core';
import { Repository } from '@cmmv/repository';
import { mergeExternalIds } from './tournament-merger.utils';
import { LiquipediaService } from './liquipedia.service';
import { HltvService } from './hltv.service';

const PANDASCORE_BASE = 'https://api.pandascore.co';

const SUPPORTED_GAMES = ['csgo', 'dota2', 'valorant', 'r6siege', 'lol'];

@Service('blog_championships')
export class ChampionshipsService {
  private static readonly logger = new Logger('ChampionshipsService');
  // Static: @Cron handlers run without the constructed instance, so instance fields are undefined there.
  private static readonly staleHealedAt = new Map<string, number>();

  constructor(
    private readonly liquipediaService?: LiquipediaService,
    private readonly hltvService?: HltvService,
  ) {}

  static warn(msg: string) {
    try {
      ChampionshipsService.logger.log(msg);
    } catch {}
  }
  static log(msg: string) {
    try {
      ChampionshipsService.logger.log(msg);
    } catch {}
  }

  private get apiToken(): string {
    return Config.get<string>('blog.pandascoreToken', '');
  }

  private get headers() {
    return {
      Authorization: `Bearer ${this.apiToken}`,
      Accept: 'application/json',
    };
  }

  // ─── Cron Jobs ────────────────────────────────────────────────

  @Cron('0 */2 * * *')
  async cronSyncTournaments() {
    if (!this.apiToken) return;
    await this.syncTournaments();
    await this.fixStaleTournamentStatuses();
  }

  @Cron('0 * * * *')
  async cronSyncOngoingTournaments() {
    if (!this.apiToken) return;
    await this.syncOngoingTournamentMatches();
    await this.fixStaleTournamentStatuses();
  }

  @Cron('*/15 * * * *')
  async cronSyncMatches() {
    if (!this.apiToken) return;
    await this.syncRunningAndUpcomingMatches();
  }

  // ─── Public API ───────────────────────────────────────────────

  async syncAll(): Promise<{ tournaments: number; matches: number; teams: number }> {
    const stats = { tournaments: 0, matches: 0, teams: 0 };

    if (!this.apiToken) {
      ChampionshipsService.warn(
        '[championships] No PandaScore token — set blog.pandascoreToken in settings'
      );
      return stats;
    }

    ChampionshipsService.log('[championships] Full sync starting...');
    stats.tournaments = await this.syncTournaments();

    // Multi-source enrichment: Liquipedia (CS2/Dota2/LoL/Valorant) and HLTV (CS2).
    // Each source upserts via the merge layer (tournament-merger.utils) so PandaScore
    // data is preserved and only empty fields get filled (coverage rule).
    if (this.liquipediaService) {
      try {
        for (const game of ['csgo', 'dota2', 'lol', 'valorant']) {
          const added = await this.liquipediaService.syncTournaments(game);
          stats.tournaments += added;
        }
      } catch (e: any) {
        ChampionshipsService.warn(`[championships] Liquipedia sync failed: ${e.message}`);
      }
    }
    if (this.hltvService) {
      try {
        const hltvStats = await this.hltvService.syncFromRss();
        stats.tournaments += hltvStats.tournaments;
        stats.matches += hltvStats.matches;
      } catch (e: any) {
        ChampionshipsService.warn(`[championships] HLTV sync failed: ${e.message}`);
      }
    }

    await this.fixStaleTournamentStatuses();
    stats.matches += await this.syncAllMatchesFromOngoing();
    stats.teams = await this.syncTeams();
    ChampionshipsService.log(`[championships] Sync done: ${JSON.stringify(stats)}`);
    return stats;
  }

  async syncStale(): Promise<{ fixed: number; matches: number }> {
    const fixed = await this.fixStaleTournamentStatuses();
    const matches = await this.syncOngoingTournamentMatches();
    return { fixed, matches };
  }

  async syncMissingTeams(): Promise<{ updated: number }> {
    const { EsportsTournamentEntity } = this.getEntities();
    if (!EsportsTournamentEntity) return { updated: 0 };

    // Fetch ongoing + upcoming separately to avoid limit gaps across 7k+ total entries
    const [ongoing, upcoming] = await Promise.all([
      Repository.findAll(EsportsTournamentEntity, { status: 'ongoing', limit: '500' }),
      Repository.findAll(EsportsTournamentEntity, { status: 'upcoming', limit: '500' }),
    ]);

    const allActive = [
      ...((ongoing?.data || []) as any[]),
      ...((upcoming?.data || []) as any[]),
    ];

    const entries = allActive.filter(e => {
      if (e.numberOfTeams !== 0 && e.numberOfTeams !== null) return false;
      const sub = e.subTournamentsJson;
      // Must have actual sub-tournament ids (not empty array, not null/empty string)
      try {
        const parsed = JSON.parse(sub || '[]');
        return Array.isArray(parsed) && parsed.length > 0;
      } catch {
        return false;
      }
    });

    let updated = 0;
    for (const entry of entries) {
      const subTournaments: Array<{ id: string; slug: string; name: string }> = this.parseJson(
        entry.subTournamentsJson
      );
      if (subTournaments.length === 0) continue;

      const teamsMap: Record<string, any> = {};
      const serieId = entry.serieExternalId || entry.externalId.replace('serie_', '');

      try {
        const allSubs = await this.pandascoreGet(
          `/${entry.game}/tournaments?filter[serie_id]=${serieId}&page[size]=50`
        );
        if (Array.isArray(allSubs)) {
          for (const sub of allSubs) {
            const src = (sub.teams && sub.teams.length > 0)
              ? sub.teams
              : (sub.expected_roster || []).map((r: any) => r.team).filter(Boolean);
            for (const team of src) {
              if (!team?.id) continue;
              teamsMap[String(team.id)] = {
                id: String(team.id),
                name: team.name,
                acronym: team.acronym || '',
                logoUrl: team.image_url || '',
                location: team.location || '',
              };
            }
          }
        }
      } catch (e: any) {
        ChampionshipsService.warn(
          `[championships] syncMissingTeams ${entry.game}/${serieId}: ${e.message}`
        );
      }

      if (Object.keys(teamsMap).length > 0) {
        const teams = Object.values(teamsMap);
        await Repository.update(
          EsportsTournamentEntity,
          { id: entry.id },
          { teamsJson: JSON.stringify(teams), numberOfTeams: teams.length }
        );
        updated++;
      }
    }

    ChampionshipsService.log(`[championships] syncMissingTeams: updated ${updated}/${entries.length}`);
    return { updated };
  }

  async migrateToSeries(): Promise<{ deleted: number; synced: number; matches: number }> {
    const { EsportsTournamentEntity, EsportsMatchEntity } = this.getEntities();
    if (!EsportsTournamentEntity) return { deleted: 0, synced: 0, matches: 0 };

    ChampionshipsService.log('[championships] Migrating to serie-level entries...');

    // Delete all old tournament-level entries (those without serie_ prefix) — paginate to cover all
    let deleted = 0;
    let offset = 0;
    while (true) {
      const batch = await Repository.findAll(EsportsTournamentEntity, { limit: '500', offset: String(offset) });
      const rows: any[] = batch?.data || [];
      if (rows.length === 0) break;
      for (const entry of rows) {
        if (!entry.externalId?.startsWith('serie_')) {
          await Repository.delete(EsportsTournamentEntity, { id: entry.id });
          deleted++;
        }
      }
      if (rows.length < 500) break;
      offset += 500;
    }

    // Delete all existing matches (will be re-synced under serie slugs)
    if (EsportsMatchEntity) {
      const allMatches = await Repository.findAll(EsportsMatchEntity, { limit: '5000' });
      for (const m of (allMatches?.data || []) as any[]) {
        await Repository.delete(EsportsMatchEntity, { id: m.id });
      }
    }

    ChampionshipsService.log(`[championships] Deleted ${deleted} old tournament entries`);

    // Re-sync everything at serie level
    const synced = await this.syncTournaments();
    await this.fixStaleTournamentStatuses();
    const matches = await this.syncAllMatchesFromOngoing();

    ChampionshipsService.log(`[championships] Migration done: ${synced} series, ${matches} matches`);
    return { deleted, synced, matches };
  }

  async getTournaments(status?: string, game?: string, region?: string): Promise<any[]> {
    const { EsportsTournamentEntity } = this.getEntities();
    if (!EsportsTournamentEntity) return [];

    const queries: any = { limit: '200' };
    if (status && status !== 'all') queries.status = status;
    if (game && game !== 'all') queries.game = game;
    if (region && region !== 'all') queries.region = region;

    const results = await Repository.findAll(EsportsTournamentEntity, queries);

    const tournaments = (results?.data || []).map((t: any) => ({
      ...t,
      teams: this.parseJson(t.teamsJson),
    }));

    return tournaments.sort((a: any, b: any) => {
      const da = a.startDate || '9999';
      const db = b.startDate || '9999';
      return db > da ? 1 : db < da ? -1 : 0;
    });
  }

  // Recalculate tournament status from stored dates at query-time.
  // This corrects stale status values (e.g. Dec-2025 tournaments stuck as "ongoing").
  private recalcStatus(t: any): string {
    const today = new Date().toISOString().slice(0, 10);
    if (t.startDate && t.endDate) {
      if (today > t.endDate) return 'finished';
      if (today >= t.startDate) return 'ongoing';
      return 'upcoming';
    }
    if (t.startDate && !t.endDate) {
      // No end date: finished if started > 60 days ago, otherwise ongoing/upcoming
      const startMs = new Date(t.startDate).getTime();
      if (Date.now() > startMs + 60 * 86_400_000) return 'finished';
      return today >= t.startDate ? 'ongoing' : 'upcoming';
    }
    return t.status;
  }

  async getTournamentsWithCount(
    status?: string,
    game?: string,
    region?: string
  ): Promise<{ data: any[]; total: number }> {
    const { EsportsTournamentEntity } = this.getEntities();
    if (!EsportsTournamentEntity) return { data: [], total: 0 };

    // Use DB status filter when a specific status is requested.
    // DB statuses are kept accurate by the paginated fixStaleTournamentStatuses() cron.
    // recalcStatus is applied as a boundary-case safety net after the DB query.
    const queries: any = { limit: '1000' };
    if (status && status !== 'all') queries.status = status;
    if (game && game !== 'all') queries.game = game;
    if (region && region !== 'all') queries.region = region;

    const results = await Repository.findAll(EsportsTournamentEntity, queries);

    const tournaments = (results?.data || []).map((t: any) => ({
      ...t,
      status: this.recalcStatus(t),
      teams: this.parseJson(t.teamsJson),
    }));

    // Re-filter after recalcStatus in case boundary records shifted status
    const filtered = status && status !== 'all'
      ? tournaments.filter((t: any) => t.status === status)
      : tournaments;

    const sorted = filtered.sort((a: any, b: any) => {
      if (a.featured && !b.featured) return -1;
      if (!a.featured && b.featured) return 1;
      const da = a.startDate || '9999';
      const db = b.startDate || '9999';
      return db > da ? 1 : db < da ? -1 : 0;
    });

    return {
      data: sorted,
      total: filtered.length,
    };
  }

  async getStatusCounts(
    game?: string,
    region?: string
  ): Promise<{ all: number; ongoing: number; upcoming: number; finished: number }> {
    const { EsportsTournamentEntity } = this.getEntities();
    if (!EsportsTournamentEntity) return { all: 0, ongoing: 0, upcoming: 0, finished: 0 };

    // Query each status separately to stay well within the 1000-record repo hard cap.
    // Ongoing/upcoming counts are exact; finished is capped at 1000 (acceptable for display).
    const baseFilter: any = {};
    if (game && game !== 'all') baseFilter.game = game;
    if (region && region !== 'all') baseFilter.region = region;

    const [ongoingRes, upcomingRes, finishedRes] = await Promise.all([
      Repository.findAll(EsportsTournamentEntity, { ...baseFilter, status: 'ongoing', limit: '500' }),
      Repository.findAll(EsportsTournamentEntity, { ...baseFilter, status: 'upcoming', limit: '1000' }),
      Repository.findAll(EsportsTournamentEntity, { ...baseFilter, status: 'finished', limit: '1000' }),
    ]);

    const countAfterRecalc = (res: any, targetStatus: string) =>
      ((res?.data || []) as any[]).filter((t: any) => this.recalcStatus(t) === targetStatus).length;

    const ongoing = countAfterRecalc(ongoingRes, 'ongoing');
    const upcoming = countAfterRecalc(upcomingRes, 'upcoming');
    const finished = countAfterRecalc(finishedRes, 'finished');

    return { all: ongoing + upcoming + finished, ongoing, upcoming, finished };
  }

  async getAllGameCounts(): Promise<Record<string, number>> {
    const { EsportsTournamentEntity } = this.getEntities();
    if (!EsportsTournamentEntity) return {};

    const games = ['csgo', 'valorant', 'dota2', 'r6siege', 'lol'];
    const counts: Record<string, number> = {};

    const res = await Repository.findAll(EsportsTournamentEntity, { limit: '5000' });
    const all = (res?.data || []) as any[];

    for (const g of games) {
      counts[g] = all.filter((t: any) => t.game === g).length;
    }

    return counts;
  }

  async getTournamentBySlug(slug: string): Promise<any | null> {
    const { EsportsTournamentEntity } = this.getEntities();
    if (!EsportsTournamentEntity) return null;

    const t = (await Repository.findOne(EsportsTournamentEntity, { slug })) as any;
    if (!t) return null;

    // Return tournament data immediately without blocking on PandaScore
    // Standings/brackets will be fetched asynchronously if needed
    return { ...t, teams: this.parseJson(t.teamsJson) };
  }

  async getTournamentMatches(slug: string, status?: string): Promise<any[]> {
    const { EsportsMatchEntity } = this.getEntities();
    if (!EsportsMatchEntity) return [];

    const queries: any = { tournamentSlug: slug, limit: '200', sortBy: 'scheduledAt', sort: 'ASC' };
    if (status && status !== 'all') queries.status = status;

    const results = await Repository.findAll(EsportsMatchEntity, queries);
    return results?.data || [];
  }

  async getMatchById(id: string): Promise<any | null> {
    const { EsportsMatchEntity, EsportsTournamentEntity } = this.getEntities();
    if (!EsportsMatchEntity) return null;

    const match = await Repository.findBy(EsportsMatchEntity, { id });
    if (!match) return null;

    let tournament = null;
    if (EsportsTournamentEntity && (match as any).tournamentSlug) {
      tournament = await Repository.findOne(EsportsTournamentEntity, {
        slug: (match as any).tournamentSlug,
      }) as any;
      if (tournament) tournament = { ...tournament, teams: this.parseJson(tournament.teamsJson) };
    }

    return { ...(match as any), tournament };
  }

  async getUpcomingMatches(game?: string, limit = 20): Promise<any[]> {
    const { EsportsMatchEntity } = this.getEntities();
    if (!EsportsMatchEntity) return [];

    // Hundreds of past matches never got their final status (missed syncs) and sort first
    // in ASC order, so fetch wide and keep only dated, not-yet-overdue matches.
    const queries: any = {
      status: 'not_started',
      limit: '1000',
      sortBy: 'scheduledAt',
      sort: 'ASC',
    };
    if (game && game !== 'all') queries.game = game;

    const results = await Repository.findAll(EsportsMatchEntity, queries);
    const notBefore = new Date(Date.now() - 3 * 3_600_000).toISOString();
    return ((results?.data || []) as any[])
      .filter(m => m.scheduledAt && m.scheduledAt >= notBefore)
      .slice(0, limit);
  }

  async getRecentResults(game?: string, limit = 20): Promise<any[]> {
    const { EsportsMatchEntity } = this.getEntities();
    if (!EsportsMatchEntity) return [];

    const queries: any = { status: 'finished', limit: String(limit) };
    if (game && game !== 'all') queries.game = game;

    const results = await Repository.findAll(EsportsMatchEntity, queries);
    const matches = results?.data || [];
    return matches.sort((a: any, b: any) => {
      const da = a.endedAt || '';
      const db = b.endedAt || '';
      return db > da ? 1 : db < da ? -1 : 0;
    });
  }

  async getTournamentBrackets(slug: string): Promise<{
    phases: string[];
    brackets: Record<string, any[]>;
    hasPlayoffs: boolean;
  }> {
    const { EsportsMatchEntity } = this.getEntities();
    if (!EsportsMatchEntity) return { phases: [], brackets: {}, hasPlayoffs: false };

    const results = await Repository.findAll(EsportsMatchEntity, {
      tournamentSlug: slug,
      limit: '200',
      sortBy: 'scheduledAt',
      sort: 'ASC',
    });

    const matches: any[] = results?.data || [];

    // Group matches by phase; track earliest scheduledAt per phase for ordering
    const grouped: Record<string, any[]> = {};
    const phaseEarliest: Record<string, string> = {};
    for (const m of matches) {
      // Canceled series never happened (PandaScore also leaves 0x0 placeholders as canceled)
      if (m.status === 'canceled') continue;
      const phase = m.phase || 'group_stage';
      if (!grouped[phase]) grouped[phase] = [];
      grouped[phase].push(m);
      const t = m.scheduledAt || m.beginAt || '';
      if (t && (!phaseEarliest[phase] || t < phaseEarliest[phase])) {
        phaseEarliest[phase] = t;
      }
    }

    // Sort phases by the earliest scheduled match in each phase so the bracket
    // columns reflect actual tournament progression regardless of PandaScore's
    // phase naming conventions (e.g. "playoffs" as a play-in before QF).
    const phases = Object.keys(grouped).sort((a, b) => {
      const ta = phaseEarliest[a] || '';
      const tb = phaseEarliest[b] || '';
      if (ta && tb) return ta < tb ? -1 : ta > tb ? 1 : 0;
      if (ta) return -1;
      if (tb) return 1;
      return 0;
    });

    const playoffPhases = ['quarter_final', 'semi_final', 'playoffs', 'grand_final'];
    const hasPlayoffs = phases.some(p => playoffPhases.includes(p));

    return { phases, brackets: grouped, hasPlayoffs };
  }

  async getTeams(game?: string, limit = 50): Promise<any[]> {
    const { EsportsTeamEntity } = this.getEntities();
    if (!EsportsTeamEntity) return [];

    const queries: any = { limit: String(limit), sortBy: 'ranking', sort: 'ASC' };
    if (game && game !== 'all') queries.game = game;

    const results = await Repository.findAll(EsportsTeamEntity, queries);
    return results?.data || [];
  }

  async getTeamBySlug(slug: string): Promise<any | null> {
    const { EsportsTeamEntity } = this.getEntities();
    if (!EsportsTeamEntity) return null;
    return await Repository.findOne(EsportsTeamEntity, { slug });
  }

  async getTeamRoster(teamExternalId: string, teamName: string, game: string): Promise<any[]> {
    const { EsportsPlayersEntity } = this.getEntities();
    if (!EsportsPlayersEntity) return [];

    const nameLower = (teamName || '').toLowerCase();
    const matched: any[] = [];
    let offset = 0;
    const PAGE = 100;

    while (true) {
      const results = await Repository.findAll(EsportsPlayersEntity, {
        game,
        limit: String(PAGE),
        offset: String(offset),
        sortBy: 'nickname',
        sort: 'ASC',
      });
      const page: any[] = results?.data || [];
      if (page.length === 0) break;

      for (const p of page) {
        if (
          p.currentTeamExternalId === teamExternalId ||
          (p.currentTeamName || '').toLowerCase() === nameLower
        ) matched.push(p);
      }

      if (page.length < PAGE) break;
      offset += PAGE;
    }

    return matched;
  }

  async getTeamMatches(teamExternalId: string, teamName: string, limit = 20): Promise<any[]> {
    const { EsportsMatchEntity } = this.getEntities();
    if (!EsportsMatchEntity) return [];

    const results = await Repository.findAll(EsportsMatchEntity, {
      status: 'finished',
      limit: '200',
    });
    const all: any[] = results?.data || [];
    const nameLower = (teamName || '').toLowerCase();

    return all
      .filter(m =>
        m.team1ExternalId === teamExternalId ||
        m.team2ExternalId === teamExternalId ||
        (m.team1Name || '').toLowerCase() === nameLower ||
        (m.team2Name || '').toLowerCase() === nameLower
      )
      .sort((a, b) => {
        const da = a.endedAt || a.scheduledAt || '';
        const db = b.endedAt || b.scheduledAt || '';
        return db > da ? 1 : db < da ? -1 : 0;
      })
      .slice(0, limit);
  }

  // ─── Sync: Group tournaments by serie_id ─────────────────────

  private async syncTournaments(): Promise<number> {
    let total = 0;

    for (const game of SUPPORTED_GAMES) {
      for (const endpoint of ['running', 'upcoming', 'past']) {
        // Collect all tournaments, group by serie_id
        const serieMap = new Map<string, any[]>(); // serieId -> tournament[]

        let page = 1;
        while (true) {
          try {
            const data = await this.pandascoreGet(
              `/${game}/tournaments/${endpoint}?page[size]=100&page[number]=${page}&sort=-begin_at`
            );
            if (!Array.isArray(data) || data.length === 0) break;

            for (const t of data) {
              const serieId = String(t.serie_id || t.serie?.id || t.id);
              if (!serieMap.has(serieId)) serieMap.set(serieId, []);
              serieMap.get(serieId)!.push(t);
            }

            if (data.length < 100) break;
            page++;
          } catch (e: any) {
            ChampionshipsService.warn(
              `[championships] syncTournaments/${game}/${endpoint} page ${page}: ${e.message}`
            );
            break;
          }
        }

        // Upsert one entry per serie, aggregating all sub-tournaments
        for (const [, tournaments] of serieMap.entries()) {
          await this.upsertSerie(tournaments, endpoint, game);
          total++;
        }
      }
    }

    return total;
  }

  // tournaments[] = all sub-tournaments sharing the same serie_id (already have teams from /tournaments endpoint)
  private async upsertSerie(tournaments: any[], endpointStatus: string, game: string): Promise<void> {
    const { EsportsTournamentEntity } = this.getEntities();
    if (!EsportsTournamentEntity) return;

    const first = tournaments[0];
    const serie = first.serie || {};
    const serieId = String(first.serie_id || serie.id || first.id);
    const externalId = `serie_${serieId}`;

    let existing: any = await Repository.findOne(EsportsTournamentEntity, { externalId });

    // Cross-source merge: find Liquipedia/HLTV record by slug if PandaScore record not found
    if (!existing) {
      const serieSlugPreview = serie.slug || `serie-${serieId}`;
      const slugFallback = await Repository.findOne(EsportsTournamentEntity, { slug: serieSlugPreview } as any);
      if (slugFallback) existing = slugFallback;
    }

    // Aggregate teams from all sub-tournaments (tournaments endpoint includes teams)
    const teamsMap: Record<string, any> = {};
    const subTournaments: Array<{ id: string; slug: string; name: string }> = [];

    for (const t of tournaments) {
      subTournaments.push({ id: String(t.id), slug: t.slug || String(t.id), name: t.name || '' });

      const teamsSource = (t.teams && t.teams.length > 0)
        ? t.teams
        : (t.expected_roster || []).map((r: any) => r.team).filter(Boolean);

      for (const team of teamsSource) {
        if (!team?.id) continue;
        teamsMap[String(team.id)] = {
          id: String(team.id),
          name: team.name,
          acronym: team.acronym || '',
          logoUrl: team.image_url || '',
          location: team.location || '',
        };
      }
    }

    // Fallback: bulk listing endpoints (e.g. /valorant/tournaments/upcoming) often return
    // empty teams arrays. Use filter[serie_id] to get ALL sub-tournaments for this serie
    // including those in other status buckets (e.g. group stage is finished, playoffs upcoming).
    if (Object.keys(teamsMap).length === 0) {
      try {
        const allSubs = await this.pandascoreGet(
          `/${game}/tournaments?filter[serie_id]=${serieId}&page[size]=50`
        );
        if (Array.isArray(allSubs)) {
          for (const sub of allSubs) {
            const src = (sub.teams && sub.teams.length > 0)
              ? sub.teams
              : (sub.expected_roster || []).map((r: any) => r.team).filter(Boolean);
            for (const team of src) {
              if (!team?.id) continue;
              teamsMap[String(team.id)] = {
                id: String(team.id),
                name: team.name,
                acronym: team.acronym || '',
                logoUrl: team.image_url || '',
                location: team.location || '',
              };
            }
          }
        }
      } catch (e: any) {
        ChampionshipsService.warn(
          `[championships] fetchTeams by serie_id fallback ${game}/${serieId}: ${e.message}`
        );
      }
    }

    const teams = Object.values(teamsMap);
    const numberOfTeams = teams.length || 0;

    // Serie metadata from first tournament's serie field
    const leagueName = (first.league || {}).name || '';
    const rawSerieName = serie.full_name || serie.name || first.name || '';
    // When PandaScore serie has a generic name (Season N, Split N, Phase N, etc.)
    // prefix with the league name so the display name is meaningful.
    const GENERIC_SERIE = /^(season|split|phase|stage|week|cup)\s+\d/i;
    const serieName = leagueName && GENERIC_SERIE.test(rawSerieName)
      ? `${leagueName} ${rawSerieName}`
      : rawSerieName || leagueName;
    const serieSlug = serie.slug || `serie-${serieId}`;
    const startDate = tournaments.map(t => t.begin_at).filter(Boolean).sort()[0] || null;
    const endDate = tournaments.map(t => t.end_at).filter(Boolean).sort().reverse()[0] || null;

    const rawPrize = tournaments.map(t => t.prizepool).find(Boolean) || '';
    const prizePool = rawPrize || (
      serieName.toLowerCase().match(/slot|qualifier|vaga|berth|qualificat/)
        ? 'Vaga em torneio' : ''
    );

    const region = first.region || '';
    const isOnline = tournaments.every(t => t.type === 'online');
    const location = first.country || region || '';
    const tier = first.tier || '';
    const league = first.league || {};

    const statusMap: Record<string, string> = {
      running: 'ongoing',
      upcoming: 'upcoming',
      past: 'finished',
    };

    const newExternalIdEntry = { source: 'pandascore', id: externalId };
    const mergedExternalIds = mergeExternalIds(
      existing ? (existing as any).externalIds : null,
      newExternalIdEntry
    );

    const data = {
      externalId,
      externalIds: JSON.stringify(mergedExternalIds),
      dataSource: 'pandascore',
      serieExternalId: serieId,
      game,
      name: serieName,
      slug: serieSlug,
      status: statusMap[endpointStatus] || 'upcoming',
      startDate,
      endDate,
      prizePool,
      location,
      online: isOnline,
      tier,
      logoUrl: league.image_url || '',
      bannerUrl: league.image_url || '',
      leagueName: league.name || '',
      leagueLogo: league.image_url || '',
      serieName,
      teamsJson: JSON.stringify(teams),
      subTournamentsJson: JSON.stringify(subTournaments),
      region,
      numberOfTeams,
      featured: tier === 's' || tier === 'a',
    };

    if (existing) {
      await Repository.update(EsportsTournamentEntity, { id: (existing as any).id }, data);
    } else {
      const result = await Repository.insert(EsportsTournamentEntity, data);
      if (!result.success) {
        ChampionshipsService.warn(
          `[championships] Failed to insert serie ${serieSlug}: ${result.message}`
        );
      }
    }
  }

  private async syncAllMatchesFromOngoing(): Promise<number> {
    const { EsportsTournamentEntity } = this.getEntities();
    if (!EsportsTournamentEntity) return 0;

    const [ongoing, upcoming, finished] = await Promise.all([
      Repository.findAll(EsportsTournamentEntity, { status: 'ongoing', limit: '100' }),
      Repository.findAll(EsportsTournamentEntity, { status: 'upcoming', limit: '50' }),
      Repository.findAll(EsportsTournamentEntity, { status: 'finished', limit: '50' }),
    ]);

    const allTournaments = [
      ...(ongoing?.data || []),
      ...(upcoming?.data || []),
      ...(finished?.data || []),
    ];

    let total = 0;
    for (const t of allTournaments) {
      total += await this.syncMatchesForEntry(t);
    }

    return total;
  }

  private async fixStaleTournamentStatuses(): Promise<number> {
    const { EsportsTournamentEntity } = this.getEntities();
    if (!EsportsTournamentEntity) return 0;

    let fixed = 0;
    let offset = 0;
    const PAGE = 1000; // @cmmv/repository hard cap per query

    // Paginate through ALL tournaments and write corrected status back to DB.
    // This covers the full 7000+ record set that per-status queries would miss.
    while (true) {
      const results = await Repository.findAll(EsportsTournamentEntity, {
        limit: String(PAGE),
        offset: String(offset),
      });
      const rows: any[] = results?.data || [];
      if (rows.length === 0) break;

      for (const t of rows) {
        const correct = this.recalcStatus(t);
        if (correct !== t.status) {
          await Repository.update(EsportsTournamentEntity, { id: t.id }, { status: correct });
          fixed++;
        }
      }

      if (rows.length < PAGE) break;
      offset += PAGE;
    }

    if (fixed > 0) {
      ChampionshipsService.log(`[championships] Fixed ${fixed} stale tournament statuses`);
    }

    return fixed;
  }

  private async syncOngoingTournamentMatches(): Promise<number> {
    const { EsportsTournamentEntity } = this.getEntities();
    if (!EsportsTournamentEntity) return 0;

    // PandaScore tournaments that ended in the last 14 days stay in the sync: once endDate
    // passes the status flips to "finished" and nothing else fetches their matches, so the
    // last playoff results (or anything missed while the API was down) would never land.
    // Liquipedia entries are left to healStaleMatches — Liquipedia already rate-limits (429).
    const RECENTLY_FINISHED_DAYS = 14;
    const cutoff = new Date(Date.now() - RECENTLY_FINISHED_DAYS * 86_400_000).toISOString().slice(0, 10);

    const [ongoing, finished] = await Promise.all([
      Repository.findAll(EsportsTournamentEntity, { status: 'ongoing', limit: '100' }),
      // Sorting is only allowed on indexed fields (endDate isn't). The newest-created PandaScore
      // finished rows hold nearly all recently ended ones (72/74 when checked); healStaleMatches
      // covers the rest.
      Repository.findAll(EsportsTournamentEntity, {
        status: 'finished',
        dataSource: 'pandascore',
        limit: '1000',
        sortBy: 'createdAt',
        sort: 'DESC',
      }),
    ]);

    const recentlyFinished = ((finished?.data || []) as any[]).filter(t => {
      const end = t.endDate ? new Date(t.endDate) : null;
      if (!end || isNaN(end.getTime())) return false;
      return end.toISOString().slice(0, 10) >= cutoff && !String(t.externalId || '').startsWith('liq_');
    });

    // Repository.findAll swallows query errors and returns null — make an empty result visible.
    ChampionshipsService.log(
      `[championships] Match sync: ${ongoing?.data?.length ?? 'query failed'} ongoing, ` +
      `${finished ? recentlyFinished.length : 'query failed'} finished in the last ${RECENTLY_FINISHED_DAYS} days`
    );

    const tournaments: any[] = [...(ongoing?.data || []), ...recentlyFinished];
    const synced = new Set(tournaments.map(t => t.slug));
    let total = 0;

    for (const t of tournaments) {
      total += await this.syncMatchesForEntry(t);
    }

    total += await this.healStaleMatches(synced);

    return total;
  }

  // Fallback validation: a match still "not_started"/"running" hours after its scheduled
  // time means its sync was missed (outage, source hiccup, status window passed). Re-sync
  // the owning tournaments, any source, capped per run so rate-limited sources are safe.
  private async healStaleMatches(alreadySynced: Set<string>): Promise<number> {
    const { EsportsTournamentEntity, EsportsMatchEntity } = this.getEntities();
    if (!EsportsTournamentEntity || !EsportsMatchEntity) return 0;

    const STALE_AFTER_MS = 6 * 3_600_000;
    const LOOKBACK_MS = 30 * 86_400_000;
    const MAX_TOURNAMENTS_PER_RUN = 10;
    const now = Date.now();

    // Newest first: thousands of years-old rows are stuck "running", ASC would hide recent ones.
    const [notStarted, running] = await Promise.all([
      Repository.findAll(EsportsMatchEntity, { status: 'not_started', limit: '1000', sortBy: 'scheduledAt', sort: 'DESC' }),
      Repository.findAll(EsportsMatchEntity, { status: 'running', limit: '1000', sortBy: 'scheduledAt', sort: 'DESC' }),
    ]);

    const staleSlugs = new Set<string>();
    for (const m of [...(notStarted?.data || []), ...(running?.data || [])] as any[]) {
      const scheduled = new Date(m.scheduledAt || m.beginAt || '').getTime();
      if (!scheduled || !m.tournamentSlug || alreadySynced.has(m.tournamentSlug)) continue;
      if (now - scheduled > STALE_AFTER_MS && now - scheduled < LOOKBACK_MS) staleSlugs.add(m.tournamentSlug);
    }

    // Rotate: a tournament the source never fixes must not take every slot each hour.
    const due = [...staleSlugs].filter(slug => now - (ChampionshipsService.staleHealedAt.get(slug) || 0) > 86_400_000);

    let total = 0;
    for (const slug of due.slice(0, MAX_TOURNAMENTS_PER_RUN)) {
      ChampionshipsService.staleHealedAt.set(slug, now);
      const t = await Repository.findOne(EsportsTournamentEntity, { slug });
      if (t) total += await this.syncMatchesForEntry(t);
    }

    if (staleSlugs.size > 0) {
      ChampionshipsService.log(
        `[championships] Stale matches in ${staleSlugs.size} tournament(s); re-synced ${Math.min(due.length, MAX_TOURNAMENTS_PER_RUN)}`
      );
    }

    return total;
  }

  // Unified match sync: uses /series/{id}/matches when serieExternalId is set,
  // routes Liquipedia-sourced entries to the Liquipedia match sync (they have no
  // PandaScore id at all), and falls back to /tournaments/{id}/matches for legacy
  // PandaScore-sourced entries.
  private async syncMatchesForEntry(t: any): Promise<number> {
    let total = 0;

    const serieId = t.serieExternalId;

    if (!serieId && String(t.externalId || '').startsWith('liq_')) {
      if (!this.liquipediaService) return 0;
      try {
        total += await this.liquipediaService.syncMatches(t.slug, t.game);
      } catch (e: any) {
        ChampionshipsService.warn(
          `[championships] syncMatches liquipedia ${t.slug} (${t.game}): ${e.message}`
        );
      }
      return total;
    }

    if (serieId) {
      // Serie-based entry: /series/{id}/matches has no game prefix in PandaScore API
      try {
        const data = await this.pandascoreGet(
          `/series/${serieId}/matches?page[size]=100`
        );
        if (Array.isArray(data)) {
          for (const m of data) {
            await this.upsertMatch(m, t.game, t.slug);
            total++;
          }
        }
      } catch (e: any) {
        ChampionshipsService.warn(
          `[championships] syncMatches serie ${t.slug} (${t.game}): ${e.message}`
        );
      }
    } else {
      // Legacy tournament-level entry
      const subTournaments: Array<{ id: string; slug: string }> = this.parseJson(t.subTournamentsJson || '[]');
      const ids = subTournaments.length > 0
        ? subTournaments.map(st => st.id)
        : [t.externalId];

      for (const tid of ids) {
        try {
          const data = await this.pandascoreGet(
            `/${t.game}/tournaments/${tid}/matches?page[size]=100`
          );
          if (!Array.isArray(data)) continue;
          for (const m of data) {
            await this.upsertMatch(m, t.game, t.slug);
            total++;
          }
        } catch (e: any) {
          ChampionshipsService.warn(
            `[championships] syncMatches tournament ${tid} (${t.game}): ${e.message}`
          );
        }
      }
    }

    return total;
  }

  private async syncRunningAndUpcomingMatches(): Promise<void> {
    for (const game of SUPPORTED_GAMES) {
      for (const endpoint of ['running', 'upcoming']) {
        try {
          const size = endpoint === 'upcoming' ? 30 : 20;
          const data = await this.pandascoreGet(
            `/${game}/matches/${endpoint}?page[size]=${size}&sort=scheduled_at`
          );
          if (!Array.isArray(data)) continue;
          for (const m of data) {
            await this.upsertMatch(m, game);
          }
        } catch (e: any) {
          ChampionshipsService.warn(
            `[championships] syncMatches/${game}/${endpoint}: ${e.message}`
          );
        }
      }
    }
  }

  private async syncTeams(): Promise<number> {
    let total = 0;
    for (const game of SUPPORTED_GAMES) {
      try {
        const data = await this.pandascoreGet(`/${game}/teams?page[size]=100&sort=modified_at`);
        if (!Array.isArray(data)) continue;

        for (const t of data) {
          await this.upsertTeam(t, game);
        }

        total += data.length;
      } catch (e: any) {
        ChampionshipsService.warn(`[championships] syncTeams/${game}: ${e.message}`);
      }
    }
    return total;
  }

  // ─── Upsert Helpers ───────────────────────────────────────────

  private async upsertTournament(t: any, endpointStatus: string, game: string): Promise<void> {
    const { EsportsTournamentEntity } = this.getEntities();
    if (!EsportsTournamentEntity) return;

    const existing = await Repository.findOne(EsportsTournamentEntity, {
      externalId: String(t.id),
    });

    const isOnline = t.type === 'online' || (t.live_supported && !t.country);
    const location = t.country || t.region || '';

    // Use expected_roster when teams array is empty (more complete data)
    const teamsSource = (t.teams && t.teams.length > 0)
      ? t.teams
      : (t.expected_roster || []).map((r: any) => r.team).filter(Boolean);

    const teams = teamsSource.map((team: any) => ({
      id: String(team.id),
      name: team.name,
      acronym: team.acronym || '',
      logoUrl: team.image_url || '',
      location: team.location || '',
    }));

    const numberOfTeams = teams.length || t.participants_count || 0;

    // Inherit prize pool from serie/league if not set on tournament level
    const rawPrize = t.prizepool || t.serie?.prizepool || t.league?.prizepool || '';
    const nameForDetection = (t.name || t.serie?.name || t.serie?.full_name || '').toLowerCase();
    const prizePool = rawPrize || (
      nameForDetection.match(/slot|qualifier|vaga|berth|qualificat/)
        ? 'Vaga em torneio' : ''
    );

    // Extract region from PandaScore data
    const region = t.region || '';

    const statusMap: Record<string, string> = {
      running: 'ongoing',
      upcoming: 'upcoming',
      past: 'finished',
    };

    const data = {
      externalId: String(t.id),
      game: game,
      name: t.name || '',
      slug: t.slug || String(t.id),
      status: statusMap[endpointStatus] || 'upcoming',
      startDate: t.begin_at || null,
      endDate: t.end_at || null,
      prizePool,
      location,
      online: isOnline,
      tier: t.tier || '',
      logoUrl: t.league?.image_url || t.serie?.image_url || '',
      bannerUrl: t.serie?.image_url || t.league?.image_url || t.full_image_url || t.image_url || '',
      leagueName: t.league?.name || '',
      leagueLogo: t.league?.image_url || '',
      serieName: t.serie?.full_name || t.serie?.name || '',
      teamsJson: JSON.stringify(teams),
      region,
      numberOfTeams,
      featured: t.tier === 's' || t.tier === 'a',
    };

    if (existing) {
      await Repository.update(EsportsTournamentEntity, { id: (existing as any).id }, data);
    } else {
      const result = await Repository.insert(EsportsTournamentEntity, data);
      if (!result.success) {
        ChampionshipsService.warn(
          `[championships] Failed to insert tournament ${t.slug}: ${result.message}`
        );
      }
    }
  }

  // Matches synced without a known tournament (the running/upcoming feed) used to take the
  // PandaScore sub-tournament slug (e.g. "…-2026-playoffs"), which matches no tournament page:
  // 23% of all matches were orphaned and invisible. Resolve the parent via its serie id.
  private static readonly serieSlugCache = new Map<string, { slug: string | null; at: number }>();

  private static async resolveSerieSlug(serieId: any): Promise<string | null> {
    if (!serieId) return null;
    const key = String(serieId);
    const cached = ChampionshipsService.serieSlugCache.get(key);
    if (cached && Date.now() - cached.at < 3_600_000) return cached.slug;

    const EsportsTournamentEntity = Repository.getEntity('EsportsTournamentsEntity');
    const t: any = EsportsTournamentEntity
      ? await Repository.findOne(EsportsTournamentEntity, { serieExternalId: key })
      : null;
    const slug = t?.slug || null;
    ChampionshipsService.serieSlugCache.set(key, { slug, at: Date.now() });
    return slug;
  }

  private async upsertMatch(m: any, game: string, tournamentSlug?: string): Promise<void> {
    const { EsportsMatchEntity } = this.getEntities();
    if (!EsportsMatchEntity) return;

    const existing = await Repository.findOne(EsportsMatchEntity, {
      externalId: String(m.id),
    });

    const opponents = m.opponents || [];
    const results: Array<{ score: number; team_id: number }> = m.results || [];

    const team1 = opponents[0]?.opponent;
    const team2 = opponents[1]?.opponent;

    const score1 = results.find((r) => r.team_id === team1?.id)?.score ?? 0;
    const score2 = results.find((r) => r.team_id === team2?.id)?.score ?? 0;

    const slug = tournamentSlug
      || (await ChampionshipsService.resolveSerieSlug(m.serie_id))
      || m.tournament?.slug
      || String(m.tournament_id || '');

    const streams: any[] = m.streams_list || [];
    const stream =
      streams.find((s) => s.language === 'pt') ||
      streams.find((s) => s.main) ||
      streams.find((s) => s.language === 'en') ||
      null;
    const streamUrl = stream?.raw_url || '';

    const data = {
      externalId: String(m.id),
      game: game,
      tournamentExternalId: String(m.tournament_id || m.tournament?.id || ''),
      tournamentSlug: slug,
      name: m.name || '',
      status: this.mapMatchStatus(m.status),
      scheduledAt: m.scheduled_at || m.begin_at || null,
      endedAt: m.end_at || null,
      numberOfGames: m.number_of_games || 1,
      phase: this.extractPhase(m),
      team1ExternalId: team1 ? String(team1.id) : '',
      team1Name: team1?.name || 'TBA',
      team1Logo: team1?.image_url || '',
      team1Acronym: team1?.acronym || '',
      team1Score: score1,
      team2ExternalId: team2 ? String(team2.id) : '',
      team2Name: team2?.name || 'TBA',
      team2Logo: team2?.image_url || '',
      team2Acronym: team2?.acronym || '',
      team2Score: score2,
      winnerExternalId: m.winner_id ? String(m.winner_id) : '',
      streamUrl,
    };

    if (existing) {
      await Repository.update(EsportsMatchEntity, { id: (existing as any).id }, data);
    } else {
      const result = await Repository.insert(EsportsMatchEntity, data);
      if (!result.success) {
        ChampionshipsService.warn(
          `[championships] Failed to insert match ${m.slug}: ${result.message}`
        );
      }
    }
  }

  private async upsertTeam(t: any, game: string): Promise<void> {
    const { EsportsTeamEntity } = this.getEntities();
    if (!EsportsTeamEntity) return;

    const existing = await Repository.findOne(EsportsTeamEntity, {
      externalId: String(t.id),
    });

    const data = {
      externalId: String(t.id),
      game: game,
      name: t.name || '',
      slug: t.slug || String(t.id),
      acronym: t.acronym || '',
      logoUrl: t.image_url || '',
      nationality: t.location || t.nationality || '',
      region: t.location || '',
      ranking: 0,
    };

    if (existing) {
      await Repository.update(EsportsTeamEntity, { id: (existing as any).id }, data);
    } else {
      const result = await Repository.insert(EsportsTeamEntity, data);
      if (!result.success) {
        ChampionshipsService.warn(
          `[championships] Failed to insert team ${t.slug}: ${result.message}`
        );
      }
    }
  }

  // ─── Backfill finished tournaments ─────────────────────────────

  async backfillFinishedMatches(batchSize = 20, tier?: string): Promise<{ synced: number; matches: number; errors: string[] }> {
    if (!this.apiToken) return { synced: 0, matches: 0, errors: ['no PandaScore token'] };

    const { EsportsTournamentEntity, EsportsMatchEntity } = this.getEntities();
    if (!EsportsTournamentEntity || !EsportsMatchEntity)
      return { synced: 0, matches: 0, errors: ['entities not found'] };

    const TIER_ORDER = ['s', 'a', 'b', 'c', 'd', ''];
    const tiers = tier ? [tier] : TIER_ORDER;

    const candidates: any[] = [];
    for (const t of tiers) {
      if (candidates.length >= batchSize) break;

      let offset = 0;
      const PAGE = 200;
      while (candidates.length < batchSize) {
        const query: any = {
          status: 'finished',
          dataSource: 'pandascore',
          limit: String(PAGE),
          offset: String(offset),
        };
        if (t) query.tier = t;

        const result = await Repository.findAll(EsportsTournamentEntity, query);
        const rows: any[] = result?.data || [];
        if (rows.length === 0) break;

        for (const row of rows) {
          if (candidates.length >= batchSize) break;
          const matchCheck = await Repository.findAll(EsportsMatchEntity, {
            tournamentSlug: row.slug,
            limit: '1',
          });
          const hasMatches = (matchCheck?.data || []).length > 0;
          if (!hasMatches) candidates.push(row);
        }

        if (rows.length < PAGE) break;
        offset += PAGE;
      }
    }

    ChampionshipsService.log(
      `[championships] Backfill: found ${candidates.length} finished tournaments without matches`
    );

    let synced = 0;
    let totalMatches = 0;
    const errors: string[] = [];

    for (const t of candidates) {
      try {
        const count = await this.syncMatchesForEntry(t);
        if (count > 0) {
          synced++;
          totalMatches += count;
          ChampionshipsService.log(
            `[championships] Backfill: synced ${count} matches for "${t.name}" (${t.tier || '?'})`
          );
        }
        await new Promise(r => setTimeout(r, 1500));
      } catch (e: any) {
        errors.push(`${t.name}: ${e.message}`);
      }
    }

    ChampionshipsService.log(
      `[championships] Backfill done: ${synced} tournaments, ${totalMatches} matches, ${errors.length} errors`
    );

    return { synced, matches: totalMatches, errors };
  }

  @Cron('20 */1 * * *')
  async cronBackfillFinished() {
    if (!this.apiToken) return;
    await this.backfillFinishedMatches(15);
  }

  // ─── Utilities ────────────────────────────────────────────────

  private async pandascoreGet(path: string, retries = 2): Promise<any> {
    const url = `${PANDASCORE_BASE}${path}`;

    for (let attempt = 0; attempt <= retries; attempt++) {
      try {
        const response = await fetch(url, {
          headers: this.headers,
          signal: AbortSignal.timeout(15000),
        });

        // Handle rate limiting (429 or 500 with "Resource Limit Reached")
        if (response.status === 429 || response.status === 500) {
          const body = await response.text().catch(() => '');
          if (body.includes('Resource Limit') || response.status === 429) {
            const waitTime = (attempt + 1) * 2000; // 2s, 4s, 6s
            ChampionshipsService.warn(
              `[championships] Rate limited, waiting ${waitTime}ms before retry ${attempt + 1}/${retries}`
            );
            await new Promise((resolve) => setTimeout(resolve, waitTime));
            continue;
          }
        }

        if (!response.ok) {
          const body = await response.text().catch(() => '');
          throw new Error(`PandaScore ${response.status} ${path}: ${body.substring(0, 200)}`);
        }

        return await response.json();
      } catch (error: any) {
        if (attempt === retries) throw error;
        await new Promise((resolve) => setTimeout(resolve, (attempt + 1) * 1000));
      }
    }

    throw new Error(`PandaScore request failed after ${retries} retries: ${path}`);
  }

  private mapMatchStatus(status: string): string {
    const map: Record<string, string> = {
      not_started: 'not_started',
      running: 'running',
      finished: 'finished',
      canceled: 'canceled',
      cancelled: 'canceled',
      postponed: 'not_started',
    };
    return map[status] || 'not_started';
  }

  private extractPhase(match: any): string {
    const name = (match.name || '').toLowerCase();
    if (name.includes('grand final') || name.includes('grande final')) return 'grand_final';
    if (name.includes('semifinal') || name.includes('semi-final')) return 'semi_final';
    if (name.includes('quarter') || name.includes('quarta')) return 'quarter_final';
    if (name.includes('playoff') || name.includes('eliminat')) return 'playoffs';
    if (name.includes('group') || name.includes('grupo')) return 'group_stage';
    if (name.includes('qualifier') || name.includes('qualif')) return 'qualifier';
    if (name.includes('decider')) return 'playoffs';
    if (name.includes('upper') || name.includes('lower')) return 'playoffs';
    return 'group_stage';
  }

  private parseJson(json: string): any[] {
    try {
      return JSON.parse(json || '[]');
    } catch {
      return [];
    }
  }

  private getEntities(): Record<string, any> {
    return {
      EsportsTournamentEntity: Repository.getEntity('EsportsTournamentsEntity'),
      EsportsMatchEntity: Repository.getEntity('EsportsMatchesEntity'),
      EsportsTeamEntity: Repository.getEntity('EsportsTeamsEntity'),
      EsportsPlayersEntity: Repository.getEntity('EsportsPlayersEntity'),
    };
  }
}
