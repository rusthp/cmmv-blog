<template>
    <div class="flex flex-col min-h-screen" style="background: var(--bg-color) !important; background-attachment: fixed !important;">
        <!-- Header -->
        <header class="sticky top-0 z-50" style="background: #0D1117; border-bottom: 1px solid #293241;">
            <div class="max-w-[1200px] mx-auto px-4">
                <div class="flex justify-between items-center h-14">
                    <!-- Logo -->
                    <div class="flex-shrink-0">
                        <a href="/" class="flex items-center gap-2 text-decoration-none">
                            <img src="/src/theme-proplaynews/assets/android-icon-96x96.png" width="32" height="32" alt="ProPlayNews" title="ProPlayNews" fetchpriority="high" class="rounded-sm">
                            <span class="text-lg font-extrabold tracking-tight" style="color: #F2F5F8;">PROPLAY<span style="color: #B9F34A;">NEWS</span></span>
                        </a>
                    </div>

                    <!-- Desktop Navigation -->
                    <nav class="hidden md:flex items-center space-x-1">
                        <a href="/noticias"
                            class="nav-link-new"
                        >Notícias</a>
                        <a href="/partidas"
                            class="nav-link-new"
                        >Partidas</a>
                        <a href="/jogadores"
                            class="nav-link-new"
                        >Jogadores</a>
                        <a href="/campeonatos"
                            class="nav-link-new"
                        >Campeonatos</a>
                        <a href="/ranking"
                            class="nav-link-new"
                        >Rankings</a>
                        <template v-for="category in mainNavCategories.rootCategories" :key="category.id">
                            <div v-if="mainNavCategories.childrenMap[category.id]" class="relative">
                                <button
                                    @click="(e) => toggleDropdown(category.id, e)"
                                    class="dropdown-toggle nav-link-new flex items-center"
                                    :class="{'!text-[#B9F34A]': openDropdowns[category.id]}"
                                >
                                    {{ category.name }}
                                    <svg class="ml-1 w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24" xmlns="http://www.w3.org/2000/svg">
                                        <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M19 9l-7 7-7-7"></path>
                                    </svg>
                                </button>
                            </div>
                            <a v-else
                                :href="category.slug === 'campeonatos' ? '/campeonatos' : `/category/${category.slug}`"
                                class="nav-link-new"
                            >
                                {{ category.name }}
                            </a>
                        </template>
                    </nav>

                    <!-- Search and User -->
                    <div class="hidden md:flex items-center space-x-4">
                        <button @click="openSearchModal" class="text-[#A2ADBA] hover:text-[#F2F5F8] transition-colors" title="Pesquisar" aria-label="Pesquisar">
                            <svg xmlns="http://www.w3.org/2000/svg" class="h-5 w-5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                                <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z" />
                            </svg>
                        </button>
                        <span class="text-[#293241]">|</span>
                        <a href="#" class="text-[#A2ADBA] hover:text-[#F2F5F8] transition-colors" title="Conta" aria-label="Conta">
                            <svg xmlns="http://www.w3.org/2000/svg" class="h-5 w-5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                                <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M16 7a4 4 0 11-8 0 4 4 0 018 0zM12 14a7 7 0 00-7 7h14a7 7 0 00-7-7z" />
                            </svg>
                        </a>
                    </div>

                    <!-- Mobile Menu Button -->
                    <div class="md:hidden flex items-center space-x-3">
                        <button @click="openSearchModal" class="text-[#A2ADBA] hover:text-[#F2F5F8] transition-colors" title="Pesquisar" aria-label="Pesquisar">
                            <svg xmlns="http://www.w3.org/2000/svg" class="h-5 w-5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                                <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z" />
                            </svg>
                        </button>
                        <button @click="mobileMenuOpen = !mobileMenuOpen" class="text-[#A2ADBA]" title="Menu" aria-label="Menu">
                            <svg xmlns="http://www.w3.org/2000/svg" class="h-6 w-6" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                                <path v-if="mobileMenuOpen" stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M6 18L18 6M6 6l12 12" />
                                <path v-else stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M4 6h16M4 12h16M4 18h16" />
                            </svg>
                        </button>
                    </div>
                </div>

                <!-- Mobile Menu -->
                <div v-show="mobileMenuOpen" class="md:hidden py-3 border-t border-[#293241]">
                    <div class="flex flex-col gap-1">
                        <a href="/noticias" class="mobile-nav-link">Notícias</a>
                        <a href="/partidas" class="mobile-nav-link">Partidas</a>
                        <a href="/jogadores" class="mobile-nav-link">Jogadores</a>
                        <a href="/campeonatos" class="mobile-nav-link">Campeonatos</a>
                        <a href="/ranking" class="mobile-nav-link">Rankings</a>
                        <a href="/jogadores/free-agents" class="mobile-nav-link">Free Agents</a>
                    </div>

                    <div class="mt-2 pt-2 border-t border-[#293241] flex flex-col gap-1">
                        <template v-for="category in mainNavCategories.rootCategories" :key="category.id">
                            <div v-if="mainNavCategories.childrenMap[category.id]" class="w-full">
                                <button
                                    @click="(e) => toggleDropdown(category.id, e)"
                                    class="dropdown-toggle flex items-center justify-between w-full mobile-nav-link"
                                    :class="{'!text-[#B9F34A]': openDropdowns[category.id]}"
                                >
                                    {{ category.name }}
                                    <svg class="ml-1 w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                                        <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M19 9l-7 7-7-7"></path>
                                    </svg>
                                </button>
                                <div v-show="openDropdowns[category.id]" class="pl-4 py-1 bg-[#192230] rounded mt-1">
                                    <a v-for="child in mainNavCategories.childrenMap[category.id]"
                                        :key="child.id"
                                        :href="child.slug === 'campeonatos' ? '/campeonatos' : `/category/${child.slug}`"
                                        class="block px-4 py-2 text-sm text-[#A2ADBA] hover:text-[#B9F34A] rounded"
                                    >{{ child.name }}</a>
                                </div>
                            </div>
                            <a v-else
                                :href="category.slug === 'campeonatos' ? '/campeonatos' : `/category/${category.slug}`"
                                class="mobile-nav-link"
                            >{{ category.name }}</a>
                        </template>
                    </div>
                </div>
            </div>
        </header>

        <!-- Dropdowns Portal -->
        <template v-for="category in mainNavCategories.rootCategories" :key="`dropdown-${category.id}`">
                                        <div
                v-if="mainNavCategories.childrenMap[category.id] && openDropdowns[category.id]"
                class="dropdown-menu fixed w-48 rounded-md shadow-lg bg-[#131923] border border-[#293241] z-[9999] hidden md:block"
                :style="{
                    'top': (dropdownPositions[category.id]?.top || 65) + 'px',
                    'left': (dropdownPositions[category.id]?.left || 170) + 'px'
                }"
            >
                <a v-for="child in mainNavCategories.childrenMap[category.id]" :key="child.id"
                    :href="child.slug === 'campeonatos' ? '/campeonatos' : `/category/${child.slug}`"
                    class="block text-[#A2ADBA] hover:bg-[#192230] hover:text-[#B9F34A] px-3 py-2 text-sm transition-colors"
                >
                    {{ child.name }}
                </a>
            </div>
        </template>

        <!-- Main content -->
        <main class="flex-grow max-w-[1200px] mx-auto md:px-4 md:py-6 w-full">
            <div class="flex flex-col lg:flex-row gap-6">
                <router-view />
            </div>
        </main>

        <!-- Newsletter Section -->
        <section class="py-10 mt-8" style="background: #131923; border-top: 1px solid #293241;" id="newsletter-section">
            <div class="max-w-[1200px] mx-auto px-4">
                <div class="flex flex-col md:flex-row items-center justify-between gap-6">
                    <div class="md:w-1/2">
                        <h3 class="text-2xl font-bold mb-2 text-[#F2F5F8]">Inscreva-se em nossa Newsletter</h3>
                        <p class="text-[#A2ADBA] mb-4">
                            Receba cobertura competitiva, transferências e movimentações do cenário diretamente no seu e-mail.
                        </p>
                    </div>
                    <div class="md:w-1/2 w-full">
                        <form class="flex w-full" @submit.prevent="subscribeNewsletter">
                            <input type="email" required placeholder="Seu email" v-model="newsletterEmail"
                                :disabled="newsletterStatus === 'sending'"
                                class="flex-grow px-4 py-3 rounded-l-md border-0 bg-[#192230] text-[#F2F5F8] placeholder-[#4a5568] focus:outline-none focus:ring-2 focus:ring-[#B9F34A]">
                            <button type="submit" :disabled="newsletterStatus === 'sending'" class="bg-[#B9F34A] text-[#0B0E13] font-bold px-6 py-3 rounded-r-md hover:bg-[#d4ff7a] transition-colors whitespace-nowrap disabled:opacity-60">
                                {{ newsletterStatus === 'sending' ? 'Enviando…' : 'Assinar' }}
                            </button>
                        </form>
                        <p v-if="newsletterStatus === 'done'" class="mt-2 text-sm text-[#B9F34A]">Pronto! Você vai receber as novidades no seu e-mail.</p>
                        <p v-else-if="newsletterStatus === 'error'" class="mt-2 text-sm text-red-400">Não foi possível assinar agora. Confira o e-mail e tente de novo.</p>
                    </div>
                </div>
            </div>
        </section>

        <!-- Footer -->
        <footer style="background: #0B0E13; border-top: 1px solid #293241;" class="text-[#A2ADBA]">
            <div class="max-w-[1200px] mx-auto px-4 py-10">
                <div class="grid grid-cols-1 md:grid-cols-3 gap-8">
                    <div>
                        <div class="flex items-center gap-1 mb-4">
                            <span class="text-xl font-black text-white tracking-tight">PROPLAY</span>
                            <span class="text-xl font-black text-[#B9F34A] tracking-tight">NEWS</span>
                        </div>
                        <p class="text-sm mb-5 leading-relaxed">
                            Cobertura competitiva de CS2, VALORANT, Dota 2, Rainbow Six e League of Legends.
                            Resultados, transferências e análises do cenário esports.
                        </p>
                        <div class="flex space-x-4">
                            <a v-if="settings['blog.twitter']" :href="`https://twitter.com/${settings['blog.twitter']}`" target="_blank" class="text-[#A2ADBA] hover:text-[#B9F34A] transition-colors" aria-label="Twitter">
                                <svg xmlns="http://www.w3.org/2000/svg" class="h-5 w-5" viewBox="0 0 24 24" fill="currentColor">
                                    <path d="M23.953 4.57a10 10 0 01-2.825.775 4.958 4.958 0 002.163-2.723 10.054 10.054 0 01-3.127 1.184 4.92 4.92 0 00-8.384 4.482C7.69 8.095 4.067 6.13 1.64 3.162a4.822 4.822 0 00-.666 2.475c0 1.71.87 3.213 2.188 4.096a4.904 4.904 0 01-2.228-.616v.06a4.923 4.923 0 003.946 4.827 4.996 4.996 0 01-2.212.085 4.936 4.936 0 004.604 3.417 9.867 9.867 0 01-6.102 2.105c-.39 0-.779-.023-1.17-.067a13.995 13.995 0 007.557 2.209c9.053 0 13.998-7.496 13.998-13.985 0-.21 0-.42-.015-.63A9.935 9.935 0 0024 4.59z"/>
                                </svg>
                            </a>
                            <a v-if="settings['blog.discord']" :href="`https://discord.gg/${settings['blog.discord']}`" target="_blank" class="text-[#A2ADBA] hover:text-[#B9F34A] transition-colors" aria-label="Discord">
                                <svg xmlns="http://www.w3.org/2000/svg" class="h-5 w-5" viewBox="0 0 24 24" fill="currentColor">
                                    <path d="M20.317 4.3698a19.7913 19.7913 0 00-4.8851-1.5152.0741.0741 0 00-.0785.0371c-.211.3753-.4447.8648-.6083 1.2495-1.8447-.2762-3.68-.2762-5.4868 0-.1636-.3847-.4058-.8742-.6177-1.2495a.077.077 0 00-.0785-.037 19.7363 19.7363 0 00-4.8852 1.515.0699.0699 0 00-.0321.0277C.5334 9.0458-.319 13.5799.0992 18.0578a.0824.0824 0 00.0312.0561c2.0528 1.5076 4.0413 2.4228 5.9929 3.0294a.0777.0777 0 00.0842-.0276c.4616-.6304.8731-1.2952 1.226-1.9942a.076.076 0 00-.0416-.1057c-.6528-.2476-1.2743-.5495-1.8722-.8923a.077.077 0 01-.0076-.1277c.1258-.0943.2517-.1923.3718-.2914a.0743.0743 0 01.0776-.0105c3.9278 1.7933 8.18 1.7933 12.0614 0a.0739.0739 0 01.0785.0095c.1202.099.246.1981.3728.2924a.077.077 0 01-.0066.1276 12.2986 12.2986 0 01-1.873.8914.0766.0766 0 00-.0407.1067c.3604.698.7719 1.3628 1.225 1.9932a.076.076 0 00.0842.0286c1.961-.6067 3.9495-1.5219 6.0023-3.0294a.077.077 0 00.0313-.0552c.5004-5.177-.8382-9.6739-3.5485-13.6604a.061.061 0 00-.0312-.0286z"/>
                                </svg>
                            </a>
                            <a v-if="settings['blog.instagram']" :href="`https://instagram.com/${settings['blog.instagram']}`" target="_blank" class="text-[#A2ADBA] hover:text-[#B9F34A] transition-colors" aria-label="Instagram">
                                <svg xmlns="http://www.w3.org/2000/svg" class="h-5 w-5" viewBox="0 0 24 24" fill="currentColor">
                                    <path d="M12 2.163c3.204 0 3.584.012 4.85.07 3.252.148 4.771 1.691 4.919 4.919.058 1.265.069 1.645.069 4.849 0 3.205-.012 3.584-.069 4.849-.149 3.225-1.664 4.771-4.919 4.919-1.266.058-1.644.07-4.85.07-3.204 0-3.584-.012-4.849-.07-3.26-.149-4.771-1.699-4.919-4.92-.058-1.265-.07-1.644-.07-4.849 0-3.204.013-3.583.07-4.849.149-3.227 1.664-4.771 4.919-4.919 1.266-.057 1.645-.069 4.849-.069zM12 0C8.741 0 8.333.014 7.053.072 2.695.272.273 2.69.073 7.052.014 8.333 0 8.741 0 12c0 3.259.014 3.668.072 4.948.2 4.358 2.618 6.78 6.98 6.98C8.333 23.986 8.741 24 12 24c3.259 0 3.668-.014 4.948-.072 4.354-.2 6.782-2.618 6.979-6.98.059-1.28.073-1.689.073-4.948 0-3.259-.014-3.667-.072-4.947-.196-4.354-2.617-6.78-6.979-6.98C15.668.014 15.259 0 12 0zm0 5.838a6.162 6.162 0 100 12.324 6.162 6.162 0 000-12.324zM12 16a4 4 0 110-8 4 4 0 010 8zm6.406-11.845a1.44 1.44 0 100 2.881 1.44 1.44 0 000-2.881z"/>
                                </svg>
                            </a>
                            <a v-if="settings['blog.youtube']" :href="`https://youtube.com/${settings['blog.youtube']}`" target="_blank" class="text-[#A2ADBA] hover:text-[#B9F34A] transition-colors" aria-label="Youtube">
                                <svg xmlns="http://www.w3.org/2000/svg" class="h-5 w-5" viewBox="0 0 24 24" fill="currentColor">
                                    <path d="M19.615 3.184c-3.604-.246-11.631-.245-15.23 0-3.897.266-4.356 2.62-4.385 8.816.029 6.185.484 8.549 4.385 8.816 3.6.245 11.626.246 15.23 0 3.897-.266 4.356-2.62 4.385-8.816-.029-6.185-.484-8.549-4.385-8.816zm-10.615 12.816v-8l8 3.993-8 4.007z"/>
                                </svg>
                            </a>
                            <a v-if="settings['blog.telegram']" :href="`https://t.me/${settings['blog.telegram']}`" target="_blank" class="text-[#A2ADBA] hover:text-[#B9F34A] transition-colors" aria-label="Telegram">
                                <svg xmlns="http://www.w3.org/2000/svg" class="h-5 w-5" viewBox="0 0 24 24" fill="currentColor">
                                    <path d="M11.944 0A12 12 0 0 0 0 12a12 12 0 0 0 12 12 12 12 0 0 0 12-12A12 12 0 0 0 12 0a12 12 0 0 0-.056 0zm4.962 7.224c.1-.002.321.023.465.14a.506.506 0 0 1 .171.325c.016.093.036.306.02.472-.18 1.898-.962 6.502-1.36 8.627-.168.9-.499 1.201-.82 1.23-.696.065-1.225-.46-1.9-.902-1.056-.693-1.653-1.124-2.678-1.8-1.185-.78-.417-1.21.258-1.91.177-.184 3.247-2.977 3.307-3.23.007-.032.014-.15-.056-.212s-.174-.041-.249-.024c-.106.024-1.793 1.14-5.061 3.345-.48.33-.913.49-1.302.48-.428-.008-1.252-.241-1.865-.44-.752-.245-1.349-.374-1.297-.789.027-.216.325-.437.893-.663 3.498-1.524 5.83-2.529 6.998-3.014 3.332-1.386 4.025-1.627 4.476-1.635z"/>
                                </svg>
                            </a>
                        </div>
                    </div>

                    <div>
                        <h3 class="text-sm font-bold mb-4 text-[#F2F5F8] uppercase tracking-wider">Jogos</h3>
                        <ul class="space-y-2 text-sm">
                            <li v-for="(category, index) in categoriesColumns[0]" :key="category.id">
                                <a :href="`/category/${category.slug}`" class="hover:text-[#B9F34A] transition-colors">
                                    {{ category.name }}
                                </a>
                            </li>
                            <li v-for="category in categoriesColumns[1]" :key="category.id">
                                <a :href="`/category/${category.slug}`" class="hover:text-[#B9F34A] transition-colors">
                                    {{ category.name }}
                                </a>
                            </li>
                        </ul>
                    </div>

                    <div>
                        <h3 class="text-sm font-bold mb-4 text-[#F2F5F8] uppercase tracking-wider">Navegação</h3>
                        <ul class="space-y-2 text-sm">
                            <li><a href="/noticias" class="hover:text-[#B9F34A] transition-colors">Notícias</a></li>
                            <li><a href="/partidas" class="hover:text-[#B9F34A] transition-colors">Partidas</a></li>
                            <li><a href="/jogadores" class="hover:text-[#B9F34A] transition-colors">Jogadores</a></li>
                            <li><a href="/ranking" class="hover:text-[#B9F34A] transition-colors">Rankings</a></li>
                            <li><a href="/contato" class="hover:text-[#B9F34A] transition-colors">Contato</a></li>
                            <li><a href="/terms-of-service" class="hover:text-[#B9F34A] transition-colors">Termos de Uso</a></li>
                            <li><a href="/terms-of-privacy" class="hover:text-[#B9F34A] transition-colors">Privacidade</a></li>
                        </ul>
                    </div>
                </div>

                <div class="border-t border-[#293241] mt-8 pt-6 text-center">
                    <p class="text-[#4a5568] text-sm">
                        &copy; {{ new Date().getFullYear() }} ProPlay News — Todos os direitos reservados.
                    </p>
                </div>
            </div>
        </footer>

        <!-- Search Modal -->
        <div v-if="searchModalOpen" class="fixed inset-0 z-50 overflow-y-auto" aria-labelledby="search-modal" role="dialog" aria-modal="true">
            <div class="flex items-start justify-center min-h-screen pt-4 px-4 pb-20 text-center sm:block sm:p-0">
                <div class="fixed inset-0 bg-black/50 transition-opacity" aria-hidden="true" @click="closeSearchModal" style="backdrop-filter: blur(4px);"></div>

                <!-- Modal panel -->
                <div class="inline-block align-bottom bg-[#131923] border border-[#293241] rounded-lg text-left overflow-hidden shadow-xl transform transition-all sm:my-8 sm:align-middle sm:max-w-2xl sm:w-full relative z-10">
                    <div class="px-4 pt-5 pb-4 sm:p-6 sm:pb-4">
                        <div class="sm:flex sm:items-start">
                            <div class="w-full">
                                <div class="flex justify-between items-center mb-4">
                                    <h3 class="text-lg leading-6 font-medium text-white" id="modal-title">
                                        Pesquisar
                                    </h3>
                                    <button @click="closeSearchModal" class="text-gray-400 hover:text-white focus:outline-none">
                                        <svg class="h-6 w-6" xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                                            <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M6 18L18 6M6 6l12 12" />
                                        </svg>
                                    </button>
                                </div>

                                <div class="mb-4 relative">
                                    <div class="flex items-center absolute inset-y-0 left-0 pl-3 pointer-events-none">
                                        <svg class="w-5 h-5 text-gray-400" xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                                            <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z" />
                                        </svg>
                                    </div>
                                    <input
                                        type="search"
                                        v-model="searchQuery"
                                        @input="debouncedSearch"
                                        class="bg-[#0B0E13] border border-[#293241] text-white text-sm rounded-lg block w-full pl-10 p-2.5 placeholder-[#4a5568] focus:ring-[#B9F34A] focus:border-[#B9F34A]"
                                        placeholder="Pesquisar jogadores, times, notícias..."
                                        autocomplete="off"
                                        ref="searchInput"
                                    />
                                </div>

                                <div class="mt-4 max-h-[70vh] overflow-y-auto">
                                    <div v-if="isSearching" class="flex justify-center items-center py-8">
                                        <div class="animate-spin rounded-full h-8 w-8 border-t-2 border-b-2 border-[#B9F34A]"></div>
                                    </div>

                                    <div v-else-if="!hasSearchResults && searchQuery.length > 1" class="py-8 text-center text-gray-400">
                                        <svg xmlns="http://www.w3.org/2000/svg" class="h-12 w-12 mx-auto text-gray-500 mb-2" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                                            <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M9.172 16.172a4 4 0 015.656 0M9 10h.01M15 10h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
                                        </svg>
                                        <p>Nenhum resultado encontrado para "{{ searchQuery }}"</p>
                                    </div>

                                    <div v-else-if="searchQuery.length > 1" class="space-y-5">
                                        <!-- Players -->
                                        <div v-if="searchResults.players.length > 0">
                                            <h4 class="text-xs font-semibold text-[#B9F34A] uppercase tracking-wider mb-2">Jogadores</h4>
                                            <div class="space-y-1">
                                                <a v-for="p in searchResults.players" :key="p.slug"
                                                   :href="`/jogador/${p.slug}`"
                                                   @click="closeSearchModal"
                                                   class="flex items-center gap-3 px-3 py-2 rounded-lg hover:bg-[#1A1F2E] transition-colors">
                                                    <img v-if="p.imageUrl" :src="p.imageUrl" :alt="p.nickname"
                                                         class="w-8 h-8 rounded-full object-cover bg-[#293241]" loading="lazy" />
                                                    <div v-else class="w-8 h-8 rounded-full bg-[#293241] flex items-center justify-center text-xs text-gray-400">
                                                        {{ (p.nickname || '?')[0] }}
                                                    </div>
                                                    <div class="flex-grow min-w-0">
                                                        <span class="text-white font-medium text-sm">{{ p.nickname }}</span>
                                                        <span v-if="p.currentTeamName" class="text-gray-400 text-xs ml-2">{{ p.currentTeamName }}</span>
                                                    </div>
                                                    <span class="text-[10px] uppercase text-gray-500 bg-[#293241] px-1.5 py-0.5 rounded">{{ p.game === 'csgo' ? 'CS2' : p.game }}</span>
                                                </a>
                                            </div>
                                        </div>

                                        <!-- Teams -->
                                        <div v-if="searchResults.teams.length > 0">
                                            <h4 class="text-xs font-semibold text-[#B9F34A] uppercase tracking-wider mb-2">Times</h4>
                                            <div class="space-y-1">
                                                <a v-for="t in searchResults.teams" :key="t.slug"
                                                   :href="`/time/${t.slug}`"
                                                   @click="closeSearchModal"
                                                   class="flex items-center gap-3 px-3 py-2 rounded-lg hover:bg-[#1A1F2E] transition-colors">
                                                    <img v-if="t.logoUrl" :src="t.logoUrl" :alt="t.name"
                                                         class="w-8 h-8 object-contain bg-[#293241] rounded p-0.5" loading="lazy" />
                                                    <div v-else class="w-8 h-8 rounded bg-[#293241] flex items-center justify-center text-xs text-gray-400">
                                                        {{ (t.name || '?')[0] }}
                                                    </div>
                                                    <span class="text-white font-medium text-sm">{{ t.name }}</span>
                                                    <span v-if="t.game" class="text-[10px] uppercase text-gray-500 bg-[#293241] px-1.5 py-0.5 rounded ml-auto">{{ t.game === 'csgo' ? 'CS2' : t.game }}</span>
                                                </a>
                                            </div>
                                        </div>

                                        <!-- Posts -->
                                        <div v-if="searchResults.posts.length > 0">
                                            <h4 class="text-xs font-semibold text-[#B9F34A] uppercase tracking-wider mb-2">Notícias</h4>
                                            <div class="space-y-1">
                                                <a v-for="post in searchResults.posts" :key="post.slug"
                                                   :href="`/post/${post.slug}`"
                                                   @click="closeSearchModal"
                                                   class="flex items-center gap-3 px-3 py-2 rounded-lg hover:bg-[#1A1F2E] transition-colors">
                                                    <img v-if="post.image" :src="post.image" :alt="post.title"
                                                         class="w-12 h-8 rounded object-cover bg-[#293241] flex-shrink-0" loading="lazy" />
                                                    <div class="flex-grow min-w-0">
                                                        <span class="text-white text-sm line-clamp-1">{{ post.title }}</span>
                                                        <span v-if="post.publishDate" class="text-gray-500 text-xs">{{ formatDate(post.publishDate) }}</span>
                                                    </div>
                                                </a>
                                            </div>
                                        </div>
                                    </div>
                                </div>
                            </div>
                        </div>
                    </div>
                </div>
            </div>
        </div>
    </div>

    <CookieConsent />
