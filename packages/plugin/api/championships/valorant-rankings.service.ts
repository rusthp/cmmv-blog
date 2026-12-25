import { Service, Logger, Cron } from '@cmmv/core';
import { Repository } from '@cmmv/repository';

const VLR_BASE = 'https://www.vlr.gg';
const INITIAL_SYNC_DELAY_MS = 20_000;

const VCT_REGIONS = [
    { slug: 'north-america', key: 'americas',  label: 'Americas', format: 'cards' as const },
    { slug: 'emea',          key: 'emea',      label: 'EMEA',     format: 'table' as const },
    { slug: 'pacific',       key: 'pacific',   label: 'Pacific',  format: 'table' as const },
    { slug: 'china',         key: 'china',     label: 'China',    format: 'table' as const },
] as const;

const REGION_COUNTRIES: Record<string, string[]> = {
    americas: ['United States', 'Brazil', 'Argentina', 'Chile', 'Mexico', 'Canada', 'Venezuela', 'Colombia', 'Peru', 'Uruguay', 'Ecuador'],
    emea: ['Europe', 'Türkiye', 'Germany', 'France', 'Spain', 'United Kingdom', 'Russia', 'Saudi Arabia', 'Egypt', 'Algeria', 'Tunisia', 'Morocco', 'Israel', 'Poland', 'Sweden', 'Denmark', 'Finland', 'Norway', 'Netherlands', 'Belgium', 'Portugal', 'Italy', 'Czech Republic', 'Austria', 'Switzerland', 'Romania', 'Bulgaria', 'Serbia', 'Croatia', 'Hungary', 'Greece', 'Ukraine', 'Latvia', 'Lithuania', 'Estonia', 'Iceland', 'Ireland', 'Slovakia', 'Slovenia', 'Bosnia and Herzegovina', 'North Macedonia', 'Montenegro', 'Albania', 'Kosovo', 'Moldova', 'Belarus', 'Georgia', 'Armenia', 'Azerbaijan', 'Kazakhstan', 'Uzbekistan'],
    pacific: ['South Korea', 'Japan', 'Australia', 'Thailand', 'Philippines', 'Indonesia', 'Vietnam', 'Singapore', 'India', 'New Zealand', 'Mongolia', 'Taiwan', 'Hong Kong', 'Malaysia', 'Myanmar', 'Cambodia', 'Laos', 'Nepal', 'Bangladesh', 'Sri Lanka', 'Pakistan'],
    china: ['China'],
};

type VctRegion = typeof VCT_REGIONS[number]['key'];

@Service('blog_valorant_rankings')
export class ValorantRankingsService {
    private static readonly logger = new Logger('ValorantRankingsService');
    private static initialSyncDone = false;

    static log(msg: string) {
        try { ValorantRankingsService.logger.log(msg); } catch {}
    }
    static warn(msg: string) {
        try { ValorantRankingsService.logger.log(`[WARN] ${msg}`); } catch {}
    }

    constructor() {
        setTimeout(() => {
            this.initialSync().catch(() => {});
        }, INITIAL_SYNC_DELAY_MS);
    }

    private async initialSync() {
        if (ValorantRankingsService.initialSyncDone) return;
        ValorantRankingsService.initialSyncDone = true;

        const entity = Repository.getEntity('ValorantRankingsEntity');
        if (!entity) return;

        try {
            const existing = await Repository.findAll(entity, { region: 'americas', limit: 1 });
            if (!existing?.data?.length) {
                ValorantRankingsService.log('[vlr-rankings] No data — starting initial sync...');
                await this.syncAll();
            }
        } catch (e: any) {
            ValorantRankingsService.warn(`[vlr-rankings] Initial sync failed: ${e.message}`);
        }
    }

    @Cron('30 6 * * *')
    async cronSync() {
        await this.syncAll();
    }

    async syncAll(): Promise<{ region: string; count: number }[]> {
        const stats: { region: string; count: number }[] = [];

        for (const r of VCT_REGIONS) {
            try {
                const count = await this.syncRegion(r.slug, r.key);
                stats.push({ region: r.key, count });
                ValorantRankingsService.log(`[vlr-rankings] synced ${count} for ${r.key}`);
            } catch (e: any) {
                ValorantRankingsService.warn(`[vlr-rankings] failed ${r.key}: ${e.message}`);
                stats.push({ region: r.key, count: 0 });
            }
        }

        return stats;
    }

