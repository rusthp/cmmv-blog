<template>
  <div class="players-page">
    <!-- Page Header -->
    <div class="page-header">
      <span class="header-icon">⚔</span>
      <div>
        <h1 class="page-title">Jogadores</h1>
        <p class="page-subtitle">Explore jogadores profissionais por jogo, função e equipe.</p>
      </div>
    </div>

    <!-- Game Tabs -->
    <div class="game-tabs">
      <button v-for="g in gameTabs" :key="g.value" class="game-tab"
        :class="{ active: activeGame === g.value }" @click="switchGame(g.value)">
        <span class="game-icon" v-html="g.icon"></span>
        {{ g.label }}
      </button>
    </div>

    <!-- Filters Bar -->
    <div class="filters-bar">
      <!-- Função -->
      <div v-if="hasRoles" class="filter-pill" @click.stop="toggleMenu('role')" ref="roleDropdownRef">
        <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M12 2L2 7l10 5 10-5-10-5zM2 17l10 5 10-5M2 12l10 5 10-5"/></svg>
        <span>Função</span>
        <svg class="chevron" width="10" height="6" viewBox="0 0 10 6" fill="none"><path d="M1 1l4 4 4-4" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"/></svg>
        <div v-if="openMenu === 'role'" class="dropdown-menu" @click.stop>
          <button v-for="r in roleTabs" :key="r" class="dropdown-item"
            :class="{ active: activeRole === r }" @click="activeRole = r; openMenu = ''; currentPage = 1; loadPlayers()">
            {{ r === 'all' ? 'Todas' : roleLabel(r) }}
          </button>
        </div>
      </div>

      <!-- Nacionalidade -->
      <div class="filter-pill" @click.stop="toggleMenu('nationality')" ref="nationalityDropdownRef">
        <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M4 15s1-1 4-1 5 2 8 2 4-1 4-1V3s-1 1-4 1-5-2-8-2-4 1-4 1z"/><line x1="4" y1="22" x2="4" y2="15"/></svg>
        <span>{{ activeNationality ? countryName(activeNationality) : 'País' }}</span>
        <svg class="chevron" width="10" height="6" viewBox="0 0 10 6" fill="none"><path d="M1 1l4 4 4-4" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"/></svg>
        <div v-if="openMenu === 'nationality'" class="dropdown-menu dropdown-wide" @click.stop>
          <input v-model="nationalitySearch" type="text" class="dropdown-search" placeholder="Buscar país..." @input.stop />
          <button class="dropdown-item" :class="{ active: activeNationality === '' }" @click="activeNationality = ''; openMenu = ''; currentPage = 1; loadPlayers()">
            Todos os países
          </button>
          <button v-for="n in filteredNationalities" :key="n.code" class="dropdown-item"
            :class="{ active: activeNationality === n.code }" @click="activeNationality = n.code; openMenu = ''; currentPage = 1; loadPlayers()">
            <img :src="`https://flagcdn.com/20x15/${n.code.toLowerCase()}.png`" :alt="n.code" class="flag-icon-sm" loading="lazy" />
            {{ countryName(n.code) }} <span style="color:#6b7280;font-size:0.75rem">({{ n.count }})</span>
          </button>
        </div>
      </div>

      <!-- Região -->
      <div class="filter-pill" @click.stop="toggleMenu('region')" ref="regionDropdownRef">
        <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="12" cy="12" r="10"/><path d="M2 12h20M12 2a15.3 15.3 0 014 10 15.3 15.3 0 01-4 10 15.3 15.3 0 01-4-10 15.3 15.3 0 014-10z"/></svg>
        <span>Região</span>
        <svg class="chevron" width="10" height="6" viewBox="0 0 10 6" fill="none"><path d="M1 1l4 4 4-4" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"/></svg>
        <div v-if="openMenu === 'region'" class="dropdown-menu" @click.stop>
          <button v-for="r in regionOptions" :key="r.value" class="dropdown-item"
            :class="{ active: activeRegion === r.value }" @click="activeRegion = r.value; openMenu = ''; currentPage = 1; loadPlayers()">
            {{ r.label }}
          </button>
        </div>
      </div>

      <!-- Equipe -->
      <div class="filter-pill" @click.stop="toggleMenu('team')" ref="teamDropdownRef">
        <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M17 21v-2a4 4 0 00-4-4H5a4 4 0 00-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M23 21v-2a4 4 0 00-3-3.87M16 3.13a4 4 0 010 7.75"/></svg>
        <span>Equipe</span>
        <svg class="chevron" width="10" height="6" viewBox="0 0 10 6" fill="none"><path d="M1 1l4 4 4-4" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"/></svg>
        <div v-if="openMenu === 'team'" class="dropdown-menu dropdown-wide" @click.stop>
          <input v-model="teamSearch" type="text" class="dropdown-search" placeholder="Buscar equipe..." @input.stop />
          <button class="dropdown-item" :class="{ active: activeTeam === '' }" @click="activeTeam = ''; openMenu = ''; currentPage = 1; loadPlayers()">
            Todas
          </button>
          <div v-if="tier1Teams.length > 0 && !teamSearch" class="dropdown-divider-label">Tier 1</div>
          <button v-for="t in filteredTeams" :key="t.name" class="dropdown-item"
            :class="{ active: activeTeam === t.name }" @click="activeTeam = t.name; openMenu = ''; currentPage = 1; loadPlayers()">
            {{ t.name }} <span style="color:#6b7280;font-size:0.75rem">({{ t.count }})</span>
          </button>
        </div>
      </div>

      <!-- Status -->
      <div class="filter-pill" @click.stop="toggleMenu('status')">
        <span class="status-dot" :class="'dot-' + (activeStatus || 'all')"></span>
        <span>Status</span>
        <svg class="chevron" width="10" height="6" viewBox="0 0 10 6" fill="none"><path d="M1 1l4 4 4-4" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"/></svg>
        <div v-if="openMenu === 'status'" class="dropdown-menu" @click.stop>
          <button v-for="s in statusOptions" :key="s.value" class="dropdown-item"
            :class="{ active: activeStatus === s.value }" @click="activeStatus = s.value; openMenu = ''; currentPage = 1; loadPlayers()">
            <span class="status-dot" :class="'dot-' + (s.value || 'all')"></span>
            {{ s.label }}
          </button>
        </div>
      </div>

      <!-- Search -->
      <div class="search-box">
        <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="#4a5568" stroke-width="2"><circle cx="11" cy="11" r="8"/><path d="M21 21l-4.35-4.35"/></svg>
        <input v-model="searchQuery" @input="debouncedSearch" type="text"
          placeholder="Buscar jogador, time..." class="search-input" />
      </div>

      <!-- Clear Filters -->
      <button v-if="hasActiveFilters" class="clear-btn" @click="clearFilters">
        <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M1 4v6h6M23 20v-6h-6"/><path d="M20.49 9A9 9 0 005.64 5.64L1 10m22 4l-4.64 4.36A9 9 0 013.51 15"/></svg>
        Limpar filtros
      </button>
    </div>

    <!-- Active filter chips -->
    <div v-if="hasActiveFilters" class="active-chips">
      <span v-if="activeRole !== 'all'" class="chip" @click="activeRole = 'all'; currentPage = 1; loadPlayers()">
        Função: {{ roleLabel(activeRole) }} <span class="chip-x">×</span>
      </span>
      <span v-if="activeRegion" class="chip" @click="activeRegion = ''; currentPage = 1; loadPlayers()">
        Região: {{ regionOptions.find(r => r.value === activeRegion)?.label }} <span class="chip-x">×</span>
      </span>
      <span v-if="activeNationality" class="chip" @click="activeNationality = ''; currentPage = 1; loadPlayers()">
        País: {{ countryName(activeNationality) }} <span class="chip-x">×</span>
      </span>
      <span v-if="activeTeam" class="chip" @click="activeTeam = ''; currentPage = 1; loadPlayers()">
        Equipe: {{ activeTeam }} <span class="chip-x">×</span>
      </span>
      <span v-if="activeStatus" class="chip" @click="activeStatus = ''; currentPage = 1; loadPlayers()">
        Status: {{ statusOptions.find(s => s.value === activeStatus)?.label }} <span class="chip-x">×</span>
      </span>
    </div>

    <!-- Loading -->
    <div v-if="loading" class="loading-state">
      <div class="skeleton-table">
        <div v-for="n in 10" :key="n" class="skeleton-row"></div>
      </div>
    </div>

    <!-- Empty -->
    <div v-else-if="players.length === 0" class="empty-state">
      <h3>Nenhum jogador encontrado</h3>
      <p>Tente alterar os filtros ou aguarde a sincronização.</p>
    </div>

    <!-- Player Table -->
    <div v-else class="rankings-container">
      <div class="table-wrap">
        <table class="rankings-table">
          <thead>
            <tr>
              <th class="col-rank">#</th>
              <th class="col-player" @click="toggleSort('nickname')">
                JOGADOR
                <span class="sort-icon" :class="sortIndicator('nickname')">⇅</span>
              </th>
              <th class="col-team" @click="toggleSort('currentTeamName')">
                EQUIPE
                <span class="sort-icon" :class="sortIndicator('currentTeamName')">⇅</span>
              </th>
              <th class="col-role">FUNÇÃO</th>
              <th v-if="!isGameFiltered" class="col-game">JOGO</th>
              <th class="col-status">STATUS</th>
            </tr>
          </thead>
          <tbody>
            <tr v-for="(p, idx) in players" :key="p.id" class="player-row"
              @click="goToPlayer(p.slug)">
              <td class="col-rank">
                <span class="rank-num">{{ rankOffset + idx + 1 }}</span>
              </td>
              <td class="col-player">
                <div class="player-cell">
                  <div class="avatar-wrap">
                    <img v-if="p.imageUrl" :src="p.imageUrl" :alt="p.nickname" loading="lazy" @error="p.imageUrl = ''" />
                    <span v-else class="avatar-initials">{{ getInitials(p.nickname) }}</span>
                  </div>
                  <img v-if="p.nationality" :src="`https://flagcdn.com/20x15/${p.nationality.toLowerCase()}.png`" :alt="p.nationality" class="flag-icon" loading="lazy" />
                  <div class="player-info">
                    <span class="player-nick">{{ p.nickname }}</span>
                    <span v-if="p.firstName || p.lastName" class="player-realname">{{ [p.firstName, p.lastName].filter(Boolean).join(' ') }}</span>
                  </div>
                </div>
              </td>
              <td class="col-team">
                <div v-if="p.currentTeamName" class="team-cell">
                  <img v-if="p.currentTeamLogo" :src="p.currentTeamLogo" alt="" class="team-logo" loading="lazy" @error="p.currentTeamLogo = ''" />
                  <span class="team-name">{{ p.currentTeamName }}</span>
                </div>
                <span v-else class="no-team">--</span>
              </td>
              <td class="col-role">
                <span v-if="effectiveRole(p)" class="role-badge" :class="'role-' + roleColor(p.game, effectiveRole(p))">
                  <span class="role-icon" v-html="roleIconSvg(p.game, effectiveRole(p))"></span>
                  {{ displayRole(p.game, effectiveRole(p)) }}
                </span>
              </td>
              <td v-if="!isGameFiltered" class="col-game">
                <span class="game-label">{{ gameDisplayName(p.game) }}</span>
              </td>
              <td class="col-status">
                <span class="status-badge" :class="'status-' + (p.status || 'active')">
                  <span class="status-dot-inline" :class="'dot-' + (p.status || 'active')"></span>
                  {{ statusLabel(p.status) }}
                </span>
              </td>
            </tr>
          </tbody>
        </table>
      </div>

      <!-- Footer info + Pagination -->
      <div class="table-footer">
        <div class="results-info">
          Mostrando {{ rankOffset + 1 }}–{{ Math.min(rankOffset + perPage, totalResults) }} de {{ totalResults }} jogadores
        </div>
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
      </div>
    </div>

    <!-- Mobile Cards (shown below 768px, table hidden) -->
    <div v-if="!loading && players.length > 0" class="mobile-cards">
      <div v-for="(p, idx) in players" :key="'m-'+p.id" class="mobile-card" @click="goToPlayer(p.slug)">
        <div class="mc-header">
          <div class="mc-rank">#{{ rankOffset + idx + 1 }}</div>
          <div class="mc-player">
            <div class="avatar-wrap avatar-sm">
              <img v-if="p.imageUrl" :src="p.imageUrl" :alt="p.nickname" loading="lazy" @error="p.imageUrl = ''" />
              <span v-else class="avatar-initials">{{ getInitials(p.nickname) }}</span>
            </div>
            <div>
              <div class="mc-nick">
                <img v-if="p.nationality" :src="`https://flagcdn.com/16x12/${p.nationality.toLowerCase()}.png`" :alt="p.nationality" class="flag-icon-sm" loading="lazy" />
                {{ p.nickname }}
              </div>
              <div v-if="p.firstName || p.lastName" class="mc-realname">{{ [p.firstName, p.lastName].filter(Boolean).join(' ') }}</div>
            </div>
          </div>
          <span class="status-badge status-sm" :class="'status-' + (p.status || 'active')">{{ statusLabel(p.status) }}</span>
        </div>
        <div class="mc-details">
          <div class="mc-detail">
            <span class="mc-label">Equipe</span>
            <span class="mc-value">{{ p.currentTeamName || 'Sem equipe' }}</span>
          </div>
          <div class="mc-detail">
            <span class="mc-label">Função</span>
            <span class="mc-value">{{ effectiveRole(p) ? displayRole(p.game, effectiveRole(p)) : '—' }}</span>
          </div>
          <div v-if="!isGameFiltered" class="mc-detail">
            <span class="mc-label">Jogo</span>
            <span class="mc-value">{{ gameDisplayName(p.game) }}</span>
          </div>
        </div>
      </div>
      <!-- Mobile Pagination -->
      <div v-if="totalPages > 1" class="pagination" style="margin-top:1rem">
        <button class="page-btn page-nav" :disabled="currentPage <= 1" @click="goToPage(currentPage - 1)">
          <svg width="12" height="12" viewBox="0 0 12 12" fill="none"><path d="M8 2L4 6l4 4" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"/></svg>
        </button>
        <template v-for="pg in paginationRange" :key="'mp-'+pg">
          <span v-if="pg === '...'" class="page-ellipsis">...</span>
          <button v-else class="page-btn" :class="{ active: currentPage === pg }" @click="goToPage(pg)">{{ pg }}</button>
        </template>
        <button class="page-btn page-nav" :disabled="currentPage >= totalPages" @click="goToPage(currentPage + 1)">
          <svg width="12" height="12" viewBox="0 0 12 12" fill="none"><path d="M4 2l4 4-4 4" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"/></svg>
        </button>
      </div>
      <div class="results-info" style="margin-top:0.5rem">
        Mostrando {{ rankOffset + 1 }}–{{ Math.min(rankOffset + perPage, totalResults) }} de {{ totalResults }} jogadores
      </div>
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
  title: 'Jogadores — ProPlay News',
  meta: [
    { name: 'description', content: 'Diretório de jogadores profissionais de CS2, Valorant, LoL, R6 e Dota 2 com funções, equipes e status.' },
    { property: 'og:type', content: 'website' },
    { property: 'og:title', content: 'Jogadores — ProPlay News' },
    { property: 'og:description', content: 'Diretório de jogadores profissionais de esports.' },
    { name: 'twitter:card', content: 'summary' },
    { name: 'twitter:title', content: 'Jogadores — ProPlay News' },
  ],
  link: [{ rel: 'canonical', href: `${isSSR ? (import.meta.env.VITE_WEBSITE_URL || '') : window.location.origin}/jogadores` }]
});

