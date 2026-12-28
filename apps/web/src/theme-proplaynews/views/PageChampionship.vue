<template>
    <!-- Loading -->
    <div v-if="loading" class="loading-page">
        <div class="loading-container">
            <div class="spinner"></div>
            <p>Carregando campeonato...</p>
        </div>
    </div>

    <!-- Error -->
    <div v-else-if="loadError" class="error-page">
        <div class="error-container">
            <h2>Erro ao carregar</h2>
            <p>{{ loadError }}</p>
            <button @click="load" class="retry-button">Tentar novamente</button>
        </div>
    </div>

    <!-- Not Found -->
    <div v-else-if="!tournament" class="not-found">
        <h2>Campeonato não encontrado</h2>
        <a href="/campeonatos" class="back-link">Voltar aos campeonatos</a>
    </div>

    <!-- Content -->
    <div v-else class="championship-detail">
        <!-- Hero Header -->
        <div class="hero-header" :class="`game-bg-${tournament.game}`">
            <div v-if="tournament.bannerUrl" class="hero-bg">
                <img :src="tournament.bannerUrl" :alt="tournament.name" @error="imgError" />
            </div>
            <div class="hero-overlay"></div>
            <div class="hero-content">
                <div class="hero-left">
                    <div class="hero-logo">
                        <img v-if="tournament.logoUrl" :src="tournament.logoUrl" :alt="tournament.name" @error="imgError" />
                        <span v-else class="logo-initials">{{ getInitials(tournament.name) }}</span>
                    </div>
                    <div class="hero-info">
                        <div class="hero-badges">
                            <span class="hbadge" :class="`status-${tournament.status}`">
                                {{ getStatusLabel(tournament.status) }}
                            </span>
                            <span v-if="tournament.tier" class="hbadge" :class="`tier-${tournament.tier.toLowerCase()}`">
                                Tier {{ tournament.tier.toUpperCase() }}
                            </span>
                            <span class="hbadge format-badge">
                                {{ tournament.online ? 'Online' : 'LAN' }}
                            </span>
                        </div>
                        <h1 class="hero-title">{{ getFullTitle(tournament) }}</h1>
                        <div class="hero-meta">
                            <span v-if="tournament.game" class="meta-item">{{ getGameLabel(tournament.game) }}</span>
                            <span v-if="tournament.leagueName" class="meta-sep">/</span>
                            <span v-if="tournament.leagueName" class="meta-item">{{ tournament.leagueName }}</span>
                            <span v-if="tournament.serieName" class="meta-sep">/</span>
                            <span v-if="tournament.serieName" class="meta-item meta-muted">{{ tournament.serieName }}</span>
                        </div>
                    </div>
                </div>
            </div>
        </div>

        <!-- Stat Indicators -->
        <div class="stats-row">
            <div v-if="tournament.prizePool" class="stat-card">
                <span class="stat-label">Premiação</span>
                <span class="stat-value" :class="isPrizeSlot(tournament.prizePool) ? 'prize-slot' : 'prize-money'">
                    {{ formatPrizePool(tournament.prizePool) }}
                </span>
            </div>
            <div class="stat-card">
                <span class="stat-label">Equipes</span>
                <span class="stat-value">{{ getTeamCount(tournament) || '\u2014' }}</span>
            </div>
            <div class="stat-card">
                <span class="stat-label">Partidas</span>
                <span class="stat-value">{{ getMatchCountDisplay() }}</span>
            </div>
            <div class="stat-card">
                <span class="stat-label">Período</span>
                <span class="stat-value stat-date">{{ formatDateRange(tournament.startDate, tournament.endDate) }}</span>
            </div>
        </div>

        <!-- Tabs -->
        <div class="tabs-bar">
            <button class="tab-btn" :class="{ active: activeTab === 'overview' }" @click="activeTab = 'overview'">Visão Geral</button>
            <button class="tab-btn" :class="{ active: activeTab === 'matches' }" @click="activeTab = 'matches'">Partidas</button>
            <button class="tab-btn" :class="{ active: activeTab === 'teams' }" @click="activeTab = 'teams'">Equipes</button>
        </div>

        <!-- Tab: Overview -->
        <div v-if="activeTab === 'overview'" class="overview-layout">
            <!-- Main content column -->
            <div class="overview-main">

                <!-- Champion banner for finished tournaments -->
                <div v-if="tournament.status === 'finished' && champion" class="champion-card">
                    <div class="champion-label">Campeão</div>
                    <div class="champion-info">
                        <div class="champion-logo">
                            <img v-if="champion.logo" :src="champion.logo" @error="imgError" />
                            <span v-else>{{ getInitials(champion.name) }}</span>
                        </div>
                        <span class="champion-name">{{ champion.name }}</span>
                    </div>
                    <div v-if="runnerUp" class="runner-up">
                        <span class="ru-label">Vice:</span>
                        <div class="ru-logo">
                            <img v-if="runnerUp.logo" :src="runnerUp.logo" @error="imgError" />
                            <span v-else>{{ getInitials(runnerUp.name) }}</span>
                        </div>
                        <span class="ru-name">{{ runnerUp.name }}</span>
                    </div>
                </div>

                <!-- FASES section (bracket phases) -->
                <div v-if="hasAnyMatches" class="section-card">
                    <div class="section-header">Fases</div>

                    <!-- Phase sub-tabs -->
                    <div class="phase-tabs" v-if="brackets.phases.length > 0">
                        <button
                            v-for="ph in brackets.phases"
                            :key="ph"
                            class="phase-tab"
                            :class="{ active: activePhase === ph }"
                            @click="activePhase = ph"
                        >{{ formatPhase(ph) }}</button>
                    </div>

                    <!-- Bracket phases: show match cards for the active phase only -->
                    <div v-if="isPlayoffPhase(activePhase)" class="bracket-phase-view">
                        <div class="bk-matches-grid">
                            <div
                                v-for="m in (brackets.brackets[activePhase] || [])"
                                :key="m.id"
                                class="bk-match"
                                :class="{ 'is-live': m.status === 'running', 'is-done': m.status === 'finished' }"
                            >
                                <div v-if="m.status === 'running'" class="bk-live-dot"></div>
                                <div class="bk-team" :class="getBracketTeamClass(m, 1)">
                                    <div class="bk-logo">
                                        <img v-if="m.team1Logo" :src="m.team1Logo" @error="imgError" />
                                        <span v-else>{{ getInitials(m.team1Name) }}</span>
                                    </div>
                                    <span class="bk-name">{{ m.team1Name || 'TBA' }}</span>
                                    <span class="bk-score">{{ m.status !== 'not_started' ? (m.team1Score ?? 0) : '\u2014' }}</span>
                                </div>
                                <div class="bk-divider"></div>
                                <div class="bk-team" :class="getBracketTeamClass(m, 2)">
                                    <div class="bk-logo">
                                        <img v-if="m.team2Logo" :src="m.team2Logo" @error="imgError" />
                                        <span v-else>{{ getInitials(m.team2Name) }}</span>
                                    </div>
                                    <span class="bk-name">{{ m.team2Name || 'TBA' }}</span>
                                    <span class="bk-score">{{ m.status !== 'not_started' ? (m.team2Score ?? 0) : '\u2014' }}</span>
                                </div>
                                <div class="bk-footer">
                                    <span>MD{{ m.numberOfGames }}</span>
                                    <span>{{ formatTime(m.scheduledAt) }}</span>
                                </div>
                            </div>
                            <div v-if="!(brackets.brackets[activePhase] || []).length" class="empty-phase">
                                <p>{{ getEmptyPhaseMessage() }}</p>
                            </div>
                        </div>
                    </div>

                    <!-- Group standings for group phase -->
                    <div v-else-if="activePhase === 'group_stage'" class="groups-area">
                        <div v-for="(groupMatches, groupName) in groupedByGroup" :key="groupName" class="group-block">
                            <div class="group-title">{{ groupName }}</div>
                            <table class="standings-table">
                                <thead>
                                    <tr>
                                        <th>#</th>
                                        <th>Equipes</th>
                                        <th title="Pontos">P</th>
                                        <th title="Jogos">J</th>
                                        <th title="Vitorias">V</th>
                                        <th title="Empates">E</th>
                                        <th title="Derrotas">D</th>
                                        <th title="Saldo de Rounds">SR</th>
                                    </tr>
                                </thead>
                                <tbody>
                                    <tr v-for="(row, idx) in computeStandings(groupMatches, teams)" :key="row.id" :class="getStandingsRowClass(idx, computeStandings(groupMatches, teams).length)">
                                        <td class="rank">{{ idx + 1 }}</td>
                                        <td class="team-cell">
                                            <div class="team-icon-sm">
                                                <img v-if="row.logo" :src="row.logo" @error="imgError" />
                                                <span v-else>{{ getInitials(row.name) }}</span>
                                            </div>
                                            {{ row.name }}
                                        </td>
                                        <td class="pts">{{ row.points }}</td>
                                        <td>{{ row.played }}</td>
                                        <td class="win">{{ row.wins }}</td>
                                        <td>{{ row.draws }}</td>
                                        <td class="loss">{{ row.losses }}</td>
                                        <td :class="row.roundDiff >= 0 ? 'sr-pos' : 'sr-neg'">{{ row.roundDiff > 0 ? '+' : '' }}{{ row.roundDiff }}</td>
                                    </tr>
                                </tbody>
                            </table>
                            <div class="standings-legend">
                                <span class="legend-promote">1 a 2 - Classificados aos playoffs</span>
                                <span class="legend-elim">3 a 4 - Eliminados</span>
                            </div>
                        </div>
                    </div>

                    <!-- Generic match list for other phases -->
                    <div v-else class="phase-match-list">
                        <div v-for="m in (brackets.brackets[activePhase] || [])" :key="m.id" class="match-row">
                            <div class="mr-phase">{{ formatPhase(m.phase) }}</div>
                            <div class="mr-format">MD{{ m.numberOfGames }}</div>
                            <div class="mr-teams">
                                <div class="mr-team" :class="getTeamClassMatch(m, 1)">
                                    <div class="team-icon-sm">
                                        <img v-if="m.team1Logo" :src="m.team1Logo" @error="imgError" />
                                        <span v-else>{{ getInitials(m.team1Name) }}</span>
                                    </div>
                                    <span>{{ m.team1Name || 'TBA' }}</span>
                                    <span class="mr-score">{{ m.team1Score ?? 0 }}</span>
                                </div>
                                <span class="mr-sep">x</span>
                                <div class="mr-team right" :class="getTeamClassMatch(m, 2)">
                                    <span class="mr-score">{{ m.team2Score ?? 0 }}</span>
                                    <span>{{ m.team2Name || 'TBA' }}</span>
                                    <div class="team-icon-sm">
                                        <img v-if="m.team2Logo" :src="m.team2Logo" @error="imgError" />
                                        <span v-else>{{ getInitials(m.team2Name) }}</span>
                                    </div>
                                </div>
                            </div>
                            <div class="mr-date">{{ formatTime(m.scheduledAt) }}</div>
                        </div>
                    </div>
                </div>

                <!-- Calendar / matches overview -->
                <div v-if="hasAnyMatches" class="section-card">
                    <div class="section-header">Calendario</div>

                    <div v-if="liveMatches.length > 0" class="cal-group">
                        <div class="cal-group-label">AO VIVO</div>
                        <div v-for="m in liveMatches" :key="'live-'+m.id" class="cal-match cal-match-live">
                            <div class="cal-time cal-time-live">
                                <span class="live-badge">AO VIVO</span>
                            </div>
                            <div class="cal-teams">
                                <div class="cal-team">
                                    <div class="team-icon-sm">
                                        <img v-if="m.team1Logo" :src="m.team1Logo" @error="imgError" />
                                        <span v-else>{{ getInitials(m.team1Name) }}</span>
                                    </div>
                                    {{ m.team1Name || 'TBA' }}
                                </div>
                                <span class="cal-score">{{ m.team1Score ?? 0 }}</span>
                                <span class="cal-format" :class="`md${m.numberOfGames}`">MD{{ m.numberOfGames }}</span>
                                <span class="cal-score">{{ m.team2Score ?? 0 }}</span>
                                <div class="cal-team right">
                                    <div class="team-icon-sm">
                                        <img v-if="m.team2Logo" :src="m.team2Logo" @error="imgError" />
                                        <span v-else>{{ getInitials(m.team2Name) }}</span>
                                    </div>
                                    {{ m.team2Name || 'TBA' }}
                                </div>
                            </div>
                            <div class="cal-league">{{ formatPhase(m.phase) }}</div>
                        </div>
                    </div>

                    <div v-if="upcomingMatchesNonLive.length > 0" class="cal-group">
                        <div class="cal-group-label">PRÓXIMAS PARTIDAS</div>
                        <div v-for="(dayGroup, day) in groupByDay(upcomingMatchesNonLive.slice(0, 10))" :key="day" class="cal-day">
                            <div class="cal-day-header">{{ day }}</div>
                            <div v-for="m in dayGroup" :key="m.id" class="cal-match">
                                <div class="cal-time">{{ formatTimeOnly(m.scheduledAt) }}</div>
                                <div class="cal-teams">
                                    <div class="cal-team">
                                        <div class="team-icon-sm">
                                            <img v-if="m.team1Logo" :src="m.team1Logo" @error="imgError" />
                                            <span v-else>{{ getInitials(m.team1Name) }}</span>
                                        </div>
                                        {{ m.team1Name || 'TBA' }}
                                    </div>
                                    <span class="cal-score">—</span>
                                    <span class="cal-format" :class="`md${m.numberOfGames}`">MD{{ m.numberOfGames }}</span>
                                    <span class="cal-score">—</span>
                                    <div class="cal-team right">
                                        <div class="team-icon-sm">
                                            <img v-if="m.team2Logo" :src="m.team2Logo" @error="imgError" />
                                            <span v-else>{{ getInitials(m.team2Name) }}</span>
                                        </div>
                                        {{ m.team2Name || 'TBA' }}
                                    </div>
                                </div>
                                <div class="cal-league">{{ formatPhase(m.phase) }}</div>
                            </div>
                        </div>
                    </div>

                    <div v-if="finishedMatches.length > 0" class="cal-group">
                        <div class="cal-group-label">RESULTADOS RECENTES</div>
                        <div v-for="(dayGroup, day) in groupByDay(finishedMatches.slice(0, 10))" :key="day" class="cal-day">
                            <div class="cal-day-header">{{ day }}</div>
                            <div v-for="m in dayGroup" :key="m.id" class="cal-match">
                                <div class="cal-time">{{ formatTimeOnly(m.scheduledAt) }}</div>
                                <div class="cal-teams">
                                    <div class="cal-team" :class="{ 'cal-winner': m.winnerExternalId === m.team1ExternalId, 'cal-loser': m.winnerExternalId && m.winnerExternalId !== m.team1ExternalId }">
                                        <div class="team-icon-sm">
                                            <img v-if="m.team1Logo" :src="m.team1Logo" @error="imgError" />
                                            <span v-else>{{ getInitials(m.team1Name) }}</span>
                                        </div>
                                        {{ m.team1Name || 'TBA' }}
                                    </div>
                                    <span class="cal-score" :class="{ win: m.winnerExternalId === m.team1ExternalId, loss: m.winnerExternalId && m.winnerExternalId !== m.team1ExternalId }">{{ m.team1Score ?? 0 }}</span>
                                    <span class="cal-format" :class="`md${m.numberOfGames}`">MD{{ m.numberOfGames }}</span>
                                    <span class="cal-score" :class="{ win: m.winnerExternalId === m.team2ExternalId, loss: m.winnerExternalId && m.winnerExternalId !== m.team2ExternalId }">{{ m.team2Score ?? 0 }}</span>
                                    <div class="cal-team right" :class="{ 'cal-winner': m.winnerExternalId === m.team2ExternalId, 'cal-loser': m.winnerExternalId && m.winnerExternalId !== m.team2ExternalId }">
                                        <div class="team-icon-sm">
                                            <img v-if="m.team2Logo" :src="m.team2Logo" @error="imgError" />
                                            <span v-else>{{ getInitials(m.team2Name) }}</span>
                                        </div>
                                        {{ m.team2Name || 'TBA' }}
                                    </div>
                                </div>
                                <div class="cal-league">{{ formatPhase(m.phase) }}</div>
                            </div>
                        </div>
                    </div>
                </div>

                <!-- Empty state: NO matches at all -->
                <div v-if="!hasAnyMatches" class="section-card empty-overview">
                    <div class="empty-icon-wrap">
                        <svg width="48" height="48" viewBox="0 0 24 24" fill="none" stroke="#293241" stroke-width="1.5"><rect x="3" y="4" width="18" height="18" rx="2"/><line x1="16" y1="2" x2="16" y2="6"/><line x1="8" y1="2" x2="8" y2="6"/><line x1="3" y1="10" x2="21" y2="10"/></svg>
                    </div>
                    <h4>{{ getNoMatchesTitle() }}</h4>
                    <p>{{ getNoMatchesMessage() }}</p>
                </div>
            </div>

            <!-- Sidebar -->
            <aside class="overview-sidebar">
                <div class="sidebar-card">
                    <div class="sidebar-title">Informacoes</div>
                    <div v-if="tournament.game" class="sidebar-row">
                        <span class="sidebar-label">Jogo</span>
                        <span class="sidebar-val">{{ getGameLabel(tournament.game) }}</span>
                    </div>
                    <div v-if="tournament.leagueName" class="sidebar-row">
                        <span class="sidebar-label">Organizador</span>
                        <span class="sidebar-val">{{ tournament.leagueName }}</span>
                    </div>
                    <div v-if="tournament.tier" class="sidebar-row">
                        <span class="sidebar-label">Tier</span>
                        <span class="sidebar-val" :class="`tier-text-${tournament.tier.toLowerCase()}`">{{ tournament.tier.toUpperCase() }}</span>
                    </div>
                    <div class="sidebar-row">
                        <span class="sidebar-label">Formato</span>
                        <span class="sidebar-val">{{ tournament.online ? 'Online' : 'LAN' }}</span>
                    </div>
                    <div v-if="tournament.prizePool" class="sidebar-row">
                        <span class="sidebar-label">Premiação</span>
                        <span class="sidebar-val sidebar-prize">{{ formatPrizePool(tournament.prizePool) }}</span>
                    </div>

                    <div class="sidebar-divider"></div>
                    <div class="sidebar-title">Datas</div>
                    <div class="sidebar-dates">
                        <div>
                            <span class="sidebar-label">Início</span>
                            <span class="sidebar-val sidebar-date-val">{{ formatDateLong(tournament.startDate) }}</span>
                        </div>
                        <div>
                            <span class="sidebar-label">Final</span>
                            <span class="sidebar-val sidebar-date-val">{{ formatDateLong(tournament.endDate) }}</span>
                        </div>
                    </div>

                    <template v-if="tournament.location || tournament.region">
                        <div class="sidebar-divider"></div>
                        <div class="sidebar-title">Local</div>
                        <div v-if="tournament.location" class="sidebar-row">
                            <span class="sidebar-label">Cidade</span>
                            <span class="sidebar-val">{{ tournament.location }}</span>
                        </div>
                        <div v-if="tournament.region" class="sidebar-row">
                            <span class="sidebar-label">Região</span>
                            <span class="sidebar-val">{{ getRegionLabel(tournament.region) }}</span>
                        </div>
                    </template>
                </div>
            </aside>
        </div>

        <!-- Tab: Matches (full list) -->
        <div v-if="activeTab === 'matches'" class="tab-content">
            <div v-if="matches.length === 0" class="section-card empty-overview">
                <div class="empty-icon-wrap">
                    <svg width="48" height="48" viewBox="0 0 24 24" fill="none" stroke="#293241" stroke-width="1.5"><path d="M14.7 6.3a1 1 0 000 1.4l1.6 1.6a1 1 0 001.4 0l3.77-3.77a6 6 0 01-7.94 7.94l-6.91 6.91a2.12 2.12 0 01-3-3l6.91-6.91a6 6 0 017.94-7.94l-3.76 3.76z"/></svg>
                </div>
                <h4>{{ getNoMatchesTitle() }}</h4>
                <p>{{ getNoMatchesMessage() }}</p>
            </div>
            <div v-else class="section-card">
                <div v-for="(dayGroup, day) in groupByDay(matches, true)" :key="day" class="cal-day">
                    <div class="cal-day-header">{{ day }}</div>
                    <div v-for="m in dayGroup" :key="m.id" class="cal-match">
                        <div class="cal-time">{{ formatTimeOnly(m.scheduledAt) }}</div>
                        <div class="cal-teams">
                            <div class="cal-team" :class="{ 'cal-winner': m.winnerExternalId === m.team1ExternalId && m.status === 'finished', 'cal-loser': m.status === 'finished' && m.winnerExternalId && m.winnerExternalId !== m.team1ExternalId }">
                                <div class="team-icon-sm">
                                    <img v-if="m.team1Logo" :src="m.team1Logo" @error="imgError" />
                                    <span v-else>{{ getInitials(m.team1Name) }}</span>
                                </div>
                                {{ m.team1Name || 'TBA' }}
                            </div>
                            <span class="cal-score" :class="{ win: m.status === 'finished' && m.winnerExternalId === m.team1ExternalId, loss: m.status === 'finished' && m.winnerExternalId && m.winnerExternalId !== m.team1ExternalId }">{{ m.team1Score ?? 0 }}</span>
                            <span class="cal-format">MD{{ m.numberOfGames }}</span>
                            <span class="cal-score" :class="{ win: m.status === 'finished' && m.winnerExternalId === m.team2ExternalId, loss: m.status === 'finished' && m.winnerExternalId && m.winnerExternalId !== m.team2ExternalId }">{{ m.team2Score ?? 0 }}</span>
                            <div class="cal-team right" :class="{ 'cal-winner': m.winnerExternalId === m.team2ExternalId && m.status === 'finished', 'cal-loser': m.status === 'finished' && m.winnerExternalId && m.winnerExternalId !== m.team2ExternalId }">
                                <div class="team-icon-sm">
                                    <img v-if="m.team2Logo" :src="m.team2Logo" @error="imgError" />
                                    <span v-else>{{ getInitials(m.team2Name) }}</span>
                                </div>
                                {{ m.team2Name || 'TBA' }}
                            </div>
                        </div>
                        <div class="cal-phase">{{ formatPhase(m.phase) }}</div>
                    </div>
                </div>
            </div>
        </div>

        <!-- Tab: Teams -->
        <div v-if="activeTab === 'teams'" class="tab-content">
            <div v-if="teams.length === 0" class="section-card empty-overview">
                <div class="empty-icon-wrap">
                    <svg width="48" height="48" viewBox="0 0 24 24" fill="none" stroke="#293241" stroke-width="1.5"><path d="M17 21v-2a4 4 0 00-4-4H5a4 4 0 00-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M23 21v-2a4 4 0 00-3-3.87"/><path d="M16 3.13a4 4 0 010 7.75"/></svg>
                </div>
                <h4>Nenhuma equipe registrada</h4>
                <p>As equipes participantes ainda não foram divulgadas.</p>
            </div>
            <div v-else class="teams-grid">
                <a
                    v-for="t in teams"
                    :key="t.id"
                    :href="t.slug ? `/time/${t.slug}` : undefined"
                    class="team-card"
                    :class="{ clickable: !!t.slug }"
                >
                    <div class="team-logo">
                        <img v-if="t.logoUrl || t.logo" :src="t.logoUrl || t.logo" :alt="t.name" @error="imgError" />
                        <span v-else>{{ getInitials(t.name) }}</span>
                    </div>
                    <div class="team-info">
                        <span class="team-name">{{ t.name }}</span>
                        <span v-if="t.region" class="team-region">{{ getRegionLabel(t.region) }}</span>
                    </div>
                </a>
            </div>
        </div>
    </div>
