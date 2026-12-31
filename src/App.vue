<template>
  <div class="app-shell" :class="{ 'modbus-address-shell': activeTool?.id === 'modbus-address' }">
    <!-- 工具页面：显示返回栏 -->
    <header v-if="activeTool" class="tool-topbar">
      <button class="back-btn" type="button" @click="go('/')">
        ← 工具总览
      </button>
      <h1 v-if="activeTool.id === 'modbus-address'" class="module-title">{{ activeTool.title }}</h1>
      <span v-else class="tool-title">{{ activeTool.title }}</span>
    </header>

    <HomeView
      v-if="!activeTool"
      :tools="visibleTools"
      :categories="toolCategories"
      @navigate="go"
    />
    <component :is="activeTool.component" v-else />
  </div>
</template>

<script setup>
import { computed, onBeforeUnmount, onMounted, ref, watchEffect } from "vue";
import HomeView from "./views/HomeView.vue";
import { findToolByPath, normalizePath, toolCategories, tools } from "./tools/registry";

/* ---------- 路由 ---------- */

const currentPath = ref(normalizePath(window.location.pathname));
const currentSearch = ref(window.location.search);
const activeTool = computed(() => findToolByPath(currentPath.value));
const showMore = computed(() => new URLSearchParams(currentSearch.value).get("type") === "more");
const visibleTools = computed(() => tools.filter((tool) => tool.visibility !== "more" || showMore.value));

function syncPath() {
  currentPath.value = normalizePath(window.location.pathname);
  currentSearch.value = window.location.search;
}

function go(pathname) {
  const nextPath = normalizePath(pathname);
  const nextSearch = nextPath === "/" && showMore.value ? "?type=more" : "";
  if (`${normalizePath(window.location.pathname)}${window.location.search}` !== `${nextPath}${nextSearch}`) {
    window.history.pushState({}, "", `${nextPath}${nextSearch}`);
  }
  currentPath.value = nextPath;
  currentSearch.value = nextSearch;
  window.scrollTo({ top: 0, behavior: "smooth" });
}

watchEffect(() => {
  document.title = activeTool.value ? `${activeTool.value.title} - 办公工具箱` : "办公工具箱";
});

onMounted(() => {
  window.addEventListener("popstate", syncPath);
});

onBeforeUnmount(() => {
  window.removeEventListener("popstate", syncPath);
});
</script>

<style>
/* 全局 app 外壳样式 — 不 scoped，让子组件可以继承 */
.app-shell {
  width: 100%;
  max-width: 100%;
  margin: 0 auto;
  min-height: calc(100vh - 32px);
  display: grid;
  gap: 16px;
  padding: 0 24px;
}

.modbus-address-shell {
  grid-template-rows: auto 1fr;
}

@media (max-width: 640px) {
  .app-shell {
    padding: 0 12px;
    gap: 12px;
  }
}

.tool-topbar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  height: 64px;
  padding: 12px 16px;
  background: var(--panel);
  border: 1px solid var(--line);
  border-radius: 8px;
  box-shadow: var(--shadow);
}

.back-btn {
  border: 0;
  background: transparent;
  color: var(--primary);
  font-weight: 700;
  cursor: pointer;
  padding: 6px 10px;
  border-radius: 6px;
}

.back-btn:hover {
  background: #edf4ff;
}

.tool-title {
  font-weight: 700;
  font-size: 16px;
}

.modbus-address-shell .tool-topbar {
  justify-content: flex-start;
  flex-wrap: nowrap;
  gap: clamp(6px, 2vw, 18px);
}

.module-title {
  min-width: 0;
  margin: 0;
  padding-inline-start: clamp(10px, 2vw, 20px);
  border-inline-start: 1px solid var(--line);
  font-size: clamp(16px, 2vw, 21px);
  font-weight: 600;
  line-height: 1.35;
}

.modbus-address-shell .back-btn { flex-shrink: 0; }

@media (max-width: 760px) {
  .modbus-address-shell { padding-inline: 0; }
  .tool-topbar {
    flex-wrap: wrap;
    gap: 8px;
    height: auto;
    min-height: 64px;
  }

  .back-btn {
    min-height: 44px;
  }

  .tool-title {
    min-width: 0;
    overflow-wrap: anywhere;
  }
}
</style>
