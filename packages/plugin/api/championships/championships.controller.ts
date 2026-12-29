import { Controller, Get, Post, Param, Query } from '@cmmv/http';
import { Config } from '@cmmv/core';
import { Auth } from '@cmmv/auth';
import { ChampionshipsService } from './championships.service';
import { RankingsService } from './rankings.service';
import { LolEsportsService } from './lolesports.service';
import { LolRankingsService } from './lol-rankings.service';
import { Draft5Service } from './draft5.service';
import { VlrService } from './vlr.service';
import { ValorantRankingsService } from './valorant-rankings.service';
import { LolGprService } from './lol-gpr.service';
import { LiquipediaService } from './liquipedia.service';
import { HltvService } from './hltv.service';
import { PlayersService } from './players.service';
import { StatsEnrichmentService } from './stats-enrichment.service';
import { SecondaryEnrichmentService } from './secondary-enrichment.service';
import { CitoStatsService } from './cito-stats.service';
import { RiotLolStatsService } from './riot-lol-stats.service';
import { OpenDotaStatsService } from './opendota-stats.service';
import { VlrStatsService } from './vlr-stats.service';
import { HltvStatsService } from './hltv-stats.service';

// Manual sync/migration triggers hit third-party APIs (PandaScore quota, Liquipedia
// rate limits) and write to the database — never callable anonymously.
const UNAUTHORIZED = { success: false, message: 'Unauthorized' };

@Controller('esports')
export class ChampionshipsController {
  private static authorized(key?: string): boolean {
    const signature = Config.get<string>('api.signature', '') || process.env.API_SIGNATURE || '';
    return !!signature && key === signature;
  }

  constructor(
    private readonly service: ChampionshipsService,
    private readonly rankingsService: RankingsService,
    private readonly lolService: LolEsportsService,
    private readonly lolRankingsService: LolRankingsService,
    private readonly draft5Service: Draft5Service,
    private readonly vlrService: VlrService,
    private readonly valorantRankingsService: ValorantRankingsService,
    private readonly lolGprService: LolGprService,
    private readonly liquipediaService: LiquipediaService,
    private readonly hltvService: HltvService,
    private readonly playersService: PlayersService,
    private readonly statsEnrichmentService: StatsEnrichmentService,
    private readonly citoStatsService: CitoStatsService,
    private readonly riotLolStatsService: RiotLolStatsService,
    private readonly openDotaStatsService: OpenDotaStatsService,
    private readonly vlrStatsService: VlrStatsService,
    private readonly secondaryEnrichmentService: SecondaryEnrichmentService,
    private readonly hltvStatsService: HltvStatsService,
  ) {}

  @Get('tournaments')
  async getTournaments(
    @Query('status') status?: string,
    @Query('game') game?: string,
    @Query('region') region?: string
  ) {
    const result = await this.service.getTournamentsWithCount(status, game, region);

    // Auto-sync if the new table is completely empty
    if (result.data.length === 0) {
      await this.service.syncAll();
      const retryResult = await this.service.getTournamentsWithCount(status, game, region);
      return retryResult;
    }

    return result;
  }

  @Get('tournaments/counts')
  async getTournamentCounts(@Query('game') game?: string, @Query('region') region?: string) {
    return this.service.getStatusCounts(game, region);
  }

  @Get('tournaments/game-counts')
  async getTournamentGameCounts() {
    return this.service.getAllGameCounts();
  }

  @Get('tournaments/:slug')
  async getTournament(@Param('slug') slug: string) {
    const tournament = await this.service.getTournamentBySlug(slug);
    if (!tournament) return { error: 'Not found' };
    return tournament;
  }

  @Get('tournaments/:slug/matches')
  async getTournamentMatches(@Param('slug') slug: string, @Query('status') status?: string) {
    const matches = await this.service.getTournamentMatches(slug, status);
    return { data: matches, total: matches.length };
  }

