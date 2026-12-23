<template>
  <div class="player-page">
    <div v-if="loading" class="loading-state">
      <div class="skeleton-hero"></div>
      <div class="skeleton-content">
        <div v-for="n in 4" :key="n" class="skeleton-row"></div>
      </div>
    </div>

    <div v-else-if="!player" class="empty-state">
      <h2>Jogador nao encontrado</h2>
      <p>O jogador que voce procura nao existe ou foi removido.</p>
      <a href="/jogadores" class="back-link">Ver todos os jogadores</a>
    </div>

    <div v-else>
      <!-- Hero Card -->
      <div class="player-hero">
        <div class="hero-bg"></div>
        <div class="hero-content">
          <div class="player-avatar">
            <img v-if="player.imageUrl" :src="player.imageUrl" :alt="player.nickname" @error="player.imageUrl = ''" />
            <span v-else class="avatar-initials">{{ getInitials(player.nickname) }}</span>
          </div>
          <div class="player-info">
            <div class="player-name-row">
              <h1 class="player-nickname">{{ player.nickname }}</h1>
              <span class="player-status" :class="'status-' + player.status">{{ statusLabel(player.status) }}</span>
            </div>
            <p class="player-realname" v-if="player.firstName || player.lastName">
              {{ player.firstName }} {{ player.lastName }}
            </p>
            <div class="player-meta">
              <span v-if="player.nationality" class="meta-item">
                {{ countryCodeToFlag(player.nationality) }} {{ player.nationality }}
              </span>
              <span v-if="player.role" class="meta-item">{{ player.role }}</span>
              <span v-if="player.game" class="meta-item game-badge">{{ gameLabel(player.game) }}</span>
              <span v-if="player.birthday" class="meta-item">{{ formatAge(player.birthday) }} anos</span>
            </div>
          </div>
          <div class="player-team" v-if="player.currentTeamName">
            <img v-if="player.currentTeamLogo" :src="player.currentTeamLogo" :alt="player.currentTeamName" class="team-logo" @error="player.currentTeamLogo = ''" />
            <div class="team-info">
              <span class="team-label">Time atual</span>
              <span class="team-name">{{ player.currentTeamName }}</span>
            </div>
          </div>
        </div>
      </div>

      <!-- Stats Section -->
      <div v-if="stats.length > 0" class="section">
        <h2 class="section-title">Estatisticas</h2>
        <div class="stats-grid">
          <div v-for="s in latestStats" :key="s.id || s.period" class="stat-card">
            <span class="stat-value">{{ s.rating || '-' }}</span>
            <span class="stat-label">Rating</span>
          </div>
          <div v-if="latestStats?.kd" class="stat-card">
            <span class="stat-value">{{ latestStats.kd }}</span>
            <span class="stat-label">K/D</span>
          </div>
          <div v-if="latestStats?.winRate" class="stat-card">
            <span class="stat-value">{{ latestStats.winRate }}%</span>
            <span class="stat-label">Win Rate</span>
          </div>
          <div v-if="latestStats?.mapsPlayed" class="stat-card">
            <span class="stat-value">{{ latestStats.mapsPlayed }}</span>
            <span class="stat-label">Mapas</span>
          </div>
          <div v-if="latestStats?.adr" class="stat-card">
            <span class="stat-value">{{ latestStats.adr }}</span>
            <span class="stat-label">ADR</span>
          </div>
          <div v-if="latestStats?.kast" class="stat-card">
            <span class="stat-value">{{ latestStats.kast }}%</span>
            <span class="stat-label">KAST</span>
          </div>
        </div>
      </div>

      <!-- Team History -->
      <div v-if="history.length > 0" class="section">
        <h2 class="section-title">Historico de Times</h2>
        <div class="history-timeline">
          <div v-for="h in history" :key="h.id" class="history-item">
            <div class="history-marker" :class="{ active: !h.leaveDate }"></div>
            <div class="history-content">
              <div class="history-team">
                <img v-if="h.teamLogo" :src="h.teamLogo" :alt="h.teamName" class="history-team-logo" />
                <span class="history-team-name">{{ h.teamName }}</span>
                <span class="history-event" :class="'event-' + h.eventType">{{ eventLabel(h.eventType) }}</span>
              </div>
              <div class="history-dates">
                {{ formatDate(h.joinDate) }}
                <template v-if="h.leaveDate"> — {{ formatDate(h.leaveDate) }}</template>
                <template v-else> — Presente</template>
              </div>
              <div v-if="h.role" class="history-role">{{ h.role }}</div>
            </div>
          </div>
        </div>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import { ref, computed, onMounted, onServerPrefetch } from 'vue';
import { useRoute } from 'vue-router';
import { useHead } from '@unhead/vue';

const route = useRoute();
const isSSR = import.meta.env.SSR;
const apiBase = isSSR ? (import.meta.env.VITE_API_URL || 'http://localhost:5000') : '';

const player = ref<any>(null);
const history = ref<any[]>([]);
const stats = ref<any[]>([]);
const loading = ref(true);

