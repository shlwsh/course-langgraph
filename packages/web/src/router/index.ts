import { createRouter, createWebHistory } from 'vue-router'
import ChatView from '../views/ChatView.vue'

const routes = [
    { path: '/', component: ChatView },
    { path: '/monitor', component: () => import('../views/MonitorView.vue') },
    { path: '/monitor/trace/:id', component: () => import('../views/TraceDetailView.vue') }
]

const router = createRouter({
    history: createWebHistory(),
    routes
})

export default router
