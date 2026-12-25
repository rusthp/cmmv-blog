<template>
  <div class="player-page">
    <div v-if="loading" class="loading-state">
      <div class="skeleton-hero"></div>
      <div class="skeleton-grid">
        <div v-for="n in 6" :key="n" class="skeleton-card"></div>
      </div>
    </div>

    <div v-else-if="!player" class="empty-state">
      <h2>Jogador nao encontrado</h2>
      <p>O jogador que voce procura nao existe ou foi removido.</p>
      <a href="/jogadores" class="back-link">Ver todos os jogadores</a>
    </div>

    <div v-else class="player-content">
      <!-- Hero Card -->
      <div class="player-hero">
        <div class="hero-gradient"></div>
        <div class="hero-inner">
          <div class="hero-left">
            <div class="player-avatar">
              <img v-if="player.imageUrl" :src="player.imageUrl" :alt="player.nickname" @error="player.imageUrl = ''" />
              <div v-else class="avatar-silhouette"></div>
            </div>
            <div class="player-info">
              <div class="name-row">
                <img v-if="player.nationality" :src="`https://flagcdn.com/24x18/${player.nationality.toLowerCase()}.png`" :alt="player.nationality" class="flag-icon" />
                <h1>{{ player.nickname }}</h1>
                <span class="status-badge" :class="'status-' + player.status">{{ statusLabel(player.status) }}</span>
              </div>
              <div class="real-name-row" v-if="player.firstName || player.lastName || player.birthday">
                <span class="real-name" v-if="player.firstName || player.lastName">{{ player.firstName }} {{ player.lastName }}</span>
                <span v-if="(player.firstName || player.lastName) && player.birthday" class="age-sep">|</span>
                <span v-if="player.birthday" class="player-age">{{ formatAge(player.birthday) }} anos</span>
              </div>
              <div class="meta-tags">
                <span v-if="player.nationality" class="tag">{{ player.nationality.toUpperCase() }}</span>
                <span v-if="player.role" class="tag">{{ displayRole(player.game, player.role) }}</span>
                <span v-if="player.game" class="tag tag-game">{{ gameLabel(player.game) }}</span>
              </div>
            </div>
          </div>
          <a v-if="player.currentTeamName" :href="'/time/' + teamSlug" class="team-card">
            <div class="team-logo-bg">
              <img v-if="player.currentTeamLogo" :src="player.currentTeamLogo" :alt="player.currentTeamName" @error="player.currentTeamLogo = ''" />
              <span v-else class="team-initials">{{ getInitials(player.currentTeamName) }}</span>
            </div>
            <div class="team-text">
              <span class="team-label">Time atual</span>
              <span class="team-name">{{ player.currentTeamName }}</span>
            </div>
          </a>
        </div>
      </div>

      <div class="two-col">
        <div class="col-main">
          <!-- Stats — HLTV-style -->
          <div v-if="latestStats" class="card stats-card">
            <div class="stats-header">
              <h2 class="card-title">Estatisticas</h2>
              <span class="stats-matches" v-if="latestStats.matchesPlayed">{{ latestStats.matchesPlayed }} partidas</span>
            </div>

            <!-- Main Rating Block -->
            <div class="rating-block">
              <div class="rating-main" v-if="latestStats.winRate">
                <span class="rating-value" :class="perfColor(latestStats.winRate, 'wr')">{{ latestStats.winRate }}<small>%</small></span>
                <span class="rating-label">WIN RATE</span>
                <span class="perf-tag" :class="perfColor(latestStats.winRate, 'wr')">{{ perfLabel(latestStats.winRate, 'wr') }}</span>
              </div>
              <div class="rating-main" v-if="latestStats.kda">
                <span class="rating-value" :class="perfColor(latestStats.kda, 'kda')">{{ latestStats.kda }}</span>
                <span class="rating-label">KDA</span>
                <span class="perf-tag" :class="perfColor(latestStats.kda, 'kda')">{{ perfLabel(latestStats.kda, 'kda') }}</span>
              </div>
              <div class="rating-main" v-if="latestStats.rating">
                <span class="rating-value" :class="perfColor(latestStats.rating, 'rating')">{{ latestStats.rating }}</span>
                <span class="rating-label">RATING</span>
                <span class="perf-tag" :class="perfColor(latestStats.rating, 'rating')">{{ perfLabel(latestStats.rating, 'rating') }}</span>
              </div>
            </div>

            <!-- Secondary Stats Grid -->
            <div class="hltv-grid">
              <div v-for="s in secondaryStats" :key="s.label" class="hltv-stat">
                <div class="hltv-stat-top">
                  <span class="hltv-val" :class="s.color">{{ s.value }}<small v-if="s.suffix">{{ s.suffix }}</small></span>
                </div>
                <span class="hltv-lbl">{{ s.label }}</span>
                <span class="perf-tag perf-sm" :class="s.color">{{ s.perf }}</span>
              </div>
            </div>

            <!-- Performance Bars -->
            <div v-if="perfBars.length > 0" class="perf-bars">
              <div v-for="bar in perfBars" :key="bar.label" class="perf-bar-row">
                <div class="perf-bar-label">
                  <span class="perf-bar-icon">{{ bar.icon }}</span>
                  <span>{{ bar.label }}</span>
                </div>
                <div class="perf-bar-track">
                  <div class="perf-bar-fill" :class="bar.color" :style="{ width: bar.pct + '%' }"></div>
                </div>
                <span class="perf-bar-val">{{ bar.value }}<small v-if="bar.max">/{{ bar.max }}</small></span>
              </div>
            </div>

            <div v-if="latestStats.dataSource && latestStats.dataSource !== 'derived'" class="stats-source">
              Fonte: {{ sourceLabel(latestStats.dataSource) }}
            </div>
          </div>
          <div v-else class="card card-empty">
            <h2 class="card-title">Estatisticas</h2>
            <p class="empty-msg">Estatisticas ainda nao disponiveis para este jogador.</p>
          </div>

          <!-- Top Heroes / Agents -->
          <div v-if="topHeroes.length > 0" class="card">
            <h2 class="card-title">{{ player.game === 'dota2' ? 'Herois Mais Jogados' : player.game === 'valorant' ? 'Agentes Favoritos' : 'Campeoes Favoritos' }}</h2>
            <div class="heroes-list">
              <div v-for="h in topHeroes" :key="h.heroId" class="hero-row">
                <img :src="heroIconUrl(h.heroId)" :alt="heroName(h.heroId)" class="hero-icon" @error="($event.target as HTMLImageElement).style.display='none'" />
                <span class="hero-name">{{ heroName(h.heroId) }}</span>
                <span class="hero-games">{{ h.games }} jogos</span>
                <div class="hero-wr-bar">
                  <div class="hero-wr-fill" :style="{ width: h.winRate + '%' }" :class="h.winRate >= 50 ? 'wr-pos' : 'wr-neg'"></div>
                </div>
                <span class="hero-wr-pct" :class="h.winRate >= 50 ? 'wr-pos-txt' : 'wr-neg-txt'">{{ h.winRate }}%</span>
              </div>
            </div>
          </div>

          <!-- Team History -->
          <div v-if="history.length > 0" class="card">
            <h2 class="card-title">Historico de Times</h2>
            <div class="timeline">
              <div v-for="h in history" :key="h.id" class="timeline-item" :class="{ current: !h.leaveDate }">
                <div class="tl-dot" :class="{ active: !h.leaveDate }"></div>
                <div class="tl-body">
                  <div class="tl-header">
                    <img v-if="h.teamLogo" :src="h.teamLogo" :alt="h.teamName" class="tl-logo" />
                    <span class="tl-team">{{ h.teamName }}</span>
                    <span class="tl-event" :class="'ev-' + h.eventType">{{ eventLabel(h.eventType) }}</span>
                  </div>
                  <div class="tl-meta">
                    {{ formatDate(h.joinDate) }}
                    <template v-if="h.leaveDate"> — {{ formatDate(h.leaveDate) }}</template>
                    <template v-else> — Presente</template>
                    <span v-if="h.role" class="tl-role">{{ displayRole(player.game, h.role) }}</span>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>

        <div class="col-side">
          <!-- Info Card -->
          <div class="card info-card">
            <h3 class="card-title-sm">Informacoes</h3>
            <dl class="info-list">
              <div v-if="player.firstName || player.lastName" class="info-row">
                <dt>Nome</dt>
                <dd>{{ player.firstName }} {{ player.lastName }}</dd>
              </div>
              <div v-if="player.nickname" class="info-row">
                <dt>Nickname</dt>
                <dd>{{ player.nickname }}</dd>
              </div>
              <div v-if="player.nationality" class="info-row">
                <dt>Nacionalidade</dt>
                <dd class="nationality-cell"><img :src="`https://flagcdn.com/20x15/${player.nationality.toLowerCase()}.png`" :alt="player.nationality" class="flag-icon-sm" /> {{ player.nationality.toUpperCase() }}</dd>
              </div>
              <div v-if="player.birthday" class="info-row">
                <dt>Idade</dt>
                <dd>{{ formatAge(player.birthday) }} anos</dd>
              </div>
              <div v-if="player.role" class="info-row">
                <dt>Funcao</dt>
                <dd>{{ displayRole(player.game, player.role) }}</dd>
              </div>
              <div v-if="player.game" class="info-row">
                <dt>Jogo</dt>
                <dd>{{ gameLabel(player.game) }}</dd>
              </div>
              <div class="info-row">
                <dt>Status</dt>
                <dd><span class="status-badge status-sm" :class="'status-' + player.status">{{ statusLabel(player.status) }}</span></dd>
              </div>
            </dl>
          </div>

          <!-- Social Links -->
          <div v-if="socialLinks.length > 0" class="card">
            <h3 class="card-title-sm">Redes Sociais</h3>
            <div class="social-links">
              <a v-for="link in socialLinks" :key="link.platform" :href="link.url" target="_blank" rel="noopener noreferrer" class="social-link" :class="'social-' + link.platform">
                <svg v-if="link.platform === 'twitter'" viewBox="0 0 24 24" class="social-icon"><path fill="currentColor" d="M18.244 2.25h3.308l-7.227 8.26 8.502 11.24H16.17l-5.214-6.817L4.99 21.75H1.68l7.73-8.835L1.254 2.25H8.08l4.713 6.231zm-1.161 17.52h1.833L7.084 4.126H5.117z"/></svg>
                <svg v-else-if="link.platform === 'instagram'" viewBox="0 0 24 24" class="social-icon"><path fill="currentColor" d="M12 2.163c3.204 0 3.584.012 4.85.07 3.252.148 4.771 1.691 4.919 4.919.058 1.265.069 1.645.069 4.849 0 3.205-.012 3.584-.069 4.849-.149 3.225-1.664 4.771-4.919 4.919-1.266.058-1.644.07-4.85.07-3.204 0-3.584-.012-4.849-.07-3.26-.149-4.771-1.699-4.919-4.92-.058-1.265-.07-1.644-.07-4.849 0-3.204.013-3.583.07-4.849.149-3.227 1.664-4.771 4.919-4.919 1.266-.057 1.645-.069 4.849-.069zM12 0C8.741 0 8.333.014 7.053.072 2.695.272.273 2.69.073 7.052.014 8.333 0 8.741 0 12c0 3.259.014 3.668.072 4.948.2 4.358 2.618 6.78 6.98 6.98C8.333 23.986 8.741 24 12 24c3.259 0 3.668-.014 4.948-.072 4.354-.2 6.782-2.618 6.979-6.98.059-1.28.073-1.689.073-4.948 0-3.259-.014-3.667-.072-4.947-.196-4.354-2.617-6.78-6.979-6.98C15.668.014 15.259 0 12 0zm0 5.838a6.162 6.162 0 100 12.324 6.162 6.162 0 000-12.324zM12 16a4 4 0 110-8 4 4 0 010 8zm6.406-11.845a1.44 1.44 0 100 2.881 1.44 1.44 0 000-2.881z"/></svg>
                <svg v-else-if="link.platform === 'twitch'" viewBox="0 0 24 24" class="social-icon"><path fill="currentColor" d="M11.571 4.714h1.715v5.143H11.57zm4.715 0H18v5.143h-1.714zM6 0L1.714 4.286v15.428h5.143V24l4.286-4.286h3.428L22.286 12V0zm14.571 11.143l-3.428 3.428h-3.429l-3 3v-3H6.857V1.714h13.714z"/></svg>
                <svg v-else-if="link.platform === 'steam'" viewBox="0 0 24 24" class="social-icon"><path fill="currentColor" d="M11.979 0C5.678 0 .511 4.86.022 11.037l6.432 2.658c.545-.371 1.203-.59 1.912-.59.063 0 .125.004.188.006l2.861-4.142V8.91c0-2.495 2.028-4.524 4.524-4.524 2.494 0 4.524 2.031 4.524 4.527s-2.03 4.525-4.524 4.525h-.105l-4.076 2.911c0 .052.004.105.004.159 0 1.875-1.515 3.396-3.39 3.396-1.635 0-3.016-1.173-3.331-2.727L.436 15.27C1.862 20.307 6.486 24 11.979 24c6.627 0 12.001-5.373 12.001-12S18.606 0 11.979 0zM7.54 18.21l-1.473-.61c.262.543.714.999 1.314 1.25 1.297.539 2.793-.076 3.332-1.375.263-.63.264-1.319.005-1.949s-.75-1.121-1.377-1.383c-.624-.26-1.29-.249-1.878-.03l1.523.63c.956.4 1.409 1.5 1.009 2.455-.397.957-1.497 1.41-2.454 1.012zm11.415-9.303a3.015 3.015 0 00-3.016-3.016 3.015 3.015 0 00-3.016 3.016 3.015 3.015 0 003.016 3.016 3.015 3.015 0 003.016-3.016zm-5.273-.005c0-1.248 1.013-2.26 2.26-2.26 1.246 0 2.26 1.013 2.26 2.26 0 1.244-1.014 2.26-2.26 2.26-1.248 0-2.26-1.017-2.26-2.26z"/></svg>
                <svg v-else viewBox="0 0 24 24" class="social-icon"><path fill="currentColor" d="M12 0C5.373 0 0 5.373 0 12s5.373 12 12 12 12-5.373 12-12S18.627 0 12 0zm-1 17.5H8.5v-7H11v7zm-1.25-8.5c-.69 0-1.25-.56-1.25-1.25S9.06 6.5 9.75 6.5 11 7.06 11 7.75 10.44 8.5 9.75 9zm6.75 8H14v-3.5c0-.83-.67-1.5-1.5-1.5s-1.5.67-1.5 1.5V17H8.5v-7H11v1c.47-.81 1.26-1.25 2.25-1.25 1.52 0 2.75 1.23 2.75 2.75V17z"/></svg>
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