    async getRankings(region: string = 'americas', limit = 30): Promise<any[]> {
        const entity = Repository.getEntity('ValorantRankingsEntity');
        if (!entity) return [];

        const snapshot = await this.getLatestSnapshot(region);
        if (!snapshot) return [];

        const results = await Repository.findAll(entity, {
            region,
            snapshotDate: snapshot,
            limit,
            sortBy: 'standing',
            sort: 'ASC',
        });

        return results?.data || [];
    }

    async getAvailableRegions(): Promise<string[]> {
        return VCT_REGIONS.map(r => r.key);
    }

    async getSyncStatus(): Promise<{ hasData: boolean; regions: { region: string; count: number; snapshot: string | null }[] }> {
        const entity = Repository.getEntity('ValorantRankingsEntity');
        if (!entity) return { hasData: false, regions: [] };

        const regions: { region: string; count: number; snapshot: string | null }[] = [];

        for (const r of VCT_REGIONS) {
            try {
                const snapshot = await this.getLatestSnapshot(r.key);
                const results = await Repository.findAll(entity, { region: r.key, limit: 1 });
                regions.push({ region: r.key, count: results?.count || 0, snapshot });
            } catch {
                regions.push({ region: r.key, count: 0, snapshot: null });
            }
        }

        return { hasData: regions.some(r => r.count > 0), regions };
    }

    private async syncRegion(slug: string, key: string): Promise<number> {
        const html = await this.httpGet(`${VLR_BASE}/rankings/${slug}`);
        if (!html) throw new Error(`No HTML for region ${slug}`);

        const entries = this.parseRankingsHtml(html, key);
        if (entries.length === 0) {
            ValorantRankingsService.warn(`[vlr-rankings] parsed 0 entries for ${slug}`);
            return 0;
        }

        const entity = Repository.getEntity('ValorantRankingsEntity');
        if (!entity) return 0;

        const today = this.todaySnapshot();

        await Repository.deleteMany(entity, { region: key }).catch(() => {});

        let inserted = 0;
        for (const entry of entries) {
            try {
                const result = await Repository.insert(entity, { ...entry, snapshotDate: today });
                if (result?.success) inserted++;
            } catch {}
        }

        return inserted;
    }

    private parseRankingsHtml(html: string, region: string): Omit<any, 'snapshotDate'>[] {
        // Split on outer rank-item containers (class="rank-item wf-card ...")
        const blocks = html.split(/<div[^>]*class="rank-item wf-card[^"]*"[^>]*>/);
        const entries: any[] = [];

        for (let i = 1; i < blocks.length; i++) {
            const parsed = this.parseRankRow(blocks[i], i, region);
            if (parsed) entries.push(parsed);
            if (entries.length >= 50) break;
        }

        if (entries.length === 0) {
            const tableEntries = this.parseRankingsTable(html, region);
            return tableEntries.slice(0, 50);
        }

        entries.sort((a, b) => a.standing - b.standing || b.points - a.points);
        return entries;
    }

    private parseRankRow(block: string, standing: number, region: string): any | null {
        // Standing: <div class="rank-item-rank-num">1</div>
        const rankMatch = block.match(/class="rank-item-rank-num"[^>]*>\s*(\d+)\s*</);
        if (rankMatch) standing = parseInt(rankMatch[1], 10);

        // Team code: data-sort-value on <a class="rank-item-team ...">
        const teamLinkMatch = block.match(/<a[^>]*data-sort-value="([^"]+)"[^>]*class="[^"]*rank-item-team[^"]*"/);
        const teamCode = teamLinkMatch?.[1]?.trim() || '';

        // Team name: first text node inside .ge-text, before any child element
        const geTextMatch = block.match(/class="ge-text"[^>]*>\s*([^<\n]+?)\s*(?:<|\n)/);
        if (!geTextMatch) return null;
        const teamName = geTextMatch[1].trim();
        if (!teamName || teamName === '#' || teamName === 'Team') return null;

        // Circuit points: text inside <div class="rank-item-rating"> or data-sort-value
        const ratingTextMatch = block.match(/class="rank-item-rating"[^>]*>\s*(\d+)\s*</);
        const ratingDsvMatch = block.match(/<div[^>]*data-sort-value="(\d+)"[^>]*class="rank-item-rating"/);
        const points = ratingTextMatch
            ? parseInt(ratingTextMatch[1], 10)
            : (ratingDsvMatch ? parseInt(ratingDsvMatch[1], 10) : 0);