</template>

<script setup lang="ts">
import { ref, computed, onMounted, watch, onBeforeUnmount } from 'vue';
import { vue3 } from '@cmmv/blog/client';
import { useHead } from '@unhead/vue'
import { useSettingsStore } from '../../store/settings';
import { useCategoriesStore } from '../../store/categories';
import CookieConsent from '../../components/CookieConsent.vue';

const blogAPI = vue3.useBlog();
const categoriesStore = useCategoriesStore();
const settingsStore = useSettingsStore();

const settings = ref<any>(settingsStore.getSettings);

const scripts = computed(() => {
    const baseScripts = [
        {
            src: '/imgix-min.js?v=0.0.6',
            type: 'text/javascript',
            async: true,
            defer: true
        }
    ];
    return [...baseScripts, ...settingsStore.googleAnalyticsScripts];
});

useHead({
    htmlAttrs: { lang: 'pt-BR' },
    meta: computed(() => settingsStore.allMetaTags),

    link: [
        {
            rel: 'stylesheet',
            // Versioned so a theme-CSS change actually reaches browsers: the file is
            // served raw with max-age=3600, so without a cache-bust an edit stays
            // invisible for up to an hour (and behind Cloudflare). Bump on CSS changes.
            href: '/src/theme-proplaynews/style.css?v=20261225',
            media: 'all'
        },
        {
            rel: 'icon',
            type: 'image/ico',
            href: '/src/theme-proplaynews/favicon.ico'
        },
        { rel: 'preconnect', href: 'https://www.googletagmanager.com/' },
        { rel: 'preconnect', href: 'https://securepubads.g.doubleclick.net/' },
        { rel: 'preconnect', href: 'https://static.proplaynews.com.br/' },
        { rel: 'dns-prefetch', href: 'https://connect.facebook.net/' },
        { rel: 'dns-prefetch', href: 'https://tpc.googlesyndication.com/' },
        { rel: 'alternate', href: `${settings.value['blog.url']}/feed`, type: 'application/rss+xml', title: settings.value['blog.title'] }
    ],

    script: scripts
})