</template>

<script setup lang="ts">
import { ref, computed, onMounted, onServerPrefetch } from 'vue';
import { useRoute } from 'vue-router';
import { useHead } from '@unhead/vue';

const route = useRoute();
const slug = computed(() => route.params.slug as string);

const tournament = ref<any>(null);

useHead(computed(() => {
    const name = tournament.value?.name;
    if (!name) return { title: 'Campeonatos \u2014 ProPlay News' };
    const game = tournament.value?.game ? getGameLabel(tournament.value.game) : '';
    const description = game
        ? `${name} \u2014 partidas, chaveamento e resultados. ${game} no ProPlayNews.`
        : `Partidas, chaveamento e resultados do ${name}.`;
    return {
        title: `${name} \u2014 ProPlay News`,
        meta: [
            { name: 'description', content: description },
            { property: 'og:title', content: `${name} \u2014 ProPlay News` },
            { property: 'og:description', content: description },
        ],
    };
}));

const matches = ref<any[]>([]);
const brackets = ref<{ phases: string[]; brackets: Record<string, any[]>; hasPlayoffs: boolean }>({
    phases: [],
    brackets: {},
    hasPlayoffs: false,
});
const isSSR = import.meta.env.SSR;
const apiBase = isSSR ? (import.meta.env.VITE_API_URL || 'http://localhost:5000') : '';
const loading = ref(!import.meta.env.SSR);
const bracketsLoading = ref(false);
const loadError = ref<string | null>(null);
const activeTab = ref('overview');
const activePhase = ref('');

