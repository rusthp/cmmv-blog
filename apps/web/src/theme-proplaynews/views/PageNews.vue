<template>
    <div class="news-page w-full max-w-[1200px] mx-auto px-4">
        <!-- AD: Leaderboard -->
        <div class="w-full flex justify-center py-3 mb-2">
            <div class="ad-slot-leaderboard">PATROCINIO -- Leaderboard 728x90</div>
        </div>

        <h1 class="news-page-title">Noticias</h1>

        <!-- Category Filters -->
        <div class="cat-filters">
            <button
                v-for="f in filters"
                :key="f.key"
                class="cat-btn"
                :class="{ active: activeFilter === f.key }"
                @click="setFilter(f.key)"
            >{{ f.label }}</button>
        </div>

        <!-- CONTENT: 2 columns -->
        <div class="news-grid">
            <!-- MAIN -->
            <div class="news-main">
                <!-- FEATURED -->
                <a v-if="featuredPost" :href="`/post/${featuredPost.slug}`" class="featured-card">
                    <div class="featured-img-wrap">
                        <img v-if="featuredPost.featureImage" :src="featuredPost.featureImage" :alt="featuredPost.title" class="featured-img" loading="eager" @error="featuredPost.featureImage = ''">
                        <div v-else class="featured-img-ph"></div>
                    </div>
                    <div class="featured-body">
                        <div class="featured-meta">
                            <span class="cat-badge" :class="gameCatClass(featuredPost)">{{ gameCatLabel(featuredPost) }}</span>
                            <span class="time-ago">{{ timeAgo(featuredPost.publishedAt) }}</span>
                        </div>
                        <h2 class="featured-title">{{ featuredPost.title }}</h2>
                        <p v-if="featuredPost.excerpt" class="featured-excerpt">{{ featuredPost.excerpt }}</p>
                        <p v-else-if="featuredPost.content" class="featured-excerpt">{{ stripHtml(featuredPost.content).substring(0, 200) }}</p>
                    </div>
                </a>

                <!-- NEWS LIST -->
                <div class="news-list">
                    <a v-for="post in listPosts" :key="post.id" :href="`/post/${post.slug}`" class="news-row">
                        <div class="news-row-img-wrap">
                            <img v-if="post.featureImage" :src="post.featureImage" :alt="post.title" class="news-row-img" loading="lazy" @error="post.featureImage = ''">
                            <div v-else class="news-row-img-ph"></div>
                        </div>
                        <div class="news-row-body">
                            <div class="news-row-meta">
                                <span class="cat-badge sm" :class="gameCatClass(post)">{{ gameCatLabel(post) }}</span>
                                <span v-if="isTransfer(post)" class="cat-badge sm cat-transfer">TRANSFERENCIA</span>
                                <span class="time-ago">{{ timeAgo(post.publishedAt) }}</span>
                            </div>
                            <h3 class="news-row-title">{{ post.title }}</h3>
                            <p v-if="post.excerpt" class="news-row-excerpt">{{ post.excerpt.substring(0, 160) }}</p>
                            <div class="news-row-source" v-if="post.sourceFeedRaw">
                                <span>Fonte: {{ feedSourceName(post.sourceFeedRaw) }}</span>
                            </div>
                        </div>
                    </a>
                </div>

                <!-- AD: Native inline -->
                <div v-if="listPosts.length > 3" class="native-ad-slot">
                    <div class="native-ad-label">Patrocinado</div>
                    <div class="native-ad-box">PATROCINIO -- Nativo inline</div>
                </div>

                <!-- Loading -->
                <div v-if="loadingMore" class="flex justify-center py-6">
                    <div class="animate-spin rounded-full h-8 w-8 border-t-2 border-b-2 border-purple-600"></div>
                </div>

                <!-- No more -->
                <div v-if="!hasMore && filteredPosts.length > 0" class="text-center py-4 text-sm" style="color:#64748b">
                    Todas as noticias carregadas
                </div>

                <!-- Empty -->
                <div v-if="!loading && filteredPosts.length === 0" class="text-center py-16">
                    <h2 class="text-xl font-bold text-white mb-2">Nenhuma noticia encontrada</h2>
                    <p style="color:#9ca3af">Nao ha noticias nesta categoria ainda.</p>
                </div>

                <!-- Observer target -->
                <div ref="observerTarget" class="h-4 w-full"></div>
            </div>

            <!-- SIDEBAR -->
            <aside class="news-sidebar">
                <!-- AD: Sidebar 300x250 -->
                <div class="sidebar-ad">
                    <div class="sidebar-ad-box">PATROCINIO -- Sidebar 300x250</div>
                </div>

                <!-- TRENDING -->
                <section class="sidebar-section">
                    <h2 class="sidebar-title">Em Alta</h2>
                    <div class="trending-list">
                        <a v-for="(t, idx) in trendingTopics" :key="idx" :href="`/post/${t.slug}`" class="trending-item">
                            <span class="trending-num">{{ idx + 1 }}</span>
                            <div>
                                <div class="trending-name">{{ t.title }}</div>
                                <div class="trending-meta">{{ t.cat }} · {{ t.views }} views</div>
                            </div>
                        </a>
                    </div>
                </section>

                <!-- LIVE MATCHES -->
                <section v-if="liveMatches.length > 0" class="sidebar-section">
                    <h2 class="sidebar-title">Ao Vivo Agora</h2>
                    <div class="live-list">
                        <a v-for="m in liveMatches" :key="m.id" href="/partidas" class="live-item">
                            <div class="live-dot-wrap">
                                <span class="live-dot"></span>
                                <span class="live-team-name">{{ m.team1Name || '?' }}</span>
                            </div>
                            <span class="live-score">{{ m.team1Score ?? 0 }} - {{ m.team2Score ?? 0 }}</span>
                            <span class="live-team-name">{{ m.team2Name || '?' }}</span>
                        </a>
                    </div>
                </section>

                <!-- RECENT TRANSFERS -->
                <section class="sidebar-section">
                    <h2 class="sidebar-title">Ultimas Transferencias</h2>
                    <div class="transfers-list">
                        <a v-for="fa in recentTransfers" :key="fa.slug" :href="`/jogador/${fa.slug}`" class="transfer-item">
                            <div class="transfer-av-wrap">
                                <img v-if="fa.imageUrl" :src="fa.imageUrl" :alt="fa.nickname" class="transfer-av" loading="lazy" @error="fa.imageUrl = ''">
                                <div v-else class="transfer-av-sil"></div>
                            </div>
                            <div class="transfer-info">
                                <div class="transfer-nick">{{ fa.nickname }}</div>
                                <div class="transfer-move">{{ fa.currentTeamName || 'Free Agent' }}</div>
                            </div>
                            <span class="cat-badge sm" :class="'cat-' + gameKey(fa.game)">{{ gameLabel(fa.game) }}</span>
                        </a>
                    </div>
                </section>
            </aside>
        </div>
    </div>
