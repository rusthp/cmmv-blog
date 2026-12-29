<template>
  <div class="fa-page">
    <!-- Page Header -->
    <div class="page-header">
      <div class="header-left">
        <h1 class="page-title">Free Agents</h1>
        <p class="page-subtitle">Jogadores profissionais disponíveis no mercado. Encontre free agents, jogadores no banco e aposentados por jogo, função e nacionalidade.</p>
      </div>
      <div class="header-stats" v-if="!loading">
        <div class="hstat"><span class="hstat-num">{{ totalFree }}</span><span class="hstat-label">Free Agents</span></div>
        <div class="hstat"><span class="hstat-num">{{ totalBenched }}</span><span class="hstat-label">Benched</span></div>
        <div class="hstat"><span class="hstat-num">{{ totalRetired }}</span><span class="hstat-label">Retired</span></div>
      </div>
    </div>

    <!-- Game Tabs -->
    <div class="game-tabs">
      <button v-for="g in gameTabs" :key="g.value" class="game-tab"
        :class="{ active: activeGame === g.value }"
        @click="switchGame(g.value)">
        {{ g.label }}
      </button>
    </div>

    <!-- Filters Row -->
    <div class="filters-bar">
      <!-- Status -->
      <div class="filter-pill" @click.stop="toggleMenu('status')">
        <span>{{ activeStatus === 'all' ? 'Todos' : statusLabel(activeStatus) }}</span>
        <svg class="chevron" width="10" height="6" viewBox="0 0 10 6" fill="none"><path d="M1 1l4 4 4-4" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"/></svg>
        <div v-if="openMenu === 'status'" class="dropdown-menu" @click.stop>
          <button v-for="s in statusTabs" :key="s.value" class="dropdown-item"
            :class="{ active: activeStatus === s.value }"
            @click="activeStatus = s.value; openMenu = ''; currentPage = 1; loadPlayers()">
            {{ s.label }}
          </button>
        </div>
      </div>

      <!-- Role -->
      <div class="filter-pill" @click.stop="toggleMenu('role')">
        <span>{{ activeRole === 'all' ? 'Função' : roleLabel(activeRole) }}</span>
        <svg class="chevron" width="10" height="6" viewBox="0 0 10 6" fill="none"><path d="M1 1l4 4 4-4" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"/></svg>
        <div v-if="openMenu === 'role'" class="dropdown-menu" @click.stop>
          <button v-for="r in roleTabs" :key="r" class="dropdown-item"
            :class="{ active: activeRole === r }"
            @click="activeRole = r; openMenu = ''; currentPage = 1; loadPlayers()">
            {{ r === 'all' ? 'Todas' : roleLabel(r) }}
          </button>
        </div>
      </div>

      <!-- Nationality -->
      <div class="filter-pill" @click.stop="toggleMenu('nationality')">
        <span>{{ activeNationality ? countryName(activeNationality) : 'País' }}</span>
        <svg class="chevron" width="10" height="6" viewBox="0 0 10 6" fill="none"><path d="M1 1l4 4 4-4" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"/></svg>
        <div v-if="openMenu === 'nationality'" class="dropdown-menu dropdown-wide" @click.stop>
          <input v-model="nationalitySearch" class="dropdown-search" placeholder="Buscar país..." @click.stop />
          <button class="dropdown-item" :class="{ active: activeNationality === '' }"
            @click="activeNationality = ''; openMenu = ''; currentPage = 1; loadPlayers()">
            Todos
          </button>
          <button v-for="n in filteredNationalities" :key="n.code" class="dropdown-item"
            :class="{ active: activeNationality === n.code }"
            @click="activeNationality = n.code; openMenu = ''; currentPage = 1; loadPlayers()">
            <img :src="`https://flagcdn.com/20x15/${n.code.toLowerCase()}.png`" :alt="n.code" class="flag-icon-sm" loading="lazy" />
            {{ countryName(n.code) }} <span class="count-badge">({{ n.count }})</span>
          </button>
        </div>
      </div>

      <!-- Region -->
      <div class="filter-pill" @click.stop="toggleMenu('region')">
        <span>{{ activeRegion ? regionOptions.find(r => r.value === activeRegion)?.label : 'Região' }}</span>
        <svg class="chevron" width="10" height="6" viewBox="0 0 10 6" fill="none"><path d="M1 1l4 4 4-4" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"/></svg>
        <div v-if="openMenu === 'region'" class="dropdown-menu" @click.stop>
          <button v-for="r in regionOptions" :key="r.value" class="dropdown-item"
            :class="{ active: activeRegion === r.value }"
            @click="activeRegion = r.value; openMenu = ''; currentPage = 1; loadPlayers()">
            {{ r.label }}
          </button>
        </div>
      </div>

      <!-- Search -->
      <div class="search-box">
        <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="#6b7a8d" stroke-width="2"><circle cx="11" cy="11" r="8"/><path d="m21 21-4.35-4.35"/></svg>
        <input v-model="searchQuery" placeholder="Buscar jogador..." class="search-input"
          @input="onSearchInput" />
      </div>

      <button v-if="hasActiveFilters" class="clear-btn" @click="clearFilters">
        <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M18 6L6 18M6 6l12 12"/></svg>
        Limpar
      </button>
    </div>

    <!-- Active chips -->
    <div v-if="hasActiveFilters" class="active-chips">
      <span v-if="activeStatus !== 'all'" class="chip" @click="activeStatus = 'all'; currentPage = 1; loadPlayers()">
        Status: {{ statusLabel(activeStatus) }} <span class="chip-x">×</span>
      </span>
      <span v-if="activeRole !== 'all'" class="chip" @click="activeRole = 'all'; currentPage = 1; loadPlayers()">
        Função: {{ roleLabel(activeRole) }} <span class="chip-x">×</span>
      </span>
      <span v-if="activeNationality" class="chip" @click="activeNationality = ''; currentPage = 1; loadPlayers()">
        País: {{ countryName(activeNationality) }} <span class="chip-x">×</span>
      </span>
      <span v-if="activeRegion" class="chip" @click="activeRegion = ''; currentPage = 1; loadPlayers()">
        Região: {{ regionOptions.find(r => r.value === activeRegion)?.label }} <span class="chip-x">×</span>
      </span>
      <span v-if="searchQuery" class="chip" @click="searchQuery = ''; currentPage = 1; loadPlayers()">
        Busca: "{{ searchQuery }}" <span class="chip-x">×</span>
      </span>
    </div>

    <!-- Loading -->
    <div v-if="loading" class="loading-state">
      <div class="skeleton-cards"><div v-for="n in 3" :key="n" class="skeleton-card-big"></div></div>
      <div class="skeleton-table"><div v-for="n in 8" :key="n" class="skeleton-row"></div></div>
    </div>

    <template v-else>
      <!-- Empty -->
      <div v-if="allPlayers.length === 0" class="empty-state">
        <svg width="48" height="48" viewBox="0 0 24 24" fill="none" stroke="#293241" stroke-width="1.5"><circle cx="12" cy="12" r="10"/><path d="M8 15s1.5 2 4 2 4-2 4-2"/><line x1="9" y1="9" x2="9.01" y2="9"/><line x1="15" y1="9" x2="15.01" y2="9"/></svg>
        <h3>Nenhum jogador encontrado</h3>
        <p>Tente ajustar os filtros ou buscar por outro termo.</p>
      </div>

      <template v-else>
        <!-- Featured Cards (top 3) -->
        <div v-if="featured.length > 0 && currentPage === 1 && !searchQuery" class="featured-section">
          <h2 class="section-title">Destaques</h2>
          <div class="featured-grid">
            <a v-for="p in featured" :key="p.id" :href="'/jogador/' + p.slug" class="featured-card">
              <div class="fc-status-bar" :class="'bar-' + p.status"></div>
              <div class="fc-top">
                <div class="fc-avatar">
                  <img v-if="p.imageUrl" :src="p.imageUrl" :alt="p.nickname" loading="lazy" @error="p.imageUrl = ''" />
                  <span v-else class="fc-initials">{{ getInitials(p.nickname) }}</span>
                </div>
                <div class="fc-info">
                  <span class="fc-nick">
                    <img v-if="p.nationality" :src="`https://flagcdn.com/20x15/${p.nationality.toLowerCase()}.png`" :alt="p.nationality" class="flag-icon" loading="lazy" />
                    {{ p.nickname }}
                  </span>
                  <span class="fc-realname" v-if="p.firstName">{{ p.firstName }} {{ p.lastName }}</span>
                  <div class="fc-badges">
                    <span class="status-badge" :class="'badge-' + p.status">{{ statusLabel(p.status) }}</span>
                    <span v-if="effectiveRole(p)" class="role-badge">{{ displayRole(p.game, effectiveRole(p)) }}</span>
                  </div>
                </div>
              </div>
              <div class="fc-footer">
                <span class="fc-detail"><svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect x="2" y="7" width="20" height="14" rx="2" ry="2"/><path d="M16 7V5a4 4 0 00-8 0v2"/></svg> {{ gameLabel(p.game) }}</span>
                <span class="fc-detail" v-if="p.currentTeamName"><svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M17 21v-2a4 4 0 00-4-4H5a4 4 0 00-4 4v2"/><circle cx="9" cy="7" r="4"/></svg> Ex-{{ p.currentTeamName }}</span>
                <span class="fc-detail" v-if="p.nationality">{{ countryName(p.nationality) }}</span>
              </div>
              <div class="fc-socials" v-if="p.twitterUrl || p.twitchUrl || p.steamUrl || p.instagramUrl">
                <a v-if="p.twitterUrl" :href="p.twitterUrl" target="_blank" rel="noopener noreferrer" @click.stop class="social-link" title="Twitter/X">𝕏</a>
                <a v-if="p.twitchUrl" :href="p.twitchUrl" target="_blank" rel="noopener noreferrer" @click.stop class="social-link twitch" title="Twitch">▶</a>
                <a v-if="p.steamUrl" :href="p.steamUrl" target="_blank" rel="noopener noreferrer" @click.stop class="social-link steam" title="Steam">🎮</a>
                <a v-if="p.instagramUrl" :href="p.instagramUrl" target="_blank" rel="noopener noreferrer" @click.stop class="social-link ig" title="Instagram">📷</a>
              </div>
            </a>
          </div>
        </div>

        <!-- Players Table -->
        <div class="list-section">
          <div class="list-header">
            <h2 class="section-title">{{ allPlayers.length }} jogador{{ allPlayers.length !== 1 ? 'es' : '' }}</h2>
          </div>
          <div class="table-wrap">
            <table class="fa-table">
              <thead>
                <tr>
                  <th class="col-avatar"></th>
                  <th class="col-player">Jogador</th>
                  <th class="col-game">Jogo</th>
                  <th class="col-role">Função</th>
                  <th class="col-team">Último Time</th>
                  <th class="col-nat">País</th>
                  <th class="col-status">Status</th>
                  <th class="col-links">Links</th>
                </tr>
              </thead>
              <tbody>
                <tr v-for="p in paginatedPlayers" :key="p.id" class="fa-row" @click="goToPlayer(p.slug)">
                  <td class="col-avatar">
                    <div class="row-avatar">
                      <img v-if="p.imageUrl" :src="p.imageUrl" :alt="p.nickname" loading="lazy" @error="p.imageUrl = ''" />
                      <span v-else class="row-initials">{{ getInitials(p.nickname) }}</span>
                    </div>
                  </td>
                  <td class="col-player">
                    <div class="row-player-info">
                      <span class="row-nick">
                        <img v-if="p.nationality" :src="`https://flagcdn.com/16x12/${p.nationality.toLowerCase()}.png`" :alt="p.nationality" class="flag-icon-sm" loading="lazy" />
                        {{ p.nickname }}
                      </span>
                      <span class="row-realname" v-if="p.firstName">{{ p.firstName }} {{ p.lastName }}</span>
                    </div>
                  </td>
                  <td class="col-game">
                    <span class="game-badge" :class="'game-' + p.game">{{ gameLabel(p.game) }}</span>
                  </td>
                  <td class="col-role">
                    <span class="role-text" v-if="effectiveRole(p)">{{ displayRole(p.game, effectiveRole(p)) }}</span>
                    <span v-else class="role-text muted">—</span>
                  </td>
                  <td class="col-team">
                    <span class="team-text" v-if="p.currentTeamName">{{ p.currentTeamName }}</span>
                    <span v-else class="team-text muted">—</span>
                  </td>
                  <td class="col-nat">
                    <span v-if="p.nationality" class="nat-text">
                      <img :src="`https://flagcdn.com/16x12/${p.nationality.toLowerCase()}.png`" :alt="p.nationality" class="flag-icon-sm" loading="lazy" />
                      {{ p.nationality.toUpperCase() }}
                    </span>
                    <span v-else class="nat-text muted">—</span>
                  </td>
                  <td class="col-status">
                    <span class="status-badge sm" :class="'badge-' + p.status">{{ statusLabel(p.status) }}</span>
                  </td>
                  <td class="col-links">
                    <div class="row-socials">
                      <a v-if="p.twitterUrl" :href="p.twitterUrl" target="_blank" rel="noopener noreferrer" @click.stop class="row-soc" title="X">𝕏</a>
                      <a v-if="p.twitchUrl" :href="p.twitchUrl" target="_blank" rel="noopener noreferrer" @click.stop class="row-soc twitch" title="Twitch">▶</a>
                      <a v-if="p.steamUrl" :href="p.steamUrl" target="_blank" rel="noopener noreferrer" @click.stop class="row-soc steam" title="Steam">🎮</a>
                    </div>
                  </td>
                </tr>
              </tbody>
            </table>
          </div>

          <!-- Pagination -->
          <div v-if="totalPages > 1" class="pagination">
            <button class="page-btn" :disabled="currentPage <= 1" @click="goToPage(currentPage - 1)">‹</button>
            <template v-for="pg in paginationRange" :key="pg">
              <span v-if="pg === '...'" class="page-ellipsis">…</span>
              <button v-else class="page-btn" :class="{ active: currentPage === pg }" @click="goToPage(pg as number)">{{ pg }}</button>
            </template>
            <button class="page-btn" :disabled="currentPage >= totalPages" @click="goToPage(currentPage + 1)">›</button>
          </div>
        </div>

        <!-- Recent Moves Timeline -->
        <div v-if="recentMoves.length > 0 && currentPage === 1" class="timeline-section">
          <h2 class="section-title">Movimentações Recentes</h2>
          <div class="timeline">
            <div v-for="(mv, mi) in recentMoves" :key="mi" class="timeline-item" :class="{ last: mi === recentMoves.length - 1 }">
              <div class="timeline-dot" :class="'dot-' + mv.type"></div>
              <div class="timeline-content">
                <span class="timeline-date">{{ mv.date }}</span>
                <span class="timeline-text">
                  <template v-if="mv.action === 'left' && mv.team"><strong>{{ mv.nickname }}</strong> saiu da <strong>{{ mv.team }}</strong> — agora Free Agent</template>
                  <template v-else-if="mv.action === 'left'"><strong>{{ mv.nickname }}</strong> disponível como Free Agent</template>
                  <template v-else-if="mv.action === 'benched' && mv.team"><strong>{{ mv.nickname }}</strong> foi movido para o banco da <strong>{{ mv.team }}</strong></template>
                  <template v-else-if="mv.action === 'benched'"><strong>{{ mv.nickname }}</strong> foi movido para o banco</template>
                  <template v-else><strong>{{ mv.nickname }}</strong> se aposentou</template>
                </span>
              </div>
            </div>
          </div>
        </div>
      </template>
    </template>
  </div>