function imgError(e: Event) {
    const img = e.target as HTMLImageElement;
    img.style.display = 'none';
    const sib = img.nextElementSibling as HTMLElement | null;
    if (sib) sib.style.display = '';
}

const GROUP_PHASES = ['group_stage'];

const teams = computed(() => {
    const t = tournament.value;
    if (!t) return [];
    if (t.teams && Array.isArray(t.teams)) return t.teams;
    if (t.teamsJson) {
        try { return JSON.parse(t.teamsJson); } catch { return []; }
    }
    return [];
});

const isOverdue = (m: any) => {
    const t = new Date(m.scheduledAt || m.beginAt || '').getTime();
    return !!t && Date.now() - t > 12 * 3_600_000;
};
const liveMatches = computed(() => matches.value.filter(m => m.status === 'running' && !isOverdue(m)));
const upcomingMatches = computed(() => matches.value.filter(m => (m.status === 'not_started' || m.status === 'running') && !isOverdue(m)));
const upcomingMatchesNonLive = computed(() => matches.value.filter(m => m.status === 'not_started' && !isOverdue(m)));
const finishedMatches = computed(() => matches.value.filter(m => m.status === 'finished'));
const hasAnyMatches = computed(() => matches.value.length > 0);

const champion = computed(() => {
    if (tournament.value?.status !== 'finished') return null;
    const finals = finishedMatches.value.filter(m =>
        m.phase === 'grand_final' || m.phase === 'final' || m.phase === 'grand-final'
    );
    if (finals.length === 0) return null;
    const lastFinal = finals[finals.length - 1];
    if (!lastFinal.winnerExternalId) return null;
    if (lastFinal.winnerExternalId === lastFinal.team1ExternalId) {
        return { name: lastFinal.team1Name, logo: lastFinal.team1Logo };
    }
    return { name: lastFinal.team2Name, logo: lastFinal.team2Logo };
});

