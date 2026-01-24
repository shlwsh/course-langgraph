import { Hono } from 'hono'
import { cors } from 'hono/cors'
import { serveStatic } from 'hono/bun'
import { graph } from './agents/graph'
import { HumanMessage } from '@langchain/core/messages'
import { logger } from './config/index'
import * as fs from 'fs'
import * as path from 'path'

const app = new Hono()

// 1. 配置跨域 (开发环境下前端 Vite 访问接口)
app.use('*', cors())

// 2. 静态资源托管 (为以后 Hono 统一负责前端做准备)
// 这允许 Hono 服务位于 ../../web/dist 的构建产物
app.use('/assets/*', serveStatic({ root: '../../packages/web/dist' }))
app.get('/favicon.ico', serveStatic({ path: '../../packages/web/dist/favicon.ico' }))

// 3. API 路由管理
const api = new Hono().basePath('/api')

// 聊天接
api.post('/chat', async (c) => {
    try {
        const body = await c.req.json()
        const { message } = body
        if (!message) return c.json({ status: 'error', message: '消息内容不能为空' }, 400)

        logger.info('收到用户消息', { message })
        const result = await graph.invoke({ messages: [new HumanMessage(message)] })
        const lastMessage = result.messages[result.messages.length - 1]
        const reply = lastMessage.content.toString()

        logger.info('Agent 回复完成', { replyLength: reply.length })
        return c.json({ status: 'success', data: { reply } })
    } catch (error: any) {
        logger.error('API 处理出错', { error: error.message })
        return c.json({ status: 'error', message: '服务器内部错误' }, 500)
    }
})

// 日志接口
api.get('/logs', async (c) => {
    try {
        const logFilePath = path.join(process.cwd(), 'logs', 'app.log')
        if (!fs.existsSync(logFilePath)) return c.json({ status: 'error', message: '日志文件不存在' }, 404)
        const content = fs.readFileSync(logFilePath, 'utf-8')
        const lines = content.trim().split('\n').slice(-10)
        return c.json({ status: 'success', data: { logs: lines, path: logFilePath } })
    } catch (error: any) {
        return c.json({ status: 'error', message: error.message }, 500)
    }
})

// 挂载 API
app.route('/', api)

// 4. SPA 路由支持 (如果访问非 API 路径，则尝试返回前端 index.html)
app.get('*', serveStatic({ path: '../../packages/web/dist/index.html' }))

// 启动服务
const port = 3000
logger.info('Agent Engine Service (Hono) 热加载模式已启动', { port })

export default {
    port,
    fetch: app.fetch
}
