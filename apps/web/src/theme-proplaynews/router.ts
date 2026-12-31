import {
    createMemoryHistory, createWebHistory,
    createRouter as _createRouter
} from 'vue-router';

export function createRouter() {
    return _createRouter({
        history: import.meta.env.SSR ? createMemoryHistory() : createWebHistory(),
        routes: [
            {
                path: '/',
                component: () => import('./templates/TemplateDefault.vue'),
                children: [
                    { path: '', component: () => import('./views/PageHome.vue') },
                    { path: '/category/:slug', component: () => import('./views/PageCategory.vue') },
                    { path: '/preview/:id', component: () => import('./views/PagePost.vue') },
                    { path: '/preview-page/:id', component: () => import('./views/PagePage.vue') },
                    { path: '/post/:slug', component: () => import('./views/PagePost.vue') },
                    { path: '/noticias/:id/:slug', component: () => import('./views/PagePost.vue') },
                    { path: '/tag/:slug', component: () => import('./views/PageTag.vue') },
                    { path: '/author/:slug', component: () => import('./views/PageAuthor.vue') },
                    { path: '/contato', component: () => import('./views/ContactPage.vue') },
                    { path: '/terms-of-service', component: () => import('./views/TermsOfService.vue') },
                    { path: '/terms-of-privacy', component: () => import('./views/TermsOfPrivacy.vue') },
                    { path: '/campeonatos', component: () => import('./views/PageChampionships.vue') },
                    { path: '/campeonatos/:slug', component: () => import('./views/PageChampionship.vue') },
                    { path: '/ranking', component: () => import('./views/PageRanking.vue') },
                    { path: '/jogadores/free-agents', component: () => import('./views/PageFreeAgents.vue') },
                    { path: '/jogadores', component: () => import('./views/PagePlayers.vue') },
                    { path: '/jogador/:slug', component: () => import('./views/PagePlayer.vue') },
                    { path: '/time/:slug', component: () => import('./views/PageTeam.vue') },
                    { path: '/partidas', component: () => import('./views/PageMatches.vue') },
                    { path: '/partida/:id', component: () => import('./views/PageMatch.vue') },
                    { path: '/noticias', component: () => import('./views/PageNews.vue') },
                    { path: '/:slug', component: () => import('./views/PagePost.vue') }
                ]
            }
        ]
    });
}