const runnerUp = computed(() => {
    if (!champion.value) return null;
    const finals = finishedMatches.value.filter(m =>
        m.phase === 'grand_final' || m.phase === 'final' || m.phase === 'grand-final'
    );
    if (finals.length === 0) return null;
    const lastFinal = finals[finals.length - 1];
    if (lastFinal.winnerExternalId === lastFinal.team1ExternalId) {
        return { name: lastFinal.team2Name, logo: lastFinal.team2Logo };
    }
    return { name: lastFinal.team1Name, logo: lastFinal.team1Logo };
});

const groupedByGroup = computed(() => {
    const phaseMatches = brackets.value.brackets['group_stage'] || [];
    const groups: Record<string, any[]> = {};
    phaseMatches.forEach((m: any) => {
        const key = m.groupName || 'Grupo A';
        if (!groups[key]) groups[key] = [];
        groups[key].push(m);
    });
    if (Object.keys(groups).length === 0 && phaseMatches.length > 0) {
        groups['Grupo A'] = phaseMatches;
    }
    return groups;
});

async function load() {
    loading.value = true;
    loadError.value = null;

    try {
        const controller = new AbortController();
        const timeoutId = setTimeout(() => controller.abort(), 8000);

        const base = isSSR ? `${apiBase}/esports` : '/api/esports';
        const [tRes, mRes] = await Promise.all([
            fetch(`${base}/tournaments/${slug.value}`, { signal: controller.signal }),
            fetch(`${base}/tournaments/${slug.value}/matches`, { signal: controller.signal }),
        ]);

        clearTimeout(timeoutId);

        if (!tRes.ok) throw new Error('Tournament not found');

        const tData = await tRes.json();
        const mData = await mRes.json();

        const tResult = tData.result || tData;
        const mResult = mData.result?.data || mData.data || [];

        if (!tResult || !tResult.id) {
            throw new Error('Invalid tournament data');
        }

        tournament.value = tResult;
        matches.value = mResult;

        if (!isSSR) {
            const pageTitle = tResult.name ? `${tResult.name} | ProPlay News` : 'ProPlay News';
            document.title = pageTitle;
        }

        loadBrackets();

        if (brackets.value.phases.length > 0) {
            activePhase.value = brackets.value.phases[0];
        }
    } catch (error: any) {
        console.error('Error loading championship:', error);
        if (error.name === 'AbortError') {
            loadError.value = 'Tempo de carregamento excedido. Tente novamente.';
        } else {
            loadError.value = error.message || 'Erro ao carregar campeonato';
        }
    } finally {
        loading.value = false;
    }
}

async function loadBrackets() {
    bracketsLoading.value = true;
    try {
        const base = isSSR ? `${apiBase}/esports` : '/api/esports';
        const res = await fetch(`${base}/tournaments/${slug.value}/brackets`);
        if (res.ok) {
            const data = await res.json();
            const raw = data.result || data;
            brackets.value = {
                phases: Array.isArray(raw.phases) ? raw.phases : [],
                brackets: raw.brackets && typeof raw.brackets === 'object' ? raw.brackets : {},
                hasPlayoffs: !!raw.hasPlayoffs,
            };
            if (brackets.value.phases.length > 0 && !activePhase.value) {
                activePhase.value = brackets.value.phases[0];
            }
        }
    } catch {
        // non-critical
    } finally {
        bracketsLoading.value = false;
    }
}

function getInitials(name?: string): string {
    if (!name) return '?';
    return name.substring(0, 2).toUpperCase();
}

function getFullTitle(t: any): string {
    if (!t) return '';
    const league = t.leagueName || '';
    const name = t.name || '';
    if (name.toLowerCase() === 'playoffs' || name.toLowerCase() === 'group stage' || name.toLowerCase() === 'regular season') {
        return league ? `${league} \u2014 ${name}` : name;
    }
    return name;
}

function getStatusLabel(status: string): string {
    const map: Record<string, string> = { ongoing: 'Ao vivo', upcoming: 'Próximo', finished: 'Encerrado' };
    return map[status] || status;
}

function getNoMatchesTitle(): string {
    const status = tournament.value?.status;
    if (status === 'finished') return 'Campeonato encerrado';
    if (status === 'ongoing') return 'Aguardando partidas';
    return 'Partidas não divulgadas';
}

function getNoMatchesMessage(): string {
    const status = tournament.value?.status;
    if (status === 'finished') return 'Este campeonato foi encerrado. Os resultados detalhados ainda não estão disponíveis.';
    if (status === 'ongoing') return 'Ainda não há partidas disponíveis para este campeonato.';
    return 'As partidas ainda não foram divulgadas.';
}

function getEmptyPhaseMessage(): string {
    const status = tournament.value?.status;
    if (status === 'finished') return 'Resultados não disponíveis para esta fase.';
    return 'Partidas desta fase ainda não foram definidas.';
}

function getMatchCountDisplay(): string {
    if (matches.value.length > 0) return String(matches.value.length);
    if (tournament.value?.status === 'finished') return '\u2014';
    return '\u2014';
}

function formatPhase(phase?: string): string {
    const map: Record<string, string> = {
        grand_final: 'Grande Final',
        semi_final: 'Semifinal',
        quarter_final: 'Quartas de Final',
        playoffs: 'Playoffs',
        group_stage: 'Fase de Grupos',
        qualifier: 'Qualificatoria',
        final: 'Final',
        'grand-final': 'Grande Final',
    };
    return map[phase || ''] || phase || '';
}

function parseLocalDate(dateStr: string): Date {
    return /^\d{4}-\d{2}-\d{2}$/.test(dateStr)
        ? new Date(dateStr + 'T00:00:00')
        : new Date(dateStr);
}

function formatTime(dateStr?: string): string {
    if (!dateStr) return 'TBD';
    return parseLocalDate(dateStr).toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' });
}

