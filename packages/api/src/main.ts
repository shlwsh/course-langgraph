import { Hono, Context } from 'hono'
import { cors } from 'hono/cors'
import { serveStatic } from 'hono/bun'
import { stream } from 'hono/streaming'
import { graph, invokeWithTracing, streamWithTracing } from './agents/graph'
import { HumanMessage, AIMessage } from '@langchain/core/messages'
import { logger, config } from './config/index'
import { getOrCreateSession, appendToSession, getSessionMessages, getSessionStats, generateSessionId, setSessionMessages } from './session'
import { monitor } from './monitor'
import { getLocalISOTime } from './utils/helpers'
import * as fs from 'fs'
import * as path from 'path'

const app = new Hono()

// 1. 配置跨域
app.use('*', cors())

// 2. 静态资源托管
app.use('/assets/*', serveStatic({ root: '../../packages/web/dist' }))
app.get('/favicon.ico', serveStatic({ path: '../../packages/web/dist/favicon.ico' }))

// 3. API 路由管理
const api = new Hono().basePath('/api')

// 聊天接口（非流式）
api.post('/chat', async (c: Context) => {
    try {
        const body = await c.req.json()
        let { message, sessionId } = body
        if (!sessionId) sessionId = generateSessionId()

        if (!message) return c.json({ status: 'error', message: '消息内容不能为空' }, 400)

        logger.info('收到用户消息', { message, sessionId })

        // 获取历史消息
        const historyMessages = getSessionMessages(sessionId)
        const newMessage = new HumanMessage(message)
        const allMessages = [...historyMessages, newMessage]

        const result = await invokeWithTracing(allMessages, { sessionId })
        const lastMessage = result.messages[result.messages.length - 1]
        const reply = lastMessage.content.toString()

        // 保存到会话
        appendToSession(sessionId, [newMessage, new AIMessage(reply)])

        logger.info('Agent 回复完成', { replyLength: reply.length, sessionId })
        return c.json({ status: 'success', data: { reply, sessionId } })
    } catch (error: any) {
        logger.error('API 处理出错', { error: error.message })
        return c.json({ status: 'error', message: '服务器内部错误' }, 500)
    }
})

// 聊天接口（流式）
api.post('/chat/stream', async (c: Context) => {
    try {
        const body = await c.req.json()
        let { message, sessionId } = body
        if (!sessionId) sessionId = generateSessionId()

        if (!message) return c.json({ status: 'error', message: '消息内容不能为空' }, 400)

        logger.info('收到用户消息（流式）', { message, sessionId })

        // 获取历史消息
        const historyMessages = getSessionMessages(sessionId)
        const newMessage = new HumanMessage(message)
        const allMessages = [...historyMessages, newMessage]

        return stream(c, async (streamWriter: any) => {
            try {
                const startTime = Date.now()
                let lastNodeName = ''
                let nodeStartTime = startTime
                let finalReply = ''

                // 发送会话 ID
                await streamWriter.writeln(`data: ${JSON.stringify({ type: 'session', sessionId })}`)

                // 流式执行 LangGraph（带追踪）
                for await (const event of await streamWithTracing(allMessages, { sessionId })) {
                    const { messages, next } = event
                    const lastMessage = messages[messages.length - 1]
                    const currentTime = Date.now()

                    // 检测节点切换
                    const currentNode = next || 'unknown'
                    if (currentNode !== lastNodeName && lastNodeName) {
                        // 发送上一个节点的完成事件（含耗时）
                        await streamWriter.writeln(`data: ${JSON.stringify({
                            type: 'node_complete',
                            node: lastNodeName,
                            duration: currentTime - nodeStartTime
                        })}`)
                    }

                    if (currentNode !== lastNodeName) {
                        lastNodeName = currentNode
                        nodeStartTime = currentTime
                        // 发送新节点开始事件
                        await streamWriter.writeln(`data: ${JSON.stringify({
                            type: 'node_start',
                            node: currentNode,
                            timestamp: getLocalISOTime()
                        })}`)
                    }

                    // 检测工具调用
                    if (lastMessage.additional_kwargs?.tool_calls) {
                        const toolCalls = lastMessage.additional_kwargs.tool_calls
                        for (const toolCall of toolCalls) {
                            await streamWriter.writeln(`data: ${JSON.stringify({
                                type: 'tool_call',
                                name: toolCall.function?.name || 'unknown',
                                args: toolCall.function?.arguments || '{}',
                                timestamp: getLocalISOTime()
                            })}`)
                        }
                    }

                    // 发送消息更新
                    const content = lastMessage.content.toString()
                    if (content) {
                        finalReply = content
                        await streamWriter.writeln(`data: ${JSON.stringify({
                            type: 'message',
                            role: lastMessage._getType(),
                            content: content,
                            timestamp: getLocalISOTime()
                        })}`)
                    }
                }

                // 保存到会话
                if (finalReply) {
                    appendToSession(sessionId, [newMessage, new AIMessage(finalReply)])
                }

                // 发送完成事件
                const totalDuration = Date.now() - startTime
                await streamWriter.writeln(`data: ${JSON.stringify({
                    type: 'done',
                    totalDuration,
                    sessionId
                })}`)

                logger.info('流式响应完成', { totalDuration, sessionId })
            } catch (error: any) {
                logger.error('流式处理出错', { error: error.message })
                await streamWriter.writeln(`data: ${JSON.stringify({ type: 'error', message: error.message })}`)
            }
        })
    } catch (error: any) {
        logger.error('API 处理出错', { error: error.message })
        return c.json({ status: 'error', message: '服务器内部错误' }, 500)
    }
})