const isDarkMode = ref(false);
const popularPosts = ref<any[]>([]);
const loadingPopularPosts = ref(true);

const toggleTheme = () => {
    isDarkMode.value = !isDarkMode.value;
    localStorage.setItem('theme', isDarkMode.value ? 'dark' : 'light');
    applyTheme();
};

const applyTheme = () => {
    if (isDarkMode.value) {
        document.documentElement.classList.add('dark');
    } else {
        document.documentElement.classList.remove('dark');
    }
};

const searchModalOpen = ref(false);
const newsletterEmail = ref('');
const newsletterStatus = ref<'idle' | 'sending' | 'done' | 'error'>('idle');

const subscribeNewsletter = async () => {
    newsletterStatus.value = 'sending';
    try {
        const res = await fetch('/api/newsletter/subscribers/subscribe', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ email: newsletterEmail.value, source: window.location.pathname }),
        });
        const data = await res.json().catch(() => null);
        const result = data?.result ?? data;
        if (!res.ok || !result?.success) throw new Error(result?.message || 'subscribe failed');
        newsletterStatus.value = 'done';
        newsletterEmail.value = '';
    } catch {
        newsletterStatus.value = 'error';
    }
};

const searchQuery = ref('');
const searchResults = ref<{ players: any[]; teams: any[]; posts: any[] }>({ players: [], teams: [], posts: [] });
const isSearching = ref(false);
const searchTimeout = ref<any>(null);
const searchInput = ref<HTMLInputElement | null>(null);
const mobileMenuOpen = ref(false);
const hasSearchResults = computed(() =>
    searchResults.value.players.length > 0 ||
    searchResults.value.teams.length > 0 ||
    searchResults.value.posts.length > 0,
);

