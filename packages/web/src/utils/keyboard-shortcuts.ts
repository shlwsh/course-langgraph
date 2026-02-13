/**
 * 键盘快捷键系统
 *
 * 提供统一的键盘快捷键管理和处理
 */

/**
 * 快捷键配置
 */
export interface ShortcutConfig {
  key: string;
  ctrl?: boolean;
  shift?: boolean;
  alt?: boolean;
  meta?: boolean;
  description: string;
  handler: (event: KeyboardEvent) => void;
}

/**
 * 快捷键管理器
 */
export class KeyboardShortcutManager {
  private shortcuts: Map<string, ShortcutConfig> = new Map();
  private enabled: boolean = true;

  constructor() {
    console.log("[KeyboardShortcutManager] 初始化");
  }

  /**
   * 注册快捷键
   * @param id 快捷键 ID
   * @param config 快捷键配置
   */
  register(id: string, config: ShortcutConfig): void {
    this.shortcuts.set(id, config);
    console.log("[KeyboardShortcutManager] 注册快捷键", {
      id,
      key: config.key,
      description: config.description,
    });
  }

  /**
   * 注销快捷键
   * @param id 快捷键 ID
   */
  unregister(id: string): void {
    this.shortcuts.delete(id);
    console.log("[KeyboardShortcutManager] 注销快捷键", { id });
  }

  /**
   * 处理键盘事件
   * @param event 键盘事件
   * @returns 是否处理了事件
   */
  handleKeyDown(event: KeyboardEvent): boolean {
    if (!this.enabled) {
      return false;
    }

    // 检查是否在输入框中
    const target = event.target as HTMLElement;
    if (
      target.tagName === "INPUT" ||
      target.tagName === "TEXTAREA" ||
      target.isContentEditable
    ) {
      // 在输入框中，只处理特定快捷键（如 Escape）
      if (event.key !== "Escape") {
        return false;
      }
    }

    // 遍历所有快捷键，查找匹配的
    for (const [id, config] of this.shortcuts.entries()) {
      if (this.matchesShortcut(event, config)) {
        console.log("[KeyboardShortcutManager] 触发快捷键", {
          id,
          key: config.key,
        });

        event.preventDefault();
        event.stopPropagation();

        try {
          config.handler(event);
        } catch (error: any) {
          console.error("[KeyboardShortcutManager] 快捷键处理失败", {
            id,
            error: error.message,
          });
        }

        return true;
      }
    }

    return false;
  }

  /**
   * 检查事件是否匹配快捷键
   * @param event 键盘事件
   * @param config 快捷键配置
   * @returns 是否匹配
   */
  private matchesShortcut(
    event: KeyboardEvent,
    config: ShortcutConfig,
  ): boolean {
    // 检查主键
    if (event.key.toLowerCase() !== config.key.toLowerCase()) {
      return false;
    }

    // 检查修饰键
    if (config.ctrl !== undefined && event.ctrlKey !== config.ctrl) {
      return false;
    }

    if (config.shift !== undefined && event.shiftKey !== config.shift) {
      return false;
    }

    if (config.alt !== undefined && event.altKey !== config.alt) {
      return false;
    }

    if (config.meta !== undefined && event.metaKey !== config.meta) {
      return false;
    }

    return true;
  }

  /**
   * 启用快捷键
   */
  enable(): void {
    this.enabled = true;
    console.log("[KeyboardShortcutManager] 快捷键已启用");
  }

  /**
   * 禁用快捷键
   */
  disable(): void {
    this.enabled = false;
    console.log("[KeyboardShortcutManager] 快捷键已禁用");
  }

  /**
   * 获取所有快捷键
   * @returns 快捷键列表
   */
  getAll(): Array<{ id: string; config: ShortcutConfig }> {
    return Array.from(this.shortcuts.entries()).map(([id, config]) => ({
      id,
      config,
    }));
  }

  /**
   * 清除所有快捷键
   */
  clear(): void {
    this.shortcuts.clear();
    console.log("[KeyboardShortcutManager] 清除所有快捷键");
  }
}

/**
 * 工作流设计器快捷键配置
 */
