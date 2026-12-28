import { Service, Logger, Cron } from '@cmmv/core';
import { Repository } from '@cmmv/repository';
import { mergeExternalIds } from './tournament-merger.utils';

const USER_AGENT = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36';
const FETCH_TIMEOUT = 15000;
const DELAY_BETWEEN_REQUESTS = 3000;

@Service('blog_tournament_enrichment')
export class TournamentEnrichmentService {
    private static readonly logger = new Logger('TournamentEnrich');
    private static isRunning = false;

    @Cron('15 */6 * * *')
    async cronEnrich() {
        const result = await this.enrichBatch(30);
        TournamentEnrichmentService.logger.log(
            `[tournament-enrich] cron done: ${result.enriched} enriched, ${result.errors.length} errors`,
        );
    }

    async enrichBatch(limit = 30): Promise<{ enriched: number; errors: string[] }> {
        if (TournamentEnrichmentService.isRunning) return { enriched: 0, errors: ['already running'] };
        TournamentEnrichmentService.isRunning = true;
        try {
            return await this.doEnrichBatch(limit);
        } finally {
            TournamentEnrichmentService.isRunning = false;
        }
    }

    private async doEnrichBatch(limit: number): Promise<{ enriched: number; errors: string[] }> {
        const entity = this.getEntity();
        if (!entity) return { enriched: 0, errors: ['entity not found'] };

        const tournaments = await this.findTournamentsNeedingEnrichment(entity, limit);
        TournamentEnrichmentService.logger.log(
            `[tournament-enrich] found ${tournaments.length} tournaments needing enrichment`,
        );

        let enriched = 0;
        const errors: string[] = [];

        for (let i = 0; i < tournaments.length; i++) {
            const t = tournaments[i];
            if (i > 0) await this.delay(DELAY_BETWEEN_REQUESTS);

            try {
                const updated = await this.enrichSingleTournament(entity, t);
                if (updated) enriched++;
            } catch (e: any) {
                errors.push(`${t.name}: ${e.message}`);
            }
        }

        return { enriched, errors };
    }

    private async findTournamentsNeedingEnrichment(entity: any, limit: number): Promise<any[]> {
        const statuses = ['ongoing', 'upcoming'];
        const all: any[] = [];

        for (const status of statuses) {
            try {
                const result = await Repository.findAll(entity, { status, limit: '500' });
                const rows: any[] = result?.data || (Array.isArray(result) ? result : []);
                all.push(...rows);
            } catch {}
        }

        return all
            .filter(t => this.needsEnrichment(t))
            .slice(0, limit);
    }

    private needsEnrichment(t: any): boolean {
        const ids: Array<{ source: string }> = this.parseJson(t.externalIds) || [];
        const alreadyEnriched = ids.some(e => e.source === 'strafe' || e.source === 'egamersworld');
        if (alreadyEnriched) return false;

        const missing =
            !t.prizePool ||
            !t.location ||
            !t.startDate ||
            !t.endDate ||
            !t.region ||
            !t.bannerUrl ||
            !t.logoUrl;

        return missing;
    }

    private async enrichSingleTournament(entity: any, t: any): Promise<boolean> {
        const slug = this.buildSearchSlug(t.name, t.game);
        let updated = false;

        const strafeData = await this.fetchFromStrafe(slug, t.game);
        if (strafeData) {
            updated = await this.applyEnrichment(entity, t, strafeData, 'strafe');
        }

        if (!updated) {
            await this.delay(DELAY_BETWEEN_REQUESTS);
            const egData = await this.fetchFromEGamersWorld(slug, t.game);
            if (egData) {
                updated = await this.applyEnrichment(entity, t, egData, 'egamersworld');
            }
        }

        const freshRecord = updated ? await this.getRecord(entity, t.id) : t;
        if (!freshRecord.bannerUrl || !freshRecord.logoUrl) {
            await this.delay(DELAY_BETWEEN_REQUESTS);
            const imgUpdated = await this.enrichImages(entity, freshRecord);
            if (imgUpdated) updated = true;
        }

        if (!updated) {
            await this.markAsChecked(entity, t, 'none');
        }

        return updated;
    }

