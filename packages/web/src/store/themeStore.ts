import { reactive, watch } from 'vue'

export interface Theme {
    name: string
    colors: {
        bgPrimary: string
        bgSecondary: string
        bgTertiary: string
        textPrimary: string
        textSecondary: string
        accentBlue: string
        accentGreen: string
        accentOrange: string
        accentRed: string
        border: string
        primary: string
    }
}

const themes: Record<string, Theme> = {
    dark: {
        name: 'GitHub Dark',
        colors: {
            bgPrimary: '#0d1117',
            bgSecondary: '#161b22',
            bgTertiary: '#21262d',
            textPrimary: '#c9d1d9',
            textSecondary: '#8b949e',
            accentBlue: '#58a6ff',
            accentGreen: '#3fb950',
            accentOrange: '#d29922',
            accentRed: '#f85149',
            border: '#30363d',
            primary: '#58a6ff'
        }
    },
    light: {
        name: 'GitHub Light',
        colors: {
            bgPrimary: '#ffffff',
            bgSecondary: '#f6f8fa',
            bgTertiary: '#eaeef2',
            textPrimary: '#24292f',
            textSecondary: '#57606a',
            accentBlue: '#0969da',
            accentGreen: '#1a7f37',
            accentOrange: '#9a6700',
            accentRed: '#cf222e',
            border: '#d0d7de',
            primary: '#0969da'
        }
    },
    midnight: {
        name: 'Midnight',
        colors: {
            bgPrimary: '#0f172a',
            bgSecondary: '#1e293b',
            bgTertiary: '#334155',
            textPrimary: '#f8fafc',
            textSecondary: '#94a3b8',
            accentBlue: '#38bdf8',
            accentGreen: '#4ade80',
            accentOrange: '#fbbf24',
            accentRed: '#f87171',
            border: '#1e293b',
            primary: '#38bdf8'
        }
    }
}

export const themeState = reactive({
    activeTheme: 'dark' as string,
    themes
})

export function useTheme() {
    const setTheme = (name: string) => {
        if (themes[name]) {
            themeState.activeTheme = name
            applyTheme(themes[name])
        }
    }

    const applyTheme = (theme: Theme) => {
        const root = document.documentElement
        root.style.setProperty('--bg-primary', theme.colors.bgPrimary)
        root.style.setProperty('--bg-secondary', theme.colors.bgSecondary)
        root.style.setProperty('--bg-tertiary', theme.colors.bgTertiary)
        root.style.setProperty('--text-primary', theme.colors.textPrimary)
        root.style.setProperty('--text-secondary', theme.colors.textSecondary)
        root.style.setProperty('--accent-blue', theme.colors.accentBlue)
        root.style.setProperty('--accent-green', theme.colors.accentGreen)
        root.style.setProperty('--accent-orange', theme.colors.accentOrange)
        root.style.setProperty('--accent-red', theme.colors.accentRed)
        root.style.setProperty('--border', theme.colors.border)
        // Alias common names used in other components
        root.style.setProperty('--bg', theme.colors.bgPrimary)
        root.style.setProperty('--surface', theme.colors.bgSecondary)
        root.style.setProperty('--surface-2', theme.colors.bgTertiary)
        root.style.setProperty('--text', theme.colors.textPrimary)
        root.style.setProperty('--text-dim', theme.colors.textSecondary)
        root.style.setProperty('--primary', theme.colors.primary)
    }

    // Init
    const initTheme = () => {
        setTheme('dark')
    }

    return { themeState, setTheme, initTheme }
}