const categories = ref<any[]>(categoriesStore.getCategories || []);

const mainNavCategories = computed(() => {
    const navCategories = categories.value?.filter((category: any) => category.mainNav) || [];
    navCategories.sort((a: any, b: any) => (a.mainNavIndex ?? 999) - (b.mainNavIndex ?? 999));

    const rootCategories = navCategories.filter((cat: any) => !cat.parentCategory);
    const childCategories = navCategories.filter((cat: any) => cat.parentCategory);

    return {
        rootCategories,
        childrenMap: childCategories.reduce((map: Record<string, any[]>, child: any) => {
            if (!map[child.parentCategory]) {
                map[child.parentCategory] = [];
            }
            map[child.parentCategory].push(child);
            return map;
        }, {} as Record<string, any[]>),
    };
});

const openDropdowns = ref<Record<string, boolean>>({});
const dropdownPositions = ref<Record<string, { left: number; top: number }>>({});

const toggleDropdown = (categoryId: string, event: Event) => {
    event.stopPropagation();
    const target = event.target as HTMLElement;
    const rect = target.getBoundingClientRect();
    
    // Calcula a posição do dropdown
    dropdownPositions.value[categoryId] = {
        left: rect.left,
        top: rect.bottom + 4 // 4px de espaço
    };
    
    if (openDropdowns.value[categoryId]) {
        openDropdowns.value = {
            ...openDropdowns.value,
            [categoryId]: false
        };
    } else {
        const newDropdownState: Record<string, boolean> = {};
        Object.keys(openDropdowns.value).forEach(key => {
            newDropdownState[key] = false;
        });
        newDropdownState[categoryId] = true;
        openDropdowns.value = newDropdownState;
    }
};