// 日志接口
api.get('/logs', async (c: Context) => {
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

// 会话统计接口
api.get('/sessions', async (c: Context) => {
    return c.json({ status: 'success', data: getSessionStats() })
})

// 获取特定会话详情
api.get('/session/:id', async (c: Context) => {
    const id = c.req.param('id')
    const messages = getSessionMessages(id)
    return c.json({ status: 'success', data: { id, messages } })
})

// 导入会话消息
api.post('/session/import', async (c: Context) => {
    try {
        const body = await c.req.json()
        const { sessionId, messages } = body
        if (!sessionId || !messages) {
            return c.json({ status: 'error', message: 'sessionId 和 messages 不能为空' }, 400)
        }

        // 将简单的消息格式转换为 BaseMessage
        const processedMessages = messages.map((m: any) => {
            if (m.type === 'human') return new HumanMessage(m.content)
            if (m.type === 'ai') return new AIMessage(m.content)
            return null
        }).filter(Boolean)

        setSessionMessages(sessionId, processedMessages)
        return c.json({ status: 'success', message: '会话导入成功' })
    } catch (error: any) {
        return c.json({ status: 'error', message: error.message }, 500)
    }
})

// 挂载监控路由
api.route('/monitor', monitor)

// 挂载 API
// 挂载 API
app.route('/', api)

// 监控仪表盘页面 (后端直出)
app.get('/monitor', async (c: Context) => {
    const dashboardPath = path.join(import.meta.dir, 'monitor', 'views', 'dashboard.html')
    try {
        const html = fs.readFileSync(dashboardPath, 'utf-8')
        return c.html(html)
    } catch {
        return c.text('监控仪表盘加载失败', 500)
    }
})

// 监控详情页面 (后端直出)
app.get('/monitor/trace/:id', async (c: Context) => {
    const detailPath = path.join(import.meta.dir, 'monitor', 'views', 'trace-detail.html')
    try {
        const html = fs.readFileSync(detailPath, 'utf-8')
        return c.html(html)
    } catch {
        return c.text('监控详情页加载失败', 500)
    }
})

// 4. SPA 路由支持
app.get('*', serveStatic({ path: '../../packages/web/dist/index.html' }))

// 启动服务
const port = config.API_PORT;
logger.info('Agent Engine Service (Hono) 热加载模式已启动', { port });

export default {
    port,
    fetch: app.fetch
}
