import { reactive } from 'vue'
import { useRouter, type RouteLocationNormalized } from 'vue-router'

export interface Tab {
    id: string
    title: string
    path: string
    componentName?: string
    closable: boolean
    icon?: string
}

interface TabState {
    tabs: Tab[]
    activeTabId: string
}

// 从 sessionStorage 恢复标签页状态（仅在页面刷新时）
const loadTabState = (): TabState => {
    try {
        const saved = sessionStorage.getItem('tab-state')
        if (saved) {
            return JSON.parse(saved)
        }
    } catch (error) {
        console.error('恢复标签页状态失败:', error)
    }
    return { tabs: [], activeTabId: '' }
}

// 保存标签页状态到 sessionStorage（页面切换时）
const saveTabState = (state: TabState) => {
    try {
        sessionStorage.setItem('tab-state', JSON.stringify(state))
    } catch (error) {
        console.error('保存标签页状态失败:', error)
    }
}

export const tabState = reactive<TabState>(loadTabState())

export function useTabs() {
    const router = useRouter()

    const addTab = (route: RouteLocationNormalized) => {
        const path = route.fullPath
        // Check if exists
        const existing = tabState.tabs.find(t => t.path === path)
        if (existing) {
            tabState.activeTabId = existing.id
            return
        }

        // Determine title
        let title = 'New Tab'
        let icon = 'Box'
        let closable = true

        if (route.path === '/') {
            title = 'Chat'
            icon = 'MessageSquare'
            closable = false // Don't close home/chat
        } else if (route.path === '/knowledge') {
            title = 'Knowledge'
            icon = 'Database'
        } else if (route.path === '/knowledge/search') {
            title = 'Search'
            icon = 'Search'
        } else if (route.path === '/health') {
            title = '健康检查'
            icon = 'Heart'
        } else if (route.path === '/monitor') {
            title = 'Monitor'
            icon = 'Activity'
        } else if (route.path.startsWith('/monitor/trace/')) {
            title = `Trace ${route.params.id}`.slice(0, 14)
            icon = 'Search'
        } else if (route.path.startsWith('/datasets/') && route.path.includes('/documents')) {
            title = 'Documents'
            icon = 'Database'
        } else if (route.path.startsWith('/datasets/') && route.path.includes('/datasource')) {
            title = 'Data Source'
            icon = 'Database'
        } else if (route.path.startsWith('/documents/') && route.path.includes('/preview')) {
            title = 'Preview'
            icon = 'Search'
        }

        const newTab: Tab = {
            id: path, // Use path as unique ID for simplicity
            title,
            path,
            closable,
            icon,
            componentName: route.name as string
        }

        tabState.tabs.push(newTab)
        tabState.activeTabId = newTab.id
        
        // 保存状态到 sessionStorage（页面切换时保留）
        saveTabState(tabState)
    }

    const closeTab = (id: string) => {
        const index = tabState.tabs.findIndex(t => t.id === id)
        if (index === -1) return

        const tab = tabState.tabs[index]
        if (!tab.closable) return

        tabState.tabs.splice(index, 1)

        // If closed active tab, switch to another
        if (tabState.activeTabId === id) {
            const nextTab = tabState.tabs[index] || tabState.tabs[index - 1]
            if (nextTab) {
                tabState.activeTabId = nextTab.id
                router.push(nextTab.path)
            } else {
                router.push('/')
            }
        }
        
        // 保存状态
        saveTabState(tabState)
    }

    const closeOthers = (id: string) => {
        tabState.tabs = tabState.tabs.filter(t => t.id === id || !t.closable)
        if (tabState.activeTabId !== id) {
            tabState.activeTabId = id
            router.push(tabState.tabs.find(t => t.id === id)?.path || '/')
        }
        
        // 保存状态
        saveTabState(tabState)
    }

    const closeAll = () => {
        tabState.tabs = tabState.tabs.filter(t => !t.closable)
        if (tabState.tabs.length > 0) {
            tabState.activeTabId = tabState.tabs[0].id
            router.push(tabState.tabs[0].path)
        } else {
            router.push('/')
        }
        
        // 保存状态
        saveTabState(tabState)
    }

    return {
        state: tabState,
        addTab,
        closeTab,
        closeOthers,
        closeAll
    }
}
