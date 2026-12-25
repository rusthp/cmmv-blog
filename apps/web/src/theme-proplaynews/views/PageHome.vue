<template>
    <div class="home-page w-full max-w-[1200px] mx-auto px-4">
        <div v-if="error" class="text-center py-16 bg-[#1a1a2e]/80 border border-purple-500/20 rounded-lg shadow-md">
            <h2 class="text-2xl font-bold mb-2 text-white">Erro ao carregar</h2>
            <p class="text-gray-400 mb-4">Nao foi possivel carregar os dados. Tente novamente.</p>
            <button @click="loadAll" class="px-4 py-2 bg-[#ffcc00] text-[#333] rounded-md hover:bg-[#ffa500] transition-colors">
                Tentar novamente
            </button>
        </div>

        <template v-else>
            <!-- AD: Leaderboard 728x90 -->
            <div v-if="adStates.showHeaderAd && getAdHtml('header')" class="w-full flex justify-center py-3 mb-2">
                <div class="ad-container" v-html="getAdHtml('header')"></div>
            </div>
            <div v-else class="w-full flex justify-center py-3 mb-2">
                <div class="ad-slot-leaderboard">PATROCINIO -- Leaderboard 728x90</div>
            </div>

            <!-- LIVE BAR -->
            <div v-if="liveMatches.length > 0" class="live-bar">
                <span class="live-label">AO VIVO</span>
                <div class="live-scroll">
                    <a v-for="m in liveMatches" :key="m.id" href="/partidas" class="live-match-chip">
                        <span class="live-team">{{ m.team1Name || m.opponents?.[0]?.name || '?' }}</span>
                        <span class="live-score-win">{{ m.team1Score ?? 0 }}</span>
                        <span class="live-vs">vs</span>
                        <span class="live-score-lose">{{ m.team2Score ?? 0 }}</span>
                        <span class="live-team">{{ m.team2Name || m.opponents?.[1]?.name || '?' }}</span>
                    </a>
                </div>
            </div>

            <!-- MAIN CONTENT: 2 columns -->
            <div class="home-grid">
                <!-- LEFT COLUMN -->
                <div class="left-col">

                    <!-- TOP RATED PLAYERS -->
                    <section class="section-block">
                        <div class="section-header">
                            <h2 class="section-title">Jogadores em Destaque — CS2</h2>
                            <div class="sponsor-tag">
                                <span class="sponsor-label">apresentado por</span>
                                <span class="sponsor-name">[PATROCINADOR]</span>
                            </div>
                            <a href="/jogadores" class="see-all">Ver ranking completo</a>
                        </div>
                        <div class="top-players-grid">
                            <a v-for="(p, idx) in topPlayers" :key="p.slug || idx"
                               :href="`/jogador/${p.slug}`"
                               class="player-card">
                                <div :class="['player-rank', idx === 0 ? 'rank-gold' : 'rank-blue']">#{{ idx + 1 }}</div>
                                <div class="player-avatar-wrap">
                                    <img v-if="p.imageUrl" :src="p.imageUrl" :alt="p.nickname" class="player-avatar" loading="lazy" @error="p.imageUrl = ''">
                                    <div v-else class="player-avatar-initials"></div>
                                </div>
                                <div class="player-nick"><img v-if="p.nationality" :src="`https://flagcdn.com/16x12/${p.nationality.toLowerCase()}.png`" :alt="p.nationality" class="player-flag" /> {{ p.nickname }}</div>
                                <div class="player-team-name">{{ p.currentTeamName || 'Free Agent' }}</div>
                                <div class="player-rating">{{ displayRole(p.game, p.role) || gameLabel(p.game) }}</div>
                            </a>
                        </div>
                    </section>

                    <!-- RECENT RESULTS -->
                    <section class="section-block">
                        <div class="section-header">
                            <h2 class="section-title">Resultados Recentes</h2>
                            <a href="/partidas" class="see-all">Ver todos</a>
                        </div>
                        <div class="results-list">
                            <a v-for="m in recentResults" :key="m.id" href="/partidas" class="result-row">
                                <div class="result-team result-team-left">
                                    <img v-if="m.team1Logo" :src="m.team1Logo" :alt="m.team1Name" class="result-team-logo" loading="lazy" @error="m.team1Logo = ''">
                                    <span v-else class="result-team-logo-ph result-initials">{{ (m.team1Name || '?').substring(0,2).toUpperCase() }}</span>
                                    <span class="result-team-name">{{ m.team1Name || '?' }}</span>
                                </div>
                                <div class="result-score">
                                    <span :class="(m.team1Score ?? 0) > (m.team2Score ?? 0) ? 'score-win' : 'score-lose'">{{ m.team1Score ?? 0 }}</span>
                                    <span class="score-dash">-</span>
                                    <span :class="(m.team2Score ?? 0) > (m.team1Score ?? 0) ? 'score-win' : 'score-lose'">{{ m.team2Score ?? 0 }}</span>
                                </div>
                                <div class="result-team result-team-right">
                                    <span class="result-team-name">{{ m.team2Name || '?' }}</span>
                                    <img v-if="m.team2Logo" :src="m.team2Logo" :alt="m.team2Name" class="result-team-logo" loading="lazy" @error="m.team2Logo = ''">
                                    <span v-else class="result-team-logo-ph result-initials">{{ (m.team2Name || '?').substring(0,2).toUpperCase() }}</span>
                                </div>
                                <div class="result-tournament">{{ m.tournamentName || m.league || '' }}</div>
                            </a>
                            <div v-if="recentResults.length === 0" class="empty-state-sm">Nenhum resultado recente</div>
                        </div>
                    </section>

                    <!-- FREE AGENTS SPOTLIGHT -->
                    <section class="section-block">
                        <div class="section-header">
                            <h2 class="section-title">Free Agents em Destaque</h2>
                            <a href="/jogadores/free-agents" class="see-all">Ver todos</a>
                        </div>
                        <div class="free-agents-list">
                            <a v-for="fa in freeAgentsSpotlight" :key="fa.slug || fa.nickname"
                               :href="`/jogador/${fa.slug}`"
                               :class="['fa-row', fa.status === 'benched' ? 'fa-benched' : 'fa-free']">
                                <div class="fa-avatar-wrap">
                                    <img v-if="fa.imageUrl" :src="fa.imageUrl" :alt="fa.nickname" class="fa-avatar" loading="lazy" @error="fa.imageUrl = ''">
                                    <div v-else class="fa-avatar-silhouette"></div>
                                </div>
                                <div class="fa-info">
                                    <div class="fa-nick"><img v-if="fa.nationality" :src="`https://flagcdn.com/16x12/${fa.nationality.toLowerCase()}.png`" :alt="fa.nationality" class="player-flag" /> {{ fa.nickname }}</div>
                                    <div class="fa-role">{{ displayRole(fa.game, fa.role) || 'Player' }} -- {{ gameLabel(fa.game) }}</div>
                                </div>
                                <div class="fa-right">
                                    <div :class="['fa-status-badge', fa.status === 'benched' ? 'badge-benched' : 'badge-free']">
                                        {{ fa.status === 'benched' ? 'Benched' : 'Free Agent' }}
                                    </div>
                                </div>
                            </a>
                            <div v-if="freeAgentsSpotlight.length === 0" class="empty-state-sm">Nenhum free agent encontrado</div>
                        </div>
                    </section>

                    <!-- NEWS -->
                    <section class="section-block">
                        <div class="section-header">
                            <h2 class="section-title">Noticias</h2>
                            <a href="/" class="see-all">Todas as noticias</a>
                        </div>
                        <div class="news-list">
                            <a v-for="post in newsPosts" :key="post.id" :href="`/post/${post.slug}`" class="news-row">
                                <div class="news-cover">
                                    <OptimizedImage
                                        :src="post.featureImage"
                                        :alt="post.title"
                                        width="120"
                                        height="72"
                                        loading="lazy"
                                        icon-size="sm"
                                    />
                                </div>
                                <div class="news-info">
                                    <div :class="['news-cat', gameCatClass(post)]">{{ gameCatLabel(post) }}</div>
                                    <div class="news-title">{{ post.title }}</div>
                                    <div class="news-time">{{ formatDate(post.publishedAt) }}</div>
                                </div>
                            </a>
                            <div v-if="newsPosts.length === 0" class="empty-state-sm">Nenhuma noticia disponivel</div>
                        </div>

                        <!-- More news below -->
                        <div v-if="remainingPosts.length > 0" class="news-grid-extra">
                            <a v-for="post in remainingPosts" :key="post.id" :href="`/post/${post.slug}`" class="news-card-small">
                                <div class="news-card-img">
                                    <OptimizedImage
                                        :src="post.featureImage"
                                        :alt="post.title"
                                        width="400"
                                        height="200"
                                        loading="lazy"
                                        icon-size="md"
                                    />
                                </div>
                                <div class="news-card-body">
                                    <div :class="['news-cat', gameCatClass(post)]">{{ gameCatLabel(post) }}</div>
                                    <div class="news-card-title">{{ post.title }}</div>
                                    <div class="news-time">{{ formatDate(post.publishedAt) }}</div>
                                </div>
                            </a>
                        </div>

                        <!-- Load More -->
                        <div v-if="hasMorePosts && !loadingMore" class="mt-6 flex justify-center">
                            <button @click="loadMorePosts" class="load-more-btn">Ver Mais Noticias</button>
                        </div>
                        <div v-if="loadingMore" class="mt-6 flex justify-center items-center py-4">
                            <div class="animate-spin rounded-full h-6 w-6 border-t-2 border-b-2 border-[#ffcc00]"></div>
                            <span class="ml-3 text-gray-400 text-sm">Carregando...</span>
                        </div>
                    </section>
                </div>

                <!-- RIGHT SIDEBAR -->
                <aside class="right-sidebar">

                    <!-- TEAM RANKINGS -->
                    <section class="section-block">
                        <div class="section-header">
                            <h2 class="section-title">Ranking de Times</h2>
                            <div class="sidebar-game-tabs">
                                <button v-for="g in sidebarGames" :key="g.key"
                                    :class="['sidebar-game-tab', sidebarGame === g.key ? 'sidebar-game-active' : '']"
                                    @click="sidebarGame = g.key">{{ g.label }}</button>
                            </div>
                        </div>
                        <div class="team-ranking-list">
                            <a v-for="(t, idx) in sidebarTeamRankings" :key="t.teamName || idx"
                               href="/ranking"
                               class="team-rank-row">
                                <span :class="['team-rank-num', idx === 0 ? 'rank-gold' : 'rank-blue']">{{ t.standing || idx + 1 }}</span>
                                <img v-if="t.logoUrl && !t.logoUrl.startsWith('/assets')" :src="t.logoUrl" :alt="t.teamName" class="team-rank-logo" loading="lazy" @error="t.logoUrl = ''">
                                <span v-else class="team-rank-logo-ph">{{ (t.teamName || '??').substring(0,2).toUpperCase() }}</span>
                                <span class="team-rank-name">{{ t.teamName }}</span>
                                <span class="team-rank-pts">#{{ t.standing || idx + 1 }}</span>
                            </a>
                            <div v-if="sidebarTeamRankings.length === 0" class="empty-state-sm">Sem dados de ranking</div>
                        </div>
                    </section>

                    <!-- AD: Sidebar 300x250 -->
                    <div v-if="adSettings.enableAds && getAdHtml('sidebarTop')" class="sidebar-ad-slot">
                        <div v-html="getAdHtml('sidebarTop')"></div>
                    </div>
                    <div v-else class="ad-slot-rectangle">PATROCINIO -- 300x250</div>

                    <!-- UPCOMING MATCHES -->
                    <section class="section-block">
                        <h2 class="section-title" style="margin-bottom:12px">Proximas Partidas</h2>
                        <div class="upcoming-list">
                            <a v-for="m in upcomingMatches" :key="m.id" href="/partidas" class="upcoming-row">
                                <div class="upcoming-meta">{{ formatMatchTime(m) }} -- {{ m.tournamentName || m.league || '' }}</div>
                                <div class="upcoming-teams">
                                    <div class="upcoming-team">
                                        <img v-if="m.team1Logo" :src="m.team1Logo" :alt="m.team1Name" class="upcoming-team-logo" loading="lazy" @error="m.team1Logo = ''">
                                        <span v-else class="upcoming-team-logo-ph up-initials">{{ (m.team1Name || '?').substring(0,2) }}</span>
                                        <span class="upcoming-team-name">{{ m.team1Name || '?' }}</span>
                                    </div>
                                    <span class="upcoming-vs">vs</span>
                                    <div class="upcoming-team upcoming-team-right">
                                        <span class="upcoming-team-name">{{ m.team2Name || '?' }}</span>
                                        <img v-if="m.team2Logo" :src="m.team2Logo" :alt="m.team2Name" class="upcoming-team-logo" loading="lazy" @error="m.team2Logo = ''">
                                        <span v-else class="upcoming-team-logo-ph up-initials">{{ (m.team2Name || '?').substring(0,2) }}</span>
                                    </div>
                                </div>
                            </a>
                            <div v-if="upcomingMatches.length === 0" class="empty-state-sm">Nenhuma partida agendada</div>
                        </div>
                    </section>

                    <!-- RECENT TRANSFERS -->
                    <section class="section-block">
                        <h2 class="section-title" style="margin-bottom:12px">Transferencias Recentes</h2>
                        <div class="transfers-list">
                            <div v-for="(fa, idx) in recentTransfers" :key="fa.slug || idx" class="transfer-row">
                                <div class="transfer-avatar-wrap">
                                    <img v-if="fa.imageUrl" :src="fa.imageUrl" :alt="fa.nickname" class="transfer-avatar" loading="lazy" @error="fa.imageUrl = ''">
                                    <div v-else class="transfer-avatar-silhouette"></div>
                                </div>
                                <div class="transfer-info">
                                    <div class="transfer-nick">{{ fa.nickname }}</div>
                                    <div class="transfer-move">
                                        {{ fa.currentTeamName || 'Time anterior' }}
                                        <span class="transfer-arrow">-></span>
                                        {{ fa.status === 'free_agent' ? 'Free Agent' : fa.status === 'benched' ? 'Benched' : 'Novo time' }}
                                    </div>
                                </div>
                            </div>
                            <div v-if="recentTransfers.length === 0" class="empty-state-sm">Nenhuma transferencia recente</div>
                        </div>
                    </section>

                    <!-- AD: Sidebar Bottom -->
                    <div v-if="adSettings.enableAds && getAdHtml('sidebarBottom')" class="sidebar-ad-slot">
                        <div v-html="getAdHtml('sidebarBottom')"></div>
                    </div>
                </aside>
            </div>
        </template>
    </div>

    <!-- Taboola JS Code -->
    <div v-if="adSettings.enableAds && adSettings.enableTaboolaAds && adSettings.taboolaJsCode" v-html="adSettings.taboolaJsCode"></div>
