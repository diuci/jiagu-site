<script setup lang="ts">
import { ref } from 'vue'
import SiteHeader from '../../vendor/diuci-core/components/SiteHeader.vue'
import SiteFooter from '../../vendor/diuci-core/components/SiteFooter.vue'
import MobileTabBar from '../../vendor/diuci-core/components/MobileTabBar.vue'
import GameView from './components/GameView.vue'
import AboutView from './components/AboutView.vue'

const tab = ref<'daily' | 'practice' | 'about'>('daily')
</script>

<template>
  <SiteHeader current-site="jiagu" />
  <div class="app">
    <nav class="tabs">
      <button :class="{ on: tab === 'daily' }" @click="tab = 'daily'">今日一字</button>
      <button :class="{ on: tab === 'practice' }" @click="tab = 'practice'">随便画</button>
      <button :class="{ on: tab === 'about' }" @click="tab = 'about'">关于</button>
    </nav>
    <nav class="learn-nav" aria-label="字源学习频道">
      <a href="/stories/">字源故事</a>
      <a href="/families/">六书字族</a>
      <a href="/zitie/">描红字帖</a>
      <a href="/quiz/">字源小测</a>
    </nav>

    <main class="main dc-page-in" id="main-content" tabindex="-1">
      <h1 class="sr-only">画甲骨 · 今日一字</h1>
      <GameView v-if="tab !== 'about'" :key="tab" :mode="tab" @next="tab = tab" />
      <AboutView v-else />
    </main>
  </div>
  <SiteFooter />
  <MobileTabBar current-site="jiagu" />
</template>

<style scoped>
.sr-only{position:absolute;width:1px;height:1px;padding:0;margin:-1px;overflow:hidden;clip:rect(0,0,0,0);white-space:nowrap;border:0}
</style>