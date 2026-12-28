<template>
  <div class="matches-page">
    <!-- Hero Header -->
    <div class="hero-header">
      <div class="hero-badge">CENTRAL DE COMPETICOES</div>
      <h1 class="hero-title">Partidas</h1>
      <p class="hero-subtitle">Acompanhe o calendario completo das principais competicoes de CS2, Valorant, LoL e muito mais.</p>
    </div>

    <!-- View Tabs + Filters -->
    <div class="controls-bar">
      <div class="view-tabs">
        <button class="view-tab" :class="{ active: viewMode === 'month' }" @click="viewMode = 'month'">
          <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect x="3" y="4" width="18" height="18" rx="2"/><path d="M16 2v4M8 2v4M3 10h18"/></svg>
          Mes
        </button>
        <button class="view-tab" :class="{ active: viewMode === 'week' }" @click="viewMode = 'week'">
          <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect x="3" y="4" width="18" height="18" rx="2"/><path d="M3 10h18M10 4v18"/></svg>
          Semana
        </button>
        <button class="view-tab" :class="{ active: viewMode === 'list' }" @click="viewMode = 'list'">
          <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M8 6h13M8 12h13M8 18h13M3 6h.01M3 12h.01M3 18h.01"/></svg>
          Lista
        </button>
      </div>

      <div class="filters-group">
        <select v-model="activeGame" class="filter-select" @change="loadAll()">
          <option v-for="g in gameTabs" :key="g.value" :value="g.value">{{ g.label }}</option>
        </select>
        <label class="live-toggle">
          <input type="checkbox" v-model="onlyLive" @change="loadAll()" />
          <span class="toggle-dot"></span>
          Somente ao vivo
        </label>
      </div>

      <div class="nav-controls" v-if="viewMode !== 'list'">
        <button class="today-btn" @click="goToday()">Hoje</button>
        <div class="month-nav">
          <button class="nav-arrow" @click="navPrev()">
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M15 18l-6-6 6-6"/></svg>
          </button>
          <button class="nav-arrow" @click="navNext()">
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M9 18l6-6-6-6"/></svg>
          </button>
        </div>
      </div>
    </div>

    <!-- Loading -->
    <div v-if="loading" class="loading-state">
      <div class="skeleton-row" v-for="n in 6" :key="n"></div>
    </div>

    <div v-else class="main-layout">
      <!-- Calendar / List -->
      <div class="content-area">
        <!-- MONTH VIEW -->
        <div v-if="viewMode === 'month'" class="calendar-view">
          <div class="calendar-header">
            <span class="month-label">{{ currentMonthLabel }}</span>
          </div>
          <div class="cal-grid">
            <div class="cal-day-name" v-for="d in weekDays" :key="d">{{ d }}</div>
            <div v-for="(cell, i) in calendarCells" :key="i"
              class="cal-cell" :class="{ 'other-month': !cell.currentMonth, 'is-today': cell.isToday, 'has-matches': cell.matches.length > 0 }"
              @click="cell.matches.length && selectDay(cell.date)">
              <span class="cal-date">{{ cell.day }}</span>
              <div class="cal-badges" v-if="cell.matches.length > 0">
                <template v-for="(count, game) in cell.gameCounts" :key="game">
                  <span class="cal-badge" :class="'badge-' + game">
                    <span class="gi" v-html="gameIconSvg(game as string)"></span>
                    {{ count }}
                  </span>
                </template>
                <span v-if="cell.liveCount > 0" class="cal-badge badge-live">
                  <span class="live-dot-sm"></span> AO VIVO {{ cell.liveCount }}
                </span>
              </div>
            </div>
          </div>
        </div>

        <!-- WEEK VIEW -->
        <div v-if="viewMode === 'week'" class="week-view">
          <div class="calendar-header">
            <span class="month-label">{{ weekLabel }}</span>
          </div>
          <div class="week-grid">
            <div v-for="day in weekDayCells" :key="day.dateStr" class="week-col"
              :class="{ 'is-today': day.isToday }">
              <div class="week-col-header">
                <span class="week-day-name">{{ day.dayName }}</span>
                <span class="week-day-num">{{ day.dayNum }}</span>
              </div>
              <div class="week-matches">
                <div v-if="day.matches.length === 0" class="week-empty">--</div>
                <a v-for="m in day.matches" :key="m.id" :href="`/partida/${m.id}`" class="week-match-card" :class="{ 'wm-live': m.status === 'running' }">
                  <div class="wm-header">
                    <span class="game-badge-mini" :class="'badge-' + m.game">{{ gameLabel(m.game) }}</span>
                    <span class="wm-time" v-if="m.status === 'running'">
                      <span class="live-dot-sm"></span> AO VIVO
                    </span>
                    <span class="wm-time" v-else>{{ formatTime(m.scheduledAt) }}</span>
                  </div>
                  <div class="wm-teams">
                    <div class="wm-team">
                      <img v-if="m.team1Logo" :src="m.team1Logo" class="wm-logo" loading="lazy" @error="m.team1Logo = ''" />
                      <span class="wm-name" :class="{ 'wm-winner': isWinner(m, 1) }">{{ m.team1Name || 'TBD' }}</span>
                      <span class="wm-score" v-if="m.status !== 'not_started'">{{ m.team1Score }}</span>
                    </div>
                    <div class="wm-team">
                      <img v-if="m.team2Logo" :src="m.team2Logo" class="wm-logo" loading="lazy" @error="m.team2Logo = ''" />
                      <span class="wm-name" :class="{ 'wm-winner': isWinner(m, 2) }">{{ m.team2Name || 'TBD' }}</span>
                      <span class="wm-score" v-if="m.status !== 'not_started'">{{ m.team2Score }}</span>
                    </div>
                  </div>
                </a>
              </div>
            </div>
          </div>
        </div>

        <!-- LIST VIEW -->
        <div v-if="viewMode === 'list'" class="list-view">
          <template v-for="(group, dateKey) in groupedAll" :key="dateKey">
            <div class="date-separator">
              <span class="date-line"></span>
              <span class="date-label">{{ dateKey }}</span>
              <span class="date-line"></span>
            </div>
            <a v-for="m in group" :key="m.id" :href="`/partida/${m.id}`" class="list-match" :class="{ 'lm-live': m.status === 'running' }">
              <div class="lm-left">
                <span class="game-badge-mini" :class="'badge-' + m.game">{{ gameLabel(m.game) }}</span>
                <span class="lm-bo" v-if="m.numberOfGames">Bo{{ m.numberOfGames }}</span>
                <span class="lm-time" v-if="m.status === 'running'">
                  <span class="live-dot-sm"></span> AO VIVO
                </span>
                <span class="lm-time" v-else>{{ formatTime(m.scheduledAt || m.startedAt) }}</span>
              </div>
              <div class="lm-teams">
                <div class="lm-team">
                  <img v-if="m.team1Logo" :src="m.team1Logo" class="lm-logo" loading="lazy" @error="m.team1Logo = ''" />
                  <span class="lm-name" :class="{ 'lm-winner': isWinner(m, 1), 'lm-loser': isLoser(m, 1) }">{{ m.team1Name || 'TBD' }}</span>
                </div>
                <div class="lm-score-wrap">
                  <span class="lm-score" :class="{ 'sc-win': m.team1Score > m.team2Score }">{{ m.team1Score ?? '-' }}</span>
                  <span class="lm-score-sep">:</span>
                  <span class="lm-score" :class="{ 'sc-win': m.team2Score > m.team1Score }">{{ m.team2Score ?? '-' }}</span>
                </div>
                <div class="lm-team lm-team-right">
                  <span class="lm-name" :class="{ 'lm-winner': isWinner(m, 2), 'lm-loser': isLoser(m, 2) }">{{ m.team2Name || 'TBD' }}</span>
                  <img v-if="m.team2Logo" :src="m.team2Logo" class="lm-logo" loading="lazy" @error="m.team2Logo = ''" />
                </div>
              </div>
              <div class="lm-tournament">{{ m.tournamentName || m.serieName || '' }}</div>
            </a>
          </template>
          <div v-if="allMatches.length === 0" class="empty-state">
            <h3>Nenhuma partida encontrada</h3>
            <p>Aguarde a sincronizacao ou altere os filtros.</p>
          </div>
        </div>
      </div>

      <!-- Sidebar -->
      <aside class="sidebar">
        <!-- Live Now -->
        <div class="sidebar-section" v-if="liveMatches.length > 0">
          <div class="sidebar-header">
            <span class="live-dot-sm"></span>
            <span class="sidebar-title live-title">AO VIVO AGORA</span>
            <a href="/partidas?view=list&live=1" class="sidebar-link">Ver todas</a>
          </div>
          <a v-for="m in liveMatches.slice(0, 3)" :key="m.id" :href="`/partida/${m.id}`" class="sidebar-match sidebar-match-live">
            <div class="sm-header">
              <span class="game-badge-mini" :class="'badge-' + m.game">{{ gameLabel(m.game) }}</span>
              <span class="sm-bo" v-if="m.numberOfGames">Bo{{ m.numberOfGames }}</span>
              <span class="sm-live-timer"><span class="live-dot-sm"></span></span>
            </div>
            <div class="sm-row">
              <img v-if="m.team1Logo" :src="m.team1Logo" class="sm-logo" loading="lazy" @error="m.team1Logo = ''" />
              <span class="sm-name">{{ m.team1Name || 'TBD' }}</span>
              <span class="sm-score" :class="{ 'sc-lead': m.team1Score > m.team2Score }">{{ m.team1Score }}</span>
            </div>
            <div class="sm-row">
              <img v-if="m.team2Logo" :src="m.team2Logo" class="sm-logo" loading="lazy" @error="m.team2Logo = ''" />
              <span class="sm-name">{{ m.team2Name || 'TBD' }}</span>
              <span class="sm-score" :class="{ 'sc-lead': m.team2Score > m.team1Score }">{{ m.team2Score }}</span>
            </div>
          </a>
        </div>

        <!-- Upcoming -->
        <div class="sidebar-section">
          <div class="sidebar-header">
            <span class="sidebar-title">PROXIMAS PARTIDAS</span>
            <a href="/partidas?view=list" class="sidebar-link">Ver todas</a>
          </div>
          <a v-for="m in upcomingSidebar" :key="m.id" :href="`/partida/${m.id}`" class="sidebar-match">
            <div class="sm-header">
              <span class="game-badge-mini" :class="'badge-' + m.game">{{ gameLabel(m.game) }}</span>
              <span class="sm-bo" v-if="m.numberOfGames">Bo{{ m.numberOfGames }}</span>
              <span class="sm-time">{{ formatTime(m.scheduledAt) }}</span>
            </div>
            <div class="sm-row">
              <img v-if="m.team1Logo" :src="m.team1Logo" class="sm-logo" loading="lazy" @error="m.team1Logo = ''" />
              <span class="sm-name">{{ m.team1Name || 'TBD' }}</span>
              <span class="sm-score-dash">-</span>
            </div>
            <div class="sm-row">
              <img v-if="m.team2Logo" :src="m.team2Logo" class="sm-logo" loading="lazy" @error="m.team2Logo = ''" />
              <span class="sm-name">{{ m.team2Name || 'TBD' }}</span>
              <span class="sm-score-dash">-</span>
            </div>
          </a>
          <div v-if="upcomingSidebar.length === 0" class="sidebar-empty">Nenhuma partida agendada</div>
        </div>
      </aside>
    </div>

    <!-- Day Detail Panel -->
    <div v-if="selectedDay && selectedDayMatches.length > 0" class="day-detail-panel">
      <div class="day-detail-header">
        <span class="day-detail-title">{{ formatSelectedDay }}</span>
        <span class="day-detail-count">{{ selectedDayMatches.length }} partida{{ selectedDayMatches.length > 1 ? 's' : '' }}</span>
        <button class="day-detail-close" @click="selectedDay = null">
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M18 6L6 18M6 6l12 12"/></svg>
        </button>
      </div>
      <div class="day-detail-list">
        <div v-for="m in selectedDayMatches" :key="m.id" class="day-match" :class="{ 'dm-live': m.status === 'running' }">
          <div class="dm-meta">
            <span class="game-badge-mini" :class="'badge-' + m.game">{{ gameLabel(m.game) }}</span>
            <span class="dm-bo" v-if="m.numberOfGames">Bo{{ m.numberOfGames }}</span>
            <span class="dm-tournament" v-if="m.tournamentName || m.serieName">{{ m.tournamentName || m.serieName }}</span>
            <span class="dm-time" v-if="m.status === 'running'">
              <span class="live-dot-sm"></span> AO VIVO
            </span>
            <span class="dm-time" v-else>{{ formatTime(m.scheduledAt || m.startedAt) }}</span>
          </div>
          <div class="dm-teams">
            <div class="dm-team">
              <img v-if="m.team1Logo" :src="m.team1Logo" class="dm-logo" loading="lazy" @error="m.team1Logo = ''" />
              <span class="dm-name" :class="{ 'dm-winner': isWinner(m, 1), 'dm-loser': isLoser(m, 1) }">{{ m.team1Name || 'TBD' }}</span>
            </div>
            <div class="dm-score-wrap">
              <span class="dm-score" :class="{ 'sc-win': m.team1Score > m.team2Score }">{{ m.team1Score ?? '-' }}</span>
              <span class="dm-score-sep">:</span>
              <span class="dm-score" :class="{ 'sc-win': m.team2Score > m.team1Score }">{{ m.team2Score ?? '-' }}</span>
            </div>
            <div class="dm-team dm-team-right">
              <span class="dm-name" :class="{ 'dm-winner': isWinner(m, 2), 'dm-loser': isLoser(m, 2) }">{{ m.team2Name || 'TBD' }}</span>
              <img v-if="m.team2Logo" :src="m.team2Logo" class="dm-logo" loading="lazy" @error="m.team2Logo = ''" />
            </div>
          </div>
        </div>
      </div>
    </div>

    <!-- Game Legend -->
    <div class="game-legend">
      <span v-for="g in gameTabs.filter(x => x.value !== 'all')" :key="g.value" class="legend-item">
        <span class="legend-dot" :class="'badge-' + g.value" v-html="gameIconSvg(g.value)"></span>
        {{ g.label }}
      </span>
      <span class="legend-tz">Horarios exibidos no fuso de Brasilia (BRT)</span>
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
  { label: 'Todos os Jogos', value: 'all' },
  { label: 'CS2', value: 'csgo' },
  { label: 'Valorant', value: 'valorant' },
  { label: 'LoL', value: 'lol' },
  { label: 'R6', value: 'r6siege' },
  { label: 'Dota 2', value: 'dota2' },
];

