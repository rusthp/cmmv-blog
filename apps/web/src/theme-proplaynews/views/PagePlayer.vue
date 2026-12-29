<template>
  <div class="player-page">
    <div v-if="loading" class="loading-state">
      <div class="skeleton-hero"></div>
      <div class="skeleton-grid">
        <div v-for="n in 6" :key="n" class="skeleton-card"></div>
      </div>
    </div>

    <div v-else-if="!player" class="empty-state">
      <h2>Jogador não encontrado</h2>
      <p>O jogador que você procura não existe ou foi removido.</p>
      <a href="/jogadores" class="back-link">&larr; Ver todos os jogadores</a>
    </div>

    <div v-else class="player-content">
      <!-- Hero Banner -->
      <div class="hero-banner">
        <div class="hero-bg-gradient"></div>
        <div class="hero-layout">
          <div class="hero-photo-col">
            <div class="hero-photo">
              <img v-if="player.imageUrl" :src="player.imageUrl" :alt="player.nickname" @error="player.imageUrl = ''" />
              <div v-else class="photo-placeholder">
                <svg viewBox="0 0 120 140" fill="none"><circle cx="60" cy="45" r="22" fill="#293241"/><ellipse cx="60" cy="110" rx="35" ry="28" fill="#293241"/></svg>
              </div>
            </div>
          </div>
          <div class="hero-info-col">
            <div class="hero-name-block">
              <h1>
                <img v-if="player.nationality" :src="`https://flagcdn.com/28x21/${player.nationality.toLowerCase()}.png`" :alt="player.nationality" class="flag-icon" />
                <span v-if="player.firstName">{{ player.firstName }} </span>
                <span class="nick">"{{ player.nickname }}"</span>
                <span v-if="player.lastName"> {{ player.lastName }}</span>
              </h1>
              <span v-if="player.status === 'active'" class="verified-badge" title="Jogador ativo">
                <svg width="22" height="22" viewBox="0 0 24 24" fill="#B9F34A"><path d="M12 2l3.09 1.26L18.18 2l1.82 2.82L23 6.18l-1.26 3.09L23 12.36l-1.26 3.09L23 18.54l-2.82 1.82L18.18 23l-3.09-1.26L12 23l-3.09-1.26L5.82 23l-1.82-2.82L1 18.54l1.26-3.09L1 12.36l1.26-3.09L1 6.18l2.82-1.82L5.82 2l3.09 1.26z"/><path d="M10 15.5l-3.5-3.5 1.41-1.41L10 12.67l5.59-5.59L17 8.5z" fill="#0B0E13"/></svg>
              </span>
            </div>
            <div class="hero-team-name" v-if="player.currentTeamName">
              <a :href="'/time/' + teamSlug">{{ player.currentTeamName }}</a>
            </div>
            <div class="hero-meta-row">
              <a v-if="player.currentTeamLogo" :href="'/time/' + teamSlug" class="hero-team-badge">
                <img :src="player.currentTeamLogo" :alt="player.currentTeamName" @error="player.currentTeamLogo = ''" />
              </a>
              <span v-if="playerEffectiveRole" class="role-badge">{{ displayRole(player.game, playerEffectiveRole) }}</span>
              <span v-if="player.secondaryRole" class="role-badge role-alt">{{ displayRole(player.game, player.secondaryRole) }}</span>
              <span class="meta-text" v-if="player.nationality || player.birthday">
                <img v-if="player.nationality" :src="`https://flagcdn.com/20x15/${player.nationality.toLowerCase()}.png`" class="flag-sm" />
                <template v-if="player.nationality">{{ countryName(player.nationality) }}</template>
                <template v-if="player.nationality && player.birthday"> | </template>
                <template v-if="player.birthday">{{ formatAge(player.birthday) }} anos</template>
              </span>
            </div>
          </div>
          <div class="hero-actions-col">
            <button class="btn-share" @click="sharePlayer">
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M4 12v8a2 2 0 002 2h12a2 2 0 002-2v-8M16 6l-4-4-4 4M12 2v13"/></svg>
              Compartilhar
            </button>
            <button class="btn-fav" @click="toggleFavorite">
              <svg width="16" height="16" viewBox="0 0 24 24" :fill="isFavorited ? '#fbbf24' : 'none'" stroke="currentColor" stroke-width="2"><polygon points="12 2 15.09 8.26 22 9.27 17 14.14 18.18 21.02 12 17.77 5.82 21.02 7 14.14 2 9.27 8.91 8.26 12 2"/></svg>
              Favoritar
            </button>
          </div>
        </div>
      </div>

      <!-- Tab Bar -->
      <div class="tab-bar">
        <button class="tab-btn" :class="{ active: activeTab === 'overview' }" @click="activeTab = 'overview'">
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="12" cy="8" r="5"/><path d="M20 21a8 8 0 00-16 0"/></svg>
          Visão Geral
        </button>
        <button v-if="latestStats" class="tab-btn" :class="{ active: activeTab === 'stats' }" @click="activeTab = 'stats'">
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect x="3" y="12" width="4" height="9"/><rect x="10" y="7" width="4" height="14"/><rect x="17" y="3" width="4" height="18"/></svg>
          Estatísticas
        </button>
        <button v-if="history.length > 0" class="tab-btn" :class="{ active: activeTab === 'teams' }" @click="activeTab = 'teams'">
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M17 21v-2a4 4 0 00-4-4H5a4 4 0 00-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M23 21v-2a4 4 0 00-3-3.87M16 3.13a4 4 0 010 7.75"/></svg>
          Times
        </button>
        <button v-if="topHeroes.length > 0" class="tab-btn" :class="{ active: activeTab === 'heroes' }" @click="activeTab = 'heroes'">
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z"/></svg>
          {{ player.game === 'dota2' ? 'Heróis' : player.game === 'valorant' ? 'Agentes' : 'Campeões' }}
        </button>
        <button class="tab-btn" :class="{ active: activeTab === 'matches' }" @click="activeTab = 'matches'; loadMatches()">
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect x="2" y="7" width="20" height="14" rx="2"/><path d="M16 7V5a2 2 0 00-2-2h-4a2 2 0 00-2 2v2"/><line x1="12" y1="11" x2="12" y2="17"/><line x1="9" y1="14" x2="15" y2="14"/></svg>
          Partidas
        </button>
        <button class="tab-btn" :class="{ active: activeTab === 'tournaments' }" @click="activeTab = 'tournaments'; loadTournaments()">
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M6 9H4.5a2.5 2.5 0 010-5H6"/><path d="M18 9h1.5a2.5 2.5 0 000-5H18"/><path d="M4 22h16"/><path d="M10 22V8a4 4 0 014 0v14"/><path d="M8 22V14a6 6 0 0112 0v8"/></svg>
          Conquistas
        </button>
        <button class="tab-btn" :class="{ active: activeTab === 'news' }" @click="activeTab = 'news'; loadNews()">
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M19 20H5a2 2 0 01-2-2V6a2 2 0 012-2h10a2 2 0 012 2v1m2 13a2 2 0 01-2-2V7m2 13a2 2 0 002-2V9a2 2 0 00-2-2h-2"/></svg>
          Notícias
        </button>
      </div>

      <div class="two-col">
        <div class="col-main">
          <!-- TAB: Overview -->
          <template v-if="activeTab === 'overview'">
            <div v-if="latestStats" class="card">
              <div class="card-head">
                <h2 class="card-title"><span class="card-icon">&#128202;</span> Estatísticas Principais</h2>
                <span class="card-badge" v-if="latestStats.matchesPlayed || latestStats.mapsPlayed">{{ latestStats.matchesPlayed ? latestStats.matchesPlayed + ' partidas' : latestStats.mapsPlayed + ' mapas' }}</span>
              </div>
              <div class="stat-boxes">
                <div class="stat-box" v-if="latestStats.rating">
                  <span class="sb-label">{{ latestStats.dataSource === 'hltv' ? 'Rating 3.0' : 'Rating 2.0' }}</span>
                  <span class="sb-value" :class="perfColor(latestStats.rating, 'rating')">{{ latestStats.rating }}</span>
                </div>
                <div class="stat-box" v-if="latestStats.kd || (latestStats.totalKills && latestStats.totalDeaths)">
                  <span class="sb-label">K/D</span>
                  <span class="sb-value" :class="perfColor(latestStats.kd || (latestStats.totalKills / Math.max(latestStats.totalDeaths, 1)), 'kd')">{{ latestStats.kd || (latestStats.totalKills / Math.max(latestStats.totalDeaths, 1)).toFixed(2) }}</span>
                </div>
                <div class="stat-box" v-if="latestStats.adr">
                  <span class="sb-label">ADR</span>
                  <span class="sb-value" :class="perfColor(latestStats.adr, 'adr')">{{ latestStats.adr }}</span>
                </div>
                <div class="stat-box" v-if="latestStats.headshotPct">
                  <span class="sb-label">Headshot %</span>
                  <span class="sb-value" :class="perfColor(latestStats.headshotPct, 'hs')">{{ latestStats.headshotPct }}%</span>
                </div>
                <div class="stat-box" v-if="latestStats.winRate">
                  <span class="sb-label">Win Rate</span>
                  <span class="sb-value" :class="perfColor(latestStats.winRate, 'wr')">{{ latestStats.winRate }}%</span>
                </div>
                <div class="stat-box" v-if="latestStats.kda">
                  <span class="sb-label">KDA</span>
                  <span class="sb-value" :class="perfColor(latestStats.kda, 'kda')">{{ latestStats.kda }}</span>
                </div>
                <div class="stat-box" v-if="latestStats.goldPerMin">
                  <span class="sb-label">GPM</span>
                  <span class="sb-value" :class="perfColor(latestStats.goldPerMin, 'gpm')">{{ latestStats.goldPerMin }}</span>
                </div>
                <div class="stat-box" v-if="latestStats.kast">
                  <span class="sb-label">KAST</span>
                  <span class="sb-value" :class="perfColor(latestStats.kast, 'kast')">{{ latestStats.kast }}%</span>
                </div>
              </div>
              <div v-if="latestStats.dataSource && latestStats.dataSource !== 'derived'" class="source-line">
                Fonte: {{ sourceLabel(latestStats.dataSource) }}
              </div>
            </div>
            <div v-else class="card card-muted">
              <h2 class="card-title"><span class="card-icon">&#128202;</span> Estatísticas Principais</h2>
              <p class="muted-msg">Estatísticas ainda não disponíveis para este jogador.</p>
            </div>

            <!-- Radar Chart -->
            <div v-if="radarAxes.length >= 3" class="card">
              <div class="card-head">
                <h2 class="card-title"><span class="card-icon">&#128302;</span> Perfil de Habilidades</h2>
              </div>
              <div class="radar-container">
                <svg viewBox="0 0 300 310" class="radar-svg">
                  <polygon v-for="level in [1, 0.75, 0.5, 0.25]" :key="level"
                    :points="radarAxes.map((_, i) => radarPoint(150, 150, 105 * level, i, radarAxes.length)).map(p => p.join(',')).join(' ')"
                    fill="none" stroke="#293241" stroke-width="1" />
                  <line v-for="(_, i) in radarAxes" :key="'axis-'+i"
                    x1="150" y1="150"
                    :x2="radarPoint(150, 150, 105, i, radarAxes.length)[0]"
                    :y2="radarPoint(150, 150, 105, i, radarAxes.length)[1]"
                    stroke="#293241" stroke-width="1" />
                  <polygon
                    :points="radarAxes.map((a, i) => radarPoint(150, 150, 105 * a.normalized, i, radarAxes.length)).map(p => p.join(',')).join(' ')"
                    fill="rgba(185,243,74,0.15)" stroke="#B9F34A" stroke-width="2" />
                  <circle v-for="(a, i) in radarAxes" :key="'dot-'+i"
                    :cx="radarPoint(150, 150, 105 * a.normalized, i, radarAxes.length)[0]"
                    :cy="radarPoint(150, 150, 105 * a.normalized, i, radarAxes.length)[1]"
                    r="4" fill="#B9F34A" />
                  <text v-for="(a, i) in radarAxes" :key="'lbl-'+i"
                    :x="radarPoint(150, 150, 128, i, radarAxes.length)[0]"
                    :y="radarPoint(150, 150, 128, i, radarAxes.length)[1]"
                    text-anchor="middle" dominant-baseline="central"
                    class="radar-label">{{ a.label }}</text>
                  <text v-for="(a, i) in radarAxes" :key="'val-'+i"
                    :x="radarPoint(150, 150, 128, i, radarAxes.length)[0]"
                    :y="radarPoint(150, 150, 128, i, radarAxes.length)[1] + 13"
                    text-anchor="middle" dominant-baseline="central"
                    class="radar-value">{{ a.display }}</text>
                </svg>
                <p class="radar-legend">{{ radarIsHltv ? 'Escala 0–100 · Fonte: HLTV · Média pro ≈ 50' : 'Valores normalizados por referência profissional' }}</p>
              </div>
            </div>

            <!-- Recent Matches Preview -->
            <div v-if="overviewMatches.length > 0" class="card">
              <div class="card-head">
                <h2 class="card-title"><span class="card-icon">&#9876;</span> Partidas Recentes</h2>
                <button class="see-all" @click="activeTab = 'matches'; loadMatches()">Ver tudo &rarr;</button>
              </div>
              <div class="matches-list">
                <div v-for="m in overviewMatches" :key="m.id" class="match-row match-row-compact">
                  <div class="match-teams" v-if="m.opponents.length >= 2">
                    <div class="match-team" :class="{ 'match-winner': m.winnerId === m.opponents[0]?.id }">
                      <img v-if="m.opponents[0]?.imageUrl" :src="m.opponents[0].imageUrl" class="match-team-logo" @error="($event.target as HTMLImageElement).style.display='none'" />
                      <span class="match-team-name">{{ m.opponents[0]?.acronym || m.opponents[0]?.name }}</span>
                    </div>
                    <div class="match-score">
                      <span class="score-num" :class="{ 'score-win': getScore(m, 0) > getScore(m, 1) }">{{ getScore(m, 0) }}</span>
                      <span class="score-sep">:</span>
                      <span class="score-num" :class="{ 'score-win': getScore(m, 1) > getScore(m, 0) }">{{ getScore(m, 1) }}</span>
                    </div>
                    <div class="match-team" :class="{ 'match-winner': m.winnerId === m.opponents[1]?.id }">
                      <span class="match-team-name">{{ m.opponents[1]?.acronym || m.opponents[1]?.name }}</span>
                      <img v-if="m.opponents[1]?.imageUrl" :src="m.opponents[1].imageUrl" class="match-team-logo" @error="($event.target as HTMLImageElement).style.display='none'" />
                    </div>
                  </div>
                  <div class="match-compact-meta">
                    <span class="match-tour-name">{{ m.tournamentName }}</span>
                    <span class="match-date">{{ formatMatchDate(m.beginAt) }}</span>
                  </div>
                </div>
              </div>
            </div>

            <!-- Career Timeline (last 3) -->
            <div v-if="history.length > 0" class="card">
              <div class="card-head">
                <h2 class="card-title"><span class="card-icon">&#128188;</span> Carreira Recente</h2>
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
                      <template v-if="hasReliableDate(h)">
                        {{ formatDate(h.joinDate) }}
                        <template v-if="h.leaveDate"> — {{ formatDate(h.leaveDate) }}</template>
                        <template v-else> — Presente</template>
                      </template>
                      <template v-else>
                        <template v-if="h.leaveDate">{{ formatDate(h.leaveDate) }}</template>
                        <template v-else>Presente</template>
                      </template>
                      <span v-if="h.role" class="tl-role">{{ displayRole(player.game, h.role) }}</span>
                    </div>
                  </div>
                </div>
              </div>
            </div>

            <!-- Bio -->
            <div v-if="player.bio" class="card">
              <h2 class="card-title"><span class="card-icon">&#128214;</span> Sobre a Carreira</h2>
              <p class="bio-text">{{ player.bio }}</p>
            </div>
          </template>

          <!-- TAB: Stats -->
          <template v-if="activeTab === 'stats' && latestStats">
            <div class="card">
              <div class="card-head">
                <h2 class="card-title"><span class="card-icon">&#128202;</span> Estatísticas Detalhadas</h2>
                <span class="card-badge" v-if="latestStats.matchesPlayed">{{ latestStats.matchesPlayed }} partidas</span>
              </div>
              <div class="stat-boxes">
                <div class="stat-box" v-if="latestStats.winRate">
                  <span class="sb-label">Win Rate</span>
                  <span class="sb-value" :class="perfColor(latestStats.winRate, 'wr')">{{ latestStats.winRate }}%</span>
                </div>
                <div class="stat-box" v-if="latestStats.kda">
                  <span class="sb-label">KDA</span>
                  <span class="sb-value" :class="perfColor(latestStats.kda, 'kda')">{{ latestStats.kda }}</span>
                </div>
                <div class="stat-box" v-if="latestStats.rating">
                  <span class="sb-label">Rating</span>
                  <span class="sb-value" :class="perfColor(latestStats.rating, 'rating')">{{ latestStats.rating }}</span>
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
              <h2 class="card-title"><span class="card-icon">&#128101;</span> Histórico de Times</h2>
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
                      <template v-if="hasReliableDate(h)">
                        {{ formatDate(h.joinDate) }}
                        <template v-if="h.leaveDate"> — {{ formatDate(h.leaveDate) }}</template>
                        <template v-else> — Presente</template>
                      </template>
                      <template v-else>
                        <template v-if="h.leaveDate">{{ formatDate(h.leaveDate) }}</template>
                        <template v-else>Presente</template>
                      </template>
                      <span v-if="h.role" class="tl-role">{{ displayRole(player.game, h.role) }}</span>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </template>

          <!-- TAB: Matches -->
          <template v-if="activeTab === 'matches'">
            <div class="card">
              <h2 class="card-title"><span class="card-icon">&#9876;</span> Partidas Recentes</h2>
              <div v-if="matchesLoading" class="muted-msg">Carregando partidas...</div>
              <div v-else-if="playerMatches.length === 0" class="muted-msg">Nenhuma partida encontrada.</div>
              <div v-else class="matches-list">
                <div v-for="m in playerMatches" :key="m.id" class="match-row">
                  <div class="match-tournament">
                    <img v-if="m.tournamentImage" :src="m.tournamentImage" class="match-tour-icon" @error="($event.target as HTMLImageElement).style.display='none'" />
                    <span class="match-tour-name">{{ m.tournamentName }}{{ m.tournamentStage ? ' — ' + m.tournamentStage : '' }}</span>
                    <span class="match-type-badge">{{ matchTypeLabel(m.matchType, m.numberOfGames) }}</span>
                  </div>
                  <div class="match-teams" v-if="m.opponents.length >= 2">
                    <div class="match-team" :class="{ 'match-winner': m.winnerId === m.opponents[0]?.id }">
                      <img v-if="m.opponents[0]?.imageUrl" :src="m.opponents[0].imageUrl" class="match-team-logo" @error="($event.target as HTMLImageElement).style.display='none'" />
                      <span class="match-team-name">{{ m.opponents[0]?.acronym || m.opponents[0]?.name }}</span>
                    </div>
                    <div class="match-score">
                      <span class="score-num" :class="{ 'score-win': getScore(m, 0) > getScore(m, 1) }">{{ getScore(m, 0) }}</span>
                      <span class="score-sep">:</span>
                      <span class="score-num" :class="{ 'score-win': getScore(m, 1) > getScore(m, 0) }">{{ getScore(m, 1) }}</span>
                    </div>
                    <div class="match-team" :class="{ 'match-winner': m.winnerId === m.opponents[1]?.id }">
                      <span class="match-team-name">{{ m.opponents[1]?.acronym || m.opponents[1]?.name }}</span>
                      <img v-if="m.opponents[1]?.imageUrl" :src="m.opponents[1].imageUrl" class="match-team-logo" @error="($event.target as HTMLImageElement).style.display='none'" />
                    </div>
                  </div>
                  <div class="match-maps" v-if="m.games && m.games.length > 0">
                    <span v-for="g in m.games.filter((x: any) => x.map)" :key="g.id" class="map-tag">{{ g.map }}</span>
                  </div>
                  <div class="match-date">{{ formatMatchDate(m.beginAt) }}</div>
                </div>
              </div>
            </div>
          </template>

          <!-- TAB: Tournaments/Achievements -->
          <template v-if="activeTab === 'tournaments'">
            <div class="card">
              <h2 class="card-title"><span class="card-icon">&#127942;</span> Conquistas &amp; Torneios</h2>
              <div v-if="tournamentsLoading" class="muted-msg">Carregando torneios...</div>
              <div v-else-if="playerTournaments.length === 0" class="muted-msg">Nenhum torneio encontrado.</div>
              <div v-else class="tournaments-list">
                <div v-for="t in playerTournaments" :key="t.id" class="tournament-row">
                  <div class="tour-info">
                    <img v-if="t.leagueImage" :src="t.leagueImage" class="tour-icon" @error="($event.target as HTMLImageElement).style.display='none'" />
                    <div class="tour-details">
                      <span class="tour-name">{{ t.serieFullName || t.leagueName || t.name }}</span>
                      <span class="tour-meta">
                        <span v-if="t.name && t.serieFullName" class="tour-serie">{{ t.name }}</span>
                        <span v-if="t.tier" class="tier-badge" :class="'tier-' + t.tier">{{ tierLabel(t.tier) }}</span>
                      </span>
                    </div>
                  </div>
                  <div class="tour-dates">{{ formatTournamentDates(t.beginAt, t.endAt) }}</div>
                  <div class="tour-prize" v-if="t.prizepool">{{ formatPrizePool(t.prizepool) }}</div>
                </div>
              </div>
            </div>
          </template>

          <!-- TAB: Heroes/Agents -->
          <template v-if="activeTab === 'heroes'">
            <div class="card">
              <h2 class="card-title"><span class="card-icon">&#128737;</span> {{ player.game === 'dota2' ? 'Heróis Mais Jogados' : player.game === 'valorant' ? 'Agentes Favoritos' : 'Campeões Favoritos' }}</h2>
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

          <!-- TAB: News -->
          <template v-if="activeTab === 'news'">
            <div class="card">
              <h2 class="card-title"><span class="card-icon">&#128240;</span> Notícias Relacionadas</h2>
              <div v-if="newsLoading" class="muted-msg">Carregando notícias...</div>
              <div v-else-if="relatedNews.length === 0" class="muted-msg">Nenhuma notícia encontrada para {{ player.nickname }}.</div>
              <div v-else class="news-list">
                <a v-for="post in relatedNews" :key="post.id" :href="'/' + post.slug" class="news-item">
                  <img v-if="post.image" :src="post.image" :alt="post.title" class="news-thumb" @error="($event.target as HTMLImageElement).style.display='none'" />
                  <div class="news-info">
                    <span class="news-title">{{ post.title }}</span>
                    <span class="news-date">{{ formatNewsDate(post.publishDate || post.createdAt) }}</span>
                  </div>
                </a>
              </div>
            </div>
          </template>
        </div>

        <!-- Sidebar -->
        <div class="col-side">
          <div class="card">
            <h3 class="card-title-sm"><span class="card-icon">&#8505;</span> Sobre o Jogador</h3>
            <dl class="info-dl">
              <div v-if="player.firstName || player.lastName" class="info-row">
                <dt>Nome Real</dt>
                <dd>{{ player.firstName }} {{ player.lastName }}</dd>
              </div>
              <div v-if="player.nickname" class="info-row">
                <dt>Apelido</dt>
                <dd>{{ player.nickname }}</dd>
              </div>
              <div v-if="player.nationality" class="info-row">
                <dt>Nacionalidade</dt>
                <dd class="nat-cell">
                  <img :src="`https://flagcdn.com/20x15/${player.nationality.toLowerCase()}.png`" :alt="player.nationality" class="flag-sm" />
                  {{ countryName(player.nationality) }}
                </dd>
              </div>
              <div v-if="player.birthday" class="info-row">
                <dt>Idade</dt>
                <dd>{{ formatAge(player.birthday) }} anos ({{ player.birthday }})</dd>
              </div>
              <div v-if="playerEffectiveRole" class="info-row">
                <dt>Função</dt>
                <dd class="role-cell">
                  <span class="role-badge role-sm">{{ displayRole(player.game, playerEffectiveRole) }}</span>
                  <span v-if="player.secondaryRole" class="role-badge role-sm role-alt">{{ displayRole(player.game, player.secondaryRole) }}</span>
                </dd>
              </div>
              <div v-if="player.currentTeamName" class="info-row">
                <dt>Equipe Atual</dt>
                <dd class="team-cell">
                  <img v-if="player.currentTeamLogo" :src="player.currentTeamLogo" :alt="player.currentTeamName" class="team-sm" @error="player.currentTeamLogo = ''" />
                  <a :href="'/time/' + teamSlug">{{ player.currentTeamName }}</a>
                </dd>
              </div>
              <div v-if="player.game" class="info-row">
                <dt>Jogo</dt>
                <dd><span class="game-badge">{{ gameLabel(player.game) }}</span></dd>
              </div>
              <div class="info-row">
                <dt>Status</dt>
                <dd><span class="status-pill st-sm" :class="'st-' + player.status">{{ statusLabel(player.status) }}</span></dd>
              </div>
            </dl>
          </div>

          <div v-if="socialLinks.length > 0" class="card">
            <h3 class="card-title-sm"><span class="card-icon">&#127760;</span> Redes Sociais</h3>
            <div class="social-icons">
              <a v-for="link in socialLinks" :key="link.platform" :href="link.url" target="_blank" rel="noopener noreferrer" class="soc-btn" :class="'soc-' + link.platform" :title="link.label">
                <svg v-if="link.platform === 'twitter'" viewBox="0 0 24 24"><path fill="currentColor" d="M18.244 2.25h3.308l-7.227 8.26 8.502 11.24H16.17l-5.214-6.817L4.99 21.75H1.68l7.73-8.835L1.254 2.25H8.08l4.713 6.231zm-1.161 17.52h1.833L7.084 4.126H5.117z"/></svg>
                <svg v-else-if="link.platform === 'twitch'" viewBox="0 0 24 24"><path fill="currentColor" d="M11.571 4.714h1.715v5.143H11.57zm4.715 0H18v5.143h-1.714zM6 0L1.714 4.286v15.428h5.143V24l4.286-4.286h3.428L22.286 12V0zm14.571 11.143l-3.428 3.428h-3.429l-3 3v-3H6.857V1.714h13.714z"/></svg>
                <svg v-else-if="link.platform === 'youtube'" viewBox="0 0 24 24"><path fill="currentColor" d="M23.498 6.186a3.016 3.016 0 00-2.122-2.136C19.505 3.545 12 3.545 12 3.545s-7.505 0-9.377.505A3.017 3.017 0 00.502 6.186C0 8.07 0 12 0 12s0 3.93.502 5.814a3.016 3.016 0 002.122 2.136c1.871.505 9.376.505 9.376.505s7.505 0 9.377-.505a3.015 3.015 0 002.122-2.136C24 15.93 24 12 24 12s0-3.93-.502-5.814zM9.545 15.568V8.432L15.818 12l-6.273 3.568z"/></svg>
                <svg v-else-if="link.platform === 'instagram'" viewBox="0 0 24 24"><path fill="currentColor" d="M12 2.163c3.204 0 3.584.012 4.85.07 3.252.148 4.771 1.691 4.919 4.919.058 1.265.069 1.645.069 4.849 0 3.205-.012 3.584-.069 4.849-.149 3.225-1.664 4.771-4.919 4.919-1.266.058-1.644.07-4.85.07-3.204 0-3.584-.012-4.849-.07-3.26-.149-4.771-1.699-4.919-4.92-.058-1.265-.07-1.644-.07-4.849 0-3.204.013-3.583.07-4.849.149-3.227 1.664-4.771 4.919-4.919 1.266-.057 1.645-.069 4.849-.069zM12 0C8.741 0 8.333.014 7.053.072 2.695.272.273 2.69.073 7.052.014 8.333 0 8.741 0 12c0 3.259.014 3.668.072 4.948.2 4.358 2.618 6.78 6.98 6.98C8.333 23.986 8.741 24 12 24c3.259 0 3.668-.014 4.948-.072 4.354-.2 6.782-2.618 6.979-6.98.059-1.28.073-1.689.073-4.948 0-3.259-.014-3.667-.072-4.947-.196-4.354-2.617-6.78-6.979-6.98C15.668.014 15.259 0 12 0zm0 5.838a6.162 6.162 0 100 12.324 6.162 6.162 0 000-12.324zM12 16a4 4 0 110-8 4 4 0 010 8zm6.406-11.845a1.44 1.44 0 100 2.881 1.44 1.44 0 000-2.881z"/></svg>
                <svg v-else-if="link.platform === 'steam'" viewBox="0 0 24 24"><path fill="currentColor" d="M11.979 0C5.678 0 .511 4.86.022 11.037l6.432 2.658c.545-.371 1.203-.59 1.912-.59.063 0 .125.004.188.006l2.861-4.142V8.91c0-2.495 2.028-4.524 4.524-4.524 2.494 0 4.524 2.031 4.524 4.527s-2.03 4.525-4.524 4.525h-.105l-4.076 2.911c0 .052.004.105.004.159 0 1.875-1.515 3.396-3.39 3.396-1.635 0-3.016-1.173-3.331-2.727L.436 15.27C1.862 20.307 6.486 24 11.979 24c6.627 0 12.001-5.373 12.001-12S18.606 0 11.979 0z"/></svg>
                <svg v-else viewBox="0 0 24 24"><path fill="currentColor" d="M10 13a5 5 0 007.54.54l3-3a5 5 0 00-7.07-7.07l-1.72 1.71M14 11a5 5 0 00-7.54-.54l-3 3a5 5 0 007.07 7.07l1.71-1.71"/></svg>
              </a>
            </div>
          </div>

          <div class="ad-slot">
            <span>Espaço Publicitário</span>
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
const isFavorited = ref(false);
const relatedNews = ref<any[]>([]);
const newsLoading = ref(false);
const playerMatches = ref<any[]>([]);
const matchesLoading = ref(false);
const playerTournaments = ref<any[]>([]);
const tournamentsLoading = ref(false);

