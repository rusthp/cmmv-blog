<template>
  <div class="matches-page">
    <div class="page-header">
      <h1 class="page-title">Partidas</h1>
      <p class="page-subtitle">Acompanhe resultados e proximas partidas de e-Sports</p>
    </div>

    <!-- Game Filter -->
    <div class="filter-row">
      <button v-for="g in gameTabs" :key="g.value" class="filter-btn"
        :class="{ active: activeGame === g.value }" @click="activeGame = g.value; loadAll()">
        <span class="filter-icon" v-html="g.icon"></span>
        {{ g.label }}
      </button>
    </div>

    <!-- Status Tabs -->
    <div class="status-tabs">
      <button class="status-tab" :class="{ active: activeTab === 'upcoming' }" @click="activeTab = 'upcoming'">
        <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="12" cy="12" r="10"/><polyline points="12 6 12 12 16 14"/></svg>
        Proximas
        <span class="tab-count" v-if="upcoming.length">{{ upcoming.length }}</span>
      </button>
      <button class="status-tab" :class="{ active: activeTab === 'results' }" @click="activeTab = 'results'">
        <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M22 11.08V12a10 10 0 1 1-5.93-9.14"/><polyline points="22 4 12 14.01 9 11.01"/></svg>
        Resultados
        <span class="tab-count" v-if="results.length">{{ results.length }}</span>
      </button>
    </div>

    <!-- Loading -->
    <div v-if="loading" class="matches-list">
      <div v-for="n in 6" :key="n" class="match-card skeleton">
        <div class="skel-bar skel-top"></div>
        <div class="skel-body">
          <div class="skel-team"><div class="skel-logo"></div><div class="skel-name"></div></div>
          <div class="skel-score"></div>
          <div class="skel-team"><div class="skel-name"></div><div class="skel-logo"></div></div>
        </div>
      </div>
    </div>

    <!-- Empty -->
    <div v-else-if="activeList.length === 0" class="empty-state">
      <svg width="48" height="48" viewBox="0 0 24 24" fill="none" stroke="#475569" stroke-width="1.5">
        <rect x="2" y="7" width="20" height="14" rx="2"/><path d="M16 7V5a4 4 0 0 0-8 0v2"/><circle cx="12" cy="14" r="2"/>
      </svg>
      <h3>Nenhuma partida encontrada</h3>
      <p>Aguarde a sincronizacao ou altere os filtros.</p>
    </div>

    <!-- Grouped Matches -->
    <div v-else class="matches-list">
      <template v-for="(group, dateKey) in groupedMatches" :key="dateKey">
        <div class="date-separator">
          <span class="date-line"></span>
          <span class="date-label">{{ dateKey }}</span>
          <span class="date-line"></span>
        </div>
        <div v-for="m in group" :key="m.id" class="match-card" :class="{ live: m.status === 'running' }">
          <!-- Tournament header -->
          <div class="match-header">
            <div class="tournament-info">
              <span v-if="m.status === 'running'" class="live-badge">
                <span class="live-dot"></span>
                AO VIVO
              </span>
              <span class="game-badge" :class="gameClass(m.game)">{{ gameLabel(m.game) }}</span>
              <span class="tournament-name">{{ m.tournamentName || m.serieName || 'Torneio' }}</span>
            </div>
            <span class="match-time">{{ formatTime(m.scheduledAt || m.startedAt) }}</span>
          </div>

          <!-- Match body -->
          <div class="match-body">
            <!-- Team 1 -->
            <div class="team-side team-left">
              <div class="team-logo-wrap">
                <img v-if="m.team1Logo" :src="m.team1Logo" :alt="m.team1Name" class="team-logo" @error="m.team1Logo = ''" />
                <div v-else class="team-logo-placeholder">{{ getInitials(m.team1Name) }}</div>
              </div>
              <span class="team-name" :class="{ winner: isWinner(m, 1), loser: isLoser(m, 1) }">{{ m.team1Name || 'TBD' }}</span>
            </div>

            <!-- Score -->
            <div class="score-center">
              <template v-if="m.status === 'finished' || m.status === 'running'">
                <span class="score-num" :class="{ 'score-win': m.team1Score > m.team2Score }">{{ m.team1Score }}</span>
                <span class="score-sep">:</span>
                <span class="score-num" :class="{ 'score-win': m.team2Score > m.team1Score }">{{ m.team2Score }}</span>
              </template>
              <template v-else>
                <span class="vs-label">VS</span>
              </template>
              <div v-if="m.status === 'finished'" class="match-status-badge finished">Encerrada</div>
              <div v-else-if="m.status === 'running'" class="match-status-badge running">Em andamento</div>
              <div v-else class="match-status-badge scheduled">{{ formatDate(m.scheduledAt) }}</div>
            </div>

            <!-- Team 2 -->
            <div class="team-side team-right">
              <span class="team-name" :class="{ winner: isWinner(m, 2), loser: isLoser(m, 2) }">{{ m.team2Name || 'TBD' }}</span>
              <div class="team-logo-wrap">
                <img v-if="m.team2Logo" :src="m.team2Logo" :alt="m.team2Name" class="team-logo" @error="m.team2Logo = ''" />
                <div v-else class="team-logo-placeholder">{{ getInitials(m.team2Name) }}</div>
              </div>
            </div>
          </div>

          <!-- Best-of info -->
          <div v-if="m.numberOfGames" class="match-footer">
            <span class="bo-info">Bo{{ m.numberOfGames }}</span>
          </div>
        </div>
      </template>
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
  { label: 'Todos', value: 'all', icon: '' },
  { label: 'CS2', value: 'csgo', icon: '' },
  { label: 'Valorant', value: 'valorant', icon: '' },
  { label: 'LoL', value: 'lol', icon: '' },
  { label: 'Dota 2', value: 'dota2', icon: '' },
];

