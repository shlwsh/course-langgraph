import { reactive } from "vue";
import { useRouter, type RouteLocationNormalized } from "vue-router";

export interface Tab {
  id: string;
  title: string;
  path: string;
  componentName?: string;
  closable: boolean;
  icon?: string;
}

interface TabState {
  tabs: Tab[];
  activeTabId: string;
}

// 从 sessionStorage 恢复标签页状态（仅在页面刷新时）
const loadTabState = (): TabState => {
  try {
    const saved = sessionStorage.getItem("tab-state");
    if (saved) {
      return JSON.parse(saved);
    }
  } catch (error) {
    console.error("恢复标签页状态失败:", error);
  }
  return { tabs: [], activeTabId: "" };
};

// 保存标签页状态到 sessionStorage（页面切换时）
const saveTabState = (state: TabState) => {
  try {
    sessionStorage.setItem("tab-state", JSON.stringify(state));
  } catch (error) {
    console.error("保存标签页状态失败:", error);
  }
};

export const tabState = reactive<TabState>(loadTabState());

export function useTabs() {
  const router = useRouter();

  const addTab = (route: RouteLocationNormalized) => {
    const path = route.fullPath;
    // Check if exists
    const existing = tabState.tabs.find((t) => t.path === path);
    if (existing) {
      tabState.activeTabId = existing.id;
      return;
    }

    // 从路由 meta 获取标题和图标
    let title = (route.meta.title as string) || "New Tab";
    let icon = (route.meta.icon as string) || "Box";
    let closable = route.path !== "/"; // 首页不可关闭

    // 特殊处理：动态路由参数
    if (route.path.startsWith("/monitor/trace/")) {
      title = `追踪详情 ${String(route.params.id).slice(0, 8)}`;
    } else if (route.path.startsWith("/skills/editor/")) {
      title = `编辑 ${String(route.params.id)}`;
    } else if (
      route.path.startsWith("/datasets/") &&
      route.path.includes("/documents")
    ) {
      title = `文档 ${String(route.params.id).slice(0, 8)}`;
    }

    const newTab: Tab = {
      id: path, // Use path as unique ID for simplicity
      title,
      path,
      closable,
      icon,
      componentName: route.name as string,
    };

    tabState.tabs.push(newTab);
    tabState.activeTabId = newTab.id;

    // 保存状态到 sessionStorage（页面切换时保留）
    saveTabState(tabState);
  };

  const closeTab = (id: string) => {
    const index = tabState.tabs.findIndex((t) => t.id === id);
    if (index === -1) return;

    const tab = tabState.tabs[index];
    if (!tab.closable) return;

    tabState.tabs.splice(index, 1);

    // If closed active tab, switch to another
    if (tabState.activeTabId === id) {
      const nextTab = tabState.tabs[index] || tabState.tabs[index - 1];
      if (nextTab) {
        tabState.activeTabId = nextTab.id;
        router.push(nextTab.path);
      } else {
        router.push("/");
      }
    }

    // 保存状态
    saveTabState(tabState);
  };

  const closeOthers = (id: string) => {
    tabState.tabs = tabState.tabs.filter((t) => t.id === id || !t.closable);
    if (tabState.activeTabId !== id) {
      tabState.activeTabId = id;
      router.push(tabState.tabs.find((t) => t.id === id)?.path || "/");
    }

    // 保存状态
    saveTabState(tabState);
  };

  const closeAll = () => {
    tabState.tabs = tabState.tabs.filter((t) => !t.closable);
    if (tabState.tabs.length > 0) {
      tabState.activeTabId = tabState.tabs[0].id;
      router.push(tabState.tabs[0].path);
    } else {
      router.push("/");
    }

    // 保存状态
    saveTabState(tabState);
  };

  return {
    state: tabState,
    addTab,
    closeTab,
    closeOthers,
    closeAll,
  };
}
