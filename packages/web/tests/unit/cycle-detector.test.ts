/**
 * CycleDetector 单元测试
 *
 * 测试循环检测器的核心功能：
 * - 简单循环检测
 * - 复杂循环检测
 * - 无循环情况
 * - 循环边获取和移除
 */

import { describe, expect, it } from "bun:test";
import type { WorkflowEdge, WorkflowNode } from "../../src/types/workflow";
import { CycleDetector } from "../../src/utils/cycle-detector";

describe("CycleDetector", () => {
  describe("简单循环检测", () => {
    it("应该检测到两个节点之间的简单循环", () => {
      const nodes: WorkflowNode[] = [
        {
          id: "node-1",
          type: "transform",
          position: { x: 100, y: 100 },
          data: {
            label: "节点1",
            config: {},
          },
        },
        {
          id: "node-2",
          type: "transform",
          position: { x: 300, y: 100 },
          data: {
            label: "节点2",
            config: {},
          },
        },
      ];

      const edges: WorkflowEdge[] = [
        {
          id: "edge-1",
          source: "node-1",
          target: "node-2",
        },
        {
          id: "edge-2",
          source: "node-2",
          target: "node-1",
        },
      ];

      const cycles = CycleDetector.detect(nodes, edges);

      expect(cycles.length).toBeGreaterThan(0);
      expect(cycles[0]).toContain("node-1");
      expect(cycles[0]).toContain("node-2");
    });

    it("应该检测到自循环", () => {
      const nodes: WorkflowNode[] = [
        {
          id: "node-1",
          type: "transform",
          position: { x: 100, y: 100 },
          data: {
            label: "节点1",
            config: {},
          },
        },
      ];

      const edges: WorkflowEdge[] = [
        {
          id: "edge-1",
          source: "node-1",
          target: "node-1",
        },
      ];

      const cycles = CycleDetector.detect(nodes, edges);

      expect(cycles.length).toBeGreaterThan(0);
      expect(cycles[0]).toContain("node-1");
    });

    it("应该检测到三个节点的循环", () => {
      const nodes: WorkflowNode[] = [
        {
          id: "node-1",
          type: "transform",
          position: { x: 100, y: 100 },
          data: { label: "节点1", config: {} },
        },
        {
          id: "node-2",
          type: "transform",
          position: { x: 300, y: 100 },
          data: { label: "节点2", config: {} },
        },
        {
          id: "node-3",
          type: "transform",
          position: { x: 500, y: 100 },
          data: { label: "节点3", config: {} },
        },
      ];

      const edges: WorkflowEdge[] = [
        {
          id: "edge-1",
          source: "node-1",
          target: "node-2",
        },
        {
          id: "edge-2",
          source: "node-2",
          target: "node-3",
        },
        {
          id: "edge-3",
          source: "node-3",
          target: "node-1",
        },
      ];

      const cycles = CycleDetector.detect(nodes, edges);

      expect(cycles.length).toBeGreaterThan(0);
      expect(cycles[0]).toContain("node-1");
      expect(cycles[0]).toContain("node-2");
      expect(cycles[0]).toContain("node-3");
    });
  });

  describe("复杂循环检测", () => {
    it("应该检测到多个独立的循环", () => {
      const nodes: WorkflowNode[] = [
        {
          id: "node-1",
          type: "transform",
          position: { x: 100, y: 100 },
          data: { label: "节点1", config: {} },
        },
        {
          id: "node-2",
          type: "transform",
          position: { x: 300, y: 100 },
          data: { label: "节点2", config: {} },
        },
        {
          id: "node-3",
          type: "transform",
          position: { x: 100, y: 300 },
          data: { label: "节点3", config: {} },
        },
        {
          id: "node-4",
          type: "transform",
          position: { x: 300, y: 300 },
          data: { label: "节点4", config: {} },
        },
      ];

      const edges: WorkflowEdge[] = [
        // 第一个循环: node-1 <-> node-2
        {
          id: "edge-1",
          source: "node-1",
          target: "node-2",
        },
        {
          id: "edge-2",
          source: "node-2",
          target: "node-1",
        },
        // 第二个循环: node-3 <-> node-4
        {
          id: "edge-3",
          source: "node-3",
          target: "node-4",
        },
        {
          id: "edge-4",
          source: "node-4",
          target: "node-3",
        },
      ];

      const cycles = CycleDetector.detect(nodes, edges);

      expect(cycles.length).toBeGreaterThanOrEqual(2);
    });

    it("应该检测到嵌套循环", () => {
      const nodes: WorkflowNode[] = [
        {
          id: "node-1",
          type: "transform",
          position: { x: 100, y: 100 },
          data: { label: "节点1", config: {} },
        },
        {
          id: "node-2",
          type: "transform",
          position: { x: 300, y: 100 },
          data: { label: "节点2", config: {} },
        },
        {
          id: "node-3",
          type: "transform",
          position: { x: 500, y: 100 },
          data: { label: "节点3", config: {} },
        },
        {
          id: "node-4",
          type: "transform",
          position: { x: 700, y: 100 },
          data: { label: "节点4", config: {} },
        },
      ];

      const edges: WorkflowEdge[] = [
        {
          id: "edge-1",
          source: "node-1",
          target: "node-2",
        },
        {
          id: "edge-2",
          source: "node-2",
          target: "node-3",
        },
        {
          id: "edge-3",
          source: "node-3",
          target: "node-4",
        },
        {
          id: "edge-4",
          source: "node-4",
          target: "node-2", // 形成大循环
        },
        {
          id: "edge-5",
          source: "node-3",
          target: "node-2", // 形成小循环
        },
      ];

      const cycles = CycleDetector.detect(nodes, edges);

      expect(cycles.length).toBeGreaterThan(0);
    });

    it("应该检测到带分支的循环", () => {
      const nodes: WorkflowNode[] = [
        {
          id: "node-1",
          type: "condition",
          position: { x: 100, y: 100 },
          data: { label: "条件节点", config: {} },
        },
        {
          id: "node-2",
          type: "transform",
          position: { x: 300, y: 50 },
          data: { label: "分支1", config: {} },
        },
        {
          id: "node-3",
          type: "transform",
          position: { x: 300, y: 150 },
          data: { label: "分支2", config: {} },
        },
        {
          id: "node-4",
          type: "transform",
          position: { x: 500, y: 100 },
          data: { label: "汇合节点", config: {} },
        },
      ];

      const edges: WorkflowEdge[] = [
        {
          id: "edge-1",
          source: "node-1",
          target: "node-2",
        },
        {
          id: "edge-2",
          source: "node-1",
          target: "node-3",
        },
        {
          id: "edge-3",
          source: "node-2",
          target: "node-4",
        },
        {
          id: "edge-4",
          source: "node-3",
          target: "node-4",
        },
        {
          id: "edge-5",
          source: "node-4",
          target: "node-1", // 形成循环
        },
      ];

      const cycles = CycleDetector.detect(nodes, edges);

      expect(cycles.length).toBeGreaterThan(0);
      expect(cycles[0]).toContain("node-1");
      expect(cycles[0]).toContain("node-4");
    });
  });

  describe("无循环情况", () => {
    it("应该正确识别线性工作流（无循环）", () => {
      const nodes: WorkflowNode[] = [
        {
          id: "input",
          type: "input",
          position: { x: 100, y: 100 },
          data: { label: "输入", config: {} },
        },
        {
          id: "transform",
          type: "transform",
          position: { x: 300, y: 100 },
          data: { label: "转换", config: {} },
        },
        {
          id: "output",
          type: "output",
          position: { x: 500, y: 100 },
          data: { label: "输出", config: {} },
        },
      ];

      const edges: WorkflowEdge[] = [
        {
          id: "edge-1",
          source: "input",
          target: "transform",
        },
        {
          id: "edge-2",
          source: "transform",
          target: "output",
        },
      ];

      const cycles = CycleDetector.detect(nodes, edges);

      expect(cycles).toHaveLength(0);
    });

    it("应该正确识别树形工作流（无循环）", () => {
      const nodes: WorkflowNode[] = [
        {
          id: "root",
          type: "input",
          position: { x: 300, y: 100 },
          data: { label: "根节点", config: {} },
        },
        {
          id: "branch-1",
          type: "transform",
          position: { x: 200, y: 200 },
          data: { label: "分支1", config: {} },
        },
        {
          id: "branch-2",
          type: "transform",
          position: { x: 400, y: 200 },
          data: { label: "分支2", config: {} },
        },
        {
          id: "leaf-1",
          type: "output",
          position: { x: 100, y: 300 },
          data: { label: "叶子1", config: {} },
        },
        {
          id: "leaf-2",
          type: "output",
          position: { x: 300, y: 300 },
          data: { label: "叶子2", config: {} },
        },
        {
          id: "leaf-3",
          type: "output",
          position: { x: 500, y: 300 },
          data: { label: "叶子3", config: {} },
        },
      ];

      const edges: WorkflowEdge[] = [
        {
          id: "edge-1",
          source: "root",
          target: "branch-1",
        },
        {
          id: "edge-2",
          source: "root",
          target: "branch-2",
        },
        {
          id: "edge-3",
          source: "branch-1",
          target: "leaf-1",
        },
        {
          id: "edge-4",
          source: "branch-1",
          target: "leaf-2",
        },
        {
          id: "edge-5",
          source: "branch-2",
          target: "leaf-3",
        },
      ];

      const cycles = CycleDetector.detect(nodes, edges);

      expect(cycles).toHaveLength(0);
    });

    it("应该正确识别 DAG（有向无环图）", () => {
      const nodes: WorkflowNode[] = [
        {
          id: "node-1",
          type: "input",
          position: { x: 100, y: 100 },
          data: { label: "节点1", config: {} },
        },
        {
          id: "node-2",
          type: "transform",
          position: { x: 300, y: 50 },
          data: { label: "节点2", config: {} },
        },
        {
          id: "node-3",
          type: "transform",
          position: { x: 300, y: 150 },
          data: { label: "节点3", config: {} },
        },
        {
          id: "node-4",
          type: "output",
          position: { x: 500, y: 100 },
          data: { label: "节点4", config: {} },
        },
      ];

      const edges: WorkflowEdge[] = [
        {
          id: "edge-1",
          source: "node-1",
          target: "node-2",
        },
        {
          id: "edge-2",
          source: "node-1",
          target: "node-3",
        },
        {
          id: "edge-3",
          source: "node-2",
          target: "node-4",
        },
        {
          id: "edge-4",
          source: "node-3",
          target: "node-4",
        },
      ];

      const cycles = CycleDetector.detect(nodes, edges);

      expect(cycles).toHaveLength(0);
    });

    it("应该正确处理空工作流", () => {
      const nodes: WorkflowNode[] = [];
      const edges: WorkflowEdge[] = [];

      const cycles = CycleDetector.detect(nodes, edges);

      expect(cycles).toHaveLength(0);
    });

    it("应该正确处理只有节点没有边的工作流", () => {
      const nodes: WorkflowNode[] = [
        {
          id: "node-1",
          type: "input",
          position: { x: 100, y: 100 },
          data: { label: "节点1", config: {} },
        },
        {
          id: "node-2",
          type: "output",
          position: { x: 300, y: 100 },
          data: { label: "节点2", config: {} },
        },
      ];

      const edges: WorkflowEdge[] = [];

      const cycles = CycleDetector.detect(nodes, edges);

      expect(cycles).toHaveLength(0);
    });
  });

  describe("循环边获取和移除", () => {
    it("应该正确获取形成循环的边", () => {
      const nodes: WorkflowNode[] = [
        {
          id: "node-1",
          type: "transform",
          position: { x: 100, y: 100 },
          data: { label: "节点1", config: {} },
        },
        {
          id: "node-2",
          type: "transform",
          position: { x: 300, y: 100 },
          data: { label: "节点2", config: {} },
        },
        {
          id: "node-3",
          type: "transform",
          position: { x: 500, y: 100 },
          data: { label: "节点3", config: {} },
        },
      ];

      const edges: WorkflowEdge[] = [
        {
          id: "edge-1",
          source: "node-1",
          target: "node-2",
        },
        {
          id: "edge-2",
          source: "node-2",
          target: "node-3",
        },
        {
          id: "edge-3",
          source: "node-3",
          target: "node-1", // 形成循环
        },
      ];

      const cycleEdges = CycleDetector.getCycleEdges(nodes, edges);

      expect(cycleEdges.length).toBeGreaterThan(0);
      expect(cycleEdges.length).toBeLessThanOrEqual(3);
    });

    it("应该正确移除循环边", () => {
      const nodes: WorkflowNode[] = [
        {
          id: "node-1",
          type: "transform",
          position: { x: 100, y: 100 },
          data: { label: "节点1", config: {} },
        },
        {
          id: "node-2",
          type: "transform",
          position: { x: 300, y: 100 },
          data: { label: "节点2", config: {} },
        },
      ];

      const edges: WorkflowEdge[] = [
        {
          id: "edge-1",
          source: "node-1",
          target: "node-2",
        },
        {
          id: "edge-2",
          source: "node-2",
          target: "node-1",
        },
      ];

      const cleanEdges = CycleDetector.removeCycleEdges(nodes, edges);

      expect(cleanEdges.length).toBeLessThan(edges.length);

      // 验证移除后没有循环
      const cycles = CycleDetector.detect(nodes, cleanEdges);
      expect(cycles).toHaveLength(0);
    });

    it("应该保留非循环边", () => {
      const nodes: WorkflowNode[] = [
        {
          id: "node-1",
          type: "input",
          position: { x: 100, y: 100 },
          data: { label: "节点1", config: {} },
        },
        {
          id: "node-2",
          type: "transform",
          position: { x: 300, y: 100 },
          data: { label: "节点2", config: {} },
        },
        {
          id: "node-3",
          type: "transform",
          position: { x: 500, y: 100 },
          data: { label: "节点3", config: {} },
        },
        {
          id: "node-4",
          type: "output",
          position: { x: 700, y: 100 },
          data: { label: "节点4", config: {} },
        },
      ];

      const edges: WorkflowEdge[] = [
        {
          id: "edge-1",
          source: "node-1",
          target: "node-2",
        },
        {
          id: "edge-2",
          source: "node-2",
          target: "node-3",
        },
        {
          id: "edge-3",
          source: "node-3",
          target: "node-2", // 形成循环
        },
        {
          id: "edge-4",
          source: "node-3",
          target: "node-4",
        },
      ];

      const cleanEdges = CycleDetector.removeCycleEdges(nodes, edges);

      // 应该保留非循环边
      expect(cleanEdges.some((e) => e.id === "edge-1")).toBe(true);
      expect(cleanEdges.some((e) => e.id === "edge-4")).toBe(true);

      // 验证移除后没有循环
      const cycles = CycleDetector.detect(nodes, cleanEdges);
      expect(cycles).toHaveLength(0);
    });

    it("对于无循环的工作流，不应该移除任何边", () => {
      const nodes: WorkflowNode[] = [
        {
          id: "input",
          type: "input",
          position: { x: 100, y: 100 },
          data: { label: "输入", config: {} },
        },
        {
          id: "output",
          type: "output",
          position: { x: 300, y: 100 },
          data: { label: "输出", config: {} },
        },
      ];

      const edges: WorkflowEdge[] = [
        {
          id: "edge-1",
          source: "input",
          target: "output",
        },
      ];

      const cleanEdges = CycleDetector.removeCycleEdges(nodes, edges);

      expect(cleanEdges).toHaveLength(edges.length);
      expect(cleanEdges).toEqual(edges);
    });
  });
});