</template>

<script setup lang="ts">
import { ref, computed, onMounted, onServerPrefetch } from 'vue';
import { useHead } from '@unhead/vue';

const isSSR = import.meta.env.SSR;
const apiBase = isSSR ? (import.meta.env.VITE_API_URL || 'http://localhost:5000') : '';

useHead({
  title: 'Free Agents — ProPlay News',
  meta: [
    { name: 'description', content: 'Portal de free agents de esports: encontre jogadores profissionais de CS2, Valorant, LoL e Dota 2 sem time, no banco ou aposentados. Filtre por função, país e região.' },
    { property: 'og:type', content: 'website' },
    { property: 'og:title', content: 'Free Agents — ProPlay News' },
    { property: 'og:description', content: 'Encontre jogadores profissionais sem time por jogo, função e nacionalidade.' },
    { name: 'twitter:card', content: 'summary' },
  ],
  link: [{ rel: 'canonical', href: `${isSSR ? (import.meta.env.VITE_WEBSITE_URL || '') : window.location.origin}/free-agents` }]
});

const COUNTRY_NAMES: Record<string, string> = {
  BR: 'Brasil', US: 'Estados Unidos', RU: 'Rússia', UA: 'Ucrânia', DK: 'Dinamarca',
  SE: 'Suécia', FI: 'Finlândia', DE: 'Alemanha', FR: 'França', PL: 'Polônia',
  KZ: 'Cazaquistão', BA: 'Bósnia', RS: 'Sérvia', ME: 'Montenegro', MK: 'Macedônia do Norte',
  CN: 'China', KR: 'Coreia do Sul', JP: 'Japão', PH: 'Filipinas', ID: 'Indonésia',
  TH: 'Tailândia', VN: 'Vietnã', MY: 'Malásia', SG: 'Singapura', TW: 'Taiwan',
  AR: 'Argentina', CL: 'Chile', MX: 'México', PE: 'Peru', CO: 'Colômbia',
  UY: 'Uruguai', EC: 'Equador', BO: 'Bolívia', VE: 'Venezuela', PY: 'Paraguai',
  CA: 'Canadá', AU: 'Austrália', NZ: 'Nova Zelândia', GB: 'Reino Unido',
  ES: 'Espanha', IT: 'Itália', PT: 'Portugal', NL: 'Holanda', BE: 'Bélgica',
  AT: 'Áustria', CH: 'Suíça', CZ: 'Tchéquia', SK: 'Eslováquia', NO: 'Noruega',
  HU: 'Hungria', RO: 'Romênia', BG: 'Bulgária', HR: 'Croácia', SI: 'Eslovênia',
  EE: 'Estônia', LV: 'Letônia', LT: 'Lituânia', GR: 'Grécia', TR: 'Turquia',
  IL: 'Israel', SA: 'Arábia Saudita', AE: 'Emirados Árabes', IN: 'Índia',
  PK: 'Paquistão', EG: 'Egito', ZA: 'África do Sul', MA: 'Marrocos', TN: 'Tunísia',
  MN: 'Mongólia', GE: 'Geórgia', AM: 'Armênia', AZ: 'Azerbaijão', UZ: 'Uzbequistão',
  BY: 'Bielorrússia', MD: 'Moldávia', IE: 'Irlanda', IS: 'Islândia',
  JO: 'Jordânia', LB: 'Líbano', KW: 'Kuwait', QA: 'Catar', BH: 'Bahrein',
};

