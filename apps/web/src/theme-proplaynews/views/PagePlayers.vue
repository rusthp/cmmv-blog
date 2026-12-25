<template>
  <div class="players-page">
    <!-- Page Header -->
    <div class="page-header">
      <h1 class="page-title">Ranking de Jogadores</h1>
      <p class="page-subtitle">Os melhores jogadores profissionais de esports do mundo.</p>
    </div>

    <!-- Filters -->
    <div class="filters-bar">
      <!-- Game Tabs -->
      <div class="filter-group">
        <button v-for="g in gameTabs" :key="g.value" class="game-tab"
          :class="{ active: activeGame === g.value }" @click="activeGame = g.value; activeRole = 'all'; loadPlayers()">
          {{ g.label }}
        </button>
      </div>

      <div class="filter-divider"></div>

      <!-- Role Filter (only for games with role data) -->
      <div v-if="hasRoles" class="filter-dropdown" @click="showRoleMenu = !showRoleMenu" ref="roleDropdownRef">
        <span class="filter-label">Funcao:</span>
        <span class="filter-value">{{ activeRole === 'all' ? 'Todas' : roleLabel(activeRole) }}</span>
        <svg width="10" height="6" viewBox="0 0 10 6" fill="none"><path d="M1 1l4 4 4-4" stroke="#9ca3af" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"/></svg>
        <div v-if="showRoleMenu" class="dropdown-menu">
          <button v-for="r in roleTabs" :key="r" class="dropdown-item"
            :class="{ active: activeRole === r }" @click.stop="activeRole = r; showRoleMenu = false; loadPlayers()">
            {{ r === 'all' ? 'Todas' : roleLabel(r) }}
          </button>
        </div>
      </div>

      <!-- Region Filter -->
      <div class="filter-dropdown" @click="showRegionMenu = !showRegionMenu" ref="regionDropdownRef">
        <span class="filter-label">Regiao:</span>
        <span class="filter-value">{{ activeRegion || 'Global' }}</span>
        <svg width="10" height="6" viewBox="0 0 10 6" fill="none"><path d="M1 1l4 4 4-4" stroke="#9ca3af" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"/></svg>
        <div v-if="showRegionMenu" class="dropdown-menu">
          <button v-for="r in regionOptions" :key="r.value" class="dropdown-item"
            :class="{ active: activeRegion === r.value }" @click.stop="activeRegion = r.value; showRegionMenu = false; loadPlayers()">
            {{ r.label }}
          </button>
        </div>
      </div>

      <!-- Search -->
      <div class="search-box">
        <input v-model="searchQuery" @input="debouncedSearch" type="text"
          placeholder="Buscar jogador, time..." class="search-input" />
      </div>
    </div>

    <!-- Loading -->
    <div v-if="loading" class="loading-state">
      <div class="skeleton-table">
        <div v-for="n in 12" :key="n" class="skeleton-row"></div>
      </div>
    </div>

    <!-- Empty -->
    <div v-else-if="players.length === 0" class="empty-state">
      <h3>Nenhum jogador encontrado</h3>
      <p>Tente alterar os filtros ou aguarde a sincronizacao.</p>
    </div>

    <!-- Player Rankings Table -->
    <div v-else class="rankings-container">
      <div class="table-wrap">
        <table class="rankings-table">
          <thead>
            <tr>
              <th class="col-rank">#</th>
              <th class="col-avatar"></th>
              <th class="col-player">Jogador</th>
              <th class="col-team">Time</th>
              <th class="col-game">Jogo</th>
              <th class="col-status">Status</th>
            </tr>
          </thead>
          <tbody>
            <tr v-for="(p, idx) in players" :key="p.id" class="player-row"
              @click="goToPlayer(p.slug)">
              <td class="col-rank">
                <span class="rank-num" :class="{ 'rank-gold': rankOffset + idx === 0, 'rank-sky': rankOffset + idx > 0 }">{{ rankOffset + idx + 1 }}</span>
              </td>
              <td class="col-avatar">
                <div class="avatar-wrap">
                  <img v-if="p.imageUrl" :src="p.imageUrl" :alt="p.nickname" loading="lazy" @error="p.imageUrl = ''" />
                  <span v-else class="avatar-initials">{{ getInitials(p.nickname) }}</span>
                </div>
              </td>
              <td class="col-player">
                <div class="player-info">
                  <span class="player-nick">
                    <img v-if="p.nationality" :src="`https://flagcdn.com/20x15/${p.nationality.toLowerCase()}.png`" :alt="p.nationality" class="flag-icon" loading="lazy" />
                    {{ p.nickname }}
                  </span>
                  <span class="player-meta">
                    <span v-if="p.role" class="player-role">{{ displayRole(p.game, p.role) }}</span>
                    <span v-if="p.firstName || p.lastName" class="player-realname">{{ [p.firstName, p.lastName].filter(Boolean).join(' ') }}</span>
                  </span>
                </div>
              </td>
              <td class="col-team">
                <div v-if="p.currentTeamName" class="team-cell">
                  <img v-if="p.currentTeamLogo" :src="p.currentTeamLogo" alt="" class="team-logo" loading="lazy" @error="p.currentTeamLogo = ''" />
                  <span class="team-name">{{ p.currentTeamName }}</span>
                </div>
                <span v-else class="no-team">--</span>
              </td>
              <td class="col-game">
                <span class="game-label">{{ gameDisplayName(p.game) }}</span>
              </td>
              <td class="col-status">
                <span class="status-badge" :class="'status-' + (p.status || 'active')">{{ statusLabel(p.status) }}</span>
              </td>
            </tr>
          </tbody>
        </table>
      </div>

      <!-- Pagination -->
      <div v-if="totalPages > 1" class="pagination">
        <button class="page-btn page-nav" :disabled="currentPage <= 1" @click="goToPage(currentPage - 1)">
          <svg width="12" height="12" viewBox="0 0 12 12" fill="none"><path d="M8 2L4 6l4 4" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"/></svg>
        </button>
        <template v-for="pg in paginationRange" :key="pg">
          <span v-if="pg === '...'" class="page-ellipsis">...</span>
          <button v-else class="page-btn" :class="{ active: currentPage === pg }" @click="goToPage(pg)">
            {{ pg }}
          </button>
        </template>
        <button class="page-btn page-nav" :disabled="currentPage >= totalPages" @click="goToPage(currentPage + 1)">
          <svg width="12" height="12" viewBox="0 0 12 12" fill="none"><path d="M4 2l4 4-4 4" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"/></svg>
        </button>
      </div>
      <div class="results-info">
        <span>{{ totalResults }} jogadores encontrados</span>
        <span v-if="totalPages > 1"> — pagina {{ currentPage }} de {{ totalPages }}</span>
      </div>
    </div>

    <!-- Ad slot -->
    <div class="ad-slot">
      <div class="ad-placeholder">PATROCINIO -- Leaderboard 728x90</div>
    </div>
  </div>
