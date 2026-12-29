<template>
  <div class="championships-page">
    <!-- HEADER -->
    <div class="page-header">
      <div class="header-left">
        <div class="header-icon">
          <svg width="32" height="32" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
            <path d="M6 9H4.5a2.5 2.5 0 0 1 0-5H6" /><path d="M18 9h1.5a2.5 2.5 0 0 0 0-5H18" />
            <path d="M4 22h16" /><path d="M10 14.66V17c0 .55-.47.98-.97 1.21C7.85 18.75 7 20.24 7 22" />
            <path d="M14 14.66V17c0 .55.47.98.97 1.21C16.15 18.75 17 20.24 17 22" />
            <path d="M18 2H6v7a6 6 0 0 0 12 0V2Z" />
          </svg>
        </div>
        <div>
          <span class="header-label">COMPETIÇÕES</span>
          <h1 class="page-title">Campeonatos</h1>
          <p class="page-subtitle">Acompanhe os principais torneios e competições de e-Sports ao redor do mundo.</p>
        </div>
      </div>
      <div class="header-trophy-bg">
        <svg width="120" height="120" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="0.5" stroke-linecap="round" stroke-linejoin="round" opacity="0.06">
          <path d="M6 9H4.5a2.5 2.5 0 0 1 0-5H6" /><path d="M18 9h1.5a2.5 2.5 0 0 0 0-5H18" />
          <path d="M4 22h16" /><path d="M10 14.66V17c0 .55-.47.98-.97 1.21C7.85 18.75 7 20.24 7 22" />
          <path d="M14 14.66V17c0 .55.47.98.97 1.21C16.15 18.75 17 20.24 17 22" />
          <path d="M18 2H6v7a6 6 0 0 0 12 0V2Z" />
        </svg>
      </div>
    </div>

    <!-- GAME TABS -->
    <div class="games-nav">
      <button
        v-for="g in games"
        :key="g.value"
        class="game-tab"
        :class="{ active: activeGame === g.value }"
        @click="setGame(g.value)"
      >
        <span class="game-icon" v-html="g.icon"></span>
        {{ g.label }}
      </button>
    </div>

    <!-- MAIN LAYOUT: CONTENT + SIDEBAR -->
    <div class="main-layout">
      <!-- LEFT: CONTENT -->
      <div class="content-area">

        <!-- PRÓXIMOS CAMPEONATOS -->
        <div v-if="upcomingTournaments.length > 0" class="section-block">
          <div class="section-header">
            <h2 class="section-title">
              <svg class="section-icon" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="#B9F34A" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M13 2L3 14h9l-1 8 10-12h-9l1-8z"/></svg> Próximos Campeonatos
            </h2>
            <a href="#" class="section-link" @click.prevent="setStatus('upcoming')">Ver todos os campeonatos <span>&rarr;</span></a>
          </div>
          <div class="upcoming-grid">
            <a
              v-for="t in upcomingTournaments.slice(0, 3)"
              :key="t.id"
              :href="`/campeonatos/${t.slug}`"
              class="upcoming-card"
              :class="`game-bg-${t.game}`"
            >
              <div class="upcoming-bg-icon" v-html="getGameWatermark(t.game)"></div>
              <div class="upcoming-logo">
                <img
                  v-if="t.logoUrl && !t._cardLogoFailed"
                  :src="t.logoUrl"
                  :alt="t.name"
                  @error="handleCardLogoError($event, t)"
                />
                <img v-else :src="getGameIconSrc(t.game)" :alt="getGameLabel(t.game)" class="logo-game-icon" />
              </div>
              <div class="upcoming-info">
                <h3 class="upcoming-name">{{ getCardTitle(t) }}</h3>
                <p class="upcoming-meta">{{ getGameLabel(t.game) }} <span v-if="t.leagueName">&middot; {{ t.leagueName }}</span></p>
                <div class="upcoming-details">
                  <span class="upcoming-detail">
                    <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect width="18" height="18" x="3" y="4" rx="2"/><line x1="16" x2="16" y1="2" y2="6"/><line x1="8" x2="8" y1="2" y2="6"/><line x1="3" x2="21" y1="10" y2="10"/></svg>
                    {{ formatCardDate(t.startDate, t.endDate) }}
                  </span>
                  <span v-if="t.location" class="upcoming-detail">
                    <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M20 10c0 6-8 12-8 12s-8-6-8-12a8 8 0 0 1 16 0Z"/><circle cx="12" cy="10" r="3"/></svg>
                    {{ t.location }}
                  </span>
                </div>
              </div>
              <div class="upcoming-right">
                <span class="upcoming-badge" :class="`status-${t.status}`">{{ statusBadgeLabel(t) }}</span>
                <span class="upcoming-cta">Detalhes <span>&rarr;</span></span>
              </div>
            </a>
          </div>
        </div>

        <!-- CAMPEONATOS EM DESTAQUE (CARROSSEL) -->
        <div v-if="featuredByGame.length > 0 && activeStatus === 'all' && !searchQuery" class="section-block">
          <div class="section-header">
            <h2 class="section-title">
              <svg class="section-icon" width="18" height="18" viewBox="0 0 24 24" fill="#ECC94B" stroke="#ECC94B" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polygon points="12 2 15.09 8.26 22 9.27 17 14.14 18.18 21.02 12 17.77 5.82 21.02 7 14.14 2 9.27 8.91 8.26 12 2"/></svg> Campeonatos em Destaque
            </h2>
            <div class="carousel-nav">
              <button
                v-for="(ft, idx) in featuredByGame"
                :key="ft.id"
                class="carousel-dot"
                :class="{ active: carouselIndex === idx }"
                @click="goToSlide(idx)"
              >
                <img :src="getGameIconSrc(ft.game)" :alt="getGameLabel(ft.game)" width="14" height="14" />
              </button>
            </div>
          </div>
          <div class="carousel-container">
            <template v-for="(ft, idx) in featuredByGame" :key="ft.id">
              <a
                v-show="carouselIndex === idx"
                :href="`/campeonatos/${ft.slug}`"
                class="featured-card-large"
              >
                <div class="featured-banner-large" :class="`game-bg-${ft.game}`">
                  <img
                    v-if="ft.bannerUrl && !ft._bannerFailed"
                    :src="ft.bannerUrl"
                    :alt="ft.name"
                    class="featured-banner-img"
                    loading="lazy"
                    @error="handleBannerError($event, ft)"
                  />
                  <div
                    v-if="!ft.bannerUrl || ft._bannerFailed"
                    class="featured-banner-fallback"
                    :class="`game-bg-${ft.game}`"
                  >
                    <img
                      v-if="(ft.leagueLogo || ft.logoUrl) && !ft._logoFallbackFailed"
                      :src="ft.leagueLogo || ft.logoUrl"
                      class="featured-fallback-logo"
                      @error="handleLogoFallbackError($event, ft)"
                    />
                    <img v-else :src="getGameIconSrc(ft.game)" :alt="getGameLabel(ft.game)" class="featured-fallback-game-icon" />
                  </div>
                  <div class="featured-overlay"></div>
                  <span class="featured-badge">{{ getGameLabel(ft.game).toUpperCase() }}</span>
                  <div class="featured-info-overlay">
                    <h3 class="featured-title-large">{{ getCardTitle(ft) }}</h3>
                    <p class="featured-desc">{{ getFeaturedDesc(ft) }}</p>
                    <div class="featured-meta-row">
                      <span class="featured-meta-item">
                        <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect width="18" height="18" x="3" y="4" rx="2"/><line x1="16" x2="16" y1="2" y2="6"/><line x1="8" x2="8" y1="2" y2="6"/><line x1="3" x2="21" y1="10" y2="10"/></svg>
                        {{ formatCardDate(ft.startDate, ft.endDate) }}
                      </span>
                      <span v-if="ft.prizePool" class="featured-meta-item">
                        <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M6 9H4.5a2.5 2.5 0 0 1 0-5H6"/><path d="M18 9h1.5a2.5 2.5 0 0 0 0-5H18"/><path d="M4 22h16"/><path d="M18 2H6v7a6 6 0 0 0 12 0V2Z"/></svg>
                        {{ ft.prizePool }}
                      </span>
                      <span v-if="ft.location" class="featured-meta-item">
                        <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M20 10c0 6-8 12-8 12s-8-6-8-12a8 8 0 0 1 16 0Z"/><circle cx="12" cy="10" r="3"/></svg>
                        {{ ft.location }}
                      </span>
                    </div>
                  </div>
                </div>
              </a>
            </template>
          </div>
        </div>

        <!-- ALL TOURNAMENTS GRID (when filters active or scrolled down) -->
        <div v-if="activeStatus !== 'all' || searchQuery || activeTier !== 'all' || activeFormat !== 'all' || activeRegion !== 'all'" class="section-block">
          <div class="section-header">
            <h2 class="section-title">Resultados <span class="results-count">({{ displayTournaments.length }})</span></h2>
          </div>

          <div v-if="loading" class="cards-grid">
            <div v-for="n in 6" :key="n" class="skeleton-card">
              <div class="skeleton-banner"></div>
              <div class="skeleton-body">
                <div class="skeleton-line w60"></div>
                <div class="skeleton-line w80"></div>
                <div class="skeleton-line w40"></div>
              </div>
            </div>
          </div>

          <div v-else-if="displayTournaments.length === 0" class="empty-state">
            <svg class="empty-icon" width="48" height="48" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5"><path d="M6 9H4.5a2.5 2.5 0 0 1 0-5H6"/><path d="M18 9h1.5a2.5 2.5 0 0 0 0-5H18"/><path d="M4 22h16"/><path d="M10 14.66V17c0 .55-.47.98-.97 1.21C7.85 18.75 7 20.24 7 22"/><path d="M14 14.66V17c0 .55.47.98.97 1.21C16.15 18.75 17 20.24 17 22"/><path d="M18 2H6v7a6 6 0 0 0 12 0V2Z"/></svg>
            <h3>Nenhum campeonato encontrado</h3>
            <p>Tente ajustar os filtros para encontrar campeonatos.</p>
            <button class="clear-filters-btn" @click="clearAllFilters">Limpar filtros</button>
          </div>

          <div v-else class="cards-grid">
            <a
              v-for="t in paginatedTournaments"
              :key="t.id"
              :href="`/campeonatos/${t.slug}`"
              class="tournament-card"
            >
              <div class="card-banner">
                <img
                  v-if="t.bannerUrl && !t._bannerFailed"
                  :src="t.bannerUrl"
                  :alt="t.name"
                  class="banner-image"
                  loading="lazy"
                  @error="handleBannerError($event, t)"
                />
                <div v-if="!t.bannerUrl || t._bannerFailed" class="banner-fallback" :class="`game-bg-${t.game}`">
                  <img v-if="(t.leagueLogo || t.logoUrl) && !t._logoFallbackFailed" :src="t.leagueLogo || t.logoUrl" class="banner-fallback-logo" loading="lazy" @error="handleLogoFallbackError($event, t)" />
                  <img v-else :src="getGameIconSrc(t.game)" :alt="getGameLabel(t.game)" class="banner-fallback-game-icon" />
                </div>
                <span class="card-badge-status" :class="`status-${t.status}`">{{ statusLabel(t.status) }}</span>
                <span v-if="t.tier" class="card-badge-tier" :class="`tier-${t.tier.toLowerCase()}`">{{ t.tier.toUpperCase() }}</span>
                <div v-if="t.status === 'ongoing'" class="progress-bar"><div class="progress-fill" :style="{ width: getProgress(t) + '%' }"></div></div>
              </div>
              <div class="card-info">
                <div class="card-info-top">
                  <div class="card-logo">
                    <img v-if="t.logoUrl && !t._cardLogoFailed" :src="t.logoUrl" :alt="t.name" @error="handleCardLogoError($event, t)" />
                    <img v-else :src="getGameIconSrc(t.game)" :alt="getGameLabel(t.game)" class="logo-game-icon-sm" />
                  </div>
                  <div class="card-title-area">
                    <h3 class="card-title">{{ getCardTitle(t) }}</h3>
                    <p class="card-subtitle"><span class="card-game">{{ getGameLabel(t.game) }}</span><span v-if="t.leagueName" class="card-org"> &middot; {{ t.leagueName }}</span></p>
                  </div>
                </div>
                <div class="card-details">
                  <div class="card-date-row">
                    <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect width="18" height="18" x="3" y="4" rx="2"/><line x1="16" x2="16" y1="2" y2="6"/><line x1="8" x2="8" y1="2" y2="6"/><line x1="3" x2="21" y1="10" y2="10"/></svg>
                    <span>{{ formatCardDate(t.startDate, t.endDate) }}</span>
                  </div>
                  <div v-if="t.location" class="card-location-row">
                    <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M20 10c0 6-8 12-8 12s-8-6-8-12a8 8 0 0 1 16 0Z"/><circle cx="12" cy="10" r="3"/></svg>
                    <span>{{ t.location }}</span>
                  </div>
                </div>
                <div class="card-footer">
                  <span v-if="t.prizePool" class="card-prize" :class="getPrizeClass(t.prizePool)">{{ formatPrizePool(t.prizePool) }}</span>
                  <span v-if="getTeamCount(t) > 0" class="card-teams">{{ getTeamCount(t) }} equipes</span>
                  <span class="card-format" :class="t.online ? 'format-online' : 'format-lan'">{{ t.online ? 'Online' : 'LAN' }}</span>
                </div>
              </div>
            </a>
          </div>

          <!-- PAGINAÇÃO -->
          <div v-if="totalPages > 1" class="pagination">
            <button class="page-btn" :disabled="currentPage <= 1" @click="currentPage--">&laquo; Anterior</button>
            <template v-for="p in paginationRange" :key="p">
              <span v-if="p === '...'" class="page-ellipsis">...</span>
              <button v-else class="page-btn" :class="{ active: currentPage === p }" @click="currentPage = p as number">{{ p }}</button>
            </template>
            <button class="page-btn" :disabled="currentPage >= totalPages" @click="currentPage++">Próxima &raquo;</button>
          </div>
        </div>

      </div>

      <!-- RIGHT: SIDEBAR -->
      <aside class="sidebar">
        <!-- FILTROS -->
        <div class="sidebar-panel">
          <h3 class="sidebar-panel-title">
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M3 3h18l-7 10.5V21l-4-2v-5.5L3 3z"/></svg>
            Filtros
          </h3>

          <div class="filter-group">
            <label class="filter-label">Jogo</label>
            <select v-model="activeGame" class="sidebar-select" @change="load()">
              <option v-for="g in games" :key="g.value" :value="g.value">{{ g.value === 'all' ? 'Todos os jogos' : g.label }}</option>
            </select>
          </div>

          <div class="filter-group">
            <label class="filter-label">Status</label>
            <div class="status-radios">
              <label
                v-for="tab in statusTabs"
                :key="tab.value"
                class="status-radio"
                :class="{ active: activeStatus === tab.value }"
              >
                <input type="radio" :value="tab.value" v-model="activeStatus" class="sr-only" />
                <span class="radio-dot" :class="{ active: activeStatus === tab.value }"></span>
                {{ tab.label }}
              </label>
            </div>
          </div>

          <div class="filter-group">
            <label class="filter-label">Período</label>
            <select v-model="activeRegion" class="sidebar-select" @change="load()">
              <option value="all">Todos os períodos</option>
              <option v-for="r in regions.slice(1)" :key="r.value" :value="r.value">{{ r.label }}</option>
            </select>
          </div>

          <button class="apply-filters-btn" @click="applyFilters">
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="11" cy="11" r="8"/><path d="m21 21-4.3-4.3"/></svg>
            Aplicar filtros
          </button>
        </div>

        <!-- TORNEIOS POR JOGO -->
        <div class="sidebar-panel">
          <div class="sidebar-panel-header">
            <h3 class="sidebar-panel-title">
              <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect width="10" height="14" x="3" y="8" rx="2"/><path d="M7 2h10"/><path d="M12 2v6"/><path d="M9 22h6"/><path d="M12 18v4"/></svg>
              Torneios por Jogo
            </h3>
            <a href="#" class="panel-link" @click.prevent="setGame('all')">Ver todos <span>&rarr;</span></a>
          </div>
          <div class="game-counts">
            <a
              v-for="gc in gameCounts"
              :key="gc.value"
              href="#"
              class="game-count-row"
              @click.prevent="setGame(gc.value)"
            >
              <span class="gc-icon" v-html="gc.icon"></span>
              <span class="gc-label">{{ gc.label }}</span>
              <span class="gc-count">{{ gc.count }}</span>
              <span class="gc-arrow">&rsaquo;</span>
            </a>
          </div>
        </div>
      </aside>
    </div>
  </div>