const gameTabs = [
  { label: 'CS2', value: 'csgo', icon: '<svg width="16" height="16" viewBox="0 0 24 24" fill="currentColor"><path d="M12 2C6.48 2 2 6.48 2 12s4.48 10 10 10 10-4.48 10-10S17.52 2 12 2zm-1 14H9v-2h2v2zm4-4h-2V8h2v4z"/></svg>' },
  { label: 'Valorant', value: 'valorant', icon: '<svg width="16" height="16" viewBox="0 0 24 24" fill="currentColor"><path d="M2 5l9 14h2l9-14h-4l-7 10.5L4 5z"/></svg>' },
  { label: 'LoL', value: 'lol', icon: '<svg width="16" height="16" viewBox="0 0 24 24" fill="currentColor"><path d="M7 3v18h10V3H7zm5 15a4 4 0 110-8 4 4 0 010 8z"/></svg>' },
  { label: 'R6', value: 'r6siege', icon: '<svg width="16" height="16" viewBox="0 0 24 24" fill="currentColor"><path d="M12 2L3 7v10l9 5 9-5V7l-9-5zm0 3l6 3.5v7L12 19l-6-3.5v-7L12 5z"/></svg>' },
  { label: 'Dota 2', value: 'dota2', icon: '<svg width="16" height="16" viewBox="0 0 24 24" fill="currentColor"><path d="M3 3v18h18V3H3zm8 14H7V7h4v10zm6 0h-4V7h4v10z"/></svg>' },
];