const weekDays = ['SEG', 'TER', 'QUA', 'QUI', 'SEX', 'SAB', 'DOM'];

const viewMode = ref('month');
const activeGame = ref('all');
const onlyLive = ref(false);
const loading = ref(true);
const upcoming = ref<any[]>([]);
const results = ref<any[]>([]);
const currentDate = ref(new Date());
const selectedDay = ref<string | null>(null);

const allMatches = computed(() => {
  const all = [...upcoming.value, ...results.value];
  all.sort((a, b) => new Date(a.scheduledAt || a.startedAt || a.createdAt).getTime() - new Date(b.scheduledAt || b.startedAt || b.createdAt).getTime());
  return all;
});

const liveMatches = computed(() => allMatches.value.filter(m => m.status === 'running'));

const upcomingSidebar = computed(() =>
  upcoming.value.filter(m => m.status !== 'running').slice(0, 5)
);

const currentMonthLabel = computed(() => {
  const d = currentDate.value;
  const months = ['Janeiro', 'Fevereiro', 'Marco', 'Abril', 'Maio', 'Junho', 'Julho', 'Agosto', 'Setembro', 'Outubro', 'Novembro', 'Dezembro'];
  return `${months[d.getMonth()]} ${d.getFullYear()}`;
});

const weekLabel = computed(() => {
  const start = getWeekStart(currentDate.value);
  const end = new Date(start);
  end.setDate(end.getDate() + 6);
  const fmt = (d: Date) => `${d.getDate()}/${d.getMonth() + 1}`;
  return `${fmt(start)} — ${fmt(end)}`;
});

