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
      <a href="/jogadores" class="back-link">&larr; Ver todos os jogadores</a>
    </div>

    <div v-else class="player-content">
      <!-- Hero -->
      <div class="player-hero">
        <div class="hero-bg"></div>
        <div class="hero-inner">
          <div class="hero-avatar-wrap">
            <div class="hero-avatar">
              <img v-if="player.imageUrl" :src="player.imageUrl" :alt="player.nickname" @error="player.imageUrl = ''" />
              <div v-else class="avatar-placeholder">
                <svg viewBox="0 0 80 80" fill="none"><circle cx="40" cy="28" r="14" fill="#293241"/><ellipse cx="40" cy="68" rx="22" ry="18" fill="#293241"/></svg>
              </div>
            </div>
            <span class="hero-game-badge" v-if="player.game">{{ gameLabel(player.game) }}</span>
          </div>
          <div class="hero-info">
            <div class="hero-name-row">
              <img v-if="player.nationality" :src="`https://flagcdn.com/28x21/${player.nationality.toLowerCase()}.png`" :alt="player.nationality" class="flag-icon" />
              <h1>{{ player.nickname }}</h1>
              <span class="status-pill" :class="'st-' + player.status">{{ statusLabel(player.status) }}</span>
            </div>
            <div class="hero-sub" v-if="player.firstName || player.lastName || player.birthday">
              <span class="real-name" v-if="player.firstName || player.lastName">{{ player.firstName }} {{ player.lastName }}</span>
              <span v-if="(player.firstName || player.lastName) && player.birthday" class="dot-sep">&middot;</span>
              <span v-if="player.birthday" class="age-text">{{ formatAge(player.birthday) }} anos</span>
            </div>
            <div class="hero-tags">
              <span v-if="player.nationality" class="htag">{{ player.nationality.toUpperCase() }}</span>
              <span v-if="player.role" class="htag">{{ displayRole(player.game, player.role) }}</span>
              <span v-if="player.secondaryRole" class="htag htag-dim">{{ displayRole(player.game, player.secondaryRole) }}</span>
            </div>
          </div>
          <a v-if="player.currentTeamName" :href="'/time/' + teamSlug" class="hero-team">
            <div class="hero-team-logo">
              <img v-if="player.currentTeamLogo" :src="player.currentTeamLogo" :alt="player.currentTeamName" @error="player.currentTeamLogo = ''" />
              <span v-else class="team-initials">{{ getInitials(player.currentTeamName) }}</span>
            </div>
            <div class="hero-team-text">
              <span class="htl">Time atual</span>
              <span class="htn">{{ player.currentTeamName }}</span>
            </div>
          </a>
        </div>
      </div>

      <!-- Tab Bar -->
      <div class="tab-bar">
        <button class="tab-btn" :class="{ active: activeTab === 'overview' }" @click="activeTab = 'overview'">Visao Geral</button>
        <button v-if="latestStats" class="tab-btn" :class="{ active: activeTab === 'stats' }" @click="activeTab = 'stats'">Estatisticas</button>
        <button v-if="history.length > 0" class="tab-btn" :class="{ active: activeTab === 'teams' }" @click="activeTab = 'teams'">Times</button>
        <button v-if="topHeroes.length > 0" class="tab-btn" :class="{ active: activeTab === 'heroes' }" @click="activeTab = 'heroes'">{{ player.game === 'dota2' ? 'Herois' : player.game === 'valorant' ? 'Agentes' : 'Campeoes' }}</button>
      </div>

      <div class="two-col">
        <div class="col-main">
          <!-- TAB: Overview -->
          <template v-if="activeTab === 'overview'">
            <div v-if="latestStats" class="card">
              <div class="card-head">
                <h2 class="card-title">Desempenho</h2>
                <span class="card-badge" v-if="latestStats.matchesPlayed">{{ latestStats.matchesPlayed }} partidas</span>
              </div>
              <div class="rating-row">
                <div class="rating-box" v-if="latestStats.winRate">
                  <span class="rv" :class="perfColor(latestStats.winRate, 'wr')">{{ latestStats.winRate }}<small>%</small></span>
                  <span class="rl">WIN RATE</span>
                  <span class="rp" :class="perfColor(latestStats.winRate, 'wr')">{{ perfLabel(latestStats.winRate, 'wr') }}</span>
                </div>
                <div class="rating-box" v-if="latestStats.kda">
                  <span class="rv" :class="perfColor(latestStats.kda, 'kda')">{{ latestStats.kda }}</span>
                  <span class="rl">KDA</span>
                  <span class="rp" :class="perfColor(latestStats.kda, 'kda')">{{ perfLabel(latestStats.kda, 'kda') }}</span>
                </div>
                <div class="rating-box" v-if="latestStats.rating">
                  <span class="rv" :class="perfColor(latestStats.rating, 'rating')">{{ latestStats.rating }}</span>
                  <span class="rl">RATING</span>
                  <span class="rp" :class="perfColor(latestStats.rating, 'rating')">{{ perfLabel(latestStats.rating, 'rating') }}</span>
                </div>
              </div>
              <div v-if="perfBars.length > 0" class="bars-section">
                <div v-for="bar in perfBars" :key="bar.label" class="bar-row">
                  <span class="bar-label">{{ bar.label }}</span>
                  <div class="bar-track">
                    <div class="bar-fill" :class="bar.color" :style="{ width: bar.pct + '%' }"></div>
                  </div>
                  <span class="bar-val">{{ bar.value }}</span>
                </div>
              </div>
              <div v-if="latestStats.dataSource && latestStats.dataSource !== 'derived'" class="source-line">
                Fonte: {{ sourceLabel(latestStats.dataSource) }}
              </div>
            </div>
            <div v-else class="card card-muted">
              <h2 class="card-title">Desempenho</h2>
              <p class="muted-msg">Estatisticas ainda nao disponiveis para este jogador.</p>
            </div>

            <!-- Quick Team History (last 3) -->
            <div v-if="history.length > 0" class="card">
              <div class="card-head">
                <h2 class="card-title">Carreira Recente</h2>
                <button v-if="history.length > 3" class="see-all" @click="activeTab = 'teams'">Ver tudo &rarr;</button>
              </div>
              <div class="timeline">
                <div v-for="h in history.slice(0, 3)" :key="h.id" class="tl-item" :class="{ current: !h.leaveDate }">
                  <div class="tl-dot" :class="{ active: !h.leaveDate }"></div>
                  <div class="tl-body">
                    <div class="tl-head">
                      <img v-if="h.teamLogo" :src="h.teamLogo" :alt="h.teamName" class="tl-logo" />
                      <span class="tl-team">{{ h.teamName }}</span>
                      <span class="tl-ev" :class="'ev-' + h.eventType">{{ eventLabel(h.eventType) }}</span>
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
          </template>

          <!-- TAB: Stats -->
          <template v-if="activeTab === 'stats' && latestStats">
            <div class="card">
              <div class="card-head">
                <h2 class="card-title">Estatisticas Detalhadas</h2>
                <span class="card-badge" v-if="latestStats.matchesPlayed">{{ latestStats.matchesPlayed }} partidas</span>
              </div>
              <div class="rating-row">
                <div class="rating-box" v-if="latestStats.winRate">
                  <span class="rv" :class="perfColor(latestStats.winRate, 'wr')">{{ latestStats.winRate }}<small>%</small></span>
                  <span class="rl">WIN RATE</span>
                  <span class="rp" :class="perfColor(latestStats.winRate, 'wr')">{{ perfLabel(latestStats.winRate, 'wr') }}</span>
                </div>
                <div class="rating-box" v-if="latestStats.kda">
                  <span class="rv" :class="perfColor(latestStats.kda, 'kda')">{{ latestStats.kda }}</span>
                  <span class="rl">KDA</span>
                  <span class="rp" :class="perfColor(latestStats.kda, 'kda')">{{ perfLabel(latestStats.kda, 'kda') }}</span>
                </div>
                <div class="rating-box" v-if="latestStats.rating">
                  <span class="rv" :class="perfColor(latestStats.rating, 'rating')">{{ latestStats.rating }}</span>
                  <span class="rl">RATING</span>
                  <span class="rp" :class="perfColor(latestStats.rating, 'rating')">{{ perfLabel(latestStats.rating, 'rating') }}</span>
                </div>
              </div>
              <div v-if="secondaryStats.length > 0" class="stats-grid">
                <div v-for="s in secondaryStats" :key="s.label" class="stat-cell">
                  <span class="sc-val" :class="s.color">{{ s.value }}<small v-if="s.suffix">{{ s.suffix }}</small></span>
                  <span class="sc-lbl">{{ s.label }}</span>
                  <span class="sc-perf" :class="s.color">{{ s.perf }}</span>
                </div>
              </div>
              <div v-if="perfBars.length > 0" class="bars-section">
                <div v-for="bar in perfBars" :key="bar.label" class="bar-row">
                  <span class="bar-label">{{ bar.label }}</span>
                  <div class="bar-track">
                    <div class="bar-fill" :class="bar.color" :style="{ width: bar.pct + '%' }"></div>
                  </div>
                  <span class="bar-val">{{ bar.value }}</span>
                </div>
              </div>
              <div v-if="latestStats.dataSource && latestStats.dataSource !== 'derived'" class="source-line">
                Fonte: {{ sourceLabel(latestStats.dataSource) }}
              </div>
            </div>
          </template>

          <!-- TAB: Teams -->
          <template v-if="activeTab === 'teams'">
            <div class="card">
              <h2 class="card-title">Historico de Times</h2>
              <div class="timeline">
                <div v-for="h in history" :key="h.id" class="tl-item" :class="{ current: !h.leaveDate }">
                  <div class="tl-dot" :class="{ active: !h.leaveDate }"></div>
                  <div class="tl-body">
                    <div class="tl-head">
                      <img v-if="h.teamLogo" :src="h.teamLogo" :alt="h.teamName" class="tl-logo" />
                      <span class="tl-team">{{ h.teamName }}</span>
                      <span class="tl-ev" :class="'ev-' + h.eventType">{{ eventLabel(h.eventType) }}</span>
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
          </template>

          <!-- TAB: Heroes/Agents -->
          <template v-if="activeTab === 'heroes'">
            <div class="card">
              <h2 class="card-title">{{ player.game === 'dota2' ? 'Herois Mais Jogados' : player.game === 'valorant' ? 'Agentes Favoritos' : 'Campeoes Favoritos' }}</h2>
              <div class="heroes-list">
                <div v-for="h in topHeroes" :key="h.heroId" class="hero-row">
                  <img :src="heroIconUrl(h.heroId)" :alt="heroName(h.heroId)" class="hero-icon" @error="($event.target as HTMLImageElement).style.display='none'" />
                  <span class="hero-name">{{ heroName(h.heroId) }}</span>
                  <span class="hero-games">{{ h.games }} jogos</span>
                  <div class="hero-bar">
                    <div class="hero-bar-fill" :style="{ width: h.winRate + '%' }" :class="h.winRate >= 50 ? 'wr-pos' : 'wr-neg'"></div>
                  </div>
                  <span class="hero-pct" :class="h.winRate >= 50 ? 'txt-pos' : 'txt-neg'">{{ h.winRate }}%</span>
                </div>
              </div>
            </div>
          </template>
        </div>

        <!-- Sidebar -->
        <div class="col-side">
          <div class="card">
            <h3 class="card-title-sm">Informacoes</h3>
            <dl class="info-dl">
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
                <dd class="nat-cell"><img :src="`https://flagcdn.com/20x15/${player.nationality.toLowerCase()}.png`" :alt="player.nationality" class="flag-sm" /> {{ player.nationality.toUpperCase() }}</dd>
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
                <dd><span class="status-pill st-sm" :class="'st-' + player.status">{{ statusLabel(player.status) }}</span></dd>
              </div>
            </dl>
          </div>

          <div v-if="socialLinks.length > 0" class="card">
            <h3 class="card-title-sm">Redes Sociais</h3>
            <div class="social-list">
              <a v-for="link in socialLinks" :key="link.platform" :href="link.url" target="_blank" rel="noopener noreferrer" class="social-item" :class="'soc-' + link.platform">
                <svg v-if="link.platform === 'twitter'" viewBox="0 0 24 24" class="soc-icon"><path fill="currentColor" d="M18.244 2.25h3.308l-7.227 8.26 8.502 11.24H16.17l-5.214-6.817L4.99 21.75H1.68l7.73-8.835L1.254 2.25H8.08l4.713 6.231zm-1.161 17.52h1.833L7.084 4.126H5.117z"/></svg>
                <svg v-else-if="link.platform === 'instagram'" viewBox="0 0 24 24" class="soc-icon"><path fill="currentColor" d="M12 2.163c3.204 0 3.584.012 4.85.07 3.252.148 4.771 1.691 4.919 4.919.058 1.265.069 1.645.069 4.849 0 3.205-.012 3.584-.069 4.849-.149 3.225-1.664 4.771-4.919 4.919-1.266.058-1.644.07-4.85.07-3.204 0-3.584-.012-4.849-.07-3.26-.149-4.771-1.699-4.919-4.92-.058-1.265-.07-1.644-.07-4.849 0-3.204.013-3.583.07-4.849.149-3.227 1.664-4.771 4.919-4.919 1.266-.057 1.645-.069 4.849-.069zM12 0C8.741 0 8.333.014 7.053.072 2.695.272.273 2.69.073 7.052.014 8.333 0 8.741 0 12c0 3.259.014 3.668.072 4.948.2 4.358 2.618 6.78 6.98 6.98C8.333 23.986 8.741 24 12 24c3.259 0 3.668-.014 4.948-.072 4.354-.2 6.782-2.618 6.979-6.98.059-1.28.073-1.689.073-4.948 0-3.259-.014-3.667-.072-4.947-.196-4.354-2.617-6.78-6.979-6.98C15.668.014 15.259 0 12 0zm0 5.838a6.162 6.162 0 100 12.324 6.162 6.162 0 000-12.324zM12 16a4 4 0 110-8 4 4 0 010 8zm6.406-11.845a1.44 1.44 0 100 2.881 1.44 1.44 0 000-2.881z"/></svg>
                <svg v-else-if="link.platform === 'twitch'" viewBox="0 0 24 24" class="soc-icon"><path fill="currentColor" d="M11.571 4.714h1.715v5.143H11.57zm4.715 0H18v5.143h-1.714zM6 0L1.714 4.286v15.428h5.143V24l4.286-4.286h3.428L22.286 12V0zm14.571 11.143l-3.428 3.428h-3.429l-3 3v-3H6.857V1.714h13.714z"/></svg>
                <svg v-else-if="link.platform === 'steam'" viewBox="0 0 24 24" class="soc-icon"><path fill="currentColor" d="M11.979 0C5.678 0 .511 4.86.022 11.037l6.432 2.658c.545-.371 1.203-.59 1.912-.59.063 0 .125.004.188.006l2.861-4.142V8.91c0-2.495 2.028-4.524 4.524-4.524 2.494 0 4.524 2.031 4.524 4.527s-2.03 4.525-4.524 4.525h-.105l-4.076 2.911c0 .052.004.105.004.159 0 1.875-1.515 3.396-3.39 3.396-1.635 0-3.016-1.173-3.331-2.727L.436 15.27C1.862 20.307 6.486 24 11.979 24c6.627 0 12.001-5.373 12.001-12S18.606 0 11.979 0z"/></svg>
                <svg v-else viewBox="0 0 24 24" class="soc-icon"><circle cx="12" cy="12" r="10" fill="none" stroke="currentColor" stroke-width="2"/><path d="M8 12h8M12 8v8" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg>
                <span>{{ link.label }}</span>
              </a>
            </div>
          </div>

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
const activeTab = ref('overview');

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
  return { OTIMO: 'c-great', BOM: 'c-good', OK: 'c-ok', FRACO: 'c-weak' }[label] || 'c-ok';
}

