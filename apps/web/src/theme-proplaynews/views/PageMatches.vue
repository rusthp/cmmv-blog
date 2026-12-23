<template>
  <div class="matches-page">
    <div class="page-header">
      <h1 class="page-title">Partidas</h1>
    </div>

    <!-- Game Filter -->
    <div class="filter-row">
      <button v-for="g in gameTabs" :key="g.value" class="filter-btn"
        :class="{ active: activeGame === g.value }" @click="activeGame = g.value; loadAll()">
        {{ g.label }}
      </button>
    </div>

    <!-- Status Tabs (3 tabs like canvas: Ao Vivo / Proximas / Resultados) -->
    <div class="status-tabs">
      <button class="status-tab tab-live" :class="{ active: activeTab === 'live' }" @click="activeTab = 'live'">
        Ao Vivo
        <span class="tab-count tab-count-live" v-if="liveMatches.length">({{ liveMatches.length }})</span>
      </button>
      <button class="status-tab" :class="{ active: activeTab === 'upcoming' }" @click="activeTab = 'upcoming'">
        Proximas
      </button>
      <button class="status-tab" :class="{ active: activeTab === 'results' }" @click="activeTab = 'results'">
        Resultados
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

    <!-- LIVE MATCHES (canvas style: purple gradient header, big scores) -->
    <div v-else-if="activeTab === 'live'" class="matches-list">
      <div v-for="m in liveMatches" :key="m.id" class="match-card-live">
        <div class="live-header">
          <div class="live-header-left">
            <span class="live-dot-wrap"><span class="live-dot"></span></span>
            <span class="live-label">AO VIVO</span>
            <span class="live-tournament">{{ m.tournamentName || m.serieName || 'Torneio' }}{{ m.numberOfGames ? ' -- BO' + m.numberOfGames : '' }}</span>
          </div>
          <span class="game-badge" :class="gameClass(m.game)">{{ gameLabel(m.game) }}</span>
        </div>
        <div class="live-body">
          <div class="live-team live-team-left">
            <div class="live-team-info-left">
              <div class="live-team-name">{{ m.team1Name || 'TBD' }}</div>
            </div>
            <div class="live-logo-wrap">
              <img v-if="m.team1Logo" :src="m.team1Logo" :alt="m.team1Name" class="live-logo" loading="lazy" @error="m.team1Logo = ''" />
              <div v-else class="live-logo-placeholder">{{ getInitials(m.team1Name) }}</div>
            </div>
          </div>
          <div class="live-score">
            <span class="live-score-num" :class="{ 'score-lead': m.team1Score > m.team2Score }">{{ m.team1Score }}</span>
            <span class="live-score-sep">-</span>
            <span class="live-score-num" :class="{ 'score-lead': m.team2Score > m.team1Score }">{{ m.team2Score }}</span>
          </div>
          <div class="live-team live-team-right">
            <div class="live-logo-wrap">
              <img v-if="m.team2Logo" :src="m.team2Logo" :alt="m.team2Name" class="live-logo" loading="lazy" @error="m.team2Logo = ''" />
              <div v-else class="live-logo-placeholder">{{ getInitials(m.team2Name) }}</div>
            </div>
            <div class="live-team-info-right">
              <div class="live-team-name">{{ m.team2Name || 'TBD' }}</div>
            </div>
          </div>
        </div>
      </div>
    </div>

    <!-- UPCOMING MATCHES (canvas style: compact horizontal rows) -->
    <div v-else-if="activeTab === 'upcoming'" class="matches-list">
      <h2 class="section-title">Proximas Partidas</h2>
      <div v-for="m in upcoming" :key="m.id" class="upcoming-row">
        <div class="upcoming-team upcoming-team-left">
          <div class="upcoming-logo-wrap">
            <img v-if="m.team1Logo" :src="m.team1Logo" :alt="m.team1Name" class="upcoming-logo" loading="lazy" @error="m.team1Logo = ''" />
            <div v-else class="upcoming-logo-placeholder"></div>
          </div>
          <span class="upcoming-name">{{ m.team1Name || 'TBD' }}</span>
        </div>
        <div class="upcoming-center">
          <div class="upcoming-time">{{ formatDatetime(m.scheduledAt) }}</div>
          <div class="upcoming-bo" v-if="m.numberOfGames">BO{{ m.numberOfGames }}</div>
        </div>
        <div class="upcoming-team upcoming-team-right">
          <span class="upcoming-name">{{ m.team2Name || 'TBD' }}</span>
          <div class="upcoming-logo-wrap">
            <img v-if="m.team2Logo" :src="m.team2Logo" :alt="m.team2Name" class="upcoming-logo" loading="lazy" @error="m.team2Logo = ''" />
            <div v-else class="upcoming-logo-placeholder"></div>
          </div>
        </div>
        <div class="upcoming-meta">
          <div class="upcoming-tournament">{{ m.tournamentName || m.serieName || '' }}</div>
          <span class="game-badge game-badge-sm" :class="gameClass(m.game)">{{ gameLabel(m.game) }}</span>
        </div>
      </div>
    </div>

    <!-- RESULTS (grouped by date, card style) -->
    <div v-else class="matches-list">
      <template v-for="(group, dateKey) in groupedResults" :key="dateKey">
        <div class="date-separator">
          <span class="date-line"></span>
          <span class="date-label">{{ dateKey }}</span>
          <span class="date-line"></span>
        </div>
        <div v-for="m in group" :key="m.id" class="match-card">
          <div class="match-header">
            <div class="tournament-info">
              <span class="game-badge" :class="gameClass(m.game)">{{ gameLabel(m.game) }}</span>
              <span class="tournament-name">{{ m.tournamentName || m.serieName || 'Torneio' }}</span>
            </div>
            <span class="match-time">{{ formatTime(m.scheduledAt || m.startedAt) }}</span>
          </div>
          <div class="match-body">
            <div class="team-side team-left">
              <div class="team-logo-wrap">
                <img v-if="m.team1Logo" :src="m.team1Logo" :alt="m.team1Name" class="team-logo" loading="lazy" @error="m.team1Logo = ''" />
                <div v-else class="team-logo-placeholder">{{ getInitials(m.team1Name) }}</div>
              </div>
              <span class="team-name" :class="{ winner: isWinner(m, 1), loser: isLoser(m, 1) }">{{ m.team1Name || 'TBD' }}</span>
            </div>
            <div class="score-center">
              <span class="score-num" :class="{ 'score-win': m.team1Score > m.team2Score }">{{ m.team1Score }}</span>
              <span class="score-sep">-</span>
              <span class="score-num" :class="{ 'score-win': m.team2Score > m.team1Score }">{{ m.team2Score }}</span>
            </div>
            <div class="team-side team-right">
              <span class="team-name" :class="{ winner: isWinner(m, 2), loser: isLoser(m, 2) }">{{ m.team2Name || 'TBD' }}</span>
              <div class="team-logo-wrap">
                <img v-if="m.team2Logo" :src="m.team2Logo" :alt="m.team2Name" class="team-logo" loading="lazy" @error="m.team2Logo = ''" />
                <div v-else class="team-logo-placeholder">{{ getInitials(m.team2Name) }}</div>
              </div>
            </div>
          </div>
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

