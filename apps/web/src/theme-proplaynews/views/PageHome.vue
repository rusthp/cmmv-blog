<template>
    <div class="home-page w-full max-w-[1200px] mx-auto px-4">
        <div v-if="error" class="text-center py-16 bg-[#131923] border border-[#293241] rounded-lg">
            <h2 class="text-2xl font-bold mb-2 text-white">Erro ao carregar</h2>
            <p class="text-[#A2ADBA] mb-4">Não foi possível carregar os dados. Tente novamente.</p>
            <button @click="loadAll" class="px-6 py-2 bg-[#B9F34A] text-[#0B0E13] rounded-md font-bold hover:bg-[#a8e035] transition-colors">
                Tentar novamente
            </button>
        </div>

        <template v-else>
            <!-- AD: Leaderboard -->
            <div v-if="adStates.showHeaderAd && getAdHtml('header')" class="w-full flex justify-center py-3 mb-2">
                <div class="ad-container" v-html="getAdHtml('header')"></div>
            </div>

            <!-- GAME FILTER BAR -->
            <div class="game-filter-bar">
                <a v-for="g in gameFilters" :key="g.key"
                   :href="g.href"
                   :class="['game-pill', g.key === 'cs2' ? 'game-pill-active' : '']">
                    <span :class="['game-icon', `icon-${g.key}`]"></span>
                    {{ g.label }}
                </a>
            </div>

            <!-- HERO SECTION -->
            <section v-if="heroPosts.length > 0" class="hero-section">
                <a :href="`/post/${heroPosts[0].slug}`" class="hero-main">
                    <div class="hero-main-img">
                        <OptimizedImage
                            :src="heroPosts[0].featureImage"
                            :alt="heroPosts[0].title"
                            width="760"
                            height="420"
                            loading="eager"
                            icon-size="lg"
                        />
                        <div class="hero-main-overlay"></div>
                    </div>
                    <div class="hero-main-content">
                        <span class="hero-badge">DESTAQUE</span>
                        <h1 class="hero-main-title">{{ heroPosts[0].title }}</h1>
                        <div class="hero-main-meta">
                            <span :class="['hero-cat', gameCatClass(heroPosts[0])]">{{ gameCatLabel(heroPosts[0]) }}</span>
                            <span class="hero-sep">·</span>
                            <span>{{ formatDate(heroPosts[0].publishedAt) }}</span>
                            <span class="hero-sep">·</span>
                            <span>{{ estimateReadTime(heroPosts[0]) }} min de leitura</span>
                        </div>
                    </div>
                </a>
                <div v-if="sideHeroPosts.length > 0" class="hero-side">
                    <a v-for="post in sideHeroPosts" :key="post.id" :href="`/post/${post.slug}`" class="hero-side-card">
                        <div class="hero-side-img">
                            <OptimizedImage
                                :src="post.featureImage"
                                :alt="post.title"
                                width="380"
                                height="200"
                                loading="eager"
                                icon-size="md"
                            />
                            <div class="hero-side-overlay"></div>
                        </div>
                        <div class="hero-side-content">
                            <span :class="['hero-side-cat', gameCatClass(post)]">{{ gameCatLabel(post) }}</span>
                            <h2 class="hero-side-title">{{ post.title }}</h2>
                            <div class="hero-side-meta">
                                <span>{{ formatDate(post.publishedAt) }}</span>
                                <span class="hero-sep">·</span>
                                <span>{{ estimateReadTime(post) }} min de leitura</span>
                            </div>
                        </div>
                    </a>
                </div>
            </section>

            <!-- CENTRAL DE PARTIDAS -->
            <section v-if="hasAnyMatches" class="section-block">
                <div class="section-header-row">
                    <div class="section-header-left">
                        <span class="section-icon">⚡</span>
                        <h2 class="section-title">CENTRAL DE PARTIDAS</h2>
                    </div>
                    <div class="match-tabs">
                        <button :class="['match-tab', matchTab === 'live' ? 'match-tab-active' : '']"
                                @click="matchTab = 'live'">
                            <span v-if="liveMatches.length > 0" class="live-dot"></span>
                            AO VIVO
                        </button>
                        <button :class="['match-tab', matchTab === 'upcoming' ? 'match-tab-active' : '']"
                                @click="matchTab = 'upcoming'">PRÓXIMAS</button>
                        <button :class="['match-tab', matchTab === 'results' ? 'match-tab-active' : '']"
                                @click="matchTab = 'results'">RESULTADOS</button>
                    </div>
                    <a href="/partidas" class="see-all-link">Ver todas as partidas →</a>
                </div>

                <div class="match-cards-grid">
                    <a v-for="m in currentMatches" :key="m.id"
                       :href="`/partida/${m.id}`"
                       class="match-card">
                        <div class="match-card-header">
                            <span v-if="m.status === 'running'" class="match-live-badge">
                                <span class="live-dot-sm"></span> AO VIVO
                            </span>
                            <span v-else class="match-time">{{ formatMatchTime(m) }}</span>
                            <span class="match-game-badge">{{ matchGameLabel(m) }}</span>
                        </div>
                        <div class="match-card-teams">
                            <div class="match-team">
                                <img v-if="m.team1Logo" :src="m.team1Logo" :alt="m.team1Name" class="match-team-logo" loading="lazy" @error="m.team1Logo = ''">
                                <span v-else class="match-team-logo-ph">{{ (m.team1Name || '?').substring(0,2).toUpperCase() }}</span>
                                <span class="match-team-name">{{ m.team1Name || '?' }}</span>
                            </div>
                            <div class="match-score-block">
                                <template v-if="m.status === 'running' || m.status === 'finished'">
                                    <span :class="(m.team1Score ?? 0) >= (m.team2Score ?? 0) ? 'score-high' : 'score-low'">{{ m.team1Score ?? 0 }}</span>
                                    <span class="score-dash">-</span>
                                    <span :class="(m.team2Score ?? 0) >= (m.team1Score ?? 0) ? 'score-high' : 'score-low'">{{ m.team2Score ?? 0 }}</span>
                                </template>
                                <template v-else>
                                    <span class="score-vs">X</span>
                                </template>
                            </div>
                            <div class="match-team match-team-right">
                                <span class="match-team-name">{{ m.team2Name || '?' }}</span>
                                <img v-if="m.team2Logo" :src="m.team2Logo" :alt="m.team2Name" class="match-team-logo" loading="lazy" @error="m.team2Logo = ''">
                                <span v-else class="match-team-logo-ph">{{ (m.team2Name || '?').substring(0,2).toUpperCase() }}</span>
                            </div>
                        </div>
                        <div class="match-card-footer">
                            <span class="match-tournament">{{ m.tournamentName || m.league || '' }}</span>
                            <span v-if="m.numberOfGames" class="match-format">Bo{{ m.numberOfGames }}</span>
                        </div>
                    </a>
                </div>
                <div v-if="currentMatches.length === 0" class="empty-state-inline">
                    {{ matchTab === 'live' ? 'Nenhuma partida ao vivo' : matchTab === 'upcoming' ? 'Nenhuma partida agendada' : 'Nenhum resultado recente' }}
                </div>
            </section>

            <!-- ÚLTIMAS NOTÍCIAS -->
            <section v-if="newsPostsFiltered.length > 0" class="section-block">
                <div class="section-header-row">
                    <div class="section-header-left">
                        <span class="section-icon">📰</span>
                        <h2 class="section-title">ÚLTIMAS NOTÍCIAS</h2>
                    </div>
                    <a href="/noticias" class="see-all-link">Ver mais notícias →</a>
                </div>

                <div class="news-cards-grid">
                    <a v-for="post in newsPostsFiltered.slice(0, 3)" :key="post.id" :href="`/post/${post.slug}`" class="news-card">
                        <div class="news-card-img">
                            <OptimizedImage
                                :src="post.featureImage"
                                :alt="post.title"
                                width="400"
                                height="220"
                                loading="lazy"
                                icon-size="md"
                            />
                        </div>
                        <div class="news-card-body">
                            <span :class="['news-cat-badge', gameCatClass(post)]">{{ gameCatLabel(post) }}</span>
                            <h3 class="news-card-title">{{ post.title }}</h3>
                            <div class="news-card-meta">
                                <span>{{ formatDate(post.publishedAt) }}</span>
                                <span class="hero-sep">·</span>
                                <span>{{ estimateReadTime(post) }} min de leitura</span>
                            </div>
                        </div>
                    </a>
                </div>

                <!-- More news in list -->
                <div v-if="newsPostsFiltered.length > 3" class="news-list-extra">
                    <a v-for="post in newsPostsFiltered.slice(3, 7)" :key="post.id" :href="`/post/${post.slug}`" class="news-list-row">
                        <div class="news-list-cover">
                            <OptimizedImage
                                :src="post.featureImage"
                                :alt="post.title"
                                width="120"
                                height="72"
                                loading="lazy"
                                icon-size="sm"
                            />
                        </div>
                        <div class="news-list-info">
                            <span :class="['news-cat-badge news-cat-badge-sm', gameCatClass(post)]">{{ gameCatLabel(post) }}</span>
                            <h4 class="news-list-title">{{ post.title }}</h4>
                            <span class="news-list-time">{{ formatDate(post.publishedAt) }}</span>
                        </div>
                    </a>
                </div>

                <!-- Remaining posts grid -->
                <div v-if="remainingPosts.length > 0" class="news-cards-grid mt-4">
                    <a v-for="post in remainingPosts" :key="post.id" :href="`/post/${post.slug}`" class="news-card">
                        <div class="news-card-img">
                            <OptimizedImage
                                :src="post.featureImage"
                                :alt="post.title"
                                width="400"
                                height="220"
                                loading="lazy"
                                icon-size="md"
                            />
                        </div>
                        <div class="news-card-body">
                            <span :class="['news-cat-badge', gameCatClass(post)]">{{ gameCatLabel(post) }}</span>
                            <h3 class="news-card-title">{{ post.title }}</h3>
                            <div class="news-card-meta">
                                <span>{{ formatDate(post.publishedAt) }}</span>
                            </div>
                        </div>
                    </a>
                </div>

                <div v-if="hasMorePosts && !loadingMore" class="mt-6 flex justify-center">
                    <button @click="loadMorePosts" class="load-more-btn">Ver Mais Notícias</button>
                </div>
                <div v-if="loadingMore" class="mt-6 flex justify-center items-center py-4">
                    <div class="animate-spin rounded-full h-6 w-6 border-t-2 border-b-2 border-[#B9F34A]"></div>
                    <span class="ml-3 text-[#A2ADBA] text-sm">Carregando...</span>
                </div>
            </section>

            <!-- JOGADORES EM DESTAQUE -->
            <section v-if="topPlayers.length > 0" class="section-block">
                <div class="section-header-row">
                    <div class="section-header-left">
                        <span class="section-icon">🎮</span>
                        <h2 class="section-title">JOGADORES EM DESTAQUE</h2>
                    </div>
                    <a href="/jogadores" class="see-all-link">Ver todos →</a>
                </div>

                <div class="players-grid">
                    <a v-for="(p, idx) in topPlayers.slice(0, 4)" :key="p.slug || idx"
                       :href="`/jogador/${p.slug}`"
                       class="player-card-new">
                        <div class="player-card-avatar">
                            <img v-if="p.imageUrl" :src="p.imageUrl" :alt="p.nickname" class="player-avatar" loading="lazy" @error="p.imageUrl = ''">
                            <div v-else class="player-avatar-fallback"></div>
                        </div>
                        <div class="player-card-info">
                            <div class="player-nick-row">
                                <img v-if="p.nationality" :src="`https://flagcdn.com/16x12/${p.nationality.toLowerCase()}.png`" :alt="p.nationality" class="player-flag" />
                                <span class="player-nick">{{ p.nickname }}</span>
                            </div>
                            <div class="player-team-row">
                                <img v-if="p.currentTeamLogo" :src="p.currentTeamLogo" :alt="p.currentTeamName" class="player-team-icon" loading="lazy" @error="p.currentTeamLogo = ''">
                                <span class="player-team-name">{{ p.currentTeamName || 'Free Agent' }}</span>
                            </div>
                            <div v-if="displayRole(p.game, p.role)" class="player-role-badge">
                                {{ displayRole(p.game, p.role) }}
                            </div>
                        </div>
                    </a>
                </div>
            </section>

            <!-- EXPLORE POR JOGO -->
            <section class="section-block">
                <div class="section-header-row">
                    <div class="section-header-left">
                        <span class="section-icon">🕹️</span>
                        <h2 class="section-title">EXPLORE POR JOGO</h2>
                    </div>
                </div>
                <div class="explore-games-grid">
                    <a v-for="g in exploreGames" :key="g.key" :href="g.href" :class="['explore-game-card', `explore-${g.key}`]">
                        <span class="explore-game-name">{{ g.label }}</span>
                    </a>
                    <a href="/ranking" class="explore-game-card explore-rankings">
                        <span class="explore-rankings-icon">📊</span>
                        <span class="explore-game-name">Acompanhe rankings, estatísticas e muito mais!</span>
                        <span class="explore-rankings-cta">Ver rankings →</span>
                    </a>
                </div>
            </section>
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
const matchTab = ref('live');
const teamRankingsCS2 = ref<any[]>([]);
const teamRankingsVAL = ref<any[]>([]);
const teamRankingsLoL = ref<any[]>([]);

