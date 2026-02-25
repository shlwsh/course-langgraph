import vue from "@vitejs/plugin-vue";
import path from "path";
import { defineConfig, loadEnv } from "vite";

export default defineConfig(({ mode }) => {
  // 加载项目根目录的 .env 文件
  const env = loadEnv(mode, path.resolve(__dirname, "../../"), "");

  return {
    plugins: [vue()],
    resolve: {
      alias: {
        "@": path.resolve(__dirname, "./src"),
      },
    },
    optimizeDeps: {
      // 排除 Monaco Editor 的 worker 文件，避免优化问题
      exclude: ["monaco-editor"],
    },
    build: {
      rollupOptions: {
        output: {
          manualChunks: {
            // 将 Monaco Editor 单独打包
            "monaco-editor": ["monaco-editor"],
          },
        },
      },
    },
    worker: {
      format: "es",
    },
    server: {
      port: parseInt(env.WEB_PORT || "5173"),
      proxy: {
        "/api": {
          target: `http://localhost:${env.API_PORT || "3000"}`,
          changeOrigin: true,
          // 在 Agent 服务启动前忽略连接错误
          configure: (proxy, _options) => {
            proxy.on("error", (err, _req, _res) => {
              // 静默处理启动阶段的连接错误
              if (err.code === "ECONNREFUSED") {
                // Agent 服务还未启动,忽略错误
                return;
              }
              console.log("代理错误:", err);
            });
          },
        },
      },
    },
  };
});
