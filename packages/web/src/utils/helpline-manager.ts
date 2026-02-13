/**
 * 辅助线管理器
 * 在拖拽节点时显示对齐辅助线
 */

import type { WorkflowNode } from "../types/workflow";

/**
 * 辅助线类型
 */
export interface HelpLine {
  type: "horizontal" | "vertical";
  position: number;
  start: number;
  end: number;
}

/**
 * 节点矩形
 */
export interface Rect {
  left: number;
  top: number;
  right: number;
  bottom: number;
  centerX: number;
  centerY: number;
}

/**
 * 辅助线管理器
 */
export class HelpLineManager {
  /**
   * 对齐容差（像素）
   */
  private static readonly THRESHOLD = 5;

  /**
   * 入口节点偏移量（补偿状态指示器高度）
   */
  private static readonly ENTRY_NODE_OFFSET = { x: 0, y: 21 };

  /**
   * 计算辅助线
   * @param draggingNode 正在拖拽的节点
   * @param otherNodes 其他节点
   * @returns 辅助线数组
   */
  static calculateHelpLines(
    draggingNode: WorkflowNode,
    otherNodes: WorkflowNode[],
  ): HelpLine[] {
    const helpLines: HelpLine[] = [];
    const draggingRect = this.getNodeRect(draggingNode);

    console.log("[HelpLineManager] 计算辅助线", {
      draggingNodeId: draggingNode.id,
      otherNodesCount: otherNodes.length,
      draggingRect,
    });

    for (const otherNode of otherNodes) {
      if (otherNode.id === draggingNode.id) continue;

      const otherRect = this.getNodeRect(otherNode);

      // 检查水平对齐（Y 轴）
      const horizontalLines = this.checkHorizontalAlignment(
        draggingRect,
        otherRect,
      );
      if (horizontalLines.length > 0) {
        console.log("[HelpLineManager] 检测到水平对齐", {
          otherNodeId: otherNode.id,
          linesCount: horizontalLines.length,
        });
        helpLines.push(...horizontalLines);
      }

      // 检查垂直对齐（X 轴）
      const verticalLines = this.checkVerticalAlignment(
        draggingRect,
        otherRect,
      );
      if (verticalLines.length > 0) {
        console.log("[HelpLineManager] 检测到垂直对齐", {
          otherNodeId: otherNode.id,
          linesCount: verticalLines.length,
        });
        helpLines.push(...verticalLines);
      }
    }

    console.log("[HelpLineManager] 辅助线计算完成", {
      totalLines: helpLines.length,
    });

    return helpLines;
  }

  /**
   * 检查水平对齐（Y 轴）
   * @param draggingRect 拖拽节点矩形
   * @param otherRect 其他节点矩形
   * @returns 水平辅助线数组
   */
  private static checkHorizontalAlignment(
    draggingRect: Rect,
    otherRect: Rect,
  ): HelpLine[] {
    const lines: HelpLine[] = [];

    // 顶部对齐
    if (Math.abs(draggingRect.top - otherRect.top) < this.THRESHOLD) {
      lines.push({
        type: "horizontal",
        position: otherRect.top,
        start: Math.min(draggingRect.left, otherRect.left),
        end: Math.max(draggingRect.right, otherRect.right),
      });
      console.log("[HelpLineManager] 顶部对齐", {
        draggingTop: draggingRect.top,
        otherTop: otherRect.top,
        diff: Math.abs(draggingRect.top - otherRect.top),
      });
    }

    // 中心对齐
    if (Math.abs(draggingRect.centerY - otherRect.centerY) < this.THRESHOLD) {
      lines.push({
        type: "horizontal",
        position: otherRect.centerY,
        start: Math.min(draggingRect.left, otherRect.left),
        end: Math.max(draggingRect.right, otherRect.right),
      });
      console.log("[HelpLineManager] 中心对齐（Y轴）", {
        draggingCenterY: draggingRect.centerY,
        otherCenterY: otherRect.centerY,
        diff: Math.abs(draggingRect.centerY - otherRect.centerY),
      });
    }

    // 底部对齐
    if (Math.abs(draggingRect.bottom - otherRect.bottom) < this.THRESHOLD) {
      lines.push({
        type: "horizontal",
        position: otherRect.bottom,
        start: Math.min(draggingRect.left, otherRect.left),
        end: Math.max(draggingRect.right, otherRect.right),
      });
      console.log("[HelpLineManager] 底部对齐", {
        draggingBottom: draggingRect.bottom,
        otherBottom: otherRect.bottom,
        diff: Math.abs(draggingRect.bottom - otherRect.bottom),
      });
    }

    return lines;
  }