</template>

<script setup lang="ts">
import { ref, computed, onMounted, onUnmounted, onServerPrefetch, watch, reactive } from 'vue';
import { useHead } from '@unhead/vue';

const isSSR_seo = import.meta.env.SSR;
useHead({
  title: 'Campeonatos — ProPlay News',
  meta: [
    { name: 'description', content: 'Calendário completo de campeonatos e torneios de esports: CS2, Valorant, League of Legends, Dota 2 e Rainbow 6.' },
    { property: 'og:type', content: 'website' },
    { property: 'og:title', content: 'Campeonatos — ProPlay News' },
    { property: 'og:description', content: 'Torneios e campeonatos de esports ao vivo e futuros.' },
    { name: 'twitter:card', content: 'summary' },
  ],
  link: [{ rel: 'canonical', href: `${isSSR_seo ? (import.meta.env.VITE_WEBSITE_URL || '') : window.location.origin}/campeonatos` }]
});

const isSSR = import.meta.env.SSR;
const apiBase = isSSR ? (import.meta.env.VITE_API_URL || 'http://localhost:5000') : '';

const gameIcons: Record<string, string> = {
  all: '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><polygon points="12 2 15.09 8.26 22 9.27 17 14.14 18.18 21.02 12 17.77 5.82 21.02 7 14.14 2 9.27 8.91 8.26 12 2"/></svg>',
  csgo: '<img src="/assets/icons/games/cs2.svg" width="16" height="16" alt="CS2" style="display:inline-block;vertical-align:middle" />',
  valorant: '<img src="/assets/icons/games/valorant.svg" width="16" height="16" alt="Valorant" style="display:inline-block;vertical-align:middle" />',
  lol: '<img src="/assets/icons/games/lol.svg" width="16" height="16" alt="League of Legends" style="display:inline-block;vertical-align:middle" />',
  dota2: '<img src="/assets/icons/games/dota2.svg" width="16" height="16" alt="Dota 2" style="display:inline-block;vertical-align:middle" />',
  r6siege: '<img src="/assets/icons/games/r6siege.svg" width="16" height="16" alt="Rainbow Six" style="display:inline-block;vertical-align:middle" />',
};

