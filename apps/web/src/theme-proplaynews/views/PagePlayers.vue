<template>
  <div class="players-page">
    <div class="page-header">
      <h1 class="page-title">Ranking de Jogadores</h1>
      <p class="page-subtitle">Os melhores jogadores de e-Sports do mundo</p>
    </div>

    <!-- Filters -->
    <div class="filters">
      <div class="filter-row">
        <button v-for="g in gameTabs" :key="g.value" class="filter-btn"
          :class="{ active: activeGame === g.value }" @click="activeGame = g.value; loadPlayers()">
          {{ g.label }}
        </button>
      </div>
      <div class="filter-row">
        <button v-for="r in roleTabs" :key="r" class="filter-btn small"
          :class="{ active: activeRole === r }" @click="activeRole = r; loadPlayers()">
          {{ r === 'all' ? 'Todas as roles' : r }}
        </button>
      </div>
      <div class="search-bar">
        <input v-model="searchQuery" @input="debouncedSearch" type="text"
          placeholder="Buscar jogador, time..." class="search-input" />
      </div>
    </div>

    <!-- Loading -->
    <div v-if="loading" class="loading-grid">
      <div v-for="n in 12" :key="n" class="skeleton-card"></div>
    </div>

    <!-- Empty -->
    <div v-else-if="players.length === 0" class="empty-state">
      <h3>Nenhum jogador encontrado</h3>
      <p>Tente alterar os filtros ou aguarde a sincronizacao.</p>
    </div>

    <!-- Player Grid -->
    <div v-else class="players-grid">
      <a v-for="p in players" :key="p.id" :href="'/jogador/' + p.slug" class="player-card">
        <div class="card-header">
          <div class="card-avatar">
            <img v-if="p.imageUrl" :src="p.imageUrl" :alt="p.nickname" @error="p.imageUrl = ''" />
            <span v-else class="avatar-initials">{{ getInitials(p.nickname) }}</span>
          </div>
          <span class="card-status" :class="'status-' + p.status">{{ statusDot(p.status) }}</span>
        </div>
        <div class="card-body">
          <span class="card-nickname">{{ p.nickname }}</span>
          <span class="card-realname" v-if="p.firstName">{{ p.firstName }} {{ p.lastName }}</span>
          <div class="card-meta">
            <span v-if="p.nationality" class="card-flag">{{ countryCodeToFlag(p.nationality) }}</span>
            <span v-if="p.role" class="card-role">{{ p.role }}</span>
            <span class="card-game">{{ gameLabel(p.game) }}</span>
          </div>
          <div v-if="p.currentTeamName" class="card-team">
            <img v-if="p.currentTeamLogo" :src="p.currentTeamLogo" alt="" class="card-team-logo" />
            <span>{{ p.currentTeamName }}</span>
          </div>
        </div>
      </a>
    </div>

    <!-- Load more -->
    <div v-if="players.length > 0 && players.length >= currentLimit" class="load-more">
      <button @click="loadMore" class="load-more-btn">Ver mais jogadores</button>
    </div>
  </div>
</template>

<script setup lang="ts">
import { ref, computed, onMounted, onServerPrefetch } from 'vue';
import { useHead } from '@unhead/vue';

const isSSR = import.meta.env.SSR;
const apiBase = isSSR ? (import.meta.env.VITE_API_URL || 'http://localhost:5000') : '';

useHead({ title: 'Ranking de Jogadores — ProPlay News' });

const gameTabs = [
  { label: 'Todos', value: 'all' },
  { label: 'CS2', value: 'csgo' },
  { label: 'Valorant', value: 'valorant' },
  { label: 'LoL', value: 'lol' },
  { label: 'Dota 2', value: 'dota2' },
  { label: 'R6', value: 'r6siege' },
];

const activeGame = ref('all');
const activeRole = ref('all');
const searchQuery = ref('');
const players = ref<any[]>([]);
const loading = ref(true);
const currentLimit = ref(48);