const statusTabs = [
  { label: 'Todos', value: 'all' },
  { label: 'Free Agent', value: 'free_agent' },
  { label: 'Benched', value: 'benched' },
  { label: 'Retired', value: 'retired' },
];

const gameTabs = [
  { label: 'CS2', value: 'csgo' },
  { label: 'Valorant', value: 'valorant' },
  { label: 'LoL', value: 'lol' },
  { label: 'Dota 2', value: 'dota2' },
  { label: 'R6', value: 'r6siege' },
];

const regionOptions = [
  { label: 'Global', value: '' },
  { label: 'Américas', value: 'americas' },
  { label: 'Europa', value: 'europe' },
  { label: 'Ásia', value: 'asia' },
];

const activeStatus = ref('all');
const activeGame = ref('csgo');
const activeRole = ref('all');
const activeRegion = ref('');
const activeNationality = ref('');
const searchQuery = ref('');
const nationalitySearch = ref('');
const allPlayers = ref<any[]>([]);
const nationalities = ref<Array<{ code: string; count: number }>>([]);
const loading = ref(true);
const currentPage = ref(1);
const perPage = 25;
const openMenu = ref('');
const totalFree = ref(0);
const totalBenched = ref(0);
const totalRetired = ref(0);
let searchTimeout: ReturnType<typeof setTimeout> | null = null;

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