const secondaryStats = computed(() => {
  const s = latestStats.value;
  if (!s) return [];
  const items: { label: string; value: string; suffix?: string; color: string; perf: string }[] = [];

  if (s.matchesWon) items.push({ label: 'VITORIAS', value: String(s.matchesWon), color: 'c-ok', perf: `${s.matchesPlayed - s.matchesWon} derrotas` });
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
  const bars: { label: string; value: string; pct: number; color: string }[] = [];
  if (s.winRate) bars.push({ label: 'Win Rate', value: s.winRate + '%', pct: Math.min(s.winRate, 100), color: perfColor(s.winRate, 'wr') });
  if (s.kda) bars.push({ label: 'KDA', value: String(s.kda), pct: Math.min((s.kda / 6) * 100, 100), color: perfColor(s.kda, 'kda') });
  if (s.goldPerMin) bars.push({ label: 'GPM', value: String(s.goldPerMin), pct: Math.min((s.goldPerMin / 800) * 100, 100), color: perfColor(s.goldPerMin, 'gpm') });
  if (s.dmgPerMin) bars.push({ label: 'DPM', value: String(s.dmgPerMin), pct: Math.min((s.dmgPerMin / 1000) * 100, 100), color: perfColor(s.dmgPerMin, 'dpm') });
  if (s.adr) bars.push({ label: 'ADR', value: String(s.adr), pct: Math.min((s.adr / 110) * 100, 100), color: perfColor(s.adr, 'adr') });
  return bars;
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
  const safe = d.length === 10 ? d + 'T12:00:00' : d;
  return new Date(safe).toLocaleDateString('pt-BR', { month: 'short', year: 'numeric' });
}

onServerPrefetch(() => loadPlayer());
onMounted(() => { if (!player.value) loadPlayer(); });
</script>

<style scoped>
.player-page { max-width: 1200px; margin: 0 auto; padding: 0 1rem 3rem; }

/* Hero */
.player-hero {
  position: relative; border-radius: 14px; overflow: hidden; margin-bottom: 0;
  background: #0B0E13; border: 1px solid #293241;
}
.hero-bg {
  position: absolute; inset: 0;
  background: linear-gradient(135deg, #131923 0%, #192230 40%, #0B0E13 100%);
}
.hero-inner {
  position: relative; display: flex; align-items: center; justify-content: space-between;
  padding: 2rem 2.5rem; gap: 2rem; flex-wrap: wrap;
}
.hero-avatar-wrap { position: relative; flex-shrink: 0; }
.hero-avatar {
  width: 110px; height: 110px; border-radius: 50%; overflow: hidden;
  background: #192230; display: flex; align-items: center; justify-content: center;
  border: 3px solid #293241;
}
.hero-avatar img { width: 100%; height: 100%; object-fit: cover; }
.avatar-placeholder { width: 100%; height: 100%; display: flex; align-items: center; justify-content: center; }
.avatar-placeholder svg { width: 70%; height: 70%; opacity: 0.5; }
.hero-game-badge {
  position: absolute; bottom: -2px; left: 50%; transform: translateX(-50%);
  font-size: 0.6rem; font-weight: 800; color: #0B0E13; background: #B9F34A;
  padding: 0.1rem 0.5rem; border-radius: 100px; text-transform: uppercase; letter-spacing: 0.04em;
  white-space: nowrap;
}
.hero-info { flex: 1; min-width: 0; }
.hero-name-row { display: flex; align-items: center; gap: 0.75rem; flex-wrap: wrap; }
.flag-icon { width: 28px; height: 21px; border-radius: 3px; object-fit: cover; flex-shrink: 0; }
.flag-sm { width: 20px; height: 15px; border-radius: 2px; object-fit: cover; vertical-align: middle; margin-right: 0.25rem; }
.hero-name-row h1 { font-size: 2.2rem; font-weight: 900; color: #F2F5F8; margin: 0; line-height: 1.1; }
.hero-sub { display: flex; align-items: center; gap: 0.5rem; margin: 0.35rem 0 0.6rem; }
.real-name { color: #A2ADBA; font-size: 0.95rem; }
.dot-sep { color: #293241; }
.age-text { color: #B9F34A; font-size: 0.9rem; font-weight: 600; }
.hero-tags { display: flex; gap: 0.5rem; flex-wrap: wrap; }
.htag {
  font-size: 0.7rem; color: #A2ADBA; padding: 0.15rem 0.55rem; border-radius: 4px;
  background: rgba(162,173,186,0.08); border: 1px solid rgba(162,173,186,0.1);
  font-weight: 600; letter-spacing: 0.03em;
}
.htag-dim { opacity: 0.7; }

.hero-team {
  display: flex; align-items: center; gap: 0.75rem; padding: 0.8rem 1.1rem;
  border-radius: 10px; background: rgba(11,14,19,0.6); border: 1px solid #293241;
  text-decoration: none; transition: border-color 0.2s; flex-shrink: 0;
}
.hero-team:hover { border-color: #B9F34A; }
.hero-team-logo {
  width: 48px; height: 48px; display: flex; align-items: center; justify-content: center;
  background: #192230; border-radius: 8px; padding: 4px; flex-shrink: 0;
}
.hero-team-logo img { width: 100%; height: 100%; object-fit: contain; }
.team-initials { font-size: 0.8rem; font-weight: 900; color: #A2ADBA; }
.hero-team-text { display: flex; flex-direction: column; }
.htl { font-size: 0.6rem; color: #A2ADBA; text-transform: uppercase; letter-spacing: 0.05em; font-weight: 600; }
.htn { font-size: 1rem; font-weight: 700; color: #F2F5F8; }

/* Status */
.status-pill {
  font-size: 0.65rem; font-weight: 700; text-transform: uppercase; letter-spacing: 0.04em;
  padding: 0.15rem 0.55rem; border-radius: 100px;
}
.st-sm { font-size: 0.6rem; }
.st-active { color: #B9F34A; background: rgba(185,243,74,0.1); border: 1px solid rgba(185,243,74,0.25); }
.st-benched { color: #f59e0b; background: rgba(245,158,11,0.1); border: 1px solid rgba(245,158,11,0.25); }
.st-free_agent { color: #38bdf8; background: rgba(56,189,248,0.1); border: 1px solid rgba(56,189,248,0.25); }
.st-retired { color: #A2ADBA; background: rgba(162,173,186,0.08); border: 1px solid rgba(162,173,186,0.15); }
.st-inactive { color: #A2ADBA; background: rgba(162,173,186,0.06); border: 1px solid rgba(162,173,186,0.1); }

/* Tab Bar */
.tab-bar {
  display: flex; gap: 0; border-bottom: 2px solid #192230; margin-bottom: 1.5rem;
  background: #0B0E13; border-radius: 14px 14px 0 0; overflow-x: auto;
  -webkit-overflow-scrolling: touch;
}
.tab-btn {
  padding: 0.75rem 1.25rem; font-size: 0.8rem; font-weight: 700; color: #A2ADBA;
  background: none; border: none; cursor: pointer; white-space: nowrap;
  border-bottom: 2px solid transparent; margin-bottom: -2px; transition: all 0.2s;
}
.tab-btn:hover { color: #F2F5F8; }
.tab-btn.active { color: #B9F34A; border-bottom-color: #B9F34A; }

/* Layout */
.two-col { display: grid; grid-template-columns: 1fr 300px; gap: 1.5rem; }
.col-main { display: flex; flex-direction: column; gap: 1.5rem; }
.col-side { display: flex; flex-direction: column; gap: 1.5rem; }

/* Cards */
.card {
  background: #131923; border: 1px solid #293241; border-radius: 10px; padding: 1.25rem;
}
.card-muted .muted-msg { color: #A2ADBA; font-size: 0.85rem; margin: 0; }
.card-head { display: flex; justify-content: space-between; align-items: center; margin-bottom: 1rem; }
.card-title { font-size: 1rem; font-weight: 800; color: #F2F5F8; margin: 0; }
.card-title-sm { font-size: 0.85rem; font-weight: 800; color: #F2F5F8; margin: 0 0 0.75rem; }
.card-badge { font-size: 0.72rem; color: #A2ADBA; font-weight: 600; padding: 0.15rem 0.5rem; background: #192230; border-radius: 100px; }
.see-all { font-size: 0.75rem; color: #B9F34A; font-weight: 600; background: none; border: none; cursor: pointer; }
.see-all:hover { text-decoration: underline; }

/* Perf colors */
.c-great { color: #B9F34A; }
.c-good { color: #38bdf8; }
.c-ok { color: #fbbf24; }
.c-weak { color: #f87171; }

/* Rating row */
.rating-row { display: flex; gap: 1rem; margin-bottom: 1.25rem; flex-wrap: wrap; }
.rating-box {
  flex: 1; min-width: 100px; display: flex; flex-direction: column; align-items: center;
  gap: 0.3rem; padding: 1rem 0.75rem; border-radius: 10px;
  background: #192230; border: 1px solid #293241;
}
.rv { font-size: 2rem; font-weight: 900; line-height: 1; }
.rv small { font-size: 1rem; font-weight: 700; }
.rl { font-size: 0.6rem; color: #A2ADBA; text-transform: uppercase; letter-spacing: 0.08em; font-weight: 700; }
.rp {
  font-size: 0.55rem; font-weight: 800; text-transform: uppercase; letter-spacing: 0.06em;
  padding: 0.12rem 0.5rem; border-radius: 100px;
}
.rp.c-great { background: rgba(185,243,74,0.12); border: 1px solid rgba(185,243,74,0.2); }
.rp.c-good { background: rgba(56,189,248,0.1); border: 1px solid rgba(56,189,248,0.2); }
.rp.c-ok { background: rgba(251,191,36,0.1); border: 1px solid rgba(251,191,36,0.2); }
.rp.c-weak { background: rgba(248,113,113,0.1); border: 1px solid rgba(248,113,113,0.2); }

/* Stats grid */
.stats-grid {
  display: grid; grid-template-columns: repeat(auto-fill, minmax(95px, 1fr)); gap: 0.6rem;
  margin-bottom: 1.25rem;
}
.stat-cell {
  display: flex; flex-direction: column; align-items: center; gap: 0.15rem;
  padding: 0.65rem 0.4rem; border-radius: 8px;
  background: #192230; border: 1px solid #293241;
}
.sc-val { font-size: 1.3rem; font-weight: 800; line-height: 1; }
.sc-val small { font-size: 0.75rem; font-weight: 700; }
.sc-lbl { font-size: 0.55rem; color: #A2ADBA; text-transform: uppercase; letter-spacing: 0.06em; font-weight: 700; }
.sc-perf {
  font-size: 0.5rem; font-weight: 800; text-transform: uppercase; padding: 0.08rem 0.4rem;
  border-radius: 100px; margin-top: 0.1rem;
}
.sc-perf.c-great { background: rgba(185,243,74,0.12); border: 1px solid rgba(185,243,74,0.2); }
.sc-perf.c-good { background: rgba(56,189,248,0.1); border: 1px solid rgba(56,189,248,0.2); }
.sc-perf.c-ok { background: rgba(251,191,36,0.1); border: 1px solid rgba(251,191,36,0.2); }
.sc-perf.c-weak { background: rgba(248,113,113,0.1); border: 1px solid rgba(248,113,113,0.2); }

/* Bars */
.bars-section { display: flex; flex-direction: column; gap: 0.5rem; }
.bar-row { display: flex; align-items: center; gap: 0.6rem; }
.bar-label { min-width: 70px; font-size: 0.75rem; color: #A2ADBA; font-weight: 600; }
.bar-track { flex: 1; height: 8px; border-radius: 4px; background: #192230; overflow: hidden; }
.bar-fill { height: 100%; border-radius: 4px; transition: width 0.5s ease; }
.bar-fill.c-great { background: #B9F34A; }
.bar-fill.c-good { background: #38bdf8; }
.bar-fill.c-ok { background: #fbbf24; }
.bar-fill.c-weak { background: #f87171; }
.bar-val { font-size: 0.75rem; font-weight: 700; color: #F2F5F8; min-width: 42px; text-align: right; }
.source-line { margin-top: 0.75rem; font-size: 0.6rem; color: #A2ADBA; text-align: right; }

/* Heroes */
.heroes-list { display: flex; flex-direction: column; gap: 0.4rem; }
.hero-row {
  display: flex; align-items: center; gap: 0.6rem; padding: 0.4rem 0.5rem;
  border-radius: 6px; background: #192230;
}
.hero-icon { width: 32px; height: 18px; object-fit: cover; border-radius: 3px; flex-shrink: 0; }
.hero-name { font-size: 0.8rem; font-weight: 600; color: #F2F5F8; min-width: 120px; }
.hero-games { font-size: 0.7rem; color: #A2ADBA; min-width: 60px; text-align: right; }
.hero-bar { flex: 1; height: 6px; border-radius: 3px; background: rgba(255,255,255,0.05); overflow: hidden; min-width: 60px; }
.hero-bar-fill { height: 100%; border-radius: 3px; }
.wr-pos { background: #B9F34A; }
.wr-neg { background: #f87171; }
.hero-pct { font-size: 0.7rem; font-weight: 700; min-width: 36px; text-align: right; }
.txt-pos { color: #B9F34A; }
.txt-neg { color: #f87171; }

/* Timeline */
.timeline { display: flex; flex-direction: column; padding-left: 0.75rem; }
.tl-item {
  display: flex; gap: 1rem; padding: 0.6rem 0; padding-left: 1.25rem;
  border-left: 2px solid #293241; position: relative;
}
.tl-item.current { border-left-color: rgba(185,243,74,0.3); }
.tl-dot {
  position: absolute; left: -6px; top: 0.9rem; width: 10px; height: 10px;
  border-radius: 50%; background: #293241; border: 2px solid #131923;
}
.tl-dot.active { background: #B9F34A; box-shadow: 0 0 6px rgba(185,243,74,0.4); }
.tl-body { flex: 1; }
.tl-head { display: flex; align-items: center; gap: 0.5rem; flex-wrap: wrap; }
.tl-logo { width: 22px; height: 22px; object-fit: contain; }
.tl-team { font-weight: 700; font-size: 0.88rem; color: #F2F5F8; }
.tl-ev {
  font-size: 0.6rem; font-weight: 700; text-transform: uppercase;
  padding: 0.08rem 0.35rem; border-radius: 3px;
}
.ev-joined { color: #B9F34A; background: rgba(185,243,74,0.1); }
.ev-left { color: #f87171; background: rgba(248,113,113,0.1); }
.ev-benched { color: #f59e0b; background: rgba(245,158,11,0.1); }
.ev-transferred { color: #38bdf8; background: rgba(56,189,248,0.1); }
.ev-retired { color: #A2ADBA; background: rgba(162,173,186,0.08); }
.ev-loan { color: #c084fc; background: rgba(192,132,252,0.1); }
.ev-stand_in { color: #fbbf24; background: rgba(251,191,36,0.1); }
.tl-meta { font-size: 0.75rem; color: #A2ADBA; margin-top: 0.1rem; }
.tl-role { margin-left: 0.5rem; color: #B9F34A; font-weight: 600; }

/* Info sidebar */
.info-dl { margin: 0; }
.info-row {
  display: flex; justify-content: space-between; align-items: center;
  padding: 0.5rem 0; border-bottom: 1px solid rgba(41,50,65,0.5);
}
.info-row:last-child { border-bottom: none; }
.info-row dt { font-size: 0.75rem; color: #A2ADBA; font-weight: 600; }
.info-row dd { font-size: 0.8rem; color: #F2F5F8; font-weight: 600; margin: 0; }
.nat-cell { display: flex; align-items: center; gap: 0.25rem; }

/* Social */
.social-list { display: flex; flex-direction: column; gap: 0.35rem; }
.social-item {
  display: flex; align-items: center; gap: 0.5rem; padding: 0.5rem 0.6rem;
  border-radius: 6px; background: #192230; border: 1px solid #293241;
  text-decoration: none; color: #A2ADBA; font-size: 0.8rem; font-weight: 600; transition: all 0.2s;
}
.social-item:hover { background: #1e2a3a; color: #F2F5F8; }
.soc-icon { width: 18px; height: 18px; flex-shrink: 0; }
.soc-twitter:hover { color: #F2F5F8; }
.soc-instagram:hover { color: #e1306c; }
.soc-twitch:hover { color: #9146ff; }
.soc-steam:hover { color: #66c0f4; }

/* Ad */
.ad-slot {
  height: 250px; border-radius: 10px; background: #131923;
  border: 1px dashed #293241; display: flex; align-items: center; justify-content: center;
}
.ad-slot span { font-size: 0.7rem; color: #293241; text-transform: uppercase; letter-spacing: 0.05em; }

/* Loading / Empty */
.loading-state { padding: 2rem 0; }
.skeleton-hero { height: 200px; border-radius: 14px; background: #131923; animation: pulse 1.5s infinite; margin-bottom: 1.5rem; }
.skeleton-grid { display: grid; grid-template-columns: repeat(3, 1fr); gap: 0.75rem; }
.skeleton-card { height: 80px; border-radius: 8px; background: #192230; animation: pulse 1.5s infinite; }
@keyframes pulse { 0%, 100% { opacity: 0.4; } 50% { opacity: 0.7; } }

.empty-state { text-align: center; padding: 4rem 1rem; }
.empty-state h2 { color: #F2F5F8; font-size: 1.5rem; margin-bottom: 0.5rem; }
.empty-state p { color: #A2ADBA; }
.back-link { display: inline-block; margin-top: 1rem; color: #B9F34A; text-decoration: none; font-weight: 600; }
.back-link:hover { text-decoration: underline; }

/* Responsive */
@media (max-width: 900px) {
  .two-col { grid-template-columns: 1fr; }
  .col-side { order: -1; }
}
@media (max-width: 640px) {
  .hero-inner { flex-direction: column; align-items: flex-start; padding: 1.5rem 1.25rem; }
  .hero-name-row h1 { font-size: 1.5rem; }
  .hero-avatar { width: 80px; height: 80px; }
  .hero-team { width: 100%; }
  .rating-row { flex-direction: column; }
  .rating-box { min-width: unset; }
  .stats-grid { grid-template-columns: repeat(3, 1fr); }
  .bar-label { min-width: 55px; font-size: 0.65rem; }
  .tab-btn { padding: 0.65rem 0.9rem; font-size: 0.75rem; }
}
</style>