const player = ref<any>(null);
const history = ref<any[]>([]);
const stats = ref<any[]>([]);
const loading = ref(true);

const latestStats = computed(() => {
  if (!stats.value || stats.value.length === 0) return null;
  const priority = ['cito', 'riot', 'opendota', 'vlr', 'derived'];
  const periods = ['all_time', 'current_season'];
  for (const source of priority) {
    for (const period of periods) {
      const found = stats.value.find((s: any) => s.dataSource === source && s.period === period);
      if (found) return found;
    }
  }
  return stats.value[0];
});

const socialLinks = computed(() => {
  if (!player.value?.socialJson) return [];
  try {
    const parsed = typeof player.value.socialJson === 'string'
      ? JSON.parse(player.value.socialJson) : player.value.socialJson;
    const PLATFORMS: Record<string, string> = {
      twitter: 'Twitter / X', instagram: 'Instagram', twitch: 'Twitch',
      steam: 'Steam', youtube: 'YouTube', facebook: 'Facebook', tiktok: 'TikTok',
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

const topHeroes = computed(() => {
  if (!latestStats.value?.agentStatsJson) return [];
  try {
    const parsed = typeof latestStats.value.agentStatsJson === 'string'
      ? JSON.parse(latestStats.value.agentStatsJson) : latestStats.value.agentStatsJson;
    return Array.isArray(parsed) ? parsed.filter((h: any) => h.games > 0) : [];
  } catch { return []; }
});

const DOTA2_HEROES: Record<number, string> = {
  1:'Anti-Mage',2:'Axe',3:'Bane',4:'Bloodseeker',5:'Crystal Maiden',6:'Drow Ranger',7:'Earthshaker',
  8:'Juggernaut',9:'Mirana',10:'Morphling',11:'Shadow Fiend',12:'Phantom Lancer',13:'Puck',14:'Pudge',
  15:'Razor',16:'Sand King',17:'Storm Spirit',18:'Sven',19:'Tiny',20:'Vengeful Spirit',21:'Windranger',
  22:'Zeus',23:'Kunkka',25:'Lina',26:'Lion',27:'Shadow Shaman',28:'Slardar',29:'Tidehunter',
  30:'Witch Doctor',31:'Lich',32:'Riki',33:'Enigma',34:'Tinker',35:'Sniper',36:'Necrophos',
  37:'Warlock',38:'Beastmaster',39:'Queen of Pain',40:'Venomancer',41:'Faceless Void',
  42:'Wraith King',43:'Death Prophet',44:'Phantom Assassin',45:'Pugna',46:'Templar Assassin',
  47:'Viper',48:'Luna',49:'Dragon Knight',50:'Dazzle',51:'Clockwerk',52:'Leshrac',
  53:"Nature's Prophet",54:'Lifestealer',55:'Dark Seer',56:'Clinkz',57:'Omniknight',58:'Enchantress',
  59:'Huskar',60:'Night Stalker',61:'Broodmother',62:'Bounty Hunter',63:'Weaver',64:'Jakiro',
  65:'Batrider',66:'Chen',67:'Spectre',68:'Ancient Apparition',69:'Doom',70:'Ursa',
  71:'Spirit Breaker',72:'Gyrocopter',73:'Alchemist',74:'Invoker',75:'Silencer',
  76:'Outworld Destroyer',77:'Lycan',78:'Brewmaster',79:'Shadow Demon',80:'Lone Druid',
  81:'Chaos Knight',82:'Meepo',84:'Ogre Magi',85:'Undying',86:'Rubick',87:'Disruptor',
  88:'Nyx Assassin',89:'Naga Siren',90:'Keeper of the Light',91:'Io',92:'Visage',
  93:'Slark',94:'Medusa',95:'Troll Warlord',96:'Centaur Warrunner',97:'Magnus',
  98:'Timbersaw',99:'Bristleback',100:'Tusk',101:'Skywrath Mage',102:'Abaddon',
  103:'Elder Titan',104:'Legion Commander',105:'Techies',106:'Ember Spirit',
  107:'Earth Spirit',108:'Underlord',109:'Terrorblade',110:'Phoenix',111:'Oracle',
  112:'Winter Wyvern',113:'Arc Warden',114:'Monkey King',119:'Dark Willow',120:'Pangolier',
  121:'Grimstroke',123:'Hoodwink',126:'Void Spirit',128:'Snapfire',129:'Mars',
  131:'Ringmaster',135:'Dawnbreaker',136:'Marci',137:'Primal Beast',138:'Muerta',
};

function heroName(id: number): string { return DOTA2_HEROES[id] || `Hero #${id}`; }
function heroIconUrl(id: number): string {
  const name = (DOTA2_HEROES[id] || '').toLowerCase().replace(/[^a-z0-9]/g, '_').replace(/_+/g, '_');
  return name ? `https://cdn.cloudflare.steamstatic.com/apps/dota2/images/dota_react/heroes/${name}.png` : '';
}

function perfLabel(val: number, metric: string): string {
  const thresholds: Record<string, [number, string][]> = {
    wr: [[60, 'OTIMO'], [52, 'BOM'], [48, 'OK'], [0, 'FRACO']],
    kda: [[5, 'OTIMO'], [3.5, 'BOM'], [2.5, 'OK'], [0, 'FRACO']],
    rating: [[1.15, 'OTIMO'], [1.05, 'BOM'], [0.95, 'OK'], [0, 'FRACO']],
    gpm: [[600, 'OTIMO'], [500, 'BOM'], [400, 'OK'], [0, 'FRACO']],
    dpm: [[700, 'OTIMO'], [500, 'BOM'], [350, 'OK'], [0, 'FRACO']],
    adr: [[85, 'OTIMO'], [75, 'BOM'], [65, 'OK'], [0, 'FRACO']],
    kast: [[75, 'OTIMO'], [68, 'BOM'], [60, 'OK'], [0, 'FRACO']],
    hs: [[55, 'OTIMO'], [45, 'BOM'], [35, 'OK'], [0, 'FRACO']],
    kd: [[1.2, 'OTIMO'], [1.0, 'BOM'], [0.85, 'OK'], [0, 'FRACO']],
    cs: [[8, 'OTIMO'], [7, 'BOM'], [6, 'OK'], [0, 'FRACO']],
    vision: [[1.5, 'OTIMO'], [1.0, 'BOM'], [0.7, 'OK'], [0, 'FRACO']],
  };
  const t = thresholds[metric] || thresholds.wr;
  for (const [min, label] of t) { if (val >= min) return label; }
  return 'FRACO';
}

function perfColor(val: number, metric: string): string {
  const label = perfLabel(val, metric);
  return { OTIMO: 'perf-great', BOM: 'perf-good', OK: 'perf-ok', FRACO: 'perf-weak' }[label] || 'perf-ok';
}

const secondaryStats = computed(() => {
  const s = latestStats.value;
  if (!s) return [];
  const items: { label: string; value: string; suffix?: string; color: string; perf: string }[] = [];

  if (s.matchesWon) items.push({ label: 'VITORIAS', value: String(s.matchesWon), color: 'perf-ok', perf: `${s.matchesPlayed - s.matchesWon} derrotas` });
  if (s.goldPerMin) items.push({ label: 'GPM', value: String(s.goldPerMin), color: perfColor(s.goldPerMin, 'gpm'), perf: perfLabel(s.goldPerMin, 'gpm') });
  if (s.dmgPerMin) items.push({ label: 'DPM', value: String(s.dmgPerMin), color: perfColor(s.dmgPerMin, 'dpm'), perf: perfLabel(s.dmgPerMin, 'dpm') });
  if (s.adr) items.push({ label: 'ADR', value: String(s.adr), color: perfColor(s.adr, 'adr'), perf: perfLabel(s.adr, 'adr') });
  if (s.kast) items.push({ label: 'KAST', value: String(s.kast), suffix: '%', color: perfColor(s.kast, 'kast'), perf: perfLabel(s.kast, 'kast') });
  if (s.headshotPct) items.push({ label: 'HS%', value: String(s.headshotPct), suffix: '%', color: perfColor(s.headshotPct, 'hs'), perf: perfLabel(s.headshotPct, 'hs') });
  if (s.kd) items.push({ label: 'K/D', value: String(s.kd), color: perfColor(s.kd, 'kd'), perf: perfLabel(s.kd, 'kd') });
  if (s.csPerMin) items.push({ label: 'CS/MIN', value: String(s.csPerMin), color: perfColor(s.csPerMin, 'cs'), perf: perfLabel(s.csPerMin, 'cs') });
  if (s.visionScore) items.push({ label: 'VISION', value: String(s.visionScore), color: perfColor(s.visionScore, 'vision'), perf: perfLabel(s.visionScore, 'vision') });
  if (s.totalKills && s.totalDeaths) {
    const kd = s.totalDeaths > 0 ? (s.totalKills / s.totalDeaths).toFixed(2) : '0';
    if (!s.kd) items.push({ label: 'K/D RATIO', value: kd, color: perfColor(parseFloat(kd), 'kd'), perf: perfLabel(parseFloat(kd), 'kd') });
  }
  if (s.killParticipation) items.push({ label: 'KP%', value: String(Math.round(s.killParticipation * 100)), suffix: '%', color: perfColor(s.killParticipation * 100, 'kast'), perf: perfLabel(s.killParticipation * 100, 'kast') });
  return items;
});

const perfBars = computed(() => {
  const s = latestStats.value;
  if (!s) return [];
  const bars: { label: string; icon: string; value: string; pct: number; color: string; max?: string }[] = [];

  if (s.winRate) bars.push({ label: 'Win Rate', icon: '\u2694', value: s.winRate + '%', pct: Math.min(s.winRate, 100), color: perfColor(s.winRate, 'wr') });
  if (s.kda) bars.push({ label: 'KDA', icon: '\u2726', value: String(s.kda), pct: Math.min((s.kda / 6) * 100, 100), color: perfColor(s.kda, 'kda') });
  if (s.goldPerMin) bars.push({ label: 'GPM', icon: '\u26C1', value: String(s.goldPerMin), pct: Math.min((s.goldPerMin / 800) * 100, 100), color: perfColor(s.goldPerMin, 'gpm') });
  if (s.dmgPerMin) bars.push({ label: 'DPM', icon: '\u26A1', value: String(s.dmgPerMin), pct: Math.min((s.dmgPerMin / 1000) * 100, 100), color: perfColor(s.dmgPerMin, 'dpm') });
  if (s.adr) bars.push({ label: 'ADR', icon: '\u2620', value: String(s.adr), pct: Math.min((s.adr / 110) * 100, 100), color: perfColor(s.adr, 'adr') });

  return bars;
});

const winRateClass = computed(() => {
  const wr = latestStats.value?.winRate || 0;
  if (wr >= 60) return 'wr-high';
  if (wr >= 50) return 'wr-mid';
  return 'wr-low';
});

const teamSlug = computed(() => {
  if (!player.value?.currentTeamName) return '';
  return player.value.currentTeamName.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/(^-|-$)/g, '');
});

const pageTitle = computed(() =>
  player.value ? `${player.value.nickname} — ProPlay News` : 'Jogador — ProPlay News'
);
const pageDesc = computed(() =>
  player.value ? `Perfil de ${player.value.nickname} — stats, historico de times e partidas no cenario competitivo de esports.` : ''
);
const playerUrl = computed(() => `${isSSR ? (import.meta.env.VITE_WEBSITE_URL || '') : window.location.origin}/jogador/${route.params.slug}`);
const isThinPage = computed(() => {
  if (!player.value) return false;
  const hasImage = player.value.imageUrl && player.value.imageUrl !== '';
  const hasTeam = player.value.currentTeamName && player.value.currentTeamName !== '';
  const hasStats = stats.value && stats.value.length > 0;
  return !hasImage && !hasTeam && !hasStats;
});
useHead({
  title: pageTitle,
  meta: [
    { name: 'description', content: pageDesc },
    { name: 'robots', content: computed(() => isThinPage.value ? 'noindex, follow' : 'index, follow, max-snippet:-1, max-video-preview:-1, max-image-preview:large') },
    { property: 'og:type', content: 'profile' },
    { property: 'og:title', content: pageTitle },
    { property: 'og:description', content: pageDesc },
    { property: 'og:image', content: computed(() => player.value?.imageUrl || '') },
    { property: 'og:url', content: playerUrl },
    { name: 'twitter:card', content: 'summary' },
    { name: 'twitter:title', content: pageTitle },
    { name: 'twitter:description', content: pageDesc },
  ],
  link: [{ rel: 'canonical', href: playerUrl }],
  script: isSSR ? [{ type: 'application/ld+json', innerHTML: computed(() => JSON.stringify({
    '@context': 'https://schema.org', '@type': 'Person',
    name: player.value?.nickname || '', image: player.value?.imageUrl || '',
    url: playerUrl.value,
    memberOf: player.value?.currentTeamName ? { '@type': 'SportsTeam', name: player.value.currentTeamName } : undefined
  })) }] : []
});

async function loadPlayer() {
  const slug = encodeURIComponent(route.params.slug as string);
  try {
    const url = isSSR ? `${apiBase}/esports/players/${slug}` : `/api/esports/players/${slug}`;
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

function statusLabel(s: string): string {
  const m: Record<string, string> = {
    active: 'Ativo', benched: 'No banco', free_agent: 'Free Agent',
    retired: 'Aposentado', inactive: 'Inativo',
  };
  return m[s] || s;
}

function gameLabel(g: string): string {
  const m: Record<string, string> = {
    csgo: 'CS2', valorant: 'Valorant', lol: 'LoL', dota2: 'Dota 2', r6siege: 'R6',
  };
  return m[g] || g;
}

function displayRole(game: string, role: string): string {
  if (!role) return '';
  const roleMap: Record<string, Record<string, string>> = {
    dota2: { '1': 'Carry', '2': 'Mid', '3': 'Offlane', '4': 'Soft Support', '5': 'Hard Support' },
    lol: { sup: 'Support', jun: 'Jungle', top: 'Top', mid: 'Mid', adc: 'ADC' },
    csgo: { awper: 'AWPer', rifler: 'Rifler', entry: 'Entry Fragger', igl: 'IGL', support: 'Suporte', lurker: 'Lurker' },
    valorant: { duelist: 'Duelista', controller: 'Controlador', sentinel: 'Sentinela', initiator: 'Iniciador' },
    r6siege: { entry: 'Entry', support: 'Suporte', flex: 'Flex', igl: 'IGL', anchor: 'Anchor' },
  };
  return roleMap[game]?.[role] || role.charAt(0).toUpperCase() + role.slice(1);
}

function eventLabel(t: string): string {
  const m: Record<string, string> = {
    joined: 'Entrou', left: 'Saiu', benched: 'Banco',
    transferred: 'Transferido', retired: 'Aposentou', loan: 'Emprestimo', stand_in: 'Stand-in',
  };
  return m[t] || t;
}

function formatAge(birthday: string): number {
  return Math.floor((Date.now() - new Date(birthday).getTime()) / (365.25 * 86400000));
}

function sourceLabel(source: string): string {
  const m: Record<string, string> = {
    cito: 'Cito', riot: 'Riot Games', opendota: 'OpenDota', steam: 'Steam', faceit: 'FACEIT',
  };
  return m[source] || source;
}

function formatDate(d: string): string {
  if (!d) return '';
  // Append T12:00 to avoid timezone shift (UTC midnight → previous day in BRT)
  const safe = d.length === 10 ? d + 'T12:00:00' : d;
  return new Date(safe).toLocaleDateString('pt-BR', { month: 'short', year: 'numeric' });
}

onServerPrefetch(() => loadPlayer());
onMounted(() => { if (!player.value) loadPlayer(); });
</script>

<style scoped>
.player-page { max-width: 1200px; margin: 0 auto; padding: 0 1rem 3rem; }

.player-hero {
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
.player-avatar {
  width: 100px; height: 100px; border-radius: 50%; overflow: hidden; flex-shrink: 0;
  background: rgba(255,255,255,0.05); display: flex; align-items: center; justify-content: center;
  border: 3px solid rgba(124,58,237,0.3);
}
.player-avatar img { width: 100%; height: 100%; object-fit: cover; }
.avatar-initials { font-size: 1.75rem; font-weight: 900; color: #475569; }
.avatar-silhouette { width: 100%; height: 100%; border-radius: 50%; background: #1a1a2e url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 80 80'%3E%3Ccircle cx='40' cy='28' r='14' fill='%23252545'/%3E%3Cellipse cx='40' cy='68' rx='22' ry='18' fill='%23252545'/%3E%3C/svg%3E") center/cover no-repeat; }

.player-info { min-width: 0; }
.name-row { display: flex; align-items: center; gap: 0.75rem; flex-wrap: wrap; }
.flag-icon { width: 24px; height: 18px; border-radius: 2px; object-fit: cover; flex-shrink: 0; }
.flag-icon-sm { width: 20px; height: 15px; border-radius: 2px; object-fit: cover; vertical-align: middle; margin-right: 0.25rem; }
.nationality-cell { display: flex; align-items: center; gap: 0.25rem; }
.name-row h1 { font-size: 2rem; font-weight: 900; color: #f1f5f9; margin: 0; white-space: nowrap; }
.real-name-row { display: flex; align-items: center; gap: 0.5rem; margin: 0.2rem 0 0.5rem; }
.real-name { color: #94a3b8; font-size: 0.9rem; }
.age-sep { color: #475569; font-size: 0.85rem; }
.player-age { color: #c4b5fd; font-size: 0.9rem; font-weight: 600; }
.meta-tags { display: flex; gap: 0.5rem; flex-wrap: wrap; }
.tag {
  font-size: 0.72rem; color: #94a3b8; padding: 0.15rem 0.5rem; border-radius: 4px;
  background: rgba(100,116,139,0.1); border: 1px solid rgba(100,116,139,0.12);
  font-weight: 600; letter-spacing: 0.03em;
}
.tag-game { color: #c4b5fd; background: rgba(124,58,237,0.1); border-color: rgba(124,58,237,0.2); }

.team-card {
  display: flex; align-items: center; gap: 0.75rem; padding: 0.75rem 1rem;
  border-radius: 10px; background: rgba(0,0,0,0.3); border: 1px solid rgba(255,255,255,0.06);
  text-decoration: none; transition: border-color 0.2s; flex-shrink: 0;
}
.team-card:hover { border-color: rgba(124,58,237,0.3); }
.team-logo-bg {
  width: 44px; height: 44px; display: flex; align-items: center; justify-content: center;
  background: rgba(255,255,255,0.08); border-radius: 6px; padding: 4px; flex-shrink: 0;
}
.team-logo-bg img { width: 100%; height: 100%; object-fit: contain; }
.team-initials { font-size: 0.8rem; font-weight: 900; color: #64748b; }
.team-text { display: flex; flex-direction: column; }
.team-label { font-size: 0.6rem; color: #64748b; text-transform: uppercase; letter-spacing: 0.05em; font-weight: 600; }
.team-name { font-size: 0.95rem; font-weight: 700; color: #e2e8f0; }

.status-badge {
  font-size: 0.65rem; font-weight: 700; text-transform: uppercase; letter-spacing: 0.04em;
  padding: 0.15rem 0.5rem; border-radius: 100px;
}
.status-sm { font-size: 0.6rem; }
.status-active { color: #4ade80; background: rgba(74,222,128,0.1); border: 1px solid rgba(74,222,128,0.25); }
.status-benched { color: #f59e0b; background: rgba(245,158,11,0.1); border: 1px solid rgba(245,158,11,0.25); }
.status-free_agent { color: #38bdf8; background: rgba(56,189,248,0.1); border: 1px solid rgba(56,189,248,0.25); }
.status-retired { color: #94a3b8; background: rgba(148,163,184,0.08); border: 1px solid rgba(148,163,184,0.15); }
.status-inactive { color: #64748b; background: rgba(100,116,139,0.08); border: 1px solid rgba(100,116,139,0.15); }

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

.stats-grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(100px, 1fr)); gap: 0.6rem; }
.stat-box {
  display: flex; flex-direction: column; align-items: center; gap: 0.15rem;
  padding: 0.75rem 0.5rem; border-radius: 8px;
  background: rgba(255,255,255,0.02); border: 1px solid rgba(255,255,255,0.04);
}
.stat-num { font-size: 1.4rem; font-weight: 800; color: #f1f5f9; }
.stat-lbl { font-size: 0.6rem; color: #64748b; text-transform: uppercase; letter-spacing: 0.05em; font-weight: 700; }
.wr-high { color: #4ade80; }
.wr-mid { color: #fbbf24; }
.wr-low { color: #f87171; }
.stats-source { margin-top: 0.5rem; font-size: 0.6rem; color: #475569; text-align: right; }

.stats-header { display: flex; justify-content: space-between; align-items: center; margin-bottom: 1rem; }
.stats-matches { font-size: 0.75rem; color: #64748b; font-weight: 600; }

.rating-block {
  display: flex; gap: 1rem; margin-bottom: 1.25rem; flex-wrap: wrap;
}
.rating-main {
  flex: 1; min-width: 100px; display: flex; flex-direction: column; align-items: center;
  gap: 0.3rem; padding: 1rem 0.75rem; border-radius: 10px;
  background: rgba(255,255,255,0.03); border: 1px solid rgba(255,255,255,0.06);
}
.rating-value { font-size: 2rem; font-weight: 900; line-height: 1; }
.rating-value small { font-size: 1rem; font-weight: 700; }
.rating-label { font-size: 0.6rem; color: #64748b; text-transform: uppercase; letter-spacing: 0.08em; font-weight: 700; }

.perf-tag {
  font-size: 0.55rem; font-weight: 800; text-transform: uppercase; letter-spacing: 0.06em;
  padding: 0.12rem 0.5rem; border-radius: 100px;
}
.perf-sm { font-size: 0.5rem; padding: 0.08rem 0.4rem; margin-top: 0.15rem; }
.perf-great { color: #4ade80; background: rgba(74,222,128,0.12); border: 1px solid rgba(74,222,128,0.2); }
.perf-good { color: #38bdf8; background: rgba(56,189,248,0.1); border: 1px solid rgba(56,189,248,0.2); }
.perf-ok { color: #fbbf24; background: rgba(251,191,36,0.1); border: 1px solid rgba(251,191,36,0.2); }
.perf-weak { color: #f87171; background: rgba(248,113,113,0.1); border: 1px solid rgba(248,113,113,0.2); }

.hltv-grid {
  display: grid; grid-template-columns: repeat(auto-fill, minmax(90px, 1fr)); gap: 0.6rem;
  margin-bottom: 1.25rem;
}
.hltv-stat {
  display: flex; flex-direction: column; align-items: center; gap: 0.15rem;
  padding: 0.65rem 0.4rem; border-radius: 8px;
  background: rgba(255,255,255,0.02); border: 1px solid rgba(255,255,255,0.04);
}
.hltv-stat-top { display: flex; align-items: baseline; }
.hltv-val { font-size: 1.3rem; font-weight: 800; line-height: 1; }
.hltv-val small { font-size: 0.75rem; font-weight: 700; }
.hltv-lbl { font-size: 0.55rem; color: #64748b; text-transform: uppercase; letter-spacing: 0.06em; font-weight: 700; }

.perf-bars { display: flex; flex-direction: column; gap: 0.5rem; }
.perf-bar-row { display: flex; align-items: center; gap: 0.6rem; }
.perf-bar-label {
  display: flex; align-items: center; gap: 0.35rem; min-width: 80px;
  font-size: 0.75rem; color: #94a3b8; font-weight: 600;
}
.perf-bar-icon { font-size: 0.85rem; }
.perf-bar-track {
  flex: 1; height: 8px; border-radius: 4px; background: rgba(255,255,255,0.05); overflow: hidden;
}
.perf-bar-fill { height: 100%; border-radius: 4px; transition: width 0.5s ease; }
.perf-bar-fill.perf-great { background: #4ade80; }
.perf-bar-fill.perf-good { background: #38bdf8; }
.perf-bar-fill.perf-ok { background: #fbbf24; }
.perf-bar-fill.perf-weak { background: #f87171; }
.perf-bar-val { font-size: 0.75rem; font-weight: 700; color: #e2e8f0; min-width: 45px; text-align: right; }
.perf-bar-val small { font-size: 0.6rem; color: #64748b; }

.heroes-list { display: flex; flex-direction: column; gap: 0.4rem; }
.hero-row {
  display: flex; align-items: center; gap: 0.6rem; padding: 0.4rem 0.5rem;
  border-radius: 6px; background: rgba(255,255,255,0.02);
}
.hero-icon { width: 32px; height: 18px; object-fit: cover; border-radius: 3px; flex-shrink: 0; }
.hero-name { font-size: 0.8rem; font-weight: 600; color: #e2e8f0; min-width: 120px; }
.hero-games { font-size: 0.7rem; color: #64748b; min-width: 60px; text-align: right; }
.hero-wr-bar { flex: 1; height: 6px; border-radius: 3px; background: rgba(255,255,255,0.05); overflow: hidden; min-width: 60px; }
.hero-wr-fill { height: 100%; border-radius: 3px; transition: width 0.3s; }
.wr-pos { background: #4ade80; }
.wr-neg { background: #f87171; }
.hero-wr-pct { font-size: 0.7rem; font-weight: 700; min-width: 36px; text-align: right; }
.wr-pos-txt { color: #4ade80; }
.wr-neg-txt { color: #f87171; }

.timeline { display: flex; flex-direction: column; padding-left: 0.75rem; }
.timeline-item {
  display: flex; gap: 1rem; padding: 0.6rem 0; padding-left: 1.25rem;
  border-left: 2px solid rgba(255,255,255,0.06); position: relative;
}
.timeline-item.current { border-left-color: rgba(74,222,128,0.3); }
.tl-dot {
  position: absolute; left: -6px; top: 0.9rem; width: 10px; height: 10px;
  border-radius: 50%; background: rgba(100,116,139,0.25); border: 2px solid #0a0a0f;
}
.tl-dot.active { background: #4ade80; box-shadow: 0 0 6px rgba(74,222,128,0.4); }
.tl-body { flex: 1; }
.tl-header { display: flex; align-items: center; gap: 0.5rem; flex-wrap: wrap; }
.tl-logo { width: 22px; height: 22px; object-fit: contain; }
.tl-team { font-weight: 700; font-size: 0.88rem; color: #e2e8f0; }
.tl-event {
  font-size: 0.6rem; font-weight: 700; text-transform: uppercase;
  padding: 0.08rem 0.35rem; border-radius: 3px;
}
.ev-joined { color: #4ade80; background: rgba(74,222,128,0.1); }
.ev-left { color: #f87171; background: rgba(248,113,113,0.1); }
.ev-benched { color: #f59e0b; background: rgba(245,158,11,0.1); }
.ev-transferred { color: #38bdf8; background: rgba(56,189,248,0.1); }
.ev-retired { color: #94a3b8; background: rgba(148,163,184,0.08); }
.ev-loan { color: #c084fc; background: rgba(192,132,252,0.1); }
.ev-stand_in { color: #fbbf24; background: rgba(251,191,36,0.1); }
.tl-meta { font-size: 0.75rem; color: #64748b; margin-top: 0.1rem; }
.tl-role { margin-left: 0.5rem; color: #94a3b8; }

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
.social-steam:hover { color: #66c0f4; }

.ad-slot {
  height: 250px; border-radius: 10px; background: rgba(255,255,255,0.02);
  border: 1px dashed rgba(255,255,255,0.06); display: flex; align-items: center; justify-content: center;
}
.ad-slot span { font-size: 0.7rem; color: #334155; text-transform: uppercase; letter-spacing: 0.05em; }

.loading-state { padding: 2rem 0; }
.skeleton-hero { height: 200px; border-radius: 12px; background: rgba(255,255,255,0.03); animation: pulse 1.5s infinite; margin-bottom: 1.5rem; }
.skeleton-grid { display: grid; grid-template-columns: repeat(3, 1fr); gap: 0.75rem; }
.skeleton-card { height: 80px; border-radius: 8px; background: rgba(255,255,255,0.02); animation: pulse 1.5s infinite; }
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
  .hero-left { flex-direction: column; align-items: flex-start; }
  .name-row h1 { font-size: 1.5rem; }
  .player-avatar { width: 72px; height: 72px; }
  .team-card { width: 100%; }
  .stats-grid { grid-template-columns: repeat(3, 1fr); }
  .rating-block { flex-direction: column; }
  .rating-main { min-width: unset; }
  .hltv-grid { grid-template-columns: repeat(3, 1fr); }
  .perf-bar-label { min-width: 60px; font-size: 0.65rem; }
}
</style>
