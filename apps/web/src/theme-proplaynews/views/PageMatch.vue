<template>
  <div class="match-page">
    <!-- Loading -->
    <div v-if="loading" class="loading-state">
      <div class="spinner"></div>
      <p>Carregando partida...</p>
    </div>

    <!-- Not Found -->
    <div v-else-if="!match" class="not-found">
      <h2>Partida nao encontrada</h2>
      <a href="/partidas" class="back-link">← Voltar para Partidas</a>
    </div>

    <!-- Content -->
    <div v-else class="match-detail">
      <!-- Breadcrumb -->
      <div class="breadcrumb">
        <a href="/partidas">Partidas</a>
        <span class="bc-sep">/</span>
        <a v-if="match.tournament" :href="`/campeonatos/${match.tournament.slug}`">{{ match.tournament.name }}</a>
        <template v-if="match.tournament">
          <span class="bc-sep">/</span>
        </template>
        <span class="bc-current">{{ match.team1Name || 'TBA' }} vs {{ match.team2Name || 'TBA' }}</span>
      </div>

      <!-- Match Header -->
      <div class="match-header" :class="{ 'is-live': match.status === 'running' }">
        <div v-if="match.status === 'running'" class="live-indicator">
          <span class="live-dot"></span>
          AO VIVO
        </div>

        <div class="match-status-label" v-else>
          {{ statusLabel(match.status) }}
        </div>

        <div class="teams-row">
          <!-- Team 1 -->
          <div class="team-side" :class="{ winner: isWinner(1), loser: isLoser(1) }">
            <div class="team-logo-box">
              <img v-if="match.team1Logo" :src="match.team1Logo" :alt="match.team1Name" @error="imgError" />
              <span :style="match.team1Logo ? 'display:none' : ''">{{ getInitials(match.team1Name) }}</span>
            </div>
            <div class="team-name">{{ match.team1Name || 'TBA' }}</div>
            <div v-if="match.team1Acronym" class="team-acronym">{{ match.team1Acronym }}</div>
          </div>

          <!-- Score -->
          <div class="score-center">
            <div class="score-box">
              <span class="score" :class="{ 'sc-win': match.team1Score > match.team2Score, 'sc-lose': match.team1Score < match.team2Score }">
                {{ match.status === 'not_started' ? '-' : (match.team1Score ?? 0) }}
              </span>
              <span class="score-sep">:</span>
              <span class="score" :class="{ 'sc-win': match.team2Score > match.team1Score, 'sc-lose': match.team2Score < match.team1Score }">
                {{ match.status === 'not_started' ? '-' : (match.team2Score ?? 0) }}
              </span>
            </div>
            <div class="match-format" v-if="match.numberOfGames">
              Bo{{ match.numberOfGames }}
            </div>
          </div>

          <!-- Team 2 -->
          <div class="team-side" :class="{ winner: isWinner(2), loser: isLoser(2) }">
            <div class="team-logo-box">
              <img v-if="match.team2Logo" :src="match.team2Logo" :alt="match.team2Name" @error="imgError" />
              <span :style="match.team2Logo ? 'display:none' : ''">{{ getInitials(match.team2Name) }}</span>
            </div>
            <div class="team-name">{{ match.team2Name || 'TBA' }}</div>
            <div v-if="match.team2Acronym" class="team-acronym">{{ match.team2Acronym }}</div>
          </div>
        </div>

        <!-- Match Meta -->
        <div class="match-meta">
          <span class="meta-item">
            <span class="game-badge" :class="'badge-' + match.game">{{ gameLabel(match.game) }}</span>
          </span>
          <span class="meta-item" v-if="match.scheduledAt">
            {{ formatDateTime(match.scheduledAt) }}
          </span>
          <span class="meta-item" v-if="match.phase">
            {{ formatPhase(match.phase) }}
          </span>
        </div>
      </div>

      <!-- Info Grid -->
      <div class="info-grid">
        <!-- Tournament Card -->
        <div class="info-card" v-if="match.tournament">
          <div class="card-title">TORNEIO</div>
          <a :href="`/campeonatos/${match.tournament.slug}`" class="tournament-link">
            <div class="tournament-row">
              <div class="tournament-logo">
                <img v-if="match.tournament.logoUrl" :src="match.tournament.logoUrl" @error="imgError" />
                <span :style="match.tournament.logoUrl ? 'display:none' : ''">{{ getInitials(match.tournament.name) }}</span>
              </div>
              <div class="tournament-info">
                <div class="tournament-name">{{ match.tournament.name }}</div>
                <div class="tournament-league" v-if="match.tournament.leagueName">{{ match.tournament.leagueName }}</div>
                <div class="tournament-details">
                  <span v-if="match.tournament.tier" class="tier-badge">Tier {{ match.tournament.tier.toUpperCase() }}</span>
                  <span v-if="match.tournament.prizePool" class="prize-tag">{{ formatPrizePool(match.tournament.prizePool) }}</span>
                </div>
              </div>
            </div>
          </a>
        </div>

        <!-- Match Details Card -->
        <div class="info-card">
          <div class="card-title">DETALHES</div>
          <div class="detail-rows">
            <div class="detail-row" v-if="match.game">
              <span class="detail-label">Jogo</span>
              <span class="detail-value">{{ gameLabelFull(match.game) }}</span>
            </div>
            <div class="detail-row" v-if="match.numberOfGames">
              <span class="detail-label">Formato</span>
              <span class="detail-value">Melhor de {{ match.numberOfGames }}</span>
            </div>
            <div class="detail-row" v-if="match.phase">
              <span class="detail-label">Fase</span>
              <span class="detail-value">{{ formatPhase(match.phase) }}</span>
            </div>
            <div class="detail-row" v-if="match.bracketSection">
              <span class="detail-label">Chave</span>
              <span class="detail-value">{{ match.bracketSection }}</span>
            </div>
            <div class="detail-row" v-if="match.scheduledAt">
              <span class="detail-label">Data</span>
              <span class="detail-value">{{ formatDateLong(match.scheduledAt) }}</span>
            </div>
            <div class="detail-row" v-if="match.scheduledAt">
              <span class="detail-label">Horario</span>
              <span class="detail-value">{{ formatTime(match.scheduledAt) }} BRT</span>
            </div>
            <div class="detail-row" v-if="match.status">
              <span class="detail-label">Status</span>
              <span class="detail-value" :class="'status-' + match.status">{{ statusLabel(match.status) }}</span>
            </div>
          </div>
        </div>

        <!-- Stream Card -->
        <div class="info-card" v-if="safeStreamUrl">
          <div class="card-title">TRANSMISSAO</div>
          <a :href="safeStreamUrl" target="_blank" rel="noopener noreferrer" class="stream-link">
            <span class="stream-icon">▶</span>
            Assistir ao vivo
          </a>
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
const matchId = computed(() => route.params.id as string);

