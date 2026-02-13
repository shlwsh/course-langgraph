/**
 * ConnectionValidator 单元测试
 *
 * 测试连接验证器的核心功能：
 * - 类型兼容性检查
 * - 循环依赖检测
 * - 特殊节点规则（输入/输出节点）
 * - 自连接检测
 */

import { describe, expect, it } from "bun:test";
import type { WorkflowEdge, WorkflowNode } from "../../src/types/workflow";
import { ConnectionValidator } from "../../src/utils/connection-validator-enhanced";

describe("ConnectionValidator", () => {
  describe("特殊节点规则", () => {
    it("应该阻止输出节点有出边", () => {
      const sourceNode: WorkflowNode = {
        id: "output-1",
        type: "output",
        position: { x: 100, y: 100 },
        data: {
          label: "输出节点",
          config: {},
        },
      };

      const targetNode: WorkflowNode = {
        id: "transform-1",
        type: "transform",
        position: { x: 300, y: 100 },
        data: {
          label: "转换节点",
          config: {},
        },
      };

      const result = ConnectionValidator.validate(sourceNode, targetNode);

      expect(result.valid).toBe(false);
      expect(result.errors.length).toBeGreaterThan(0);
      expect(result.errors[0].code).toBe("OUTPUT_NO_OUTGOING");
    });

    it("应该阻止输入节点有入边", () => {
      const sourceNode: WorkflowNode = {
        id: "transform-1",
        type: "transform",
        position: { x: 100, y: 100 },
        data: {
          label: "转换节点",
          config: {},
        },
      };

      const targetNode: WorkflowNode = {
        id: "input-1",
        type: "input",
        position: { x: 300, y: 100 },
        data: {
          label: "输入节点",
          config: {},
        },
      };

      const result = ConnectionValidator.validate(sourceNode, targetNode);

      expect(result.valid).toBe(false);
      expect(result.errors.length).toBeGreaterThan(0);
      expect(result.errors[0].code).toBe("INPUT_NO_INCOMING");
    });

    it("应该允许输入节点到输出节点的连接", () => {
      const sourceNode: WorkflowNode = {
        id: "input-1",
        type: "input",
        position: { x: 100, y: 100 },
        data: {
          label: "输入节点",
          config: {},
        },
      };

      const targetNode: WorkflowNode = {
        id: "output-1",
        type: "output",
        position: { x: 300, y: 100 },
        data: {
          label: "输出节点",
          config: {},
        },
      };

      const result = ConnectionValidator.validate(sourceNode, targetNode);

      expect(result.valid).toBe(true);
      expect(result.errors).toHaveLength(0);
    });

    it("应该识别 end 节点为输出节点", () => {
      const sourceNode: WorkflowNode = {
        id: "end-1",
        type: "end",
        position: { x: 100, y: 100 },
        data: {
          label: "结束节点",
          config: {},
        },
      };

      const targetNode: WorkflowNode = {
        id: "transform-1",
        type: "transform",
        position: { x: 300, y: 100 },
        data: {
          label: "转换节点",
          config: {},
        },
      };

      const result = ConnectionValidator.validate(sourceNode, targetNode);

      expect(result.valid).toBe(false);
      expect(result.errors[0].code).toBe("OUTPUT_NO_OUTGOING");
    });

    it("应该识别 start 节点为输入节点", () => {
      const sourceNode: WorkflowNode = {
        id: "transform-1",
        type: "transform",
        position: { x: 100, y: 100 },
        data: {
          label: "转换节点",
          config: {},
        },
      };

      const targetNode: WorkflowNode = {
        id: "start-1",
        type: "start",
        position: { x: 300, y: 100 },
        data: {
          label: "开始节点",
          config: {},
        },
      };

      const result = ConnectionValidator.validate(sourceNode, targetNode);

      expect(result.valid).toBe(false);
      expect(result.errors[0].code).toBe("INPUT_NO_INCOMING");
    });
  });

  describe("类型兼容性", () => {
    it("应该允许相同类型的连接", () => {
      const sourceNode: WorkflowNode = {
        id: "node-1",
        type: "transform",
        position: { x: 100, y: 100 },
        data: {
          label: "节点1",
          config: {},
          outputs: [
            { id: "out", name: "输出", type: "string", required: true },
          ],
        },
      };

      const targetNode: WorkflowNode = {
        id: "node-2",
        type: "transform",
        position: { x: 300, y: 100 },
        data: {
          label: "节点2",
          config: {},
          inputs: [{ id: "in", name: "输入", type: "string", required: true }],
        },
      };

      const result = ConnectionValidator.validate(
        sourceNode,
        targetNode,
        "out",
        "in",
      );

      expect(result.valid).toBe(true);
    });

    it("应该允许 any 类型连接到任何类型", () => {
      const sourceNode: WorkflowNode = {
        id: "node-1",
        type: "transform",
        position: { x: 100, y: 100 },
        data: {
          label: "节点1",
          config: {},
          outputs: [{ id: "out", name: "输出", type: "any", required: true }],
        },
      };

      const targetNode: WorkflowNode = {
        id: "node-2",
        type: "transform",
        position: { x: 300, y: 100 },
        data: {
          label: "节点2",
          config: {},
          inputs: [{ id: "in", name: "输入", type: "string", required: true }],
        },
      };

      const result = ConnectionValidator.validate(
        sourceNode,
        targetNode,
        "out",
        "in",
      );

      expect(result.valid).toBe(true);
    });

    it("应该允许任何类型连接到 any 类型", () => {
      const sourceNode: WorkflowNode = {
        id: "node-1",
        type: "transform",
        position: { x: 100, y: 100 },
        data: {
          label: "节点1",
          config: {},
          outputs: [
            { id: "out", name: "输出", type: "number", required: true },
          ],
        },
      };

      const targetNode: WorkflowNode = {
        id: "node-2",
        type: "transform",
        position: { x: 300, y: 100 },
        data: {
          label: "节点2",
          config: {},
          inputs: [{ id: "in", name: "输入", type: "any", required: true }],
        },
      };

      const result = ConnectionValidator.validate(
        sourceNode,
        targetNode,
        "out",
        "in",
      );

      expect(result.valid).toBe(true);
    });

    it("应该允许 number 到 string 的转换", () => {
      const sourceNode: WorkflowNode = {
        id: "node-1",
        type: "transform",
        position: { x: 100, y: 100 },
        data: {
          label: "节点1",
          config: {},
          outputs: [
            { id: "out", name: "输出", type: "number", required: true },
          ],
        },
      };

      const targetNode: WorkflowNode = {
        id: "node-2",
        type: "transform",
        position: { x: 300, y: 100 },
        data: {
          label: "节点2",
          config: {},
          inputs: [{ id: "in", name: "输入", type: "string", required: true }],
        },
      };

      const result = ConnectionValidator.validate(
        sourceNode,
        targetNode,
        "out",
        "in",
      );

      expect(result.valid).toBe(true);
    });

    it("应该允许 integer 到 number 的转换", () => {
      const sourceNode: WorkflowNode = {
        id: "node-1",
        type: "transform",
        position: { x: 100, y: 100 },
        data: {
          label: "节点1",
          config: {},
          outputs: [
            { id: "out", name: "输出", type: "integer", required: true },
          ],
        },
      };

      const targetNode: WorkflowNode = {
        id: "node-2",
        type: "transform",
        position: { x: 300, y: 100 },
        data: {
          label: "节点2",
          config: {},
          inputs: [{ id: "in", name: "输入", type: "number", required: true }],
        },
      };

      const result = ConnectionValidator.validate(
        sourceNode,
        targetNode,
        "out",
        "in",
      );

      expect(result.valid).toBe(true);
    });

    it("应该阻止不兼容类型的连接", () => {
      const sourceNode: WorkflowNode = {
        id: "node-1",
        type: "transform",
        position: { x: 100, y: 100 },
        data: {
          label: "节点1",
          config: {},
          outputs: [
            { id: "out", name: "输出", type: "string", required: true },
          ],
        },
      };

      const targetNode: WorkflowNode = {
        id: "node-2",
        type: "transform",
        position: { x: 300, y: 100 },
        data: {
          label: "节点2",
          config: {},
          inputs: [{ id: "in", name: "输入", type: "number", required: true }],
        },
      };

      const result = ConnectionValidator.validate(
        sourceNode,
        targetNode,
        "out",
        "in",
      );

      expect(result.valid).toBe(false);
      expect(result.errors[0].code).toBe("TYPE_MISMATCH");
    });

    it("应该允许数组类型的兼容连接", () => {
      const sourceNode: WorkflowNode = {
        id: "node-1",
        type: "transform",
        position: { x: 100, y: 100 },
        data: {
          label: "节点1",
          config: {},
          outputs: [
            { id: "out", name: "输出", type: "array[string]", required: true },
          ],
        },
      };

      const targetNode: WorkflowNode = {
        id: "node-2",
        type: "transform",
        position: { x: 300, y: 100 },
        data: {
          label: "节点2",
          config: {},
          inputs: [{ id: "in", name: "输入", type: "array", required: true }],
        },
      };

      const result = ConnectionValidator.validate(
        sourceNode,
        targetNode,
        "out",
        "in",
      );

      expect(result.valid).toBe(true);
    });
  });

  describe("循环依赖检测", () => {
    it("应该检测简单的循环依赖", () => {
      const node1: WorkflowNode = {
        id: "node-1",
        type: "transform",
        position: { x: 100, y: 100 },
        data: { label: "节点1", config: {} },
      };

      const node2: WorkflowNode = {
        id: "node-2",
        type: "transform",
        position: { x: 300, y: 100 },
        data: { label: "节点2", config: {} },
      };

      const existingEdges: WorkflowEdge[] = [
        {
          id: "edge-1",
          source: "node-1",
          target: "node-2",
        },
      ];

      const allNodes = [node1, node2];

      // 尝试创建反向连接，会形成循环
      const result = ConnectionValidator.validate(
        node2,
        node1,
        undefined,
        undefined,
        existingEdges,
        allNodes,
      );

      expect(result.valid).toBe(false);
      expect(result.errors.some((e) => e.code === "CIRCULAR_DEPENDENCY")).toBe(
        true,
      );
    });

    it("应该检测复杂的循环依赖", () => {
      const node1: WorkflowNode = {
        id: "node-1",
        type: "transform",
        position: { x: 100, y: 100 },
        data: { label: "节点1", config: {} },
      };

      const node2: WorkflowNode = {
        id: "node-2",
        type: "transform",
        position: { x: 300, y: 100 },
        data: { label: "节点2", config: {} },
      };

      const node3: WorkflowNode = {
        id: "node-3",
        type: "transform",
        position: { x: 500, y: 100 },
        data: { label: "节点3", config: {} },
      };

      const existingEdges: WorkflowEdge[] = [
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
      ];

      const allNodes = [node1, node2, node3];

      // 尝试从 node-3 连接到 node-1，会形成循环
      const result = ConnectionValidator.validate(
        node3,
        node1,
        undefined,
        undefined,
        existingEdges,
        allNodes,
      );

      expect(result.valid).toBe(false);
      expect(result.errors.some((e) => e.code === "CIRCULAR_DEPENDENCY")).toBe(
        true,
      );
    });

    it("应该允许不形成循环的连接", () => {
      const node1: WorkflowNode = {
        id: "node-1",
        type: "input",
        position: { x: 100, y: 100 },
        data: { label: "节点1", config: {} },
      };

      const node2: WorkflowNode = {
        id: "node-2",
        type: "transform",
        position: { x: 300, y: 100 },
        data: { label: "节点2", config: {} },
      };

      const node3: WorkflowNode = {
        id: "node-3",
        type: "output",
        position: { x: 500, y: 100 },
        data: { label: "节点3", config: {} },
      };

      const existingEdges: WorkflowEdge[] = [
        {
          id: "edge-1",
          source: "node-1",
          target: "node-2",
        },
      ];

      const allNodes = [node1, node2, node3];

      // 从 node-2 连接到 node-3，不会形成循环
      const result = ConnectionValidator.validate(
        node2,
        node3,
        undefined,
        undefined,
        existingEdges,
        allNodes,
      );

      expect(result.valid).toBe(true);
    });
  });

  describe("自连接检测", () => {
    it("应该阻止节点连接到自己", () => {
      const node: WorkflowNode = {
        id: "node-1",
        type: "transform",
        position: { x: 100, y: 100 },
        data: {
          label: "节点1",
          config: {},
        },
      };

      const result = ConnectionValidator.validate(node, node);

      expect(result.valid).toBe(false);
      expect(result.errors.some((e) => e.code === "SELF_CONNECTION")).toBe(
        true,
      );
    });
  });

  describe("批量验证", () => {
    it("应该验证所有连接", () => {
      const nodes: WorkflowNode[] = [
        {
          id: "input-1",
          type: "input",
          position: { x: 100, y: 100 },
          data: { label: "输入", config: {} },
        },
        {
          id: "transform-1",
          type: "transform",
          position: { x: 300, y: 100 },
          data: { label: "转换", config: {} },
        },
        {
          id: "output-1",
          type: "output",
          position: { x: 500, y: 100 },
          data: { label: "输出", config: {} },
        },
      ];

      const edges: WorkflowEdge[] = [
        {
          id: "edge-1",
          source: "input-1",
          target: "transform-1",
        },
        {
          id: "edge-2",
          source: "transform-1",
          target: "output-1",
        },
      ];

      const result = ConnectionValidator.validateAll(nodes, edges);

      expect(result.valid).toBe(true);
      expect(result.errors).toHaveLength(0);
    });

    it("应该检测批量验证中的错误", () => {
      const nodes: WorkflowNode[] = [
        {
          id: "output-1",
          type: "output",
          position: { x: 100, y: 100 },
          data: { label: "输出", config: {} },
        },
        {
          id: "transform-1",
          type: "transform",
          position: { x: 300, y: 100 },
          data: { label: "转换", config: {} },
        },
      ];

      const edges: WorkflowEdge[] = [
        {
          id: "edge-1",
          source: "output-1",
          target: "transform-1", // 输出节点不能有出边
        },
      ];

      const result = ConnectionValidator.validateAll(nodes, edges);

      expect(result.valid).toBe(false);
      expect(result.errors.length).toBeGreaterThan(0);
    });

    it("应该检测不存在的节点引用", () => {
      const nodes: WorkflowNode[] = [
        {
          id: "node-1",
          type: "transform",
          position: { x: 100, y: 100 },
          data: { label: "节点1", config: {} },
        },
      ];

      const edges: WorkflowEdge[] = [
        {
          id: "edge-1",
          source: "node-1",
          target: "non-existent-node",
        },
      ];

      const result = ConnectionValidator.validateAll(nodes, edges);

      expect(result.valid).toBe(false);
      expect(result.errors.some((e) => e.code === "INVALID_TARGET")).toBe(true);
    });
  });
});