</template>

<script setup lang="ts">
import {
    ref, computed, onMounted, onUnmounted, provide
} from 'vue';
import { useHead } from '@unhead/vue';
import { vue3 } from '@cmmv/blog/client';
import { useSettingsStore } from '../../store/settings';
import { useCategoriesStore } from '../../store/categories';
import { usePostsStore } from '../../store/posts';
import { useMostAccessedPostsStore } from '../../store/mostaccessed';
import { formatDate, stripHtml } from '../../composables/useUtils';
import { useAds } from '../../composables/useAds';
import OptimizedImage from '../../components/OptimizedImage.vue';

declare global {
    interface Window {
        adsbygoogle: any[];
        workbox: any;
        imgix: any;
    }
}

const settingsStore = useSettingsStore();
const categoriesStore = useCategoriesStore();
const postsStore = usePostsStore();
const mostAccessedStore = useMostAccessedPostsStore();
const blogAPI = vue3.useBlog();
const isSSR = import.meta.env.SSR;

const rawSettings = computed(() => settingsStore.getSettings);
const settings = computed<Record<string, any>>(() => {
    const settingsObj = rawSettings.value || {};
    const blogSettings: Record<string, any> = {};
    Object.keys(settingsObj).forEach(key => {
        if (key.startsWith('blog.')) {
            const shortKey = key.replace('blog.', '');
            blogSettings[shortKey] = settingsObj[key];
        }
    });
    return blogSettings;
});