const isSSR = import.meta.env.SSR;
const apiBase = isSSR ? (import.meta.env.VITE_API_URL || 'http://localhost:5000') : '';

const match = ref<any>(null);
const loading = ref(!import.meta.env.SSR);

useHead(computed(() => {
  const m = match.value;
  if (!m) return { title: 'Partida — ProPlay News' };
  const title = `${m.team1Name || 'TBA'} vs ${m.team2Name || 'TBA'} — ProPlay News`;
  const desc = `${m.team1Name || 'TBA'} vs ${m.team2Name || 'TBA'}${m.tournament ? ` no ${m.tournament.name}` : ''}. Resultado e detalhes.`;
  return {
    title,
    meta: [
      { name: 'description', content: desc },
      { property: 'og:title', content: title },
      { property: 'og:description', content: desc },
      { property: 'og:type', content: 'website' },
      { name: 'twitter:card', content: 'summary' },
    ],
  };
}));

const safeStreamUrl = computed(() => {
  const url = match.value?.streamUrl;
  if (!url) return '';
  try { const u = new URL(url); return (u.protocol === 'https:' || u.protocol === 'http:') ? url : ''; }
  catch { return ''; }
});

async function load() {
  loading.value = true;
  try {
    const id = matchId.value;
    if (!/^[a-f0-9-]{8,36}$/i.test(id)) { match.value = null; return; }
    const base = isSSR ? `${apiBase}/esports` : '/api/esports';
    const res = await fetch(`${base}/matches/${encodeURIComponent(id)}`);
    if (!res.ok) { match.value = null; return; }
    const json = await res.json();
    match.value = json.result || json;
  } catch {
    match.value = null;
  } finally {
    loading.value = false;
  }
}

