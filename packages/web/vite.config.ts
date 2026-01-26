import { defineConfig, loadEnv } from 'vite'
import vue from '@vitejs/plugin-vue'
import path from 'path'

export default defineConfig(({ mode }) => {
    // 加载项目根目录的 .env 文件
    const env = loadEnv(mode, path.resolve(__dirname, '../../'), '')

    return {
        plugins: [vue()],
        resolve: {
            alias: {
                '@': path.resolve(__dirname, './src')
            }
        },
        server: {
            port: parseInt(env.WEB_PORT || '5173'),
            proxy: {
                '/api': {
                    target: `http://localhost:${env.API_PORT || '3000'}`,
                    changeOrigin: true
                }
            }
        }
    }
})
