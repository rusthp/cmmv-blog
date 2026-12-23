import {
    Contract, AbstractContract,
    ContractField
} from "@cmmv/core";

@Contract({
    namespace: 'Blog',
    controllerName: 'EsportsPlayerHistory',
    protoPackage: 'blog',
    subPath: '/blog',
    generateController: false,
    generateBoilerplates: false,
    auth: false,
    options: {
        moduleContract: true,
        databaseSchemaName: "blog_esports_player_history",
        databaseTimestamps: true
    }
})
export class EsportsPlayerHistoryContract extends AbstractContract {
    @ContractField({ protoType: 'string', nullable: false, index: true })
    playerExternalId!: string;

    @ContractField({ protoType: 'string', nullable: false, index: true })
    teamExternalId!: string;

    @ContractField({ protoType: 'string', nullable: true })
    teamName!: string;

    @ContractField({ protoType: 'string', nullable: true })
    teamLogo!: string;

    @ContractField({ protoType: 'string', nullable: false, index: true, defaultValue: 'csgo' })
    game!: string;

    @ContractField({ protoType: 'string', nullable: false, index: true })
    joinDate!: string; // YYYY-MM-DD

    @ContractField({ protoType: 'string', nullable: true, index: true })
    leaveDate!: string; // YYYY-MM-DD, null = still active

    @ContractField({ protoType: 'string', nullable: true })
    role!: string; // role during this stint

    @ContractField({ protoType: 'string', nullable: true, index: true })
    eventType!: string; // joined | benched | left | transferred | retired | loan | stand_in

    @ContractField({ protoType: 'string', nullable: true })
    achievementsJson!: string; // JSON: [{tournament: string, placement: number, date: string}]

    @ContractField({ protoType: 'string', nullable: true, defaultValue: 'pandascore' })
    dataSource!: string;
}
