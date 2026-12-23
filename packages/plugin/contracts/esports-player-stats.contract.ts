import {
    Contract, AbstractContract,
    ContractField
} from "@cmmv/core";

@Contract({
    namespace: 'Blog',
    controllerName: 'EsportsPlayerStats',
    protoPackage: 'blog',
    subPath: '/blog',
    generateController: false,
    generateBoilerplates: false,
    auth: false,
    options: {
        moduleContract: true,
        databaseSchemaName: "blog_esports_player_stats",
        databaseTimestamps: true
    }
})
export class EsportsPlayerStatsContract extends AbstractContract {
    @ContractField({ protoType: 'string', nullable: false, index: true })
    playerExternalId!: string;

    @ContractField({ protoType: 'string', nullable: false, index: true, defaultValue: 'csgo' })
    game!: string;

    @ContractField({ protoType: 'string', nullable: false, index: true })
    period!: string; // all_time | last_3_months | last_6_months | YYYY (year) | YYYY-MM (month)

    @ContractField({ protoType: 'string', nullable: true, defaultValue: 'pandascore' })
    dataSource!: string;

    // Universal stats (all games)
    @ContractField({ protoType: 'float', nullable: true })
    rating!: number; // HLTV 2.0 rating (CS2), VLR rating (Valorant), etc

    @ContractField({ protoType: 'int32', nullable: false, defaultValue: 0 })
    mapsPlayed!: number;

    @ContractField({ protoType: 'int32', nullable: false, defaultValue: 0 })
    matchesPlayed!: number;

    @ContractField({ protoType: 'int32', nullable: false, defaultValue: 0 })
    matchesWon!: number;

    @ContractField({ protoType: 'float', nullable: true })
    winRate!: number; // 0.0 - 1.0

    // FPS stats (CS2, Valorant, R6)
    @ContractField({ protoType: 'float', nullable: true })
    kd!: number; // Kill/Death ratio

    @ContractField({ protoType: 'float', nullable: true })
    adr!: number; // Average Damage per Round

    @ContractField({ protoType: 'float', nullable: true })
    kast!: number; // Kill/Assist/Survived/Traded %

    @ContractField({ protoType: 'float', nullable: true })
    headshotPct!: number; // 0.0 - 1.0

    @ContractField({ protoType: 'float', nullable: true })
    killsPerRound!: number;

    @ContractField({ protoType: 'float', nullable: true })
    deathsPerRound!: number;

    @ContractField({ protoType: 'int32', nullable: true })
    totalKills!: number;

    @ContractField({ protoType: 'int32', nullable: true })
    totalDeaths!: number;

    @ContractField({ protoType: 'int32', nullable: true })
    totalAssists!: number;

    @ContractField({ protoType: 'float', nullable: true })
    clutchPct!: number; // 1vX clutch win %

    @ContractField({ protoType: 'float', nullable: true })
    openingKillPct!: number; // first kill %

    // MOBA stats (LoL, Dota2)
    @ContractField({ protoType: 'float', nullable: true })
    kda!: number; // (K+A)/D

    @ContractField({ protoType: 'float', nullable: true })
    csPerMin!: number; // creep score per minute (LoL)

    @ContractField({ protoType: 'float', nullable: true })
    goldPerMin!: number;

    @ContractField({ protoType: 'float', nullable: true })
    dmgPerMin!: number;

    @ContractField({ protoType: 'float', nullable: true })
    visionScore!: number; // LoL-specific

    @ContractField({ protoType: 'float', nullable: true })
    killParticipation!: number; // 0.0 - 1.0

    // Map/champion performance (JSON for flexibility)
    @ContractField({ protoType: 'string', nullable: true })
    mapStatsJson!: string; // JSON: [{map: string, wins: number, losses: number, rating?: number}]

    @ContractField({ protoType: 'string', nullable: true })
    agentStatsJson!: string; // JSON: [{agent/champion: string, games: number, winRate: number, kd?: number}]

    // Ranking snapshot at time of stats
    @ContractField({ protoType: 'int32', nullable: true, index: true })
    rankingPosition!: number;

    @ContractField({ protoType: 'string', nullable: true, index: true })
    snapshotDate!: string; // YYYY-MM-DD
}