function formatPrizePool(raw: string): string {
  if (!raw) return '';
  const lower = raw.toLowerCase();
  if (lower.includes('vaga') || lower.includes('slot')) return raw;
  const MAP: Record<string, [string, string]> = {
    'united states dollar': ['USD', '$'], 'us dollar': ['USD', '$'], 'usd': ['USD', '$'],
    'euro': ['EUR', '€'], 'eur': ['EUR', '€'], 'real': ['BRL', 'R$'], 'brl': ['BRL', 'R$'],
    'reais': ['BRL', 'R$'], 'british pound': ['GBP', '£'], 'korean won': ['KRW', '₩'], 'chinese yuan': ['CNY', '¥'],
  };
  let sym = '$';
  let cleaned = raw;
  for (const [name, [, s]] of Object.entries(MAP)) {
    if (lower.includes(name)) { sym = s; cleaned = raw.replace(new RegExp(name, 'gi'), '').trim(); break; }
  }
  const num = parseFloat(cleaned.replace(/[^0-9.]/g, ''));
  if (isNaN(num)) return raw;
  return num >= 1_000_000 ? `${sym}${(num / 1_000_000).toFixed(1)}M` : num >= 1_000 ? `${sym}${(num / 1_000).toFixed(0)}K` : `${sym}${num}`;
}

function imgError(e: Event) {
  const img = e.target as HTMLImageElement;
  img.style.display = 'none';
  const sib = img.nextElementSibling as HTMLElement | null;
  if (sib) sib.style.display = '';
}

function getInitials(name?: string): string {
  if (!name) return '?';
  return name.substring(0, 2).toUpperCase();
}

function isWinner(team: number): boolean {
  const m = match.value;
  if (!m || m.status !== 'finished') return false;
  return team === 1 ? m.team1Score > m.team2Score : m.team2Score > m.team1Score;
}

function isLoser(team: number): boolean {
  const m = match.value;
  if (!m || m.status !== 'finished') return false;
  return team === 1 ? m.team1Score < m.team2Score : m.team2Score < m.team1Score;
}

function gameLabel(game: string): string {
  const map: Record<string, string> = { csgo: 'CS2', valorant: 'VAL', lol: 'LOL', dota2: 'DOTA', r6siege: 'R6' };
  return map[game] || game || '';
}

function gameLabelFull(game: string): string {
  const map: Record<string, string> = {
    csgo: 'Counter-Strike 2', valorant: 'Valorant', lol: 'League of Legends',
    dota2: 'Dota 2', r6siege: 'Rainbow Six Siege',
  };
  return map[game] || game || '';
}

function statusLabel(status: string): string {
  const map: Record<string, string> = {
    not_started: 'Agendada', running: 'Ao Vivo', finished: 'Encerrada', canceled: 'Cancelada',
  };
  return map[status] || status;
}

function formatPhase(phase?: string): string {
  const map: Record<string, string> = {
    grand_final: 'Grande Final', semi_final: 'Semifinal', quarter_final: 'Quartas de Final',
    playoffs: 'Playoffs', group_stage: 'Fase de Grupos', qualifier: 'Qualificatoria',
  };
  return map[phase || ''] || phase || '';
}

