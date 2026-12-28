import { Module } from '@cmmv/core';

import { EsportsTournamentContract } from '../../contracts/esports-tournament.contract';
import { EsportsMatchContract } from '../../contracts/esports-match.contract';
import { EsportsTeamContract } from '../../contracts/esports-team.contract';
import { EsportsPlayerContract } from '../../contracts/esports-player.contract';
import { EsportsPlayerStatsContract } from '../../contracts/esports-player-stats.contract';
import { EsportsPlayerHistoryContract } from '../../contracts/esports-player-history.contract';
import { Cs2RankingContract } from '../../contracts/cs2-ranking.contract';
import { ValorantRankingContract } from '../../contracts/valorant-ranking.contract';
import { LolRankingContract } from '../../contracts/lol-ranking.contract';

import { ChampionshipsService } from './championships.service';
import { PlayersService } from './players.service';
import { RankingsService } from './rankings.service';
import { LolEsportsService } from './lolesports.service';
import { LolRankingsService } from './lol-rankings.service';
import { Draft5Service } from './draft5.service';
import { VlrService } from './vlr.service';
import { ValorantRankingsService } from './valorant-rankings.service';
import { LolGprService } from './lol-gpr.service';
import { LiquipediaService } from './liquipedia.service';
import { HltvService } from './hltv.service';
import { StatsEnrichmentService } from './stats-enrichment.service';
import { SecondaryEnrichmentService } from './secondary-enrichment.service';
import { CitoStatsService } from './cito-stats.service';
import { RiotLolStatsService } from './riot-lol-stats.service';
import { OpenDotaStatsService } from './opendota-stats.service';
import { VlrStatsService } from './vlr-stats.service';
import { HltvStatsService } from './hltv-stats.service';
import { TournamentEnrichmentService } from './tournament-enrichment.service';
import { ChampionshipsController } from './championships.controller';

export const ChampionshipsModule = new Module('blog_championships', {
    controllers: [ChampionshipsController],
    providers: [ChampionshipsService, PlayersService, RankingsService, LolEsportsService, LolRankingsService, Draft5Service, VlrService, ValorantRankingsService, LolGprService, LiquipediaService, HltvService, StatsEnrichmentService, SecondaryEnrichmentService, CitoStatsService, RiotLolStatsService, OpenDotaStatsService, VlrStatsService, HltvStatsService, TournamentEnrichmentService],
    contracts: [
        EsportsTournamentContract,
        EsportsMatchContract,
        EsportsTeamContract,
        EsportsPlayerContract,
        EsportsPlayerStatsContract,
        EsportsPlayerHistoryContract,
        Cs2RankingContract,
        ValorantRankingContract,
        LolRankingContract,
    ],
});