const latestStats = computed(() => stats.value[0] || null);

const pageTitle = computed(() =>
  player.value ? `${player.value.nickname} — ProPlay News` : 'Jogador — ProPlay News'
);
useHead({ title: pageTitle });

async function loadPlayer() {
  const slug = route.params.slug as string;
  try {
    const url = isSSR
      ? `${apiBase}/esports/players/${slug}`
      : `/api/esports/players/${slug}`;
    const res = await fetch(url);
    const json = await res.json();
    const result = json.result || json;
    player.value = result.player || null;
    history.value = result.history || [];
    stats.value = result.stats || [];
  } catch {
    player.value = null;
  } finally {
    loading.value = false;
  }
}

function getInitials(name: string): string {
  if (!name) return '??';
  return name.substring(0, 2).toUpperCase();
}

function statusLabel(status: string): string {
  const map: Record<string, string> = {
    active: 'Ativo', benched: 'No banco', free_agent: 'Free Agent',
    retired: 'Aposentado', inactive: 'Inativo',
  };
  return map[status] || status;
}

function gameLabel(game: string): string {
  const map: Record<string, string> = {
    csgo: 'CS2', valorant: 'Valorant', lol: 'LoL', dota2: 'Dota 2', r6siege: 'R6',
  };
  return map[game] || game;
}

function eventLabel(type: string): string {
  const map: Record<string, string> = {
    joined: 'Entrou', left: 'Saiu', benched: 'Banco',
    transferred: 'Transferido', retired: 'Aposentou', loan: 'Emprestimo', stand_in: 'Stand-in',
  };
  return map[type] || type;
}

function formatAge(birthday: string): number {
  const birth = new Date(birthday);
  const diff = Date.now() - birth.getTime();
  return Math.floor(diff / (365.25 * 24 * 60 * 60 * 1000));
}

function formatDate(d: string): string {
  if (!d) return '';
  const date = new Date(d);
  return date.toLocaleDateString('pt-BR', { month: 'short', year: 'numeric' });
}

function countryCodeToFlag(code: string): string {
  if (!code || code.length !== 2) return '';
  const base = 127397;
  return [...code.toUpperCase()].map(c => String.fromCodePoint(base + c.charCodeAt(0))).join('');
}

onServerPrefetch(() => loadPlayer());
onMounted(() => { if (!player.value) loadPlayer(); });
</script>

<style scoped>
.player-page { max-width: 1000px; margin: 0 auto; padding: 0 1rem 3rem; }

