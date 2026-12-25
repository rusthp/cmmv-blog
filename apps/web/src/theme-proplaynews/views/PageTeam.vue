<template>
  <div class="team-page">
    <div v-if="loading" class="loading-state">
      <div class="skeleton-hero"></div>
      <div class="skeleton-grid">
        <div v-for="n in 5" :key="n" class="skeleton-card"></div>
      </div>
    </div>

    <div v-else-if="!team" class="empty-state">
      <h2>Time nao encontrado</h2>
      <p>O time que voce procura nao existe ou foi removido.</p>
      <a href="/jogadores" class="back-link">Ver jogadores</a>
    </div>

    <div v-else class="team-content">
      <!-- Hero -->
      <div class="team-hero">
        <div class="hero-gradient"></div>
        <div class="hero-inner">
          <div class="hero-left">
            <div class="team-logo-wrap">
              <img v-if="team.logoUrl" :src="team.logoUrl" :alt="team.name" @error="team.logoUrl = ''" />
              <span v-else class="logo-initials">{{ getInitials(team.name) }}</span>
            </div>
            <div class="team-info">
              <div class="name-row">
                <h1>{{ team.name }}</h1>
                <span v-if="team.acronym" class="acronym">[{{ team.acronym }}]</span>
              </div>
              <div class="meta-tags">
                <span v-if="team.game" class="tag tag-game">{{ gameLabel(team.game) }}</span>
                <span v-if="team.nationality" class="tag">{{ team.nationality.toUpperCase() }}</span>
                <span v-if="team.region" class="tag">{{ team.region }}</span>
                <span v-if="team.ranking" class="tag tag-rank">#{{ team.ranking }}</span>
              </div>
            </div>
          </div>
          <div class="hero-stats" v-if="teamRecord.total > 0">
            <div class="hs-item">
              <span class="hs-num">{{ teamRecord.total }}</span>
              <span class="hs-lbl">Partidas</span>
            </div>
            <div class="hs-item">
              <span class="hs-num hs-win">{{ teamRecord.wins }}</span>
              <span class="hs-lbl">Vitorias</span>
            </div>
            <div class="hs-item">
              <span class="hs-num hs-loss">{{ teamRecord.losses }}</span>
              <span class="hs-lbl">Derrotas</span>
            </div>
            <div class="hs-item">
              <span class="hs-num" :class="wrClass">{{ teamRecord.winRate }}%</span>
              <span class="hs-lbl">Win Rate</span>
            </div>
          </div>
        </div>
      </div>

      <div class="two-col">
        <div class="col-main">
          <!-- Roster -->
          <div class="card" v-if="roster.length > 0">
            <h2 class="card-title">Elenco ({{ roster.length }})</h2>
            <div class="roster-grid">
              <a v-for="p in roster" :key="p.id" :href="'/jogador/' + p.slug" class="roster-card">
                <div class="rc-avatar">
                  <img v-if="p.imageUrl" :src="p.imageUrl" :alt="p.nickname" @error="p.imageUrl = ''" />
                  <div v-else class="rc-silhouette"></div>
                </div>
                <div class="rc-info">
                  <span class="rc-nick">{{ p.nickname }}</span>
                  <span class="rc-name" v-if="p.firstName">{{ p.firstName }} {{ p.lastName }}</span>
                  <div class="rc-meta">
                    <span v-if="p.role" class="rc-role">{{ displayRole(team.game, p.role) }}</span>
                    <span v-if="p.nationality" class="rc-nat">{{ p.nationality.toUpperCase() }}</span>
                  </div>
                </div>
                <span class="status-dot" :class="'dot-' + p.status" :title="statusLabel(p.status)"></span>
              </a>
            </div>
          </div>

          <!-- Matches -->
          <div class="card" v-if="matches.length > 0">
            <h2 class="card-title">Partidas Recentes</h2>
            <div class="matches-list">
              <div v-for="m in matches" :key="m.id" class="match-row">
                <div class="mr-date">{{ formatMatchDate(m.endedAt || m.scheduledAt) }}</div>
                <div class="mr-teams">
                  <div class="mr-team" :class="{ winner: isWinner(m, 1) }">
                    <span class="mr-name">{{ m.team1Name || 'TBD' }}</span>
                    <span class="mr-score">{{ m.team1Score ?? '-' }}</span>
                  </div>
                  <span class="mr-vs">vs</span>
                  <div class="mr-team mr-team-right" :class="{ winner: isWinner(m, 2) }">
                    <span class="mr-score">{{ m.team2Score ?? '-' }}</span>
                    <span class="mr-name">{{ m.team2Name || 'TBD' }}</span>
                  </div>
                </div>
                <div class="mr-event" v-if="m.tournamentName">{{ m.tournamentName }}</div>
              </div>
            </div>
          </div>
          <div v-else class="card card-empty">
            <h2 class="card-title">Partidas</h2>
            <p class="empty-msg">Nenhuma partida registrada para este time.</p>
          </div>
        </div>

        <div class="col-side">
          <!-- Team Info -->
          <div class="card info-card">
            <h3 class="card-title-sm">Informacoes</h3>
            <dl class="info-list">
              <div v-if="team.name" class="info-row">
                <dt>Nome</dt>
                <dd>{{ team.name }}</dd>
              </div>
              <div v-if="team.acronym" class="info-row">
                <dt>Sigla</dt>
                <dd>{{ team.acronym }}</dd>
              </div>
              <div v-if="team.game" class="info-row">
                <dt>Jogo</dt>
                <dd>{{ gameLabel(team.game) }}</dd>
              </div>
              <div v-if="team.nationality" class="info-row">
                <dt>Pais</dt>
                <dd>{{ team.nationality.toUpperCase() }}</dd>
              </div>
              <div v-if="team.region" class="info-row">
                <dt>Regiao</dt>
                <dd>{{ team.region }}</dd>
              </div>
              <div v-if="team.ranking" class="info-row">
                <dt>Ranking</dt>
                <dd>#{{ team.ranking }}</dd>
              </div>
              <div class="info-row">
                <dt>Jogadores</dt>
                <dd>{{ roster.length }}</dd>
              </div>
            </dl>
          </div>

          <!-- Social Links -->
          <div v-if="teamSocialLinks.length > 0" class="card">
            <h3 class="card-title-sm">Redes Sociais</h3>
            <div class="social-links">
              <a v-for="link in teamSocialLinks" :key="link.platform" :href="link.url" target="_blank" rel="noopener noreferrer" class="social-link" :class="'social-' + link.platform">
                <svg v-if="link.platform === 'twitter'" viewBox="0 0 24 24" class="social-icon"><path fill="currentColor" d="M18.244 2.25h3.308l-7.227 8.26 8.502 11.24H16.17l-5.214-6.817L4.99 21.75H1.68l7.73-8.835L1.254 2.25H8.08l4.713 6.231zm-1.161 17.52h1.833L7.084 4.126H5.117z"/></svg>
                <svg v-else-if="link.platform === 'instagram'" viewBox="0 0 24 24" class="social-icon"><path fill="currentColor" d="M12 2.163c3.204 0 3.584.012 4.85.07 3.252.148 4.771 1.691 4.919 4.919.058 1.265.069 1.645.069 4.849 0 3.205-.012 3.584-.069 4.849-.149 3.225-1.664 4.771-4.919 4.919-1.266.058-1.644.07-4.85.07-3.204 0-3.584-.012-4.849-.07-3.26-.149-4.771-1.699-4.919-4.92-.058-1.265-.07-1.644-.07-4.849 0-3.204.013-3.583.07-4.849.149-3.227 1.664-4.771 4.919-4.919 1.266-.057 1.645-.069 4.849-.069zM12 0C8.741 0 8.333.014 7.053.072 2.695.272.273 2.69.073 7.052.014 8.333 0 8.741 0 12c0 3.259.014 3.668.072 4.948.2 4.358 2.618 6.78 6.98 6.98C8.333 23.986 8.741 24 12 24c3.259 0 3.668-.014 4.948-.072 4.354-.2 6.782-2.618 6.979-6.98.059-1.28.073-1.689.073-4.948 0-3.259-.014-3.667-.072-4.947-.196-4.354-2.617-6.78-6.979-6.98C15.668.014 15.259 0 12 0zm0 5.838a6.162 6.162 0 100 12.324 6.162 6.162 0 000-12.324zM12 16a4 4 0 110-8 4 4 0 010 8zm6.406-11.845a1.44 1.44 0 100 2.881 1.44 1.44 0 000-2.881z"/></svg>
                <svg v-else-if="link.platform === 'twitch'" viewBox="0 0 24 24" class="social-icon"><path fill="currentColor" d="M11.571 4.714h1.715v5.143H11.57zm4.715 0H18v5.143h-1.714zM6 0L1.714 4.286v15.428h5.143V24l4.286-4.286h3.428L22.286 12V0zm14.571 11.143l-3.428 3.428h-3.429l-3 3v-3H6.857V1.714h13.714z"/></svg>
                <svg v-else-if="link.platform === 'youtube'" viewBox="0 0 24 24" class="social-icon"><path fill="currentColor" d="M23.498 6.186a3.016 3.016 0 0 0-2.122-2.136C19.505 3.545 12 3.545 12 3.545s-7.505 0-9.377.505A3.017 3.017 0 0 0 .502 6.186C0 8.07 0 12 0 12s0 3.93.502 5.814a3.016 3.016 0 0 0 2.122 2.136c1.871.505 9.376.505 9.376.505s7.505 0 9.377-.505a3.015 3.015 0 0 0 2.122-2.136C24 15.93 24 12 24 12s0-3.93-.502-5.814zM9.545 15.568V8.432L15.818 12l-6.273 3.568z"/></svg>
                <svg v-else viewBox="0 0 24 24" class="social-icon"><path fill="currentColor" d="M12 0C5.373 0 0 5.373 0 12s5.373 12 12 12 12-5.373 12-12S18.627 0 12 0zm4.5 7.5h-2.25c-.414 0-.75.336-.75.75V10.5h3l-.375 3H13.5V21h-3v-7.5H8.25v-3H10.5V7.875A3.375 3.375 0 0113.875 4.5H16.5v3z"/></svg>
                <span>{{ link.label }}</span>
              </a>
            </div>
          </div>

          <!-- Ad Slot -->
          <div class="ad-slot">
            <span>Espaco Publicitario</span>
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

