<template>
  <div class="fa-page">
    <!-- Page Header -->
    <div class="page-header">
      <h1 class="page-title">Free Agents e Benched</h1>
      <p class="page-subtitle">Jogadores disponiveis no mercado. Atualizado com base em anuncios oficiais dos times e dos proprios jogadores.</p>
    </div>

    <!-- Filters -->
    <div class="filters-bar">
      <!-- Status Tabs -->
      <div class="filter-group">
        <button v-for="s in statusTabs" :key="s.value" class="status-tab"
          :class="[{ active: activeStatus === s.value }, 'status-' + s.value]"
          @click="activeStatus = s.value; currentPage = 1; loadPlayers()">
          {{ s.label }}
        </button>
      </div>

      <div class="filter-divider"></div>

      <!-- Game Tabs -->
      <div class="filter-group">
        <button v-for="g in gameTabs" :key="g.value" class="game-tab"
          :class="{ active: activeGame === g.value }"
          @click="activeGame = g.value; activeRole = 'all'; currentPage = 1; loadPlayers()">
          {{ g.label }}
        </button>
      </div>

      <div class="filter-divider"></div>

      <!-- Role dropdown (only games with role data) -->
      <div v-if="hasRoles" class="filter-dropdown" @click="showRoleMenu = !showRoleMenu">
        <span class="filter-label">Funcao:</span>
        <span class="filter-value">{{ activeRole === 'all' ? 'Todas' : roleLabel(activeRole) }}</span>
        <svg width="10" height="6" viewBox="0 0 10 6" fill="none"><path d="M1 1l4 4 4-4" stroke="#9ca3af" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"/></svg>
        <div v-if="showRoleMenu" class="dropdown-menu">
          <button v-for="r in roleTabs" :key="r" class="dropdown-item"
            :class="{ active: activeRole === r }" @click.stop="activeRole = r; showRoleMenu = false; currentPage = 1; loadPlayers()">
            {{ r === 'all' ? 'Todas' : roleLabel(r) }}
          </button>
        </div>
      </div>

      <!-- Region dropdown -->
      <div class="filter-dropdown" @click="showRegionMenu = !showRegionMenu">
        <span class="filter-label">Regiao:</span>
        <span class="filter-value">{{ activeRegion || 'Global' }}</span>
        <svg width="10" height="6" viewBox="0 0 10 6" fill="none"><path d="M1 1l4 4 4-4" stroke="#9ca3af" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"/></svg>
        <div v-if="showRegionMenu" class="dropdown-menu">
          <button v-for="r in regionOptions" :key="r.value" class="dropdown-item"
            :class="{ active: activeRegion === r.value }"
            @click.stop="activeRegion = r.value; showRegionMenu = false; currentPage = 1; loadPlayers()">
            {{ r.label }}
          </button>
        </div>
      </div>
    </div>

    <!-- Loading -->
    <div v-if="loading" class="loading-state">
      <div class="skeleton-cards"><div v-for="n in 3" :key="n" class="skeleton-card-big"></div></div>
      <div class="skeleton-table"><div v-for="n in 8" :key="n" class="skeleton-row"></div></div>
    </div>

    <template v-else>
      <!-- Empty -->
      <div v-if="allPlayers.length === 0" class="empty-state">
        <h3>Nenhum jogador encontrado</h3>
        <p>Nao ha jogadores com esse status nesta categoria no momento.</p>
      </div>

      <template v-else>
        <!-- Destaques -->
        <div v-if="featured.length > 0" class="featured-section">
          <h2 class="section-title">Destaques</h2>
          <div class="featured-grid">
            <a v-for="p in featured" :key="p.id" :href="'/jogador/' + p.slug" class="featured-card"
              :class="'border-' + p.status">
              <div class="fc-top">
                <div class="fc-avatar">
                  <img v-if="p.imageUrl" :src="p.imageUrl" :alt="p.nickname" loading="lazy" @error="p.imageUrl = ''" />
                  <span v-else class="fc-initials">{{ getInitials(p.nickname) }}</span>
                </div>
                <div class="fc-info">
                  <span class="fc-nick"><img v-if="p.nationality" :src="`https://flagcdn.com/20x15/${p.nationality.toLowerCase()}.png`" :alt="p.nationality" class="flag-icon" /> {{ p.nickname }}</span>
                  <span class="fc-realname" v-if="p.firstName">{{ p.firstName }} {{ p.lastName }}</span>
                  <span class="status-badge" :class="'badge-' + p.status">{{ statusLabel(p.status) }}</span>
                </div>
              </div>
              <div class="fc-footer">
                <span class="fc-detail" v-if="p.role">{{ displayRole(p.game, p.role) }}</span>
                <span class="fc-detail">{{ gameLabel(p.game) }}</span>
                <span class="fc-detail" v-if="p.currentTeamName">Ex-{{ p.currentTeamName }}</span>
              </div>
            </a>
          </div>
        </div>

        <!-- Lista Completa -->
        <div class="list-section">
          <h2 class="section-title">Lista Completa</h2>
          <div class="table-wrap">
            <table class="fa-table">
              <thead>
                <tr>
                  <th class="col-avatar"></th>
                  <th class="col-player">Jogador</th>
                  <th class="col-game">Jogo</th>
                  <th class="col-role">Funcao</th>
                  <th class="col-team">Ultimo Time</th>
                  <th class="col-status">Status</th>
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
                      <span class="row-nick"><img v-if="p.nationality" :src="`https://flagcdn.com/20x15/${p.nationality.toLowerCase()}.png`" :alt="p.nationality" class="flag-icon" /> {{ p.nickname }}</span>
                    </div>
                  </td>
                  <td class="col-game">
                    <span class="game-badge" :class="'game-' + p.game">{{ gameLabel(p.game) }}</span>
                  </td>
                  <td class="col-role">
                    <span class="role-text">{{ displayRole(p.game, p.role) }}</span>
                  </td>
                  <td class="col-team">
                    <span class="team-text">{{ p.currentTeamName || '--' }}</span>
                  </td>
                  <td class="col-status">
                    <span class="status-badge" :class="'badge-' + p.status">{{ statusLabel(p.status) }}</span>
                  </td>
                </tr>
              </tbody>
            </table>
          </div>
        </div>

        <!-- Movimentacoes Recentes -->
        <div v-if="recentMoves.length > 0" class="timeline-section">
          <h2 class="section-title">Movimentacoes Recentes</h2>
          <div class="timeline">
            <div v-for="(mv, mi) in recentMoves" :key="mi" class="timeline-item" :class="{ last: mi === recentMoves.length - 1 }">
              <div class="timeline-dot" :class="'dot-' + mv.type"></div>
              <div class="timeline-content">
                <span class="timeline-date">{{ mv.date }}</span>
                <span class="timeline-text">
                  <template v-if="mv.action === 'left' && mv.team"><strong>{{ mv.nickname }}</strong> saiu da <strong>{{ mv.team }}</strong> — agora Free Agent</template>
                  <template v-else-if="mv.action === 'left'"><strong>{{ mv.nickname }}</strong> disponivel como Free Agent</template>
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

    <!-- Ad slot -->
    <div class="ad-slot">
      <div class="ad-placeholder">PATROCINIO -- Leaderboard 728x90</div>
    </div>
  </div>