  @Get('tournaments/:slug/brackets')
  async getTournamentBrackets(@Param('slug') slug: string) {
    // Determine game from slug prefix or tournament record
    const tournament = await this.service.getTournamentBySlug(slug);
    const game = (tournament as any)?.game || '';

    if (game === 'lol' || slug.startsWith('lol-')) {
      return this.lolService.getTournamentBracket(slug);
    }

    return this.service.getTournamentBrackets(slug);
  }

  @Get('matches/upcoming')
  async getUpcomingMatches(@Query('limit') limit?: string, @Query('game') game?: string) {
    const matches = await this.service.getUpcomingMatches(game, parseInt(limit || '20'));
    return { data: matches, total: matches.length };
  }

  @Get('matches/results')
  async getRecentResults(@Query('limit') limit?: string, @Query('game') game?: string) {
    const matches = await this.service.getRecentResults(game, parseInt(limit || '20'));
    return { data: matches, total: matches.length };
  }

  @Get('matches/:id')
  async getMatchById(@Param('id') id: string) {
    const match = await this.service.getMatchById(id);
    if (!match) return { error: 'Not found' };
    return match;
  }

  @Get('teams')
  async getTeams(@Query('limit') limit?: string, @Query('game') game?: string) {
    const teams = await this.service.getTeams(game, parseInt(limit || '50'));
    return { data: teams, total: teams.length };
  }

  @Get('teams/:slug')
  async getTeamBySlug(@Param('slug') slug: string) {
    const team = await this.service.getTeamBySlug(slug);
    if (!team) return { error: 'Not found' };

    const teamPlayers = await this.service.getTeamRoster(
      (team as any).externalId, (team as any).name, (team as any).game,
    );

    const matches = await this.service.getTeamMatches((team as any).externalId, (team as any).name, 20);

    return { team, roster: teamPlayers, matches };
  }

  // ─── Rankings (Valve Major Standings) ────────────────────────

  @Get('rankings')
  async getRankings(@Query('region') region?: string, @Query('limit') limit?: string) {
    const data = await this.rankingsService.getRankings(
      region || 'global',
      parseInt(limit || '200')
    );
    return { data, total: data.length };
  }

  @Get('rankings/status')
  async getRankingsStatus() {
    const status = await this.rankingsService.getSyncStatus();
    return status;
  }

  @Get('rankings/sync-now')
  async syncRankingsNow(@Query('key') key: string) {
    if (!ChampionshipsController.authorized(key)) return UNAUTHORIZED;
    const stats = await this.rankingsService.syncAll();
    return { success: true, stats };
  }

  // ─── Valorant Rankings (VCT Circuit Points) ──────────────────

  @Get('rankings/valorant')
  async getValorantRankings(@Query('region') region?: string, @Query('limit') limit?: string) {
    const data = await this.valorantRankingsService.getRankings(
      region || 'americas',
      parseInt(limit || '30')
    );
    return { data, total: data.length };
  }

  @Get('rankings/valorant/regions')
  async getValorantRegions() {
    const regions = await this.valorantRankingsService.getAvailableRegions();
    return { data: regions };
  }

  @Get('rankings/valorant/status')
  async getValorantRankingsStatus() {
    return this.valorantRankingsService.getSyncStatus();
  }

  @Get('rankings/valorant/sync-now')
  async syncValorantRankingsNow(@Query('key') key: string) {
    if (!ChampionshipsController.authorized(key)) return UNAUTHORIZED;
    const stats = await this.valorantRankingsService.syncAll();
    return { success: true, stats };
  }

  // ─── LoL Rankings (League Standings) ─────────────────────────

  @Get('rankings/lol')
  async getLolRankings(@Query('league') league?: string, @Query('region') region?: string, @Query('limit') limit?: string) {
    if (league) {
      const data = await this.lolRankingsService.getRankings(league, parseInt(limit || '20'));
      return { data, total: data.length };
    }
    const byLeague = await this.lolRankingsService.getRankingsByRegion(region || 'global', parseInt(limit || '20'));
    return { data: byLeague };
  }