const teamRecord = computed(() => {
  const all = matches.value;
  if (!all.length || !team.value) return { total: 0, wins: 0, losses: 0, winRate: 0 };

  const tName = (team.value.name || '').toLowerCase();
  const tId = team.value.externalId;
  let wins = 0;
  let losses = 0;

  for (const m of all) {
    if (m.status !== 'finished') continue;
    const isT1 = m.team1ExternalId === tId || (m.team1Name || '').toLowerCase() === tName;
    const s1 = m.team1Score ?? 0;
    const s2 = m.team2Score ?? 0;
    if (isT1) { s1 > s2 ? wins++ : losses++; }
    else { s2 > s1 ? wins++ : losses++; }
  }
  const total = wins + losses;
  return { total, wins, losses, winRate: total ? Math.round((wins / total) * 100) : 0 };
});

const teamSocialLinks = computed(() => {
  if (!team.value?.socialJson) return [];
  try {
    const parsed = typeof team.value.socialJson === 'string'
      ? JSON.parse(team.value.socialJson) : team.value.socialJson;
    const PLATFORMS: Record<string, string> = {
      twitter: 'Twitter / X', instagram: 'Instagram', twitch: 'Twitch',
      youtube: 'YouTube', facebook: 'Facebook', tiktok: 'TikTok', website: 'Site Oficial',
    };
    return Object.entries(parsed)
      .filter(([key, url]) => typeof url === 'string' && (url as string).length > 0
        && key in PLATFORMS
        && /^https?:\/\//i.test(url as string))
      .map(([platform, url]) => ({
        platform,
        url: url as string,
        label: PLATFORMS[platform] || platform,
      }));
  } catch { return []; }
});

const wrClass = computed(() => {
  const wr = teamRecord.value.winRate;
  if (wr >= 60) return 'hs-win';
  if (wr >= 50) return 'hs-mid';
  return 'hs-loss';
});

const pageTitle = computed(() =>
  team.value ? `${team.value.name} — ProPlay News` : 'Time — ProPlay News'
);
const teamDesc = computed(() =>
  team.value ? `Perfil do time ${team.value.name} — roster, partidas recentes e estatisticas no cenario competitivo.` : ''
);
const teamUrl = computed(() => `${isSSR ? (import.meta.env.VITE_WEBSITE_URL || '') : window.location.origin}/time/${route.params.slug}`);
useHead({
  title: pageTitle,
  meta: [
    { name: 'description', content: teamDesc },
    { property: 'og:type', content: 'website' },
    { property: 'og:title', content: pageTitle },
    { property: 'og:description', content: teamDesc },
    { property: 'og:image', content: computed(() => team.value?.logoUrl || '') },
    { property: 'og:url', content: teamUrl },
    { name: 'twitter:card', content: 'summary' },
  ],
  link: [{ rel: 'canonical', href: teamUrl }],
  script: isSSR ? [{ type: 'application/ld+json', innerHTML: computed(() => JSON.stringify({
    '@context': 'https://schema.org', '@type': 'SportsTeam',
    name: team.value?.name || '', image: team.value?.logoUrl || '',
    url: teamUrl.value
  })) }] : []
});

async function loadTeam() {
  const slug = encodeURIComponent(route.params.slug as string);
  try {
    const url = isSSR ? `${apiBase}/esports/teams/${slug}` : `/api/esports/teams/${slug}`;
    const res = await fetch(url);
    const json = await res.json();
    const result = json.result || json;
    team.value = result.team || null;
    roster.value = result.roster || [];
    matches.value = result.matches || [];
  } catch {
    team.value = null;
  } finally {
    loading.value = false;
  }
}

function getInitials(name: string): string {
  if (!name) return '??';
  return name.substring(0, 2).toUpperCase();
}

function gameLabel(g: string): string {
  const m: Record<string, string> = {
    csgo: 'CS2', valorant: 'Valorant', lol: 'LoL', dota2: 'Dota 2', r6siege: 'R6',
  };
  return m[g] || g;
}

function displayRole(game: string, role: string): string {
  if (!role) return '';
  const dota2Pos: Record<string, string> = { '1': 'Carry', '2': 'Mid', '3': 'Offlane', '4': 'Soft Sup', '5': 'Hard Sup' };
  const lolRoles: Record<string, string> = { sup: 'Support', jun: 'Jungle', top: 'Top', mid: 'Mid', adc: 'ADC' };
  if (game === 'dota2' && dota2Pos[role]) return dota2Pos[role];
  if (game === 'lol' && lolRoles[role]) return lolRoles[role];
  return role.charAt(0).toUpperCase() + role.slice(1);
}

function statusLabel(s: string): string {
  const m: Record<string, string> = {
    active: 'Ativo', benched: 'No banco', free_agent: 'Free Agent',
    retired: 'Aposentado', inactive: 'Inativo',
  };
  return m[s] || s;
}

function formatMatchDate(d: string): string {
  if (!d) return '';
  return new Date(d).toLocaleDateString('pt-BR', { day: '2-digit', month: 'short' });
}

function isWinner(m: any, side: 1 | 2): boolean {
  if (m.status !== 'finished') return false;
  const s1 = m.team1Score ?? 0;
  const s2 = m.team2Score ?? 0;
  return side === 1 ? s1 > s2 : s2 > s1;
}

onServerPrefetch(() => loadTeam());
onMounted(() => { if (!team.value) loadTeam(); });
</script>

<style scoped>
.team-page { max-width: 1200px; margin: 0 auto; padding: 0 1rem 3rem; }

.team-hero {
  position: relative; border-radius: 12px; overflow: hidden; margin-bottom: 1.5rem;
  background: #0a0a0f; border: 1px solid rgba(124,58,237,0.15);
}
.hero-gradient {
  position: absolute; inset: 0;
  background: linear-gradient(135deg, #1a1a2e 0%, #2d1b4e 50%, #1a1a2e 100%);
  opacity: 0.6;
}
.hero-inner {
  position: relative; display: flex; align-items: center; justify-content: space-between;
  padding: 2rem; gap: 1.5rem; flex-wrap: wrap;
}
.hero-left { display: flex; align-items: center; gap: 1.5rem; flex: 1; min-width: 0; }
.team-logo-wrap {
  width: 88px; height: 88px; border-radius: 10px; overflow: hidden; flex-shrink: 0;
  background: rgba(255,255,255,0.08); display: flex; align-items: center; justify-content: center;
  padding: 8px; border: 2px solid rgba(124,58,237,0.2);
}
.team-logo-wrap img { width: 100%; height: 100%; object-fit: contain; }
.logo-initials { font-size: 1.5rem; font-weight: 900; color: #475569; }

.team-info { min-width: 0; }
.name-row { display: flex; align-items: baseline; gap: 0.5rem; flex-wrap: wrap; }
.name-row h1 { font-size: 2rem; font-weight: 900; color: #f1f5f9; margin: 0; }
.acronym { font-size: 1rem; color: #64748b; font-weight: 600; }
.meta-tags { display: flex; gap: 0.5rem; flex-wrap: wrap; margin-top: 0.5rem; }
.tag {
  font-size: 0.72rem; color: #94a3b8; padding: 0.15rem 0.5rem; border-radius: 4px;
  background: rgba(100,116,139,0.1); border: 1px solid rgba(100,116,139,0.12);
  font-weight: 600; letter-spacing: 0.03em;
}
.tag-game { color: #c4b5fd; background: rgba(124,58,237,0.1); border-color: rgba(124,58,237,0.2); }
.tag-rank { color: #fbbf24; background: rgba(251,191,36,0.1); border-color: rgba(251,191,36,0.2); }

.hero-stats { display: flex; gap: 1.25rem; }
.hs-item { display: flex; flex-direction: column; align-items: center; gap: 0.1rem; }
.hs-num { font-size: 1.5rem; font-weight: 800; color: #f1f5f9; }
.hs-lbl { font-size: 0.6rem; color: #64748b; text-transform: uppercase; letter-spacing: 0.05em; font-weight: 700; }
.hs-win { color: #4ade80; }
.hs-mid { color: #fbbf24; }
.hs-loss { color: #f87171; }

.two-col { display: grid; grid-template-columns: 1fr 300px; gap: 1.5rem; }
.col-main { display: flex; flex-direction: column; gap: 1.5rem; }
.col-side { display: flex; flex-direction: column; gap: 1.5rem; }

.card {
  background: #0a0a0f; border: 1px solid rgba(255,255,255,0.06); border-radius: 10px;
  padding: 1.25rem;
}
.card-empty .empty-msg { color: #475569; font-size: 0.85rem; margin: 0; }
.card-title { font-size: 1rem; font-weight: 800; color: #e2e8f0; margin: 0 0 1rem; }
.card-title-sm { font-size: 0.85rem; font-weight: 800; color: #e2e8f0; margin: 0 0 0.75rem; }

.roster-grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(220px, 1fr)); gap: 0.6rem; }
.roster-card {
  display: flex; align-items: center; gap: 0.75rem; padding: 0.6rem 0.75rem;
  border-radius: 8px; background: rgba(255,255,255,0.02); border: 1px solid rgba(255,255,255,0.04);
  text-decoration: none; transition: border-color 0.2s, background 0.2s; position: relative;
}
.roster-card:hover { border-color: rgba(124,58,237,0.25); background: rgba(124,58,237,0.04); }
.rc-avatar {
  width: 40px; height: 40px; border-radius: 50%; overflow: hidden; flex-shrink: 0;
  background: rgba(255,255,255,0.05); display: flex; align-items: center; justify-content: center;
}
.rc-avatar img { width: 100%; height: 100%; object-fit: cover; }
.rc-initials { font-size: 0.75rem; font-weight: 800; color: #475569; }
.rc-silhouette { width: 100%; height: 100%; border-radius: 50%; background: #1a1a2e url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 80 80'%3E%3Ccircle cx='40' cy='28' r='14' fill='%23252545'/%3E%3Cellipse cx='40' cy='68' rx='22' ry='18' fill='%23252545'/%3E%3C/svg%3E") center/cover no-repeat; }
.rc-info { flex: 1; min-width: 0; }
.rc-nick { font-weight: 700; font-size: 0.88rem; color: #e2e8f0; display: block; }
.rc-name { font-size: 0.72rem; color: #64748b; display: block; }
.rc-meta { display: flex; gap: 0.4rem; margin-top: 0.15rem; }
.rc-role { font-size: 0.6rem; color: #94a3b8; background: rgba(100,116,139,0.1); padding: 0 0.3rem; border-radius: 3px; }
.rc-nat { font-size: 0.6rem; color: #64748b; }

.status-dot {
  width: 8px; height: 8px; border-radius: 50%; flex-shrink: 0;
  position: absolute; top: 0.5rem; right: 0.5rem;
}
.dot-active { background: #4ade80; box-shadow: 0 0 4px rgba(74,222,128,0.4); }
.dot-benched { background: #f59e0b; }
.dot-free_agent { background: #38bdf8; }
.dot-retired { background: #64748b; }
.dot-inactive { background: #334155; }

.matches-list { display: flex; flex-direction: column; gap: 0.4rem; }
.match-row {
  display: grid; grid-template-columns: 60px 1fr auto; align-items: center; gap: 0.75rem;
  padding: 0.5rem 0.75rem; border-radius: 8px;
  background: rgba(255,255,255,0.02); border: 1px solid rgba(255,255,255,0.04);
}
.mr-date { font-size: 0.72rem; color: #64748b; font-weight: 600; }
.mr-teams { display: flex; align-items: center; gap: 0.5rem; justify-content: center; }
.mr-team { display: flex; align-items: center; gap: 0.4rem; }
.mr-team-right { flex-direction: row-reverse; }
.mr-team-right .mr-name { text-align: right; }
.mr-name { font-size: 0.82rem; color: #94a3b8; font-weight: 600; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; max-width: 140px; }
.mr-score { font-size: 0.95rem; font-weight: 800; color: #64748b; min-width: 20px; text-align: center; }
.winner .mr-name { color: #e2e8f0; }
.winner .mr-score { color: #4ade80; }
.mr-vs { font-size: 0.6rem; color: #334155; font-weight: 700; text-transform: uppercase; }
.mr-event { font-size: 0.65rem; color: #475569; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; max-width: 180px; }

.info-card dl { margin: 0; }
.info-list { display: flex; flex-direction: column; gap: 0; }
.info-row {
  display: flex; justify-content: space-between; align-items: center;
  padding: 0.5rem 0; border-bottom: 1px solid rgba(255,255,255,0.03);
}
.info-row:last-child { border-bottom: none; }
.info-row dt { font-size: 0.75rem; color: #64748b; font-weight: 600; }
.info-row dd { font-size: 0.8rem; color: #e2e8f0; font-weight: 600; margin: 0; }

.social-links { display: flex; flex-direction: column; gap: 0.35rem; }
.social-link {
  display: flex; align-items: center; gap: 0.5rem; padding: 0.5rem 0.6rem;
  border-radius: 6px; background: rgba(255,255,255,0.02); border: 1px solid rgba(255,255,255,0.04);
  text-decoration: none; color: #94a3b8; font-size: 0.8rem; font-weight: 600;
  transition: all 0.2s;
}
.social-link:hover { background: rgba(255,255,255,0.05); color: #e2e8f0; }
.social-icon { width: 18px; height: 18px; flex-shrink: 0; }
.social-twitter:hover { color: #e2e8f0; }
.social-instagram:hover { color: #e1306c; }
.social-twitch:hover { color: #9146ff; }
.social-youtube:hover { color: #ff0000; }

.ad-slot {
  height: 250px; border-radius: 10px; background: rgba(255,255,255,0.02);
  border: 1px dashed rgba(255,255,255,0.06); display: flex; align-items: center; justify-content: center;
}
.ad-slot span { font-size: 0.7rem; color: #334155; text-transform: uppercase; letter-spacing: 0.05em; }

.loading-state { padding: 2rem 0; }
.skeleton-hero { height: 200px; border-radius: 12px; background: rgba(255,255,255,0.03); animation: pulse 1.5s infinite; margin-bottom: 1.5rem; }
.skeleton-grid { display: grid; grid-template-columns: repeat(3, 1fr); gap: 0.75rem; }
.skeleton-card { height: 60px; border-radius: 8px; background: rgba(255,255,255,0.02); animation: pulse 1.5s infinite; }
@keyframes pulse { 0%, 100% { opacity: 0.4; } 50% { opacity: 0.7; } }

.empty-state { text-align: center; padding: 4rem 1rem; }
.empty-state h2 { color: #e2e8f0; font-size: 1.5rem; margin-bottom: 0.5rem; }
.empty-state p { color: #64748b; }
.back-link { display: inline-block; margin-top: 1rem; color: #87ceeb; text-decoration: none; font-weight: 600; }
.back-link:hover { text-decoration: underline; }

@media (max-width: 900px) {
  .two-col { grid-template-columns: 1fr; }
  .col-side { order: -1; }
}
@media (max-width: 640px) {
  .hero-inner { flex-direction: column; align-items: flex-start; }
  .hero-stats { width: 100%; justify-content: space-around; }
  .name-row h1 { font-size: 1.5rem; }
  .team-logo-wrap { width: 64px; height: 64px; }
  .roster-grid { grid-template-columns: 1fr; }
  .match-row { grid-template-columns: 50px 1fr; }
  .mr-event { display: none; }
}
</style>
