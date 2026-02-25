/**
 * Monaco Editor 环境配置
 *
 * 配置 Web Worker 以避免警告和性能问题
 */

/**
 * 配置 Monaco Editor 环境
 */
export function setupMonacoEnvironment() {
  // @ts-ignore
  self.MonacoEnvironment = {
    getWorker(_: any, label: string) {
      // 使用 Vite 的动态导入来加载 worker
      const getWorkerModule = (moduleUrl: string, label: string) => {
        return new Worker(moduleUrl, {
          name: label,
          type: "module",
        });
      };

      const workerPath = new URL(
        "monaco-editor/esm/vs/editor/editor.worker.js",
        import.meta.url,
      ).href;

      switch (label) {
        case "json":
          return getWorkerModule(
            new URL(
              "monaco-editor/esm/vs/language/json/json.worker.js",
              import.meta.url,
            ).href,
            label,
          );
        case "css":
        case "scss":
        case "less":
          return getWorkerModule(
            new URL(
              "monaco-editor/esm/vs/language/css/css.worker.js",
              import.meta.url,
            ).href,
            label,
          );
        case "html":
        case "handlebars":
        case "razor":
          return getWorkerModule(
            new URL(
              "monaco-editor/esm/vs/language/html/html.worker.js",
              import.meta.url,
            ).href,
            label,
          );
        case "typescript":
        case "javascript":
          return getWorkerModule(
            new URL(
              "monaco-editor/esm/vs/language/typescript/ts.worker.js",
              import.meta.url,
            ).href,
            label,
          );
        default:
          return getWorkerModule(workerPath, label);
      }
    },
  };

  console.log("[Monaco] 环境配置已完成");
}