function formatDateTime(dateStr: string): string {
  if (!dateStr) return '';
  const d = new Date(dateStr);
  return d.toLocaleDateString('pt-BR', { day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' });
}

function formatDateLong(dateStr: string): string {
  if (!dateStr) return '';
  const d = /^\d{4}-\d{2}-\d{2}$/.test(dateStr) ? new Date(dateStr + 'T00:00:00') : new Date(dateStr);
  return d.toLocaleDateString('pt-BR', { weekday: 'long', day: '2-digit', month: 'long', year: 'numeric' });
}

function formatTime(dateStr: string): string {
  if (!dateStr) return '';
  const d = new Date(dateStr);
  return d.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' });
}

onServerPrefetch(() => load());
onMounted(() => { if (!match.value) load(); });
</script>

<style scoped>
.match-page { max-width: 900px; margin: 0 auto; padding: 0 1.5rem 3rem; }

/* Breadcrumb */
.breadcrumb { display: flex; align-items: center; gap: 0.5rem; font-size: 0.75rem; color: #718096; margin-bottom: 1.5rem; flex-wrap: wrap; }
.breadcrumb a { color: #87ceeb; text-decoration: none; }
.breadcrumb a:hover { color: #fff; }
.bc-sep { color: #4a5568; }
.bc-current { color: #a0aec0; }

/* Match Header */
.match-header {
  background: rgba(124,58,237,0.06); border: 1px solid rgba(124,58,237,0.15);
  border-radius: 12px; padding: 2rem; text-align: center; margin-bottom: 1.5rem;
}
.match-header.is-live { border-color: #22c55e; box-shadow: 0 0 20px rgba(34,197,94,0.1); }

.live-indicator {
  display: inline-flex; align-items: center; gap: 6px;
  font-size: 0.75rem; font-weight: 800; color: #22c55e;
  text-transform: uppercase; letter-spacing: 0.08em; margin-bottom: 1rem;
  animation: livePulse 1.5s infinite;
}
.live-dot { width: 8px; height: 8px; border-radius: 50%; background: #22c55e; }
@keyframes livePulse { 0%, 100% { opacity: 1; } 50% { opacity: 0.4; } }

.match-status-label {
  font-size: 0.6875rem; font-weight: 700; color: #9ca3af;
  text-transform: uppercase; letter-spacing: 0.08em; margin-bottom: 1rem;
}

/* Teams Row */
.teams-row { display: flex; align-items: center; justify-content: center; gap: 2rem; margin-bottom: 1.25rem; }

.team-side { display: flex; flex-direction: column; align-items: center; gap: 0.5rem; min-width: 120px; }
.team-side.winner .team-name { color: #ffcc00; }
.team-side.loser .team-name { color: #475569; }
.team-side.loser .team-logo-box { opacity: 0.5; }

.team-logo-box {
  width: 72px; height: 72px; border-radius: 10px; background: rgba(124,58,237,0.1);
  border: 2px solid rgba(124,58,237,0.2); display: flex; align-items: center;
  justify-content: center; overflow: hidden;
}
.team-logo-box img { width: 100%; height: 100%; object-fit: contain; }
.team-logo-box span { font-size: 1.25rem; font-weight: 700; color: #4a5568; }

.team-name { font-size: 1rem; font-weight: 700; color: #fff; text-align: center; }
.team-acronym { font-size: 0.6875rem; color: #9ca3af; font-weight: 600; text-transform: uppercase; }

/* Score */
.score-center { display: flex; flex-direction: column; align-items: center; gap: 0.5rem; }
.score-box { display: flex; align-items: center; gap: 0.5rem; }
.score { font-size: 2.5rem; font-weight: 900; color: #64748b; min-width: 2rem; text-align: center; }
.score.sc-win { color: #ffcc00; }
.score.sc-lose { color: #475569; }
.score-sep { font-size: 1.5rem; color: #475569; }
.match-format {
  font-size: 0.75rem; font-weight: 700; color: #87ceeb;
  background: rgba(135,206,235,0.1); padding: 2px 10px; border-radius: 4px;
}

/* Match Meta */
.match-meta { display: flex; align-items: center; justify-content: center; gap: 1rem; flex-wrap: wrap; }
.meta-item { font-size: 0.75rem; color: #9ca3af; }
.game-badge {
  font-size: 0.6875rem; font-weight: 700; padding: 3px 8px; border-radius: 4px;
  letter-spacing: 0.03em;
}
.badge-csgo { color: #87ceeb; background: rgba(135,206,235,0.15); }
.badge-valorant { color: #FF4654; background: rgba(255,70,84,0.15); }
.badge-lol { color: #C084FC; background: rgba(192,132,252,0.15); }
.badge-dota2 { color: #ef4444; background: rgba(239,68,68,0.15); }
.badge-r6siege { color: #34d399; background: rgba(52,211,153,0.15); }

/* Info Grid */
.info-grid { display: flex; flex-direction: column; gap: 1rem; }

.info-card {
  background: rgba(124,58,237,0.06); border: 1px solid rgba(124,58,237,0.15);
  border-radius: 10px; padding: 1.25rem;
}
.card-title {
  font-size: 0.6875rem; font-weight: 800; color: #9ca3af;
  text-transform: uppercase; letter-spacing: 0.08em; margin-bottom: 0.75rem;
}

/* Tournament Link */
.tournament-link { text-decoration: none; display: block; }
.tournament-link:hover .tournament-name { color: #87ceeb; }
.tournament-row { display: flex; align-items: center; gap: 1rem; }
.tournament-logo {
  width: 48px; height: 48px; border-radius: 8px; background: rgba(124,58,237,0.1);
  display: flex; align-items: center; justify-content: center; overflow: hidden; flex-shrink: 0;
}
.tournament-logo img { width: 100%; height: 100%; object-fit: contain; }
.tournament-logo span { font-size: 0.8rem; font-weight: 700; color: #4a5568; }
.tournament-info { flex: 1; }
.tournament-name { font-size: 0.9375rem; font-weight: 700; color: #fff; transition: color 0.15s; }
.tournament-league { font-size: 0.75rem; color: #9ca3af; margin-top: 2px; }
.tournament-details { display: flex; gap: 0.5rem; margin-top: 0.5rem; }
.tier-badge {
  font-size: 0.625rem; font-weight: 700; color: #ecc94b;
  background: rgba(236,201,75,0.1); padding: 2px 6px; border-radius: 3px;
  text-transform: uppercase;
}
.prize-tag { font-size: 0.625rem; font-weight: 600; color: #9ca3af; }

/* Detail Rows */
.detail-rows { display: flex; flex-direction: column; gap: 0; }
.detail-row {
  display: flex; justify-content: space-between; align-items: center;
  padding: 0.5rem 0; border-bottom: 1px solid rgba(124,58,237,0.08);
}
.detail-row:last-child { border-bottom: none; }
.detail-label { font-size: 0.75rem; color: #9ca3af; font-weight: 600; }
.detail-value { font-size: 0.8125rem; color: #fff; font-weight: 600; }
.detail-value.status-running { color: #22c55e; }
.detail-value.status-finished { color: #9ca3af; }
.detail-value.status-not_started { color: #87ceeb; }

/* Stream */
.stream-link {
  display: inline-flex; align-items: center; gap: 0.5rem;
  padding: 0.625rem 1.25rem; border-radius: 6px;
  background: rgba(124,58,237,0.15); border: 1px solid rgba(124,58,237,0.3);
  color: #87ceeb; font-size: 0.8125rem; font-weight: 600; text-decoration: none;
  transition: all 0.15s;
}
.stream-link:hover { background: rgba(124,58,237,0.25); border-color: #7c3aed; color: #fff; }
.stream-icon { font-size: 0.875rem; }

/* Loading / Not Found */
.loading-state { display: flex; flex-direction: column; align-items: center; justify-content: center; min-height: 50vh; gap: 1rem; }
.spinner { width: 40px; height: 40px; border: 3px solid rgba(124,58,237,0.2); border-top-color: #7c3aed; border-radius: 50%; animation: spin 0.8s linear infinite; }
@keyframes spin { to { transform: rotate(360deg); } }
.loading-state p { color: #9ca3af; font-size: 0.875rem; }

.not-found { text-align: center; padding: 4rem 1rem; }
.not-found h2 { color: #fff; margin: 0 0 1rem; }
.back-link { color: #87ceeb; text-decoration: none; font-weight: 600; }
.back-link:hover { color: #fff; }

/* Responsive */
@media (max-width: 640px) {
  .match-header { padding: 1.25rem; }
  .teams-row { gap: 1rem; }
  .team-logo-box { width: 56px; height: 56px; }
  .team-name { font-size: 0.875rem; }
  .score { font-size: 2rem; }
  .team-side { min-width: 80px; }
}
</style>
