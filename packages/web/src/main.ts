import * as ElementPlusIconsVue from "@element-plus/icons-vue";
import ElementPlus from "element-plus";
import "element-plus/dist/index.css";
import { createPinia } from "pinia";
import { createApp } from "vue";
import App from "./App.vue";
import { setupMonacoEnvironment } from "./monaco-env";
import router from "./router";
import "./style.css";

// 初始化 Monaco Editor 环境
setupMonacoEnvironment();

const app = createApp(App);
const pinia = createPinia();

// 注册 Element Plus
app.use(ElementPlus);

// 注册所有图标
for (const [key, component] of Object.entries(ElementPlusIconsVue)) {
  app.component(key, component);
}

app.use(pinia);
app.use(router);
app.mount("#app");

// 监听浏览器关闭/刷新事件，清除所有缓存
window.addEventListener("beforeunload", (event) => {
  // 清除 localStorage 中的应用数据（保留用户设置）
  const keysToRemove: string[] = [];
  for (let i = 0; i < localStorage.length; i++) {
    const key = localStorage.key(i);
    if (key && !key.startsWith("user-settings-")) {
      keysToRemove.push(key);
    }
  }
  keysToRemove.forEach((key) => localStorage.removeItem(key));

  // 清除 sessionStorage
  sessionStorage.clear();

  // 清除 Pinia 状态（通过重置）
  pinia.state.value = {};
});
