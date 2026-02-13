/**
 * 视口状态持久化（增强版）
 *
 * 提供视口状态的保存、加载和自动同步功能
 */

import { debounce } from "./debounce";

/**
 * 视口状态
 */
export interface ViewportState {
  x: number;
  y: number;
  zoom: number;
}

/**
 * 默认视口状态
 */
const DEFAULT_VIEWPORT: ViewportState = {
  x: 0,
  y: 0,
  zoom: 1,
};

/**
 * 视口持久化管理器
 */
export class ViewportPersistence {
  private skillId: string;
  private storageKey: string;
  private debouncedSave: (viewport: ViewportState) => void;

  constructor(skillId: string, debounceMs: number = 500) {
    this.skillId = skillId;
    this.storageKey = `workflow_viewport_${skillId}`;

    // 创建防抖保存函数
    this.debouncedSave = debounce((viewport: ViewportState) => {
      this.saveImmediate(viewport);
    }, debounceMs);

    console.log("[ViewportPersistence] 初始化", {
      skillId,
      debounceMs,
    });
  }

  /**
   * 保存视口状态（防抖）
   * @param viewport 视口状态
   */
  save(viewport: ViewportState): void {
    this.debouncedSave(viewport);
  }

  /**
   * 立即保存视口状态
   * @param viewport 视口状态
   */
  private saveImmediate(viewport: ViewportState): void {
    try {
      const data = {
        viewport,
        timestamp: Date.now(),
      };

      localStorage.setItem(this.storageKey, JSON.stringify(data));

      console.log("[ViewportPersistence] 视口状态已保存", {
        skillId: this.skillId,
        viewport,
      });
    } catch (error: any) {
      console.error("[ViewportPersistence] 保存视口状态失败", {
        skillId: this.skillId,
        error: error.message,
      });
    }
  }

  /**
   * 加载视口状态
   * @returns 视口状态，如果不存在则返回默认值
   */
  load(): ViewportState {
    try {
      const dataStr = localStorage.getItem(this.storageKey);

      if (!dataStr) {
        console.log("[ViewportPersistence] 未找到保存的视口状态，使用默认值", {
          skillId: this.skillId,
        });
        return { ...DEFAULT_VIEWPORT };
      }

      const data = JSON.parse(dataStr);

      console.log("[ViewportPersistence] 视口状态已加载", {
        skillId: this.skillId,
        viewport: data.viewport,
        savedAt: new Date(data.timestamp).toLocaleString(),
      });

      return data.viewport;
    } catch (error: any) {
      console.error("[ViewportPersistence] 加载视口状态失败", {
        skillId: this.skillId,
        error: error.message,
      });
      return { ...DEFAULT_VIEWPORT };
    }
  }

  /**
   * 清除视口状态
   */
  clear(): void {
    try {
      localStorage.removeItem(this.storageKey);
      console.log("[ViewportPersistence] 视口状态已清除", {
        skillId: this.skillId,
      });
    } catch (error: any) {
      console.error("[ViewportPersistence] 清除视口状态失败", {
        skillId: this.skillId,
        error: error.message,
      });
    }
  }

  /**
   * 重置为默认视口
   */
  reset(): void {
    this.saveImmediate(DEFAULT_VIEWPORT);
    console.log("[ViewportPersistence] 视口状态已重置", {
      skillId: this.skillId,
    });
  }
}

/**
 * 创建视口持久化管理器
 * @param skillId 技能 ID
 * @param debounceMs 防抖延迟（毫秒）
 * @returns 视口持久化管理器实例
 */
export function createViewportPersistence(
  skillId: string,
  debounceMs: number = 500,
): ViewportPersistence {
  return new ViewportPersistence(skillId, debounceMs);
}

/**
 * 批量清理视口状态
 * @param skillIds 技能 ID 列表，如果不提供则清理所有
 */
export function cleanupViewportStates(skillIds?: string[]): void {
  try {
    if (skillIds) {
      // 清理指定的技能
      for (const skillId of skillIds) {
        const key = `workflow_viewport_${skillId}`;
        localStorage.removeItem(key);
      }
      console.log("[ViewportPersistence] 批量清理视口状态", {
        count: skillIds.length,
      });
    } else {
      // 清理所有视口状态
      const keysToRemove: string[] = [];

      for (let i = 0; i < localStorage.length; i++) {
        const key = localStorage.key(i);
        if (key && key.startsWith("workflow_viewport_")) {
          keysToRemove.push(key);
        }
      }

      keysToRemove.forEach((key) => {
        localStorage.removeItem(key);
      });

      console.log("[ViewportPersistence] 清理所有视口状态", {
        count: keysToRemove.length,
      });
    }
  } catch (error: any) {
    console.error("[ViewportPersistence] 清理视口状态失败", {
      error: error.message,
    });
  }
}

/**
 * 获取所有保存的视口状态
 * @returns 视口状态映射（skillId -> ViewportState）
 */
export function getAllViewportStates(): Map<string, ViewportState> {
  const states = new Map<string, ViewportState>();

  try {
    for (let i = 0; i < localStorage.length; i++) {
      const key = localStorage.key(i);

      if (key && key.startsWith("workflow_viewport_")) {
        const skillId = key.replace("workflow_viewport_", "");
        const dataStr = localStorage.getItem(key);

        if (dataStr) {
          try {
            const data = JSON.parse(dataStr);
            states.set(skillId, data.viewport);
          } catch (error) {
            console.warn("[ViewportPersistence] 解析视口状态失败", {
              key,
            });
          }
        }
      }
    }

    console.log("[ViewportPersistence] 获取所有视口状态", {
      count: states.size,
    });
  } catch (error: any) {
    console.error("[ViewportPersistence] 获取所有视口状态失败", {
      error: error.message,
    });
  }

  return states;
}