</template>

<script setup lang="ts">
import { ref, computed, onMounted, onServerPrefetch } from 'vue';
import { useHead } from '@unhead/vue';

const isSSR = import.meta.env.SSR;
const apiBase = isSSR ? (import.meta.env.VITE_API_URL || 'http://localhost:5000') : '';

const isSSR_seo = import.meta.env.SSR;
useHead({
  title: 'Free Agents e Benched — ProPlay News',
  meta: [
    { name: 'description', content: 'Lista de jogadores profissionais de esports sem time (free agents), no banco (benched) e aposentados (retired) de CS2, Valorant, LoL e mais.' },
    { property: 'og:type', content: 'website' },
    { property: 'og:title', content: 'Free Agents e Benched — ProPlay News' },
    { property: 'og:description', content: 'Jogadores profissionais sem time, no banco ou aposentados.' },
    { name: 'twitter:card', content: 'summary' },
  ],
  link: [{ rel: 'canonical', href: `${isSSR_seo ? (import.meta.env.VITE_WEBSITE_URL || '') : window.location.origin}/free-agents` }]
});

const statusTabs = [
  { label: 'Todos', value: 'all' },
  { label: 'Free Agent', value: 'free_agent' },
  { label: 'Benched', value: 'benched' },
  { label: 'Retired', value: 'retired' },
];