const calendarCells = computed(() => {
  const year = currentDate.value.getFullYear();
  const month = currentDate.value.getMonth();
  const firstDay = new Date(year, month, 1);
  const lastDay = new Date(year, month + 1, 0);
  let startOffset = firstDay.getDay() - 1;
  if (startOffset < 0) startOffset = 6;

  const cells: any[] = [];
  const today = new Date();
  const todayStr = dateStr(today);

  const startDate = new Date(firstDay);
  startDate.setDate(startDate.getDate() - startOffset);

  const totalCells = Math.ceil((startOffset + lastDay.getDate()) / 7) * 7;
  for (let i = 0; i < totalCells; i++) {
    const d = new Date(startDate);
    d.setDate(d.getDate() + i);
    const ds = dateStr(d);
    const dayMatches = matchesByDate.value[ds] || [];
    const gameCounts: Record<string, number> = {};
    let liveCount = 0;
    for (const m of dayMatches) {
      gameCounts[m.game] = (gameCounts[m.game] || 0) + 1;
      if (m.status === 'running') liveCount++;
    }
    cells.push({
      date: ds,
      day: d.getDate(),
      currentMonth: d.getMonth() === month,
      isToday: ds === todayStr,
      matches: dayMatches,
      gameCounts,
      liveCount,
    });
  }
  return cells;
});

