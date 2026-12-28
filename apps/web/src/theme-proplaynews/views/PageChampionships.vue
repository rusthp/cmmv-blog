<template>
  <div class="championships-page">
    <!-- HEADER -->
    <div class="page-header">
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
        <p class="page-subtitle">Acompanhe os principais torneios e competições de esports ao redor do mundo.</p>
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
      >{{ g.label }}</button>
    </div>

    <!-- SEARCH + FILTERS ROW -->
    <div class="filters-row">
      <div class="search-box">
        <svg class="search-icon" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
          <circle cx="11" cy="11" r="8" /><path d="m21 21-4.3-4.3" />
        </svg>
        <input
          v-model="searchQuery"
          type="text"
          placeholder="Buscar campeonato..."
          class="search-input"
        />
      </div>
      <div class="filter-selects">
        <select v-model="activeRegion" class="filter-select" @change="onFilterChange">
          <option v-for="r in regions" :key="r.value" :value="r.value">{{ r.label }}</option>
        </select>
        <select v-model="activeTier" class="filter-select">
          <option v-for="t in tiers" :key="t.value" :value="t.value">{{ t.label }}</option>
        </select>
        <select v-model="activeFormat" class="filter-select">
          <option value="all">Formato: Todos</option>
          <option value="lan">LAN</option>
          <option value="online">Online</option>
        </select>
      </div>
    </div>

    <!-- STATUS TABS -->
    <div class="status-tabs-container">
      <div class="status-tabs">
        <button
          v-for="tab in statusTabs"
          :key="tab.value"
          class="status-tab"
          :class="{ active: activeStatus === tab.value }"
          @click="setStatus(tab.value)"
        >
          {{ tab.label }}
          <span class="tab-count" :class="{ active: activeStatus === tab.value }">{{ getCount(tab.value) }}</span>
        </button>
      </div>
    </div>

    <!-- FEATURED SECTION -->
    <div v-if="featuredTournaments.length > 0 && activeStatus === 'all' && !searchQuery" class="featured-section">
      <h2 class="section-heading">Campeonatos em Destaque</h2>
      <div class="featured-grid">
        <a
          v-for="ft in featuredTournaments.slice(0, 3)"
          :key="ft.id"
          :href="`/campeonatos/${ft.slug}`"
          class="featured-card"
        >
          <div class="featured-banner">
            <img
              v-if="ft.bannerUrl"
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
              <span v-else class="featured-fallback-initials">{{ getInitials(ft.name) }}</span>
            </div>
            <div class="featured-overlay"></div>
            <div class="featured-badges">
              <span class="badge-status" :class="`status-${ft.status}`">{{ statusLabel(ft.status) }}</span>
              <span v-if="ft.tier" class="badge-tier" :class="`tier-${ft.tier.toLowerCase()}`">Tier {{ ft.tier.toUpperCase() }}</span>
            </div>
            <div class="featured-info-overlay">
              <span class="featured-game-tag">{{ getGameLabel(ft.game) }}</span>
              <h3 class="featured-title">{{ getCardTitle(ft) }}</h3>
              <div class="featured-meta">
                <span v-if="ft.leagueName" class="featured-org">{{ ft.leagueName }}</span>
                <span class="featured-date">{{ formatCardDate(ft.startDate, ft.endDate) }}</span>
              </div>
              <div class="featured-stats">
                <span v-if="ft.prizePool" class="featured-prize">{{ formatPrizePool(ft.prizePool) }}</span>
                <span v-if="getTeamCount(ft) > 0" class="featured-teams">{{ getTeamCount(ft) }} equipes</span>
                <span class="featured-format">{{ ft.online ? 'Online' : 'LAN' }}</span>
              </div>
            </div>
          </div>
        </a>
      </div>
    </div>

    <!-- LOADING -->
    <div v-if="loading" class="cards-grid-loading">
      <div v-for="n in 9" :key="n" class="skeleton-card">
        <div class="skeleton-banner"></div>
        <div class="skeleton-body">
          <div class="skeleton-line w60"></div>
          <div class="skeleton-line w80"></div>
          <div class="skeleton-line w40"></div>
        </div>
      </div>
    </div>

    <!-- EMPTY STATE -->
    <div v-else-if="displayTournaments.length === 0" class="empty-state">
      <svg class="empty-icon" width="48" height="48" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round">
        <path d="M6 9H4.5a2.5 2.5 0 0 1 0-5H6" /><path d="M18 9h1.5a2.5 2.5 0 0 0 0-5H18" />
        <path d="M4 22h16" /><path d="M10 14.66V17c0 .55-.47.98-.97 1.21C7.85 18.75 7 20.24 7 22" />
        <path d="M14 14.66V17c0 .55.47.98.97 1.21C16.15 18.75 17 20.24 17 22" />
        <path d="M18 2H6v7a6 6 0 0 0 12 0V2Z" />
      </svg>
      <h3>Nenhum campeonato encontrado</h3>
      <p>Nenhum campeonato encontrado com os filtros selecionados.</p>
      <button v-if="hasActiveFilters" class="clear-filters-btn" @click="clearAllFilters">Limpar filtros</button>
    </div>

    <!-- CARDS GRID -->
    <div v-else class="cards-grid">
      <a
        v-for="t in displayTournaments"
        :key="t.id"
        :href="`/campeonatos/${t.slug}`"
        class="tournament-card"
      >
        <!-- Banner -->
        <div class="card-banner">
          <img
            v-if="t.bannerUrl && !t._bannerFailed"
            :src="t.bannerUrl"
            :alt="t.name"
            class="banner-image"
            loading="lazy"
            @error="handleBannerError($event, t)"
          />
          <div
            v-if="!t.bannerUrl || t._bannerFailed"
            class="banner-fallback"
            :class="`game-bg-${t.game}`"
          >
            <img
              v-if="(t.leagueLogo || t.logoUrl) && !t._logoFallbackFailed"
              :src="t.leagueLogo || t.logoUrl"
              class="banner-fallback-logo"
              loading="lazy"
              @error="handleLogoFallbackError($event, t)"
            />
            <span v-else class="banner-fallback-initials">{{ getInitials(t.name) }}</span>
          </div>

          <!-- Status badge (top-left) -->
          <span class="card-badge-status" :class="`status-${t.status}`">{{ statusLabel(t.status) }}</span>

          <!-- Tier badge (top-right) -->
          <span v-if="t.tier" class="card-badge-tier" :class="`tier-${t.tier.toLowerCase()}`">{{ t.tier.toUpperCase() }}</span>

          <!-- Progress bar for ongoing -->
          <div v-if="t.status === 'ongoing'" class="progress-bar">
            <div class="progress-fill" :style="{ width: getProgress(t) + '%' }"></div>
          </div>
        </div>

        <!-- Info -->
        <div class="card-info">
          <div class="card-info-top">
            <div class="card-logo">
              <img
                v-if="t.logoUrl && !t._cardLogoFailed"
                :src="t.logoUrl"
                :alt="t.name"
                @error="handleCardLogoError($event, t)"
              />
              <span v-else class="logo-initials">{{ getInitials(t.name) }}</span>
            </div>
            <div class="card-title-area">
              <h3 class="card-title">{{ getCardTitle(t) }}</h3>
              <p class="card-subtitle">
                <span class="card-game">{{ getGameLabel(t.game) }}</span>
                <span v-if="t.leagueName" class="card-org"> &middot; {{ t.leagueName }}</span>
              </p>
            </div>
          </div>

          <div class="card-details">
            <div class="card-date-row">
              <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect width="18" height="18" x="3" y="4" rx="2" ry="2" /><line x1="16" x2="16" y1="2" y2="6" /><line x1="8" x2="8" y1="2" y2="6" /><line x1="3" x2="21" y1="10" y2="10" /></svg>
              <span>{{ formatCardDate(t.startDate, t.endDate) }}</span>
            </div>
            <div v-if="t.location" class="card-location-row">
              <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M20 10c0 6-8 12-8 12s-8-6-8-12a8 8 0 0 1 16 0Z" /><circle cx="12" cy="10" r="3" /></svg>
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
  </div>
