/**
 * 文件服务前端路由配置
 */

import { createRouter, createWebHistory } from 'vue-router';

const routes = [
    {
        path: '/',
        redirect: '/files'
    },
    {
        path: '/files',
        name: 'FileManager',
        component: () => import('../views/FileManager.vue'),
        meta: {
            title: '文件管理器'
        }
    },
    {
        path: '/pageindex/:id',
        name: 'PageIndexViewer',
        component: () => import('../views/PageIndexViewer.vue'),
        meta: {
            title: 'PageIndex 查看器'
        }
    }
];

const router = createRouter({
    history: createWebHistory(),
    routes
});

// 路由守卫：更新页面标题
router.beforeEach((to, _from, next) => {
    if (to.meta.title) {
        document.title = `${to.meta.title} - 文件服务`;
    }
    next();
});

export default router;