useHead({
  title: 'Partidas — ProPlay News',
  meta: [
    { name: 'description', content: 'Acompanhe partidas ao vivo, resultados e calendario de jogos de CS2, Valorant, LoL, R6 e Dota 2.' },
    { property: 'og:type', content: 'website' },
    { property: 'og:title', content: 'Partidas — ProPlay News' },
    { property: 'og:description', content: 'Partidas ao vivo e resultados de esports.' },
    { name: 'twitter:card', content: 'summary' },
  ],
  link: [{ rel: 'canonical', href: `${isSSR ? (import.meta.env.VITE_WEBSITE_URL || '') : window.location.origin}/partidas` }]
});

const gameTabs = [
  { label: 'Todos', value: 'all' },
  { label: 'CS2', value: 'csgo' },
  { label: 'Valorant', value: 'valorant' },
  { label: 'LoL', value: 'lol' },
  { label: 'R6', value: 'r6siege' },
  { label: 'Dota 2', value: 'dota2' },
];

const activeGame = ref('all');
const activeTab = ref('live');
const upcoming = ref<any[]>([]);
const results = ref<any[]>([]);
const loading = ref(true);

const liveMatches = computed(() => {
  const all = [...upcoming.value, ...results.value];
  return all.filter(m => m.status === 'running');
});