const categories = ref<any[]>(categoriesStore.getCategories || []);
const rawSSRPosts: any[] = postsStore.getPosts || [];
const ssrSeen = new Set<string>();
const posts = ref<any[]>(rawSSRPosts.filter((p: any) => {
    const key = p.slug || p.id;
    if (ssrSeen.has(key)) return false;
    ssrSeen.add(key);
    return true;
}));
const popularPosts = ref<any[]>(mostAccessedStore.getMostAccessedPosts || []);
const loading = ref(true);
const loadingMore = ref(false);
const error = ref<any>(null);
const hasMorePosts = ref(true);
const hydrated = ref(false);

// Esports data
const topPlayers = ref<any[]>([]);
const freeAgentsSpotlight = ref<any[]>([]);
const recentTransfers = ref<any[]>([]);
const liveMatches = ref<any[]>([]);
const recentResults = ref<any[]>([]);
const upcomingMatches = ref<any[]>([]);
const sidebarGame = ref('cs2');
const teamRankingsCS2 = ref<any[]>([]);
const teamRankingsVAL = ref<any[]>([]);
const teamRankingsLoL = ref<any[]>([]);

const sidebarGames = [
    { key: 'cs2', label: 'CS2' },
    { key: 'val', label: 'VAL' },
    { key: 'lol', label: 'LoL' },
];