.player-hero {
  position: relative; border-radius: 16px; overflow: hidden; margin-bottom: 2rem;
  background: linear-gradient(135deg, rgba(15,23,42,0.95), rgba(30,27,75,0.9), rgba(15,23,42,0.95));
  border: 1px solid rgba(139,92,246,0.2);
}
.hero-bg {
  position: absolute; top: -50%; left: 50%; transform: translateX(-50%);
  width: 500px; height: 300px;
  background: radial-gradient(ellipse, rgba(139,92,246,0.15) 0%, transparent 70%);
  pointer-events: none;
}
.hero-content {
  position: relative; display: flex; align-items: center; gap: 1.5rem;
  padding: 2rem; flex-wrap: wrap;
}
.player-avatar {
  width: 96px; height: 96px; border-radius: 50%; overflow: hidden; flex-shrink: 0;
  background: rgba(100,116,139,0.15); display: flex; align-items: center; justify-content: center;
  border: 2px solid rgba(139,92,246,0.3);
}
.player-avatar img { width: 100%; height: 100%; object-fit: cover; }
.avatar-initials { font-size: 1.5rem; font-weight: 800; color: #64748b; }

.player-info { flex: 1; min-width: 200px; }
.player-name-row { display: flex; align-items: center; gap: 0.75rem; flex-wrap: wrap; }
.player-nickname { font-size: 2rem; font-weight: 900; color: #f1f5f9; margin: 0; }
.player-status {
  font-size: 0.7rem; font-weight: 700; text-transform: uppercase; letter-spacing: 0.05em;
  padding: 0.2rem 0.6rem; border-radius: 100px;
}
.status-active { color: #4ade80; background: rgba(74,222,128,0.1); border: 1px solid rgba(74,222,128,0.3); }
.status-benched { color: #f59e0b; background: rgba(245,158,11,0.1); border: 1px solid rgba(245,158,11,0.3); }
.status-free_agent { color: #38bdf8; background: rgba(56,189,248,0.1); border: 1px solid rgba(56,189,248,0.3); }
.status-retired { color: #94a3b8; background: rgba(148,163,184,0.1); border: 1px solid rgba(148,163,184,0.2); }
.status-inactive { color: #64748b; background: rgba(100,116,139,0.1); border: 1px solid rgba(100,116,139,0.2); }

.player-realname { color: #94a3b8; font-size: 0.95rem; margin: 0.25rem 0 0.5rem; }
.player-meta { display: flex; gap: 0.75rem; flex-wrap: wrap; }
.meta-item {
  font-size: 0.8rem; color: #64748b; background: rgba(100,116,139,0.08);
  padding: 0.2rem 0.5rem; border-radius: 6px; border: 1px solid rgba(100,116,139,0.1);
}
.game-badge { color: #c4b5fd; background: rgba(139,92,246,0.1); border-color: rgba(139,92,246,0.2); }

.player-team {
  display: flex; align-items: center; gap: 0.75rem;
  padding: 1rem; border-radius: 12px; background: rgba(15,23,42,0.5);
  border: 1px solid rgba(148,163,184,0.08);
}
.team-logo { width: 48px; height: 48px; object-fit: contain; background: rgba(255,255,255,0.08); border-radius: 6px; padding: 4px; }
.team-info { display: flex; flex-direction: column; }
.team-label { font-size: 0.65rem; color: #64748b; text-transform: uppercase; letter-spacing: 0.05em; font-weight: 600; }
.team-name { font-size: 1rem; font-weight: 700; color: #e2e8f0; }

.section { margin-bottom: 2rem; }
.section-title {
  font-size: 1.1rem; font-weight: 800; color: #e2e8f0; margin: 0 0 1rem;
  padding-bottom: 0.5rem; border-bottom: 1px solid rgba(148,163,184,0.08);
}

.stats-grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(120px, 1fr)); gap: 0.75rem; }
.stat-card {
  display: flex; flex-direction: column; align-items: center; gap: 0.25rem;
  padding: 1rem; border-radius: 10px;
  background: rgba(15,23,42,0.5); border: 1px solid rgba(148,163,184,0.06);
}
.stat-value { font-size: 1.5rem; font-weight: 800; color: #e2e8f0; }
.stat-label { font-size: 0.7rem; color: #64748b; text-transform: uppercase; letter-spacing: 0.05em; font-weight: 600; }

.history-timeline { display: flex; flex-direction: column; gap: 0; padding-left: 1rem; }
.history-item {
  display: flex; gap: 1rem; padding: 0.75rem 0;
  border-left: 2px solid rgba(148,163,184,0.1); padding-left: 1.25rem; position: relative;
}
.history-marker {
  position: absolute; left: -6px; top: 1rem; width: 10px; height: 10px;
  border-radius: 50%; background: rgba(100,116,139,0.3); border: 2px solid rgba(15,23,42,1);
}
.history-marker.active { background: #4ade80; box-shadow: 0 0 8px rgba(74,222,128,0.4); }
.history-content { flex: 1; }
.history-team { display: flex; align-items: center; gap: 0.5rem; flex-wrap: wrap; }
.history-team-logo { width: 24px; height: 24px; object-fit: contain; }
.history-team-name { font-weight: 700; font-size: 0.9rem; color: #e2e8f0; }
.history-event {
  font-size: 0.65rem; font-weight: 700; text-transform: uppercase;
  padding: 0.1rem 0.4rem; border-radius: 4px;
}
.event-joined { color: #4ade80; background: rgba(74,222,128,0.1); }
.event-left { color: #f87171; background: rgba(248,113,113,0.1); }
.event-benched { color: #f59e0b; background: rgba(245,158,11,0.1); }
.event-transferred { color: #38bdf8; background: rgba(56,189,248,0.1); }
.event-retired { color: #94a3b8; background: rgba(148,163,184,0.1); }
.event-loan { color: #c084fc; background: rgba(192,132,252,0.1); }
.event-stand_in { color: #fbbf24; background: rgba(251,191,36,0.1); }
.history-dates { font-size: 0.78rem; color: #64748b; margin-top: 0.15rem; }
.history-role { font-size: 0.72rem; color: #94a3b8; margin-top: 0.1rem; }

.loading-state { padding: 2rem 0; }
.skeleton-hero { height: 200px; border-radius: 16px; background: rgba(15,23,42,0.5); animation: pulse 1.5s infinite; margin-bottom: 2rem; }
.skeleton-content { display: flex; flex-direction: column; gap: 0.75rem; }
.skeleton-row { height: 40px; border-radius: 8px; background: rgba(15,23,42,0.3); animation: pulse 1.5s infinite; }
@keyframes pulse { 0%, 100% { opacity: 0.4; } 50% { opacity: 0.8; } }

.empty-state { text-align: center; padding: 4rem 1rem; }
.empty-state h2 { color: #e2e8f0; font-size: 1.5rem; margin-bottom: 0.5rem; }
.empty-state p { color: #64748b; }
.back-link {
  display: inline-block; margin-top: 1rem; color: #c4b5fd;
  text-decoration: none; font-weight: 600; border-bottom: 1px solid rgba(196,181,253,0.3);
}
.back-link:hover { border-bottom-color: #c4b5fd; }

@media (max-width: 640px) {
  .hero-content { flex-direction: column; align-items: flex-start; }
  .player-nickname { font-size: 1.5rem; }
  .player-avatar { width: 72px; height: 72px; }
  .player-team { width: 100%; }
  .stats-grid { grid-template-columns: repeat(3, 1fr); }
}
</style>