const regionOptions = [
  { label: 'Global', value: '' },
  { label: 'Americas', value: 'americas' },
  { label: 'Europe', value: 'europe' },
  { label: 'Asia', value: 'asia' },
  { label: 'Oceania', value: 'oceania' },
];

const statusOptions = [
  { label: 'Todos', value: '' },
  { label: 'Em Equipe', value: 'active' },
  { label: 'Free Agent', value: 'free_agent' },
  { label: 'Benched', value: 'benched' },
  { label: 'Aposentado', value: 'retired' },
];

const route = useRoute();

const activeGame = ref((route.query.game as string) || 'csgo');
const activeRole = ref((route.query.role as string) || 'all');
const activeRegion = ref((route.query.region as string) || '');
const activeNationality = ref((route.query.nationality as string) || '');
const activeTeam = ref((route.query.team as string) || '');
const activeStatus = ref((route.query.status as string) || '');
const searchQuery = ref((route.query.search as string) || '');
const players = ref<any[]>([]);
const loading = ref(true);
const currentPage = ref(parseInt(route.query.page as string) || 1);
const perPage = 30;
const totalResults = ref(0);
const totalPages = ref(1);
const openMenu = ref('');
const teamSearch = ref('');
const nationalitySearch = ref('');
const sortField = ref('');
const sortDir = ref<'asc' | 'desc'>('asc');
const knownTeams = ref<Array<{ name: string; count: number; tier1: boolean }>>([]);
const nationalities = ref<Array<{ code: string; count: number }>>([]);