const adPluginSettings = computed(() => settings.value || {});
const {
    adSettings, getAdHtml,
    loadAdScripts, loadSidebarLeftAd
} = useAds(adPluginSettings.value, 'home');

const adStates = computed(() => ({
    showHeaderAd: adSettings.value.enableAds && adSettings.value.homePageHeader,
}));

// Computed
const newsPosts = computed(() => posts.value.slice(0, 4));
const remainingPosts = computed(() => posts.value.slice(4));

const sidebarTeamRankings = computed(() => {
    if (sidebarGame.value === 'val') return teamRankingsVAL.value.slice(0, 8);
    if (sidebarGame.value === 'lol') return teamRankingsLoL.value.slice(0, 8);
    return teamRankingsCS2.value.slice(0, 8);
});

const headData = ref({
    title: settings.value.title,
    meta: [
        { name: 'description', content: settings.value.description },
        { name: 'keywords', content: settings.value.keywords },
        { property: 'og:type', content: 'website' },
        { property: 'og:title', content: settings.value.title },
        { property: 'og:description', content: settings.value.description },
        { property: 'og:image', content: settings.value.logo },
        { property: 'og:image:width', content: '1200' },
        { property: 'og:image:height', content: '675' },
        { property: 'og:image:type', content: 'image/webp' },
        { property: 'og:image:alt', content: settings.value.title }
    ],
    link: [
        { rel: 'canonical', href: settings.value.url },
        { rel: 'alternate', href: `${settings.value.url}/feed`, type: 'application/rss+xml', title: settings.value.title }
    ],
    script: isSSR ? [
        {
            type: 'application/ld+json',
            innerHTML: JSON.stringify(vue3.createLdJSON('website', null, settings.value))
        }
    ] : []
});

useHead(headData);

function gameLabel(game: string) {
    const map: Record<string, string> = { csgo: 'CS2', cs2: 'CS2', dota2: 'Dota2', valorant: 'Valorant', r6siege: 'R6', lol: 'LoL' };
    return map[game] || game || 'CS2';
}

function displayRole(game: string, role: string): string {
    if (!role) return '';
    const dota2Pos: Record<string, string> = { '1': 'Carry', '2': 'Mid', '3': 'Offlane', '4': 'Soft Sup', '5': 'Hard Sup' };
    const lolRoles: Record<string, string> = { sup: 'Support', jun: 'Jungle', top: 'Top', mid: 'Mid', adc: 'ADC' };
    if (game === 'dota2' && dota2Pos[role]) return dota2Pos[role];
    if (game === 'lol' && lolRoles[role]) return lolRoles[role];
    return role.charAt(0).toUpperCase() + role.slice(1);
}

function gameCatLabel(post: any) {
    if (post.categories?.length) {
        const catName = post.categories[0].name?.toLowerCase();
        if (catName?.includes('cs') || catName?.includes('counter')) return 'CS2';
        if (catName?.includes('valorant')) return 'VALORANT';
        if (catName?.includes('lol') || catName?.includes('league')) return 'LOL';
        if (catName?.includes('r6') || catName?.includes('rainbow')) return 'R6';
        if (catName?.includes('dota')) return 'DOTA2';
        return post.categories[0].name;
    }
    return 'ESPORTS';
}

function gameCatClass(post: any) {
    const label = gameCatLabel(post);
    if (label === 'CS2') return 'cat-cs2';
    if (label === 'VALORANT') return 'cat-val';
    if (label === 'LOL') return 'cat-lol';
    if (label === 'R6') return 'cat-r6';
    if (label === 'DOTA2') return 'cat-dota';
    return 'cat-default';
}

