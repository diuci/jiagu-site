<script setup lang="ts">
import { corpus } from '../logic/store'
</script>

<template>
  <div class="about">
    <h2>关于《画甲骨》</h2>
    <p>本站是「丢词夺理」生态的甲骨文分站。内容来自开源甲骨文内容库 <code>chinese-oracle-bone-script</code>，共 {{ corpus.count }} 字。</p>
    <p>玩法：看今字，画它的甲骨形——临摹 / 描红 / 自由画三档（今日一字）；「随便画」里也可以看甲骨形猜字（四选一）。每天打开画一个新字，画着画着就记住啦。</p>
    <p>甲骨卜辞、字源解说与第三方图像的许可边界，统一见 <a href="https://diuci.com/legal/">主站法律中心</a>。</p>
  </div>
</template>