</template>

<script setup lang="ts">
//@ts-nocheck
import { ref, computed, onMounted, onUnmounted } from 'vue';
import { useHead } from '@unhead/vue';
import { vue3 } from '@cmmv/blog/client';
import { useSettingsStore } from '../../store/settings';
import { usePostsStore } from '../../store/posts';
import { useCategoriesStore } from '../../store/categories';
import { formatDate, stripHtml } from '../../composables/useUtils';

const settingsStore = useSettingsStore();
const postsStore = usePostsStore();
const categoriesStore = useCategoriesStore();
const blogAPI = vue3.useBlog();
const isSSR = import.meta.env.SSR;

const settings = computed(() => {
    const raw = settingsStore.getSettings || {};
    const s: Record<string, any> = {};
    Object.keys(raw).forEach(k => {
        if (k.startsWith('blog.')) s[k.replace('blog.', '')] = raw[k];
    });
    return s;
});

const allPosts = ref<any[]>([]);
const loading = ref(true);
const loadingMore = ref(false);
const hasMore = ref(true);
const activeFilter = ref('todas');
const liveMatches = ref<any[]>([]);
const recentTransfers = ref<any[]>([]);
const observerTarget = ref<HTMLElement | null>(null);
let observer: IntersectionObserver | null = null;

const filters = [
    { key: 'todas', label: 'Todas' },
    { key: 'cs2', label: 'CS2' },
    { key: 'valorant', label: 'Valorant' },
    { key: 'lol', label: 'LoL' },
    { key: 'r6', label: 'R6' },
    { key: 'transferencias', label: 'Transferencias' },
];