</template>

<script setup lang="ts">
import { ref, computed, onMounted, onServerPrefetch, watch, reactive } from 'vue';
import { useHead } from '@unhead/vue';

const isSSR_seo = import.meta.env.SSR;
useHead({
  title: 'Campeonatos — ProPlay News',
  meta: [
    { name: 'description', content: 'Calendario completo de campeonatos e torneios de esports: CS2, Valorant, League of Legends, Dota 2 e Rainbow 6.' },
    { property: 'og:type', content: 'website' },
    { property: 'og:title', content: 'Campeonatos — ProPlay News' },
    { property: 'og:description', content: 'Torneios e campeonatos de esports ao vivo e futuros.' },
    { name: 'twitter:card', content: 'summary' },
  ],
  link: [{ rel: 'canonical', href: `${isSSR_seo ? (import.meta.env.VITE_WEBSITE_URL || '') : window.location.origin}/campeonatos` }]
});

const isSSR = import.meta.env.SSR;
const apiBase = isSSR ? (import.meta.env.VITE_API_URL || 'http://localhost:5000') : '';

const games = [
  { label: 'Todos', value: 'all' },
  { label: 'CS2', value: 'csgo' },
  { label: 'Valorant', value: 'valorant' },
  { label: 'LoL', value: 'lol' },
  { label: 'Dota 2', value: 'dota2' },
  { label: 'R6', value: 'r6siege' },
];