    private async getRecord(entity: any, id: string): Promise<any> {
        try {
            return await Repository.findOne(entity, { id } as any) || {};
        } catch { return {}; }
    }

    private async enrichImages(entity: any, t: any): Promise<boolean> {
        const updates: Record<string, any> = {};

        if (!t.bannerUrl) {
            const banner = await this.fetchBo3ggBanner(t.name, t.game);
            if (banner) updates.bannerUrl = banner;
        }

        if (!t.logoUrl) {
            const logo = await this.fetchRdyggLogo(t.name, t.game);
            if (logo) updates.logoUrl = logo;
        }

        if (Object.keys(updates).length === 0) return false;

        await Repository.update(entity, { id: t.id }, updates);
        TournamentEnrichmentService.logger.log(
            `[tournament-enrich] images for "${t.name}": ${Object.keys(updates).join(', ')}`,
        );
        return true;
    }

    private async fetchBo3ggBanner(name: string, game: string): Promise<string | null> {
        const gameMap: Record<string, string> = {
            csgo: 'cs2', valorant: 'valorant', lol: 'lol', dota2: 'dota2', r6siege: 'r6',
        };
        const bo3Game = gameMap[game] || game;
        const bo3Slug = name.toLowerCase()
            .replace(/[łŁ]/g, 'l').replace(/[źŹżŻ]/g, 'z').replace(/[ąĄ]/g, 'a')
            .replace(/[ćĆ]/g, 'c').replace(/[ęĘ]/g, 'e').replace(/[ńŃ]/g, 'n')
            .replace(/[óÓ]/g, 'o').replace(/[śŚ]/g, 's')
            .replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');

        const url = `https://bo3.gg/pt/tournaments/${bo3Slug}`;
        try {
            const html = await this.fetchPage(url);
            if (!html) return null;

            const ogMatch = html.match(/<meta[^>]*property="og:image"[^>]*content="([^"]+)"/i)
                || html.match(/<meta[^>]*content="([^"]+)"[^>]*property="og:image"/i);
            if (ogMatch && ogMatch[1] && !ogMatch[1].includes('og-image.')) {
                return ogMatch[1];
            }
        } catch {}
        return null;
    }

    private async fetchRdyggLogo(name: string, game: string): Promise<string | null> {
        const gameMap: Record<string, string> = {
            csgo: 'cs2', valorant: 'valorant', lol: 'lol', dota2: 'dota2', r6siege: 'r6',
        };
        const rdyGame = gameMap[game] || game;

        const rdySlug = name.toLowerCase()
            .replace(/[łŁ]/g, 'l').replace(/[źŹżŻ]/g, 'z').replace(/[ąĄ]/g, 'a')
            .replace(/[ćĆ]/g, 'c').replace(/[ęĘ]/g, 'e').replace(/[ńŃ]/g, 'n')
            .replace(/[óÓ]/g, 'o').replace(/[śŚ]/g, 's')
            .replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');

        try {
            const searchUrl = `https://rdy.gg/pt/${rdyGame}/tournaments`;
            const html = await this.fetchPage(searchUrl);
            if (!html) return null;

            const slugParts = rdySlug.split('-').filter(p => p.length > 2);
            const linkPattern = /href="\/pt\/[^"]*\/tournaments\/(\d+)(?:[^"]*)"[^>]*>[^<]*<[^>]*>[^<]*<img[^>]*src="([^"]+)"/gi;
            let match;
            while ((match = linkPattern.exec(html)) !== null) {
                const href = match[0].toLowerCase();
                const matchCount = slugParts.filter(p => href.includes(p)).length;
                if (matchCount >= Math.ceil(slugParts.length * 0.4)) {
                    const imgSrc = match[2];
                    if (imgSrc.includes('cdn.rdy.gg')) {
                        const cleanUrl = imgSrc.replace(/\/_next\/image\?url=/, '').split('&')[0];
                        return decodeURIComponent(cleanUrl) || imgSrc;
                    }
                    return imgSrc;
                }
            }

            const imgPattern = new RegExp(
                `<img[^>]*src="(https://cdn\\.rdy\\.gg/assets/tournaments/icons/[^"]+)"`, 'gi'
            );
            while ((match = imgPattern.exec(html)) !== null) {
                const normalizedSrc = match[1].toLowerCase().replace(/[^a-z0-9]+/g, '-');
                const matchCount = slugParts.filter(p => normalizedSrc.includes(p)).length;
                if (matchCount >= Math.ceil(slugParts.length * 0.3)) {
                    return match[1];
                }
            }
        } catch {}
        return null;
    }

    private async applyEnrichment(
        entity: any,
        existing: any,
        incoming: Record<string, any>,
        source: string,
    ): Promise<boolean> {
        const updates: Record<string, any> = {};
        let changed = false;

        const fillIfEmpty = (field: string, value: any) => {
            if (!existing[field] && value) {
                updates[field] = value;
                changed = true;
            }
        };

        fillIfEmpty('prizePool', incoming.prizePool);
        fillIfEmpty('location', incoming.location);
        fillIfEmpty('startDate', incoming.startDate);
        fillIfEmpty('endDate', incoming.endDate);
        fillIfEmpty('region', incoming.region);
        fillIfEmpty('bannerUrl', incoming.bannerUrl);
        fillIfEmpty('logoUrl', incoming.logoUrl);
        fillIfEmpty('tier', incoming.tier);

        if (incoming.online !== undefined && !existing.online) {
            updates.online = incoming.online;
            changed = true;
        }

        const mergedIds = mergeExternalIds(existing.externalIds, { source, id: incoming.externalId || existing.slug });
        updates.externalIds = JSON.stringify(mergedIds);

        await Repository.update(entity, { id: existing.id }, updates);

        if (changed) {
            TournamentEnrichmentService.logger.log(
                `[tournament-enrich] enriched "${existing.name}" from ${source}: ${Object.keys(updates).filter(k => k !== 'externalIds').join(', ')}`,
            );
        }

        return changed;
    }

    private async markAsChecked(entity: any, existing: any, source: string) {
        const mergedIds = mergeExternalIds(existing.externalIds, { source: 'enrich_checked', id: new Date().toISOString() });
        await Repository.update(entity, { id: existing.id }, {
            externalIds: JSON.stringify(mergedIds),
        });
    }

    private async fetchFromStrafe(slug: string, game: string): Promise<Record<string, any> | null> {
        const gameMap: Record<string, string> = {
            csgo: 'counterstrike',
            valorant: 'valorant',
            lol: 'league-of-legends',
            dota2: 'dota-2',
            r6siege: 'rainbow-six',
        };
        const strafeGame = gameMap[game] || game;

        try {
            const searchUrl = `https://www.strafe.com/br/esport/${strafeGame}/`;
            const html = await this.fetchPage(searchUrl);
            if (!html) return null;

            const eventLinks = this.extractEventLinks(html, slug);
            if (eventLinks.length === 0) return null;

            await this.delay(DELAY_BETWEEN_REQUESTS);
            const eventHtml = await this.fetchPage(`https://www.strafe.com${eventLinks[0]}`);
            if (!eventHtml) return null;

            return this.parseStrafeEvent(eventHtml, eventLinks[0]);
        } catch (e: any) {
            TournamentEnrichmentService.logger.log(`[tournament-enrich] strafe error: ${e.message}`);
            return null;
        }
    }

    private async fetchFromEGamersWorld(slug: string, game: string): Promise<Record<string, any> | null> {
        const gameMap: Record<string, string> = {
            csgo: 'counterstrike',
            valorant: 'valorant',
            lol: 'lol',
            dota2: 'dota2',
            r6siege: 'rainbowsix',
        };
        const egGame = gameMap[game] || game;

        try {
            const searchUrl = `https://pt.egamersworld.com/${egGame}/tournaments`;
            const html = await this.fetchPage(searchUrl);
            if (!html) return null;

            const eventLinks = this.extractEgwEventLinks(html, slug);
            if (eventLinks.length === 0) return null;

            await this.delay(DELAY_BETWEEN_REQUESTS);
            const eventHtml = await this.fetchPage(`https://pt.egamersworld.com${eventLinks[0]}`);
            if (!eventHtml) return null;

            return this.parseEgwEvent(eventHtml, eventLinks[0]);
        } catch (e: any) {
            TournamentEnrichmentService.logger.log(`[tournament-enrich] egw error: ${e.message}`);
            return null;
        }
    }

    private parseStrafeEvent(html: string, path: string): Record<string, any> | null {
        const data: Record<string, any> = { externalId: path };

        const jsonLdMatch = html.match(/<script[^>]*type="application\/ld\+json"[^>]*>([\s\S]*?)<\/script>/i);
        if (jsonLdMatch) {
            try {
                const ld = JSON.parse(jsonLdMatch[1]);
                if (ld['@type'] === 'SportsEvent' || ld['@type'] === 'Event') {
                    data.startDate = ld.startDate || null;
                    data.endDate = ld.endDate || null;
                    data.location = ld.location?.name || ld.location?.address?.addressLocality || null;
                    if (ld.image) data.bannerUrl = ld.image;
                }
            } catch {}
        }

        const prizeMatch = html.match(/(?:prize|prêmio|premiação)[^<]*?[\$€][\s]*([\d,.]+)/i)
            || html.match(/[\$€][\s]*([\d,.]+)/);
        if (prizeMatch) {
            data.prizePool = `$${prizeMatch[1].replace(/,/g, '')}`;
        }

        const regionMatch = html.match(/(?:region|região)[^<]*?(NA|EU|BR|SA|APAC|CIS|SEA|MENA|Global)/i);
        if (regionMatch) {
            data.region = this.normalizeRegion(regionMatch[1]);
        }

        const onlineMatch = html.match(/\b(online|lan)\b/i);
        if (onlineMatch) {
            data.online = onlineMatch[1].toLowerCase() === 'online';
        }

        const logoMatch = html.match(/<img[^>]*class="[^"]*(?:tournament|event)[^"]*logo[^"]*"[^>]*src="([^"]+)"/i)
            || html.match(/<img[^>]*src="([^"]+)"[^>]*class="[^"]*(?:tournament|event)[^"]*logo[^"]*"/i);
        if (logoMatch) {
            data.logoUrl = logoMatch[1];
        }

        return Object.keys(data).length > 1 ? data : null;
    }

    private parseEgwEvent(html: string, path: string): Record<string, any> | null {
        const data: Record<string, any> = { externalId: path };

        const jsonLdMatch = html.match(/<script[^>]*type="application\/ld\+json"[^>]*>([\s\S]*?)<\/script>/i);
        if (jsonLdMatch) {
            try {
                const ld = JSON.parse(jsonLdMatch[1]);
                if (ld.image) data.logoUrl = ld.image;
                if (ld.startDate) data.startDate = ld.startDate;
                if (ld.endDate) data.endDate = ld.endDate;
                if (ld.location?.name) data.location = ld.location.name;
            } catch {}
        }

        const dateMatch = html.match(/(\d{2}\.\d{2}\.\d{2,4})\s*[-–]\s*(\d{2}\.\d{2}\.\d{2,4})/);
        if (dateMatch && !data.startDate) {
            data.startDate = this.parseEgwDate(dateMatch[1]);
            data.endDate = this.parseEgwDate(dateMatch[2]);
        }

        const prizeMatch = html.match(/(?:prize|prêmio|premiação)[^<]*?(?:Up to\s*)?[\$€][\s]*([\d,.]+)/i)
            || html.match(/[\$€][\s]*([\d,.]+)/);
        if (prizeMatch && !data.prizePool) {
            data.prizePool = `$${prizeMatch[1].replace(/,/g, '')}`;
        }

        const locationMatch = html.match(/<span[^>]*class="[^"]*country[^"]*"[^>]*>[^<]*<\/span>\s*([^<]+)/i);
        if (locationMatch && !data.location) {
            data.location = locationMatch[1].trim();
        }

        return Object.keys(data).length > 1 ? data : null;
    }

    private extractEventLinks(html: string, slug: string): string[] {
        const normalizedSlug = slug.toLowerCase().replace(/[^a-z0-9]+/g, '-');
        const linkPattern = /href="(\/br\/event\/[^"]+)"/gi;
        const links: string[] = [];
        let match;
        while ((match = linkPattern.exec(html)) !== null) {
            const href = match[1];
            const normalizedHref = href.toLowerCase().replace(/[^a-z0-9]+/g, '-');
            const slugParts = normalizedSlug.split('-').filter(p => p.length > 2);
            const matchCount = slugParts.filter(p => normalizedHref.includes(p)).length;
            if (matchCount >= Math.ceil(slugParts.length * 0.5)) {
                links.push(href);
            }
        }
        return links;
    }

    private extractEgwEventLinks(html: string, slug: string): string[] {
        const normalizedSlug = slug.toLowerCase().replace(/[^a-z0-9]+/g, '-');
        const linkPattern = /href="(\/[^"]*\/event\/[^"]+)"/gi;
        const links: string[] = [];
        let match;
        while ((match = linkPattern.exec(html)) !== null) {
            const href = match[1];
            const normalizedHref = href.toLowerCase().replace(/[^a-z0-9]+/g, '-');
            const slugParts = normalizedSlug.split('-').filter(p => p.length > 2);
            const matchCount = slugParts.filter(p => normalizedHref.includes(p)).length;
            if (matchCount >= Math.ceil(slugParts.length * 0.5)) {
                links.push(href);
            }
        }
        return links;
    }

    private buildSearchSlug(name: string, game: string): string {
        return name
            .toLowerCase()
            .replace(/[^a-z0-9\s-]/g, '')
            .replace(/\s+/g, '-')
            .replace(/-+/g, '-')
            .replace(/^-|-$/g, '');
    }

    private normalizeRegion(region: string): string {
        const map: Record<string, string> = {
            na: 'NA', eu: 'EU', br: 'BR', sa: 'SA',
            apac: 'APAC', cis: 'EU', sea: 'APAC',
            mena: 'EU', global: 'global',
            americas: 'SA', europe: 'EU',
        };
        return map[region.toLowerCase()] || 'global';
    }

    private parseEgwDate(dateStr: string): string | null {
        const parts = dateStr.split('.');
        if (parts.length < 3) return null;
        let year = parts[2];
        if (year.length === 2) year = `20${year}`;
        return `${year}-${parts[1]}-${parts[0]}`;
    }

    private async fetchPage(url: string): Promise<string | null> {
        try {
            const response = await fetch(url, {
                headers: {
                    'User-Agent': USER_AGENT,
                    'Accept': 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8',
                    'Accept-Language': 'pt-BR,pt;q=0.9,en-US;q=0.8,en;q=0.7',
                },
                signal: AbortSignal.timeout(FETCH_TIMEOUT),
            });
            if (!response.ok) return null;
            return await response.text();
        } catch {
            return null;
        }
    }

    private parseJson(str: string | null | undefined): any {
        if (!str) return null;
        try { return JSON.parse(str); } catch { return null; }
    }

    private delay(ms: number): Promise<void> {
        return new Promise(resolve => setTimeout(resolve, ms));
    }

    private getEntity(): any {
        return Repository.getEntity('EsportsTournamentsEntity');
    }
}