const featured = computed(() => allPlayers.value.filter(p => p.imageUrl).slice(0, 3));

const totalPages = computed(() => Math.ceil(allPlayers.value.length / perPage));

const paginatedPlayers = computed(() => {
  const start = (currentPage.value - 1) * perPage;
  return allPlayers.value.slice(start, start + perPage);
});

const paginationRange = computed(() => {
  const total = totalPages.value;
  const cur = currentPage.value;
  const pages: (number | string)[] = [];
  if (total <= 7) { for (let i = 1; i <= total; i++) pages.push(i); return pages; }
  pages.push(1);
  if (cur > 3) pages.push('...');
  for (let i = Math.max(2, cur - 1); i <= Math.min(total - 1, cur + 1); i++) pages.push(i);
  if (cur < total - 2) pages.push('...');
  pages.push(total);
  return pages;
});

const filteredNationalities = computed(() => {
  if (!nationalitySearch.value) return nationalities.value;
  const q = nationalitySearch.value.toLowerCase();
  return nationalities.value.filter(n =>
    n.code.toLowerCase().includes(q) ||
    (COUNTRY_NAMES[n.code] || '').toLowerCase().includes(q)
  );
});

const hasActiveFilters = computed(() =>
  activeStatus.value !== 'all' || activeRole.value !== 'all' || activeRegion.value !== '' ||
  activeNationality.value !== '' || searchQuery.value !== ''
);