const gameTabs = [
  { label: 'CS2', value: 'csgo' },
  { label: 'VAL', value: 'valorant' },
  { label: 'LoL', value: 'lol' },
  { label: 'Dota 2', value: 'dota2' },
  { label: 'R6', value: 'r6siege' },
];

const regionOptions = [
  { label: 'Global', value: '' },
  { label: 'Americas', value: 'americas' },
  { label: 'Europe', value: 'europe' },
  { label: 'Asia', value: 'asia' },
];

const activeStatus = ref('all');
const activeGame = ref('csgo');
const activeRole = ref('all');
const activeRegion = ref('');
const allPlayers = ref<any[]>([]);
const loading = ref(true);
const currentPage = ref(1);
const perPage = 25;
const showRoleMenu = ref(false);
const showRegionMenu = ref(false);

const hasRoles = computed(() => ['lol', 'dota2', 'csgo', 'valorant', 'r6siege'].includes(activeGame.value));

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

const featured = computed(() => allPlayers.value.slice(0, 3));

const paginatedPlayers = computed(() => {
  const start = (currentPage.value - 1) * perPage;
  return allPlayers.value.slice(start, start + perPage);
});

const recentMoves = computed(() => {
  return allPlayers.value.slice(0, 6).map(p => {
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

async function loadPlayers() {
  loading.value = true;
  try {
    const params = new URLSearchParams();
    params.set('game', activeGame.value);
    if (activeRole.value !== 'all') params.set('role', activeRole.value);
    if (activeRegion.value) params.set('region', activeRegion.value);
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

      allPlayers.value = [...data1, ...data2, ...data3];
    } else {
      params.set('status', activeStatus.value);
      const url = isSSR ? `${apiBase}/esports/players?${params}` : `/api/esports/players?${params}`;
      const res = await fetch(url);
      const json = await res.json();
      allPlayers.value = (json.result || json).data || [];
    }
  } catch {
    allPlayers.value = [];
  } finally {
    loading.value = false;
  }
}

function goToPlayer(slug: string) {
  if (!isSSR) window.location.href = '/jogador/' + slug;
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

function displayRole(game: string, role: string): string {
  if (!role) return '--';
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
    awper: 'AWPer', rifler: 'Rifler', entry: 'Entry Fragger',
    igl: 'IGL', lurker: 'Lurker',
    duelist: 'Duelista', controller: 'Controlador',
    sentinel: 'Sentinela', initiator: 'Iniciador',
    flex: 'Flex', anchor: 'Anchor',
  };
  return map[role] || role.charAt(0).toUpperCase() + role.slice(1);
}

function statusLabel(status: string): string {
  const map: Record<string, string> = {
    free_agent: 'FREE AGENT', benched: 'BENCHED', retired: 'RETIRED',
  };
  return map[status] || status.toUpperCase();
}

if (!isSSR) {
  document.addEventListener('click', (e: Event) => {
    const target = e.target as HTMLElement;
    if (!target.closest('.filter-dropdown')) {
      showRoleMenu.value = false;
      showRegionMenu.value = false;
    }
  });
}

onServerPrefetch(() => loadPlayers());
onMounted(() => { if (allPlayers.value.length === 0) loadPlayers(); });
</script>

<style scoped>
.fa-page { max-width: 1200px; margin: 0 auto; padding: 0 1rem 3rem; }

.page-header { margin-bottom: 1.25rem; }
.page-title { margin: 0 0 0.35rem; font-size: 1.5rem; font-weight: 800; color: #fff; }
.page-subtitle { margin: 0; font-size: 0.8rem; color: #9ca3af; max-width: 600px; }

/* Filters */
.filters-bar {
  display: flex; gap: 0.625rem; margin-bottom: 1.25rem; flex-wrap: wrap; align-items: center;
}
.filter-group { display: flex; gap: 0.25rem; }

.status-tab {
  padding: 0.375rem 0.875rem; font-size: 0.75rem; font-weight: 600;
  background: rgba(124,58,237,0.08); color: #87ceeb; border-radius: 4px;
  border: none; cursor: pointer; transition: all 0.15s;
}
.status-tab:hover { color: #fff; }
.status-tab.active { background: #ffcc00; color: #333; font-weight: 700; }
.status-tab.active.status-benched { background: #F59E0B; color: #333; }
.status-tab.active.status-retired { background: #87ceeb; color: #333; }

.game-tab {
  padding: 0.375rem 0.875rem; font-size: 0.75rem; font-weight: 600;
  background: rgba(124,58,237,0.12); color: #87ceeb; border-radius: 4px;
  border: 1px solid rgba(124,58,237,0.2); cursor: pointer; transition: all 0.15s;
}
.game-tab:hover { color: #fff; }
.game-tab.active { color: #fff; border-color: rgba(124,58,237,0.5); background: rgba(124,58,237,0.2); }

.filter-divider { width: 1px; height: 24px; background: rgba(124,58,237,0.15); }

.filter-dropdown {
  position: relative; display: flex; align-items: center; gap: 0.375rem;
  padding: 0.375rem 0.75rem; background: rgba(124,58,237,0.12); border-radius: 4px;
  border: 1px solid rgba(124,58,237,0.2); cursor: pointer; user-select: none;
}
.filter-label { font-size: 0.6875rem; color: #9ca3af; }
.filter-value { font-size: 0.6875rem; font-weight: 600; color: #fff; }
.dropdown-menu {
  position: absolute; top: 100%; left: 0; margin-top: 4px; z-index: 20;
  background: #1a1a2e; border: 1px solid rgba(124,58,237,0.3); border-radius: 6px;
  padding: 0.25rem 0; min-width: 140px; box-shadow: 0 8px 24px rgba(0,0,0,0.5);
}
.dropdown-item {
  display: block; width: 100%; text-align: left; padding: 0.4rem 0.75rem;
  font-size: 0.75rem; color: #9ca3af; background: none; border: none; cursor: pointer;
  text-transform: capitalize;
}
.dropdown-item:hover { background: rgba(124,58,237,0.12); color: #fff; }
.dropdown-item.active { color: #ffcc00; font-weight: 700; }

/* Section title */
.section-title { font-size: 0.875rem; font-weight: 700; color: #fff; margin: 0 0 0.75rem; }

/* Featured */
.featured-section { margin-bottom: 1.5rem; }
.featured-grid { display: grid; grid-template-columns: repeat(3, 1fr); gap: 0.75rem; }
.featured-card {
  display: block; text-decoration: none;
  background: rgba(124,58,237,0.12); border-radius: 6px; padding: 1.25rem;
  transition: all 0.15s; border-top: 3px solid #ffcc00;
}
.featured-card.border-benched { border-top-color: #F59E0B; }
.featured-card.border-retired { border-top-color: #9ca3af; }
.featured-card:hover { background: rgba(124,58,237,0.18); }

.fc-top { display: flex; gap: 1rem; margin-bottom: 0.75rem; }
.fc-avatar {
  width: 72px; height: 72px; border-radius: 6px; background: rgba(124,58,237,0.08);
  flex-shrink: 0; overflow: hidden; display: flex; align-items: center; justify-content: center;
}
.fc-avatar img { width: 100%; height: 100%; object-fit: cover; }
.fc-initials { font-size: 1rem; font-weight: 800; color: #9ca3af; }
.fc-info { display: flex; flex-direction: column; gap: 0.125rem; }
.fc-nick { font-size: 1.125rem; font-weight: 800; color: #fff; display: flex; align-items: center; gap: 0.375rem; }
.flag-icon { width: 20px; height: 15px; border-radius: 2px; object-fit: cover; flex-shrink: 0; }
.fc-realname { font-size: 0.75rem; color: #9ca3af; }

.status-badge {
  display: inline-block; padding: 0.1875rem 0.5rem; font-size: 0.625rem;
  font-weight: 700; border-radius: 3px; width: fit-content; margin-top: 0.25rem;
}
.badge-free_agent { background: rgba(255,204,0,0.15); color: #ffcc00; }
.badge-benched { background: rgba(245,158,11,0.15); color: #F59E0B; }
.badge-retired { background: rgba(148,163,184,0.15); color: #9ca3af; }

.fc-footer { display: flex; gap: 0.5rem; flex-wrap: wrap; margin-top: 0.5rem; }
.fc-detail {
  font-size: 0.6875rem; color: #9ca3af; text-transform: capitalize;
  padding: 0.125rem 0.5rem; background: rgba(124,58,237,0.08); border-radius: 3px;
}

/* Table */
.list-section { margin-bottom: 1.5rem; }
.table-wrap { background: rgba(124,58,237,0.12); border-radius: 6px; overflow: hidden; }
.fa-table { width: 100%; border-collapse: collapse; }
.fa-table thead tr { border-bottom: 2px solid rgba(124,58,237,0.25); }
.fa-table th {
  padding: 0.625rem 1rem; text-align: left; font-size: 0.625rem;
  font-weight: 700; text-transform: uppercase; color: #9ca3af;
}
.fa-table th.col-status { text-align: center; }

.fa-row {
  border-bottom: 1px solid rgba(124,58,237,0.2); cursor: pointer; transition: background 0.15s;
}
.fa-row:hover { background: rgba(124,58,237,0.08); }
.fa-row:last-child { border-bottom: none; }
.fa-table td { padding: 0.625rem 1rem; vertical-align: middle; }

.col-avatar { width: 50px; }
.row-avatar {
  width: 36px; height: 36px; border-radius: 50%;
  background: rgba(124,58,237,0.08); overflow: hidden;
  display: flex; align-items: center; justify-content: center;
}
.row-avatar img { width: 100%; height: 100%; object-fit: cover; }
.row-initials { font-size: 0.6875rem; font-weight: 800; color: #9ca3af; }

.row-player-info { display: flex; flex-direction: column; }
.row-nick { font-size: 0.8125rem; font-weight: 700; color: #fff; display: flex; align-items: center; gap: 0.375rem; }

.game-badge { font-size: 0.6875rem; color: #87ceeb; }
.game-csgo { color: #87ceeb; }
.game-valorant { color: #FF4654; }
.game-lol { color: #C084FC; }
.game-r6siege { color: #87ceeb; }
.game-dota2 { color: #87ceeb; }

.role-text { font-size: 0.6875rem; color: #87ceeb; text-transform: capitalize; }
.team-text { font-size: 0.6875rem; color: #87ceeb; }
.col-status { text-align: center; }

/* Timeline */
.timeline-section { margin-bottom: 1.5rem; }
.timeline { display: flex; flex-direction: column; padding-left: 1rem; border-left: 2px solid rgba(124,58,237,0.25); }
.timeline-item { position: relative; padding: 0 0 1.5rem 1.5rem; }
.timeline-item.last { padding-bottom: 0; }
.timeline-dot {
  position: absolute; left: -7px; top: 4px; width: 12px; height: 12px; border-radius: 50%;
}
.dot-free { background: #ffcc00; }
.dot-benched { background: #F59E0B; }
.dot-signed { background: #3B82F6; }
.timeline-date { display: block; font-size: 0.625rem; color: #9ca3af; margin-bottom: 0.25rem; }
.timeline-text { font-size: 0.8125rem; color: #fff; }

/* Ad slot */
.ad-slot { display: flex; align-items: center; justify-content: center; padding: 1.25rem 0; }
.ad-placeholder {
  width: 728px; max-width: 100%; height: 90px; border: 1px dashed rgba(124,58,237,0.3);
  border-radius: 4px; display: flex; align-items: center; justify-content: center;
  color: #9ca3af; font-size: 0.6875rem; font-weight: 500;
}

/* Loading */
.loading-state { }
.skeleton-cards { display: grid; grid-template-columns: repeat(3, 1fr); gap: 0.75rem; margin-bottom: 1.5rem; }
.skeleton-card-big { height: 220px; border-radius: 6px; background: rgba(124,58,237,0.08); animation: pulse 1.5s infinite; }
.skeleton-table { display: flex; flex-direction: column; gap: 0.25rem; }
.skeleton-row { height: 52px; border-radius: 4px; background: rgba(124,58,237,0.08); animation: pulse 1.5s infinite; }
@keyframes pulse { 0%, 100% { opacity: 0.4; } 50% { opacity: 0.8; } }

.empty-state { text-align: center; padding: 4rem 1rem; }
.empty-state h3 { color: #fff; font-size: 1rem; }
.empty-state p { color: #9ca3af; font-size: 0.8125rem; }

@media (max-width: 900px) {
  .featured-grid { grid-template-columns: 1fr; }
  .col-role { display: none; }
  .fa-table th.col-role { display: none; }
}
@media (max-width: 640px) {
  .page-title { font-size: 1.25rem; }
  .skeleton-cards { grid-template-columns: 1fr; }
  .col-game { display: none; }
  .fa-table th.col-game { display: none; }
}
</style>