const statusTabs = [
  { label: 'Todos', value: 'all' },
  { label: 'Ao vivo', value: 'ongoing' },
  { label: 'Proximos', value: 'upcoming' },
  { label: 'Encerrados', value: 'finished' },
];

const regions = [
  { label: 'Regiao: Todas', value: 'all' },
  { label: 'Brasil', value: 'BR' },
  { label: 'America do Sul', value: 'SA' },
  { label: 'Europa', value: 'EU' },
  { label: 'America do Norte', value: 'NA' },
  { label: 'Asia-Pacifico', value: 'APAC' },
];

const tiers = [
  { label: 'Tier: Todos', value: 'all' },
  { label: 'Tier S', value: 's' },
  { label: 'Tier A', value: 'a' },
  { label: 'Tier B', value: 'b' },
  { label: 'Tier C', value: 'c' },
  { label: 'Tier D', value: 'd' },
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

const hasActiveFilters = computed(() =>
  activeGame.value !== 'all' ||
  activeStatus.value !== 'all' ||
  activeRegion.value !== 'all' ||
  activeTier.value !== 'all' ||
  activeFormat.value !== 'all' ||
  searchQuery.value.length > 0
);

const filteredTournaments = computed(() => {
  let list = tournaments.value;

  if (activeTier.value !== 'all') {
    list = list.filter((t: any) => (t.tier || '').toLowerCase() === activeTier.value);
  }

  if (activeFormat.value !== 'all') {
    list = list.filter((t: any) =>
      activeFormat.value === 'online' ? t.online : !t.online
    );
  }

  if (searchQuery.value.trim()) {
    const q = searchQuery.value.trim().toLowerCase();
    list = list.filter((t: any) =>
      (t.name || '').toLowerCase().includes(q) ||
      (t.leagueName || '').toLowerCase().includes(q)
    );
  }

  return list;
});

const featuredTournaments = computed(() =>
  tournaments.value.filter((t: any) => t.featured && (t.status === 'ongoing' || t.status === 'upcoming'))
);

const displayTournaments = computed(() => filteredTournaments.value);

function getCount(status: string): number {
  if (status === 'all') return statusCounts.value.all || 0;
  return statusCounts.value[status] || 0;
}

function onFilterChange() {}

watch([activeGame, activeStatus, activeRegion], () => {
  load();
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

    await updateAllStatusCounts();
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

function getGameLabel(gameSlug: string): string {
  const map: Record<string, string> = {
    csgo: 'CS2', valorant: 'Valorant', lol: 'LoL', dota2: 'Dota 2', r6siege: 'R6',
  };
  return map[gameSlug] || gameSlug;
}

function statusLabel(status: string): string {
  const map: Record<string, string> = {
    ongoing: 'Ao vivo', upcoming: 'Proximo', finished: 'Encerrado', cancelled: 'Cancelado',
  };
  return map[status] || status;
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

  if (sYear === eYear && sMonth === eMonth) return `${sDay}\u2013${eDay} ${sMonth} ${sYear}`;
  if (sYear === eYear) return `${sDay} ${sMonth} \u2013 ${eDay} ${eMonth} ${sYear}`;
  return `${sDay} ${sMonth} ${sYear} \u2013 ${eDay} ${eMonth} ${eYear}`;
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
  if (['playoffs', 'group stage', 'regular season'].includes(name.toLowerCase())) {
    return league ? `${league} \u2014 ${name}` : name;
  }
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
});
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
  gap: 1rem;
  margin-bottom: 2rem;
  padding: 1.5rem 0 1rem;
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
  margin-bottom: 1.25rem;
  flex-wrap: wrap;
}

.game-tab {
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

/* ─── FILTERS ROW ─── */
.filters-row {
  display: flex;
  gap: 0.75rem;
  margin-bottom: 1.25rem;
  align-items: center;
  flex-wrap: wrap;
}

.search-box {
  position: relative;
  flex: 1;
  min-width: 200px;
}

.search-icon {
  position: absolute;
  left: 0.75rem;
  top: 50%;
  transform: translateY(-50%);
  color: #A2ADBA;
  pointer-events: none;
}

.search-input {
  width: 100%;
  padding: 0.5rem 0.75rem 0.5rem 2.25rem;
  border-radius: 8px;
  background: #131923;
  border: 1px solid #293241;
  color: #F2F5F8;
  font-size: 0.875rem;
  outline: none;
  transition: border-color 0.15s;
}

.search-input::placeholder { color: #4a5568; }
.search-input:focus { border-color: #B9F34A; }

.filter-selects {
  display: flex;
  gap: 0.5rem;
  flex-wrap: wrap;
}

.filter-select {
  padding: 0.5rem 2rem 0.5rem 0.75rem;
  border-radius: 8px;
  background: #131923;
  border: 1px solid #293241;
  color: #A2ADBA;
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

.filter-select:focus { border-color: #B9F34A; }
.filter-select option { background: #131923; color: #F2F5F8; }

/* ─── STATUS TABS ─── */
.status-tabs-container {
  border-bottom: 1px solid #293241;
  margin-bottom: 1.5rem;
}

.status-tabs {
  display: flex;
  gap: 0;
}

.status-tab {
  background: transparent;
  border: none;
  color: #A2ADBA;
  font-weight: 600;
  font-size: 0.8125rem;
  cursor: pointer;
  padding: 0.75rem 1.25rem;
  position: relative;
  display: flex;
  align-items: center;
  gap: 0.5rem;
  transition: color 0.15s;
  text-transform: uppercase;
  letter-spacing: 0.04em;
  white-space: nowrap;
}

.status-tab:hover { color: #F2F5F8; }

.status-tab.active { color: #B9F34A; }

.status-tab.active::after {
  content: '';
  position: absolute;
  bottom: -1px;
  left: 0;
  right: 0;
  height: 2px;
  background: #B9F34A;
}

.tab-count {
  background: #192230;
  color: #A2ADBA;
  font-size: 0.6875rem;
  padding: 0.125rem 0.5rem;
  border-radius: 999px;
  font-weight: 600;
}

.tab-count.active {
  background: rgba(185, 243, 74, 0.15);
  color: #B9F34A;
}

/* ─── SECTION HEADING ─── */
.section-heading {
  font-size: 1rem;
  font-weight: 700;
  color: #F2F5F8;
  margin: 0 0 1rem;
}

/* ─── FEATURED SECTION ─── */
.featured-section {
  margin-bottom: 2rem;
}

.featured-grid {
  display: grid;
  grid-template-columns: repeat(3, 1fr);
  gap: 1rem;
}

.featured-card {
  display: block;
  text-decoration: none;
  border-radius: 10px;
  overflow: hidden;
  border: 1px solid #293241;
  transition: border-color 0.2s, transform 0.2s;
}

.featured-card:hover {
  border-color: #B9F34A40;
  transform: translateY(-2px);
}

.featured-banner {
  position: relative;
  width: 100%;
  height: 200px;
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
  max-width: 50%;
  max-height: 50%;
  object-fit: contain;
  opacity: 0.85;
  filter: drop-shadow(0 2px 8px rgba(0,0,0,0.5));
}

.featured-fallback-initials {
  font-size: 2.5rem;
  font-weight: 900;
  color: rgba(255,255,255,0.08);
  letter-spacing: 0.1em;
}

.featured-overlay {
  position: absolute;
  inset: 0;
  background: linear-gradient(to top, rgba(11,14,19,0.95) 0%, rgba(11,14,19,0.4) 50%, transparent 100%);
}

.featured-badges {
  position: absolute;
  top: 0.75rem;
  left: 0.75rem;
  display: flex;
  gap: 0.375rem;
}

.featured-info-overlay {
  position: absolute;
  bottom: 0;
  left: 0;
  right: 0;
  padding: 1rem;
}

.featured-game-tag {
  font-size: 0.6875rem;
  font-weight: 700;
  color: #B9F34A;
  text-transform: uppercase;
  letter-spacing: 0.06em;
}

.featured-title {
  font-size: 1.0625rem;
  font-weight: 700;
  color: #F2F5F8;
  margin: 0.25rem 0 0.375rem;
  line-height: 1.3;
  display: -webkit-box;
  -webkit-line-clamp: 2;
  -webkit-box-orient: vertical;
  overflow: hidden;
}

.featured-meta {
  display: flex;
  gap: 0.5rem;
  align-items: center;
  font-size: 0.75rem;
  color: #A2ADBA;
  margin-bottom: 0.5rem;
}

.featured-org { font-weight: 600; }

.featured-stats {
  display: flex;
  gap: 0.75rem;
  align-items: center;
  font-size: 0.75rem;
}

.featured-prize { color: #ECC94B; font-weight: 700; }
.featured-teams { color: #A2ADBA; }
.featured-format { color: #A2ADBA; opacity: 0.7; }

/* ─── CARDS GRID ─── */
.cards-grid {
  display: grid;
  grid-template-columns: repeat(3, 1fr);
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

/* ─── CARD BANNER ─── */
.card-banner {
  position: relative;
  width: 100%;
  height: 140px;
  overflow: hidden;
  background: #0B0E13;
}

.banner-image {
  width: 100%;
  height: 100%;
  object-fit: cover;
}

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
  letter-spacing: 0.1em;
}

/* Game-specific banner backgrounds */
.game-bg-csgo { background: linear-gradient(135deg, #131923 0%, #1a2540 100%); }
.game-bg-valorant { background: linear-gradient(135deg, #131923 0%, #2d1b4e 100%); }
.game-bg-lol { background: linear-gradient(135deg, #0f1d23 0%, #1a3040 100%); }
.game-bg-dota2 { background: linear-gradient(135deg, #131923 0%, #3d1f1f 100%); }
.game-bg-r6siege { background: linear-gradient(135deg, #131923 0%, #2e3d1f 100%); }

/* ─── CARD BADGES ─── */
.card-badge-status {
  position: absolute;
  top: 0.625rem;
  left: 0.625rem;
  font-size: 0.625rem;
  font-weight: 700;
  padding: 0.2rem 0.5rem;
  border-radius: 4px;
  text-transform: uppercase;
  letter-spacing: 0.04em;
  z-index: 1;
}

.card-badge-tier {
  position: absolute;
  top: 0.625rem;
  right: 0.625rem;
  font-size: 0.625rem;
  font-weight: 800;
  padding: 0.2rem 0.5rem;
  border-radius: 4px;
  text-transform: uppercase;
  letter-spacing: 0.04em;
  z-index: 1;
  backdrop-filter: blur(4px);
}

.badge-status, .status-ongoing { background: #DC2626; color: #fff; }
.status-upcoming { background: #2563EB; color: #fff; }
.status-finished { background: #4a5568; color: #cbd5e0; }
.status-cancelled { background: #374151; color: #9CA3AF; }

.badge-tier, .tier-s { background: rgba(236,201,75,0.2); color: #ECC94B; border: 1px solid rgba(236,201,75,0.3); }
.tier-a { background: rgba(183,148,244,0.2); color: #B794F4; border: 1px solid rgba(183,148,244,0.3); }
.tier-b { background: rgba(99,179,237,0.2); color: #63B3ED; border: 1px solid rgba(99,179,237,0.3); }
.tier-c { background: rgba(104,211,145,0.2); color: #68D391; border: 1px solid rgba(104,211,145,0.3); }
.tier-d { background: rgba(160,174,192,0.15); color: #A0AEC0; border: 1px solid rgba(160,174,192,0.2); }

/* ─── PROGRESS BAR ─── */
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

/* ─── CARD INFO ─── */
.card-info {
  padding: 0.875rem;
  display: flex;
  flex-direction: column;
  gap: 0.625rem;
  flex: 1;
}

.card-info-top {
  display: flex;
  align-items: flex-start;
  gap: 0.625rem;
}

.card-logo {
  width: 36px;
  height: 36px;
  border-radius: 6px;
  background: #192230;
  overflow: hidden;
  display: flex;
  align-items: center;
  justify-content: center;
  flex-shrink: 0;
}

.card-logo img {
  width: 100%;
  height: 100%;
  object-fit: contain;
}

.logo-initials {
  font-size: 0.6875rem;
  font-weight: 700;
  color: #A2ADBA;
}

.card-title-area {
  flex: 1;
  min-width: 0;
}

.card-title {
  font-size: 0.875rem;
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
  font-size: 0.75rem;
  color: #A2ADBA;
  margin: 0.125rem 0 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.card-game { font-weight: 600; color: #B9F34A; }
.card-org { color: #A2ADBA; }

/* ─── CARD DETAILS ─── */
.card-details {
  display: flex;
  flex-direction: column;
  gap: 0.25rem;
}

.card-date-row,
.card-location-row {
  display: flex;
  align-items: center;
  gap: 0.375rem;
  font-size: 0.75rem;
  color: #A2ADBA;
}

.card-date-row svg,
.card-location-row svg {
  color: #4a5568;
  flex-shrink: 0;
}

.card-location-row span {
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

/* ─── CARD FOOTER ─── */
.card-footer {
  display: flex;
  align-items: center;
  gap: 0.625rem;
  flex-wrap: wrap;
  padding-top: 0.5rem;
  border-top: 1px solid #293241;
  margin-top: auto;
}

.card-prize {
  font-size: 0.8125rem;
  font-weight: 700;
}

.card-prize.prize-money { color: #ECC94B; }
.card-prize.prize-slot { color: #63B3ED; }

.card-teams {
  font-size: 0.75rem;
  color: #A2ADBA;
  font-weight: 500;
}

.card-format {
  font-size: 0.625rem;
  font-weight: 700;
  padding: 0.15rem 0.4rem;
  border-radius: 3px;
  text-transform: uppercase;
  letter-spacing: 0.04em;
  margin-left: auto;
}

.format-lan {
  background: rgba(185,243,74,0.1);
  color: #B9F34A;
  border: 1px solid rgba(185,243,74,0.2);
}

.format-online {
  background: rgba(99,179,237,0.1);
  color: #63B3ED;
  border: 1px solid rgba(99,179,237,0.2);
}

/* ─── LOADING ─── */
.cards-grid-loading {
  display: grid;
  grid-template-columns: repeat(3, 1fr);
  gap: 1rem;
}

.skeleton-card {
  border-radius: 10px;
  overflow: hidden;
  background: #131923;
  border: 1px solid #293241;
}

.skeleton-banner {
  height: 140px;
  background: linear-gradient(90deg, #192230 25%, #293241 50%, #192230 75%);
  background-size: 200% 100%;
  animation: shimmer 1.5s infinite;
}

.skeleton-body {
  padding: 0.875rem;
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
  padding: 4rem 2rem;
  color: #A2ADBA;
}

.empty-icon {
  color: #293241;
  margin-bottom: 1rem;
}

.empty-state h3 {
  color: #F2F5F8;
  margin: 0 0 0.5rem;
  font-size: 1.125rem;
  font-weight: 700;
}

.empty-state p {
  margin: 0 0 1.25rem;
  font-size: 0.875rem;
}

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

/* ─── RESPONSIVE ─── */
@media (max-width: 1199px) {
  .cards-grid,
  .cards-grid-loading,
  .featured-grid {
    grid-template-columns: repeat(2, 1fr);
  }
}

@media (max-width: 767px) {
  .championships-page {
    padding: 0 0 1.5rem;
  }

  .page-header {
    flex-direction: column;
    gap: 0.75rem;
    padding: 1rem 0;
  }

  .page-title { font-size: 1.5rem; }

  .games-nav {
    overflow-x: auto;
    flex-wrap: nowrap;
    padding-bottom: 0.25rem;
    -webkit-overflow-scrolling: touch;
    scrollbar-width: none;
  }
  .games-nav::-webkit-scrollbar { display: none; }
  .game-tab { flex-shrink: 0; }

  .filters-row {
    flex-direction: column;
    gap: 0.5rem;
  }

  .search-box { min-width: unset; }

  .filter-selects {
    width: 100%;
  }

  .filter-select {
    flex: 1;
    min-width: 0;
  }

  .status-tabs {
    overflow-x: auto;
    scrollbar-width: none;
    -webkit-overflow-scrolling: touch;
  }
  .status-tabs::-webkit-scrollbar { display: none; }
  .status-tab { flex-shrink: 0; }

  .cards-grid,
  .cards-grid-loading,
  .featured-grid {
    grid-template-columns: 1fr;
  }

  .featured-banner { height: 160px; }
}
</style>