</template>

<script setup lang="ts">
import { ref, computed, onMounted, onServerPrefetch } from 'vue';
import { useRoute } from 'vue-router';
import { useHead } from '@unhead/vue';

const isSSR = import.meta.env.SSR;
const apiBase = isSSR ? (import.meta.env.VITE_API_URL || 'http://localhost:5000') : '';

useHead({
  title: 'Ranking de Jogadores — ProPlay News',
  meta: [
    { name: 'description', content: 'Ranking completo de jogadores profissionais de CS2, Valorant, LoL, R6 e Dota 2 com stats, times e status.' },
    { property: 'og:type', content: 'website' },
    { property: 'og:title', content: 'Ranking de Jogadores — ProPlay News' },
    { property: 'og:description', content: 'Ranking completo de jogadores profissionais de esports.' },
    { name: 'twitter:card', content: 'summary' },
    { name: 'twitter:title', content: 'Ranking de Jogadores — ProPlay News' },
  ],
  link: [{ rel: 'canonical', href: `${isSSR ? (import.meta.env.VITE_WEBSITE_URL || '') : window.location.origin}/jogadores` }]
});

const gameTabs = [
  { label: 'CS2', value: 'csgo' },
  { label: 'Valorant', value: 'valorant' },
  { label: 'LoL', value: 'lol' },
  { label: 'R6', value: 'r6siege' },
  { label: 'Dota 2', value: 'dota2' },
];