function formatMatchTime(m: any) {
    if (!m.scheduledAt && !m.beginAt) return 'TBD';
    const d = new Date(m.scheduledAt || m.beginAt);
    const now = new Date();
    const isToday = d.toDateString() === now.toDateString();
    const tomorrow = new Date(now);
    tomorrow.setDate(tomorrow.getDate() + 1);
    const isTomorrow = d.toDateString() === tomorrow.toDateString();
    const time = d.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' });
    if (isToday) return `Hoje ${time}`;
    if (isTomorrow) return `Amanha ${time}`;
    return d.toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit' }) + ` ${time}`;
}

const getAuthor = (post: any) => {
    if (post.author && typeof post.author === 'object') return post.author;
    if (!post.authors || !post.authors.length) return null;
    return post.authors.find((author: any) =>
        typeof author === 'object' && (author.id === post.author || author.user === post.author)
    );
};

async function fetchEsportsData() {
    const base = isSSR ? 'http://localhost:5000/esports' : '/api/esports';
    try {
        const [playersRes, faRes, resultsRes, upcomingRes, rankingsRes, valRankRes, lolRankRes] = await Promise.allSettled([
            fetch(`${base}/players?game=csgo&limit=50&status=active`).then(r => r.json()),
            fetch(`${base}/players/free-agents?limit=20`).then(r => r.json()),
            fetch(`${base}/matches/results?limit=5`).then(r => r.json()),
            fetch(`${base}/matches/upcoming?limit=4`).then(r => r.json()),
            fetch(`${base}/rankings?limit=8`).then(r => r.json()),
            fetch(`${base}/rankings/valorant?limit=8`).then(r => r.json()),
            fetch(`${base}/rankings/lol/gpr`).then(r => r.json()),
        ]);

        const unwrap = (d: any) => {
            const r = d?.result || d;
            return r?.data || (Array.isArray(r) ? r : []);
        };

        if (playersRes.status === 'fulfilled') {
            const all = unwrap(playersRes.value);
            const withImg = all.filter((p: any) => p.imageUrl);
            topPlayers.value = (withImg.length >= 5 ? withImg : all).slice(0, 5);
        }

        if (faRes.status === 'fulfilled') {
            const all = unwrap(faRes.value);
            const withImg = all.filter((p: any) => p.imageUrl);
            freeAgentsSpotlight.value = (withImg.length >= 4 ? withImg : all).slice(0, 4);
            recentTransfers.value = all.slice(0, 3);
        }
        if (resultsRes.status === 'fulfilled') {
            const all = unwrap(resultsRes.value);
            liveMatches.value = all.filter((m: any) => m.status === 'running').slice(0, 4);
            recentResults.value = all.filter((m: any) => m.status !== 'running').slice(0, 4);
        }
        if (upcomingRes.status === 'fulfilled')
            upcomingMatches.value = unwrap(upcomingRes.value).slice(0, 4);

        if (rankingsRes.status === 'fulfilled')
            teamRankingsCS2.value = unwrap(rankingsRes.value).slice(0, 8);

        if (valRankRes.status === 'fulfilled')
            teamRankingsVAL.value = unwrap(valRankRes.value).slice(0, 8);

        if (lolRankRes.status === 'fulfilled')
            teamRankingsLoL.value = unwrap(lolRankRes.value).slice(0, 8);
    } catch (e) {
        console.error('Failed to fetch esports data:', e);
    }
}

const loadPosts = async () => {
    try {
        loading.value = true;
        error.value = null;
        const response: any = await blogAPI.posts.getAll(0);
        if (response) {
            const raw = Array.isArray(response) ? response : (response.posts || []);
            const seen = new Set<string>();
            posts.value = raw.filter((p: any) => {
                const key = p.slug || p.id;
                if (seen.has(key)) return false;
                seen.add(key);
                return true;
            });
            const totalCount = Array.isArray(response) ? 0 : (response.count || 0);
            hasMorePosts.value = totalCount > 0
                ? posts.value.length < totalCount
                : posts.value.length >= 20;
        }
    } catch (err: any) {
        console.error('Failed to load posts:', err);
        error.value = err;
    } finally {
        loading.value = false;
    }
};

const loadMorePosts = async () => {
    if (loadingMore.value || !hasMorePosts.value) return;
    try {
        loadingMore.value = true;
        const currentOffset = posts.value.length;
        const response: any = await blogAPI.posts.getAll(currentOffset);
        const newPostsRaw = Array.isArray(response) ? response : (response?.posts || []);
        const totalCount = Array.isArray(response) ? 0 : (response?.count || 0);
        if (newPostsRaw.length > 0) {
            const newPosts = newPostsRaw.filter((newPost: any) =>
                !posts.value.some((existingPost: any) =>
                    existingPost.id === newPost.id || existingPost.slug === newPost.slug
                )
            );
            if (newPosts.length > 0) {
                posts.value = [...posts.value, ...newPosts];
                hasMorePosts.value = totalCount > 0
                    ? posts.value.length < totalCount
                    : newPosts.length >= 20;
            } else {
                hasMorePosts.value = false;
            }
        } else {
            hasMorePosts.value = false;
        }
    } catch (err: any) {
        console.error('Failed to load more posts:', err);
        hasMorePosts.value = false;
    } finally {
        loadingMore.value = false;
    }
};

async function loadAll() {
    error.value = null;
    await Promise.all([loadPosts(), fetchEsportsData()]);
}