const activeGame = ref('all');
const activeTab = ref('upcoming');
const upcoming = ref<any[]>([]);
const results = ref<any[]>([]);
const loading = ref(true);

const activeList = computed(() => activeTab.value === 'upcoming' ? upcoming.value : results.value);

const groupedMatches = computed(() => {
  const groups: Record<string, any[]> = {};
  for (const m of activeList.value) {
    const dateStr = formatGroupDate(m.scheduledAt || m.startedAt || m.createdAt);
    if (!groups[dateStr]) groups[dateStr] = [];
    groups[dateStr].push(m);
  }
  return groups;
});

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

    if (upcoming.value.length === 0 && results.value.length > 0) {
      activeTab.value = 'results';
    }
  } catch {
    upcoming.value = [];
    results.value = [];
  } finally {
    loading.value = false;
  }
}

function isWinner(m: any, team: number): boolean {
  if (m.status !== 'finished') return false;
  return team === 1 ? m.team1Score > m.team2Score : m.team2Score > m.team1Score;
}

function isLoser(m: any, team: number): boolean {
  if (m.status !== 'finished') return false;
  return team === 1 ? m.team1Score < m.team2Score : m.team2Score < m.team1Score;
}

function getInitials(name: string): string {
  if (!name) return '?';
  return name.split(/\s+/).map(w => w[0]).join('').substring(0, 2).toUpperCase();
}

function gameLabel(game: string): string {
  const map: Record<string, string> = {
    csgo: 'CS2', valorant: 'Valorant', lol: 'LoL', dota2: 'Dota 2', r6siege: 'R6',
  };
  return map[game] || game || '';
}

function gameClass(game: string): string {
  const map: Record<string, string> = {
    csgo: 'game-cs2', valorant: 'game-val', lol: 'game-lol', dota2: 'game-dota', r6siege: 'game-r6',
  };
  return map[game] || '';
}

function formatDate(d: string): string {
  if (!d) return '';
  return new Date(d).toLocaleDateString('pt-BR', { day: '2-digit', month: 'short' });
}

function formatGroupDate(d: string): string {
  if (!d) return 'Sem data';
  const date = new Date(d);
  const today = new Date();
  const yesterday = new Date(today);
  yesterday.setDate(yesterday.getDate() - 1);
  const tomorrow = new Date(today);
  tomorrow.setDate(tomorrow.getDate() + 1);

  if (date.toDateString() === today.toDateString()) return 'Hoje';
  if (date.toDateString() === yesterday.toDateString()) return 'Ontem';
  if (date.toDateString() === tomorrow.toDateString()) return 'Amanha';

  return date.toLocaleDateString('pt-BR', { weekday: 'long', day: '2-digit', month: 'long' });
}

function formatTime(d: string): string {
  if (!d) return '';
  return new Date(d).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' });
}

onServerPrefetch(() => loadAll());
onMounted(() => { if (upcoming.value.length === 0 && results.value.length === 0) loadAll(); });
</script>

<style scoped>
.matches-page { max-width: 900px; margin: 0 auto; padding: 0 1rem 3rem; }