const regionOptions = [
  { label: 'Global', value: '' },
  { label: 'Americas', value: 'americas' },
  { label: 'Europe', value: 'europe' },
  { label: 'Asia', value: 'asia' },
  { label: 'Oceania', value: 'oceania' },
];

const route = useRoute();

const activeGame = ref((route.query.game as string) || 'csgo');
const activeRole = ref((route.query.role as string) || 'all');
const activeRegion = ref((route.query.region as string) || '');
const searchQuery = ref((route.query.search as string) || '');
const players = ref<any[]>([]);
const loading = ref(true);
const currentPage = ref(parseInt(route.query.page as string) || 1);
const perPage = 30;
const totalResults = ref(0);
const totalPages = ref(1);
const showRoleMenu = ref(false);
const showRegionMenu = ref(false);

const hasRoles = computed(() => ['lol', 'dota2', 'csgo', 'valorant', 'r6siege'].includes(activeGame.value));

const roleTabs = computed(() => {
  const roles: Record<string, string[]> = {
    lol: ['all', 'top', 'jungle', 'mid', 'adc', 'support'],
    dota2: ['all', 'carry', 'mid', 'offlane', 'soft_support', 'hard_support'],
    csgo: ['all', 'awper', 'rifler', 'entry', 'igl', 'support', 'lurker'],
    valorant: ['all', 'duelist', 'controller', 'sentinel', 'initiator'],
    r6siege: ['all', 'entry', 'support', 'flex', 'igl', 'anchor'],
  };
  return roles[activeGame.value] || ['all'];
});

function roleLabel(role: string): string {
  const map: Record<string, string> = {
    soft_support: 'Soft Sup', hard_support: 'Hard Sup',
    offlane: 'Offlane', carry: 'Carry', jungle: 'Jungle',
    support: 'Suporte', adc: 'ADC', top: 'Top', mid: 'Mid',
    awper: 'AWPer', rifler: 'Rifler', entry: 'Entry Fragger',
    igl: 'IGL', lurker: 'Lurker',
    duelist: 'Duelista', controller: 'Controlador',
    sentinel: 'Sentinela', initiator: 'Iniciador',
    flex: 'Flex', anchor: 'Anchor',
  };
  return map[role] || role.charAt(0).toUpperCase() + role.slice(1);
}

const rankOffset = computed(() => (currentPage.value - 1) * perPage);

const paginationRange = computed(() => {
  const total = totalPages.value;
  const current = currentPage.value;
  const pages: (number | string)[] = [];
  if (total <= 7) {
    for (let i = 1; i <= total; i++) pages.push(i);
  } else {
    pages.push(1);
    if (current > 3) pages.push('...');
    const start = Math.max(2, current - 1);
    const end = Math.min(total - 1, current + 1);
    for (let i = start; i <= end; i++) pages.push(i);
    if (current < total - 2) pages.push('...');
    pages.push(total);
  }
  return pages;
});

let debounceTimer: any = null;
function debouncedSearch() {
  clearTimeout(debounceTimer);
  debounceTimer = setTimeout(() => { currentPage.value = 1; loadPlayers(); }, 300);
}

function updateUrl() {
  if (isSSR) return;
  const params = new URLSearchParams();
  if (activeGame.value !== 'csgo') params.set('game', activeGame.value);
  if (activeRole.value !== 'all') params.set('role', activeRole.value);
  if (activeRegion.value) params.set('region', activeRegion.value);
  if (searchQuery.value) params.set('search', searchQuery.value);
  if (currentPage.value > 1) params.set('page', String(currentPage.value));
  const qs = params.toString();
  const newUrl = '/jogadores' + (qs ? '?' + qs : '');
  window.history.replaceState({}, '', newUrl);
}