const isGameFiltered = computed(() => activeGame.value !== '');

const gamesWithRoles = ref<Set<string>>(new Set(['lol', 'dota2', 'csgo', 'valorant', 'r6siege']));
const hasRoles = computed(() => gamesWithRoles.value.has(activeGame.value));

const hasActiveFilters = computed(() =>
  activeRole.value !== 'all' || activeRegion.value !== '' || activeNationality.value !== '' || activeTeam.value !== '' || activeStatus.value !== ''
);

const tier1Teams = computed(() => knownTeams.value.filter(t => t.tier1));
const filteredTeams = computed(() => {
  const q = teamSearch.value.toLowerCase();
  if (q) return knownTeams.value.filter(t => t.name.toLowerCase().includes(q)).slice(0, 20);
  return knownTeams.value.slice(0, 30);
});
const filteredNationalities = computed(() => {
  const q = nationalitySearch.value.toLowerCase();
  if (q) return nationalities.value.filter(n => countryName(n.code).toLowerCase().includes(q) || n.code.toLowerCase().includes(q)).slice(0, 20);
  return nationalities.value.slice(0, 30);
});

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

const COUNTRY_NAMES: Record<string, string> = {
  BR: 'Brasil', US: 'EUA', RU: 'Rússia', UA: 'Ucrânia', DK: 'Dinamarca', SE: 'Suécia',
  KZ: 'Cazaquistão', TR: 'Turquia', RO: 'Romênia', MN: 'Mongólia', CN: 'China',
  AR: 'Argentina', CA: 'Canadá', FR: 'França', FI: 'Finlândia', AU: 'Austrália',
  PL: 'Polônia', BY: 'Belarus', DE: 'Alemanha', BA: 'Bósnia', NO: 'Noruega',
  LV: 'Letônia', ES: 'Espanha', CZ: 'Tchéquia', IL: 'Israel', BG: 'Bulgária',
  GB: 'Reino Unido', SK: 'Eslováquia', RS: 'Sérvia', ID: 'Indonésia', PH: 'Filipinas',
  KR: 'Coreia do Sul', JP: 'Japão', CL: 'Chile', CO: 'Colômbia', MX: 'México',
  PT: 'Portugal', IT: 'Itália', NL: 'Holanda', HU: 'Hungria', GR: 'Grécia',
  PE: 'Peru', UY: 'Uruguai', PY: 'Paraguai', VE: 'Venezuela', EC: 'Equador',
  SG: 'Singapura', MY: 'Malásia', TH: 'Tailândia', VN: 'Vietnã', TW: 'Taiwan',
  HK: 'Hong Kong', IN: 'Índia', PK: 'Paquistão', NZ: 'Nova Zelândia',
  LT: 'Lituânia', EE: 'Estônia', HR: 'Croácia', ME: 'Montenegro',
  GE: 'Geórgia', AM: 'Armênia', AZ: 'Azerbaijão', UZ: 'Uzbequistão',
  SA: 'Arábia Saudita', AE: 'Emirados Árabes', JO: 'Jordânia', LB: 'Líbano',
  BE: 'Bélgica', CH: 'Suíça', AT: 'Áustria', IE: 'Irlanda',
  ZA: 'África do Sul', MA: 'Marrocos', EG: 'Egito',
};
function countryName(code: string): string {
  return COUNTRY_NAMES[code?.toUpperCase()] || code || '';
}

