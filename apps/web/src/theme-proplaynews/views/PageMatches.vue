<template>
  <div class="matches-page">
    <div class="page-header">
      <h1 class="page-title">Partidas</h1>
      <p class="page-subtitle">Resultados e proximas partidas de e-Sports</p>
    </div>

    <!-- Game Filter -->
    <div class="filter-row">
      <button v-for="g in gameTabs" :key="g.value" class="filter-btn"
        :class="{ active: activeGame === g.value }" @click="activeGame = g.value; loadAll()">
        {{ g.label }}
      </button>
    </div>

    <!-- Status Tabs -->
    <div class="status-tabs">
      <button class="status-tab" :class="{ active: activeTab === 'upcoming' }" @click="activeTab = 'upcoming'">
        Proximas
        <span class="tab-count" v-if="upcoming.length">{{ upcoming.length }}</span>
      </button>
      <button class="status-tab" :class="{ active: activeTab === 'results' }" @click="activeTab = 'results'">
        Resultados
        <span class="tab-count" v-if="results.length">{{ results.length }}</span>
      </button>
    </div>

    <!-- Loading -->
    <div v-if="loading" class="loading-list">
      <div v-for="n in 8" :key="n" class="skeleton-row"></div>
    </div>

    <!-- Empty -->
    <div v-else-if="activeList.length === 0" class="empty-state">
      <h3>Nenhuma partida encontrada</h3>
      <p>Aguarde a sincronizacao ou altere os filtros.</p>
    </div>

    <!-- Matches -->
    <div v-else class="matches-list">
      <div v-for="m in activeList" :key="m.id" class="match-card" :class="{ live: m.status === 'running' }">
        <div class="match-meta">
          <span v-if="m.status === 'running'" class="live-badge">AO VIVO</span>
          <span class="match-tournament">{{ m.tournamentName || m.serieName }}</span>
          <span class="match-date">{{ formatDate(m.scheduledAt || m.startedAt) }}</span>
        </div>
        <div class="match-body">
          <div class="match-team left">
            <img v-if="m.team1Logo" :src="m.team1Logo" :alt="m.team1Name" class="team-logo" @error="m.team1Logo = ''" />
            <span class="team-name" :class="{ winner: m.team1Score > m.team2Score && m.status === 'finished' }">{{ m.team1Name || 'TBD' }}</span>
          </div>
          <div class="match-score-box">
            <span class="score" v-if="m.status === 'finished' || m.status === 'running'">
              {{ m.team1Score }} - {{ m.team2Score }}
            </span>
            <span class="time" v-else>{{ formatTime(m.scheduledAt) }}</span>
          </div>
          <div class="match-team right">
            <span class="team-name" :class="{ winner: m.team2Score > m.team1Score && m.status === 'finished' }">{{ m.team2Name || 'TBD' }}</span>
            <img v-if="m.team2Logo" :src="m.team2Logo" :alt="m.team2Name" class="team-logo" @error="m.team2Logo = ''" />
          </div>
        </div>
        <div class="match-game-badge">{{ gameLabel(m.game) }}</div>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import { ref, computed, onMounted, onServerPrefetch } from 'vue';
import { useHead } from '@unhead/vue';

const isSSR = import.meta.env.SSR;
const apiBase = isSSR ? (import.meta.env.VITE_API_URL || 'http://localhost:5000') : '';

useHead({ title: 'Partidas — ProPlay News' });

const gameTabs = [
  { label: 'Todos', value: 'all' },
  { label: 'CS2', value: 'csgo' },
  { label: 'Valorant', value: 'valorant' },
  { label: 'LoL', value: 'lol' },
  { label: 'Dota 2', value: 'dota2' },
];

const activeGame = ref('all');
const activeTab = ref('upcoming');
const upcoming = ref<any[]>([]);
const results = ref<any[]>([]);
const loading = ref(true);

const activeList = computed(() => activeTab.value === 'upcoming' ? upcoming.value : results.value);

async function loadAll() {
  loading.value = true;
  try {
    const gameParam = activeGame.value !== 'all' ? `&game=${activeGame.value}` : '';

    const [upRes, resRes] = await Promise.all([
      fetch(isSSR
        ? `${apiBase}/esports/matches/upcoming?limit=30${gameParam}`
        : `/api/esports/matches/upcoming?limit=30${gameParam}`),
      fetch(isSSR
        ? `${apiBase}/esports/matches/results?limit=30${gameParam}`
        : `/api/esports/matches/results?limit=30${gameParam}`),
    ]);

    const upJson = await upRes.json();
    const resJson = await resRes.json();

    upcoming.value = (upJson.result || upJson).data || [];
    results.value = (resJson.result || resJson).data || [];
  } catch {
    upcoming.value = [];
    results.value = [];
  } finally {
    loading.value = false;
  }
}

function gameLabel(game: string): string {
  const map: Record<string, string> = {
    csgo: 'CS2', valorant: 'VAL', lol: 'LoL', dota2: 'D2', r6siege: 'R6',
  };
  return map[game] || game || '';
}