const roleTabs = computed(() => {
  const roles: Record<string, string[]> = {
    all: ['all'],
    csgo: ['all', 'awper', 'rifler', 'entry', 'igl', 'support', 'lurker'],
    valorant: ['all', 'duelist', 'controller', 'sentinel', 'initiator', 'flex', 'igl'],
    lol: ['all', 'top', 'jungle', 'mid', 'adc', 'support'],
    dota2: ['all', 'carry', 'mid', 'offlane', 'soft_support', 'hard_support'],
    r6siege: ['all', 'entry', 'support', 'flex', 'igl', 'anchor'],
  };
  return roles[activeGame.value] || roles.all;
});

let debounceTimer: any = null;
function debouncedSearch() {
  clearTimeout(debounceTimer);
  debounceTimer = setTimeout(() => loadPlayers(), 300);
}

async function loadPlayers() {
  loading.value = true;
  try {
    const params = new URLSearchParams();
    if (activeGame.value !== 'all') params.set('game', activeGame.value);
    if (activeRole.value !== 'all') params.set('role', activeRole.value);
    if (searchQuery.value) params.set('search', searchQuery.value);
    params.set('limit', String(currentLimit.value));

    const url = isSSR
      ? `${apiBase}/esports/players?${params}`
      : `/api/esports/players?${params}`;
    const res = await fetch(url);
    const json = await res.json();
    const result = json.result || json;
    players.value = result.data || [];
  } catch {
    players.value = [];
  } finally {
    loading.value = false;
  }
}

function loadMore() {
  currentLimit.value += 48;
  loadPlayers();
}

function getInitials(name: string): string {
  return name ? name.substring(0, 2).toUpperCase() : '??';
}

function statusDot(status: string): string {
  const map: Record<string, string> = {
    active: 'Ativo', benched: 'Banco', free_agent: 'FA', retired: 'Ret', inactive: 'Ina',
  };
  return map[status] || status;
}

function gameLabel(game: string): string {
  const map: Record<string, string> = {
    csgo: 'CS2', valorant: 'VAL', lol: 'LoL', dota2: 'D2', r6siege: 'R6',
  };
  return map[game] || game;
}

function countryCodeToFlag(code: string): string {
  if (!code || code.length !== 2) return '';
  const base = 127397;
  return [...code.toUpperCase()].map(c => String.fromCodePoint(base + c.charCodeAt(0))).join('');
}

onServerPrefetch(() => loadPlayers());
onMounted(() => { if (players.value.length === 0) loadPlayers(); });
</script>

<style scoped>
.players-page { max-width: 1200px; margin: 0 auto; padding: 0 1rem 3rem; }