const games = [
  { label: 'Todos', value: 'all', icon: gameIcons.all },
  { label: 'CS2', value: 'csgo', icon: gameIcons.csgo },
  { label: 'Valorant', value: 'valorant', icon: gameIcons.valorant },
  { label: 'LoL', value: 'lol', icon: gameIcons.lol },
  { label: 'R6', value: 'r6siege', icon: gameIcons.r6siege },
  { label: 'Dota 2', value: 'dota2', icon: gameIcons.dota2 },
];

const statusTabs = [
  { label: 'Todos', value: 'all' },
  { label: 'Ao vivo', value: 'ongoing' },
  { label: 'Próximos', value: 'upcoming' },
  { label: 'Encerrados', value: 'finished' },
];

const regions = [
  { label: 'Região: Todas', value: 'all' },
  { label: 'Brasil', value: 'BR' },
  { label: 'América do Sul', value: 'SA' },
  { label: 'Europa', value: 'EU' },
  { label: 'América do Norte', value: 'NA' },
  { label: 'Ásia-Pacífico', value: 'APAC' },
];

const activeGame = ref('all');
const activeStatus = ref('all');
const activeRegion = ref('all');
const activeTier = ref('all');
const activeFormat = ref('all');
const searchQuery = ref('');

const tournaments = ref<any[]>([]);
const loading = ref(!import.meta.env.SSR);
const statusCounts = ref<Record<string, number>>({ all: 0, ongoing: 0, upcoming: 0, finished: 0 });
const gameCountsRaw = ref<Record<string, number>>({});

const filteredTournaments = computed(() => {
  let list = tournaments.value;

  if (activeTier.value !== 'all')
    list = list.filter((t: any) => (t.tier || '').toLowerCase() === activeTier.value);

  if (activeFormat.value !== 'all')
    list = list.filter((t: any) => activeFormat.value === 'online' ? t.online : !t.online);

  if (searchQuery.value.trim()) {
    const q = searchQuery.value.trim().toLowerCase();
    list = list.filter((t: any) => (t.name || '').toLowerCase().includes(q) || (t.leagueName || '').toLowerCase().includes(q));
  }

  return list;
});

const upcomingTournaments = computed(() =>
  tournaments.value
    .filter((t: any) => t.status === 'upcoming' || t.status === 'ongoing')
    .sort((a: any, b: any) => {
      if (a.status === 'ongoing' && b.status !== 'ongoing') return -1;
      if (a.status !== 'ongoing' && b.status === 'ongoing') return 1;
      return new Date(a.startDate).getTime() - new Date(b.startDate).getTime();
    })
);

const featuredTournaments = computed(() =>
  tournaments.value.filter((t: any) => t.featured && (t.status === 'ongoing' || t.status === 'upcoming' || t.status === 'finished'))
);

const featuredByGame = computed(() => {
  const tierOrder: Record<string, number> = { s: 0, a: 1, b: 2, c: 3, d: 4 };
  const statusOrder: Record<string, number> = { ongoing: 0, upcoming: 1, finished: 2 };
  const gameKeys = ['csgo', 'valorant', 'lol', 'dota2', 'r6siege'];
  const result: any[] = [];
  for (const game of gameKeys) {
    const candidates = tournaments.value
      .filter((t: any) => t.game === game && (t.status === 'ongoing' || t.status === 'upcoming'))
      .sort((a: any, b: any) => {
        const sd = (statusOrder[a.status] ?? 9) - (statusOrder[b.status] ?? 9);
        if (sd !== 0) return sd;
        const td = (tierOrder[(a.tier || 'd').toLowerCase()] ?? 9) - (tierOrder[(b.tier || 'd').toLowerCase()] ?? 9);
        if (td !== 0) return td;
        return new Date(a.startDate || '9999').getTime() - new Date(b.startDate || '9999').getTime();
      });
    if (candidates.length > 0) result.push(candidates[0]);
  }
  return result;
});

const carouselIndex = ref(0);
let carouselTimer: ReturnType<typeof setInterval> | null = null;
const currentPage = ref(1);
const pageSize = 50;

