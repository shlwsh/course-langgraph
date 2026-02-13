/**
 * 草稿管理器（增强版）
 * 自动保存工作流草稿到 localStorage
 */

import type { WorkflowDSL } from "../types/workflow-dsl";
import { debounce } from "./debounce";

/**
 * 草稿数据结构
 */
interface DraftData {
  content: WorkflowDSL;
  timestamp: number;
}

/**
 * 草稿管理器
 */
export class DraftManager {
  /**
   * 草稿键前缀
   */
  private static readonly DRAFT_KEY_PREFIX = "workflow_draft_";

  /**
   * 草稿过期时间（24小时）
   */
  private static readonly EXPIRY_MS = 24 * 60 * 60 * 1000;

  /**
   * 防抖延迟（500ms）
   */
  private static readonly DEBOUNCE_DELAY = 500;

  /**
   * 保存草稿（防抖 500ms）
   * @param skillId 技能 ID
   * @param workflow 工作流数据
   */
  static saveDraft = debounce((skillId: string, workflow: WorkflowDSL) => {
    try {
      const key = `${DraftManager.DRAFT_KEY_PREFIX}${skillId}`;
      const draft: DraftData = {
        content: workflow,
        timestamp: Date.now(),
      };

      localStorage.setItem(key, JSON.stringify(draft));

      console.log("[DraftManager] 草稿已保存", {
        skillId,
        nodesCount: workflow.nodes.length,
        edgesCount: workflow.edges.length,
        timestamp: new Date(draft.timestamp).toLocaleString(),
      });
    } catch (error: any) {
      console.error("[DraftManager] 保存草稿失败", {
        skillId,
        error: error.message,
      });

      // 如果是 QuotaExceededError，尝试清理过期草稿后重试
      if (error.name === "QuotaExceededError") {
        console.warn("[DraftManager] localStorage 空间不足，尝试清理过期草稿");
        DraftManager.cleanupExpiredDrafts();

        // 重试一次
        try {
          const key = `${DraftManager.DRAFT_KEY_PREFIX}${skillId}`;
          const draft: DraftData = {
            content: workflow,
            timestamp: Date.now(),
          };
          localStorage.setItem(key, JSON.stringify(draft));
          console.log("[DraftManager] 清理后重试保存成功");
        } catch (retryError: any) {
          console.error("[DraftManager] 重试保存失败", {
            error: retryError.message,
          });
        }
      }
    }
  }, DraftManager.DEBOUNCE_DELAY);

  /**
   * 加载草稿
   * @param skillId 技能 ID
   * @returns 工作流数据，如果不存在或已过期则返回 null
   */
  static loadDraft(skillId: string): WorkflowDSL | null {
    try {
      const key = `${DraftManager.DRAFT_KEY_PREFIX}${skillId}`;
      const draftStr = localStorage.getItem(key);

      if (!draftStr) {
        console.log("[DraftManager] 未找到草稿", { skillId });
        return null;
      }

      const draft: DraftData = JSON.parse(draftStr);

      // 检查是否过期
      const age = Date.now() - draft.timestamp;
      if (age > DraftManager.EXPIRY_MS) {
        console.log("[DraftManager] 草稿已过期，自动删除", {
          skillId,
          age: Math.floor(age / 1000 / 60 / 60) + "小时",
        });
        localStorage.removeItem(key);
        return null;
      }

      console.log("[DraftManager] 草稿已加载", {
        skillId,
        nodesCount: draft.content.nodes.length,
        edgesCount: draft.content.edges.length,
        age: Math.floor(age / 1000 / 60) + "分钟",
        timestamp: new Date(draft.timestamp).toLocaleString(),
      });

      return draft.content;
    } catch (error: any) {
      console.error("[DraftManager] 加载草稿失败", {
        skillId,
        error: error.message,
      });

      // 如果解析失败，删除损坏的草稿
      try {
        const key = `${DraftManager.DRAFT_KEY_PREFIX}${skillId}`;
        localStorage.removeItem(key);
        console.log("[DraftManager] 已删除损坏的草稿");
      } catch {
        // 忽略删除错误
      }

      return null;
    }
  }

