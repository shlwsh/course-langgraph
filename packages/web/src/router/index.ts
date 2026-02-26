import { createRouter, createWebHistory } from "vue-router";
import ChatView from "../views/ChatView.vue";

const routes = [
  {
    path: "/",
    component: ChatView,
    meta: { title: "会话管理", icon: "MessageSquare" },
  },
  {
    path: "/monitor",
    component: () => import("../views/MonitorView.vue"),
    meta: { title: "监控面板", icon: "Activity" },
  },
  {
    path: "/monitor/trace/:id",
    component: () => import("../views/TraceDetailView.vue"),
    meta: { title: "追踪详情", icon: "Activity" },
  },
  {
    path: "/monitoring",
    component: () => import("../views/Monitoring.vue"),
    meta: { title: "系统监控", icon: "Activity" },
  },
  {
    path: "/health",
    component: () => import("../views/HealthCheckView.vue"),
    meta: { title: "健康检查", icon: "Heart" },
  },
  {
    path: "/knowledge",
    name: "Knowledge",
    component: () => import("../views/KnowledgeBaseView.vue"),
    meta: { title: "知识库", icon: "Database" },
  },
  {
    path: "/knowledge/search",
    component: () => import("../views/KnowledgeSearchView.vue"),
    meta: { title: "知识搜索", icon: "Search" },
  },
  {
    path: "/datasets/:id/documents",
    component: () => import("../views/DocumentsView.vue"),
    meta: { title: "文档管理", icon: "Database" },
  },
  {
    path: "/datasets/:id/datasource",
    component: () => import("../views/DataSourceConfigView.vue"),
    meta: { title: "数据源配置", icon: "Database" },
  },
  {
    path: "/documents/:id/preview",
    component: () => import("../views/DocumentPreviewView.vue"),
    meta: { title: "文档预览", icon: "Database" },
  },
  {
    path: "/skills",
    component: () => import("../views/SkillManagement.vue"),
    meta: { title: "技能管理", icon: "Box" },
  },
  {
    path: "/skills/editor/:id",
    name: "SkillEditor",
    component: () => import("../views/SkillEditor.vue"),
    meta: { title: "技能编辑器", icon: "Box" },
  },
  {
    path: "/skills/:id",
    name: "SkillDetail",
    component: () => import("../views/SkillDetailView.vue"),
    meta: { title: "技能详情", icon: "Box" },
  },
  {
    path: "/workflow-editor",
    name: "WorkflowEditor",
    component: () => import("../views/WorkflowEditorPage.vue"),
    meta: { title: "工作流编辑器", icon: "Workflow" },
  },
  {
    path: "/workflow-editor/:skillId/:fileName",
    name: "WorkflowEditorWithFile",
    component: () => import("../views/WorkflowEditorPage.vue"),
    meta: { title: "工作流编辑器", icon: "Workflow" },
  },
  {
    path: "/logs",
    component: () => import("../views/TraceLogs.vue"),
    meta: { title: "日志追踪", icon: "Activity" },
  },
  {
    path: "/sessions",
    component: () => import("../views/SessionManagement.vue"),
    meta: { title: "会话管理", icon: "MessageSquare" },
  },
  {
    path: "/file-management",
    name: "FileManagement",
    component: () => import("../views/FileManagement.vue"),
    meta: { title: "文件管理", icon: "Database" },
  },
  {
    path: "/validation",
    name: "Validation",
    component: () => import("../views/ValidationView.vue"),
    meta: { title: "系统验证", icon: "Activity" },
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
    document.title = `${title} - 智能助手系统`;
  }
});

export default router;