function startCarousel() {
  stopCarousel();
  carouselTimer = setInterval(() => {
    if (featuredByGame.value.length > 1) {
      carouselIndex.value = (carouselIndex.value + 1) % featuredByGame.value.length;
    }
  }, 5000);
}
function stopCarousel() {
  if (carouselTimer) { clearInterval(carouselTimer); carouselTimer = null; }
}
function goToSlide(i: number) {
  carouselIndex.value = i;
  startCarousel();
}

const displayTournaments = computed(() => filteredTournaments.value);
const totalPages = computed(() => Math.ceil(displayTournaments.value.length / pageSize));
const paginatedTournaments = computed(() => {
  const start = (currentPage.value - 1) * pageSize;
  return displayTournaments.value.slice(start, start + pageSize);
});
const paginationRange = computed((): (number | string)[] => {
  const total = totalPages.value;
  const cur = currentPage.value;
  if (total <= 7) return Array.from({ length: total }, (_, i) => i + 1);
  const pages: (number | string)[] = [1];
  if (cur > 3) pages.push('...');
  for (let i = Math.max(2, cur - 1); i <= Math.min(total - 1, cur + 1); i++) pages.push(i);
  if (cur < total - 2) pages.push('...');
  pages.push(total);
  return pages;
});

const gameCounts = computed(() => {
  const counts = gameCountsRaw.value;
  const list = [
    { label: 'CS2', value: 'csgo', icon: gameIcons.csgo, count: counts['csgo'] || 0 },
    { label: 'Valorant', value: 'valorant', icon: gameIcons.valorant, count: counts['valorant'] || 0 },
    { label: 'Dota 2', value: 'dota2', icon: gameIcons.dota2, count: counts['dota2'] || 0 },
    { label: 'R6', value: 'r6siege', icon: gameIcons.r6siege, count: counts['r6siege'] || 0 },
    { label: 'LoL', value: 'lol', icon: gameIcons.lol, count: counts['lol'] || 0 },
  ];
  return list.sort((a, b) => b.count - a.count);
});

function getCount(status: string): number {
  if (status === 'all') return statusCounts.value.all || 0;
  return statusCounts.value[status] || 0;
}

function applyFilters() {
  load();
}

watch([activeGame, activeStatus, activeRegion], () => {
  currentPage.value = 1;
  load();
});
watch([activeTier, activeFormat, searchQuery], () => {
  currentPage.value = 1;
});

async function load() {
  try {
    loading.value = true;

    const params = new URLSearchParams();
    if (activeStatus.value !== 'all') params.append('status', activeStatus.value);
    if (activeGame.value !== 'all') params.append('game', activeGame.value);
    if (activeRegion.value !== 'all') params.append('region', activeRegion.value);
    params.append('limit', '200');

    const base = isSSR ? `${apiBase}/esports` : '/api/esports';
    const url = `${base}/tournaments?${params.toString()}`;

    const res = await fetch(url);
    const json = await res.json();

    tournaments.value = (json.data || json.result?.data || []).map((t: any) => reactive({ ...t, _bannerFailed: false, _logoFallbackFailed: false, _cardLogoFailed: false }));

    await Promise.all([updateAllStatusCounts(), updateGameCounts()]);
  } catch (error) {
    console.error('[Championships] Error loading tournaments:', error);
    tournaments.value = [];
  } finally {
    loading.value = false;
  }
}

async function updateAllStatusCounts() {
  try {
    const countParams = new URLSearchParams();
    if (activeGame.value !== 'all') countParams.append('game', activeGame.value);
    if (activeRegion.value !== 'all') countParams.append('region', activeRegion.value);
    const countQuery = countParams.toString() ? `?${countParams.toString()}` : '';

    const base = isSSR ? `${apiBase}/esports` : '/api/esports';
    const res = await fetch(`${base}/tournaments/counts${countQuery}`);
    const json = await res.json();

    const counts = json.result || json;
    statusCounts.value = {
      all: counts.all || 0,
      ongoing: counts.ongoing || 0,
      upcoming: counts.upcoming || 0,
      finished: counts.finished || 0,
    };
  } catch (error) {
    console.error('[Championships] Error fetching status counts:', error);
  }
}

async function updateGameCounts() {
  try {
    const base = isSSR ? `${apiBase}/esports` : '/api/esports';
    const gameKeys = ['csgo', 'valorant', 'dota2', 'r6siege', 'lol'];
    const results = await Promise.all(gameKeys.map(async (g) => {
      try {
        const res = await fetch(`${base}/tournaments/counts?game=${g}`);
        const json = await res.json();
        const c = json.result || json;
        return [g, c.all || 0] as [string, number];
      } catch { return [g, 0] as [string, number]; }
    }));
    gameCountsRaw.value = Object.fromEntries(results);
  } catch (error) {
    console.error('[Championships] Error fetching game counts:', error);
  }
}

function setGame(value: string) { activeGame.value = value; }
function setStatus(value: string) { activeStatus.value = value; }

function clearAllFilters() {
  activeGame.value = 'all';
  activeStatus.value = 'all';
  activeRegion.value = 'all';
  activeTier.value = 'all';
  activeFormat.value = 'all';
  searchQuery.value = '';
}

function formatPrizePool(raw: string): string {
  if (!raw) return '';
  const lower = raw.toLowerCase();
  if (lower.includes('vaga') || lower.includes('slot') || lower.includes('berth')) return raw;

  const CURRENCY_MAP: Record<string, string> = {
    'united states dollar': 'USD', 'us dollar': 'USD', 'usd': 'USD',
    'euro': 'EUR', 'eur': 'EUR',
    'real': 'BRL', 'brl': 'BRL', 'reais': 'BRL',
    'british pound': 'GBP', 'gbp': 'GBP',
    'korean won': 'KRW', 'krw': 'KRW',
    'chinese yuan': 'CNY', 'cny': 'CNY', 'rmb': 'CNY',
  };

  const SYMBOLS: Record<string, string> = {
    USD: 'US$', EUR: '\u20AC', BRL: 'R$', GBP: '\u00A3', KRW: '\u20A9', CNY: '\u00A5',
  };

  let currency = 'USD';
  let cleaned = raw;

  for (const [name, code] of Object.entries(CURRENCY_MAP)) {
    if (lower.includes(name)) {
      currency = code;
      cleaned = raw.replace(new RegExp(name, 'gi'), '').trim();
      break;
    }
  }

  const numStr = cleaned.replace(/[^0-9.]/g, '');
  const num = parseFloat(numStr);
  if (isNaN(num)) return raw;

  const symbol = SYMBOLS[currency] || currency + ' ';

  if (num >= 1_000_000) {
    const val = num / 1_000_000;
    return `${symbol} ${val % 1 === 0 ? val.toFixed(0) : val.toFixed(1)}M`;
  }
  if (num >= 1_000) {
    return `${symbol} ${(num / 1_000).toFixed(0)} mil`;
  }
  return `${symbol} ${num}`;
}

function getPrizeClass(prizePool: string): string {
  if (!prizePool) return '';
  const lower = prizePool.toLowerCase();
  return (lower.includes('vaga') || lower.includes('slot') || lower.includes('berth')) ? 'prize-slot' : 'prize-money';
}

function getTeamCount(t: any): number {
  if (t.numberOfTeams && t.numberOfTeams > 0) return t.numberOfTeams;
  if (t.teams && t.teams.length > 0) return t.teams.length;
  if (t.teamsJson) {
    try {
      const parsed = JSON.parse(t.teamsJson);
      if (Array.isArray(parsed) && parsed.length > 0) return parsed.length;
    } catch {}
  }
  return 0;
}