const weekDayCells = computed(() => {
  const start = getWeekStart(currentDate.value);
  const today = new Date();
  const todayStr = dateStr(today);
  const days: any[] = [];
  const dayNames = ['Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sab', 'Dom'];
  for (let i = 0; i < 7; i++) {
    const d = new Date(start);
    d.setDate(d.getDate() + i);
    const ds = dateStr(d);
    days.push({
      dateStr: ds,
      dayName: dayNames[i],
      dayNum: d.getDate(),
      isToday: ds === todayStr,
      matches: matchesByDate.value[ds] || [],
    });
  }
  return days;
});

const matchesByDate = computed(() => {
  const map: Record<string, any[]> = {};
  for (const m of allMatches.value) {
    const ds = dateStr(new Date(m.scheduledAt || m.startedAt || m.createdAt));
    if (!map[ds]) map[ds] = [];
    map[ds].push(m);
  }
  return map;
});

const groupedAll = computed(() => {
  const groups: Record<string, any[]> = {};
  for (const m of allMatches.value) {
    const ds = formatGroupDate(m.scheduledAt || m.startedAt || m.createdAt);
    if (!groups[ds]) groups[ds] = [];
    groups[ds].push(m);
  }
  return groups;
});

async function loadAll() {
  loading.value = true;
  try {
    const gameParam = activeGame.value !== 'all' ? `&game=${activeGame.value}` : '';
    const [upRes, resRes] = await Promise.all([
      fetch(isSSR
        ? `${apiBase}/esports/matches/upcoming?limit=50${gameParam}`
        : `/api/esports/matches/upcoming?limit=50${gameParam}`),
      fetch(isSSR
        ? `${apiBase}/esports/matches/results?limit=50${gameParam}`
        : `/api/esports/matches/results?limit=50${gameParam}`),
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

function getWeekStart(d: Date): Date {
  const result = new Date(d);
  const day = result.getDay();
  const diff = day === 0 ? -6 : 1 - day;
  result.setDate(result.getDate() + diff);
  return result;
}

function dateStr(d: Date): string {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

function goToday() {
  currentDate.value = new Date();
}

function navPrev() {
  const d = new Date(currentDate.value);
  if (viewMode.value === 'month') d.setMonth(d.getMonth() - 1);
  else d.setDate(d.getDate() - 7);
  currentDate.value = d;
}

function navNext() {
  const d = new Date(currentDate.value);
  if (viewMode.value === 'month') d.setMonth(d.getMonth() + 1);
  else d.setDate(d.getDate() + 7);
  currentDate.value = d;
}

function selectDay(ds: string) {
  selectedDay.value = ds;
}

function isWinner(m: any, team: number): boolean {
  if (m.status !== 'finished') return false;
  return team === 1 ? m.team1Score > m.team2Score : m.team2Score > m.team1Score;
}

function isLoser(m: any, team: number): boolean {
  if (m.status !== 'finished') return false;
  return team === 1 ? m.team1Score < m.team2Score : m.team2Score < m.team1Score;
}

function gameLabel(game: string): string {
  const map: Record<string, string> = { csgo: 'CS2', valorant: 'VAL', lol: 'LOL', dota2: 'DOTA', r6siege: 'R6' };
  return map[game] || game || '';
}

function gameIconSvg(game: string): string {
  const s = 12;
  const icons: Record<string, string> = {
    csgo: `<svg width="${s}" height="${s}" viewBox="0 0 24 24" fill="none"><circle cx="12" cy="12" r="9" stroke="currentColor" stroke-width="2"/><line x1="12" y1="3" x2="12" y2="21" stroke="currentColor" stroke-width="1.5"/><line x1="3" y1="12" x2="21" y2="12" stroke="currentColor" stroke-width="1.5"/><circle cx="12" cy="12" r="3" stroke="currentColor" stroke-width="1.5"/></svg>`,
    valorant: `<svg width="${s}" height="${s}" viewBox="0 0 24 24" fill="none"><path d="M2 17L10 5v7h4L6 24v-7H2z" fill="currentColor"/><path d="M14 5l8 12h-4v7l-8-12h4V5z" fill="currentColor" opacity="0.5"/></svg>`,
    lol: `<svg width="${s}" height="${s}" viewBox="0 0 24 24" fill="none"><path d="M12 2l3 7h7l-5.5 4.5 2 7L12 16l-6.5 4.5 2-7L2 9h7z" fill="currentColor"/></svg>`,
    dota2: `<svg width="${s}" height="${s}" viewBox="0 0 24 24" fill="none"><path d="M12 2L4 8v8l8 6 8-6V8z" stroke="currentColor" stroke-width="2" stroke-linejoin="round"/><path d="M12 6l-5 4v5l5 3.5 5-3.5v-5z" fill="currentColor" opacity="0.4"/></svg>`,
    r6siege: `<svg width="${s}" height="${s}" viewBox="0 0 24 24" fill="none"><path d="M12 2L3 7v10l9 5 9-5V7z" stroke="currentColor" stroke-width="2" stroke-linejoin="round"/><text x="12" y="16" text-anchor="middle" fill="currentColor" font-size="10" font-weight="bold">6</text></svg>`,
  };
  return icons[game] || '';
}

const selectedDayMatches = computed(() => {
  if (!selectedDay.value) return [];
  return matchesByDate.value[selectedDay.value] || [];
});

const formatSelectedDay = computed(() => {
  if (!selectedDay.value) return '';
  const [y, m, d] = selectedDay.value.split('-').map(Number);
  const date = new Date(y, m - 1, d);
  return date.toLocaleDateString('pt-BR', { weekday: 'long', day: '2-digit', month: 'long', year: 'numeric' });
});

function formatTime(d: string): string {
  if (!d) return '';
  return new Date(d).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' });
}

function formatGroupDate(d: string): string {
  if (!d) return 'Sem data';
  const date = new Date(d);
  const today = new Date();
  const yesterday = new Date(today); yesterday.setDate(yesterday.getDate() - 1);
  const tomorrow = new Date(today); tomorrow.setDate(tomorrow.getDate() + 1);
  if (date.toDateString() === today.toDateString()) return 'Hoje';
  if (date.toDateString() === yesterday.toDateString()) return 'Ontem';
  if (date.toDateString() === tomorrow.toDateString()) return 'Amanha';
  return date.toLocaleDateString('pt-BR', { weekday: 'long', day: '2-digit', month: 'long' });
}

onServerPrefetch(() => loadAll());
onMounted(() => { if (upcoming.value.length === 0 && results.value.length === 0) loadAll(); });
</script>

<style scoped>
.matches-page { max-width: 1920px; margin: 0 auto; padding: 0 2.5rem 3rem; }

/* Hero */
.hero-header { margin-bottom: 1.5rem; }
.hero-badge {
  display: inline-block; padding: 4px 12px; border-radius: 4px;
  background: rgba(124,58,237,0.2); border: 1px solid rgba(124,58,237,0.3);
  font-size: 0.625rem; font-weight: 700; color: #c4b5fd; letter-spacing: 0.08em;
  margin-bottom: 0.5rem;
}
.hero-title { font-size: 2rem; font-weight: 900; color: #fff; margin: 0 0 0.35rem; }
.hero-subtitle { font-size: 0.8rem; color: #9ca3af; margin: 0; max-width: 600px; }

/* Controls */
.controls-bar {
  display: flex; align-items: center; gap: 0.75rem; flex-wrap: wrap;
  margin-bottom: 1.25rem; padding-bottom: 0.75rem;
  border-bottom: 1px solid rgba(124,58,237,0.15);
}
.view-tabs { display: flex; gap: 2px; }
.view-tab {
  display: flex; align-items: center; gap: 5px; padding: 6px 14px; border-radius: 4px;
  border: 1px solid rgba(124,58,237,0.2); background: rgba(124,58,237,0.08);
  color: #87ceeb; font-size: 0.75rem; font-weight: 600; cursor: pointer;
  font-family: inherit; transition: all 0.15s;
}
.view-tab:hover { border-color: rgba(124,58,237,0.4); }
.view-tab.active { background: #ffcc00; color: #333; border-color: #ffcc00; font-weight: 700; }
.view-tab.active svg { stroke: #333; }

.filters-group { display: flex; align-items: center; gap: 0.5rem; margin-left: auto; }
.filter-select {
  padding: 6px 28px 6px 10px; border-radius: 4px; font-size: 0.75rem;
  background: rgba(124,58,237,0.08); border: 1px solid rgba(124,58,237,0.2);
  color: #fff; font-family: inherit; cursor: pointer;
  appearance: none; background-image: url("data:image/svg+xml,%3Csvg width='10' height='6' viewBox='0 0 10 6' xmlns='http://www.w3.org/2000/svg'%3E%3Cpath d='M1 1l4 4 4-4' stroke='%239ca3af' fill='none' stroke-width='1.5' stroke-linecap='round'/%3E%3C/svg%3E");
  background-repeat: no-repeat; background-position: right 8px center;
}
.filter-select option { background: #1a1a2e; color: #fff; }
.live-toggle {
  display: flex; align-items: center; gap: 6px; font-size: 0.6875rem;
  color: #9ca3af; cursor: pointer; user-select: none;
}
.live-toggle input { display: none; }
.toggle-dot {
  width: 32px; height: 18px; border-radius: 9px; position: relative;
  background: rgba(124,58,237,0.2); transition: background 0.2s;
}
.toggle-dot::after {
  content: ''; position: absolute; top: 2px; left: 2px;
  width: 14px; height: 14px; border-radius: 50%; background: #9ca3af;
  transition: all 0.2s;
}
.live-toggle input:checked + .toggle-dot { background: #22c55e; }
.live-toggle input:checked + .toggle-dot::after { left: 16px; background: #fff; }

.nav-controls { display: flex; align-items: center; gap: 0.5rem; }
.today-btn {
  padding: 5px 12px; border-radius: 4px; font-size: 0.6875rem; font-weight: 600;
  background: none; border: 1px solid rgba(124,58,237,0.3); color: #87ceeb;
  cursor: pointer; font-family: inherit;
}
.today-btn:hover { border-color: #7c3aed; color: #fff; }
.month-nav { display: flex; gap: 2px; }
.nav-arrow {
  width: 28px; height: 28px; border-radius: 4px; display: flex; align-items: center;
  justify-content: center; background: rgba(124,58,237,0.08);
  border: 1px solid rgba(124,58,237,0.2); color: #87ceeb; cursor: pointer;
}
.nav-arrow:hover { border-color: #7c3aed; color: #fff; }

/* Main Layout */
.main-layout { display: grid; grid-template-columns: 1fr 380px; gap: 2rem; }

/* Calendar Month View */
.calendar-view { background: rgba(124,58,237,0.06); border-radius: 10px; border: 1px solid rgba(124,58,237,0.15); overflow: hidden; }
.calendar-header { padding: 1rem 1.25rem; border-bottom: 1px solid rgba(124,58,237,0.15); }
.month-label { font-size: 1.4rem; font-weight: 800; color: #fff; }
.cal-grid { display: grid; grid-template-columns: repeat(7, 1fr); }
.cal-day-name {
  padding: 14px 10px; text-align: center; font-size: 0.85rem; font-weight: 700;
  color: #9ca3af; text-transform: uppercase; letter-spacing: 0.08em;
  border-bottom: 1px solid rgba(124,58,237,0.1);
}
.cal-cell {
  min-height: 140px; padding: 12px; border-right: 1px solid rgba(124,58,237,0.08);
  border-bottom: 1px solid rgba(124,58,237,0.08); cursor: default;
  transition: background 0.15s;
}
.cal-cell:nth-child(7n) { border-right: none; }
.cal-cell.other-month { opacity: 0.3; }
.cal-cell.is-today { background: rgba(124,58,237,0.12); }
.cal-cell.has-matches { cursor: pointer; }
.cal-cell.has-matches:hover { background: rgba(124,58,237,0.1); }
.cal-date { font-size: 1rem; font-weight: 700; color: #fff; display: block; margin-bottom: 8px; }
.cal-cell.is-today .cal-date {
  background: #7c3aed; color: #fff; width: 30px; height: 30px; border-radius: 50%;
  display: flex; align-items: center; justify-content: center; font-size: 0.9rem;
}
.cal-badges { display: flex; flex-direction: column; gap: 4px; }
.cal-badge {
  display: inline-flex; align-items: center; gap: 5px; font-size: 0.75rem;
  font-weight: 700; padding: 3px 8px; border-radius: 4px;
}
.gi { display: inline-flex; align-items: center; line-height: 0; }
.badge-csgo { color: #87ceeb; background: rgba(135,206,235,0.1); }
.badge-valorant { color: #FF4654; background: rgba(255,70,84,0.1); }
.badge-lol { color: #C084FC; background: rgba(192,132,252,0.1); }
.badge-dota2 { color: #ef4444; background: rgba(239,68,68,0.1); }
.badge-r6siege { color: #34d399; background: rgba(52,211,153,0.1); }
.badge-live {
  color: #22c55e; background: rgba(34,197,94,0.1);
  animation: livePulse 2s infinite;
}
.live-dot-sm {
  display: inline-block; width: 6px; height: 6px; border-radius: 50%;
  background: #22c55e; animation: livePulse 1.5s infinite;
}
@keyframes livePulse { 0%, 100% { opacity: 1; } 50% { opacity: 0.4; } }

/* Week View */
.week-view { background: rgba(124,58,237,0.06); border-radius: 10px; border: 1px solid rgba(124,58,237,0.15); overflow: hidden; }
.week-grid { display: grid; grid-template-columns: repeat(7, 1fr); }
.week-col { border-right: 1px solid rgba(124,58,237,0.08); min-height: 240px; }
.week-col:last-child { border-right: none; }
.week-col.is-today { background: rgba(124,58,237,0.08); }
.week-col-header {
  padding: 10px; text-align: center; border-bottom: 1px solid rgba(124,58,237,0.1);
}
.week-day-name { display: block; font-size: 0.7rem; font-weight: 600; color: #9ca3af; text-transform: uppercase; }
.week-day-num { display: block; font-size: 1.15rem; font-weight: 800; color: #fff; }
.week-col.is-today .week-day-num { color: #ffcc00; }
.week-matches { padding: 6px; }
.week-empty { text-align: center; color: #475569; font-size: 0.75rem; padding: 10px; }
.week-match-card {
  display: block; text-decoration: none; color: inherit;
  background: rgba(124,58,237,0.1); border-radius: 6px; padding: 8px;
  margin-bottom: 6px; border-left: 3px solid rgba(124,58,237,0.3);
}
.week-match-card.wm-live { border-left-color: #22c55e; }
.wm-header { display: flex; align-items: center; gap: 5px; margin-bottom: 5px; }
.game-badge-mini {
  font-size: 0.6rem; font-weight: 700; padding: 2px 6px; border-radius: 3px;
  letter-spacing: 0.03em;
}
.wm-time { font-size: 0.65rem; color: #9ca3af; margin-left: auto; display: flex; align-items: center; gap: 3px; }
.wm-teams { display: flex; flex-direction: column; gap: 3px; }
.wm-team { display: flex; align-items: center; gap: 5px; }
.wm-logo { width: 18px; height: 18px; object-fit: contain; border-radius: 3px; }
.wm-name { font-size: 0.7rem; font-weight: 600; color: #fff; flex: 1; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.wm-name.wm-winner { color: #ffcc00; }
.wm-score { font-size: 0.75rem; font-weight: 800; color: #87ceeb; }

/* List View */
.list-view { }
.date-separator { display: flex; align-items: center; gap: 0.75rem; margin: 1.25rem 0 0.75rem; }
.date-separator:first-child { margin-top: 0; }
.date-line { flex: 1; height: 1px; background: rgba(148,163,184,0.08); }
.date-label { font-size: 0.72rem; font-weight: 700; color: #64748b; text-transform: uppercase; letter-spacing: 0.08em; white-space: nowrap; }
.list-match {
  display: flex; align-items: center; gap: 12px; padding: 10px 16px;
  background: rgba(124,58,237,0.08); border-radius: 6px; margin-bottom: 6px;
  border: 1px solid rgba(124,58,237,0.1); transition: border-color 0.15s;
  text-decoration: none; color: inherit;
}
.list-match:hover { border-color: rgba(124,58,237,0.3); }
.list-match.lm-live { border-left: 3px solid #22c55e; }
.lm-left { display: flex; align-items: center; gap: 6px; min-width: 120px; }
.lm-bo { font-size: 0.625rem; font-weight: 600; color: #87ceeb; }
.lm-time { font-size: 0.6875rem; color: #9ca3af; display: flex; align-items: center; gap: 4px; }
.lm-teams { display: flex; align-items: center; gap: 10px; flex: 1; justify-content: center; }
.lm-team { display: flex; align-items: center; gap: 6px; min-width: 0; }
.lm-team-right { flex-direction: row-reverse; }
.lm-logo { width: 20px; height: 20px; object-fit: contain; border-radius: 3px; flex-shrink: 0; }
.lm-name { font-size: 0.8125rem; font-weight: 700; color: #fff; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.lm-name.lm-winner { color: #ffcc00; }
.lm-name.lm-loser { color: #475569; }
.lm-score-wrap { display: flex; align-items: center; gap: 4px; }
.lm-score { font-size: 1rem; font-weight: 900; color: #64748b; min-width: 16px; text-align: center; }
.lm-score.sc-win { color: #ffcc00; }
.lm-score-sep { color: #475569; font-size: 0.75rem; }
.lm-tournament { font-size: 0.625rem; color: #9ca3af; min-width: 100px; text-align: right; }

/* Sidebar */
.sidebar { display: flex; flex-direction: column; gap: 1rem; }
.sidebar-section {
  background: rgba(124,58,237,0.06); border-radius: 10px;
  border: 1px solid rgba(124,58,237,0.15); overflow: hidden;
}
.sidebar-header {
  display: flex; align-items: center; gap: 8px; padding: 12px 14px;
  border-bottom: 1px solid rgba(124,58,237,0.1);
}
.sidebar-title { font-size: 0.8rem; font-weight: 800; color: #fff; letter-spacing: 0.04em; flex: 1; }
.live-title { color: #22c55e; }
.sidebar-link { font-size: 0.7rem; color: #87ceeb; text-decoration: none; font-weight: 600; }
.sidebar-link:hover { color: #fff; }
.sidebar-match { display: block; text-decoration: none; color: inherit; padding: 12px 14px; border-bottom: 1px solid rgba(124,58,237,0.08); transition: background 0.15s; }
.sidebar-match:hover { background: rgba(124,58,237,0.08); }
.sidebar-match:last-child { border-bottom: none; }
.sidebar-match-live { background: rgba(34,197,94,0.04); }
.sm-header { display: flex; align-items: center; gap: 6px; margin-bottom: 8px; }
.sm-bo { font-size: 0.65rem; color: #87ceeb; font-weight: 600; }
.sm-time { font-size: 0.7rem; color: #9ca3af; margin-left: auto; }
.sm-live-timer { margin-left: auto; }
.sm-row { display: flex; align-items: center; gap: 8px; padding: 3px 0; }
.sm-logo { width: 22px; height: 22px; object-fit: contain; border-radius: 3px; }
.sm-name { font-size: 0.8rem; font-weight: 600; color: #fff; flex: 1; }
.sm-score { font-size: 1rem; font-weight: 900; color: #fff; min-width: 18px; text-align: right; }
.sm-score.sc-lead { color: #ffcc00; }
.sm-score-dash { font-size: 0.8rem; color: #475569; min-width: 18px; text-align: right; }
.sidebar-empty { padding: 20px 14px; text-align: center; color: #475569; font-size: 0.8rem; }

/* Day Detail Panel */
.day-detail-panel {
  margin-top: 1.5rem; background: rgba(124,58,237,0.06); border-radius: 8px;
  border: 1px solid rgba(124,58,237,0.2); overflow: hidden;
}
.day-detail-header {
  display: flex; align-items: center; gap: 0.75rem; padding: 12px 16px;
  border-bottom: 1px solid rgba(124,58,237,0.15);
}
.day-detail-title { font-size: 0.9rem; font-weight: 800; color: #fff; text-transform: capitalize; }
.day-detail-count { font-size: 0.75rem; color: #9ca3af; font-weight: 600; }
.day-detail-close {
  margin-left: auto; background: none; border: none; color: #9ca3af;
  cursor: pointer; padding: 4px; border-radius: 4px; display: flex;
}
.day-detail-close:hover { color: #fff; background: rgba(124,58,237,0.2); }
.day-detail-list { padding: 8px; display: flex; flex-direction: column; gap: 6px; }
.day-match {
  display: flex; align-items: center; gap: 12px; padding: 10px 14px;
  background: rgba(124,58,237,0.08); border-radius: 6px;
  border: 1px solid rgba(124,58,237,0.1); transition: border-color 0.15s;
}
.day-match:hover { border-color: rgba(124,58,237,0.3); }
.day-match.dm-live { border-left: 3px solid #22c55e; }
.dm-meta { display: flex; align-items: center; gap: 6px; min-width: 160px; }
.dm-bo { font-size: 0.625rem; font-weight: 600; color: #87ceeb; }
.dm-tournament { font-size: 0.625rem; color: #64748b; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; max-width: 140px; }
.dm-time { font-size: 0.6875rem; color: #9ca3af; display: flex; align-items: center; gap: 4px; margin-left: auto; }
.dm-teams { display: flex; align-items: center; gap: 10px; flex: 1; justify-content: center; }
.dm-team { display: flex; align-items: center; gap: 6px; min-width: 0; }
.dm-team-right { flex-direction: row-reverse; }
.dm-logo { width: 22px; height: 22px; object-fit: contain; border-radius: 3px; flex-shrink: 0; }
.dm-name { font-size: 0.8125rem; font-weight: 700; color: #fff; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.dm-name.dm-winner { color: #ffcc00; }
.dm-name.dm-loser { color: #475569; }
.dm-score-wrap { display: flex; align-items: center; gap: 4px; }
.dm-score { font-size: 1.1rem; font-weight: 900; color: #64748b; min-width: 18px; text-align: center; }
.dm-score.sc-win { color: #ffcc00; }
.dm-score-sep { color: #475569; font-size: 0.75rem; }

/* Game Legend */
.game-legend {
  display: flex; align-items: center; gap: 1rem; flex-wrap: wrap;
  margin-top: 1.5rem; padding-top: 1rem;
  border-top: 1px solid rgba(124,58,237,0.1);
}
.legend-item { display: flex; align-items: center; gap: 6px; font-size: 0.75rem; color: #9ca3af; font-weight: 600; }
.legend-dot { display: inline-flex; align-items: center; padding: 3px 6px; border-radius: 3px; }
.legend-tz { margin-left: auto; font-size: 0.5625rem; color: #475569; }

/* Loading */
.loading-state { display: flex; flex-direction: column; gap: 8px; }
.skeleton-row { height: 60px; border-radius: 6px; background: rgba(124,58,237,0.06); animation: pulse 1.5s infinite; }
@keyframes pulse { 0%, 100% { opacity: 0.4; } 50% { opacity: 0.8; } }

/* Empty */
.empty-state { text-align: center; padding: 3rem 1rem; }
.empty-state h3 { color: #fff; font-size: 1rem; margin: 0 0 0.25rem; }
.empty-state p { color: #9ca3af; font-size: 0.8125rem; margin: 0; }

/* Responsive */
@media (max-width: 1200px) {
  .matches-page { padding: 0 1.5rem 3rem; }
  .main-layout { grid-template-columns: 1fr 320px; gap: 1.5rem; }
  .cal-cell { min-height: 110px; padding: 8px; }
}
@media (max-width: 900px) {
  .main-layout { grid-template-columns: 1fr; }
  .sidebar { order: -1; }
  .week-grid { grid-template-columns: repeat(3, 1fr); }
  .cal-cell { min-height: 90px; }
}
@media (max-width: 640px) {
  .hero-title { font-size: 1.5rem; }
  .controls-bar { gap: 0.5rem; }
  .view-tabs { width: 100%; }
  .view-tab { flex: 1; justify-content: center; }
  .filters-group { width: 100%; }
  .filter-select { flex: 1; }
  .nav-controls { width: 100%; justify-content: space-between; }
  .cal-cell { min-height: 70px; padding: 5px; }
  .cal-date { font-size: 0.85rem; margin-bottom: 4px; }
  .cal-badge { font-size: 0.6rem; padding: 2px 5px; }
  .week-grid { grid-template-columns: 1fr; }
  .week-col { min-height: auto; border-right: none; border-bottom: 1px solid rgba(124,58,237,0.08); }
  .list-match { flex-wrap: wrap; }
  .lm-left { min-width: auto; }
  .lm-tournament { min-width: auto; text-align: left; width: 100%; }
}
</style>