function formatDate(d: string): string {
  if (!d) return '';
  return new Date(d).toLocaleDateString('pt-BR', { day: '2-digit', month: 'short' });
}

function formatTime(d: string): string {
  if (!d) return 'TBD';
  return new Date(d).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' });
}

onServerPrefetch(() => loadAll());
onMounted(() => { if (upcoming.value.length === 0 && results.value.length === 0) loadAll(); });
</script>

<style scoped>
.matches-page { max-width: 900px; margin: 0 auto; padding: 0 1rem 3rem; }

.page-header { margin-bottom: 1.5rem; }
.page-title { font-size: 1.75rem; font-weight: 900; color: #f1f5f9; margin: 0 0 0.25rem; }
.page-subtitle { font-size: 0.875rem; color: #64748b; margin: 0; }

.filter-row { display: flex; gap: 0.4rem; flex-wrap: wrap; margin-bottom: 1rem; }
.filter-btn {
  padding: 0.5rem 1rem; border-radius: 8px; border: 1px solid rgba(148,163,184,0.1);
  background: rgba(15,23,42,0.6); color: #64748b; font-weight: 600; font-size: 0.82rem;
  cursor: pointer; transition: all 0.2s;
}
.filter-btn:hover { border-color: rgba(139,92,246,0.3); color: #94a3b8; }
.filter-btn.active { background: rgba(139,92,246,0.1); border-color: rgba(139,92,246,0.4); color: #c4b5fd; }

.status-tabs { display: flex; gap: 0.4rem; margin-bottom: 1.5rem; }
.status-tab {
  display: flex; align-items: center; gap: 0.4rem;
  padding: 0.5rem 1.25rem; border-radius: 10px;
  border: 1px solid rgba(148,163,184,0.1); background: rgba(15,23,42,0.6);
  color: #64748b; font-weight: 700; font-size: 0.85rem; cursor: pointer; transition: all 0.2s;
}
.status-tab:hover { border-color: rgba(139,92,246,0.3); }
.status-tab.active { background: rgba(139,92,246,0.08); border-color: rgba(139,92,246,0.4); color: #c4b5fd; }
.tab-count {
  font-size: 0.65rem; font-weight: 800; background: rgba(139,92,246,0.15);
  padding: 0.1rem 0.4rem; border-radius: 100px; color: #a78bfa;
}

.matches-list { display: flex; flex-direction: column; gap: 0.5rem; }
.match-card {
  padding: 0.75rem 1rem; border-radius: 10px;
  background: rgba(15,23,42,0.4); border: 1px solid rgba(148,163,184,0.06);
  transition: all 0.2s;
}
.match-card:hover { border-color: rgba(139,92,246,0.2); }
.match-card.live { border-color: rgba(255,70,84,0.3); background: rgba(255,70,84,0.03); }

.match-meta { display: flex; align-items: center; gap: 0.5rem; margin-bottom: 0.5rem; flex-wrap: wrap; }
.live-badge {
  font-size: 0.6rem; font-weight: 800; letter-spacing: 0.06em;
  color: #FF4654; background: rgba(255,70,84,0.1); border: 1px solid rgba(255,70,84,0.3);
  padding: 0.1rem 0.5rem; border-radius: 4px; animation: livePulse 2s infinite;
}
@keyframes livePulse { 0%, 100% { opacity: 1; } 50% { opacity: 0.6; } }
.match-tournament { font-size: 0.72rem; color: #94a3b8; font-weight: 600; }
.match-date { font-size: 0.7rem; color: #475569; margin-left: auto; }
.match-game-badge {
  font-size: 0.6rem; color: #c4b5fd; background: rgba(139,92,246,0.08);
  padding: 0.1rem 0.4rem; border-radius: 4px; display: inline-block; margin-top: 0.4rem;
}

.match-body { display: flex; align-items: center; justify-content: center; gap: 1rem; }
.match-team { display: flex; align-items: center; gap: 0.5rem; flex: 1; }
.match-team.left { justify-content: flex-end; }
.match-team.right { justify-content: flex-start; }
.team-logo { width: 28px; height: 28px; object-fit: contain; flex-shrink: 0; }
.team-name { font-size: 0.9rem; font-weight: 700; color: #94a3b8; }
.team-name.winner { color: #4ade80; }

.match-score-box { text-align: center; min-width: 60px; }
.score { font-size: 1.1rem; font-weight: 900; color: #e2e8f0; }
.time { font-size: 0.85rem; font-weight: 700; color: #64748b; }

.loading-list { display: flex; flex-direction: column; gap: 0.5rem; }
.skeleton-row { height: 80px; border-radius: 10px; background: rgba(15,23,42,0.4); animation: pulse 1.5s infinite; }
@keyframes pulse { 0%, 100% { opacity: 0.4; } 50% { opacity: 0.8; } }

.empty-state { text-align: center; padding: 4rem 1rem; }
.empty-state h3 { color: #e2e8f0; }
.empty-state p { color: #64748b; }

@media (max-width: 640px) {
  .page-title { font-size: 1.3rem; }
  .match-body { gap: 0.5rem; }
  .team-name { font-size: 0.8rem; }
}
</style>