function roleLabel(role: string): string {
  const map: Record<string, string> = {
    soft_support: 'Soft Sup', hard_support: 'Hard Sup',
    offlane: 'Offlane', carry: 'Carry', jungle: 'Jungle',
    support: 'Support', adc: 'ADC', top: 'Top', mid: 'Mid',
    awper: 'AWPer', rifler: 'Rifler', entry: 'Entry',
    igl: 'IGL', lurker: 'Lurker',
    duelist: 'Duelista', controller: 'Controlador',
    sentinel: 'Sentinela', initiator: 'Iniciador',
    flex: 'Flex', anchor: 'Anchor',
  };
  return map[role] || role.charAt(0).toUpperCase() + role.slice(1);
}

function effectiveRole(p: any): string {
  if (p.role) return p.role;
  if (p.game === 'csgo') return 'rifler';
  return '';
}

function roleColor(game: string, role: string): string {
  const colorMap: Record<string, Record<string, string>> = {
    csgo: { awper: 'green', rifler: 'blue', entry: 'yellow', igl: 'purple', support: 'pink', lurker: 'teal' },
    valorant: { duelist: 'red', controller: 'green', sentinel: 'yellow', initiator: 'blue' },
    lol: { top: 'blue', jungle: 'green', mid: 'purple', adc: 'red', support: 'yellow' },
    dota2: { carry: 'yellow', mid: 'purple', offlane: 'green', soft_support: 'blue', hard_support: 'teal' },
    r6siege: { entry: 'red', support: 'green', flex: 'blue', igl: 'purple', anchor: 'yellow' },
  };
  return colorMap[game]?.[role] || 'default';
}

