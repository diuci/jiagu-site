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
      <button :class="{ on: tab === 'daily' }" @click="tab = 'daily'">每日题</button>
      <button :class="{ on: tab === 'practice' }" @click="tab = 'practice'">自由练习</button>
      <button :class="{ on: tab === 'about' }" @click="tab = 'about'">关于</button>
    </nav>

    <main class="main dc-page-in">
      <GameView v-if="tab !== 'about'" :key="tab" :mode="tab" @next="tab = tab" />
      <AboutView v-else />
    </main>
  </div>
  <SiteFooter current-site="jiagu" left-html='<a href="https://diuci.com/">丢词夺理 diuci.com</a> · 字条来自 chinese-oracle-bone-script · 注释 CC BY 4.0 · 代码 MIT' />
  <MobileTabBar current-site="jiagu" />
</template>