const openSearchModal = () => {
    searchModalOpen.value = true;
    setTimeout(() => {
        searchInput.value?.focus();
    }, 100);
};

const closeSearchModal = () => {
    searchModalOpen.value = false;
    searchQuery.value = '';
    searchResults.value = { players: [], teams: [], posts: [] };
};

const debouncedSearch = () => {
    if (searchTimeout.value) {
        clearTimeout(searchTimeout.value);
    }

    searchTimeout.value = setTimeout(() => {
        performSearch();
    }, 300);
};

const performSearch = async () => {
    if (searchQuery.value.trim().length < 2) {
        searchResults.value = { players: [], teams: [], posts: [] };
        return;
    }

    isSearching.value = true;

    try {
        const res = await fetch(`/api/esports/search?q=${encodeURIComponent(searchQuery.value)}&limit=8`);
        const json = await res.json();
        const data = json.result || json;
        searchResults.value = {
            players: data.players || [],
            teams: data.teams || [],
            posts: data.posts || [],
        };
    } catch (error) {
        console.error('Search error:', error);
        searchResults.value = { players: [], teams: [], posts: [] };
    } finally {
        isSearching.value = false;
    }
};

const formatDate = (dateString: string) => {
    if (!dateString) return '';
    const date = new Date(dateString);
    return new Intl.DateTimeFormat('pt-BR', {
        year: 'numeric',
        month: 'short',
        day: 'numeric'
    }).format(date);
};