const recentMoves = computed(() => {
  return allPlayers.value.slice(0, 8).map(p => {
    const isFree = p.status === 'free_agent';
    const isBenched = p.status === 'benched';
    return {
      type: isFree ? 'free' : isBenched ? 'benched' : 'signed',
      date: p.updatedAt ? new Date(p.updatedAt).toLocaleDateString('pt-BR', { day: '2-digit', month: 'short', year: 'numeric' }) : '',
      nickname: p.nickname || '',
      team: p.currentTeamName || '',
      action: isFree ? 'left' as const : isBenched ? 'benched' as const : 'retired' as const,
    };
  });
});

function toggleMenu(name: string) {
  openMenu.value = openMenu.value === name ? '' : name;
  if (name === 'nationality') nationalitySearch.value = '';
}

function switchGame(game: string) {
  activeGame.value = game;
  activeRole.value = 'all';
  currentPage.value = 1;
  loadPlayers();
  loadNationalities();
}

function clearFilters() {
  activeStatus.value = 'all';
  activeRole.value = 'all';
  activeRegion.value = '';
  activeNationality.value = '';
  searchQuery.value = '';
  currentPage.value = 1;
  loadPlayers();
}

function onSearchInput() {
  if (searchTimeout) clearTimeout(searchTimeout);
  searchTimeout = setTimeout(() => { currentPage.value = 1; loadPlayers(); }, 350);
}