function formatDateRange(startStr?: string, endStr?: string): string {
    if (!startStr) return '\u2014';
    const s = parseLocalDate(startStr);
    const opts: Intl.DateTimeFormatOptions = { day: '2-digit', month: 'short' };
    const sStr = s.toLocaleDateString('pt-BR', opts);
    if (!endStr) return sStr;
    const e = parseLocalDate(endStr);
    if (s.getMonth() === e.getMonth() && s.getFullYear() === e.getFullYear()) {
        return `${s.getDate().toString().padStart(2, '0')} \u2013 ${e.toLocaleDateString('pt-BR', opts)}`;
    }
    return `${sStr} \u2013 ${e.toLocaleDateString('pt-BR', opts)}`;
}

function getRegionLabel(region: string): string {
    const map: Record<string, string> = { NA: 'America do Norte', EU: 'Europa', BR: 'Brasil', SA: 'America do Sul', APAC: 'Asia-Pacifico', global: 'Global' };
    return map[region] || region || '\u2014';
}

const CURRENCY_SYMBOLS: Record<string, string> = {
    'united states dollar': '$', 'us dollar': '$', 'usd': '$',
    'euro': '\u20AC', 'eur': '\u20AC',
    'real brasileiro': 'R$', 'brl': 'R$', 'real': 'R$',
    'british pound': '\u00A3', 'gbp': '\u00A3',
    'korean won': '\u20A9', 'krw': '\u20A9',
    'chinese yuan': '\u00A5', 'cny': '\u00A5', 'rmb': '\u00A5',
};

function formatPrizePool(raw: string): string {
    if (!raw) return '';
    const lower = raw.toLowerCase();
    if (lower.includes('slot') || lower.includes('berth') || lower.includes('vaga')) {
        const num = raw.match(/\d+/)?.[0] || '';
        return num ? `${num} Vaga${parseInt(num) > 1 ? 's' : ''}` : 'Vaga';
    }
    const m = raw.match(/[\d,]+(\.\d+)?/);
    if (m) {
        const amt = parseFloat(m[0].replace(/,/g, ''));
        const txt = raw.replace(m[0], '').trim().toLowerCase();
        const sym = Object.entries(CURRENCY_SYMBOLS).find(([k]) => txt.includes(k))?.[1] || '';
        if (sym && !isNaN(amt)) {
            if (amt >= 1_000_000) return `${sym}${(amt / 1_000_000).toFixed(1)}M`;
            if (amt >= 1_000) return `${sym}${(amt / 1_000).toFixed(0)}K`;
            return `${sym}${amt.toLocaleString('pt-BR')}`;
        }
    }
    return raw;
}

function isPrizeSlot(prizePool: string): boolean {
    if (!prizePool) return false;
    const lower = prizePool.toLowerCase();
    return lower.includes('vaga') || lower.includes('slot') || lower.includes('berth');
}

function getTeamCount(t: any): number {
    if (t.numberOfTeams && t.numberOfTeams > 0) return t.numberOfTeams;
    return (t.teams || []).length;
}

function getTeamClassMatch(match: any, teamNumber: number): string {
    if (!match.winnerExternalId || match.status === 'not_started') return '';
    const teamId = teamNumber === 1 ? match.team1ExternalId : match.team2ExternalId;
    return teamId === match.winnerExternalId ? 'winner' : 'loser';
}

function getBracketTeamClass(match: any, teamNumber: number): string {
    if (match.status === 'running') return 'live';
    if (match.status === 'not_started' || !match.winnerExternalId) return '';
    const teamId = teamNumber === 1 ? match.team1ExternalId : match.team2ExternalId;
    return teamId === match.winnerExternalId ? 'winner' : 'loser';
}

function isPlayoffPhase(phase: string): boolean {
    return !GROUP_PHASES.includes(phase);
}

function formatDateLong(dateStr?: string): string {
    if (!dateStr) return '\u2014';
    return parseLocalDate(dateStr).toLocaleDateString('pt-BR', { day: '2-digit', month: 'long', year: 'numeric' });
}

function formatTimeOnly(dateStr?: string): string {
    if (!dateStr) return 'TBA';
    const d = new Date(dateStr);
    const h = d.getHours().toString().padStart(2, '0');
    const m = d.getMinutes().toString().padStart(2, '0');
    return `${h}:${m}`;
}

function groupByDay(list: any[], desc = false): Record<string, any[]> {
    const result: Record<string, any[]> = {};
    const sorted = [...list].sort((a, b) => {
        if (!a.scheduledAt) return desc ? -1 : 1;
        if (!b.scheduledAt) return desc ? 1 : -1;
        const diff = new Date(a.scheduledAt).getTime() - new Date(b.scheduledAt).getTime();
        return desc ? -diff : diff;
    });
    for (const m of sorted) {
        if (!m.scheduledAt) {
            const key = 'Data a definir';
            if (!result[key]) result[key] = [];
            result[key].push(m);
            continue;
        }
        const d = new Date(m.scheduledAt);
        const key = d.toLocaleDateString('pt-BR', { weekday: 'long', day: '2-digit', month: 'long', year: 'numeric' }).toUpperCase();
        if (!result[key]) result[key] = [];
        result[key].push(m);
    }
    return result;
}

function getGameLabel(game: string): string {
    const map: Record<string, string> = {
        cs2: 'Counter-Strike 2', csgo: 'Counter-Strike 2', 'cs-go': 'Counter-Strike 2',
        valorant: 'Valorant', lol: 'League of Legends',
        dota2: 'Dota 2', dota: 'Dota 2',
        rl: 'Rocket League', 'rocket-league': 'Rocket League',
        r6: 'Rainbow Six Siege', 'rainbow-6': 'Rainbow Six Siege', r6siege: 'Rainbow Six Siege',
        cod: 'Call of Duty', overwatch: 'Overwatch', pubg: 'PUBG',
    };
    return map[game?.toLowerCase()] || game || '';
}

function computeStandings(phaseMatches: any[], allTeams: any[] = []): any[] {
    const teams: Record<string, any> = {};

    for (const t of allTeams) {
        const key = t.id || t.name;
        if (key && !teams[key]) {
            teams[key] = { id: key, name: t.name, logo: t.logoUrl || t.logo || '', points: 0, played: 0, wins: 0, draws: 0, losses: 0, roundDiff: 0 };
        }
    }

    for (const m of phaseMatches) {
        if (m.status !== 'finished') {
            for (const [id, name, logo] of [[m.team1ExternalId, m.team1Name, m.team1Logo], [m.team2ExternalId, m.team2Name, m.team2Logo]]) {
                if (id && !teams[id]) teams[id] = { id, name, logo, points: 0, played: 0, wins: 0, draws: 0, losses: 0, roundDiff: 0 };
            }
            continue;
        }

        const t1 = m.team1ExternalId || m.team1Name;
        const t2 = m.team2ExternalId || m.team2Name;
        if (!teams[t1]) teams[t1] = { id: t1, name: m.team1Name, logo: m.team1Logo, points: 0, played: 0, wins: 0, draws: 0, losses: 0, roundDiff: 0 };
        if (!teams[t2]) teams[t2] = { id: t2, name: m.team2Name, logo: m.team2Logo, points: 0, played: 0, wins: 0, draws: 0, losses: 0, roundDiff: 0 };

        teams[t1].played++;
        teams[t2].played++;

        const s1 = m.team1Score ?? 0;
        const s2 = m.team2Score ?? 0;
        teams[t1].roundDiff += s1 - s2;
        teams[t2].roundDiff += s2 - s1;

        if (m.winnerExternalId === t1) {
            teams[t1].wins++; teams[t1].points += 3;
            teams[t2].losses++;
        } else if (m.winnerExternalId === t2) {
            teams[t2].wins++; teams[t2].points += 3;
            teams[t1].losses++;
        } else {
            teams[t1].draws++; teams[t1].points++;
            teams[t2].draws++; teams[t2].points++;
        }
    }

    return Object.values(teams).sort((a, b) => b.points - a.points || b.wins - a.wins || b.roundDiff - a.roundDiff);
}

function getStandingsRowClass(idx: number, total: number): string {
    if (idx < 2) return 'row-promote';
    if (idx >= total - 2) return 'row-elim';
    return '';
}

onServerPrefetch(async () => {
    await load();
});

onMounted(() => {
    if (!tournament.value) load();
    else loading.value = false;
});
</script>

<style scoped>
.championship-detail {
    width: 100%;
    max-width: 1250px;
    margin: 0 auto;
    padding: 0 1rem 3rem;
    font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif;
    box-sizing: border-box;
}