  /**
   * 清除草稿
   * @param skillId 技能 ID
   */
  static clearDraft(skillId: string): void {
    try {
      const key = `${DraftManager.DRAFT_KEY_PREFIX}${skillId}`;
      localStorage.removeItem(key);
      console.log("[DraftManager] 草稿已清除", { skillId });
    } catch (error: any) {
      console.error("[DraftManager] 清除草稿失败", {
        skillId,
        error: error.message,
      });
    }
  }

  /**
   * 清理所有过期草稿
   * @returns 清理的草稿数量
   */
  static cleanupExpiredDrafts(): number {
    try {
      const now = Date.now();
      const keysToRemove: string[] = [];

      // 遍历所有 localStorage 键
      for (let i = 0; i < localStorage.length; i++) {
        const key = localStorage.key(i);

        if (key && key.startsWith(DraftManager.DRAFT_KEY_PREFIX)) {
          try {
            const draftStr = localStorage.getItem(key);
            if (draftStr) {
              const draft: DraftData = JSON.parse(draftStr);

              // 检查是否过期
              if (now - draft.timestamp > DraftManager.EXPIRY_MS) {
                keysToRemove.push(key);
              }
            }
          } catch {
            // 如果解析失败，也删除该草稿
            keysToRemove.push(key);
          }
        }
      }

      // 删除过期草稿
      keysToRemove.forEach((key) => {
        try {
          localStorage.removeItem(key);
        } catch (error: any) {
          console.error("[DraftManager] 删除草稿失败", {
            key,
            error: error.message,
          });
        }
      });

      if (keysToRemove.length > 0) {
        console.log("[DraftManager] 已清理过期草稿", {
          count: keysToRemove.length,
          keys: keysToRemove,
        });
      }

      return keysToRemove.length;
    } catch (error: any) {
      console.error("[DraftManager] 清理过期草稿失败", {
        error: error.message,
      });
      return 0;
    }
  }

  /**
   * 获取所有草稿列表
   * @returns 草稿列表
   */
  static getAllDrafts(): Array<{
    skillId: string;
    timestamp: number;
    age: number;
  }> {
    const drafts: Array<{ skillId: string; timestamp: number; age: number }> =
      [];

    try {
      const now = Date.now();

      for (let i = 0; i < localStorage.length; i++) {
        const key = localStorage.key(i);

        if (key && key.startsWith(DraftManager.DRAFT_KEY_PREFIX)) {
          try {
            const draftStr = localStorage.getItem(key);
            if (draftStr) {
              const draft: DraftData = JSON.parse(draftStr);
              const skillId = key.replace(DraftManager.DRAFT_KEY_PREFIX, "");
              const age = now - draft.timestamp;

              drafts.push({
                skillId,
                timestamp: draft.timestamp,
                age,
              });
            }
          } catch {
            // 忽略解析错误
          }
        }
      }

      console.log("[DraftManager] 获取草稿列表", {
        count: drafts.length,
      });
    } catch (error: any) {
      console.error("[DraftManager] 获取草稿列表失败", {
        error: error.message,
      });
    }

    return drafts;
  }

  /**
   * 检查是否存在草稿
   * @param skillId 技能 ID
   * @returns 是否存在草稿
   */
  static hasDraft(skillId: string): boolean {
    try {
      const key = `${DraftManager.DRAFT_KEY_PREFIX}${skillId}`;
      const draftStr = localStorage.getItem(key);

      if (!draftStr) {
        return false;
      }

      const draft: DraftData = JSON.parse(draftStr);

      // 检查是否过期
      const age = Date.now() - draft.timestamp;
      return age <= DraftManager.EXPIRY_MS;
    } catch {
      return false;
    }
  }

  /**
   * 获取草稿年龄（分钟）
   * @param skillId 技能 ID
   * @returns 草稿年龄（分钟），如果不存在则返回 null
   */
  static getDraftAge(skillId: string): number | null {
    try {
      const key = `${DraftManager.DRAFT_KEY_PREFIX}${skillId}`;
      const draftStr = localStorage.getItem(key);

      if (!draftStr) {
        return null;
      }

      const draft: DraftData = JSON.parse(draftStr);
      const age = Date.now() - draft.timestamp;

      return Math.floor(age / 1000 / 60);
    } catch {
      return null;
    }
  }
}