function getFeaturedDesc(t: any): string {
  const game = getGameLabel(t.game);
  if (t.status === 'ongoing') return `Acompanhe ao vivo o principal torneio de ${game}.`;
  if (t.tier === 's') return `O maior campeonato de ${game}, reunindo as melhores equipes do mundo.`;
  return `Próximo grande torneio de ${game} no calendário competitivo.`;
}

function getGameWatermark(game: string): string {
  const icon = gameIcons[game];
  if (!icon) return '';
  return icon.replace(/width="16"/g, 'width="80"').replace(/height="16"/g, 'height="80"');
}

function getGameIconSrc(game: string): string {
  const map: Record<string, string> = {
    csgo: '/assets/icons/games/cs2.svg',
    valorant: '/assets/icons/games/valorant.svg',
    lol: '/assets/icons/games/lol.svg',
    dota2: '/assets/icons/games/dota2.svg',
    r6siege: '/assets/icons/games/r6siege.svg',
  };
  return map[game] || '/assets/icons/games/cs2.svg';
}

function getGameLabel(gameSlug: string): string {
  const map: Record<string, string> = {
    csgo: 'CS2', valorant: 'Valorant', lol: 'LoL', dota2: 'Dota 2', r6siege: 'R6',
  };
  return map[gameSlug] || gameSlug;
}

function statusLabel(status: string): string {
  const map: Record<string, string> = {
    ongoing: 'Ao vivo', upcoming: 'Próximo', finished: 'Encerrado', cancelled: 'Cancelado',
  };
  return map[status] || status;
}

function statusBadgeLabel(t: any): string {
  if (t.status === 'ongoing') return 'AO VIVO';
  if (t.status === 'upcoming') {
    const now = new Date();
    const start = new Date(t.startDate);
    const diff = start.getTime() - now.getTime();
    const days = Math.ceil(diff / (1000 * 60 * 60 * 24));
    if (days <= 7) return 'EM BREVE';
    return 'PRÓXIMO';
  }
  return statusLabel(t.status).toUpperCase();
}

function formatCardDate(startStr: string, endStr: string): string {
  if (!startStr) return 'Data a definir';
  const s = parseLocalDate(startStr);
  const e = endStr ? parseLocalDate(endStr) : null;

  const sDay = s.getDate().toString().padStart(2, '0');
  const sMonth = s.toLocaleDateString('pt-BR', { month: 'short' }).replace('.', '');
  const sYear = s.getFullYear();

  if (!e || s.getTime() === e.getTime()) return `${sDay} ${sMonth} ${sYear}`;

  const eDay = e.getDate().toString().padStart(2, '0');
  const eMonth = e.toLocaleDateString('pt-BR', { month: 'short' }).replace('.', '');
  const eYear = e.getFullYear();

  if (sYear === eYear && sMonth === eMonth) return `${sDay} \u2013 ${eDay} ${capitalize(sMonth)} ${sYear}`;
  if (sYear === eYear) return `${sDay} ${capitalize(sMonth)} \u2013 ${eDay} ${capitalize(eMonth)} ${sYear}`;
  return `${sDay} ${capitalize(sMonth)} ${sYear} \u2013 ${eDay} ${capitalize(eMonth)} ${eYear}`;
}

function capitalize(str: string): string {
  return str.charAt(0).toUpperCase() + str.slice(1);
}

function parseLocalDate(dateStr: string): Date {
  return /^\d{4}-\d{2}-\d{2}$/.test(dateStr)
    ? new Date(dateStr + 'T00:00:00')
    : new Date(dateStr);
}

function getProgress(tournament: any): number {
  if (!tournament.startDate || !tournament.endDate) return 50;
  const start = new Date(tournament.startDate).getTime();
  const end = new Date(tournament.endDate).getTime();
  const now = Date.now();
  if (now < start) return 0;
  if (now > end) return 100;
  return Math.round(((now - start) / (end - start)) * 100);
}

function getInitials(name?: string): string {
  if (!name) return '?';
  const words = name.split(/\s+/);
  if (words.length >= 2) return (words[0][0] + words[1][0]).toUpperCase();
  return name.substring(0, 2).toUpperCase();
}

function getCardTitle(t: any): string {
  if (!t) return '';
  const league = t.leagueName || '';
  const name = t.name || '';
  if (['playoffs', 'group stage', 'regular season'].includes(name.toLowerCase()))
    return league ? `${league} \u2014 ${name}` : name;
  return name;
}

function handleBannerError(e: Event, t: any) {
  const img = e.target as HTMLImageElement;
  img.style.display = 'none';
  t._bannerFailed = true;
}

function handleLogoFallbackError(e: Event, t: any) {
  const img = e.target as HTMLImageElement;
  img.style.display = 'none';
  t._logoFallbackFailed = true;
}

function handleCardLogoError(e: Event, t: any) {
  const img = e.target as HTMLImageElement;
  img.style.display = 'none';
  t._cardLogoFailed = true;
}

onServerPrefetch(async () => {
  await load();
});

onMounted(() => {
  if (tournaments.value.length === 0) load();
  else loading.value = false;
  startCarousel();
});
onUnmounted(() => stopCarousel());
</script>

<style scoped>
.championships-page {
  width: 100%;
  padding: 0.5rem 0 2rem;
  font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, 'Helvetica Neue', Arial, sans-serif;
}

/* ─── HEADER ─── */
.page-header {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  margin-bottom: 1.5rem;
  padding: 1.5rem 0 1rem;
  position: relative;
  overflow: hidden;
}

.header-left {
  display: flex;
  align-items: flex-start;
  gap: 1rem;
  position: relative;
  z-index: 1;
}

.header-trophy-bg {
  position: absolute;
  right: 0;
  top: 50%;
  transform: translateY(-50%);
  color: #B9F34A;
  pointer-events: none;
}

.header-icon {
  width: 56px;
  height: 56px;
  border-radius: 12px;
  background: #192230;
  display: flex;
  align-items: center;
  justify-content: center;
  flex-shrink: 0;
  color: #B9F34A;
}

.header-label {
  font-size: 0.6875rem;
  font-weight: 700;
  color: #B9F34A;
  letter-spacing: 0.1em;
  text-transform: uppercase;
}

.page-title {
  font-size: 2rem;
  font-weight: 800;
  color: #F2F5F8;
  margin: 0.125rem 0 0.375rem;
  line-height: 1.1;
  letter-spacing: -0.02em;
}

.page-subtitle {
  color: #A2ADBA;
  font-size: 0.9375rem;
  margin: 0;
  line-height: 1.4;
}

/* ─── GAME TABS ─── */
.games-nav {
  display: flex;
  gap: 0.5rem;
  margin-bottom: 1.5rem;
  flex-wrap: wrap;
}

.game-tab {
  display: flex;
  align-items: center;
  gap: 0.5rem;
  padding: 0.5rem 1.125rem;
  border-radius: 8px;
  background: #131923;
  color: #A2ADBA;
  font-weight: 600;
  font-size: 0.875rem;
  border: 1px solid #293241;
  cursor: pointer;
  transition: all 0.15s ease;
}

.game-tab:hover {
  background: #192230;
  color: #F2F5F8;
  border-color: #3A4555;
}

.game-tab.active {
  background: #B9F34A;
  border-color: #B9F34A;
  color: #0B0E13;
}

.game-icon { display: flex; align-items: center; }

/* ─── MAIN LAYOUT ─── */
.main-layout {
  display: grid;
  grid-template-columns: 1fr 320px;
  gap: 1.5rem;
  align-items: start;
}

/* ─── SECTION BLOCKS ─── */
.section-block {
  margin-bottom: 1.5rem;
}