provide('hydrated', hydrated);

onMounted(async () => {
    loading.value = false;
    hydrated.value = true;
    loadAdScripts();
    fetchEsportsData();
});
</script>

<style scoped>
/* ── Layout ── */
.home-grid { display: flex; gap: 24px; margin-top: 20px; }
.left-col { flex: 1; min-width: 0; display: flex; flex-direction: column; gap: 20px; }
.right-sidebar { width: 320px; flex-shrink: 0; display: flex; flex-direction: column; gap: 20px; }

/* ── Section blocks ── */
.section-block { }
.section-header { display: flex; align-items: center; justify-content: space-between; margin-bottom: 12px; gap: 8px; flex-wrap: wrap; }
.section-title { margin: 0; font-size: 14px; font-weight: 700; color: #fff; }
.see-all { font-size: 12px; color: #ffcc00; text-decoration: none; white-space: nowrap; }
.see-all:hover { color: #ffa500; }

/* ── Sponsor tag ── */
.sponsor-tag { display: flex; align-items: center; gap: 6px; }
.sponsor-label { font-size: 10px; color: #9ca3af; }
.sponsor-name { padding: 2px 8px; background: rgba(124,58,237,0.15); border-radius: 3px; font-size: 10px; font-weight: 600; color: #87ceeb; }

/* ── Ad slots ── */
.ad-slot-leaderboard {
    width: 728px; max-width: 100%; height: 90px;
    border: 1px dashed rgba(124,58,237,0.3); border-radius: 4px;
    display: flex; align-items: center; justify-content: center;
    color: #9ca3af; font-size: 11px; font-weight: 500;
}
.ad-slot-rectangle {
    width: 100%; height: 250px;
    border: 1px dashed rgba(124,58,237,0.3); border-radius: 6px;
    display: flex; align-items: center; justify-content: center;
    color: #9ca3af; font-size: 11px; font-weight: 500;
    background: rgba(124,58,237,0.06);
}
.sidebar-ad-slot { width: 100%; display: flex; justify-content: center; }

/* ── Live bar ── */
.live-bar {
    display: flex; align-items: center; gap: 16px;
    padding: 8px 16px; background: #0a0015;
    border-bottom: 1px solid rgba(124,58,237,0.15);
    border-radius: 6px; margin-bottom: 4px; overflow: hidden;
}
.live-label { font-size: 10px; font-weight: 700; color: #FF4654; text-transform: uppercase; letter-spacing: 1px; flex-shrink: 0; }
.live-scroll { display: flex; gap: 12px; overflow-x: auto; }
.live-scroll::-webkit-scrollbar { display: none; }
.live-match-chip {
    display: flex; align-items: center; gap: 6px;
    padding: 4px 10px; background: rgba(124,58,237,0.12);
    border-radius: 4px; flex-shrink: 0; text-decoration: none;
}
.live-match-chip:hover { background: rgba(124,58,237,0.2); }
.live-team { font-size: 11px; font-weight: 600; color: #fff; }
.live-score-win { font-size: 11px; color: #ffcc00; font-weight: 700; }
.live-score-lose { font-size: 11px; color: #FF4654; font-weight: 700; }
.live-vs { font-size: 10px; color: #9ca3af; }

/* ── Top players grid ── */
.top-players-grid { display: grid; grid-template-columns: repeat(5, minmax(0, 1fr)); gap: 8px; }
.player-card {
    background: rgba(124,58,237,0.15); border: 2px solid rgba(124,58,237,0.35);
    border-radius: 6px; box-shadow: 0 4px 16px rgba(124,58,237,0.2);
    padding: 16px 8px; text-align: center; text-decoration: none;
    transition: transform 0.15s, box-shadow 0.15s;
}
.player-card:hover { transform: translateY(-2px); box-shadow: 0 6px 20px rgba(124,58,237,0.3); }
.player-rank { font-size: 10px; font-weight: 700; margin-bottom: 8px; }
.rank-gold { color: #ffcc00; }
.rank-blue { color: #87ceeb; }
.player-avatar-wrap { width: 56px; height: 56px; border-radius: 50%; margin: 0 auto 8px; overflow: hidden; background: rgba(124,58,237,0.08); }
.player-avatar { width: 100%; height: 100%; object-fit: cover; }
.player-avatar-placeholder, .player-avatar-initials { width: 100%; height: 100%; background: #1a1a2e url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 80 80'%3E%3Ccircle cx='40' cy='28' r='14' fill='%23252545'/%3E%3Cellipse cx='40' cy='68' rx='22' ry='18' fill='%23252545'/%3E%3C/svg%3E") center/cover no-repeat; }
.player-nick { font-size: 13px; font-weight: 700; color: #fff; margin-bottom: 2px; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; display: flex; align-items: center; gap: 4px; }
.player-flag { width: 16px; height: 12px; border-radius: 1px; object-fit: cover; flex-shrink: 0; }
.player-team-name { font-size: 11px; color: #9ca3af; margin-bottom: 6px; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.player-rating { font-size: 11px; color: #87ceeb; }
.rating-val { color: #ffcc00; font-weight: 700; }

/* ── Results ── */
.results-list { display: flex; flex-direction: column; gap: 4px; }
.result-row {
    display: flex; align-items: center; justify-content: space-between;
    padding: 10px 14px; background: rgba(124,58,237,0.12);
    border-radius: 4px; text-decoration: none;
    transition: background 0.15s;
}
.result-row:hover { background: rgba(124,58,237,0.2); }
.result-team { display: flex; align-items: center; gap: 8px; width: 140px; }
.result-team-right { justify-content: flex-end; }
.result-team-logo { width: 20px; height: 20px; border-radius: 3px; background: rgba(255,255,255,0.08); padding: 1px; flex-shrink: 0; object-fit: contain; }
.result-team-logo-ph { width: 20px; height: 20px; border-radius: 3px; background: rgba(124,58,237,0.08); flex-shrink: 0; display: flex; align-items: center; justify-content: center; }
.result-initials { font-size: 7px; font-weight: 800; color: #64748b; }
.result-team-name { font-size: 12px; font-weight: 600; color: #fff; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.result-score { display: flex; align-items: center; gap: 6px; }
.score-win { font-size: 14px; font-weight: 800; color: #ffcc00; }
.score-lose { font-size: 14px; font-weight: 800; color: #FF4654; }
.score-dash { font-size: 10px; color: #9ca3af; }
.result-tournament { font-size: 10px; color: #9ca3af; width: 100px; text-align: right; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }

/* ── Free agents list ── */
.free-agents-list { display: flex; flex-direction: column; gap: 4px; }
.fa-row {
    display: flex; align-items: center; gap: 12px;
    padding: 10px 14px; background: rgba(124,58,237,0.12);
    border-radius: 4px; text-decoration: none;
    transition: background 0.15s;
}
.fa-row:hover { background: rgba(124,58,237,0.2); }
.fa-free { border-left: 3px solid #ffcc00; }
.fa-benched { border-left: 3px solid #F59E0B; }
.fa-avatar-wrap { width: 36px; height: 36px; border-radius: 50%; overflow: hidden; background: rgba(124,58,237,0.08); flex-shrink: 0; }
.fa-avatar { width: 100%; height: 100%; object-fit: cover; }
.fa-avatar-placeholder { width: 100%; height: 100%; background: rgba(124,58,237,0.08); }
.fa-avatar-initials { display: flex; align-items: center; justify-content: center; width: 100%; height: 100%; font-size: 11px; font-weight: 800; color: #64748b; }
.fa-avatar-silhouette { width: 100%; height: 100%; background: #1a1a2e url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 80 80'%3E%3Ccircle cx='40' cy='28' r='14' fill='%23252545'/%3E%3Cellipse cx='40' cy='68' rx='22' ry='18' fill='%23252545'/%3E%3C/svg%3E") center/cover no-repeat; }
.fa-info { flex: 1; min-width: 0; }
.fa-nick { font-size: 13px; font-weight: 600; color: #fff; display: flex; align-items: center; gap: 4px; }
.fa-role { font-size: 11px; color: #9ca3af; }
.fa-right { text-align: right; flex-shrink: 0; }
.fa-rating { font-size: 12px; color: #87ceeb; }
.fa-rating-val { font-weight: 700; color: #fff; }
.fa-status-badge { font-size: 10px; font-weight: 600; }
.badge-free { color: #ffcc00; }
.badge-benched { color: #F59E0B; }

/* ── News ── */
.news-list { display: flex; flex-direction: column; gap: 8px; }
.news-row {
    display: flex; gap: 12px; padding: 12px 14px;
    background: rgba(124,58,237,0.12); border-radius: 6px;
    text-decoration: none; transition: background 0.15s;
}
.news-row:hover { background: rgba(124,58,237,0.2); }
.news-cover { width: 120px; height: 72px; aspect-ratio: 120/72; border-radius: 4px; overflow: hidden; flex-shrink: 0; background: rgba(124,58,237,0.08); }
.news-cover :deep(img) { width: 100%; height: 100%; object-fit: cover; }
.news-info { flex: 1; min-width: 0; }
.news-cat { font-size: 10px; font-weight: 600; margin-bottom: 4px; }
.cat-cs2 { color: #87ceeb; }
.cat-val { color: #FF4654; }
.cat-lol { color: #C084FC; }
.cat-r6 { color: #F59E0B; }
.cat-dota { color: #EF4444; }
.cat-default { color: #ffcc00; }
.news-title { font-size: 14px; font-weight: 600; color: #fff; margin-bottom: 4px; line-height: 1.3; display: -webkit-box; -webkit-line-clamp: 2; -webkit-box-orient: vertical; overflow: hidden; }
.news-time { font-size: 11px; color: #9ca3af; }

/* ── News grid extra ── */
.news-grid-extra { display: grid; grid-template-columns: repeat(2, 1fr); gap: 12px; margin-top: 12px; }
.news-card-small { background: rgba(124,58,237,0.12); border-radius: 6px; overflow: hidden; text-decoration: none; transition: transform 0.15s; }
.news-card-small:hover { transform: translateY(-2px); }
.news-card-img { height: 140px; aspect-ratio: 400/200; overflow: hidden; background: rgba(124,58,237,0.08); }
.news-card-img :deep(img) { width: 100%; height: 100%; object-fit: cover; }
.news-card-body { padding: 10px 12px; }
.news-card-title { font-size: 13px; font-weight: 600; color: #fff; line-height: 1.3; display: -webkit-box; -webkit-line-clamp: 2; -webkit-box-orient: vertical; overflow: hidden; margin-bottom: 4px; }

/* ── Load more ── */
.load-more-btn {
    background: #ffcc00; color: #333; font-weight: 700; font-size: 14px;
    padding: 10px 32px; border-radius: 6px; border: none; cursor: pointer;
    transition: background 0.15s;
}
.load-more-btn:hover { background: #ffa500; }

/* ── Sidebar team ranking ── */
.sidebar-game-tabs { display: flex; gap: 4px; }
.sidebar-game-tab {
    padding: 2px 6px; font-size: 10px; font-weight: 600;
    background: rgba(124,58,237,0.08); color: #87ceeb;
    border-radius: 3px; border: none; cursor: pointer;
    transition: background 0.15s, color 0.15s;
}
.sidebar-game-active { background: #ffcc00; color: #333; }
.team-ranking-list { background: rgba(124,58,237,0.12); border-radius: 6px; overflow: hidden; }
.team-rank-row {
    display: flex; align-items: center; gap: 10px;
    padding: 8px 12px; border-bottom: 1px solid rgba(124,58,237,0.2);
    text-decoration: none; transition: background 0.15s;
}
.team-rank-row:last-child { border-bottom: none; }
.team-rank-row:hover { background: rgba(124,58,237,0.08); }
.team-rank-num { font-size: 11px; font-weight: 700; width: 20px; }
.team-rank-logo { width: 18px; height: 18px; border-radius: 3px; background: rgba(255,255,255,0.08); padding: 1px; object-fit: contain; }
.team-rank-logo-ph { width: 18px; height: 18px; border-radius: 3px; background: rgba(124,58,237,0.08); display: flex; align-items: center; justify-content: center; font-size: 7px; font-weight: 800; color: #64748b; flex-shrink: 0; }
.team-rank-name { font-size: 12px; font-weight: 600; color: #fff; flex: 1; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.team-rank-pts { font-size: 11px; color: #87ceeb; white-space: nowrap; }

/* ── Upcoming matches ── */
.upcoming-list { display: flex; flex-direction: column; gap: 4px; }
.upcoming-row {
    padding: 10px 12px; background: rgba(124,58,237,0.12);
    border-radius: 4px; text-decoration: none;
    transition: background 0.15s;
}
.upcoming-row:hover { background: rgba(124,58,237,0.2); }
.upcoming-meta { font-size: 10px; color: #9ca3af; margin-bottom: 6px; }
.upcoming-teams { display: flex; align-items: center; justify-content: space-between; }
.upcoming-team { display: flex; align-items: center; gap: 6px; }
.upcoming-team-right { justify-content: flex-end; }
.upcoming-team-logo { width: 16px; height: 16px; border-radius: 3px; background: rgba(255,255,255,0.08); padding: 1px; object-fit: contain; }
.upcoming-team-logo-ph { width: 16px; height: 16px; border-radius: 3px; background: rgba(124,58,237,0.08); display: flex; align-items: center; justify-content: center; flex-shrink: 0; }
.up-initials { font-size: 7px; font-weight: 800; color: #64748b; }
.upcoming-team-name { font-size: 12px; font-weight: 600; color: #fff; }
.upcoming-vs { font-size: 10px; color: #9ca3af; }

/* ── Transfers ── */
.transfers-list { display: flex; flex-direction: column; gap: 4px; }
.transfer-row {
    padding: 10px 12px; background: rgba(124,58,237,0.12);
    border-radius: 4px; display: flex; align-items: center; gap: 10px;
}
.transfer-avatar-wrap { width: 28px; height: 28px; border-radius: 50%; overflow: hidden; background: rgba(124,58,237,0.08); flex-shrink: 0; }
.transfer-avatar { width: 100%; height: 100%; object-fit: cover; }
.transfer-avatar-ph { width: 100%; height: 100%; background: rgba(124,58,237,0.08); }
.transfer-avatar-initials { display: flex; align-items: center; justify-content: center; width: 100%; height: 100%; font-size: 9px; font-weight: 800; color: #64748b; }
.transfer-avatar-silhouette { width: 100%; height: 100%; background: #1a1a2e url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 80 80'%3E%3Ccircle cx='40' cy='28' r='14' fill='%23252545'/%3E%3Cellipse cx='40' cy='68' rx='22' ry='18' fill='%23252545'/%3E%3C/svg%3E") center/cover no-repeat; }
.transfer-info { flex: 1; min-width: 0; }
.transfer-nick { font-size: 12px; font-weight: 600; color: #fff; }
.transfer-move { font-size: 10px; color: #9ca3af; }
.transfer-arrow { color: #87ceeb; }

/* ── Empty state ── */
.empty-state-sm { padding: 16px; text-align: center; font-size: 12px; color: #9ca3af; background: rgba(124,58,237,0.08); border-radius: 4px; }

/* ── Responsive ── */
@media (max-width: 900px) {
    .home-grid { flex-direction: column; }
    .right-sidebar { width: 100%; }
    .top-players-grid { grid-template-columns: repeat(3, 1fr); }
    .result-tournament { display: none; }
    .result-team { width: 110px; }
    .news-grid-extra { grid-template-columns: 1fr; }
}
@media (max-width: 640px) {
    .top-players-grid { grid-template-columns: repeat(2, 1fr); }
    .result-team { width: 90px; }
    .ad-slot-leaderboard { width: 100%; height: 60px; font-size: 9px; }
    .section-header { flex-direction: column; align-items: flex-start; gap: 4px; }
}
</style>
