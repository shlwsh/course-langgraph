import { createRouter, createWebHistory } from "vue-router";
import ChatView from "../views/ChatView.vue";

const routes = [
  { path: "/", component: ChatView },
  { path: "/monitor", component: () => import("../views/MonitorView.vue") },
  {
    path: "/monitor/trace/:id",
    component: () => import("../views/TraceDetailView.vue"),
  },
  { path: "/monitoring", component: () => import("../views/Monitoring.vue") },
  { path: "/health", component: () => import("../views/HealthCheckView.vue") },
  {
    path: "/knowledge",
    name: "Knowledge",
    component: () => import("../views/KnowledgeBaseView.vue"),
    meta: { title: "知识库管理" },
  },
  {
    path: "/knowledge/search",
    component: () => import("../views/KnowledgeSearchView.vue"),
  },
  {
    path: "/datasets/:id/documents",
    component: () => import("../views/DocumentsView.vue"),
  },
  {
    path: "/datasets/:id/datasource",
    component: () => import("../views/DataSourceConfigView.vue"),
  },
  {
    path: "/documents/:id/preview",
    component: () => import("../views/DocumentPreviewView.vue"),
  },
  { path: "/skills", component: () => import("../views/SkillManagement.vue") },
  {
    path: "/skills/:id",
    name: "SkillDetail",
    component: () => import("../views/SkillDetailView.vue"),
    meta: { title: "技能详情" },
  },
  {
    path: "/skills/editor/:id",
    name: "SkillEditor",
    component: () => import("../views/SkillEditor.vue"),
    meta: { title: "技能编辑器" },
  },
  { path: "/logs", component: () => import("../views/TraceLogs.vue") },
  {
    path: "/sessions",
    component: () => import("../views/SessionManagement.vue"),
  },
  {
    path: "/file-management",
    name: "FileManagement",
    component: () => import("../views/FileManagement.vue"),
    meta: { title: "文件管理" },
  },
  {
    path: "/validation",
    name: "Validation",
    component: () => import("../views/ValidationView.vue"),
    meta: { title: "系统验证" },
  },
];

const router = createRouter({
  history: createWebHistory(),
  routes,
});

// 设置页面标题
router.afterEach((to) => {
  const title = to.meta.title as string;
  if (title) {
    document.title = title;
  }
});

export default router;