async function loadPlayers() {
  loading.value = true;
  try {
    const params = new URLSearchParams();
    params.set('game', activeGame.value);
    if (activeRole.value !== 'all') params.set('role', activeRole.value);
    if (activeRegion.value) params.set('region', activeRegion.value);
    if (searchQuery.value) params.set('search', searchQuery.value);
    params.set('limit', String(perPage));
    params.set('page', String(currentPage.value));

    const url = isSSR
      ? `${apiBase}/esports/players?${params}`
      : `/api/esports/players?${params}`;
    const res = await fetch(url);
    const json = await res.json();
    const result = json.result || json;
    players.value = result.data || [];
    totalResults.value = result.total || 0;
    totalPages.value = result.totalPages || 1;
    updateUrl();
  } catch {
    players.value = [];
    totalResults.value = 0;
    totalPages.value = 1;
  } finally {
    loading.value = false;
  }
}

function goToPage(pg: number | string) {
  if (typeof pg !== 'number') return;
  currentPage.value = pg;
  loadPlayers();
  if (!isSSR) window.scrollTo({ top: 0, behavior: 'smooth' });
}

function goToPlayer(slug: string) {
  if (!isSSR) window.location.href = '/jogador/' + slug;
}

function getInitials(name: string): string {
  return name ? name.substring(0, 2).toUpperCase() : '??';
}

function gameDisplayName(game: string): string {
  const map: Record<string, string> = { csgo: 'CS2', valorant: 'Valorant', lol: 'LoL', dota2: 'Dota 2', r6siege: 'R6' };
  return map[game] || game || '';
}

function displayRole(game: string, role: string): string {
  if (!role) return '';
  const roleMap: Record<string, Record<string, string>> = {
    dota2: { '1': 'Carry', '2': 'Mid', '3': 'Offlane', '4': 'Soft Sup', '5': 'Hard Sup' },
    lol: { sup: 'Support', jun: 'Jungle', top: 'Top', mid: 'Mid', adc: 'ADC' },
    csgo: { awper: 'AWPer', rifler: 'Rifler', entry: 'Entry', igl: 'IGL', support: 'Suporte', lurker: 'Lurker' },
    valorant: { duelist: 'Duelista', controller: 'Controlador', sentinel: 'Sentinela', initiator: 'Iniciador' },
    r6siege: { entry: 'Entry', support: 'Suporte', flex: 'Flex', igl: 'IGL', anchor: 'Anchor' },
  };
  return roleMap[game]?.[role] || role.charAt(0).toUpperCase() + role.slice(1);
}

function statusLabel(status: string): string {
  const map: Record<string, string> = { active: 'Ativo', free_agent: 'Free Agent', benched: 'Benched', retired: 'Aposentado' };
  return map[status] || status || 'Ativo';
}

if (!isSSR) {
  document.addEventListener('click', (e: Event) => {
    const target = e.target as HTMLElement;
    if (!target.closest('.filter-dropdown')) {
      showRoleMenu.value = false;
      showRegionMenu.value = false;
    }
  });
}

onServerPrefetch(() => loadPlayers());
onMounted(() => { if (players.value.length === 0) loadPlayers(); });
</script>

<style scoped>
.players-page { max-width: 1200px; margin: 0 auto; padding: 0 1rem 3rem; }