function countryName(code: string): string {
  return COUNTRY_NAMES[code] || code;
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

async function loadPlayers() {
  loading.value = true;
  try {
    const params = new URLSearchParams();
    params.set('game', activeGame.value);
    if (activeRole.value !== 'all') params.set('role', activeRole.value);
    if (activeRegion.value) params.set('region', activeRegion.value);
    if (activeNationality.value) params.set('nationality', activeNationality.value);
    if (searchQuery.value) params.set('search', searchQuery.value);
    params.set('limit', '200');

    if (activeStatus.value === 'all') {
      params.set('status', 'free_agent');
      const url1 = isSSR ? `${apiBase}/esports/players?${params}` : `/api/esports/players?${params}`;
      const res1 = await fetch(url1);
      const json1 = await res1.json();
      const data1 = (json1.result || json1).data || [];

      params.set('status', 'benched');
      const url2 = isSSR ? `${apiBase}/esports/players?${params}` : `/api/esports/players?${params}`;
      const res2 = await fetch(url2);
      const json2 = await res2.json();
      const data2 = (json2.result || json2).data || [];

      params.set('status', 'retired');
      const url3 = isSSR ? `${apiBase}/esports/players?${params}` : `/api/esports/players?${params}`;
      const res3 = await fetch(url3);
      const json3 = await res3.json();
      const data3 = (json3.result || json3).data || [];

      allPlayers.value = [...data1, ...data2, ...data3].map(hydrateSocials);
      totalFree.value = data1.length;
      totalBenched.value = data2.length;
      totalRetired.value = data3.length;
    } else {
      params.set('status', activeStatus.value);
      const url = isSSR ? `${apiBase}/esports/players?${params}` : `/api/esports/players?${params}`;
      const res = await fetch(url);
      const json = await res.json();
      allPlayers.value = ((json.result || json).data || []).map(hydrateSocials);
      totalFree.value = activeStatus.value === 'free_agent' ? allPlayers.value.length : 0;
      totalBenched.value = activeStatus.value === 'benched' ? allPlayers.value.length : 0;
      totalRetired.value = activeStatus.value === 'retired' ? allPlayers.value.length : 0;
    }
  } catch {
    allPlayers.value = [];
  } finally {
    loading.value = false;
  }
}

const SOCIAL_HOSTS: Record<string, string[]> = {
  twitter: ['x.com', 'twitter.com', 'www.twitter.com'],
  twitch: ['twitch.tv', 'www.twitch.tv'],
  steam: ['steamcommunity.com'],
  instagram: ['instagram.com', 'www.instagram.com'],
  youtube: ['youtube.com', 'www.youtube.com', 'youtu.be'],
};
function safeSocialUrl(val: string, field: string): string {
  if (!val) return '';
  try {
    const u = new URL(val);
    if (u.protocol !== 'https:') return '';
    const allowed = SOCIAL_HOSTS[field];
    if (!allowed || !allowed.includes(u.hostname)) return '';
    return val;
  } catch { return ''; }
}
function hydrateSocials(p: any): any {
  if (p.socialJson) {
    try {
      const s = typeof p.socialJson === 'string' ? JSON.parse(p.socialJson) : p.socialJson;
      p.twitterUrl = safeSocialUrl(s.twitter || '', 'twitter');
      p.twitchUrl = safeSocialUrl(s.twitch || '', 'twitch');
      p.steamUrl = safeSocialUrl(s.steam || '', 'steam');
      p.instagramUrl = safeSocialUrl(s.instagram || '', 'instagram');
      p.youtubeUrl = safeSocialUrl(s.youtube || '', 'youtube');
    } catch {}
  }
  return p;
}

function goToPage(pg: number | string) {
  if (typeof pg !== 'number') return;
  currentPage.value = pg;
  if (!isSSR) window.scrollTo({ top: 0, behavior: 'smooth' });
}

function goToPlayer(slug: string) {
  if (!isSSR) window.location.href = '/jogador/' + slug;
}

function getInitials(name: string): string {
  return name ? name.substring(0, 2).toUpperCase() : '??';
}

function gameLabel(game: string): string {
  const map: Record<string, string> = { csgo: 'CS2', valorant: 'Valorant', lol: 'LoL', dota2: 'Dota 2', r6siege: 'R6' };
  return map[game] || game;
}

function effectiveRole(p: any): string {
  if (p.role) return p.role;
  if (p.game === 'csgo') return 'rifler';
  return '';
}

function displayRole(game: string, role: string): string {
  if (!role) return '—';
  const roleMap: Record<string, Record<string, string>> = {
    dota2: { '1': 'Carry', '2': 'Mid', '3': 'Offlane', '4': 'Soft Sup', '5': 'Hard Sup' },
    lol: { sup: 'Support', jun: 'Jungle', top: 'Top', mid: 'Mid', adc: 'ADC' },
    csgo: { awper: 'AWPer', rifler: 'Rifler', entry: 'Entry', igl: 'IGL', support: 'Suporte', lurker: 'Lurker' },
    valorant: { duelist: 'Duelista', controller: 'Controlador', sentinel: 'Sentinela', initiator: 'Iniciador' },
    r6siege: { entry: 'Entry', support: 'Suporte', flex: 'Flex', igl: 'IGL', anchor: 'Anchor' },
  };
  return roleMap[game]?.[role] || role.charAt(0).toUpperCase() + role.slice(1);
}

function roleLabel(role: string): string {
  const map: Record<string, string> = {
    soft_support: 'Soft Sup', hard_support: 'Hard Sup',
    offlane: 'Offlane', carry: 'Carry', jungle: 'Jungle',
    support: 'Suporte', adc: 'ADC', top: 'Top', mid: 'Mid',
    awper: 'AWPer', rifler: 'Rifler', entry: 'Entry',
    igl: 'IGL', lurker: 'Lurker',
    duelist: 'Duelista', controller: 'Controlador',
    sentinel: 'Sentinela', initiator: 'Iniciador',
    flex: 'Flex', anchor: 'Anchor',
  };
  return map[role] || role.charAt(0).toUpperCase() + role.slice(1);
}

function statusLabel(status: string): string {
  const map: Record<string, string> = { free_agent: 'FREE AGENT', benched: 'BENCHED', retired: 'RETIRED' };
  return map[status] || status.toUpperCase();
}

if (!isSSR) {
  document.addEventListener('click', () => { openMenu.value = ''; });
}

onServerPrefetch(async () => { await Promise.all([loadPlayers(), loadNationalities()]); });
onMounted(() => { if (allPlayers.value.length === 0) loadPlayers(); if (nationalities.value.length === 0) loadNationalities(); });
</script>

<style scoped>
.fa-page { max-width: 1250px; margin: 0 auto; padding: 0 1rem 3rem; }

/* Header */
.page-header { display: flex; justify-content: space-between; align-items: flex-start; gap: 1.5rem; margin-bottom: 1.25rem; flex-wrap: wrap; }
.header-left { flex: 1; min-width: 280px; }
.page-title { margin: 0 0 0.35rem; font-size: 2rem; font-weight: 800; color: #F2F5F8; }
.page-subtitle { margin: 0; font-size: 0.8125rem; color: #A2ADBA; max-width: 600px; line-height: 1.5; }
.header-stats { display: flex; gap: 1rem; }
.hstat { display: flex; flex-direction: column; align-items: center; padding: 0.75rem 1.25rem; background: #131923; border: 1px solid #293241; border-radius: 8px; min-width: 80px; }
.hstat-num { font-size: 1.5rem; font-weight: 800; color: #B9F34A; }
.hstat-label { font-size: 0.625rem; font-weight: 600; color: #6b7a8d; text-transform: uppercase; letter-spacing: 0.05em; }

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

/* Filters */
.filters-bar { display: flex; gap: 0.5rem; margin-bottom: 0.75rem; flex-wrap: wrap; align-items: center; }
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
  max-height: 280px; overflow-y: auto;
}
.dropdown-wide { min-width: 220px; }
.dropdown-search {
  width: calc(100% - 1rem); margin: 0.25rem 0.5rem; padding: 0.375rem 0.5rem;
  background: #0B0E13; border: 1px solid #293241; border-radius: 4px;
  color: #F2F5F8; font-size: 0.75rem; outline: none;
}
.dropdown-item {
  display: flex; align-items: center; gap: 0.5rem; width: 100%;
  padding: 0.4rem 0.75rem; font-size: 0.8125rem; color: #A2ADBA;
  background: none; border: none; cursor: pointer; text-align: left;
}
.dropdown-item:hover { background: #192230; color: #F2F5F8; }
.dropdown-item.active { color: #B9F34A; font-weight: 700; }
.count-badge { font-size: 0.6875rem; color: #6b7a8d; }

.search-box {
  display: flex; align-items: center; gap: 0.4rem;
  padding: 0.5rem 0.75rem; background: #131923; border-radius: 8px;
  border: 1px solid #293241; flex: 1; max-width: 220px; min-width: 140px;
}
.search-input {
  background: none; border: none; color: #F2F5F8; font-size: 0.8125rem;
  outline: none; width: 100%;
}
.search-input::placeholder { color: #6b7a8d; }

.clear-btn {
  display: flex; align-items: center; gap: 0.25rem;
  padding: 0.5rem 0.75rem; font-size: 0.75rem; font-weight: 600;
  background: none; color: #e53e3e; border: 1px solid rgba(229,62,62,0.3);
  border-radius: 8px; cursor: pointer;
}
.clear-btn:hover { background: rgba(229,62,62,0.08); }

/* Active chips */
.active-chips { display: flex; gap: 0.375rem; margin-bottom: 1rem; flex-wrap: wrap; }
.chip {
  display: inline-flex; align-items: center; gap: 0.375rem;
  padding: 0.3rem 0.625rem; font-size: 0.6875rem; font-weight: 600;
  background: rgba(185,243,74,0.1); color: #B9F34A; border-radius: 999px;
  cursor: pointer; transition: background 0.15s;
}
.chip:hover { background: rgba(185,243,74,0.2); }
.chip-x { font-size: 0.875rem; line-height: 1; }

.flag-icon { width: 20px; height: 15px; border-radius: 2px; object-fit: cover; flex-shrink: 0; }
.flag-icon-sm { width: 16px; height: 12px; border-radius: 2px; vertical-align: middle; margin-right: 2px; }

/* Section title */
.section-title { font-size: 0.9375rem; font-weight: 700; color: #F2F5F8; margin: 0; }
.list-header { display: flex; align-items: center; justify-content: space-between; margin-bottom: 0.75rem; }

/* Featured */
.featured-section { margin-bottom: 1.5rem; }
.featured-section .section-title { margin-bottom: 0.75rem; }
.featured-grid { display: grid; grid-template-columns: repeat(3, 1fr); gap: 0.75rem; }
.featured-card {
  display: block; text-decoration: none; position: relative;
  background: #131923; border-radius: 10px; padding: 1.25rem;
  transition: all 0.2s; border: 1px solid #293241; overflow: hidden;
}
.featured-card:hover { border-color: #3d4f63; transform: translateY(-2px); }
.fc-status-bar { position: absolute; top: 0; left: 0; right: 0; height: 3px; }
.bar-free_agent { background: #B9F34A; }
.bar-benched { background: #F59E0B; }
.bar-retired { background: #6b7a8d; }

.fc-top { display: flex; gap: 1rem; margin-bottom: 0.75rem; }
.fc-avatar {
  width: 72px; height: 72px; border-radius: 8px; background: #0B0E13;
  flex-shrink: 0; overflow: hidden; display: flex; align-items: center; justify-content: center;
}
.fc-avatar img { width: 100%; height: 100%; object-fit: cover; }
.fc-initials { font-size: 1rem; font-weight: 800; color: #6b7a8d; }
.fc-info { display: flex; flex-direction: column; gap: 0.25rem; min-width: 0; }
.fc-nick { font-size: 1.125rem; font-weight: 800; color: #F2F5F8; display: flex; align-items: center; gap: 0.375rem; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.fc-realname { font-size: 0.75rem; color: #6b7a8d; }
.fc-badges { display: flex; gap: 0.375rem; flex-wrap: wrap; }

.status-badge {
  display: inline-block; padding: 0.1875rem 0.5rem; font-size: 0.625rem;
  font-weight: 700; border-radius: 3px; width: fit-content;
}
.status-badge.sm { font-size: 0.5625rem; padding: 0.125rem 0.375rem; }
.badge-free_agent { background: rgba(185,243,74,0.15); color: #B9F34A; }
.badge-benched { background: rgba(245,158,11,0.15); color: #F59E0B; }
.badge-retired { background: rgba(107,122,141,0.2); color: #6b7a8d; }

.role-badge {
  display: inline-block; padding: 0.1875rem 0.5rem; font-size: 0.625rem;
  font-weight: 600; border-radius: 3px; background: rgba(59,130,246,0.15); color: #60a5fa;
}

.fc-footer { display: flex; gap: 0.5rem; flex-wrap: wrap; }
.fc-detail {
  display: flex; align-items: center; gap: 0.25rem;
  font-size: 0.6875rem; color: #6b7a8d;
  padding: 0.125rem 0.5rem; background: #0B0E13; border-radius: 4px;
}

.fc-socials { display: flex; gap: 0.375rem; margin-top: 0.5rem; }
.social-link {
  display: flex; align-items: center; justify-content: center;
  width: 24px; height: 24px; border-radius: 4px;
  background: #0B0E13; color: #A2ADBA; font-size: 0.75rem; font-weight: 700;
  text-decoration: none; transition: all 0.15s;
}
.social-link:hover { background: #293241; color: #F2F5F8; }
.social-link.twitch:hover { color: #9146FF; }
.social-link.steam:hover { color: #1b2838; background: #66C0F4; }
.social-link.ig:hover { color: #E1306C; }

/* Table */
.list-section { margin-bottom: 1.5rem; }
.table-wrap { background: #131923; border: 1px solid #293241; border-radius: 10px; overflow: hidden; }
.fa-table { width: 100%; border-collapse: collapse; }
.fa-table thead tr { border-bottom: 1px solid #293241; }
.fa-table th {
  padding: 0.75rem 1rem; text-align: left; font-size: 0.6875rem;
  font-weight: 700; text-transform: uppercase; color: #6b7a8d; letter-spacing: 0.03em;
}
.fa-table th.col-status { text-align: center; }
.fa-table th.col-links { text-align: center; width: 90px; }

.fa-row {
  border-bottom: 1px solid rgba(41,50,65,0.5); cursor: pointer; transition: background 0.15s;
}
.fa-row:hover { background: rgba(185,243,74,0.03); }
.fa-row:last-child { border-bottom: none; }
.fa-table td { padding: 0.625rem 1rem; vertical-align: middle; }

.col-avatar { width: 50px; }
.row-avatar {
  width: 36px; height: 36px; border-radius: 50%;
  background: #0B0E13; overflow: hidden;
  display: flex; align-items: center; justify-content: center;
}
.row-avatar img { width: 100%; height: 100%; object-fit: cover; }
.row-initials { font-size: 0.6875rem; font-weight: 800; color: #6b7a8d; }

.row-player-info { display: flex; flex-direction: column; gap: 0.125rem; }
.row-nick { font-size: 0.8125rem; font-weight: 700; color: #F2F5F8; display: flex; align-items: center; gap: 0.375rem; }
.row-realname { font-size: 0.6875rem; color: #6b7a8d; }

.game-badge { font-size: 0.6875rem; font-weight: 600; }
.game-csgo { color: #60a5fa; }
.game-valorant { color: #FF4654; }
.game-lol { color: #C084FC; }
.game-r6siege { color: #F59E0B; }
.game-dota2 { color: #e53e3e; }

.role-text { font-size: 0.8125rem; color: #A2ADBA; }

.col-links { text-align: center; }
.row-socials { display: flex; gap: 0.25rem; justify-content: center; }
.row-soc {
  display: flex; align-items: center; justify-content: center;
  width: 22px; height: 22px; border-radius: 3px;
  background: #0B0E13; color: #6b7a8d; font-size: 0.6875rem; font-weight: 700;
  text-decoration: none; transition: all 0.15s;
}
.row-soc:hover { background: #293241; color: #F2F5F8; }
.row-soc.twitch:hover { color: #9146FF; }
.row-soc.steam:hover { color: #66C0F4; }
.team-text { font-size: 0.8125rem; color: #A2ADBA; }
.nat-text { display: flex; align-items: center; gap: 0.375rem; font-size: 0.75rem; color: #A2ADBA; }
.muted { color: #3d4f63; }
.col-status { text-align: center; }

/* Pagination */
.pagination { display: flex; justify-content: center; gap: 0.25rem; padding: 1rem 0; }
.page-btn {
  min-width: 32px; height: 32px; display: flex; align-items: center; justify-content: center;
  background: #131923; border: 1px solid #293241; border-radius: 6px;
  color: #A2ADBA; font-size: 0.8125rem; font-weight: 600; cursor: pointer; transition: all 0.15s;
}
.page-btn:hover:not(:disabled) { border-color: #B9F34A; color: #B9F34A; }
.page-btn.active { background: #B9F34A; color: #0B0E13; border-color: #B9F34A; }
.page-btn:disabled { opacity: 0.3; cursor: default; }
.page-ellipsis { display: flex; align-items: center; color: #6b7a8d; padding: 0 0.25rem; }

/* Timeline */
.timeline-section { margin-bottom: 1.5rem; }
.timeline-section .section-title { margin-bottom: 0.75rem; }
.timeline { display: flex; flex-direction: column; padding-left: 1rem; border-left: 2px solid #293241; }
.timeline-item { position: relative; padding: 0 0 1.25rem 1.5rem; }
.timeline-item.last { padding-bottom: 0; }
.timeline-dot {
  position: absolute; left: -7px; top: 4px; width: 12px; height: 12px; border-radius: 50%;
}
.dot-free { background: #B9F34A; }
.dot-benched { background: #F59E0B; }
.dot-signed { background: #6b7a8d; }
.timeline-date { display: block; font-size: 0.625rem; color: #6b7a8d; margin-bottom: 0.25rem; }
.timeline-text { font-size: 0.8125rem; color: #A2ADBA; }
.timeline-text strong { color: #F2F5F8; }

/* Loading */
.skeleton-cards { display: grid; grid-template-columns: repeat(3, 1fr); gap: 0.75rem; margin-bottom: 1.5rem; }
.skeleton-card-big { height: 200px; border-radius: 10px; background: #131923; animation: pulse 1.5s infinite; }
.skeleton-table { display: flex; flex-direction: column; gap: 2px; }
.skeleton-row { height: 52px; background: #131923; animation: pulse 1.5s infinite; }
.skeleton-row:first-child { border-radius: 10px 10px 0 0; }
.skeleton-row:last-child { border-radius: 0 0 10px 10px; }
@keyframes pulse { 0%, 100% { opacity: 0.4; } 50% { opacity: 0.8; } }

.empty-state { text-align: center; padding: 4rem 1rem; }
.empty-state h3 { color: #F2F5F8; font-size: 1rem; margin: 0.75rem 0 0.25rem; }
.empty-state p { color: #6b7a8d; font-size: 0.8125rem; margin: 0; }

@media (max-width: 900px) {
  .featured-grid { grid-template-columns: 1fr; }
  .col-role, .col-nat { display: none; }
  .fa-table th.col-role, .fa-table th.col-nat { display: none; }
  .header-stats { display: none; }
}
@media (max-width: 640px) {
  .page-title { font-size: 1.25rem; }
  .skeleton-cards { grid-template-columns: 1fr; }
  .col-game, .col-team { display: none; }
  .fa-table th.col-game, .fa-table th.col-team { display: none; }
  .search-box { max-width: 100%; }
}
</style>