const adPluginSettings = computed(() => settings.value || {});
const {
    adSettings, getAdHtml,
    loadAdScripts, loadSidebarLeftAd
} = useAds(adPluginSettings.value, 'home');

const adStates = computed(() => ({
    showHeaderAd: adSettings.value.enableAds && adSettings.value.homePageHeader,
}));

// Game filter bar
const gameFilters = [
    { key: 'cs2', label: 'CS2', href: '/category/cs2' },
    { key: 'val', label: 'VALORANT', href: '/category/valorant' },
    { key: 'dota', label: 'DOTA 2', href: '/category/dota-2' },
    { key: 'r6', label: 'R6', href: '/category/rainbow-six' },
    { key: 'lol', label: 'LOL', href: '/category/league-of-legends' },
];

const exploreGames = [
    { key: 'cs2', label: 'CS2', href: '/category/cs2' },
    { key: 'val', label: 'VALORANT', href: '/category/valorant' },
    { key: 'dota', label: 'DOTA 2', href: '/category/dota-2' },
    { key: 'r6', label: 'R6', href: '/category/rainbow-six' },
    { key: 'lol', label: 'LOL', href: '/category/league-of-legends' },
];

// Computed
const heroPosts = computed(() => posts.value.slice(0, 1));
const sideHeroPosts = computed(() => posts.value.slice(1, 3));
const newsPostsFiltered = computed(() => posts.value.slice(3, 10));
const remainingPosts = computed(() => posts.value.slice(10));

