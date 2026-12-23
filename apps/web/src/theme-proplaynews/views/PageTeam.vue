<template>
  <div class="team-page">
    <div v-if="loading" class="loading-state">
      <div class="skeleton-hero"></div>
      <div class="skeleton-content">
        <div v-for="n in 5" :key="n" class="skeleton-row"></div>
      </div>
    </div>

    <div v-else-if="!team" class="empty-state">
      <h2>Time nao encontrado</h2>
      <p>O time que voce procura nao existe ou foi removido.</p>
    </div>

    <div v-else>
      <!-- Team Hero -->
      <div class="team-hero">
        <div class="hero-bg"></div>
        <div class="hero-content">
          <div class="team-logo-wrap">
            <img v-if="team.logoUrl" :src="team.logoUrl" :alt="team.name" @error="team.logoUrl = ''" />
            <span v-else class="logo-initials">{{ getInitials(team.name) }}</span>
          </div>
          <div class="team-info">
            <div class="team-name-row">
              <span v-if="team.acronym" class="team-acronym">{{ team.acronym }}</span>
              <h1 class="team-name">{{ team.name }}</h1>
            </div>
            <div class="team-meta">
              <span v-if="team.nationality" class="meta-item">{{ countryCodeToFlag(team.nationality) }} {{ team.nationality }}</span>
              <span v-if="team.game" class="meta-item game-badge">{{ gameLabel(team.game) }}</span>
              <span v-if="team.region" class="meta-item">{{ team.region }}</span>
              <span v-if="team.ranking" class="meta-item rank-badge">#{{ team.ranking }}</span>
            </div>
          </div>
        </div>
      </div>

      <!-- Roster -->
      <div v-if="roster.length > 0" class="section">
        <h2 class="section-title">Elenco</h2>
        <div class="roster-grid">
          <a v-for="p in roster" :key="p.id" :href="'/jogador/' + p.slug" class="roster-card">
            <div class="roster-avatar">
              <img v-if="p.imageUrl" :src="p.imageUrl" :alt="p.nickname" @error="p.imageUrl = ''" />
              <span v-else class="avatar-initials">{{ getInitials(p.nickname) }}</span>
            </div>
            <span class="roster-nick">{{ p.nickname }}</span>
            <span class="roster-role" v-if="p.role">{{ p.role }}</span>
            <span class="roster-name" v-if="p.firstName">{{ p.firstName }} {{ p.lastName }}</span>
          </a>
        </div>
      </div>

      <!-- Recent Matches -->
      <div v-if="matches.length > 0" class="section">
        <h2 class="section-title">Partidas Recentes</h2>
        <div class="matches-list">
          <div v-for="m in matches" :key="m.id" class="match-row">
            <span class="match-tournament">{{ m.tournamentName }}</span>
            <div class="match-teams">
              <span class="match-team" :class="{ winner: m.team1Score > m.team2Score }">{{ m.team1Name }}</span>
              <span class="match-score">{{ m.team1Score }} - {{ m.team2Score }}</span>
              <span class="match-team" :class="{ winner: m.team2Score > m.team1Score }">{{ m.team2Name }}</span>
            </div>
            <span class="match-date">{{ formatDate(m.scheduledAt || m.startedAt) }}</span>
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

const team = ref<any>(null);
const roster = ref<any[]>([]);
const matches = ref<any[]>([]);
const loading = ref(true);

const pageTitle = computed(() =>
  team.value ? `${team.value.name} — ProPlay News` : 'Time — ProPlay News'
);
useHead({ title: pageTitle });

async function loadTeam() {
  const slug = route.params.slug as string;
  try {
    const teamUrl = isSSR ? `${apiBase}/esports/teams?limit=200` : `/api/esports/teams?limit=200`;
    const teamRes = await fetch(teamUrl);
    const teamJson = await teamRes.json();
    const result = teamJson.result || teamJson;
    const teams = result.data || [];
    team.value = teams.find((t: any) => t.slug === slug) || null;

    if (team.value) {
      const playersUrl = isSSR
        ? `${apiBase}/esports/players?game=${team.value.game}&limit=50`
        : `/api/esports/players?game=${team.value.game}&limit=50`;
      const pRes = await fetch(playersUrl);
      const pJson = await pRes.json();
      const pResult = pJson.result || pJson;
      const allPlayers = pResult.data || [];
      roster.value = allPlayers.filter((p: any) =>
        p.currentTeamExternalId === team.value.externalId ||
        (p.currentTeamName || '').toLowerCase() === (team.value.name || '').toLowerCase()
      );
    }
  } catch {
    team.value = null;
  } finally {
    loading.value = false;
  }
}

function getInitials(name: string): string {
  if (!name) return '??';
  const words = name.split(/[\s.-]+/).filter(Boolean);
  if (words.length === 1) return words[0].substring(0, 2).toUpperCase();
  return (words[0][0] + words[1][0]).toUpperCase();
}

function gameLabel(game: string): string {
  const map: Record<string, string> = {
    csgo: 'CS2', valorant: 'Valorant', lol: 'LoL', dota2: 'Dota 2', r6siege: 'R6',
  };
  return map[game] || game;
}

function formatDate(d: string): string {
  if (!d) return '';
  return new Date(d).toLocaleDateString('pt-BR', { day: '2-digit', month: 'short', year: 'numeric' });
}

function countryCodeToFlag(code: string): string {
  if (!code || code.length !== 2) return '';
  const base = 127397;
  return [...code.toUpperCase()].map(c => String.fromCodePoint(base + c.charCodeAt(0))).join('');
}