function roleIconSvg(game: string, role: string): string {
  const icons: Record<string, string> = {
    awper: '⊕', rifler: '⚡', entry: '⚔', igl: '👑', support: '🛡', lurker: '👁',
    duelist: '⚔', controller: '🌀', sentinel: '🛡', initiator: '⚡',
    top: '🗡', jungle: '🌿', mid: '⚡', adc: '🏹', '1': '🗡', '2': '⚡', '3': '🛡', '4': '💫', '5': '✚',
    carry: '🗡', offlane: '🛡', soft_support: '💫', hard_support: '✚',
    flex: '🔄', anchor: '⚓',
  };
  return icons[role] || '•';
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

function toggleMenu(name: string) {
  openMenu.value = openMenu.value === name ? '' : name;
}

function toggleSort(field: string) {
  if (sortField.value === field) {
    sortDir.value = sortDir.value === 'asc' ? 'desc' : 'asc';
  } else {
    sortField.value = field;
    sortDir.value = 'asc';
  }
  loadPlayers();
}

function sortIndicator(field: string) {
  if (sortField.value !== field) return '';
  return sortDir.value === 'asc' ? 'sort-asc' : 'sort-desc';
}

function switchGame(game: string) {
  activeGame.value = game;
  activeRole.value = 'all';
  activeNationality.value = '';
  activeTeam.value = '';
  currentPage.value = 1;
  loadPlayers();
  loadTeams();
  loadNationalities();
}

function clearFilters() {
  activeRole.value = 'all';
  activeRegion.value = '';
  activeNationality.value = '';
  activeTeam.value = '';
  activeStatus.value = '';
  searchQuery.value = '';
  currentPage.value = 1;
  loadPlayers();
}

let debounceTimer: any = null;
function debouncedSearch() {
  clearTimeout(debounceTimer);
  debounceTimer = setTimeout(() => { currentPage.value = 1; loadPlayers(); }, 300);
}

async function loadTeams() {
  try {
    const url = isSSR ? `${apiBase}/esports/players/teams?game=${activeGame.value}` : `/api/esports/players/teams?game=${activeGame.value}`;
    const res = await fetch(url);
    const json = await res.json();
    const result = json.result || json;
    knownTeams.value = result.data || [];
  } catch {
    knownTeams.value = [];
  }
}

async function loadNationalities() {
  try {
    const url = isSSR ? `${apiBase}/esports/players/nationalities?game=${activeGame.value}` : `/api/esports/players/nationalities?game=${activeGame.value}`;
    const res = await fetch(url);
    const json = await res.json();
    const result = json.result || json;
    nationalities.value = result.data || [];
  } catch {
    nationalities.value = [];
  }
}

function updateUrl() {
  if (isSSR) return;
  const params = new URLSearchParams();
  if (activeGame.value !== 'csgo') params.set('game', activeGame.value);
  if (activeRole.value !== 'all') params.set('role', activeRole.value);
  if (activeRegion.value) params.set('region', activeRegion.value);
  if (activeNationality.value) params.set('nationality', activeNationality.value);
  if (activeTeam.value) params.set('team', activeTeam.value);
  if (activeStatus.value) params.set('status', activeStatus.value);
  if (searchQuery.value) params.set('search', searchQuery.value);
  if (currentPage.value > 1) params.set('page', String(currentPage.value));
  const qs = params.toString();
  window.history.replaceState({}, '', '/jogadores' + (qs ? '?' + qs : ''));
}

async function loadPlayers() {
  loading.value = true;
  try {
    const params = new URLSearchParams();
    params.set('game', activeGame.value);
    if (activeRole.value !== 'all') params.set('role', activeRole.value);
    if (activeRegion.value) params.set('region', activeRegion.value);
    if (activeNationality.value) params.set('nationality', activeNationality.value);
    if (activeTeam.value) params.set('team', activeTeam.value);
    if (activeStatus.value) params.set('status', activeStatus.value);
    if (searchQuery.value) params.set('search', searchQuery.value);
    if (sortField.value) { params.set('sort', sortField.value); params.set('order', sortDir.value); }
    params.set('limit', String(perPage));
    params.set('page', String(currentPage.value));

    const url = isSSR ? `${apiBase}/esports/players?${params}` : `/api/esports/players?${params}`;
    const res = await fetch(url);
    const json = await res.json();
    const result = json.result || json;
    players.value = result.data || [];
    totalResults.value = result.total || 0;
    totalPages.value = result.totalPages || 1;

    let rolesFound = false;
    for (const p of players.value) {
      if (p.role) rolesFound = true;
    }

    if (rolesFound) gamesWithRoles.value.add(activeGame.value);
    else gamesWithRoles.value.delete(activeGame.value);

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
    csgo: { awper: 'AWPer', rifler: 'Rifler', entry: 'Entry', igl: 'IGL', support: 'Support', lurker: 'Lurker' },
    valorant: { duelist: 'Duelista', controller: 'Controlador', sentinel: 'Sentinela', initiator: 'Iniciador' },
    r6siege: { entry: 'Entry', support: 'Support', flex: 'Flex', igl: 'IGL', anchor: 'Anchor' },
  };
  return roleMap[game]?.[role] || role.charAt(0).toUpperCase() + role.slice(1);
}

function statusLabel(status: string): string {
  const map: Record<string, string> = { active: 'EM EQUIPE', free_agent: 'FREE AGENT', benched: 'BENCHED', retired: 'APOSENTADO' };
  return map[status] || status || 'EM EQUIPE';
}

if (!isSSR) {
  document.addEventListener('click', () => { openMenu.value = ''; });
}

onServerPrefetch(async () => { await Promise.all([loadPlayers(), loadTeams(), loadNationalities()]); });
onMounted(() => { if (players.value.length === 0) loadPlayers(); if (knownTeams.value.length === 0) loadTeams(); if (nationalities.value.length === 0) loadNationalities(); });
</script>

<style scoped>
.players-page { max-width: 1250px; margin: 0 auto; padding: 0 1rem 3rem; }

/* Header */
.page-header { display: flex; align-items: center; gap: 0.75rem; margin-bottom: 1.5rem; }
.header-icon { font-size: 2rem; }
.page-title { margin: 0; font-size: 2rem; font-weight: 800; color: #F2F5F8; }
.page-subtitle { margin: 0.25rem 0 0; font-size: 0.875rem; color: #A2ADBA; }

/* Game Tabs */
.game-tabs { display: flex; gap: 0.5rem; margin-bottom: 1rem; flex-wrap: wrap; }
.game-tab {
  display: flex; align-items: center; gap: 0.4rem;
  padding: 0.5rem 1.25rem; font-size: 0.8125rem; font-weight: 600;
  background: #131923; color: #A2ADBA; border-radius: 999px;
  border: 1px solid #293241; cursor: pointer; transition: all 0.15s;
}
.game-tab:hover { color: #F2F5F8; border-color: #3a4a5c; }
.game-tab.active { background: #B9F34A; color: #0B0E13; border-color: #B9F34A; }
.game-tab .game-icon { display: flex; align-items: center; }

/* Filters */
.filters-bar {
  display: flex; gap: 0.5rem; margin-bottom: 0.75rem; flex-wrap: wrap; align-items: center;
}
.filter-pill {
  position: relative; display: flex; align-items: center; gap: 0.4rem;
  padding: 0.5rem 0.875rem; background: #131923; border-radius: 8px;
  border: 1px solid #293241; cursor: pointer; user-select: none;
  font-size: 0.8125rem; color: #A2ADBA; transition: border-color 0.15s;
}
.filter-pill:hover { border-color: #3a4a5c; color: #F2F5F8; }
.chevron { transition: transform 0.2s; }

.dropdown-menu {
  position: absolute; top: calc(100% + 4px); left: 0; z-index: 20;
  background: #131923; border: 1px solid #293241; border-radius: 8px;
  padding: 0.25rem 0; min-width: 160px; box-shadow: 0 8px 24px rgba(0,0,0,0.5);
}
.dropdown-wide { min-width: 220px; }
.dropdown-search {
  width: calc(100% - 1rem); margin: 0.25rem 0.5rem; padding: 0.375rem 0.5rem;
  background: #0B0E13; border: 1px solid #293241; border-radius: 4px;
  color: #F2F5F8; font-size: 0.75rem; outline: none;
}
.dropdown-search:focus { border-color: #B9F34A; }
.dropdown-search::placeholder { color: #4a5568; }
.dropdown-item {
  display: flex; align-items: center; gap: 0.4rem; width: 100%; text-align: left;
  padding: 0.4rem 0.75rem; font-size: 0.8125rem; color: #A2ADBA;
  background: none; border: none; cursor: pointer;
}
.dropdown-item:hover { background: #192230; color: #F2F5F8; }
.dropdown-item.active { color: #B9F34A; font-weight: 700; }
.dropdown-divider-label { padding: 0.375rem 0.75rem; font-size: 0.6875rem; font-weight: 700; color: #B9F34A; text-transform: uppercase; letter-spacing: 0.05em; }

.search-box {
  display: flex; align-items: center; gap: 0.4rem;
  padding: 0.5rem 0.75rem; background: #131923; border: 1px solid #293241;
  border-radius: 8px; margin-left: auto; min-width: 220px;
}
.search-input {
  flex: 1; background: none; border: none; color: #F2F5F8; font-size: 0.8125rem; outline: none;
}
.search-input::placeholder { color: #4a5568; }

.clear-btn {
  display: flex; align-items: center; gap: 0.35rem;
  padding: 0.5rem 0.875rem; background: none; border: 1px solid #293241;
  border-radius: 8px; color: #A2ADBA; font-size: 0.8125rem; cursor: pointer;
  transition: all 0.15s;
}
.clear-btn:hover { border-color: #B9F34A; color: #B9F34A; }

/* Active Filter Chips */
.active-chips { display: flex; gap: 0.375rem; flex-wrap: wrap; margin-bottom: 0.75rem; }
.chip {
  display: flex; align-items: center; gap: 0.25rem;
  padding: 0.25rem 0.625rem; background: rgba(185,243,74,0.1); border: 1px solid rgba(185,243,74,0.2);
  border-radius: 999px; font-size: 0.6875rem; color: #B9F34A; cursor: pointer;
}
.chip:hover { background: rgba(185,243,74,0.2); }
.chip-x { font-size: 0.875rem; margin-left: 0.125rem; }

/* Status dots */
.status-dot { width: 8px; height: 8px; border-radius: 50%; display: inline-block; }
.dot-all { background: #A2ADBA; }
.dot-active { background: #34d399; }
.dot-free_agent { background: #fbbf24; }
.dot-benched { background: #f97316; }
.dot-retired { background: #6b7280; }

/* Table */
.rankings-container { animation: fadeIn 0.3s ease; }
.table-wrap { background: #131923; border-radius: 10px; overflow: hidden; border: 1px solid #293241; }
.rankings-table { width: 100%; border-collapse: collapse; }
.rankings-table thead tr { border-bottom: 1px solid #293241; }
.rankings-table th {
  padding: 0.75rem 1rem; text-align: left; font-size: 0.6875rem;
  font-weight: 700; text-transform: uppercase; color: #4a5568;
  letter-spacing: 0.05em; cursor: default; user-select: none;
}
.rankings-table th[onclick], .rankings-table th:has(.sort-icon) { cursor: pointer; }
.rankings-table th:hover .sort-icon { opacity: 0.6; }
.sort-icon { font-size: 0.625rem; opacity: 0.2; margin-left: 0.25rem; }
.sort-icon.sort-asc, .sort-icon.sort-desc { opacity: 1; color: #B9F34A; }
.rankings-table th.col-rank { width: 50px; text-align: center; }

.player-row { border-bottom: 1px solid #192230; cursor: pointer; transition: background 0.15s; }
.player-row:hover { background: #192230; }
.player-row:last-child { border-bottom: none; }

.rankings-table td { padding: 0.625rem 1rem; vertical-align: middle; }
.col-rank { text-align: center; }
.rank-num { font-size: 0.8125rem; font-weight: 700; color: #4a5568; }

.avatar-wrap {
  width: 36px; height: 36px; border-radius: 50%; flex-shrink: 0;
  background: #192230; overflow: hidden;
  display: flex; align-items: center; justify-content: center;
}
.avatar-wrap img { width: 100%; height: 100%; object-fit: cover; }
.avatar-initials { font-size: 0.6875rem; font-weight: 800; color: #4a5568; }
.avatar-sm { width: 32px; height: 32px; }

.player-cell { display: flex; align-items: center; gap: 0.5rem; }
.player-info { display: flex; flex-direction: column; }
.player-nick { font-size: 0.875rem; font-weight: 700; color: #F2F5F8; }
.player-realname { font-size: 0.6875rem; color: #4a5568; }
.flag-icon { width: 20px; height: 15px; border-radius: 2px; flex-shrink: 0; }
.flag-icon-sm { width: 16px; height: 12px; border-radius: 2px; vertical-align: middle; margin-right: 2px; }

.team-cell { display: flex; align-items: center; gap: 0.4rem; }
.team-logo { width: 22px; height: 22px; object-fit: contain; background: rgba(255,255,255,0.05); border-radius: 4px; padding: 2px; }
.team-name { font-size: 0.8125rem; color: #A2ADBA; }
.no-team { font-size: 0.8125rem; color: #4a5568; }

/* Role badge with color coding */
.role-badge {
  display: inline-flex; align-items: center; gap: 0.25rem;
  font-size: 0.6875rem; font-weight: 700; padding: 0.125rem 0.5rem;
  border-radius: 4px; text-transform: uppercase; letter-spacing: 0.02em;
}
.role-icon { font-size: 0.625rem; }
.role-green { color: #34d399; background: rgba(52,211,153,0.12); }
.role-blue { color: #60a5fa; background: rgba(96,165,250,0.12); }
.role-yellow { color: #fbbf24; background: rgba(251,191,36,0.12); }
.role-red { color: #f87171; background: rgba(248,113,113,0.12); }
.role-purple { color: #a78bfa; background: rgba(167,139,250,0.12); }
.role-teal { color: #2dd4bf; background: rgba(45,212,191,0.12); }
.role-pink { color: #f472b6; background: rgba(244,114,182,0.12); }
.role-default { color: #A2ADBA; background: rgba(162,173,186,0.1); }

.col-game { text-align: center; }
.game-label { font-size: 0.75rem; color: #A2ADBA; font-weight: 600; }

.col-status { text-align: right; }
.status-badge {
  display: inline-flex; align-items: center; gap: 0.3rem;
  font-size: 0.625rem; font-weight: 700; padding: 0.2rem 0.6rem;
  border-radius: 4px; text-transform: uppercase; letter-spacing: 0.03em;
}
.status-sm { font-size: 0.5625rem; padding: 0.15rem 0.5rem; }
.status-dot-inline { width: 6px; height: 6px; border-radius: 50%; }
.status-active { color: #34d399; background: rgba(52,211,153,0.12); }
.status-active .status-dot-inline { background: #34d399; }
.status-free_agent { color: #fbbf24; background: rgba(251,191,36,0.12); }
.status-free_agent .status-dot-inline { background: #fbbf24; }
.status-benched { color: #f97316; background: rgba(249,115,22,0.12); }
.status-benched .status-dot-inline { background: #f97316; }
.status-retired { color: #6b7280; background: rgba(107,114,128,0.12); }
.status-retired .status-dot-inline { background: #6b7280; }

/* Table Footer */
.table-footer {
  display: flex; align-items: center; justify-content: space-between; padding: 1rem 0 0.5rem;
  flex-wrap: wrap; gap: 0.5rem;
}
.results-info { font-size: 0.75rem; color: #4a5568; }

/* Pagination */
.pagination { display: flex; gap: 0.25rem; align-items: center; }
.page-btn {
  width: 32px; height: 32px; border-radius: 6px; border: 1px solid #293241;
  background: #131923; color: #A2ADBA; font-size: 0.75rem; font-weight: 600;
  cursor: pointer; display: flex; align-items: center; justify-content: center;
  transition: all 0.15s;
}
.page-btn:hover:not(:disabled) { border-color: #3a4a5c; color: #F2F5F8; }
.page-btn:disabled { opacity: 0.3; cursor: default; }
.page-btn.active { background: #B9F34A; color: #0B0E13; border-color: #B9F34A; font-weight: 700; }
.page-nav { width: 36px; }
.page-ellipsis { color: #4a5568; font-size: 0.75rem; padding: 0 0.25rem; }

/* Loading / Empty */
.skeleton-table { display: flex; flex-direction: column; gap: 0.25rem; }
.skeleton-row { height: 52px; border-radius: 6px; background: #131923; animation: pulse 1.5s infinite; }
@keyframes pulse { 0%, 100% { opacity: 0.4; } 50% { opacity: 0.8; } }
@keyframes fadeIn { from { opacity: 0; } to { opacity: 1; } }

.empty-state { text-align: center; padding: 4rem 1rem; }
.empty-state h3 { color: #F2F5F8; font-size: 1.125rem; }
.empty-state p { color: #A2ADBA; font-size: 0.875rem; }

/* Mobile cards */
.mobile-cards { display: none; }

@media (max-width: 768px) {
  .table-wrap, .table-footer { display: none; }
  .mobile-cards { display: block; }

  .mobile-card {
    background: #131923; border: 1px solid #293241; border-radius: 10px;
    padding: 0.875rem; margin-bottom: 0.5rem; cursor: pointer;
    transition: border-color 0.15s;
  }
  .mobile-card:hover { border-color: #3a4a5c; }

  .mc-header { display: flex; align-items: center; gap: 0.5rem; }
  .mc-rank { font-size: 0.75rem; font-weight: 700; color: #4a5568; min-width: 28px; }
  .mc-player { display: flex; align-items: center; gap: 0.5rem; flex: 1; }
  .mc-nick { font-size: 0.875rem; font-weight: 700; color: #F2F5F8; }
  .mc-realname { font-size: 0.6875rem; color: #4a5568; }

  .mc-details {
    display: grid; grid-template-columns: 1fr 1fr; gap: 0.5rem;
    margin-top: 0.625rem; padding-top: 0.625rem; border-top: 1px solid #192230;
  }
  .mc-label { font-size: 0.625rem; color: #4a5568; text-transform: uppercase; letter-spacing: 0.05em; display: block; }
  .mc-value { font-size: 0.75rem; color: #A2ADBA; }

  .page-header { margin-bottom: 1rem; }
  .page-title { font-size: 1.5rem; }
  .game-tabs { gap: 0.375rem; }
  .game-tab { padding: 0.4rem 0.875rem; font-size: 0.75rem; }
  .filters-bar { gap: 0.375rem; }
  .filter-pill { padding: 0.4rem 0.625rem; font-size: 0.75rem; }
  .search-box { margin-left: 0; width: 100%; min-width: unset; }
}

@media (max-width: 1024px) and (min-width: 769px) {
  .col-game { display: none; }
  .rankings-table th.col-game { display: none; }
}
</style>