export function createWorkflowShortcuts(handlers: {
  onDelete?: () => void;
  onUndo?: () => void;
  onRedo?: () => void;
  onCopy?: () => void;
  onPaste?: () => void;
  onSelectAll?: () => void;
  onEscape?: () => void;
  onSave?: () => void;
}): ShortcutConfig[] {
  const shortcuts: ShortcutConfig[] = [];

  // Delete - 删除选中节点
  if (handlers.onDelete) {
    shortcuts.push({
      key: "Delete",
      description: "删除选中的节点",
      handler: handlers.onDelete,
    });

    shortcuts.push({
      key: "Backspace",
      description: "删除选中的节点",
      handler: handlers.onDelete,
    });
  }

  // Ctrl+Z - 撤销
  if (handlers.onUndo) {
    shortcuts.push({
      key: "z",
      ctrl: true,
      description: "撤销上一步操作",
      handler: handlers.onUndo,
    });
  }

  // Ctrl+Y 或 Ctrl+Shift+Z - 重做
  if (handlers.onRedo) {
    shortcuts.push({
      key: "y",
      ctrl: true,
      description: "重做上一步操作",
      handler: handlers.onRedo,
    });

    shortcuts.push({
      key: "z",
      ctrl: true,
      shift: true,
      description: "重做上一步操作",
      handler: handlers.onRedo,
    });
  }

  // Ctrl+C - 复制
  if (handlers.onCopy) {
    shortcuts.push({
      key: "c",
      ctrl: true,
      description: "复制选中的节点",
      handler: handlers.onCopy,
    });
  }

  // Ctrl+V - 粘贴
  if (handlers.onPaste) {
    shortcuts.push({
      key: "v",
      ctrl: true,
      description: "粘贴节点",
      handler: handlers.onPaste,
    });
  }

  // Ctrl+A - 全选
  if (handlers.onSelectAll) {
    shortcuts.push({
      key: "a",
      ctrl: true,
      description: "选择所有节点",
      handler: handlers.onSelectAll,
    });
  }

  // Escape - 取消操作
  if (handlers.onEscape) {
    shortcuts.push({
      key: "Escape",
      description: "取消当前操作",
      handler: handlers.onEscape,
    });
  }

  // Ctrl+S - 保存
  if (handlers.onSave) {
    shortcuts.push({
      key: "s",
      ctrl: true,
      description: "保存工作流",
      handler: handlers.onSave,
    });
  }

  return shortcuts;
}

/**
 * 格式化快捷键显示
 * @param config 快捷键配置
 * @returns 格式化的快捷键字符串
 */
export function formatShortcut(config: ShortcutConfig): string {
  const parts: string[] = [];

  if (config.ctrl) parts.push("Ctrl");
  if (config.shift) parts.push("Shift");
  if (config.alt) parts.push("Alt");
  if (config.meta) parts.push("Meta");

  parts.push(config.key.toUpperCase());

  return parts.join("+");
}

/**
 * 创建快捷键帮助文本
 * @param shortcuts 快捷键列表
 * @returns 帮助文本
 */
export function createShortcutHelp(shortcuts: ShortcutConfig[]): string {
  const lines = shortcuts.map((shortcut) => {
    const key = formatShortcut(shortcut);
    return `${key.padEnd(20)} - ${shortcut.description}`;
  });

  return lines.join("\n");
}

/**
 * 全局快捷键管理器实例
 */
let globalManager: KeyboardShortcutManager | null = null;

/**
 * 获取全局快捷键管理器
 * @returns 快捷键管理器实例
 */
export function getGlobalShortcutManager(): KeyboardShortcutManager {
  if (!globalManager) {
    globalManager = new KeyboardShortcutManager();
  }
  return globalManager;
}

/**
 * 安装全局键盘事件监听器
 */
export function installGlobalKeyboardListener(): () => void {
  const manager = getGlobalShortcutManager();

  const handleKeyDown = (event: KeyboardEvent) => {
    manager.handleKeyDown(event);
  };

  window.addEventListener("keydown", handleKeyDown);

  console.log("[KeyboardShortcuts] 全局键盘监听器已安装");

  // 返回清理函数
  return () => {
    window.removeEventListener("keydown", handleKeyDown);
    console.log("[KeyboardShortcuts] 全局键盘监听器已移除");
  };
}