const hasAnyMatches = computed(() =>
    liveMatches.value.length > 0 || upcomingMatches.value.length > 0 || recentResults.value.length > 0
);

const currentMatches = computed(() => {
    if (matchTab.value === 'live') return liveMatches.value.slice(0, 3);
    if (matchTab.value === 'upcoming') return upcomingMatches.value.slice(0, 3);
    return recentResults.value.slice(0, 3);
});

const headData = ref({
    title: settings.value.title,
    meta: [
        { name: 'description', content: settings.value.description },
        { name: 'keywords', content: settings.value.keywords },
        { property: 'og:type', content: 'website' },
        { property: 'og:title', content: settings.value.title },
        { property: 'og:description', content: settings.value.description },
        { property: 'og:image', content: settings.value.image || settings.value.logo },
        { property: 'og:image:width', content: '1200' },
        { property: 'og:image:height', content: '675' },
        { property: 'og:image:type', content: 'image/webp' },
        { property: 'og:image:alt', content: settings.value.title },
        { property: 'og:image:secure_url', content: settings.value.image || settings.value.logo }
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
        if (catName?.includes('dota')) return 'DOTA 2';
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
    if (label === 'DOTA 2') return 'cat-dota';
    return 'cat-default';
}

function matchGameLabel(m: any) {
    const map: Record<string, string> = { csgo: 'CS2', cs2: 'CS2', dota2: 'DOTA 2', valorant: 'VALORANT', r6siege: 'R6', lol: 'LOL' };
    return map[m.game] || m.game?.toUpperCase() || '';
}

function estimateReadTime(post: any) {
    if (!post.content && !post.excerpt) return 3;
    const text = post.content || post.excerpt || '';
    const words = text.split(/\s+/).length;
    return Math.max(2, Math.ceil(words / 200));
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
    if (isTomorrow) return `Amanhã ${time}`;
    return d.toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit' }) + ` ${time}`;
}

async function fetchEsportsData() {
    const base = isSSR ? 'http://localhost:5000/esports' : '/api/esports';
    try {
        const [playersRes, faRes, resultsRes, upcomingRes] = await Promise.allSettled([
            fetch(`${base}/players?game=csgo&limit=50&status=active`).then(r => r.json()),
            fetch(`${base}/players/free-agents?limit=20`).then(r => r.json()),
            fetch(`${base}/matches/results?limit=5`).then(r => r.json()),
            fetch(`${base}/matches/upcoming?limit=4`).then(r => r.json()),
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
            freeAgentsSpotlight.value = all.slice(0, 4);
            recentTransfers.value = all.slice(0, 3);
        }
        if (resultsRes.status === 'fulfilled') {
            const all = unwrap(resultsRes.value);
            liveMatches.value = all.filter((m: any) => m.status === 'running').slice(0, 4);
            recentResults.value = all.filter((m: any) => m.status !== 'running').slice(0, 4);
        }
        if (upcomingRes.status === 'fulfilled')
            upcomingMatches.value = unwrap(upcomingRes.value).slice(0, 4);

        if (liveMatches.value.length > 0) matchTab.value = 'live';
        else if (upcomingMatches.value.length > 0) matchTab.value = 'upcoming';
        else matchTab.value = 'results';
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
/* ── Design Tokens ── */
:root {
    --home-bg: #0B0E13;
    --home-surface: #131923;
    --home-elevated: #192230;
    --home-border: #293241;
    --home-text: #F2F5F8;
    --home-muted: #A2ADBA;
    --home-accent: #B9F34A;
    --home-gold: #ffcc00;
}

/* ── Game Filter Bar ── */
.game-filter-bar {
    display: flex;
    align-items: center;
    gap: 8px;
    padding: 12px 0;
    overflow-x: auto;
}
.game-filter-bar::-webkit-scrollbar { display: none; }
.game-pill {
    display: flex;
    align-items: center;
    gap: 6px;
    padding: 8px 20px;
    border-radius: 20px;
    font-size: 13px;
    font-weight: 600;
    color: #A2ADBA;
    background: #192230;
    border: 1px solid #293241;
    text-decoration: none;
    white-space: nowrap;
    transition: all 0.2s;
}
.game-pill:hover { color: #F2F5F8; border-color: #3d4f63; }
.game-pill-active {
    background: #F2F5F8;
    color: #0B0E13;
    border-color: #F2F5F8;
}

/* ── Hero Section ── */
.hero-section {
    display: grid;
    grid-template-columns: 1.6fr 1fr;
    gap: 16px;
    margin-bottom: 32px;
}
.hero-main {
    position: relative;
    border-radius: 12px;
    overflow: hidden;
    text-decoration: none;
    display: block;
    min-height: 400px;
}
.hero-main-img { width: 100%; height: 100%; position: absolute; top: 0; left: 0; }
.hero-main-img :deep(img) { width: 100%; height: 100%; object-fit: cover; }
.hero-main-overlay {
    position: absolute; top: 0; left: 0; right: 0; bottom: 0;
    background: linear-gradient(to top, rgba(11,14,19,0.95) 0%, rgba(11,14,19,0.4) 50%, transparent 100%);
}
.hero-main-content {
    position: absolute; bottom: 0; left: 0; right: 0;
    padding: 32px;
    z-index: 1;
}
.hero-badge {
    display: inline-flex;
    align-items: center;
    gap: 4px;
    padding: 4px 12px;
    background: #B9F34A;
    color: #0B0E13;
    font-size: 11px;
    font-weight: 800;
    border-radius: 4px;
    margin-bottom: 12px;
    letter-spacing: 0.5px;
}
.hero-main-title {
    font-size: 28px;
    font-weight: 800;
    color: #fff;
    line-height: 1.2;
    margin: 0 0 12px;
    text-shadow: 0 2px 8px rgba(0,0,0,0.5);
}
.hero-main-meta {
    display: flex;
    align-items: center;
    gap: 8px;
    font-size: 13px;
    color: #A2ADBA;
}
.hero-sep { color: #4a5568; }
.hero-cat { font-weight: 600; }

.hero-side {
    display: flex;
    flex-direction: column;
    gap: 16px;
}
.hero-side-card {
    position: relative;
    border-radius: 12px;
    overflow: hidden;
    text-decoration: none;
    display: block;
    flex: 1;
    min-height: 190px;
}
.hero-side-img { width: 100%; height: 100%; position: absolute; top: 0; left: 0; }
.hero-side-img :deep(img) { width: 100%; height: 100%; object-fit: cover; }
.hero-side-overlay {
    position: absolute; top: 0; left: 0; right: 0; bottom: 0;
    background: linear-gradient(to top, rgba(11,14,19,0.95) 0%, rgba(11,14,19,0.3) 60%, transparent 100%);
}
.hero-side-content {
    position: absolute; bottom: 0; left: 0; right: 0;
    padding: 20px;
    z-index: 1;
}
.hero-side-cat {
    font-size: 11px;
    font-weight: 700;
    margin-bottom: 6px;
    display: block;
}
.hero-side-title {
    font-size: 16px;
    font-weight: 700;
    color: #fff;
    line-height: 1.3;
    margin: 0 0 8px;
    display: -webkit-box;
    -webkit-line-clamp: 2;
    -webkit-box-orient: vertical;
    overflow: hidden;
}
.hero-side-meta {
    font-size: 12px;
    color: #A2ADBA;
    display: flex;
    align-items: center;
    gap: 6px;
}

/* ── Category colors ── */
.cat-cs2 { color: #5DADE2; }
.cat-val { color: #FF4654; }
.cat-lol { color: #C084FC; }
.cat-r6 { color: #F59E0B; }
.cat-dota { color: #EF4444; }
.cat-default { color: #B9F34A; }

/* ── Section blocks ── */
.section-block { margin-bottom: 32px; }
.section-header-row {
    display: flex;
    align-items: center;
    justify-content: space-between;
    margin-bottom: 16px;
    gap: 12px;
    flex-wrap: wrap;
}
.section-header-left {
    display: flex;
    align-items: center;
    gap: 8px;
}
.section-icon { font-size: 16px; }
.section-title {
    margin: 0;
    font-size: 14px;
    font-weight: 800;
    color: #F2F5F8;
    letter-spacing: 0.5px;
}
.see-all-link {
    font-size: 13px;
    color: #B9F34A;
    text-decoration: none;
    white-space: nowrap;
    font-weight: 500;
}
.see-all-link:hover { color: #d4ff7a; }

/* ── Match Center ── */
.match-tabs {
    display: flex;
    gap: 4px;
    background: #131923;
    border-radius: 8px;
    padding: 3px;
}
.match-tab {
    display: flex;
    align-items: center;
    gap: 6px;
    padding: 6px 16px;
    font-size: 12px;
    font-weight: 600;
    color: #A2ADBA;
    background: transparent;
    border: none;
    border-radius: 6px;
    cursor: pointer;
    transition: all 0.2s;
    white-space: nowrap;
}
.match-tab:hover { color: #F2F5F8; }
.match-tab-active {
    background: #B9F34A;
    color: #0B0E13;
}
.live-dot {
    width: 8px;
    height: 8px;
    border-radius: 50%;
    background: #22C55E;
    animation: pulse-dot 1.5s infinite;
}
@keyframes pulse-dot {
    0%, 100% { opacity: 1; }
    50% { opacity: 0.4; }
}

.match-cards-grid {
    display: grid;
    grid-template-columns: repeat(3, 1fr);
    gap: 12px;
}
.match-card {
    background: #131923;
    border: 1px solid #293241;
    border-radius: 10px;
    padding: 16px;
    text-decoration: none;
    transition: all 0.2s;
}
.match-card:hover {
    border-color: #3d4f63;
    transform: translateY(-2px);
    box-shadow: 0 4px 16px rgba(0,0,0,0.3);
}
.match-card-header {
    display: flex;
    align-items: center;
    justify-content: space-between;
    margin-bottom: 14px;
}
.match-live-badge {
    display: flex;
    align-items: center;
    gap: 4px;
    font-size: 11px;
    font-weight: 700;
    color: #22C55E;
}
.live-dot-sm {
    width: 6px; height: 6px;
    border-radius: 50%;
    background: #22C55E;
    animation: pulse-dot 1.5s infinite;
}
.match-time { font-size: 12px; color: #A2ADBA; }
.match-game-badge {
    font-size: 10px;
    font-weight: 700;
    color: #A2ADBA;
    padding: 2px 8px;
    background: #192230;
    border-radius: 4px;
}

.match-card-teams {
    display: flex;
    align-items: center;
    justify-content: space-between;
    margin-bottom: 14px;
}
.match-team {
    display: flex;
    align-items: center;
    gap: 8px;
    flex: 1;
}
.match-team-right { justify-content: flex-end; }
.match-team-logo {
    width: 32px; height: 32px;
    border-radius: 4px;
    object-fit: contain;
    background: rgba(255,255,255,0.05);
    padding: 2px;
}
.match-team-logo-ph {
    width: 32px; height: 32px;
    border-radius: 4px;
    background: #192230;
    display: flex;
    align-items: center;
    justify-content: center;
    font-size: 10px;
    font-weight: 800;
    color: #4a5568;
    flex-shrink: 0;
}
.match-team-name {
    font-size: 14px;
    font-weight: 600;
    color: #F2F5F8;
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
}
.match-score-block {
    display: flex;
    align-items: center;
    gap: 8px;
    padding: 0 16px;
}
.score-high { font-size: 24px; font-weight: 800; color: #F2F5F8; }
.score-low { font-size: 24px; font-weight: 800; color: #4a5568; }
.score-dash { font-size: 16px; color: #4a5568; }
.score-vs { font-size: 16px; font-weight: 700; color: #4a5568; }

.match-card-footer {
    display: flex;
    align-items: center;
    justify-content: space-between;
    padding-top: 12px;
    border-top: 1px solid #293241;
}
.match-tournament {
    font-size: 11px;
    color: #A2ADBA;
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
}
.match-format {
    font-size: 11px;
    font-weight: 600;
    color: #A2ADBA;
    padding: 2px 6px;
    background: #192230;
    border-radius: 3px;
    flex-shrink: 0;
}

.empty-state-inline {
    text-align: center;
    padding: 24px;
    color: #4a5568;
    font-size: 13px;
}

/* ── News Cards ── */
.news-cards-grid {
    display: grid;
    grid-template-columns: repeat(3, 1fr);
    gap: 16px;
}
.news-card {
    background: #131923;
    border: 1px solid #293241;
    border-radius: 10px;
    overflow: hidden;
    text-decoration: none;
    transition: all 0.2s;
}
.news-card:hover {
    border-color: #3d4f63;
    transform: translateY(-2px);
    box-shadow: 0 4px 16px rgba(0,0,0,0.3);
}
.news-card-img {
    height: 180px;
    overflow: hidden;
    background: #192230;
}
.news-card-img :deep(img) { width: 100%; height: 100%; object-fit: cover; }
.news-card-body { padding: 16px; }
.news-cat-badge {
    font-size: 11px;
    font-weight: 700;
    display: inline-block;
    margin-bottom: 6px;
}
.news-cat-badge-sm { font-size: 10px; }
.news-card-title {
    font-size: 15px;
    font-weight: 700;
    color: #F2F5F8;
    line-height: 1.3;
    margin: 0 0 8px;
    display: -webkit-box;
    -webkit-line-clamp: 2;
    -webkit-box-orient: vertical;
    overflow: hidden;
}
.news-card-meta {
    font-size: 12px;
    color: #A2ADBA;
    display: flex;
    align-items: center;
    gap: 6px;
}

/* ── News List (extra items) ── */
.news-list-extra {
    display: flex;
    flex-direction: column;
    gap: 8px;
    margin-top: 16px;
}
.news-list-row {
    display: flex;
    gap: 14px;
    padding: 12px 16px;
    background: #131923;
    border: 1px solid #293241;
    border-radius: 8px;
    text-decoration: none;
    transition: all 0.15s;
}
.news-list-row:hover { border-color: #3d4f63; background: #192230; }
.news-list-cover {
    width: 120px;
    height: 72px;
    border-radius: 6px;
    overflow: hidden;
    flex-shrink: 0;
    background: #192230;
}
.news-list-cover :deep(img) { width: 100%; height: 100%; object-fit: cover; }
.news-list-info { flex: 1; min-width: 0; }
.news-list-title {
    font-size: 14px;
    font-weight: 600;
    color: #F2F5F8;
    margin: 4px 0;
    display: -webkit-box;
    -webkit-line-clamp: 2;
    -webkit-box-orient: vertical;
    overflow: hidden;
    line-height: 1.3;
}
.news-list-time { font-size: 12px; color: #A2ADBA; }

/* ── Load More ── */
.load-more-btn {
    background: #B9F34A;
    color: #0B0E13;
    font-weight: 700;
    font-size: 14px;
    padding: 12px 32px;
    border-radius: 8px;
    border: none;
    cursor: pointer;
    transition: all 0.2s;
}
.load-more-btn:hover { background: #d4ff7a; transform: translateY(-1px); }

/* ── Players Grid ── */
.players-grid {
    display: grid;
    grid-template-columns: repeat(4, 1fr);
    gap: 16px;
}
.player-card-new {
    background: #131923;
    border: 1px solid #293241;
    border-radius: 10px;
    padding: 20px 16px;
    text-align: center;
    text-decoration: none;
    transition: all 0.2s;
}
.player-card-new:hover {
    border-color: #3d4f63;
    transform: translateY(-2px);
    box-shadow: 0 4px 16px rgba(0,0,0,0.3);
}
.player-card-avatar {
    width: 72px;
    height: 72px;
    border-radius: 50%;
    margin: 0 auto 12px;
    overflow: hidden;
    background: #192230;
    border: 2px solid #293241;
}
.player-avatar { width: 100%; height: 100%; object-fit: cover; }
.player-avatar-fallback {
    width: 100%; height: 100%;
    background: #192230 url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 80 80'%3E%3Ccircle cx='40' cy='28' r='14' fill='%23293241'/%3E%3Cellipse cx='40' cy='68' rx='22' ry='18' fill='%23293241'/%3E%3C/svg%3E") center/cover no-repeat;
}
.player-nick-row {
    display: flex;
    align-items: center;
    justify-content: center;
    gap: 6px;
    margin-bottom: 4px;
}
.player-flag { width: 16px; height: 12px; border-radius: 1px; object-fit: cover; }
.player-nick { font-size: 15px; font-weight: 700; color: #F2F5F8; }
.player-team-row {
    display: flex;
    align-items: center;
    justify-content: center;
    gap: 6px;
    margin-bottom: 8px;
}
.player-team-icon { width: 16px; height: 16px; object-fit: contain; border-radius: 2px; }
.player-team-name { font-size: 12px; color: #A2ADBA; }
.player-role-badge {
    display: inline-block;
    padding: 3px 10px;
    background: rgba(185,243,74,0.12);
    color: #B9F34A;
    font-size: 11px;
    font-weight: 600;
    border-radius: 4px;
}

/* ── Explore Games ── */
.explore-games-grid {
    display: grid;
    grid-template-columns: repeat(6, 1fr);
    gap: 12px;
}
.explore-game-card {
    display: flex;
    flex-direction: column;
    align-items: center;
    justify-content: center;
    padding: 20px 12px;
    border-radius: 10px;
    text-decoration: none;
    transition: all 0.2s;
    min-height: 80px;
    border: 1px solid #293241;
}
.explore-game-card:hover { transform: translateY(-2px); }
.explore-game-name { font-size: 14px; font-weight: 700; color: #F2F5F8; }
.explore-cs2 { background: linear-gradient(135deg, #1a2a3a, #0d1a2a); }
.explore-val { background: linear-gradient(135deg, #2a1520, #1a0d15); }
.explore-dota { background: linear-gradient(135deg, #2a1515, #1a0d0d); }
.explore-r6 { background: linear-gradient(135deg, #2a2215, #1a150d); }
.explore-lol { background: linear-gradient(135deg, #201a2a, #150d1a); }
.explore-rankings {
    grid-column: span 1;
    background: #131923;
    gap: 6px;
    text-align: center;
}
.explore-rankings-icon { font-size: 20px; }
.explore-rankings .explore-game-name { font-size: 11px; color: #A2ADBA; font-weight: 500; }
.explore-rankings-cta {
    font-size: 12px;
    font-weight: 700;
    color: #B9F34A;
    padding: 4px 12px;
    border: 1px solid #B9F34A;
    border-radius: 6px;
    margin-top: 4px;
}

/* ── Responsive ── */
@media (max-width: 1024px) {
    .hero-section { grid-template-columns: 1fr; }
    .hero-main { min-height: 300px; }
    .hero-side { flex-direction: row; }
    .hero-side-card { min-height: 160px; }
    .match-cards-grid { grid-template-columns: repeat(2, 1fr); }
    .explore-games-grid { grid-template-columns: repeat(3, 1fr); }
}
@media (max-width: 768px) {
    .hero-side { flex-direction: column; }
    .hero-main-title { font-size: 22px; }
    .hero-main-content { padding: 20px; }
    .match-cards-grid { grid-template-columns: 1fr; }
    .news-cards-grid { grid-template-columns: repeat(2, 1fr); }
    .players-grid { grid-template-columns: repeat(2, 1fr); }
    .explore-games-grid { grid-template-columns: repeat(2, 1fr); }
    .section-header-row { flex-direction: column; align-items: flex-start; gap: 8px; }
}
@media (max-width: 480px) {
    .news-cards-grid { grid-template-columns: 1fr; }
    .hero-main { min-height: 250px; }
    .hero-main-title { font-size: 18px; }
    .match-team-name { font-size: 12px; }
    .score-high, .score-low { font-size: 20px; }
}
</style>