onServerPrefetch(() => loadTeam());
onMounted(() => { if (!team.value) loadTeam(); });
</script>

<style scoped>
.team-page { max-width: 1000px; margin: 0 auto; padding: 0 1rem 3rem; }

.team-hero {
  position: relative; border-radius: 16px; overflow: hidden; margin-bottom: 2rem;
  background: linear-gradient(135deg, rgba(15,23,42,0.95), rgba(30,27,75,0.9), rgba(15,23,42,0.95));
  border: 1px solid rgba(139,92,246,0.2);
}
.hero-bg {
  position: absolute; top: -50%; left: 50%; transform: translateX(-50%);
  width: 500px; height: 300px;
  background: radial-gradient(ellipse, rgba(139,92,246,0.12) 0%, transparent 70%);
  pointer-events: none;
}
.hero-content {
  position: relative; display: flex; align-items: center; gap: 1.5rem;
  padding: 2rem; flex-wrap: wrap;
}
.team-logo-wrap {
  width: 80px; height: 80px; flex-shrink: 0;
  display: flex; align-items: center; justify-content: center;
  background: rgba(255,255,255,0.08); border-radius: 8px; padding: 6px;
}
.team-logo-wrap img { width: 100%; height: 100%; object-fit: contain; }
.logo-initials { font-size: 1.5rem; font-weight: 900; color: #64748b; }

.team-info { flex: 1; }
.team-name-row { display: flex; align-items: center; gap: 0.5rem; }
.team-acronym { font-size: 0.75rem; font-weight: 800; color: #64748b; }
.team-name { font-size: 1.75rem; font-weight: 900; color: #f1f5f9; margin: 0; }
.team-meta { display: flex; gap: 0.5rem; flex-wrap: wrap; margin-top: 0.5rem; }
.meta-item {
  font-size: 0.78rem; color: #64748b; background: rgba(100,116,139,0.08);
  padding: 0.2rem 0.5rem; border-radius: 6px; border: 1px solid rgba(100,116,139,0.1);
}
.game-badge { color: #c4b5fd; background: rgba(139,92,246,0.1); border-color: rgba(139,92,246,0.2); }
.rank-badge { color: #fbbf24; background: rgba(251,191,36,0.1); border-color: rgba(251,191,36,0.2); font-weight: 800; }

.section { margin-bottom: 2rem; }
.section-title {
  font-size: 1.1rem; font-weight: 800; color: #e2e8f0; margin: 0 0 1rem;
  padding-bottom: 0.5rem; border-bottom: 1px solid rgba(148,163,184,0.08);
}

.roster-grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(140px, 1fr)); gap: 0.75rem; }
.roster-card {
  display: flex; flex-direction: column; align-items: center; gap: 0.3rem;
  padding: 1rem; border-radius: 10px; text-decoration: none;
  background: rgba(15,23,42,0.4); border: 1px solid rgba(148,163,184,0.06);
  transition: all 0.2s;
}
.roster-card:hover { border-color: rgba(139,92,246,0.3); transform: translateY(-2px); }
.roster-avatar {
  width: 56px; height: 56px; border-radius: 50%; overflow: hidden;
  background: rgba(100,116,139,0.12); display: flex; align-items: center; justify-content: center;
  border: 2px solid rgba(139,92,246,0.15);
}
.roster-avatar img { width: 100%; height: 100%; object-fit: cover; }
.avatar-initials { font-size: 0.7rem; font-weight: 800; color: #64748b; }
.roster-nick { font-weight: 800; font-size: 0.9rem; color: #e2e8f0; text-align: center; }
.roster-role { font-size: 0.65rem; color: #94a3b8; text-transform: uppercase; }
.roster-name { font-size: 0.7rem; color: #64748b; text-align: center; }

.matches-list { display: flex; flex-direction: column; gap: 0.5rem; }
.match-row {
  display: flex; align-items: center; justify-content: space-between; gap: 1rem;
  padding: 0.6rem 1rem; border-radius: 8px;
  background: rgba(15,23,42,0.4); border: 1px solid rgba(148,163,184,0.06);
}
.match-tournament { font-size: 0.72rem; color: #64748b; min-width: 120px; }
.match-teams { display: flex; align-items: center; gap: 0.75rem; }
.match-team { font-size: 0.85rem; font-weight: 700; color: #94a3b8; min-width: 80px; }
.match-team.winner { color: #4ade80; }
.match-score { font-size: 0.9rem; font-weight: 800; color: #e2e8f0; }
.match-date { font-size: 0.72rem; color: #475569; }

.loading-state { padding: 2rem 0; }
.skeleton-hero { height: 160px; border-radius: 16px; background: rgba(15,23,42,0.5); animation: pulse 1.5s infinite; margin-bottom: 2rem; }
.skeleton-content { display: flex; flex-direction: column; gap: 0.75rem; }
.skeleton-row { height: 40px; border-radius: 8px; background: rgba(15,23,42,0.3); animation: pulse 1.5s infinite; }
@keyframes pulse { 0%, 100% { opacity: 0.4; } 50% { opacity: 0.8; } }

.empty-state { text-align: center; padding: 4rem 1rem; }
.empty-state h2 { color: #e2e8f0; font-size: 1.5rem; }
.empty-state p { color: #64748b; }

@media (max-width: 640px) {
  .hero-content { flex-direction: column; align-items: flex-start; }
  .team-name { font-size: 1.3rem; }
  .roster-grid { grid-template-columns: repeat(3, 1fr); }
  .match-row { flex-direction: column; gap: 0.3rem; align-items: flex-start; }
}
</style>