.page-header { margin-bottom: 1.5rem; }
.page-title { font-size: 1.75rem; font-weight: 900; color: #f1f5f9; margin: 0 0 0.25rem; }
.page-subtitle { font-size: 0.875rem; color: #64748b; margin: 0; }

.filters { margin-bottom: 1.5rem; display: flex; flex-direction: column; gap: 0.75rem; }
.filter-row { display: flex; gap: 0.4rem; flex-wrap: wrap; }
.filter-btn {
  padding: 0.5rem 1rem; border-radius: 8px; border: 1px solid rgba(148,163,184,0.1);
  background: rgba(15,23,42,0.6); color: #64748b; font-weight: 600; font-size: 0.82rem;
  cursor: pointer; transition: all 0.2s;
}
.filter-btn:hover { border-color: rgba(139,92,246,0.3); color: #94a3b8; }
.filter-btn.active { background: rgba(139,92,246,0.1); border-color: rgba(139,92,246,0.4); color: #c4b5fd; }
.filter-btn.small { padding: 0.35rem 0.75rem; font-size: 0.75rem; }

.search-bar { max-width: 400px; }
.search-input {
  width: 100%; padding: 0.6rem 1rem; border-radius: 10px;
  border: 1px solid rgba(148,163,184,0.1); background: rgba(15,23,42,0.5);
  color: #e2e8f0; font-size: 0.85rem; outline: none;
}
.search-input:focus { border-color: rgba(139,92,246,0.4); }
.search-input::placeholder { color: #475569; }

.players-grid {
  display: grid; grid-template-columns: repeat(auto-fill, minmax(220px, 1fr)); gap: 0.75rem;
}
.player-card {
  display: block; text-decoration: none; border-radius: 12px;
  background: rgba(15,23,42,0.5); border: 1px solid rgba(148,163,184,0.06);
  padding: 1rem; transition: all 0.2s; cursor: pointer;
}
.player-card:hover { border-color: rgba(139,92,246,0.3); transform: translateY(-2px); }

.card-header { display: flex; align-items: flex-start; justify-content: space-between; margin-bottom: 0.75rem; }
.card-avatar {
  width: 48px; height: 48px; border-radius: 50%; overflow: hidden;
  background: rgba(100,116,139,0.12); display: flex; align-items: center; justify-content: center;
  border: 1px solid rgba(148,163,184,0.08);
}
.card-avatar img { width: 100%; height: 100%; object-fit: cover; }
.avatar-initials { font-size: 0.75rem; font-weight: 800; color: #64748b; }

.card-status {
  font-size: 0.6rem; font-weight: 700; text-transform: uppercase;
  padding: 0.15rem 0.4rem; border-radius: 4px;
}
.status-active { color: #4ade80; background: rgba(74,222,128,0.1); }
.status-benched { color: #f59e0b; background: rgba(245,158,11,0.1); }
.status-free_agent { color: #38bdf8; background: rgba(56,189,248,0.1); }
.status-retired { color: #94a3b8; background: rgba(148,163,184,0.1); }
.status-inactive { color: #64748b; background: rgba(100,116,139,0.1); }

.card-body { display: flex; flex-direction: column; gap: 0.2rem; }
.card-nickname { font-size: 1rem; font-weight: 800; color: #e2e8f0; }
.card-realname { font-size: 0.75rem; color: #64748b; }
.card-meta { display: flex; gap: 0.4rem; align-items: center; margin-top: 0.25rem; }
.card-flag { font-size: 0.9rem; }
.card-role { font-size: 0.68rem; color: #94a3b8; background: rgba(100,116,139,0.08); padding: 0.1rem 0.35rem; border-radius: 4px; }
.card-game { font-size: 0.65rem; color: #c4b5fd; background: rgba(139,92,246,0.1); padding: 0.1rem 0.35rem; border-radius: 4px; }

.card-team {
  display: flex; align-items: center; gap: 0.4rem; margin-top: 0.4rem;
  font-size: 0.78rem; color: #94a3b8;
}
.card-team-logo { width: 18px; height: 18px; object-fit: contain; background: rgba(255,255,255,0.08); border-radius: 3px; padding: 1px; }

.loading-grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(220px, 1fr)); gap: 0.75rem; }
.skeleton-card { height: 180px; border-radius: 12px; background: rgba(15,23,42,0.4); animation: pulse 1.5s infinite; }
@keyframes pulse { 0%, 100% { opacity: 0.4; } 50% { opacity: 0.8; } }

.empty-state { text-align: center; padding: 4rem 1rem; }
.empty-state h3 { color: #e2e8f0; }
.empty-state p { color: #64748b; }

.load-more { display: flex; justify-content: center; padding: 2rem 0; }
.load-more-btn {
  padding: 0.75rem 2rem; border-radius: 100px; border: 1px solid rgba(148,163,184,0.15);
  background: rgba(15,23,42,0.5); color: #94a3b8; font-weight: 700; font-size: 0.85rem;
  cursor: pointer; transition: all 0.2s;
}
.load-more-btn:hover { border-color: rgba(139,92,246,0.4); color: #c4b5fd; }

@media (max-width: 640px) {
  .players-grid { grid-template-columns: repeat(2, 1fr); }
  .page-title { font-size: 1.3rem; }
}
</style>