const activeList = computed(() => {
  if (activeTab.value === 'live') return liveMatches.value;
  if (activeTab.value === 'upcoming') return upcoming.value;
  return results.value;
});

const groupedResults = computed(() => {
  const groups: Record<string, any[]> = {};
  for (const m of results.value) {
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

    const live = [...upcoming.value, ...results.value].filter(m => m.status === 'running');
    if (live.length > 0) {
      activeTab.value = 'live';
    } else if (upcoming.value.length > 0) {
      activeTab.value = 'upcoming';
    } else {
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

function formatDatetime(d: string): string {
  if (!d) return '';
  const date = new Date(d);
  const today = new Date();
  const tomorrow = new Date(today);
  tomorrow.setDate(tomorrow.getDate() + 1);

  let prefix = '';
  if (date.toDateString() === today.toDateString()) prefix = 'Hoje';
  else if (date.toDateString() === tomorrow.toDateString()) prefix = 'Amanha';
  else prefix = date.toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit' });

  const time = date.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' });
  return `${prefix} ${time}`;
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

.page-header { margin-bottom: 1.25rem; }
.page-title { font-size: 1.5rem; font-weight: 800; color: #fff; margin: 0; }

/* Game Filters - canvas style: gold active */
.filter-row { display: flex; gap: 4px; flex-wrap: wrap; margin-bottom: 1rem; }
.filter-btn {
  padding: 6px 16px; border-radius: 4px; border: none;
  background: rgba(124,58,237,0.08); color: #87ceeb;
  font-weight: 600; font-size: 12px; cursor: pointer; transition: all 0.2s;
  font-family: inherit;
}
.filter-btn:hover { background: rgba(124,58,237,0.15); }
.filter-btn.active { background: #ffcc00; color: #333; font-weight: 700; }

/* Status Tabs - canvas style: underline tabs */
.status-tabs {
  display: flex; gap: 0; border-bottom: 2px solid rgba(124,58,237,0.25);
  margin-bottom: 1.5rem;
}
.status-tab {
  padding: 10px 20px; font-size: 13px; font-weight: 500;
  color: #87ceeb; background: none; border: none; border-bottom: 2px solid transparent;
  margin-bottom: -2px; cursor: pointer; font-family: inherit; transition: all 0.2s;
}
.status-tab:hover { color: #c4b5fd; }
.status-tab.active { color: #87ceeb; border-bottom-color: #87ceeb; font-weight: 600; }
.status-tab.tab-live.active { color: #FF4654; border-bottom-color: #FF4654; font-weight: 600; }
.tab-count { font-weight: 700; }
.tab-count-live { color: #FF4654; }

/* Section title */
.section-title { margin: 0 0 12px; font-size: 14px; font-weight: 700; color: #fff; }

/* ========== LIVE MATCH CARDS (canvas style) ========== */
.match-card-live {
  border-radius: 8px; overflow: hidden; margin-bottom: 12px;
  background: rgba(124,58,237,0.12); border: 1px solid #1E2D3D;
}
.live-header {
  padding: 10px 16px; display: flex; align-items: center; justify-content: space-between;
  background: linear-gradient(to right, #7c3aed, #6d28d9);
  border-bottom: 1px solid rgba(124,58,237,0.2);
}
.live-header-left { display: flex; align-items: center; gap: 8px; }
.live-dot-wrap { display: flex; align-items: center; }
.live-dot {
  width: 8px; height: 8px; border-radius: 50%; background: #FF4654;
  animation: livePulse 1.5s infinite;
}
@keyframes livePulse { 0%, 100% { opacity: 1; transform: scale(1); } 50% { opacity: 0.4; transform: scale(0.8); } }
.live-label {
  font-size: 11px; font-weight: 700; color: #FF4654;
  text-transform: uppercase; letter-spacing: 0.5px;
}
.live-tournament { font-size: 11px; color: #9ca3af; }

.live-body {
  padding: 20px 24px; display: flex; align-items: center;
  justify-content: center; gap: 32px;
}
.live-team { display: flex; align-items: center; gap: 16px; width: 240px; }
.live-team-left { justify-content: flex-end; }
.live-team-right { justify-content: flex-start; }
.live-team-info-left { text-align: right; }
.live-team-info-right { text-align: left; }
.live-team-name { font-size: 18px; font-weight: 800; color: #fff; }

.live-logo-wrap { flex-shrink: 0; }
.live-logo {
  width: 56px; height: 56px; object-fit: contain; border-radius: 6px;
  background: rgba(255,255,255,0.08); padding: 4px;
}
.live-logo-placeholder {
  width: 56px; height: 56px; border-radius: 6px;
  background: rgba(255,255,255,0.06); display: flex; align-items: center;
  justify-content: center; font-size: 14px; font-weight: 800; color: #64748b;
}

.live-score { display: flex; align-items: center; gap: 12px; }
.live-score-num { font-size: 36px; font-weight: 900; color: #87ceeb; }
.live-score-num.score-lead { color: #ffcc00; }
.live-score-sep { font-size: 20px; color: #9ca3af; }

/* ========== UPCOMING ROWS (canvas style: horizontal compact) ========== */
.upcoming-row {
  background: rgba(124,58,237,0.12); border-radius: 6px;
  padding: 14px 20px; display: flex; align-items: center;
  justify-content: space-between; margin-bottom: 8px;
  border-left: 3px solid rgba(124,58,237,0.4);
  transition: border-color 0.2s;
}
.upcoming-row:hover { border-left-color: #7c3aed; }

.upcoming-team { display: flex; align-items: center; gap: 10px; width: 180px; }
.upcoming-team-left { justify-content: flex-start; }
.upcoming-team-right { justify-content: flex-end; }
.upcoming-logo-wrap { flex-shrink: 0; }
.upcoming-logo {
  width: 20px; height: 20px; object-fit: contain; border-radius: 3px;
  background: rgba(255,255,255,0.08); padding: 2px;
}
.upcoming-logo-placeholder {
  width: 20px; height: 20px; border-radius: 3px;
  background: rgba(255,255,255,0.06);
}
.upcoming-name { font-size: 13px; font-weight: 600; color: #fff; }

.upcoming-center { text-align: center; min-width: 100px; }
.upcoming-time { font-size: 10px; color: #9ca3af; margin-bottom: 2px; }
.upcoming-bo { font-size: 11px; font-weight: 600; color: #87ceeb; }

.upcoming-meta { width: 140px; text-align: right; }
.upcoming-tournament { font-size: 10px; color: #9ca3af; margin-bottom: 4px; }

/* ========== RESULTS CARDS ========== */
.matches-list { display: flex; flex-direction: column; }

.date-separator { display: flex; align-items: center; gap: 0.75rem; margin: 1.25rem 0 0.75rem; }
.date-separator:first-child { margin-top: 0; }
.date-line { flex: 1; height: 1px; background: rgba(148,163,184,0.08); }
.date-label {
  font-size: 0.72rem; font-weight: 700; color: #64748b;
  text-transform: uppercase; letter-spacing: 0.08em; white-space: nowrap;
}

.match-card {
  border-radius: 8px; overflow: hidden; margin-bottom: 8px;
  background: rgba(124,58,237,0.12); border: 1px solid rgba(148,163,184,0.06);
  transition: all 0.2s;
}
.match-card:hover { border-color: rgba(124,58,237,0.3); }

.match-header {
  display: flex; align-items: center; justify-content: space-between;
  padding: 8px 16px; border-bottom: 1px solid rgba(124,58,237,0.1);
}
.tournament-info { display: flex; align-items: center; gap: 8px; }
.tournament-name { font-size: 11px; color: #9ca3af; font-weight: 600; }
.match-time { font-size: 11px; color: #475569; font-weight: 600; }

.match-body {
  display: flex; align-items: center; justify-content: center;
  padding: 16px 24px; gap: 16px;
}

.team-side { display: flex; align-items: center; gap: 12px; flex: 1; min-width: 0; }
.team-left { justify-content: flex-end; text-align: right; }
.team-right { justify-content: flex-start; text-align: left; }

.team-logo-wrap { flex-shrink: 0; }
.team-logo {
  width: 36px; height: 36px; object-fit: contain; border-radius: 6px;
  background: rgba(255,255,255,0.08); padding: 3px;
}
.team-logo-placeholder {
  width: 36px; height: 36px; border-radius: 6px;
  background: rgba(255,255,255,0.06); display: flex; align-items: center;
  justify-content: center; font-size: 10px; font-weight: 800; color: #64748b;
}

.team-name {
  font-size: 15px; font-weight: 800; color: #fff;
  overflow: hidden; text-overflow: ellipsis; white-space: nowrap;
}
.team-name.winner { color: #ffcc00; }
.team-name.loser { color: #475569; }

.score-center {
  display: flex; align-items: center; gap: 8px; flex-shrink: 0;
  min-width: 80px; justify-content: center;
}
.score-num {
  font-size: 24px; font-weight: 900; color: #64748b;
  min-width: 24px; text-align: center; line-height: 1;
}
.score-num.score-win { color: #ffcc00; }
.score-sep { font-size: 16px; font-weight: 400; color: #334155; }

.match-footer {
  padding: 4px 16px 8px; display: flex; justify-content: center;
}
.bo-info { font-size: 10px; font-weight: 700; color: #475569; }

/* ========== GAME BADGES ========== */
.game-badge {
  font-size: 10px; font-weight: 600; letter-spacing: 0.04em;
  padding: 3px 8px; border-radius: 3px;
}
.game-badge-sm { font-size: 9px; padding: 2px 6px; }
.game-cs2 { color: #87ceeb; background: rgba(124,58,237,0.08); }
.game-val { color: #FF4654; background: rgba(124,58,237,0.08); }
.game-lol { color: #C084FC; background: rgba(124,58,237,0.08); }
.game-dota { color: #ef4444; background: rgba(124,58,237,0.08); }
.game-r6 { color: #818cf8; background: rgba(124,58,237,0.08); }

/* ========== SKELETON ========== */
.match-card.skeleton { pointer-events: none; }
.skel-bar, .skel-logo, .skel-name, .skel-score {
  background: rgba(148,163,184,0.06); border-radius: 6px;
  animation: pulse 1.5s infinite;
}
@keyframes pulse { 0%, 100% { opacity: 0.4; } 50% { opacity: 0.8; } }
.skel-top { height: 32px; margin: 0.6rem 1rem; }
.skel-body { display: flex; align-items: center; justify-content: center; gap: 1rem; padding: 1rem; }
.skel-team { display: flex; align-items: center; gap: 0.75rem; flex: 1; }
.skel-logo { width: 36px; height: 36px; border-radius: 6px; flex-shrink: 0; }
.skel-name { height: 16px; width: 100px; }
.skel-score { width: 60px; height: 28px; flex-shrink: 0; }

/* ========== EMPTY STATE ========== */
.empty-state { text-align: center; padding: 4rem 1rem; }
.empty-state svg { margin: 0 auto 1rem; }
.empty-state h3 { color: #e2e8f0; font-size: 1.1rem; font-weight: 700; margin: 0 0 0.5rem; }
.empty-state p { color: #64748b; font-size: 0.875rem; margin: 0; }

/* ========== RESPONSIVE ========== */
@media (max-width: 640px) {
  .page-title { font-size: 1.25rem; }
  .live-body { padding: 14px 12px; gap: 12px; flex-wrap: wrap; justify-content: center; }
  .live-team { width: auto; gap: 8px; }
  .live-team-name { font-size: 14px; }
  .live-logo { width: 40px; height: 40px; }
  .live-logo-placeholder { width: 40px; height: 40px; font-size: 11px; }
  .live-score-num { font-size: 28px; }
  .upcoming-row { flex-wrap: wrap; gap: 8px; padding: 10px 12px; }
  .upcoming-team { width: auto; flex: 1; min-width: 0; }
  .upcoming-meta { width: auto; text-align: left; }
  .match-body { padding: 12px; gap: 8px; }
  .team-logo { width: 28px; height: 28px; }
  .team-logo-placeholder { width: 28px; height: 28px; font-size: 9px; }
  .team-name { font-size: 12px; }
  .score-num { font-size: 18px; }
  .filter-btn { padding: 5px 10px; font-size: 11px; }
}
</style>