const rawSSRPosts: any[] = postsStore.getPosts || [];
const ssrSeen = new Set<string>();
allPosts.value = rawSSRPosts.filter((p: any) => {
    const key = p.slug || p.id;
    if (ssrSeen.has(key)) return false;
    ssrSeen.add(key);
    return true;
});

const filteredPosts = computed(() => {
    if (activeFilter.value === 'todas') return allPosts.value;
    return allPosts.value.filter(p => {
        const cats = p.categories || [];
        const catSlugs = cats.map((c: any) => (c.slug || c.name || '').toLowerCase());
        const catNames = cats.map((c: any) => (c.name || '').toLowerCase());
        if (activeFilter.value === 'cs2') return catSlugs.some((s: string) => s.includes('cs')) || catNames.some((n: string) => n.includes('cs'));
        if (activeFilter.value === 'valorant') return catSlugs.some((s: string) => s.includes('valorant')) || catNames.some((n: string) => n.includes('valorant'));
        if (activeFilter.value === 'lol') return catSlugs.some((s: string) => s.includes('lol') || s.includes('league')) || catNames.some((n: string) => n.includes('lol') || n.includes('league'));
        if (activeFilter.value === 'r6') return catSlugs.some((s: string) => s.includes('r6') || s.includes('rainbow')) || catNames.some((n: string) => n.includes('r6') || n.includes('rainbow'));
        if (activeFilter.value === 'transferencias') return catSlugs.some((s: string) => s.includes('transfer')) || catNames.some((n: string) => n.includes('transfer'));
        return true;
    });
});

const featuredPost = computed(() => filteredPosts.value[0] || null);
const listPosts = computed(() => filteredPosts.value.slice(1));

const trendingTopics = computed(() => {
    return allPosts.value
        .slice()
        .sort((a: any, b: any) => (b.views || 0) - (a.views || 0))
        .slice(0, 5)
        .map((p: any) => {
            const catName = p.categories?.[0]?.name?.toLowerCase() || '';
            let catKey = 'geral';
            if (catName.includes('cs') || catName.includes('counter')) catKey = 'cs2';
            else if (catName.includes('valorant')) catKey = 'valorant';
            else if (catName.includes('lol') || catName.includes('league')) catKey = 'lol';
            else if (catName.includes('r6') || catName.includes('rainbow')) catKey = 'r6';
            else if (catName.includes('dota')) catKey = 'dota2';
            return {
                title: p.title,
                slug: p.slug,
                cat: gameCatLabel(p),
                catKey,
                views: p.views || 0,
            };
        });
});

