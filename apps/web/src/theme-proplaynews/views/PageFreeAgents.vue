<template>
  <div class="free-agents-page">
    <div class="page-header">
      <h1 class="page-title">Free Agents</h1>
      <p class="page-subtitle">Jogadores disponiveis no mercado de transferencias</p>
    </div>

    <!-- Game Filter -->
    <div class="filter-row">
      <button v-for="g in gameTabs" :key="g.value" class="filter-btn"
        :class="{ active: activeGame === g.value }" @click="activeGame = g.value; loadFreeAgents()">
        {{ g.label }}
      </button>
    </div>

    <!-- Loading -->
    <div v-if="loading" class="loading-grid">
      <div v-for="n in 8" :key="n" class="skeleton-card"></div>
    </div>

    <!-- Empty -->
    <div v-else-if="players.length === 0" class="empty-state">
      <h3>Nenhum free agent encontrado</h3>
      <p>Nao ha jogadores sem time nesta categoria no momento.</p>
    </div>

    <!-- Free Agents List -->
    <div v-else class="agents-grid">
      <a v-for="p in players" :key="p.id" :href="'/jogador/' + p.slug" class="agent-card">
        <div class="agent-avatar">
          <img v-if="p.imageUrl" :src="p.imageUrl" :alt="p.nickname" @error="p.imageUrl = ''" />
          <span v-else class="avatar-initials">{{ getInitials(p.nickname) }}</span>
        </div>
        <div class="agent-info">
          <div class="agent-top">
            <span class="agent-nickname">{{ p.nickname }}</span>
            <span class="fa-badge">FREE AGENT</span>
          </div>
          <span class="agent-realname" v-if="p.firstName">{{ p.firstName }} {{ p.lastName }}</span>
          <div class="agent-meta">
            <span v-if="p.nationality">{{ countryCodeToFlag(p.nationality) }}</span>
            <span v-if="p.role" class="agent-role">{{ p.role }}</span>
            <span class="agent-game">{{ gameLabel(p.game) }}</span>
          </div>
        </div>
      </a>
    </div>
  </div>
</template>

<script setup lang="ts">
import { ref, onMounted, onServerPrefetch } from 'vue';
import { useHead } from '@unhead/vue';

const isSSR = import.meta.env.SSR;
const apiBase = isSSR ? (import.meta.env.VITE_API_URL || 'http://localhost:5000') : '';

useHead({ title: 'Free Agents — ProPlay News' });

const gameTabs = [
  { label: 'Todos', value: 'all' },
  { label: 'CS2', value: 'csgo' },
  { label: 'Valorant', value: 'valorant' },
  { label: 'LoL', value: 'lol' },
  { label: 'Dota 2', value: 'dota2' },
  { label: 'R6', value: 'r6siege' },
];

const activeGame = ref('all');
const players = ref<any[]>([]);
const loading = ref(true);

async function loadFreeAgents() {
  loading.value = true;
  try {
    const params = new URLSearchParams();
    if (activeGame.value !== 'all') params.set('game', activeGame.value);
    params.set('limit', '100');
    const url = isSSR
      ? `${apiBase}/esports/players/free-agents?${params}`
      : `/api/esports/players/free-agents?${params}`;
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

function getInitials(name: string): string {
  return name ? name.substring(0, 2).toUpperCase() : '??';
}

function gameLabel(game: string): string {
  const map: Record<string, string> = {
    csgo: 'CS2', valorant: 'Valorant', lol: 'LoL', dota2: 'Dota 2', r6siege: 'R6',
  };
  return map[game] || game;
}

function countryCodeToFlag(code: string): string {
  if (!code || code.length !== 2) return '';
  const base = 127397;
  return [...code.toUpperCase()].map(c => String.fromCodePoint(base + c.charCodeAt(0))).join('');
}

onServerPrefetch(() => loadFreeAgents());
onMounted(() => { if (players.value.length === 0) loadFreeAgents(); });
</script>

<style scoped>
.free-agents-page { max-width: 1200px; margin: 0 auto; padding: 0 1rem 3rem; }

.page-header { margin-bottom: 1.5rem; }
.page-title { font-size: 1.75rem; font-weight: 900; color: #f1f5f9; margin: 0 0 0.25rem; }
.page-subtitle { font-size: 0.875rem; color: #64748b; margin: 0; }

.filter-row { display: flex; gap: 0.4rem; flex-wrap: wrap; margin-bottom: 1.5rem; }
.filter-btn {
  padding: 0.5rem 1rem; border-radius: 8px; border: 1px solid rgba(148,163,184,0.1);
  background: rgba(15,23,42,0.6); color: #64748b; font-weight: 600; font-size: 0.82rem;
  cursor: pointer; transition: all 0.2s;
}
.filter-btn:hover { border-color: rgba(139,92,246,0.3); color: #94a3b8; }
.filter-btn.active { background: rgba(139,92,246,0.1); border-color: rgba(139,92,246,0.4); color: #c4b5fd; }

.agents-grid { display: flex; flex-direction: column; gap: 0.5rem; }
.agent-card {
  display: flex; align-items: center; gap: 1rem; text-decoration: none;
  padding: 0.75rem 1rem; border-radius: 10px;
  background: rgba(15,23,42,0.4); border: 1px solid rgba(148,163,184,0.06);
  transition: all 0.2s; cursor: pointer;
}
.agent-card:hover { border-color: rgba(56,189,248,0.3); background: rgba(56,189,248,0.03); }

.agent-avatar {
  width: 44px; height: 44px; border-radius: 50%; overflow: hidden; flex-shrink: 0;
  background: rgba(100,116,139,0.12); display: flex; align-items: center; justify-content: center;
  border: 2px solid rgba(56,189,248,0.2);
}
.agent-avatar img { width: 100%; height: 100%; object-fit: cover; }
.avatar-initials { font-size: 0.7rem; font-weight: 800; color: #64748b; }

.agent-info { flex: 1; min-width: 0; }
.agent-top { display: flex; align-items: center; gap: 0.5rem; }
.agent-nickname { font-weight: 800; font-size: 0.95rem; color: #e2e8f0; }
.fa-badge {
  font-size: 0.55rem; font-weight: 800; letter-spacing: 0.06em;
  color: #38bdf8; background: rgba(56,189,248,0.1); border: 1px solid rgba(56,189,248,0.2);
  padding: 0.1rem 0.4rem; border-radius: 4px;
}
.agent-realname { font-size: 0.75rem; color: #64748b; display: block; }
.agent-meta { display: flex; gap: 0.4rem; align-items: center; margin-top: 0.2rem; }
.agent-role { font-size: 0.68rem; color: #94a3b8; background: rgba(100,116,139,0.08); padding: 0.1rem 0.35rem; border-radius: 4px; }
.agent-game { font-size: 0.65rem; color: #c4b5fd; background: rgba(139,92,246,0.1); padding: 0.1rem 0.35rem; border-radius: 4px; }

.loading-grid { display: flex; flex-direction: column; gap: 0.5rem; }
.skeleton-card { height: 60px; border-radius: 10px; background: rgba(15,23,42,0.4); animation: pulse 1.5s infinite; }
@keyframes pulse { 0%, 100% { opacity: 0.4; } 50% { opacity: 0.8; } }

.empty-state { text-align: center; padding: 4rem 1rem; }
.empty-state h3 { color: #e2e8f0; }
.empty-state p { color: #64748b; }

@media (max-width: 640px) {
  .page-title { font-size: 1.3rem; }
}
</style>
