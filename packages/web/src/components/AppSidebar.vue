<script setup lang="ts">
import { Activity, Database, Heart, MessageSquare, Monitor, Moon, Search, Settings, Sun, Zap } from 'lucide-vue-next'
import { ref } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { themeState, useTheme } from '../store/themeStore'

const router = useRouter()
const route = useRoute()
const { setTheme } = useTheme()
const showThemeMenu = ref(false)

const navItems = [
    { id: 'chat', label: 'Chat', icon: MessageSquare, path: '/' },
    { id: 'search', label: 'Search', icon: Search, path: '/knowledge/search' },
    { id: 'knowledge', label: 'Knowledge', icon: Database, path: '/knowledge' },
    { id: 'files', label: '文件管理', icon: Folder, path: '/file-management' },
    { id: 'skills', label: '技能管理', icon: Zap, path: '/skills' },
    { id: 'monitor', label: 'Monitor', icon: Activity, path: '/monitor' },
    { id: 'health', label: '健康检查', icon: Heart, path: '/health' }
]

const navigate = (path: string) => {
    router.push(path)
}

const toggleThemeMenu = () => {
    showThemeMenu.value = !showThemeMenu.value
}

const selectTheme = (name: string) => {
    setTheme(name)
    showThemeMenu.value = false
}

// Global click to close menu
if (typeof window !== 'undefined') {
    window.addEventListener('click', (e) => {
        const target = e.target as HTMLElement
        if (!target.closest('.theme-wrapper')) {
            showThemeMenu.value = false
        }
    })
}
</script>

<template>
  <aside class="sidebar">
    <div class="logo-area">
        <div class="logo">LG</div>
    </div>

    <nav class="nav">
        <div 
            v-for="item in navItems" 
            :key="item.id"
            class="nav-item"
            :class="{ active: route.path === item.path }"
            @click="navigate(item.path)"
            :title="item.label"
        >
            <component :is="item.icon" :size="24" />
        </div>
    </nav>

    <div class="footer">
        <div class="theme-wrapper">
            <div class="nav-item" @click.stop="toggleThemeMenu" title="Theme">
                <Settings :size="24" />
            </div>
            
            <div v-if="showThemeMenu" class="theme-menu">
                <div class="menu-header">Select Theme</div>
                <div 
                    v-for="(theme, key) in themeState.themes" 
                    :key="key"
                    class="menu-item"
                    :class="{ active: themeState.activeTheme === key }"
                    @click="selectTheme(key)"
                >
                    <component :is="key === 'light' ? Sun : key === 'midnight' ? Monitor : Moon" :size="14" />
                    <span>{{ theme.name }}</span>
                </div>
            </div>
        </div>
    </div>
  </aside>
</template>

<style scoped>
.sidebar {
    width: 60px;
    background: var(--bg-secondary);
    border-right: 1px solid var(--border);
    display: flex;
    flex-direction: column;
    align-items: center;
    padding: 16px 0;
    z-index: 50;
    flex-shrink: 0;
}

.logo-area {
    margin-bottom: 24px;
}

.logo {
    width: 32px;
    height: 32px;
    background: var(--accent-blue);
    color: white;
    border-radius: 6px;
    display: flex;
    align-items: center;
    justify-content: center;
    font-weight: 700;
    font-size: 14px;
}

.nav {
    flex: 1;
    display: flex;
    flex-direction: column;
    gap: 16px;
    width: 100%;
    align-items: center;
}

.nav-item {
    width: 40px;
    height: 40px;
    display: flex;
    align-items: center;
    justify-content: center;
    border-radius: 8px;
    color: var(--text-secondary);
    cursor: pointer;
    transition: all 0.2s;
    position: relative;
}

.nav-item:hover {
    color: var(--text-primary);
    background: var(--bg-tertiary);
}

.nav-item.active {
    color: var(--accent-blue);
    background: rgba(88, 166, 255, 0.1); /* transparent blue */
}

.nav-item.active::before {
    content: '';
    position: absolute;
    left: -10px;
    top: 8px;
    bottom: 8px;
    width: 3px;
    background: var(--accent-blue);
    border-radius: 0 4px 4px 0;
}

.footer {
    width: 100%;
    display: flex;
    flex-direction: column;
    align-items: center;
    gap: 16px;
    margin-top: auto;
}

.theme-wrapper {
    position: relative;
}

.theme-menu {
    position: absolute;
    left: 48px;
    bottom: 0;
    width: 180px;
    background: var(--bg-secondary);
    border: 1px solid var(--border);
    border-radius: 8px;
    box-shadow: 0 4px 12px rgba(0,0,0,0.3);
    overflow: hidden;
    padding: 4px;
}

.menu-header {
    padding: 8px 12px;
    font-size: 11px;
    color: var(--text-secondary);
    text-transform: uppercase;
    font-weight: 600;
    border-bottom: 1px solid var(--border);
    margin-bottom: 4px;
}

.menu-item {
    display: flex;
    align-items: center;
    gap: 8px;
    padding: 6px 12px;
    font-size: 13px;
    color: var(--text-secondary);
    cursor: pointer;
    border-radius: 6px;
}

.menu-item:hover {
    background: var(--bg-tertiary);
    color: var(--text-primary);
}

.menu-item.active {
    color: var(--accent-blue);
    background: rgba(88, 166, 255, 0.1);
}
</style>