const latestStats = computed(() => {
  if (!stats.value || stats.value.length === 0) return null;
  const priority = ['cito', 'riot', 'opendota', 'vlr', 'hltv', 'derived'];
  const periods = ['all_time', 'current_season', 'last_3_months'];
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

const overviewMatches = computed(() => playerMatches.value.slice(0, 5));

const radarAxes = computed(() => {
  const s = latestStats.value;
  if (!s) return [];
  const axes: { label: string; normalized: number; display: string }[] = [];

  // Prefer HLTV radar scores (0-100 scale) from mapStatsJson or agentStatsJson
  let hltvScores: any = null;
  const radarSource = s.mapStatsJson || s.agentStatsJson;
  if (radarSource) {
    try {
      hltvScores = typeof radarSource === 'string' ? JSON.parse(radarSource) : radarSource;
    } catch {}
  }

  if (hltvScores && hltvScores.firepower != null) {
    const labels: [string, string][] = [
      ['firepower', 'Firepower'],
      ['opening', 'Opening'],
      ['sniping', 'Sniping'],
      ['utility', 'Utilidade'],
      ['trading', 'Trading'],
      ['closing', 'Closing'],
    ];
    for (const [key, label] of labels) {
      const v = hltvScores[key];
      if (v != null) axes.push({ label, normalized: Math.min(v / 100, 1), display: String(v) });
    }
    return axes;
  }

  // Fallback: generic stats
  if (s.headshotPct) axes.push({ label: 'Mira', normalized: Math.min(s.headshotPct / 70, 1), display: s.headshotPct + '%' });
  if (s.openingKillPct) axes.push({ label: 'Entry', normalized: Math.min(s.openingKillPct / 30, 1), display: s.openingKillPct + '%' });
  if (s.clutchPct) axes.push({ label: 'Clutch', normalized: Math.min(s.clutchPct / 25, 1), display: s.clutchPct + '%' });
  if (s.kast) axes.push({ label: 'KAST', normalized: Math.min(s.kast / 85, 1), display: s.kast + '%' });
  if (s.rating) axes.push({ label: 'Rating', normalized: Math.min(s.rating / 1.5, 1), display: String(s.rating) });
  if (s.adr) axes.push({ label: 'ADR', normalized: Math.min(s.adr / 100, 1), display: String(s.adr) });
  if (s.kd || (s.totalKills && s.totalDeaths)) {
    const kd = s.kd || (s.totalKills / Math.max(s.totalDeaths, 1));
    axes.push({ label: 'K/D', normalized: Math.min(kd / 1.5, 1), display: (typeof kd === 'number' ? kd.toFixed(2) : kd) });
  }
  if (s.killsPerRound) axes.push({ label: 'KPR', normalized: Math.min(s.killsPerRound / 1.0, 1), display: String(s.killsPerRound) });
  return axes.slice(0, 6);
});

const radarIsHltv = computed(() => {
  const s = latestStats.value;
  const src = s?.mapStatsJson || s?.agentStatsJson;
  if (!src) return false;
  try {
    const j = typeof src === 'string' ? JSON.parse(src) : src;
    return j?.firepower != null;
  } catch { return false; }
});

function radarPoint(cx: number, cy: number, r: number, i: number, total: number): [number, number] {
  const angle = (Math.PI * 2 * i) / total - Math.PI / 2;
  return [cx + r * Math.cos(angle), cy + r * Math.sin(angle)];
}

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

const COUNTRIES: Record<string, string> = {
  BR:'Brasil',US:'Estados Unidos',UA:'Ucrânia',RU:'Rússia',DK:'Dinamarca',SE:'Suécia',
  DE:'Alemanha',FR:'França',CA:'Canadá',KR:'Coreia do Sul',CN:'China',PL:'Polônia',
  FI:'Finlândia',NO:'Noruega',BA:'Bósnia',RS:'Sérvia',KZ:'Cazaquistão',TR:'Turquia',
  AR:'Argentina',CL:'Chile',MX:'México',ES:'Espanha',PT:'Portugal',GB:'Reino Unido',
  AU:'Austrália',JP:'Japão',PH:'Filipinas',ID:'Indonésia',MY:'Malásia',SG:'Singapura',
  TH:'Tailândia',VN:'Vietnã',TW:'Taiwan',IL:'Israel',LV:'Letônia',LT:'Lituânia',
  EE:'Estônia',CZ:'Tchéquia',SK:'Eslováquia',BG:'Bulgária',RO:'Romênia',HU:'Hungria',
  NL:'Holanda',BE:'Bélgica',AT:'Áustria',CH:'Suíça',IT:'Itália',GR:'Grécia',
  HR:'Croácia',CO:'Colômbia',PE:'Peru',UY:'Uruguai',PY:'Paraguai',VE:'Venezuela',
  MN:'Mongólia',IN:'Índia',NZ:'Nova Zelândia',
};

function countryName(code: string): string {
  return COUNTRIES[code?.toUpperCase()] || code?.toUpperCase() || '';
}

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

  if (s.matchesWon) items.push({ label: 'VITÓRIAS', value: String(s.matchesWon), color: 'c-ok', perf: `${s.matchesPlayed - s.matchesWon} derrotas` });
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
  player.value ? `Perfil de ${player.value.nickname} — stats, histórico de times e partidas no cenário competitivo de esports.` : ''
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

async function loadNews() {
  if (relatedNews.value.length > 0 || newsLoading.value || !player.value) return;
  newsLoading.value = true;
  try {
    const nick = player.value.nickname;
    const searchTerms = [nick];
    if (player.value.firstName) searchTerms.push(player.value.firstName);
    if (player.value.lastName) searchTerms.push(player.value.lastName);
    if (player.value.currentTeamName) searchTerms.push(player.value.currentTeamName);

    const allPosts: any[] = [];
    const seen = new Set<string>();

    for (const term of searchTerms) {
      const q = encodeURIComponent(term);
      const url = isSSR ? `${apiBase}/blog/posts?search=${q}&limit=20&status=published` : `/api/blog/posts?search=${q}&limit=20&status=published`;
      const res = await fetch(url);
      const json = await res.json();
      const result = json.result || json;
      const posts = result.data || result.posts || [];
      for (const p of posts) {
        if (!seen.has(p.id)) {
          seen.add(p.id);
          allPosts.push(p);
        }
      }
    }

    const lowerNick = nick.toLowerCase();
    const lowerFirst = (player.value.firstName || '').toLowerCase();
    const lowerLast = (player.value.lastName || '').toLowerCase();

    relatedNews.value = allPosts.filter((p: any) => {
      const title = (p.title || '').toLowerCase();
      const content = (p.content || p.description || '').toLowerCase();
      const text = title + ' ' + content;
      if (text.includes(lowerNick)) return true;
      if (lowerFirst.length > 2 && lowerLast.length > 2 && text.includes(lowerFirst) && text.includes(lowerLast)) return true;
      return false;
    }).slice(0, 10);
  } catch {
    relatedNews.value = [];
  } finally {
    newsLoading.value = false;
  }
}

async function loadMatches() {
  if (playerMatches.value.length > 0 || matchesLoading.value || !player.value) return;
  matchesLoading.value = true;
  try {
    const slug = encodeURIComponent(player.value.slug);
    const url = isSSR ? `${apiBase}/esports/players/${slug}/matches?limit=15` : `/api/esports/players/${slug}/matches?limit=15`;
    const res = await fetch(url);
    const json = await res.json();
    const result = json.result || json;
    playerMatches.value = result.data || [];
  } catch {
    playerMatches.value = [];
  } finally {
    matchesLoading.value = false;
  }
}

async function loadTournaments() {
  if (playerTournaments.value.length > 0 || tournamentsLoading.value || !player.value) return;
  tournamentsLoading.value = true;
  try {
    const slug = encodeURIComponent(player.value.slug);
    const url = isSSR ? `${apiBase}/esports/players/${slug}/tournaments` : `/api/esports/players/${slug}/tournaments`;
    const res = await fetch(url);
    const json = await res.json();
    const result = json.result || json;
    playerTournaments.value = result.data || [];
  } catch {
    playerTournaments.value = [];
  } finally {
    tournamentsLoading.value = false;
  }
}

function getScore(match: any, index: number): number {
  if (!match.results || match.results.length < 2) return 0;
  const opponentId = match.opponents[index]?.id;
  const result = match.results.find((r: any) => r.teamId === opponentId);
  return result?.score ?? 0;
}

function matchTypeLabel(type: string, games: number): string {
  if (type === 'best_of') return `Bo${games}`;
  return type || '';
}

function tierLabel(tier: string): string {
  const m: Record<string, string> = { s: 'S-Tier', a: 'A-Tier', b: 'B-Tier', c: 'C-Tier', d: 'D-Tier', unranked: 'Unranked' };
  return m[tier] || tier?.toUpperCase() || '';
}

function formatMatchDate(d: string): string {
  if (!d) return '';
  return new Date(d).toLocaleDateString('pt-BR', { day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' });
}

function formatTournamentDates(begin: string, end: string): string {
  if (!begin) return '';
  const b = new Date(begin);
  const e = end ? new Date(end) : null;
  const bStr = b.toLocaleDateString('pt-BR', { day: '2-digit', month: 'short' });
  if (!e) return bStr;
  const eStr = e.toLocaleDateString('pt-BR', { day: '2-digit', month: 'short', year: 'numeric' });
  return `${bStr} - ${eStr}`;
}

function formatPrizePool(raw: string): string {
  if (!raw) return '';
  const lower = raw.toLowerCase();
  if (lower.includes('vaga') || lower.includes('slot')) return raw;
  const CURRENCY_MAP: Record<string, string> = {
    'united states dollar': 'USD', 'us dollar': 'USD', 'usd': 'USD',
    'euro': 'EUR', 'eur': 'EUR', 'real': 'BRL', 'brl': 'BRL', 'reais': 'BRL',
    'british pound': 'GBP', 'gbp': 'GBP', 'korean won': 'KRW', 'chinese yuan': 'CNY',
  };
  const SYMBOLS: Record<string, string> = { USD: '$', EUR: '€', BRL: 'R$', GBP: '£', KRW: '₩', CNY: '¥' };
  let currency = 'USD';
  let cleaned = raw;
  for (const [name, code] of Object.entries(CURRENCY_MAP)) {
    if (lower.includes(name)) { currency = code; cleaned = raw.replace(new RegExp(name, 'gi'), '').trim(); break; }
  }
  const num = parseFloat(cleaned.replace(/[^0-9.]/g, ''));
  if (isNaN(num)) return raw;
  const sym = SYMBOLS[currency] || currency + ' ';
  return num >= 1_000_000 ? `${sym}${(num / 1_000_000).toFixed(1)}M` : num >= 1_000 ? `${sym}${(num / 1_000).toFixed(0)}K` : `${sym}${num}`;
}

function sharePlayer() {
  if (typeof navigator !== 'undefined' && navigator.share) {
    navigator.share({ title: `${player.value.nickname} — ProPlay News`, url: window.location.href });
  } else if (typeof navigator !== 'undefined' && navigator.clipboard) {
    navigator.clipboard.writeText(window.location.href);
  }
}

function toggleFavorite() {
  isFavorited.value = !isFavorited.value;
  if (typeof localStorage !== 'undefined') {
    const favs = JSON.parse(localStorage.getItem('ppn_fav_players') || '[]');
    const slug = player.value?.slug;
    if (isFavorited.value && slug && !favs.includes(slug)) favs.push(slug);
    else { const i = favs.indexOf(slug); if (i > -1) favs.splice(i, 1); }
    localStorage.setItem('ppn_fav_players', JSON.stringify(favs));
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

const playerEffectiveRole = computed(() => {
  if (player.value.role) return player.value.role;
  if (player.value.game === 'csgo') return 'rifler';
  return '';
});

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
    transferred: 'Transferido', retired: 'Aposentou', loan: 'Empréstimo', stand_in: 'Stand-in',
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

function hasReliableDate(h: any): boolean {
  return h.dataSource !== 'pandascore' && h.dataSource !== 'draft5_checked';
}

function formatNewsDate(d: string): string {
  if (!d) return '';
  return new Date(d).toLocaleDateString('pt-BR', { day: '2-digit', month: 'short', year: 'numeric' });
}

onServerPrefetch(() => loadPlayer());
onMounted(async () => {
  if (!player.value) await loadPlayer();
  if (typeof localStorage !== 'undefined' && player.value?.slug) {
    const favs = JSON.parse(localStorage.getItem('ppn_fav_players') || '[]');
    isFavorited.value = favs.includes(player.value.slug);
  }
  if (player.value) loadMatches();
});
</script>

<style scoped>
.player-page { max-width: 1200px; margin: 0 auto; padding: 0 1rem 3rem; }

/* Hero Banner */
.hero-banner {
  position: relative; border-radius: 14px; overflow: hidden; margin-bottom: 0;
  background: #0B0E13; border: 1px solid #293241;
}
.hero-bg-gradient {
  position: absolute; inset: 0;
  background: linear-gradient(135deg, #0d1520 0%, #162233 50%, #0B0E13 100%);
}
.hero-layout {
  position: relative; display: flex; align-items: stretch; min-height: 220px;
}
.hero-photo-col {
  width: 220px; flex-shrink: 0; position: relative; overflow: hidden;
}
.hero-photo {
  width: 100%; height: 100%; display: flex; align-items: flex-end; justify-content: center;
}
.hero-photo img {
  width: 100%; height: 100%; object-fit: cover; object-position: top center;
}
.photo-placeholder {
  width: 100%; height: 100%; display: flex; align-items: center; justify-content: center;
  background: linear-gradient(180deg, #192230 0%, #131923 100%);
}
.photo-placeholder svg { width: 70%; opacity: 0.3; }

.hero-info-col {
  flex: 1; padding: 2rem 2rem 1.5rem; display: flex; flex-direction: column; justify-content: center; gap: 0.5rem;
}
.hero-name-block { display: flex; align-items: center; gap: 0.5rem; }
.hero-name-block h1 {
  font-size: 1.8rem; font-weight: 900; color: #F2F5F8; margin: 0; line-height: 1.2;
  display: flex; align-items: center; gap: 0.4rem; flex-wrap: wrap;
}
.hero-name-block .nick { color: #B9F34A; }
.flag-icon { width: 28px; height: 21px; border-radius: 3px; object-fit: cover; flex-shrink: 0; }
.flag-sm { width: 20px; height: 15px; border-radius: 2px; object-fit: cover; vertical-align: middle; margin-right: 0.25rem; }
.verified-badge { flex-shrink: 0; display: flex; }

.hero-team-name { margin-top: -0.1rem; }
.hero-team-name a { color: #A2ADBA; font-size: 1rem; font-weight: 600; text-decoration: none; }
.hero-team-name a:hover { color: #B9F34A; }

.hero-meta-row { display: flex; align-items: center; gap: 0.6rem; flex-wrap: wrap; margin-top: 0.4rem; }
.hero-team-badge {
  width: 36px; height: 36px; border-radius: 6px; background: #192230; display: flex;
  align-items: center; justify-content: center; padding: 4px; flex-shrink: 0;
}
.hero-team-badge img { width: 100%; height: 100%; object-fit: contain; }
.role-badge {
  font-size: 0.75rem; font-weight: 700; color: #F2F5F8; padding: 0.25rem 0.65rem;
  border-radius: 6px; background: #192230; border: 1px solid #293241;
}
.role-alt { background: rgba(185,243,74,0.1); border-color: rgba(185,243,74,0.25); color: #B9F34A; }
.role-sm { font-size: 0.65rem; padding: 0.15rem 0.45rem; }
.meta-text { font-size: 0.85rem; color: #A2ADBA; display: flex; align-items: center; gap: 0.3rem; }

.hero-actions-col {
  display: flex; flex-direction: column; gap: 0.5rem; padding: 1.5rem 1.5rem; justify-content: flex-start;
  align-items: flex-end; flex-shrink: 0;
}
.btn-share, .btn-fav {
  display: flex; align-items: center; gap: 0.4rem; font-size: 0.75rem; font-weight: 700;
  padding: 0.5rem 1rem; border-radius: 8px; cursor: pointer; white-space: nowrap;
  transition: all 0.2s;
}
.btn-share {
  color: #0B0E13; background: #B9F34A; border: 1px solid #B9F34A;
}
.btn-share:hover { background: #a8e035; }
.btn-fav {
  color: #F2F5F8; background: transparent; border: 1px solid #293241;
}
.btn-fav:hover { border-color: #fbbf24; color: #fbbf24; }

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
  display: flex; align-items: center; gap: 0.4rem;
  padding: 0.75rem 1.1rem; font-size: 0.8rem; font-weight: 700; color: #A2ADBA;
  background: none; border: none; cursor: pointer; white-space: nowrap;
  border-bottom: 2px solid transparent; margin-bottom: -2px; transition: all 0.2s;
}
.tab-btn svg { opacity: 0.6; flex-shrink: 0; }
.tab-btn:hover { color: #F2F5F8; }
.tab-btn:hover svg { opacity: 0.9; }
.tab-btn.active { color: #B9F34A; border-bottom-color: #B9F34A; }
.tab-btn.active svg { opacity: 1; stroke: #B9F34A; }

/* Layout */
.two-col { display: grid; grid-template-columns: 1fr 320px; gap: 1.5rem; }
.col-main { display: flex; flex-direction: column; gap: 1.5rem; }
.col-side { display: flex; flex-direction: column; gap: 1.5rem; }

/* Cards */
.card {
  background: #131923; border: 1px solid #293241; border-radius: 10px; padding: 1.25rem;
}
.card-muted .muted-msg, .muted-msg { color: #A2ADBA; font-size: 0.85rem; margin: 0; }
.card-head { display: flex; justify-content: space-between; align-items: center; margin-bottom: 1rem; }
.card-title { font-size: 1rem; font-weight: 800; color: #F2F5F8; margin: 0; display: flex; align-items: center; gap: 0.4rem; }
.card-title-sm { font-size: 0.85rem; font-weight: 800; color: #F2F5F8; margin: 0 0 0.75rem; display: flex; align-items: center; gap: 0.35rem; }
.card-icon { font-size: 1.1em; }
.card-badge { font-size: 0.72rem; color: #A2ADBA; font-weight: 600; padding: 0.15rem 0.5rem; background: #192230; border-radius: 100px; }
.see-all { font-size: 0.75rem; color: #B9F34A; font-weight: 600; background: none; border: none; cursor: pointer; }
.see-all:hover { text-decoration: underline; }

/* Perf colors */
.c-great { color: #B9F34A; }
.c-good { color: #38bdf8; }
.c-ok { color: #fbbf24; }
.c-weak { color: #f87171; }

/* Stat boxes (mockup style) */
.stat-boxes {
  display: grid; grid-template-columns: repeat(auto-fill, minmax(120px, 1fr)); gap: 0.75rem;
  margin-bottom: 1rem;
}
.stat-box {
  display: flex; flex-direction: column; align-items: center; gap: 0.3rem;
  padding: 1rem 0.75rem; border-radius: 10px;
  background: #192230; border: 1px solid #293241;
}
.sb-label { font-size: 0.65rem; color: #A2ADBA; text-transform: uppercase; letter-spacing: 0.06em; font-weight: 700; }
.sb-value { font-size: 1.8rem; font-weight: 900; line-height: 1; }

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

/* Radar Chart */
.radar-container { display: flex; flex-direction: column; align-items: center; padding: 0.5rem 0; }
.radar-svg { width: 100%; max-width: 320px; height: auto; }
.radar-label { font-size: 11px; font-weight: 700; fill: #A2ADBA; }
.radar-value { font-size: 10px; font-weight: 800; fill: #B9F34A; }
.radar-legend { font-size: 0.65rem; color: #5a6577; margin-top: 0.25rem; text-align: center; }

/* Match compact */
.match-row-compact { padding: 0.5rem 0.75rem; }
.match-compact-meta { display: flex; justify-content: space-between; align-items: center; }

/* Bio */
.bio-text { font-size: 0.85rem; color: #A2ADBA; line-height: 1.6; margin: 0.5rem 0 0; }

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

/* News */
.news-list { display: flex; flex-direction: column; gap: 0.5rem; }
.news-item {
  display: flex; gap: 0.75rem; padding: 0.6rem; border-radius: 8px; background: #192230;
  text-decoration: none; transition: background 0.2s;
}
.news-item:hover { background: #1e2a3a; }
.news-thumb { width: 80px; height: 50px; object-fit: cover; border-radius: 6px; flex-shrink: 0; }
.news-info { display: flex; flex-direction: column; gap: 0.2rem; min-width: 0; }
.news-title { font-size: 0.82rem; font-weight: 600; color: #F2F5F8; line-height: 1.3; display: -webkit-box; -webkit-line-clamp: 2; -webkit-box-orient: vertical; overflow: hidden; }
.news-date { font-size: 0.65rem; color: #A2ADBA; }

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
.role-cell { display: flex; gap: 0.3rem; }
.team-cell { display: flex; align-items: center; gap: 0.3rem; }
.team-cell a { color: #F2F5F8; text-decoration: none; }
.team-cell a:hover { color: #B9F34A; }
.team-sm { width: 20px; height: 20px; object-fit: contain; }
.game-badge {
  font-size: 0.65rem; font-weight: 800; color: #0B0E13; background: #B9F34A;
  padding: 0.12rem 0.45rem; border-radius: 4px; text-transform: uppercase;
}

/* Social icons */
.social-icons { display: flex; gap: 0.5rem; flex-wrap: wrap; }
.soc-btn {
  width: 40px; height: 40px; border-radius: 8px; background: #192230; border: 1px solid #293241;
  display: flex; align-items: center; justify-content: center; color: #A2ADBA;
  text-decoration: none; transition: all 0.2s;
}
.soc-btn svg { width: 20px; height: 20px; }
.soc-btn:hover { background: #1e2a3a; border-color: #3d4f65; }
.soc-twitter:hover { color: #F2F5F8; }
.soc-twitch:hover { color: #9146ff; }
.soc-youtube:hover { color: #ff0000; }
.soc-instagram:hover { color: #e1306c; }
.soc-steam:hover { color: #66c0f4; }

/* Ad */
.ad-slot {
  height: 250px; border-radius: 10px; background: #131923;
  border: 1px dashed #293241; display: flex; align-items: center; justify-content: center;
}
.ad-slot span { font-size: 0.7rem; color: #293241; text-transform: uppercase; letter-spacing: 0.05em; }

/* Matches */
.matches-list { display: flex; flex-direction: column; gap: 0.75rem; }
.match-row {
  padding: 0.75rem; border-radius: 8px; background: #192230; border: 1px solid #293241;
  display: flex; flex-direction: column; gap: 0.5rem;
}
.match-tournament { display: flex; align-items: center; gap: 0.5rem; }
.match-tour-icon { width: 20px; height: 20px; object-fit: contain; flex-shrink: 0; }
.match-tour-name { font-size: 0.72rem; color: #A2ADBA; font-weight: 600; }
.match-type-badge {
  font-size: 0.6rem; font-weight: 800; color: #F2F5F8; padding: 0.1rem 0.4rem;
  border-radius: 4px; background: rgba(185,243,74,0.1); border: 1px solid rgba(185,243,74,0.2);
}
.match-teams { display: flex; align-items: center; justify-content: center; gap: 0.75rem; }
.match-team { display: flex; align-items: center; gap: 0.4rem; min-width: 0; flex: 1; }
.match-team:last-child { justify-content: flex-end; }
.match-team-logo { width: 28px; height: 28px; object-fit: contain; flex-shrink: 0; }
.match-team-name { font-size: 0.85rem; font-weight: 700; color: #A2ADBA; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.match-winner .match-team-name { color: #F2F5F8; }
.match-score { display: flex; align-items: center; gap: 0.3rem; flex-shrink: 0; }
.score-num { font-size: 1.3rem; font-weight: 900; color: #A2ADBA; min-width: 1.2rem; text-align: center; }
.score-num.score-win { color: #B9F34A; }
.score-sep { font-size: 1rem; color: #293241; font-weight: 700; }
.match-maps { display: flex; gap: 0.3rem; flex-wrap: wrap; }
.map-tag {
  font-size: 0.6rem; font-weight: 700; color: #A2ADBA; padding: 0.1rem 0.4rem;
  border-radius: 3px; background: rgba(255,255,255,0.04); border: 1px solid #293241;
}
.match-date { font-size: 0.65rem; color: #A2ADBA; }

/* Tournaments */
.tournaments-list { display: flex; flex-direction: column; gap: 0.5rem; }
.tournament-row {
  display: flex; align-items: center; gap: 1rem; padding: 0.75rem;
  border-radius: 8px; background: #192230; border: 1px solid #293241;
  flex-wrap: wrap;
}
.tour-info { display: flex; align-items: center; gap: 0.6rem; flex: 1; min-width: 0; }
.tour-icon { width: 32px; height: 32px; object-fit: contain; flex-shrink: 0; }
.tour-details { display: flex; flex-direction: column; gap: 0.15rem; min-width: 0; }
.tour-name { font-size: 0.85rem; font-weight: 700; color: #F2F5F8; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.tour-meta { display: flex; align-items: center; gap: 0.4rem; }
.tour-serie { font-size: 0.7rem; color: #A2ADBA; }
.tier-badge {
  font-size: 0.55rem; font-weight: 800; padding: 0.08rem 0.35rem;
  border-radius: 3px; text-transform: uppercase;
}
.tier-s { color: #fbbf24; background: rgba(251,191,36,0.15); border: 1px solid rgba(251,191,36,0.3); }
.tier-a { color: #38bdf8; background: rgba(56,189,248,0.1); border: 1px solid rgba(56,189,248,0.2); }
.tier-b { color: #B9F34A; background: rgba(185,243,74,0.1); border: 1px solid rgba(185,243,74,0.2); }
.tier-c, .tier-d, .tier-unranked { color: #A2ADBA; background: rgba(162,173,186,0.08); border: 1px solid rgba(162,173,186,0.15); }
.tour-dates { font-size: 0.72rem; color: #A2ADBA; white-space: nowrap; }
.tour-prize { font-size: 0.8rem; font-weight: 800; color: #B9F34A; white-space: nowrap; }

/* Loading / Empty */
.loading-state { padding: 2rem 0; }
.skeleton-hero { height: 220px; border-radius: 14px; background: #131923; animation: pulse 1.5s infinite; margin-bottom: 1.5rem; }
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
  .hero-layout { flex-direction: column; }
  .hero-photo-col { width: 100%; height: 180px; }
  .hero-info-col { padding: 1.25rem; }
  .hero-name-block h1 { font-size: 1.3rem; }
  .hero-actions-col { flex-direction: row; padding: 0 1.25rem 1.25rem; justify-content: flex-start; }
  .stat-boxes { grid-template-columns: repeat(2, 1fr); }
  .tab-btn { padding: 0.65rem 0.75rem; font-size: 0.72rem; }
  .tab-btn svg { display: none; }
}
</style>