.section-header {
  display: flex;
  justify-content: space-between;
  align-items: center;
  margin-bottom: 1rem;
}

.section-title {
  font-size: 1.0625rem;
  font-weight: 700;
  color: #F2F5F8;
  margin: 0;
  display: flex;
  align-items: center;
  gap: 0.5rem;
}

.section-icon { flex-shrink: 0; }

.section-link {
  font-size: 0.8125rem;
  color: #A2ADBA;
  text-decoration: none;
  font-weight: 500;
  transition: color 0.15s;
  white-space: nowrap;
}

.section-link:hover { color: #B9F34A; }

/* ─── UPCOMING CARDS (horizontal with game bg) ─── */
.upcoming-grid {
  display: flex;
  flex-direction: column;
  gap: 0.75rem;
}

.upcoming-card {
  display: flex;
  align-items: center;
  gap: 1rem;
  border: 1px solid #293241;
  border-radius: 10px;
  padding: 1rem 1.25rem;
  text-decoration: none;
  transition: border-color 0.2s, transform 0.15s, box-shadow 0.2s;
  position: relative;
  overflow: hidden;
  z-index: 0;
  background-size: cover;
  background-position: center;
}
.upcoming-card::before {
  content: '';
  position: absolute;
  inset: 0;
  background: rgba(11, 14, 19, 0.82);
  z-index: 0;
}
.upcoming-card.game-bg-csgo { background-image: url('/assets/icons/games/cs2-bg.jpg'); }
.upcoming-card.game-bg-valorant { background-image: url('/assets/icons/games/valorant-bg.jpg'); }
.upcoming-card.game-bg-lol { background-image: url('/assets/icons/games/lol-bg.jpg'); }
.upcoming-card.game-bg-dota2 { background-image: url('/assets/icons/games/dota2-bg.jpg'); }
.upcoming-card.game-bg-r6siege { background-image: url('/assets/icons/games/r6siege-bg.jpg'); }

.upcoming-bg-icon {
  position: absolute;
  right: -10px;
  top: 50%;
  transform: translateY(-50%);
  opacity: 0.06;
  pointer-events: none;
  z-index: 1;
  filter: grayscale(100%) brightness(2);
}
.upcoming-bg-icon img { width: 80px !important; height: 80px !important; }

.upcoming-card:hover {
  border-color: #3A4555;
  transform: translateX(3px);
  box-shadow: 0 4px 20px rgba(0,0,0,0.3);
}
.upcoming-card:hover::before {
  background: rgba(11, 14, 19, 0.72);
}

.upcoming-logo {
  width: 60px;
  height: 60px;
  border-radius: 12px;
  background: rgba(255,255,255,0.08);
  backdrop-filter: blur(4px);
  overflow: hidden;
  display: flex;
  align-items: center;
  z-index: 1;
  position: relative;
  justify-content: center;
  flex-shrink: 0;
  z-index: 1;
  border: 1px solid rgba(255,255,255,0.08);
}

.upcoming-logo img {
  width: 100%;
  height: 100%;
  object-fit: contain;
  padding: 6px;
}

.logo-initials {
  font-size: 0.875rem;
  font-weight: 700;
  color: #A2ADBA;
}

.logo-game-icon {
  width: 32px;
  height: 32px;
  object-fit: contain;
  opacity: 0.7;
  filter: brightness(1.2);
}

.upcoming-info {
  flex: 1;
  min-width: 0;
  z-index: 1;
  position: relative;
}

.upcoming-name {
  font-size: 0.9375rem;
  font-weight: 700;
  color: #F2F5F8;
  margin: 0 0 0.25rem;
  line-height: 1.3;
}

.upcoming-meta {
  font-size: 0.75rem;
  color: #A2ADBA;
  margin: 0 0 0.375rem;
}

.upcoming-meta span { color: #A2ADBA; }

.upcoming-details {
  display: flex;
  gap: 1rem;
  flex-wrap: wrap;
}

.upcoming-detail {
  display: flex;
  align-items: center;
  gap: 0.25rem;
  font-size: 0.75rem;
  color: #A2ADBA;
}

.upcoming-detail svg { color: #4a5568; flex-shrink: 0; }

.upcoming-right {
  display: flex;
  flex-direction: column;
  align-items: flex-end;
  z-index: 1;
  position: relative;
  gap: 0.5rem;
  flex-shrink: 0;
}

.upcoming-badge {
  font-size: 0.625rem;
  font-weight: 700;
  padding: 0.25rem 0.625rem;
  border-radius: 4px;
  text-transform: uppercase;
  letter-spacing: 0.04em;
}

.upcoming-cta {
  font-size: 0.8125rem;
  color: #A2ADBA;
  font-weight: 500;
  white-space: nowrap;
}

.upcoming-card:hover .upcoming-cta { color: #B9F34A; }

/* ─── FEATURED LARGE CARD ─── */
/* ─── CAROUSEL ─── */
.carousel-nav {
  display: flex;
  gap: 0.375rem;
  align-items: center;
}
.carousel-dot {
  width: 32px;
  height: 32px;
  border-radius: 8px;
  border: 1px solid #293241;
  background: transparent;
  cursor: pointer;
  display: flex;
  align-items: center;
  justify-content: center;
  transition: border-color 0.2s, background 0.2s;
  padding: 0;
}
.carousel-dot img { opacity: 0.4; transition: opacity 0.2s; }
.carousel-dot.active { border-color: #B9F34A; background: rgba(185,243,74,0.08); }
.carousel-dot.active img { opacity: 1; }
.carousel-dot:hover { border-color: #3A4555; }
.carousel-container { position: relative; }

.featured-card-large {
  display: block;
  text-decoration: none;
  border-radius: 12px;
  overflow: hidden;
  border: 1px solid #293241;
  transition: border-color 0.2s;
}

.featured-card-large:hover {
  border-color: #B9F34A40;
}

.featured-banner-large {
  position: relative;
  width: 100%;
  height: 280px;
  overflow: hidden;
}

.featured-banner-img {
  width: 100%;
  height: 100%;
  object-fit: cover;
}

.featured-banner-fallback {
  width: 100%;
  height: 100%;
  display: flex;
  align-items: center;
  justify-content: center;
}

.featured-fallback-logo {
  max-width: 40%;
  max-height: 40%;
  object-fit: contain;
  opacity: 0.85;
  filter: drop-shadow(0 2px 8px rgba(0,0,0,0.5));
}

.featured-fallback-initials {
  font-size: 3rem;
  font-weight: 900;
  color: rgba(255,255,255,0.08);
}
.featured-fallback-game-icon {
  width: 80px;
  height: 80px;
  object-fit: contain;
  opacity: 0.15;
}

.featured-overlay {
  position: absolute;
  inset: 0;
  background: linear-gradient(to top, rgba(11,14,19,0.95) 0%, rgba(11,14,19,0.5) 40%, transparent 100%);
}

.featured-badge {
  position: absolute;
  top: 1rem;
  left: 1rem;
  font-size: 0.625rem;
  font-weight: 700;
  padding: 0.25rem 0.75rem;
  border-radius: 4px;
  background: #B9F34A;
  color: #0B0E13;
  text-transform: uppercase;
  letter-spacing: 0.06em;
}

.featured-info-overlay {
  position: absolute;
  bottom: 0;
  left: 0;
  right: 0;
  padding: 1.5rem;
}

.featured-title-large {
  font-size: 1.5rem;
  font-weight: 800;
  color: #F2F5F8;
  margin: 0 0 0.5rem;
  line-height: 1.2;
}

.featured-desc {
  font-size: 0.875rem;
  color: #A2ADBA;
  margin: 0 0 0.75rem;
  line-height: 1.5;
}

.featured-meta-row {
  display: flex;
  gap: 1.5rem;
  align-items: center;
}

.featured-meta-item {
  display: flex;
  align-items: center;
  gap: 0.375rem;
  font-size: 0.8125rem;
  color: #A2ADBA;
}

.featured-meta-item svg { color: #4a5568; }

/* ─── SIDEBAR ─── */
.sidebar {
  display: flex;
  flex-direction: column;
  gap: 1rem;
  position: sticky;
  top: 1rem;
}

.sidebar-panel {
  background: #131923;
  border: 1px solid #293241;
  border-radius: 12px;
  padding: 1.25rem;
}

.sidebar-panel-header {
  display: flex;
  justify-content: space-between;
  align-items: center;
  margin-bottom: 0.75rem;
}

.sidebar-panel-title {
  display: flex;
  align-items: center;
  gap: 0.5rem;
  font-size: 0.9375rem;
  font-weight: 700;
  color: #F2F5F8;
  margin: 0 0 1rem;
}

.sidebar-panel-title svg { color: #A2ADBA; }

.sidebar-panel-header .sidebar-panel-title { margin-bottom: 0; }

.panel-link {
  font-size: 0.75rem;
  color: #A2ADBA;
  text-decoration: none;
  font-weight: 500;
}

.panel-link:hover { color: #B9F34A; }

/* ─── FILTER GROUPS ─── */
.filter-group {
  margin-bottom: 1rem;
}

.filter-label {
  font-size: 0.75rem;
  font-weight: 600;
  color: #A2ADBA;
  margin-bottom: 0.5rem;
  display: block;
}

.sidebar-select {
  width: 100%;
  padding: 0.5rem 2rem 0.5rem 0.75rem;
  border-radius: 8px;
  background: #192230;
  border: 1px solid #293241;
  color: #F2F5F8;
  font-size: 0.8125rem;
  font-weight: 500;
  cursor: pointer;
  outline: none;
  appearance: none;
  background-image: url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='12' height='12' viewBox='0 0 24 24' fill='none' stroke='%23A2ADBA' stroke-width='2'%3E%3Cpath d='m6 9 6 6 6-6'/%3E%3C/svg%3E");
  background-repeat: no-repeat;
  background-position: right 0.6rem center;
  transition: border-color 0.15s;
}

.sidebar-select:focus { border-color: #B9F34A; }
.sidebar-select option { background: #192230; color: #F2F5F8; }

/* ─── STATUS RADIOS ─── */
.status-radios {
  display: flex;
  flex-direction: column;
  gap: 0.375rem;
}

.status-radio {
  display: flex;
  align-items: center;
  gap: 0.5rem;
  font-size: 0.8125rem;
  color: #A2ADBA;
  cursor: pointer;
  padding: 0.25rem 0;
  transition: color 0.15s;
}

.status-radio:hover { color: #F2F5F8; }

.status-radio.active { color: #F2F5F8; font-weight: 600; }

.sr-only {
  position: absolute;
  width: 1px;
  height: 1px;
  padding: 0;
  margin: -1px;
  overflow: hidden;
  clip: rect(0,0,0,0);
  border: 0;
}

.radio-dot {
  width: 10px;
  height: 10px;
  border-radius: 50%;
  border: 2px solid #4a5568;
  transition: all 0.15s;
  flex-shrink: 0;
}

.radio-dot.active {
  border-color: #B9F34A;
  background: #B9F34A;
  box-shadow: 0 0 0 2px rgba(185,243,74,0.2);
}

.apply-filters-btn {
  width: 100%;
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 0.5rem;
  padding: 0.625rem;
  border-radius: 8px;
  background: #B9F34A;
  color: #0B0E13;
  font-weight: 700;
  font-size: 0.875rem;
  border: none;
  cursor: pointer;
  transition: background 0.15s, transform 0.1s;
  margin-top: 0.25rem;
}

.apply-filters-btn:hover { background: #a8e033; }
.apply-filters-btn:active { transform: scale(0.98); }

/* ─── GAME COUNTS ─── */
.game-counts {
  display: flex;
  flex-direction: column;
  gap: 0.125rem;
}

.game-count-row {
  display: flex;
  align-items: center;
  gap: 0.75rem;
  padding: 0.5rem 0.25rem;
  text-decoration: none;
  border-radius: 6px;
  transition: background 0.15s;
}

.game-count-row:hover { background: #19223080; }

.gc-icon {
  display: flex;
  align-items: center;
  color: #A2ADBA;
}

.gc-label {
  flex: 1;
  font-size: 0.875rem;
  font-weight: 500;
  color: #F2F5F8;
}

.gc-count {
  font-size: 0.875rem;
  font-weight: 700;
  color: #A2ADBA;
}

.gc-arrow {
  font-size: 1.25rem;
  color: #4a5568;
  font-weight: 300;
}

/* ─── CARDS GRID ─── */
.cards-grid {
  display: grid;
  grid-template-columns: repeat(2, 1fr);
  gap: 1rem;
}

.tournament-card {
  display: flex;
  flex-direction: column;
  background: #131923;
  border: 1px solid #293241;
  border-radius: 10px;
  overflow: hidden;
  text-decoration: none;
  transition: border-color 0.2s, transform 0.2s;
  min-width: 0;
}

.tournament-card:hover {
  border-color: #3A4555;
  transform: translateY(-2px);
}

.card-banner {
  position: relative;
  width: 100%;
  height: 120px;
  overflow: hidden;
  background: #0B0E13;
}

.banner-image { width: 100%; height: 100%; object-fit: cover; }

.banner-fallback {
  width: 100%;
  height: 100%;
  display: flex;
  align-items: center;
  justify-content: center;
}

.banner-fallback-logo {
  max-width: 50%;
  max-height: 50%;
  object-fit: contain;
  opacity: 0.8;
  filter: drop-shadow(0 2px 6px rgba(0,0,0,0.5));
}

.banner-fallback-initials {
  font-size: 2rem;
  font-weight: 900;
  color: rgba(255,255,255,0.08);
}
.banner-fallback-game-icon {
  width: 48px;
  height: 48px;
  object-fit: contain;
  opacity: 0.12;
}

.game-bg-csgo { background: linear-gradient(135deg, #131923 0%, #1a2540 100%); }
.game-bg-valorant { background: linear-gradient(135deg, #131923 0%, #2d1b4e 100%); }
.game-bg-lol { background: linear-gradient(135deg, #0f1d23 0%, #1a3040 100%); }
.game-bg-dota2 { background: linear-gradient(135deg, #131923 0%, #3d1f1f 100%); }
.game-bg-r6siege { background: linear-gradient(135deg, #131923 0%, #2e3d1f 100%); }

.card-badge-status {
  position: absolute;
  top: 0.5rem;
  left: 0.5rem;
  font-size: 0.6rem;
  font-weight: 700;
  padding: 0.2rem 0.5rem;
  border-radius: 4px;
  text-transform: uppercase;
  letter-spacing: 0.04em;
  z-index: 1;
}

.card-badge-tier {
  position: absolute;
  top: 0.5rem;
  right: 0.5rem;
  font-size: 0.6rem;
  font-weight: 800;
  padding: 0.2rem 0.5rem;
  border-radius: 4px;
  text-transform: uppercase;
  z-index: 1;
  backdrop-filter: blur(4px);
}

.status-ongoing { background: #DC2626; color: #fff; }
.status-upcoming { background: #2563EB; color: #fff; }
.status-finished { background: #4a5568; color: #cbd5e0; }
.status-cancelled { background: #374151; color: #9CA3AF; }

.tier-s { background: rgba(236,201,75,0.2); color: #ECC94B; border: 1px solid rgba(236,201,75,0.3); }
.tier-a { background: rgba(183,148,244,0.2); color: #B794F4; border: 1px solid rgba(183,148,244,0.3); }
.tier-b { background: rgba(99,179,237,0.2); color: #63B3ED; border: 1px solid rgba(99,179,237,0.3); }
.tier-c { background: rgba(104,211,145,0.2); color: #68D391; border: 1px solid rgba(104,211,145,0.3); }
.tier-d { background: rgba(160,174,192,0.15); color: #A0AEC0; border: 1px solid rgba(160,174,192,0.2); }

.progress-bar {
  position: absolute;
  bottom: 0;
  left: 0;
  right: 0;
  height: 3px;
  background: rgba(255,255,255,0.08);
}

.progress-fill {
  height: 100%;
  background: #B9F34A;
  transition: width 0.3s ease;
}

.card-info {
  padding: 0.75rem;
  display: flex;
  flex-direction: column;
  gap: 0.5rem;
  flex: 1;
}

.card-info-top {
  display: flex;
  align-items: flex-start;
  gap: 0.5rem;
}

.card-logo {
  width: 32px;
  height: 32px;
  border-radius: 6px;
  background: #192230;
  overflow: hidden;
  display: flex;
  align-items: center;
  justify-content: center;
  flex-shrink: 0;
}

.card-logo img { width: 100%; height: 100%; object-fit: contain; }

.logo-initials-sm { font-size: 0.625rem; font-weight: 700; color: #A2ADBA; }
.logo-game-icon-sm { width: 22px; height: 22px; object-fit: contain; opacity: 0.6; }

.card-title-area { flex: 1; min-width: 0; }

.card-title {
  font-size: 0.8125rem;
  font-weight: 700;
  color: #F2F5F8;
  margin: 0;
  line-height: 1.3;
  display: -webkit-box;
  -webkit-line-clamp: 2;
  -webkit-box-orient: vertical;
  overflow: hidden;
}

.card-subtitle {
  font-size: 0.6875rem;
  color: #A2ADBA;
  margin: 0.125rem 0 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.card-game { font-weight: 600; color: #B9F34A; }
.card-org { color: #A2ADBA; }

.card-details {
  display: flex;
  flex-direction: column;
  gap: 0.25rem;
}

.card-date-row,
.card-location-row {
  display: flex;
  align-items: center;
  gap: 0.25rem;
  font-size: 0.6875rem;
  color: #A2ADBA;
}

.card-date-row svg,
.card-location-row svg { color: #4a5568; flex-shrink: 0; }

.card-location-row span { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }

.card-footer {
  display: flex;
  align-items: center;
  gap: 0.5rem;
  flex-wrap: wrap;
  padding-top: 0.5rem;
  border-top: 1px solid #293241;
  margin-top: auto;
}

.card-prize { font-size: 0.75rem; font-weight: 700; }
.card-prize.prize-money { color: #ECC94B; }
.card-prize.prize-slot { color: #63B3ED; }
.card-teams { font-size: 0.6875rem; color: #A2ADBA; }

.card-format {
  font-size: 0.5625rem;
  font-weight: 700;
  padding: 0.125rem 0.375rem;
  border-radius: 3px;
  text-transform: uppercase;
  margin-left: auto;
}

.format-lan { background: rgba(185,243,74,0.1); color: #B9F34A; border: 1px solid rgba(185,243,74,0.2); }
.format-online { background: rgba(99,179,237,0.1); color: #63B3ED; border: 1px solid rgba(99,179,237,0.2); }

/* ─── SKELETON ─── */
.skeleton-card {
  border-radius: 10px;
  overflow: hidden;
  background: #131923;
  border: 1px solid #293241;
}

.skeleton-banner {
  height: 120px;
  background: linear-gradient(90deg, #192230 25%, #293241 50%, #192230 75%);
  background-size: 200% 100%;
  animation: shimmer 1.5s infinite;
}

.skeleton-body {
  padding: 0.75rem;
  display: flex;
  flex-direction: column;
  gap: 0.5rem;
}

.skeleton-line {
  height: 12px;
  border-radius: 4px;
  background: linear-gradient(90deg, #192230 25%, #293241 50%, #192230 75%);
  background-size: 200% 100%;
  animation: shimmer 1.5s infinite;
}

.skeleton-line.w60 { width: 60%; }
.skeleton-line.w80 { width: 80%; }
.skeleton-line.w40 { width: 40%; }

@keyframes shimmer {
  0% { background-position: 200% 0; }
  100% { background-position: -200% 0; }
}

/* ─── EMPTY STATE ─── */
.empty-state {
  text-align: center;
  padding: 3rem 2rem;
  color: #A2ADBA;
}

.empty-icon { color: #293241; margin-bottom: 1rem; }

.empty-state h3 {
  color: #F2F5F8;
  margin: 0 0 0.5rem;
  font-size: 1.125rem;
  font-weight: 700;
}

.empty-state p { margin: 0 0 1rem; font-size: 0.875rem; }

.clear-filters-btn {
  padding: 0.5rem 1.5rem;
  border-radius: 8px;
  background: #192230;
  border: 1px solid #293241;
  color: #B9F34A;
  font-weight: 600;
  font-size: 0.875rem;
  cursor: pointer;
  transition: all 0.15s;
}

.clear-filters-btn:hover {
  background: #293241;
  border-color: #B9F34A40;
}

/* ─── PAGINATION ─── */
.pagination {
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 0.375rem;
  margin-top: 1.5rem;
  padding: 1rem 0;
}
.page-btn {
  padding: 0.5rem 0.875rem;
  border: 1px solid #293241;
  border-radius: 8px;
  background: transparent;
  color: #A2ADBA;
  font-size: 0.8125rem;
  cursor: pointer;
  transition: all 0.2s;
}
.page-btn:hover:not(:disabled) { border-color: #3A4555; color: #fff; }
.page-btn.active { background: #B9F34A; color: #0B0E13; border-color: #B9F34A; font-weight: 700; }
.page-btn:disabled { opacity: 0.3; cursor: not-allowed; }
.page-ellipsis { color: #4A5568; padding: 0 0.25rem; }
.results-count { font-weight: 400; color: #4A5568; font-size: 0.875rem; }

/* ─── RESPONSIVE ─── */
@media (max-width: 1024px) {
  .main-layout {
    grid-template-columns: 1fr;
  }

  .sidebar {
    position: static;
    display: grid;
    grid-template-columns: repeat(2, 1fr);
    gap: 1rem;
  }
}

@media (max-width: 767px) {
  .championships-page { padding: 0 0 1.5rem; }

  .page-header { padding: 1rem 0; }
  .header-left { flex-direction: column; gap: 0.75rem; }
  .header-trophy-bg { display: none; }
  .page-title { font-size: 1.5rem; }

  .games-nav {
    overflow-x: auto;
    flex-wrap: nowrap;
    padding-bottom: 0.25rem;
    -webkit-overflow-scrolling: touch;
    scrollbar-width: none;
  }
  .games-nav::-webkit-scrollbar { display: none; }
  .game-tab { flex-shrink: 0; font-size: 0.8125rem; padding: 0.4375rem 0.875rem; }

  .upcoming-card {
    flex-direction: column;
    align-items: flex-start;
    gap: 0.75rem;
  }

  .upcoming-right {
    flex-direction: row;
    width: 100%;
    justify-content: space-between;
    align-items: center;
  }

  .featured-banner-large { height: 200px; }
  .featured-title-large { font-size: 1.125rem; }

  .cards-grid { grid-template-columns: 1fr; }

  .sidebar {
    grid-template-columns: 1fr;
  }

  .section-header { flex-direction: column; align-items: flex-start; gap: 0.5rem; }
}
</style>