const categoriesColumns = computed(() => {
    const allCategories = categories.value || [];
    
    if (allCategories.length === 0) {
        return [[], [], []];
    }
    
    const columnSize = Math.ceil(allCategories.length / 3);

    return [
        allCategories.slice(0, columnSize),
        allCategories.slice(columnSize, columnSize * 2),
        allCategories.slice(columnSize * 2)
    ];
});

onMounted(async () => {
    // Carrega categorias se não estiverem disponíveis
    if (!categories.value || categories.value.length === 0) {
        try {
            const categoriesResponse = await blogAPI.categories.getAll();
            if (categoriesResponse && Array.isArray(categoriesResponse)) {
                categories.value = categoriesResponse;
                categoriesStore.setCategories(categoriesResponse);
            }
        } catch (err) {
            console.error('Failed to load categories:', err);
        }
    }

    isDarkMode.value = false;
    document.documentElement.classList.remove('dark');
    localStorage.setItem('theme', 'light');
    document.addEventListener('click', closeDropdownsOnClickOutside);
});

onBeforeUnmount(() => {
    document.removeEventListener('click', closeDropdownsOnClickOutside);
});

const closeDropdownsOnClickOutside = (event: Event) => {
    const dropdownElements = document.querySelectorAll('.dropdown-menu');
    const dropdownToggles = document.querySelectorAll('.dropdown-toggle');
    let clickedInsideDropdown = false;

    dropdownElements.forEach(el => {
        if (el.contains(event.target as Node)) {
            clickedInsideDropdown = true;
        }
    });

    dropdownToggles.forEach(el => {
        if (el.contains(event.target as Node)) {
            clickedInsideDropdown = true;
        }
    });

    if (!clickedInsideDropdown) {
        openDropdowns.value = {};
    }
};

watch(isDarkMode, () => {
    applyTheme();
});
</script>

<style>
.nav-link-new {
    color: #A2ADBA;
    font-size: 0.875rem;
    font-weight: 500;
    padding: 0.5rem 0.75rem;
    border-radius: 0.375rem;
    transition: color 0.15s;
    text-decoration: none;
    white-space: nowrap;
}
.nav-link-new:hover {
    color: #B9F34A;
}

.mobile-nav-link {
    display: block;
    color: #A2ADBA;
    font-size: 0.9375rem;
    padding: 0.625rem 0;
    border-bottom: 1px solid #192230;
    transition: color 0.15s;
    text-decoration: none;
}
.mobile-nav-link:hover {
    color: #B9F34A;
}
</style>