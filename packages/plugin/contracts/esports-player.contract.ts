import {
    Contract, AbstractContract,
    ContractField
} from "@cmmv/core";

@Contract({
    namespace: 'Blog',
    controllerName: 'EsportsPlayers',
    protoPackage: 'blog',
    subPath: '/blog',
    generateController: false,
    generateBoilerplates: false,
    auth: false,
    options: {
        moduleContract: true,
        databaseSchemaName: "blog_esports_players",
        databaseTimestamps: true
    }
})
export class EsportsPlayerContract extends AbstractContract {
    @ContractField({ protoType: 'string', nullable: false, index: true })
    externalId!: string;

    @ContractField({ protoType: 'string', nullable: true })
    externalIds!: string; // JSON: [{source: "pandascore"|"cito"|"faceit"|"hltv", id: string}]

    @ContractField({ protoType: 'string', nullable: true, index: true, defaultValue: 'pandascore' })
    dataSource!: string;

    @ContractField({ protoType: 'string', nullable: false, index: true })
    nickname!: string;

    @ContractField({ protoType: 'string', nullable: false, index: true })
    slug!: string;

    @ContractField({ protoType: 'string', nullable: true })
    firstName!: string;

    @ContractField({ protoType: 'string', nullable: true })
    lastName!: string;

    @ContractField({ protoType: 'string', nullable: false, index: true, defaultValue: 'csgo' })
    game!: string; // csgo | valorant | lol | r6siege | dota2

    @ContractField({ protoType: 'string', nullable: true, index: true })
    role!: string; // awper | rifler | entry | igl | support | duelist | controller | sentinel | initiator | top | jungle | mid | adc | support_lol | flex

    @ContractField({ protoType: 'string', nullable: true })
    secondaryRole!: string;

    @ContractField({ protoType: 'string', nullable: true, defaultValue: 'api' })
    roleSource!: string; // api | editorial | liquipedia | vlr | derived

    @ContractField({ protoType: 'string', nullable: false, index: true, defaultValue: 'active' })
    status!: string; // active | benched | free_agent | retired | inactive

    @ContractField({ protoType: 'string', nullable: true })
    imageUrl!: string;

    @ContractField({ protoType: 'string', nullable: true, index: true })
    nationality!: string; // ISO 3166-1 alpha-2

    @ContractField({ protoType: 'string', nullable: true })
    birthday!: string; // YYYY-MM-DD

    @ContractField({ protoType: 'string', nullable: true, index: true })
    currentTeamExternalId!: string;

    @ContractField({ protoType: 'string', nullable: true })
    currentTeamName!: string;

    @ContractField({ protoType: 'string', nullable: true })
    currentTeamLogo!: string;

    @ContractField({ protoType: 'string', nullable: true, index: true })
    region!: string; // americas | europe | asia | oceania | cis | mena

    @ContractField({ protoType: 'string', nullable: true })
    socialJson!: string; // JSON: {twitter?: string, twitch?: string, instagram?: string}

    @ContractField({ protoType: 'string', nullable: true })
    bio!: string; // AI-generated or scraped short bio

    @ContractField({ protoType: 'boolean', nullable: false, defaultValue: true, index: true })
    active!: boolean;

    @ContractField({ protoType: 'boolean', nullable: false, defaultValue: false, index: true })
    featured!: boolean;
}