.page-header { margin-bottom: 1.25rem; }
.page-title { margin: 0 0 0.35rem; font-size: 1.5rem; font-weight: 800; color: #fff; }
.page-subtitle { margin: 0; font-size: 0.8rem; color: #9ca3af; max-width: 600px; }

/* Filters */
.filters-bar {
  display: flex; gap: 0.625rem; margin-bottom: 1.25rem; flex-wrap: wrap; align-items: center;
}
.filter-group { display: flex; gap: 0.25rem; }
.game-tab {
  padding: 0.375rem 0.875rem; font-size: 0.75rem; font-weight: 600;
  background: rgba(124,58,237,0.12); color: #87ceeb; border-radius: 4px;
  border: 1px solid rgba(124,58,237,0.2); cursor: pointer; transition: all 0.15s;
}
.game-tab:hover { color: #fff; }
.game-tab.active { background: #ffcc00; color: #333; font-weight: 700; border-color: #ffcc00; }

.filter-divider { width: 1px; height: 24px; background: rgba(124,58,237,0.15); }

.filter-dropdown {
  position: relative; display: flex; align-items: center; gap: 0.375rem;
  padding: 0.375rem 0.75rem; background: rgba(124,58,237,0.12); border-radius: 4px;
  border: 1px solid rgba(124,58,237,0.2); cursor: pointer; user-select: none;
}
.filter-label { font-size: 0.6875rem; color: #9ca3af; }
.filter-value { font-size: 0.6875rem; font-weight: 600; color: #fff; }
.dropdown-menu {
  position: absolute; top: 100%; left: 0; margin-top: 4px; z-index: 20;
  background: #1a1a2e; border: 1px solid rgba(124,58,237,0.3); border-radius: 6px;
  padding: 0.25rem 0; min-width: 140px; box-shadow: 0 8px 24px rgba(0,0,0,0.5);
}
.dropdown-item {
  display: block; width: 100%; text-align: left; padding: 0.4rem 0.75rem;
  font-size: 0.75rem; color: #9ca3af; background: none; border: none; cursor: pointer;
  text-transform: capitalize;
}
.dropdown-item:hover { background: rgba(124,58,237,0.12); color: #fff; }
.dropdown-item.active { color: #ffcc00; font-weight: 700; }

.search-box { margin-left: auto; }
.search-input {
  width: 180px; padding: 0.375rem 0.75rem; font-size: 0.75rem;
  background: rgba(124,58,237,0.12); border: 1px solid rgba(124,58,237,0.2);
  border-radius: 4px; color: #fff; outline: none;
}
.search-input::placeholder { color: #9ca3af; }
.search-input:focus { border-color: rgba(124,58,237,0.5); }

/* Table */
.rankings-container { animation: fadeIn 0.3s ease; }
.table-wrap {
  background: rgba(124,58,237,0.12); border-radius: 6px; overflow: hidden;
}
.rankings-table { width: 100%; border-collapse: collapse; }
.rankings-table thead tr {
  border-bottom: 2px solid rgba(124,58,237,0.25);
}
.rankings-table th {
  padding: 0.625rem 1rem; text-align: left; font-size: 0.625rem;
  font-weight: 700; text-transform: uppercase; color: #9ca3af;
}
.rankings-table th.col-stat { text-align: center; }
.rankings-table th.col-rank { width: 40px; text-align: center; }
.rankings-table th.col-avatar { width: 50px; }

.player-row {
  border-bottom: 1px solid rgba(124,58,237,0.2); cursor: pointer; transition: background 0.15s;
}
.player-row:hover { background: rgba(124,58,237,0.08); }
.player-row:last-child { border-bottom: none; }

.rankings-table td { padding: 0.625rem 1rem; vertical-align: middle; }
.col-rank { text-align: center; }
.rank-num { font-size: 0.8125rem; font-weight: 700; }
.rank-gold { color: #ffcc00; }
.rank-sky { color: #87ceeb; }

.col-avatar { width: 50px; }
.avatar-wrap {
  width: 36px; height: 36px; border-radius: 50%;
  background: rgba(124,58,237,0.08); overflow: hidden;
  display: flex; align-items: center; justify-content: center;
}
.avatar-wrap img { width: 100%; height: 100%; object-fit: cover; }
.avatar-initials { font-size: 0.6875rem; font-weight: 800; color: #9ca3af; }

.player-info { display: flex; flex-direction: column; gap: 0.125rem; }
.player-nick { font-size: 0.8125rem; font-weight: 700; color: #fff; }
.player-meta { display: flex; gap: 0.375rem; align-items: center; }
.player-role {
  font-size: 0.625rem; color: #87ceeb; text-transform: capitalize;
  background: rgba(124,58,237,0.12); padding: 0.0625rem 0.375rem; border-radius: 3px;
}
.player-realname { font-size: 0.625rem; color: #9ca3af; }
.flag-icon { width: 20px; height: 15px; border-radius: 2px; vertical-align: middle; margin-right: 4px; }

.team-cell { display: flex; align-items: center; gap: 0.4rem; }
.team-logo {
  width: 20px; height: 20px; object-fit: contain;
  background: rgba(255,255,255,0.08); border-radius: 4px; padding: 2px;
}
.team-name { font-size: 0.75rem; color: #87ceeb; }
.no-team { font-size: 0.75rem; color: #9ca3af; }

.col-game { text-align: center; }
.game-label { font-size: 0.75rem; color: #87ceeb; font-weight: 600; }
.col-status { text-align: center; }
.status-badge {
  font-size: 0.625rem; font-weight: 700; padding: 2px 8px; border-radius: 3px;
  text-transform: uppercase; letter-spacing: 0.03em;
}
.status-active { color: #34d399; background: rgba(52,211,153,0.12); }
.status-free_agent { color: #ffcc00; background: rgba(255,204,0,0.12); }
.status-benched { color: #f97316; background: rgba(249,115,22,0.12); }
.status-retired { color: #9ca3af; background: rgba(156,163,175,0.12); }

/* Pagination */
.pagination { display: flex; gap: 0.25rem; justify-content: center; padding: 1.25rem 0 0.5rem; align-items: center; }
.page-btn {
  width: 32px; height: 32px; border-radius: 4px; border: 1px solid rgba(124,58,237,0.2);
  background: rgba(124,58,237,0.08); color: #87ceeb; font-size: 0.75rem; font-weight: 600;
  cursor: pointer; display: flex; align-items: center; justify-content: center;
}
.page-btn:hover:not(:disabled) { border-color: rgba(124,58,237,0.4); color: #fff; }
.page-btn:disabled { opacity: 0.3; cursor: default; }
.page-btn.active { background: #ffcc00; color: #333; border-color: #ffcc00; font-weight: 700; }
.page-nav { width: 36px; }
.page-ellipsis { color: #9ca3af; font-size: 0.75rem; padding: 0 0.25rem; }
.results-info { text-align: center; padding: 0.25rem 0 0.75rem; font-size: 0.6875rem; color: #9ca3af; }

/* Ad slot */
.ad-slot { display: flex; align-items: center; justify-content: center; padding: 1.25rem 0; margin-top: 1.5rem; }
.ad-placeholder {
  width: 728px; max-width: 100%; height: 90px; border: 1px dashed rgba(124,58,237,0.3);
  border-radius: 4px; display: flex; align-items: center; justify-content: center;
  color: #9ca3af; font-size: 0.6875rem; font-weight: 500;
}

/* Loading */
.loading-state { }
.skeleton-table { display: flex; flex-direction: column; gap: 0.25rem; }
.skeleton-row {
  height: 52px; border-radius: 4px; background: rgba(124,58,237,0.08);
  animation: pulse 1.5s infinite;
}
@keyframes pulse { 0%, 100% { opacity: 0.4; } 50% { opacity: 0.8; } }
@keyframes fadeIn { from { opacity: 0; } to { opacity: 1; } }

.empty-state { text-align: center; padding: 4rem 1rem; }
.empty-state h3 { color: #fff; font-size: 1rem; }
.empty-state p { color: #9ca3af; font-size: 0.8125rem; }

@media (max-width: 900px) {
  .col-game, .col-status { display: none; }
  .rankings-table th.col-game, .rankings-table th.col-status { display: none; }
}
@media (max-width: 640px) {
  .page-title { font-size: 1.25rem; }
  .filters-bar { gap: 0.4rem; }
  .search-box { margin-left: 0; width: 100%; }
  .search-input { width: 100%; }
}
</style>