.page-header { margin-bottom: 1.5rem; }
.page-title { font-size: 2rem; font-weight: 900; color: #f1f5f9; margin: 0 0 0.25rem; letter-spacing: -0.02em; }
.page-subtitle { font-size: 0.875rem; color: #64748b; margin: 0; }

/* Filters */
.filter-row { display: flex; gap: 0.4rem; flex-wrap: wrap; margin-bottom: 1rem; }
.filter-btn {
  display: flex; align-items: center; gap: 0.35rem;
  padding: 0.5rem 1rem; border-radius: 8px; border: 1px solid rgba(148,163,184,0.1);
  background: rgba(15,23,42,0.6); color: #64748b; font-weight: 600; font-size: 0.82rem;
  cursor: pointer; transition: all 0.2s;
}
.filter-btn:hover { border-color: rgba(139,92,246,0.3); color: #94a3b8; }
.filter-btn.active { background: rgba(139,92,246,0.1); border-color: rgba(139,92,246,0.4); color: #c4b5fd; }

/* Status tabs */
.status-tabs { display: flex; gap: 0.5rem; margin-bottom: 1.5rem; }
.status-tab {
  display: flex; align-items: center; gap: 0.5rem;
  padding: 0.6rem 1.5rem; border-radius: 10px;
  border: 1px solid rgba(148,163,184,0.1); background: rgba(15,23,42,0.6);
  color: #64748b; font-weight: 700; font-size: 0.85rem; cursor: pointer; transition: all 0.2s;
}
.status-tab:hover { border-color: rgba(139,92,246,0.3); }
.status-tab.active { background: rgba(139,92,246,0.08); border-color: rgba(139,92,246,0.4); color: #c4b5fd; }
.tab-count {
  font-size: 0.65rem; font-weight: 800; background: rgba(139,92,246,0.2);
  padding: 0.15rem 0.5rem; border-radius: 100px; color: #a78bfa;
}

/* Date separator */
.date-separator {
  display: flex; align-items: center; gap: 0.75rem; margin: 1.25rem 0 0.75rem;
}
.date-separator:first-child { margin-top: 0; }
.date-line { flex: 1; height: 1px; background: rgba(148,163,184,0.08); }
.date-label {
  font-size: 0.72rem; font-weight: 700; color: #64748b; text-transform: uppercase;
  letter-spacing: 0.08em; white-space: nowrap;
}

/* Match card */
.matches-list { display: flex; flex-direction: column; gap: 0.5rem; }
.match-card {
  border-radius: 12px; overflow: hidden;
  background: linear-gradient(135deg, rgba(15,23,42,0.5) 0%, rgba(26,26,46,0.5) 100%);
  border: 1px solid rgba(148,163,184,0.06);
  transition: all 0.25s; cursor: default;
}
.match-card:hover { border-color: rgba(139,92,246,0.25); transform: translateY(-1px); box-shadow: 0 4px 20px rgba(0,0,0,0.3); }
.match-card.live { border-color: rgba(255,70,84,0.35); background: linear-gradient(135deg, rgba(255,70,84,0.04) 0%, rgba(15,23,42,0.5) 100%); }

/* Match header */
.match-header {
  display: flex; align-items: center; justify-content: space-between;
  padding: 0.6rem 1rem; border-bottom: 1px solid rgba(148,163,184,0.04);
}
.tournament-info { display: flex; align-items: center; gap: 0.5rem; flex-wrap: wrap; }
.tournament-name { font-size: 0.72rem; color: #94a3b8; font-weight: 600; }
.match-time { font-size: 0.72rem; color: #475569; font-weight: 600; }

/* Live badge */
.live-badge {
  display: flex; align-items: center; gap: 0.3rem;
  font-size: 0.6rem; font-weight: 800; letter-spacing: 0.06em;
  color: #FF4654; background: rgba(255,70,84,0.1); border: 1px solid rgba(255,70,84,0.3);
  padding: 0.15rem 0.6rem; border-radius: 4px;
}
.live-dot { width: 6px; height: 6px; border-radius: 50%; background: #FF4654; animation: livePulse 1.5s infinite; }
@keyframes livePulse { 0%, 100% { opacity: 1; transform: scale(1); } 50% { opacity: 0.4; transform: scale(0.8); } }

/* Game badges */
.game-badge {
  font-size: 0.6rem; font-weight: 800; letter-spacing: 0.04em;
  padding: 0.15rem 0.5rem; border-radius: 4px;
}
.game-cs2 { color: #fbbf24; background: rgba(251,191,36,0.1); border: 1px solid rgba(251,191,36,0.2); }
.game-val { color: #FF4654; background: rgba(255,70,84,0.08); border: 1px solid rgba(255,70,84,0.2); }
.game-lol { color: #22d3ee; background: rgba(34,211,238,0.08); border: 1px solid rgba(34,211,238,0.2); }
.game-dota { color: #ef4444; background: rgba(239,68,68,0.08); border: 1px solid rgba(239,68,68,0.2); }
.game-r6 { color: #818cf8; background: rgba(129,140,248,0.08); border: 1px solid rgba(129,140,248,0.2); }

/* Match body */
.match-body {
  display: flex; align-items: center; justify-content: center;
  padding: 1rem 1.25rem; gap: 0.75rem;
}

/* Team side */
.team-side { display: flex; align-items: center; gap: 0.75rem; flex: 1; min-width: 0; }
.team-left { justify-content: flex-end; text-align: right; }
.team-right { justify-content: flex-start; text-align: left; }

.team-logo-wrap { flex-shrink: 0; width: 40px; height: 40px; }
.team-logo { width: 40px; height: 40px; object-fit: contain; }
.team-logo-placeholder {
  width: 40px; height: 40px; border-radius: 8px;
  background: rgba(139,92,246,0.08); border: 1px solid rgba(139,92,246,0.15);
  display: flex; align-items: center; justify-content: center;
  font-size: 0.7rem; font-weight: 800; color: #64748b;
}

.team-name {
  font-size: 0.95rem; font-weight: 800; color: #94a3b8;
  overflow: hidden; text-overflow: ellipsis; white-space: nowrap;
  transition: color 0.2s;
}
.team-name.winner { color: #4ade80; }
.team-name.loser { color: #475569; }

/* Score center */
.score-center {
  display: flex; align-items: center; gap: 0.3rem; flex-direction: row;
  flex-shrink: 0; min-width: 90px; justify-content: center; position: relative;
}
.score-num {
  font-size: 1.75rem; font-weight: 900; color: #64748b;
  min-width: 28px; text-align: center; line-height: 1;
}
.score-num.score-win { color: #f1f5f9; }
.score-sep { font-size: 1.25rem; font-weight: 400; color: #334155; margin: 0 0.1rem; }
.vs-label {
  font-size: 0.85rem; font-weight: 800; color: #334155; letter-spacing: 0.1em;
}
.match-status-badge {
  position: absolute; top: 100%; margin-top: 0.25rem;
  font-size: 0.55rem; font-weight: 700; padding: 0.1rem 0.4rem;
  border-radius: 3px; white-space: nowrap; letter-spacing: 0.03em;
}
.match-status-badge.finished { color: #64748b; background: rgba(100,116,139,0.1); }
.match-status-badge.running { color: #FF4654; background: rgba(255,70,84,0.1); }
.match-status-badge.scheduled { color: #a78bfa; background: rgba(139,92,246,0.1); }

/* Match footer */
.match-footer {
  padding: 0.3rem 1rem 0.5rem; display: flex; justify-content: center;
}
.bo-info { font-size: 0.6rem; font-weight: 700; color: #334155; }

/* Skeleton */
.match-card.skeleton { pointer-events: none; }
.skel-bar, .skel-logo, .skel-name, .skel-score { background: rgba(148,163,184,0.06); border-radius: 6px; animation: pulse 1.5s infinite; }
@keyframes pulse { 0%, 100% { opacity: 0.4; } 50% { opacity: 0.8; } }
.skel-top { height: 32px; margin: 0.6rem 1rem; }
.skel-body { display: flex; align-items: center; justify-content: center; gap: 1rem; padding: 1rem 1.25rem; }
.skel-team { display: flex; align-items: center; gap: 0.75rem; flex: 1; }
.skel-logo { width: 40px; height: 40px; border-radius: 8px; flex-shrink: 0; }
.skel-name { height: 18px; width: 100px; }
.skel-score { width: 60px; height: 32px; flex-shrink: 0; }

/* Empty state */
.empty-state { text-align: center; padding: 4rem 1rem; }
.empty-state svg { margin: 0 auto 1rem; }
.empty-state h3 { color: #e2e8f0; font-size: 1.1rem; font-weight: 700; margin: 0 0 0.5rem; }
.empty-state p { color: #64748b; font-size: 0.875rem; margin: 0; }

@media (max-width: 640px) {
  .page-title { font-size: 1.5rem; }
  .match-body { padding: 0.75rem; gap: 0.4rem; }
  .team-logo-wrap { width: 32px; height: 32px; }
  .team-logo { width: 32px; height: 32px; }
  .team-logo-placeholder { width: 32px; height: 32px; font-size: 0.6rem; }
  .team-name { font-size: 0.8rem; }
  .score-num { font-size: 1.3rem; }
  .score-center { min-width: 65px; }
  .filter-row { gap: 0.3rem; }
  .filter-btn { padding: 0.4rem 0.75rem; font-size: 0.75rem; }
}
</style>