  /**
   * 检查垂直对齐（X 轴）
   * @param draggingRect 拖拽节点矩形
   * @param otherRect 其他节点矩形
   * @returns 垂直辅助线数组
   */
  private static checkVerticalAlignment(
    draggingRect: Rect,
    otherRect: Rect,
  ): HelpLine[] {
    const lines: HelpLine[] = [];

    // 左边对齐
    if (Math.abs(draggingRect.left - otherRect.left) < this.THRESHOLD) {
      lines.push({
        type: "vertical",
        position: otherRect.left,
        start: Math.min(draggingRect.top, otherRect.top),
        end: Math.max(draggingRect.bottom, otherRect.bottom),
      });
      console.log("[HelpLineManager] 左边对齐", {
        draggingLeft: draggingRect.left,
        otherLeft: otherRect.left,
        diff: Math.abs(draggingRect.left - otherRect.left),
      });
    }

    // 中心对齐
    if (Math.abs(draggingRect.centerX - otherRect.centerX) < this.THRESHOLD) {
      lines.push({
        type: "vertical",
        position: otherRect.centerX,
        start: Math.min(draggingRect.top, otherRect.top),
        end: Math.max(draggingRect.bottom, otherRect.bottom),
      });
      console.log("[HelpLineManager] 中心对齐（X轴）", {
        draggingCenterX: draggingRect.centerX,
        otherCenterX: otherRect.centerX,
        diff: Math.abs(draggingRect.centerX - otherRect.centerX),
      });
    }

    // 右边对齐
    if (Math.abs(draggingRect.right - otherRect.right) < this.THRESHOLD) {
      lines.push({
        type: "vertical",
        position: otherRect.right,
        start: Math.min(draggingRect.top, otherRect.top),
        end: Math.max(draggingRect.bottom, otherRect.bottom),
      });
      console.log("[HelpLineManager] 右边对齐", {
        draggingRight: draggingRect.right,
        otherRight: otherRect.right,
        diff: Math.abs(draggingRect.right - otherRect.right),
      });
    }

    return lines;
  }

  /**
   * 获取节点矩形
   * @param node 节点
   * @returns 节点矩形
   */
  private static getNodeRect(node: WorkflowNode): Rect {
    // 默认节点尺寸
    const width = (node as any).width || 200;
    const height = (node as any).height || 100;

    // 如果是入口节点，补偿偏移量
    const offset = this.isEntryNode(node)
      ? this.ENTRY_NODE_OFFSET
      : { x: 0, y: 0 };

    return {
      left: node.position.x + offset.x,
      top: node.position.y + offset.y,
      right: node.position.x + width + offset.x,
      bottom: node.position.y + height + offset.y,
      centerX: node.position.x + width / 2 + offset.x,
      centerY: node.position.y + height / 2 + offset.y,
    };
  }

  /**
   * 判断是否为入口节点
   * @param node 节点
   * @returns 是否为入口节点
   */
  private static isEntryNode(node: WorkflowNode): boolean {
    const entryNodeTypes = [
      "start",
      "input",
      "trigger-webhook",
      "trigger-schedule",
    ];
    return entryNodeTypes.includes(node.type);
  }

  /**
   * 计算吸附位置
   * 根据辅助线自动调整节点位置
   * @param draggingNode 拖拽节点
   * @param helpLines 辅助线数组
   * @returns 调整后的位置
   */
  static calculateSnapPosition(
    draggingNode: WorkflowNode,
    helpLines: HelpLine[],
  ): { x: number; y: number } {
    const rect = this.getNodeRect(draggingNode);
    let newX = draggingNode.position.x;
    let newY = draggingNode.position.y;

    // 处理水平辅助线（调整 Y 坐标）
    const horizontalLines = helpLines.filter(
      (line) => line.type === "horizontal",
    );
    if (horizontalLines.length > 0) {
      const line = horizontalLines[0]; // 使用第一条辅助线
      const offset = this.isEntryNode(draggingNode)
        ? this.ENTRY_NODE_OFFSET.y
        : 0;

      // 根据对齐类型调整 Y 坐标
      if (Math.abs(rect.top - line.position) < this.THRESHOLD) {
        // 顶部对齐
        newY = line.position - offset;
      } else if (Math.abs(rect.centerY - line.position) < this.THRESHOLD) {
        // 中心对齐
        const height = (draggingNode as any).height || 100;
        newY = line.position - height / 2 - offset;
      } else if (Math.abs(rect.bottom - line.position) < this.THRESHOLD) {
        // 底部对齐
        const height = (draggingNode as any).height || 100;
        newY = line.position - height - offset;
      }
    }

    // 处理垂直辅助线（调整 X 坐标）
    const verticalLines = helpLines.filter((line) => line.type === "vertical");
    if (verticalLines.length > 0) {
      const line = verticalLines[0]; // 使用第一条辅助线
      const offset = this.isEntryNode(draggingNode)
        ? this.ENTRY_NODE_OFFSET.x
        : 0;

      // 根据对齐类型调整 X 坐标
      if (Math.abs(rect.left - line.position) < this.THRESHOLD) {
        // 左边对齐
        newX = line.position - offset;
      } else if (Math.abs(rect.centerX - line.position) < this.THRESHOLD) {
        // 中心对齐
        const width = (draggingNode as any).width || 200;
        newX = line.position - width / 2 - offset;
      } else if (Math.abs(rect.right - line.position) < this.THRESHOLD) {
        // 右边对齐
        const width = (draggingNode as any).width || 200;
        newX = line.position - width - offset;
      }
    }

    console.log("[HelpLineManager] 计算吸附位置", {
      nodeId: draggingNode.id,
      originalPosition: draggingNode.position,
      newPosition: { x: newX, y: newY },
      helpLinesCount: helpLines.length,
    });

    return { x: newX, y: newY };
  }
}