  @Get('rankings/lol/leagues')
  async getLolLeagues() {
    const leagues = await this.lolRankingsService.getLeagues();
    return { data: leagues };
  }

  @Get('rankings/lol/gpr')
  async getLolGpr() {
    const data = await this.lolGprService.getGpr();
    return { data, total: data.length };
  }

  @Get('rankings/lol/status')
  async getLolRankingsStatus() {
    return this.lolRankingsService.getSyncStatus();
  }

  @Get('rankings/lol/sync-now')
  async syncLolRankingsNow(@Query('key') key: string) {
    if (!ChampionshipsController.authorized(key)) return UNAUTHORIZED;
    const stats = await this.lolRankingsService.syncAll();
    return { success: true, stats };
  }

  @Get('sync-now')
  async syncNow(@Query('key') key: string) {
    if (!ChampionshipsController.authorized(key)) return UNAUTHORIZED;
    const [pandaStats, rankingStats, valorantStats, lolStats] = await Promise.all([
      this.service.syncAll(),
      this.rankingsService.syncAll(),
      this.valorantRankingsService.syncAll(),
      this.lolRankingsService.syncAll(),
    ]);
    return { success: true, pandascore: pandaStats, rankings: rankingStats, valorant: valorantStats, lol: lolStats };
  }

  @Get('sync-lol')
  async syncLol(@Query('key') key: string) {
    if (!ChampionshipsController.authorized(key)) return UNAUTHORIZED;
    const stats = await this.lolService.syncAll();
    return { success: true, lolesports: stats };
  }

  @Get('sync-draft5')
  async syncDraft5(@Query('key') key: string) {
    if (!ChampionshipsController.authorized(key)) return UNAUTHORIZED;
    const stats = await this.draft5Service.syncAll();
    return { success: true, draft5: stats };
  }

  @Get('sync-vlr')
  async syncVlr(@Query('key') key: string) {
    if (!ChampionshipsController.authorized(key)) return UNAUTHORIZED;
    const stats = await this.vlrService.syncAll();
    return { success: true, vlr: stats };
  }

  @Get('sync-liquipedia')
  async syncLiquipedia(@Query('key') key: string, @Query('game') game?: string) {
    if (!ChampionshipsController.authorized(key)) return UNAUTHORIZED;
    if (game) {
      const count = await this.liquipediaService.syncTournaments(game);
      return { success: true, game, upserted: count };
    }
    const results: Record<string, number> = {};
    for (const g of ['csgo', 'dota2', 'lol', 'valorant']) {
      results[g] = await this.liquipediaService.syncTournaments(g);
    }
    return { success: true, results };
  }

  @Get('sync-liquipedia-matches')
  async syncLiquipediaMatches(@Query('key') key: string, @Query('slug') slug: string, @Query('game') game?: string) {
    if (!ChampionshipsController.authorized(key)) return UNAUTHORIZED;
    if (!slug) return { error: 'slug is required' };
    const count = await this.liquipediaService.syncMatches(slug, game || 'csgo');
    return { success: true, slug, matches: count };
  }

  @Get('sync-hltv')
  async syncHltv(@Query('key') key: string) {
    if (!ChampionshipsController.authorized(key)) return UNAUTHORIZED;
    const stats = await this.hltvService.syncFromRss();
    return { success: true, hltv: stats };
  }

  @Get('sync-stale')
  async syncStale(@Query('key') key: string) {
    if (!ChampionshipsController.authorized(key)) return UNAUTHORIZED;
    const stats = await this.service.syncStale();
    return { success: true, ...stats };
  }

  @Get('migrate-to-series')
  async migrateToSeries(@Query('key') key: string) {
    if (!ChampionshipsController.authorized(key)) return UNAUTHORIZED;
    const stats = await this.service.migrateToSeries();
    return { success: true, ...stats };
  }