        // Logo: first <img src> inside the team link block
        const logoMatch = block.match(/<img\s+src="([^"]+)"/);
        const rawSrc = logoMatch?.[1] || '';
        const logoUrl = rawSrc
            ? (rawSrc.startsWith('http') ? rawSrc : `https:${rawSrc.startsWith('//') ? rawSrc : `//${rawSrc}`}`)
            : '';

        return { standing, teamName, teamCode, points, region, logoUrl };
    }

    private parseRankingsTable(html: string, region: string): any[] {
        const allowedCountries = new Set((REGION_COUNTRIES[region] || []).map(c => c.toLowerCase()));
        const entries: any[] = [];
        const rowRegex = /<tr[^>]*>([\s\S]*?)<\/tr>/g;
        let match: RegExpExecArray | null;
        let standing = 1;

        while ((match = rowRegex.exec(html)) !== null) {
            const row = match[1];
            if (row.includes('<th')) continue;
            if (!row.includes('rank-item-team')) continue;

            const countryMatch = row.match(/rank-item-team-country[^>]*>([^<]+)/);
            const country = countryMatch ? countryMatch[1].trim().toLowerCase() : '';
            const isInternational = country === 'international';

            if (!isInternational && allowedCountries.size > 0 && !allowedCountries.has(country)) continue;

            const teamTdMatch = row.match(/data-sort-value="([^"]+)"[^>]*class="[^"]*rank-item-team[^"]*"|class="[^"]*rank-item-team[^"]*"[^>]*data-sort-value="([^"]+)"/);
            const teamName = (teamTdMatch?.[1] || teamTdMatch?.[2] || '').trim();
            if (!teamName) continue;

            // Use regional rating (displayed text) instead of world rating (data-sort-value)
            const ratingTextMatch = row.match(/rank-item-rating[^>]*>[\s\S]*?<a[^>]*>\s*(\d+)\s*<\/a>/);
            const ratingDsvMatch = row.match(/data-sort-value="(\d+)"[^>]*class="[^"]*rank-item-rating[^"]*"|class="[^"]*rank-item-rating[^"]*"[^>]*data-sort-value="(\d+)"/);
            const points = ratingTextMatch
                ? parseInt(ratingTextMatch[1], 10)
                : (ratingDsvMatch ? parseInt(ratingDsvMatch[1] || ratingDsvMatch[2] || '0', 10) : 0);

            const logoMatch = row.match(/<img[^>]*src="([^"]+)"/);
            const rawSrc = logoMatch?.[1] || '';
            const logoUrl = rawSrc
                ? (rawSrc.startsWith('http') ? rawSrc : `https:${rawSrc.startsWith('//') ? rawSrc : `//${rawSrc}`}`)
                : '';

            entries.push({ standing, teamName, teamCode: '', points, region, logoUrl });
            standing++;
        }

        entries.sort((a, b) => b.points - a.points);
        entries.forEach((e, i) => e.standing = i + 1);
        return entries;
    }

    private async getLatestSnapshot(region: string): Promise<string | null> {
        const entity = Repository.getEntity('ValorantRankingsEntity');
        if (!entity) return null;

        try {
            const results = await Repository.findAll(entity, {
                region,
                limit: 1,
                sortBy: 'snapshotDate',
                sort: 'DESC',
            });
            return results?.data?.[0]?.snapshotDate || null;
        } catch {
            return null;
        }
    }

    private todaySnapshot(): string {
        const d = new Date();
        const y = d.getFullYear();
        const m = String(d.getMonth() + 1).padStart(2, '0');
        const day = String(d.getDate()).padStart(2, '0');
        return `${y}_${m}_${day}`;
    }

    private async httpGet(url: string): Promise<string | null> {
        const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36';
        try {
            // vlr.gg sets an abok=1 cookie via 302 as anti-bot
            const initRes = await fetch(url, {
                headers: { 'User-Agent': UA },
                redirect: 'manual',
                signal: AbortSignal.timeout(10000),
            });
            let cookie = '';
            const setCookie = initRes.headers.get('set-cookie') || '';
            const match = setCookie.match(/abok=\d+/);
            if (match) cookie = match[0];

            const res = await fetch(url, {
                headers: {
                    'User-Agent': UA,
                    Accept: 'text/html',
                    ...(cookie ? { Cookie: cookie } : {}),
                },
                signal: AbortSignal.timeout(25000),
            });
            if (!res.ok) return null;
            return await res.text();
        } catch {
            return null;
        }
    }
}
