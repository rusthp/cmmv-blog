<template>
    <ClientOnly>
        <div v-if="!cookiesAccepted" class="border-t border-purple-500/20 fixed bottom-0 inset-x-0 z-50 bg-[#1a1a2e]/95 backdrop-blur-sm text-white p-4 shadow-lg transform transition-transform duration-300" :class="{ 'translate-y-full': isHidden }">
            <div class="container mx-auto flex flex-col md:flex-row items-center justify-between gap-4">
                <div class="flex-1">
                    <p class="text-sm md:text-base text-neutral-200">
                        Este site usa cookies para melhorar sua experiencia de navegacao. Ao continuar usando este site, voce concorda com o uso de cookies de acordo com nossa
                        <a href="/terms-of-privacy" class="text-purple-400 hover:text-purple-300 underline">Politica de Privacidade</a>.
                    </p>
                </div>
                <div class="flex flex-shrink-0 gap-3">
                    <button
                        @click="rejectCookies"
                        class="px-4 py-2 text-sm bg-transparent hover:bg-purple-500/10 rounded-md border border-purple-500/30 text-neutral-300 transition-colors cursor-pointer"
                    >
                        Recusar
                    </button>
                    <button
                        @click="acceptCookies"
                        class="px-4 py-2 text-sm bg-purple-600 hover:bg-purple-700 rounded-md text-white font-medium transition-colors cursor-pointer"
                    >
                        Aceitar
                    </button>
                </div>
            </div>
        </div>
    </ClientOnly>
</template>

<script setup>
import { ref, onMounted } from 'vue';
import ClientOnly from './ClientOnly.vue';

const cookiesAccepted = ref(false);
const isHidden = ref(true);

// Check localStorage on mount
onMounted(() => {
    // Small delay to ensure smooth entrance animation
    setTimeout(() => {
        checkCookieConsent();
    }, 1000);
});

function checkCookieConsent() {
    const consent = localStorage.getItem('cookie-consent');
    cookiesAccepted.value = consent === 'accepted';

    // Show banner with animation if consent is not given
    if (!cookiesAccepted.value) {
        isHidden.value = false;
    }
}

function acceptCookies() {
    localStorage.setItem('cookie-consent', 'accepted');
    cookiesAccepted.value = true;

    hideWithAnimation();
}

function rejectCookies() {
    localStorage.setItem('cookie-consent', 'rejected');
    cookiesAccepted.value = true;
    hideWithAnimation();
}

function hideWithAnimation() {
    isHidden.value = true;

    // Remove from DOM after animation completes
    setTimeout(() => {
        cookiesAccepted.value = true;
    }, 300);
}
</script>