  @Get('sync-missing-teams')
  async syncMissingTeams(@Query('key') key: string) {
    if (!ChampionshipsController.authorized(key)) return UNAUTHORIZED;
    const stats = await this.service.syncMissingTeams();
    return { success: true, ...stats };
  }

  @Get('backfill-finished-matches')
  async backfillFinishedMatches(
    @Query('key') key: string,
    @Query('batch') batch?: string,
    @Query('tier') tier?: string,
  ) {
    if (!ChampionshipsController.authorized(key)) return UNAUTHORIZED;
    const batchSize = Math.min(parseInt(batch || '20') || 20, 50);
    const stats = await this.service.backfillFinishedMatches(batchSize, tier || undefined);
    return { success: true, ...stats };
  }

  // ─── Sync ─────────────────────────────────────────────────────

  @Post('sync')
  @Auth()
  async syncAll() {
    const [pandaStats, rankingStats] = await Promise.all([
      this.service.syncAll(),
      this.rankingsService.syncAll(),
    ]);
    return { success: true, pandascore: pandaStats, rankings: rankingStats };
  }

  @Post('sync/rankings')
  @Auth()
  async syncRankings() {
    const stats = await this.rankingsService.syncAll();
    return { success: true, stats };
  }

  // ─── Global Search ───────────────────────────────────────────

  @Get('search')
  async globalSearch(
    @Query('q') q?: string,
    @Query('limit') limit?: string,
  ) {
    if (!q || q.trim().length < 2) return { players: [], teams: [], posts: [] };
    const safeLimit = Math.min(Math.max(parseInt(limit || '10', 10) || 10, 1), 30);
      return this.playersService.globalSearch(q.trim(), safeLimit);
  }

  // ─── Players ────────────────────────────────────────────────

  @Get('players')
  async getPlayers(
    @Query('game') game?: string,
    @Query('role') role?: string,
    @Query('status') status?: string,
    @Query('region') region?: string,
    @Query('nationality') nationality?: string,
    @Query('search') search?: string,
    @Query('limit') limit?: string,
    @Query('offset') offset?: string,
    @Query('page') page?: string,
    @Query('sort') sort?: string,
    @Query('order') order?: string,
  ) {
    const parsedLimit = Math.min(Math.max(parseInt(limit || '30'), 1), 100);
    let parsedOffset = parseInt(offset || '0');
    if (page) {
      const p = Math.max(parseInt(page) || 1, 1);
      parsedOffset = (p - 1) * parsedLimit;
    }
    return await this.playersService.getPlayers({
      game, role, status, region, nationality, search,
      limit: parsedLimit,
      offset: parsedOffset,
      sort, order,
    });
  }

  @Get('players/teams')
  async getPlayerTeams(@Query('game') game?: string) {
    const teams = await this.playersService.getTeamNames(game);
    return { data: teams };
  }

  @Get('players/free-agents')
  async getFreeAgents(
    @Query('game') game?: string,
    @Query('limit') limit?: string,
    @Query('role') role?: string,
    @Query('nationality') nationality?: string,
  ) {
    const data = await this.playersService.getFreeAgents(game, parseInt(limit || '50'), role, nationality);
    return { data, total: data.length };
  }

  @Get('players/sync-now')
  async syncPlayersNow(@Query('key') key: string) {
    if (!ChampionshipsController.authorized(key)) return UNAUTHORIZED;
    const stats = await this.playersService.syncPlayers();
    return { success: true, ...stats };
  }

  @Get('players/stats/sync-now')
  async syncStatsNow(@Query('key') key: string) {
    if (!ChampionshipsController.authorized(key)) return UNAUTHORIZED;
    const stats = await this.statsEnrichmentService.enrichAll();
    return { success: true, ...stats };
  }

  @Get('players/roles-sync')
  async syncPlayerRoles(@Query('key') key: string, @Query('limit') limit?: string) {
    if (!ChampionshipsController.authorized(key)) return UNAUTHORIZED;
    const stats = await this.playersService.enrichRolesFromLiquipedia(parseInt(limit || '10'));
    return { success: true, ...stats };
  }