/* ─── HERO HEADER ─── */
.hero-header {
    position: relative;
    border-radius: 12px;
    overflow: hidden;
    margin-bottom: 1.5rem;
    min-height: 180px;
    display: flex;
    align-items: flex-end;
}

.hero-bg {
    position: absolute;
    inset: 0;
}
.hero-bg img {
    width: 100%;
    height: 100%;
    object-fit: cover;
}

.hero-overlay {
    position: absolute;
    inset: 0;
    background: linear-gradient(to top, #0B0E13 0%, rgba(11,14,19,0.85) 40%, rgba(11,14,19,0.5) 100%);
}

.game-bg-csgo { background: linear-gradient(135deg, #0B0E13 0%, #16213e 100%); }
.game-bg-valorant { background: linear-gradient(135deg, #0B0E13 0%, #2d1b4e 100%); }
.game-bg-lol { background: linear-gradient(135deg, #0B0E13 0%, #1a3a3a 100%); }
.game-bg-dota2 { background: linear-gradient(135deg, #0B0E13 0%, #3d1f1f 100%); }
.game-bg-r6siege { background: linear-gradient(135deg, #0B0E13 0%, #2e3d1f 100%); }

.hero-content {
    position: relative;
    z-index: 1;
    padding: 2rem 2rem 1.75rem;
    width: 100%;
}

.hero-left {
    display: flex;
    align-items: flex-end;
    gap: 1.5rem;
}

.hero-logo {
    width: 96px;
    height: 96px;
    border-radius: 12px;
    background: #131923;
    border: 2px solid #293241;
    display: flex;
    align-items: center;
    justify-content: center;
    overflow: hidden;
    flex-shrink: 0;
}
.hero-logo img { width: 100%; height: 100%; object-fit: contain; }
.logo-initials { font-size: 1.5rem; font-weight: 800; color: #A2ADBA; }

.hero-info { display: flex; flex-direction: column; gap: 0.5rem; }

.hero-badges { display: flex; gap: 0.5rem; flex-wrap: wrap; }

.hbadge {
    font-size: 0.6875rem;
    font-weight: 700;
    padding: 0.2rem 0.625rem;
    border-radius: 4px;
    text-transform: uppercase;
    letter-spacing: 0.04em;
}

.status-ongoing { background: rgba(229,62,62,0.2); color: #fc8181; border: 1px solid rgba(229,62,62,0.4); }
.status-upcoming { background: rgba(49,130,206,0.2); color: #63b3ed; border: 1px solid rgba(49,130,206,0.4); }
.status-finished { background: rgba(74,85,104,0.3); color: #A2ADBA; border: 1px solid #293241; }

.tier-s { background: rgba(236,201,75,0.15); color: #ecc94b; border: 1px solid rgba(236,201,75,0.4); }
.tier-a { background: rgba(117,70,216,0.15); color: #b794f4; border: 1px solid rgba(117,70,216,0.4); }
.tier-b { background: rgba(49,130,206,0.15); color: #63b3ed; border: 1px solid rgba(49,130,206,0.4); }
.tier-c { background: rgba(104,211,145,0.15); color: #68d391; border: 1px solid rgba(104,211,145,0.4); }
.tier-d { background: rgba(74,85,104,0.2); color: #A2ADBA; border: 1px solid #293241; }

.format-badge { background: #192230; color: #A2ADBA; border: 1px solid #293241; }

.hero-title {
    font-size: 1.75rem;
    font-weight: 800;
    color: #F2F5F8;
    margin: 0;
    line-height: 1.2;
}

.hero-meta {
    display: flex;
    align-items: center;
    gap: 0.5rem;
    flex-wrap: wrap;
}
.meta-item { font-size: 0.875rem; color: #A2ADBA; font-weight: 500; }
.meta-muted { color: #6b7a8d; }
.meta-sep { color: #293241; font-size: 0.75rem; }

/* ─── STAT INDICATORS ─── */
.stats-row {
    display: grid;
    grid-template-columns: repeat(4, 1fr);
    gap: 1rem;
    margin-bottom: 1.5rem;
}

.stat-card {
    background: #131923;
    border: 1px solid #293241;
    border-radius: 8px;
    padding: 1rem 1.25rem;
    display: flex;
    flex-direction: column;
    gap: 0.25rem;
}

.stat-label {
    font-size: 0.6875rem;
    font-weight: 700;
    color: #A2ADBA;
    text-transform: uppercase;
    letter-spacing: 0.06em;
}

.stat-value {
    font-size: 1.25rem;
    font-weight: 800;
    color: #F2F5F8;
}
.stat-value.prize-money { color: #ecc94b; }
.stat-value.prize-slot { color: #63b3ed; }
.stat-value.stat-date { font-size: 0.9375rem; font-weight: 600; }

/* ─── TABS ─── */
.tabs-bar {
    display: flex;
    gap: 0;
    border-bottom: 2px solid #192230;
    margin-bottom: 1.5rem;
}

.tab-btn {
    padding: 0.75rem 1.5rem;
    font-weight: 600;
    font-size: 0.875rem;
    color: #A2ADBA;
    background: none;
    border: none;
    cursor: pointer;
    border-bottom: 2px solid transparent;
    margin-bottom: -2px;
    transition: color 0.15s;
}
.tab-btn:hover { color: #F2F5F8; }
.tab-btn.active { color: #B9F34A; border-bottom-color: #B9F34A; }

/* ─── OVERVIEW LAYOUT ─── */
.overview-layout {
    display: grid;
    grid-template-columns: 1fr 280px;
    gap: 1.5rem;
    align-items: start;
}

.overview-main { display: flex; flex-direction: column; gap: 1.5rem; min-width: 0; }

/* ─── CHAMPION CARD ─── */
.champion-card {
    background: linear-gradient(135deg, rgba(236,201,75,0.08) 0%, #131923 100%);
    border: 1px solid rgba(236,201,75,0.3);
    border-radius: 10px;
    padding: 1.25rem 1.5rem;
    display: flex;
    align-items: center;
    gap: 1.25rem;
}

.champion-label {
    font-size: 0.6875rem;
    font-weight: 800;
    color: #ecc94b;
    text-transform: uppercase;
    letter-spacing: 0.08em;
    writing-mode: vertical-lr;
    transform: rotate(180deg);
}

.champion-info {
    display: flex;
    align-items: center;
    gap: 1rem;
    flex: 1;
}

.champion-logo {
    width: 56px;
    height: 56px;
    border-radius: 8px;
    background: #192230;
    border: 2px solid rgba(236,201,75,0.3);
    display: flex;
    align-items: center;
    justify-content: center;
    overflow: hidden;
    flex-shrink: 0;
}
.champion-logo img { width: 100%; height: 100%; object-fit: contain; }
.champion-logo span { font-size: 1rem; font-weight: 800; color: #ecc94b; }

.champion-name { font-size: 1.25rem; font-weight: 800; color: #ecc94b; }

.runner-up {
    display: flex;
    align-items: center;
    gap: 0.5rem;
    margin-left: auto;
    padding-left: 1rem;
    border-left: 1px solid #293241;
}
.ru-label { font-size: 0.75rem; color: #A2ADBA; font-weight: 600; }
.ru-logo {
    width: 28px; height: 28px; border-radius: 4px; background: #192230;
    display: flex; align-items: center; justify-content: center; overflow: hidden;
}
.ru-logo img { width: 100%; height: 100%; object-fit: contain; }
.ru-logo span { font-size: 0.5rem; font-weight: 700; color: #A2ADBA; }
.ru-name { font-size: 0.875rem; color: #A2ADBA; font-weight: 600; }

/* ─── SECTION CARDS ─── */
.section-card {
    background: #131923;
    border: 1px solid #293241;
    border-radius: 10px;
    overflow: hidden;
}

.section-header {
    font-size: 0.75rem;
    font-weight: 800;
    color: #A2ADBA;
    text-transform: uppercase;
    letter-spacing: 0.08em;
    padding: 1rem 1.25rem 0.75rem;
}

/* ─── SIDEBAR ─── */
.overview-sidebar { position: sticky; top: 5rem; }

.sidebar-card {
    background: #131923;
    border: 1px solid #293241;
    border-radius: 10px;
    padding: 1.25rem;
}

.sidebar-title {
    font-size: 0.6875rem;
    font-weight: 800;
    color: #A2ADBA;
    text-transform: uppercase;
    letter-spacing: 0.08em;
    margin-bottom: 0.75rem;
}

.sidebar-row {
    display: flex;
    justify-content: space-between;
    align-items: center;
    padding: 0.375rem 0;
}

.sidebar-label {
    font-size: 0.8125rem;
    color: #6b7a8d;
    font-weight: 500;
}

.sidebar-val {
    font-size: 0.8125rem;
    color: #F2F5F8;
    font-weight: 600;
    text-align: right;
}

.sidebar-prize { color: #ecc94b; }

.tier-text-s { color: #ecc94b; }
.tier-text-a { color: #b794f4; }
.tier-text-b { color: #63b3ed; }
.tier-text-c { color: #68d391; }
.tier-text-d { color: #A2ADBA; }

.sidebar-divider {
    height: 1px;
    background: #293241;
    margin: 1rem 0;
}

.sidebar-dates {
    display: grid;
    grid-template-columns: 1fr 1fr;
    gap: 0.5rem;
}
.sidebar-dates > div { display: flex; flex-direction: column; gap: 0.25rem; }
.sidebar-date-val { color: #B9F34A; font-size: 0.8125rem; }

/* ─── PHASE SUB-TABS ─── */
.phase-tabs {
    display: flex;
    border-bottom: 1px solid #293241;
    padding: 0 1.25rem;
    gap: 0;
    overflow-x: auto;
}

.phase-tab {
    padding: 0.625rem 1rem;
    font-size: 0.8125rem;
    font-weight: 600;
    color: #A2ADBA;
    background: none;
    border: none;
    cursor: pointer;
    border-bottom: 2px solid transparent;
    margin-bottom: -1px;
    white-space: nowrap;
    text-transform: uppercase;
    letter-spacing: 0.03em;
    transition: color 0.15s;
}
.phase-tab:hover { color: #F2F5F8; }
.phase-tab.active { color: #B9F34A; border-bottom-color: #B9F34A; }

/* ─── BRACKET PHASE VIEW ─── */
.bracket-phase-view { padding: 1rem; }

.bk-matches-grid {
    display: grid;
    grid-template-columns: repeat(auto-fill, minmax(210px, 1fr));
    gap: 0.75rem;
}

.empty-phase {
    grid-column: 1 / -1;
    text-align: center;
    padding: 2rem;
    color: #6b7a8d;
    font-size: 0.875rem;
}

.bk-match {
    position: relative;
    background: #192230;
    border: 1px solid #293241;
    border-radius: 8px;
    overflow: hidden;
    transition: border-color 0.15s;
}
.bk-match:hover { border-color: #3d4f63; }
.bk-match.is-live { border-color: #e53e3e; box-shadow: 0 0 0 1px rgba(229,62,62,0.2); }

.bk-live-dot {
    position: absolute; top: 6px; right: 8px;
    width: 6px; height: 6px; border-radius: 50%;
    background: #fc8181;
    animation: pulse-dot 1.2s ease-in-out infinite;
}
@keyframes pulse-dot {
    0%, 100% { opacity: 1; transform: scale(1); }
    50% { opacity: 0.5; transform: scale(0.8); }
}

.bk-team {
    display: flex; align-items: center; gap: 0.5rem;
    padding: 0.5rem 0.75rem; font-size: 0.8125rem; color: #A2ADBA;
}
.bk-team.winner { color: #F2F5F8; font-weight: 600; background: rgba(185,243,74,0.04); }
.bk-team.loser { color: #6b7a8d; }
.bk-team.live { color: #fc8181; }

.bk-logo {
    width: 22px; height: 22px; border-radius: 3px; background: rgba(255,255,255,0.12);
    display: flex; align-items: center; justify-content: center;
    overflow: hidden; flex-shrink: 0;
}
.bk-logo img { width: 100%; height: 100%; object-fit: contain; padding: 1px; }
.bk-logo span { font-size: 0.5rem; font-weight: 700; color: #6b7a8d; }

.bk-name { flex: 1; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.bk-score { font-weight: 700; font-size: 0.9375rem; min-width: 1.25rem; text-align: right; color: #6b7a8d; }
.bk-team.winner .bk-score { color: #B9F34A; }
.bk-divider { height: 1px; background: #293241; }
.bk-footer { display: flex; justify-content: space-between; padding: 0.3rem 0.75rem; font-size: 0.5625rem; color: #6b7a8d; border-top: 1px solid #293241; }

/* ─── STANDINGS TABLE ─── */
.groups-area {
    display: grid;
    grid-template-columns: repeat(auto-fit, minmax(300px, 1fr));
    gap: 1.5rem;
    padding: 1rem 1.25rem;
}

.group-title {
    font-size: 0.75rem;
    font-weight: 800;
    color: #A2ADBA;
    text-transform: uppercase;
    letter-spacing: 0.08em;
    margin-bottom: 0.625rem;
}

.standings-table {
    width: 100%;
    border-collapse: collapse;
    font-size: 0.8125rem;
}

.standings-table th {
    color: #6b7a8d;
    font-size: 0.6875rem;
    font-weight: 700;
    text-transform: uppercase;
    padding: 0.375rem 0.5rem;
    text-align: center;
    border-bottom: 1px solid #293241;
}
.standings-table th:first-child,
.standings-table th:nth-child(2) { text-align: left; }

.standings-table td {
    padding: 0.5rem 0.5rem;
    color: #A2ADBA;
    text-align: center;
    border-bottom: 1px solid #192230;
}

.standings-table .rank { color: #6b7a8d; font-weight: 700; font-size: 0.75rem; }
.standings-table .team-cell { display: flex; align-items: center; gap: 0.5rem; font-weight: 600; color: #F2F5F8; text-align: left; white-space: nowrap; }
.standings-table .pts { font-weight: 700; color: #F2F5F8; }
.standings-table .win { color: #B9F34A; }
.standings-table .loss { color: #fc8181; }
.standings-table .sr-pos { color: #B9F34A; font-weight: 600; }
.standings-table .sr-neg { color: #fc8181; font-weight: 600; }

.row-promote td:first-child { border-left: 3px solid #B9F34A; }
.row-elim td:first-child { border-left: 3px solid #e53e3e; }

.standings-legend {
    margin-top: 0.5rem;
    display: flex;
    flex-direction: column;
    gap: 0.25rem;
    font-size: 0.6875rem;
}
.legend-promote { color: #B9F34A; }
.legend-elim { color: #e53e3e; }

/* ─── MATCH ROW (generic phase) ─── */
.phase-match-list { padding: 0.5rem 0; }

.match-row {
    display: grid;
    grid-template-columns: 90px 44px 1fr 90px;
    align-items: center;
    gap: 0.75rem;
    padding: 0.625rem 1.25rem;
    border-bottom: 1px solid #192230;
    font-size: 0.8125rem;
}
.match-row:last-child { border-bottom: none; }

.mr-phase { font-size: 0.6875rem; color: #6b7a8d; text-transform: uppercase; font-weight: 600; }
.mr-format { font-size: 0.6875rem; color: #6b7a8d; text-align: center; background: #192230; padding: 0.125rem 0.375rem; border-radius: 3px; }
.mr-teams { display: flex; align-items: center; gap: 0.5rem; }
.mr-team { display: flex; align-items: center; gap: 0.375rem; flex: 1; color: #A2ADBA; }
.mr-team.right { flex-direction: row-reverse; }
.mr-team.winner { color: #F2F5F8; font-weight: 600; }
.mr-team.loser { color: #6b7a8d; }
.mr-score { font-weight: 700; font-size: 1rem; color: #F2F5F8; min-width: 1.25rem; text-align: center; }
.mr-sep { color: #293241; font-size: 0.75rem; }
.mr-date { font-size: 0.6875rem; color: #6b7a8d; text-align: right; }

/* ─── CALENDAR ─── */
.cal-group-label {
    font-size: 0.6875rem; font-weight: 800; color: #A2ADBA;
    text-transform: uppercase; letter-spacing: 0.08em;
    padding: 0.75rem 1.25rem 0.5rem;
}

.cal-day-header {
    font-size: 0.75rem; font-weight: 700; color: #6b7a8d;
    text-transform: uppercase; background: #0B0E13;
    padding: 0.5rem 1.25rem; letter-spacing: 0.04em;
    border-top: 1px solid #293241; border-bottom: 1px solid #293241;
}

.cal-match {
    display: grid;
    grid-template-columns: 48px 1fr 120px;
    align-items: center;
    gap: 0.75rem;
    padding: 0.75rem 1.25rem;
    border-bottom: 1px solid #192230;
    transition: background 0.1s;
}
.cal-match:hover { background: #192230; }
.cal-match:last-child { border-bottom: none; }

.cal-time { font-size: 0.75rem; color: #6b7a8d; font-weight: 600; text-align: center; }
.cal-time-live { color: #fc8181; }
.cal-match-live { border-left: 2px solid #e53e3e; background: rgba(229,62,62,0.04); }
.live-badge {
    display: inline-block; font-size: 0.5625rem; font-weight: 800;
    color: #fff; background: #e53e3e; padding: 0.15rem 0.4rem;
    border-radius: 3px; text-transform: uppercase; letter-spacing: 0.05em;
    animation: live-pulse 1.5s ease-in-out infinite;
}
@keyframes live-pulse { 0%, 100% { opacity: 1; } 50% { opacity: 0.65; } }

.cal-teams {
    display: flex;
    align-items: center;
    gap: 0.375rem;
    justify-content: center;
}

.cal-team {
    display: flex;
    align-items: center;
    gap: 0.375rem;
    flex: 1;
    min-width: 0;
    font-size: 0.8125rem;
    color: #A2ADBA;
    font-weight: 500;
    overflow: hidden;
    white-space: nowrap;
    padding: 0.2rem 0.375rem;
    border-radius: 4px;
    justify-content: flex-start;
    flex-direction: row-reverse;
}
.cal-team.right { flex-direction: row; justify-content: flex-start; }
.cal-winner {
    color: #F2F5F8;
    font-weight: 700;
    border-right: 3px solid rgba(185,243,74,0.6);
}
.cal-team.right.cal-winner {
    border-right: none;
    border-left: 3px solid rgba(185,243,74,0.6);
}
.cal-loser {
    color: #6b7a8d;
    border-right: 3px solid rgba(252,129,129,0.35);
}
.cal-team.right.cal-loser {
    border-right: none;
    border-left: 3px solid rgba(252,129,129,0.35);
}

.cal-score {
    font-weight: 700;
    font-size: 0.9375rem;
    color: #6b7a8d;
    min-width: 1.5rem;
    text-align: center;
    border-radius: 4px;
    padding: 0.1rem 0.25rem;
}
.cal-score.win {
    color: #B9F34A;
    background: rgba(185,243,74,0.1);
}
.cal-score.loss {
    color: #fc8181;
    background: rgba(252,129,129,0.08);
}

.cal-format {
    font-size: 0.6875rem;
    font-weight: 700;
    color: #6b7a8d;
    background: #192230;
    border: 1px solid #293241;
    padding: 0.125rem 0.4rem;
    border-radius: 3px;
    white-space: nowrap;
    flex-shrink: 0;
    letter-spacing: 0.04em;
}
.cal-format.md1 { color: #f6ad55; border-color: rgba(246,173,85,0.3); background: rgba(246,173,85,0.06); }
.cal-format.md3 { color: #63b3ed; border-color: rgba(99,179,237,0.3); background: rgba(99,179,237,0.06); }
.cal-format.md5 { color: #7546D8; border-color: rgba(117,70,216,0.3); background: rgba(117,70,216,0.06); }

.cal-league {
    font-size: 0.6875rem; color: #6b7a8d;
    overflow: hidden; text-overflow: ellipsis; white-space: nowrap;
}

.cal-phase { font-size: 0.6875rem; color: #6b7a8d; text-align: right; }

/* ─── COMMON ─── */
.team-icon-sm {
    width: 24px; height: 24px; border-radius: 3px; background: rgba(255,255,255,0.12);
    display: flex; align-items: center; justify-content: center;
    overflow: hidden; flex-shrink: 0;
}
.team-icon-sm img { width: 100%; height: 100%; object-fit: contain; padding: 1px; }
.team-icon-sm span { font-size: 0.5625rem; font-weight: 700; color: #6b7a8d; }

/* ─── EMPTY STATES ─── */
.empty-overview {
    text-align: center;
    padding: 3.5rem 2rem;
}

.empty-icon-wrap {
    margin-bottom: 1rem;
    opacity: 0.5;
}

.empty-overview h4 {
    font-size: 1rem;
    color: #F2F5F8;
    margin: 0 0 0.5rem;
    font-weight: 700;
}

.empty-overview p {
    font-size: 0.875rem;
    color: #A2ADBA;
    margin: 0;
    max-width: 400px;
    margin-left: auto;
    margin-right: auto;
}

/* ─── TEAMS GRID ─── */
.teams-grid {
    display: grid;
    grid-template-columns: repeat(auto-fill, minmax(200px, 1fr));
    gap: 0.75rem;
}

.team-card {
    display: flex;
    align-items: center;
    gap: 0.75rem;
    padding: 1rem;
    background: #131923;
    border: 1px solid #293241;
    border-radius: 8px;
    text-decoration: none;
    color: #F2F5F8;
    transition: border-color 0.15s, background 0.15s;
}
.team-card.clickable:hover { border-color: #B9F34A; background: #192230; }

.team-logo {
    width: 40px; height: 40px; border-radius: 6px; background: #192230;
    display: flex; align-items: center; justify-content: center;
    overflow: hidden; flex-shrink: 0;
}
.team-logo img { width: 100%; height: 100%; object-fit: contain; }
.team-logo span { font-size: 0.75rem; font-weight: 700; color: #A2ADBA; }

.team-info { display: flex; flex-direction: column; gap: 0.125rem; min-width: 0; }
.team-name { font-size: 0.875rem; font-weight: 600; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.team-region { font-size: 0.75rem; color: #A2ADBA; }

/* ─── LOADING / ERROR ─── */
.loading-page, .error-page, .not-found { display: flex; align-items: center; justify-content: center; min-height: 60vh; text-align: center; }
.loading-container, .error-container { display: flex; flex-direction: column; align-items: center; gap: 1rem; }
.spinner { width: 48px; height: 48px; border: 3px solid #293241; border-top-color: #B9F34A; border-radius: 50%; animation: spin 0.8s linear infinite; }
@keyframes spin { to { transform: rotate(360deg); } }
.loading-container p, .error-container p { color: #A2ADBA; font-size: 0.875rem; margin: 0; }
.retry-button { background: #B9F34A; color: #0B0E13; border: none; padding: 0.5rem 1.5rem; border-radius: 6px; font-weight: 700; cursor: pointer; }
.retry-button:hover { background: #d4ff7a; }
.not-found h2 { color: #F2F5F8; margin: 0 0 1rem; }
.back-link { color: #B9F34A; text-decoration: none; font-weight: 600; }

.tab-content { padding: 0; }

/* ─── RESPONSIVE ─── */
@media (max-width: 900px) {
    .overview-layout {
        grid-template-columns: 1fr;
    }
    .overview-sidebar { position: static; }
    .stats-row { grid-template-columns: repeat(2, 1fr); }
}

@media (max-width: 768px) {
    .hero-content { padding: 1.25rem; }
    .hero-left { flex-direction: column; align-items: flex-start; gap: 1rem; }
    .hero-logo { width: 64px; height: 64px; }
    .hero-title { font-size: 1.25rem; }
    .stats-row { grid-template-columns: repeat(2, 1fr); gap: 0.75rem; }
    .stat-card { padding: 0.75rem 1rem; }
    .stat-value { font-size: 1rem; }
    .groups-area { grid-template-columns: 1fr; }
    .match-row { grid-template-columns: 1fr; }
    .cal-match { grid-template-columns: 40px 1fr; }
    .cal-league, .cal-phase { display: none; }
    .champion-card { flex-direction: column; text-align: center; }
    .champion-label { writing-mode: horizontal-tb; transform: none; }
    .runner-up { margin-left: 0; border-left: none; padding-left: 0; border-top: 1px solid #293241; padding-top: 0.75rem; margin-top: 0.5rem; }
    .teams-grid { grid-template-columns: repeat(auto-fill, minmax(160px, 1fr)); }
    .tabs-bar { overflow-x: auto; }
    .tab-btn { white-space: nowrap; padding: 0.75rem 1rem; font-size: 0.8125rem; }
}

@media (max-width: 480px) {
    .stats-row { grid-template-columns: 1fr 1fr; }
    .bk-matches-grid { grid-template-columns: 1fr; }
}
</style>