function gameCatLabel(post: any) {
    if (post.categories?.length) {
        const catName = post.categories[0].name?.toLowerCase();
        if (catName?.includes('cs') || catName?.includes('counter')) return 'CS2';
        if (catName?.includes('valorant')) return 'VALORANT';
        if (catName?.includes('lol') || catName?.includes('league')) return 'LOL';
        if (catName?.includes('r6') || catName?.includes('rainbow')) return 'R6';
        if (catName?.includes('dota')) return 'DOTA2';
        if (catName?.includes('transfer')) return 'TRANSFERENCIA';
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
    if (label === 'TRANSFERENCIA') return 'cat-transfer';
    return 'cat-default';
}

function isTransfer(post: any) {
    const cats = post.categories || [];
    return cats.some((c: any) => (c.name || '').toLowerCase().includes('transfer'));
}

function gameKey(game: string) {
    const map: Record<string, string> = { csgo: 'cs2', cs2: 'cs2', dota2: 'dota', valorant: 'val', r6siege: 'r6', lol: 'lol' };
    return map[game] || 'default';
}

function gameLabel(game: string) {
    const map: Record<string, string> = { csgo: 'CS2', cs2: 'CS2', dota2: 'Dota2', valorant: 'VAL', r6siege: 'R6', lol: 'LoL' };
    return map[game] || game || 'CS2';
}

function feedSourceName(raw: string) {
    if (!raw) return '';
    if (raw.includes('hltv')) return 'HLTV';
    if (raw.includes('vlr')) return 'VLR.gg';
    if (raw.includes('maisesports')) return 'Mais Esports';
    if (raw.includes('dexerto')) return 'Dexerto';
    if (raw.includes('ginx')) return 'GINX';
    return '';
}

function timeAgo(date: string) {
    if (!date) return '';
    const now = new Date();
    const d = new Date(date);
    const diff = Math.floor((now.getTime() - d.getTime()) / 1000);
    if (diff < 60) return 'agora';
    if (diff < 3600) return `${Math.floor(diff / 60)}min atras`;
    if (diff < 86400) return `${Math.floor(diff / 3600)}h atras`;
    if (diff < 172800) return '1d atras';
    return `${Math.floor(diff / 86400)}d atras`;
}

function setFilter(key: string) {
    activeFilter.value = key;
}

async function loadPosts() {
    try {
        loading.value = true;
        const data = await blogAPI.getPosts(0);
        if (data && Array.isArray(data)) {
            allPosts.value = dedup(data);
            hasMore.value = data.length >= 32;
        } else if (data?.data) {
            allPosts.value = dedup(data.data);
            hasMore.value = data.data.length >= 32;
        }
    } catch (err) {
        console.error('Failed to load posts:', err);
    } finally {
        loading.value = false;
    }
}

async function loadMore() {
    if (loadingMore.value || !hasMore.value) return;
    try {
        loadingMore.value = true;
        const data = await blogAPI.getPosts(allPosts.value.length);
        const items = Array.isArray(data) ? data : data?.data || [];
        if (items.length > 0) {
            allPosts.value = dedup([...allPosts.value, ...items]);
            hasMore.value = items.length >= 32;
        } else {
            hasMore.value = false;
        }
    } catch (err) {
        console.error('Failed to load more:', err);
    } finally {
        loadingMore.value = false;
    }
}

async function fetchSidebarData() {
    const base = isSSR ? 'http://localhost:5000/esports' : '/api/esports';
    try {
        const unwrap = (d: any) => {
            const r = d?.result || d;
            return r?.data || (Array.isArray(r) ? r : []);
        };
        const [matchesRes, faRes] = await Promise.allSettled([
            fetch(`${base}/matches/live`).then(r => r.json()),
            fetch(`${base}/players/free-agents?limit=6`).then(r => r.json()),
        ]);
        if (matchesRes.status === 'fulfilled') liveMatches.value = unwrap(matchesRes.value).slice(0, 3);
        if (faRes.status === 'fulfilled') recentTransfers.value = unwrap(faRes.value).slice(0, 3);
    } catch {}
}

function dedup(list: any[]): any[] {
    const seen = new Set<string>();
    return list.filter(p => {
        const key = p.slug || p.id;
        if (seen.has(key)) return false;
        seen.add(key);
        return true;
    });
}

const pageUrl = `${settings.value.url || ''}/noticias`;
const headData = ref({
    title: `Noticias - ${settings.value.title || 'ProPlayNews'}`,
    meta: [
        { name: 'description', content: 'Ultimas noticias do mundo dos esports. Cobertura completa de CS2, Valorant, League of Legends, Rainbow Six e Dota 2.' },
        { name: 'keywords', content: 'esports noticias, cs2 noticias, valorant noticias, lol noticias, transferencias esports' },
        { property: 'og:type', content: 'website' },
        { property: 'og:title', content: `Noticias - ${settings.value.title || 'ProPlayNews'}` },
        { property: 'og:description', content: 'Ultimas noticias do mundo dos esports.' },
        { property: 'og:image', content: settings.value.logo },
        { property: 'og:url', content: pageUrl },
        { name: 'twitter:card', content: 'summary_large_image' },
        { name: 'twitter:title', content: `Noticias - ${settings.value.title || 'ProPlayNews'}` },
        { name: 'twitter:description', content: 'Ultimas noticias do mundo dos esports.' },
    ],
    link: [
        { rel: 'canonical', href: pageUrl }
    ],
    script: isSSR ? [
        {
            type: 'application/ld+json',
            innerHTML: JSON.stringify({
                '@context': 'https://schema.org',
                '@type': 'CollectionPage',
                name: 'Noticias',
                description: 'Ultimas noticias do mundo dos esports.',
                url: pageUrl,
                publisher: {
                    '@type': 'Organization',
                    name: settings.value.title || 'ProPlayNews',
                    logo: { '@type': 'ImageObject', url: settings.value.logo || '' }
                }
            })
        }
    ] : []
});
useHead(headData);

onMounted(async () => {
    if (allPosts.value.length === 0) await loadPosts();
    else loading.value = false;
    fetchSidebarData();
    if (observerTarget.value) {
        observer = new IntersectionObserver(entries => {
            if (entries[0].isIntersecting) loadMore();
        }, { rootMargin: '200px' });
        observer.observe(observerTarget.value);
    }
});

onUnmounted(() => {
    if (observer) observer.disconnect();
});
</script>

<style scoped>
.news-page { padding-top: 8px; padding-bottom: 32px; }
.news-page-title { margin: 0 0 16px; font-size: 24px; font-weight: 800; color: #fff; }

.ad-slot-leaderboard { width: 728px; max-width: 100%; height: 90px; border: 1px dashed rgba(124,58,237,0.3); border-radius: 4px; display: flex; align-items: center; justify-content: center; color: #9ca3af; font-size: 11px; font-weight: 500; }

.cat-filters { display: flex; gap: 4px; margin-bottom: 16px; flex-wrap: wrap; }
.cat-btn { padding: 6px 16px; font-size: 12px; font-weight: 600; background: rgba(124,58,237,0.08); color: #87ceeb; border-radius: 4px; border: none; cursor: pointer; transition: all 0.2s; }
.cat-btn:hover { background: rgba(124,58,237,0.16); }
.cat-btn.active { background: #ffcc00; color: #333; font-weight: 700; }

.cat-badge { padding: 3px 8px; font-size: 10px; font-weight: 700; border-radius: 3px; white-space: nowrap; }
.cat-badge.sm { padding: 2px 6px; font-size: 9px; }
.cat-cs2 { background: rgba(255,204,0,0.15); color: #ffcc00; }
.cat-val { background: rgba(255,70,84,0.15); color: #FF4654; }
.cat-lol { background: rgba(192,132,252,0.15); color: #C084FC; }
.cat-r6 { background: rgba(59,130,246,0.15); color: #3B82F6; }
.cat-dota { background: rgba(239,68,68,0.15); color: #EF4444; }
.cat-transfer { background: rgba(245,158,11,0.15); color: #F59E0B; }
.cat-default { background: rgba(124,58,237,0.08); color: #87ceeb; }

.news-grid { display: flex; gap: 24px; }
.news-main { flex: 1; min-width: 0; display: flex; flex-direction: column; gap: 16px; }
.news-sidebar { width: 320px; flex-shrink: 0; display: flex; flex-direction: column; gap: 20px; }

.featured-card { display: block; background: rgba(124,58,237,0.12); border-radius: 8px; overflow: hidden; text-decoration: none; transition: transform 0.2s, box-shadow 0.2s; }
.featured-card:hover { transform: translateY(-2px); box-shadow: 0 4px 20px rgba(124,58,237,0.2); }
.featured-img-wrap { width: 100%; height: 320px; overflow: hidden; }
.featured-img { width: 100%; height: 100%; object-fit: cover; }
.featured-img-ph { width: 100%; height: 100%; background: rgba(124,58,237,0.08); }
.featured-body { padding: 20px 24px; }
.featured-meta { display: flex; align-items: center; gap: 8px; margin-bottom: 8px; }
.featured-title { margin: 0 0 8px; font-size: 22px; font-weight: 800; color: #fff; line-height: 1.3; }
.featured-excerpt { margin: 0; font-size: 13px; color: #87ceeb; line-height: 1.5; }

.news-list { display: flex; flex-direction: column; gap: 8px; }
.news-row { display: flex; gap: 16px; padding: 16px; background: rgba(124,58,237,0.12); border-radius: 6px; text-decoration: none; transition: background 0.2s; }
.news-row:hover { background: rgba(124,58,237,0.18); }
.news-row-img-wrap { width: 180px; height: 110px; aspect-ratio: 180/110; border-radius: 4px; overflow: hidden; flex-shrink: 0; }
.news-row-img { width: 100%; height: 100%; object-fit: cover; }
.news-row-img-ph { width: 100%; height: 100%; background: rgba(124,58,237,0.08); }
.news-row-body { flex: 1; min-width: 0; display: flex; flex-direction: column; justify-content: space-between; }
.news-row-meta { display: flex; align-items: center; gap: 8px; margin-bottom: 6px; flex-wrap: wrap; }
.news-row-title { margin: 0 0 6px; font-size: 16px; font-weight: 700; color: #fff; line-height: 1.3; }
.news-row-excerpt { margin: 0; font-size: 12px; color: #9ca3af; line-height: 1.4; }
.news-row-source { font-size: 10px; color: #9ca3af; margin-top: 4px; }
.time-ago { font-size: 10px; color: #9ca3af; }

.native-ad-slot { display: flex; flex-direction: column; align-items: center; padding: 16px; background: rgba(124,58,237,0.06); border: 1px dashed rgba(124,58,237,0.2); border-radius: 6px; }
.native-ad-label { font-size: 9px; color: #9ca3af; margin-bottom: 4px; text-transform: uppercase; letter-spacing: 1px; }
.native-ad-box { width: 600px; max-width: 100%; height: 120px; border: 1px dashed rgba(124,58,237,0.3); border-radius: 4px; display: flex; align-items: center; justify-content: center; color: #9ca3af; font-size: 11px; font-weight: 500; }

.sidebar-ad { display: flex; justify-content: center; }
.sidebar-ad-box { width: 300px; height: 250px; border: 1px dashed rgba(124,58,237,0.3); border-radius: 4px; display: flex; align-items: center; justify-content: center; color: #9ca3af; font-size: 11px; font-weight: 500; }

.sidebar-section { display: flex; flex-direction: column; }
.sidebar-title { margin: 0 0 12px; font-size: 14px; font-weight: 700; color: #fff; }

.trending-list { display: flex; flex-direction: column; gap: 4px; }
.trending-item { display: flex; align-items: center; gap: 10px; padding: 10px 12px; background: rgba(185,243,74,0.06); border-radius: 4px; text-decoration: none; color: inherit; transition: background 0.2s; }
.trending-item:hover { background: rgba(185,243,74,0.12); }
.trending-num { font-size: 16px; font-weight: 800; color: #B9F34A; width: 24px; text-align: center; }
.trending-name { font-size: 12px; font-weight: 600; color: #fff; display: -webkit-box; -webkit-line-clamp: 2; -webkit-box-orient: vertical; overflow: hidden; line-height: 1.4; }
.trending-meta { font-size: 10px; color: #9ca3af; }

.live-list { display: flex; flex-direction: column; gap: 4px; }
.live-item { display: flex; align-items: center; justify-content: space-between; padding: 10px 12px; background: rgba(124,58,237,0.12); border-radius: 4px; text-decoration: none; color: inherit; }
.live-dot-wrap { display: flex; align-items: center; gap: 6px; }
.live-dot { width: 6px; height: 6px; border-radius: 50%; background: #FF4654; display: inline-block; animation: pulse-dot 1.5s infinite; }
.live-score { font-size: 12px; font-weight: 800; color: #fff; }
.live-team-name { font-size: 12px; font-weight: 600; color: #fff; }

.transfers-list { display: flex; flex-direction: column; gap: 4px; }
.transfer-item { display: flex; align-items: center; gap: 10px; padding: 10px 12px; background: rgba(124,58,237,0.12); border-radius: 4px; text-decoration: none; color: inherit; }
.transfer-av-wrap { width: 28px; height: 28px; border-radius: 50%; overflow: hidden; background: rgba(124,58,237,0.08); flex-shrink: 0; }
.transfer-av { width: 100%; height: 100%; object-fit: cover; }
.transfer-av-sil { width: 100%; height: 100%; background: #1a1a2e url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 80 80'%3E%3Ccircle cx='40' cy='28' r='14' fill='%23252545'/%3E%3Cellipse cx='40' cy='68' rx='22' ry='18' fill='%23252545'/%3E%3C/svg%3E") center/cover no-repeat; }
.transfer-info { flex: 1; min-width: 0; }
.transfer-nick { font-size: 12px; font-weight: 600; color: #fff; }
.transfer-move { font-size: 10px; color: #9ca3af; }

@keyframes pulse-dot { 0%, 100% { opacity: 1; } 50% { opacity: 0.4; } }

@media (max-width: 768px) {
    .news-grid { flex-direction: column; }
    .news-sidebar { width: 100%; }
    .news-row-img-wrap { width: 100px; height: 70px; }
    .news-row-title { font-size: 14px; }
    .featured-img-wrap { height: 200px; }
}
</style>