  @Get('players/nationalities')
  async getPlayerNationalities(@Query('game') game?: string) {
    const data = await this.playersService.getNationalities(game);
    return { data };
  }

  @Get('players/stats/cito-sync')
  async syncCitoStats(@Query('key') key: string) {
    if (!ChampionshipsController.authorized(key)) return UNAUTHORIZED;
    const stats = await this.citoStatsService.enrichAll();
    return { success: true, ...stats };
  }

  @Get('players/stats/riot-sync')
  async syncRiotStats(@Query('key') key: string) {
    if (!ChampionshipsController.authorized(key)) return UNAUTHORIZED;
    const stats = await this.riotLolStatsService.enrichAll();
    return { success: true, ...stats };
  }

  @Get('players/stats/opendota-sync')
  async syncOpenDotaStats(@Query('key') key: string) {
    if (!ChampionshipsController.authorized(key)) return UNAUTHORIZED;
    const stats = await this.openDotaStatsService.enrichAll();
    return { success: true, ...stats };
  }

  @Get('players/stats/vlr-sync')
  async syncVlrStats(@Query('key') key: string) {
    if (!ChampionshipsController.authorized(key)) return UNAUTHORIZED;
    const stats = await this.vlrStatsService.enrichAll();
    return { success: true, ...stats };
  }

  @Get('players/stats/hltv-sync')
  async syncHltvStats(@Query('key') key: string, @Query('limit') limit?: string) {
    if (!ChampionshipsController.authorized(key)) return UNAUTHORIZED;
    const stats = await this.hltvStatsService.enrichBatch(limit ? parseInt(limit, 10) : 30);
    return { success: true, ...stats };
  }

  @Get('players/history/enrich-liquipedia')
  async enrichHistoryLiquipedia(@Query('key') key: string, @Query('game') game?: string, @Query('limit') limit?: string) {
    if (!ChampionshipsController.authorized(key)) return UNAUTHORIZED;
    const result = await this.playersService.enrichHistoryFromLiquipedia(game, limit ? parseInt(limit, 10) : 50);
    return { success: true, ...result };
  }

  @Get('players/history/enrich-secondary')
  async enrichHistorySecondary(@Query('key') key: string, @Query('limit') limit?: string) {
    if (!ChampionshipsController.authorized(key)) return UNAUTHORIZED;
    const result = await this.secondaryEnrichmentService.enrichBatch(limit ? parseInt(limit, 10) : 20);
    return { success: true, ...result };
  }

  @Get('players/:slug')
  async getPlayer(@Param('slug') slug: string) {
    const player = await this.playersService.getPlayerBySlug(slug);
    if (!player) return { error: 'Not found' };
    const [history, stats] = await Promise.all([
      this.playersService.getPlayerHistory((player as any).externalId),
      this.playersService.getPlayerStats((player as any).externalId),
    ]);
    return { player, history, stats };
  }

  @Get('players/:slug/matches')
  async getPlayerMatches(
    @Param('slug') slug: string,
    @Query('limit') limit?: string,
  ) {
    const player = await this.playersService.getPlayerBySlug(slug);
    if (!player) return { error: 'Not found' };
    const safeLimit = Math.min(Math.max(parseInt(limit || '15', 10) || 15, 1), 50);
    const matches = await this.playersService.getPlayerMatches(
      (player as any).externalId, (player as any).game, safeLimit,
    );
    return { data: matches, total: matches.length };
  }

  @Get('players/:slug/tournaments')
  async getPlayerTournaments(@Param('slug') slug: string) {
    const player = await this.playersService.getPlayerBySlug(slug);
    if (!player) return { error: 'Not found' };
    const tournaments = await this.playersService.getPlayerTournaments(
      (player as any).externalId, (player as any).game,
    );
    return { data: tournaments, total: tournaments.length };
  }
}
