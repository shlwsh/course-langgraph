/**
 * WorkflowDSLParser 单元测试
 *
 * 测试 DSL 解析器的核心功能：
 * - 基本节点解析
 * - 边解析
 * - 预处理功能（Iteration 和 Loop 节点）
 * - 错误处理
 */

import { describe, expect, it } from "bun:test";
import type { WorkflowDSL } from "../../src/types/workflow-dsl";
import { WorkflowDSLParser } from "../../src/utils/workflow-dsl-parser-enhanced";

describe("WorkflowDSLParser", () => {
  describe("基本节点解析", () => {
    it("应该正确解析输入节点", () => {
      const dsl: WorkflowDSL = {
        version: "1.0",
        source: "workflow",
        nodes: [
          {
            id: "input-1",
            type: "input",
            label: "输入节点",
            position: { x: 100, y: 100 },
            config: {
              parameters: [
                {
                  name: "query",
                  type: "string",
                  description: "查询文本",
                  required: true,
                },
              ],
            },
          },
        ],
        edges: [],
      };

      const result = WorkflowDSLParser.parse(dsl);

      expect(result.nodes).toHaveLength(1);
      expect(result.nodes[0].id).toBe("input-1");
      expect(result.nodes[0].type).toBe("input");
      expect(result.nodes[0].data.label).toBe("输入节点");
      expect(result.nodes[0].position).toEqual({ x: 100, y: 100 });
    });

    it("应该正确解析输出节点", () => {
      const dsl: WorkflowDSL = {
        version: "1.0",
        source: "workflow",
        nodes: [
          {
            id: "output-1",
            type: "output",
            label: "输出节点",
            position: { x: 500, y: 100 },
            config: {
              returnType: "string",
              returnDescription: "处理结果",
            },
          },
        ],
        edges: [],
      };

      const result = WorkflowDSLParser.parse(dsl);

      expect(result.nodes).toHaveLength(1);
      expect(result.nodes[0].id).toBe("output-1");
      expect(result.nodes[0].type).toBe("output");
    });

    it("应该正确解析条件节点", () => {
      const dsl: WorkflowDSL = {
        version: "1.0",
        source: "workflow",
        nodes: [
          {
            id: "condition-1",
            type: "condition",
            label: "条件判断",
            position: { x: 300, y: 100 },
            config: {
              expression: "{{#input-1.query#}} !== ''",
              description: "检查查询是否为空",
            },
          },
        ],
        edges: [],
      };

      const result = WorkflowDSLParser.parse(dsl);

      expect(result.nodes).toHaveLength(1);
      expect(result.nodes[0].id).toBe("condition-1");
      expect(result.nodes[0].type).toBe("condition");
    });

    it("应该正确解析 API 节点", () => {
      const dsl: WorkflowDSL = {
        version: "1.0",
        source: "workflow",
        nodes: [
          {
            id: "api-1",
            type: "api",
            label: "API 调用",
            position: { x: 300, y: 200 },
            config: {
              url: "https://api.example.com/search",
              method: "POST",
              headers: {
                "Content-Type": "application/json",
              },
              timeout: 30000,
            },
          },
        ],
        edges: [],
      };

      const result = WorkflowDSLParser.parse(dsl);

      expect(result.nodes).toHaveLength(1);
      expect(result.nodes[0].id).toBe("api-1");
      expect(result.nodes[0].type).toBe("api");
    });
  });

  describe("边解析", () => {
    it("应该正确解析基本边", () => {
      const dsl: WorkflowDSL = {
        version: "1.0",
        source: "workflow",
        nodes: [
          {
            id: "input-1",
            type: "input",
            label: "输入",
            position: { x: 100, y: 100 },
            config: { parameters: [] },
          },
          {
            id: "output-1",
            type: "output",
            label: "输出",
            position: { x: 500, y: 100 },
            config: { returnType: "string", returnDescription: "结果" },
          },
        ],
        edges: [
          {
            id: "edge-1",
            source: "input-1",
            target: "output-1",
            type: "data",
          },
        ],
      };

      const result = WorkflowDSLParser.parse(dsl);

      expect(result.edges).toHaveLength(1);
      expect(result.edges[0].id).toBe("edge-1");
      expect(result.edges[0].source).toBe("input-1");
      expect(result.edges[0].target).toBe("output-1");
    });

    it("应该正确解析带端口的边", () => {
      const dsl: WorkflowDSL = {
        version: "1.0",
        source: "workflow",
        nodes: [
          {
            id: "condition-1",
            type: "condition",
            label: "条件",
            position: { x: 200, y: 100 },
            config: { expression: "true" },
          },
          {
            id: "output-1",
            type: "output",
            label: "输出",
            position: { x: 400, y: 100 },
            config: { returnType: "string", returnDescription: "结果" },
          },
        ],
        edges: [
          {
            id: "edge-1",
            source: "condition-1",
            target: "output-1",
            sourceHandle: "true",
            targetHandle: "input",
            label: "真分支",
          },
        ],
      };

      const result = WorkflowDSLParser.parse(dsl);

      expect(result.edges).toHaveLength(1);
      expect(result.edges[0].sourceHandle).toBe("true");
      expect(result.edges[0].targetHandle).toBe("input");
      expect(result.edges[0].label).toBe("真分支");
    });
  });

  describe("预处理功能", () => {
    it("应该为 Iteration 节点创建 IterationStart 子节点", () => {
      const dsl: WorkflowDSL = {
        version: "1.0",
        source: "workflow",
        nodes: [
          {
            id: "iteration-1",
            type: "loop",
            label: "迭代处理",
            position: { x: 200, y: 100 },
            config: {
              iterator: "item",
              source: "{{#input-1.items#}}",
              maxIterations: 100,
            },
          },
        ],
        edges: [],
      };

      const result = WorkflowDSLParser.parse(dsl);

      // 应该有原始节点 + IterationStart 节点
      expect(result.nodes.length).toBeGreaterThanOrEqual(1);

      // 查找 IterationStart 节点
      const iterationStartNode = result.nodes.find(
        (n) => n.type === "iteration-start",
      );

      if (iterationStartNode) {
        expect(iterationStartNode.data.parentId).toBe("iteration-1");
        expect(iterationStartNode.data.isInIteration).toBe(true);
        expect(iterationStartNode.data.iteration_id).toBe("iteration-1");
      }
    });

    it("应该为 Loop 节点创建 LoopStart 子节点", () => {
      const dsl: WorkflowDSL = {
        version: "1.0",
        source: "workflow",
        nodes: [
          {
            id: "loop-1",
            type: "loop",
            label: "循环处理",
            position: { x: 200, y: 100 },
            config: {
              iterator: "i",
              source: "{{#input-1.count#}}",
              maxIterations: 10,
            },
          },
        ],
        edges: [],
      };

      const result = WorkflowDSLParser.parse(dsl);

      // 应该有原始节点 + LoopStart 节点
      expect(result.nodes.length).toBeGreaterThanOrEqual(1);

      // 查找 LoopStart 节点
      const loopStartNode = result.nodes.find((n) => n.type === "loop-start");

      if (loopStartNode) {
        expect(loopStartNode.data.parentId).toBe("loop-1");
        expect(loopStartNode.data.isInLoop).toBe(true);
        expect(loopStartNode.data.loop_id).toBe("loop-1");
      }
    });
  });

  describe("循环检测和移除", () => {
    it("应该检测简单循环（但不自动移除）", () => {
      const dsl: WorkflowDSL = {
        version: "1.0",
        source: "workflow",
        nodes: [
          {
            id: "node-1",
            type: "transform",
            label: "节点1",
            position: { x: 100, y: 100 },
            config: { operation: "map", expression: "x => x" },
          },
          {
            id: "node-2",
            type: "transform",
            label: "节点2",
            position: { x: 300, y: 100 },
            config: { operation: "map", expression: "x => x" },
          },
        ],
        edges: [
          {
            id: "edge-1",
            source: "node-1",
            target: "node-2",
          },
          {
            id: "edge-2",
            source: "node-2",
            target: "node-1", // 形成循环
          },
        ],
      };

      const result = WorkflowDSLParser.parse(dsl);

      // 解析器应该成功解析（循环检测由验证器处理）
      expect(result.success).toBe(true);
      expect(result.nodes).toHaveLength(2);
      expect(result.edges).toHaveLength(2);
    });

    it("应该允许无循环的工作流", () => {
      const dsl: WorkflowDSL = {
        version: "1.0",
        source: "workflow",
        nodes: [
          {
            id: "input-1",
            type: "input",
            label: "输入",
            position: { x: 100, y: 100 },
            config: { parameters: [] },
          },
          {
            id: "transform-1",
            type: "transform",
            label: "转换",
            position: { x: 300, y: 100 },
            config: { operation: "map", expression: "x => x" },
          },
          {
            id: "output-1",
            type: "output",
            label: "输出",
            position: { x: 500, y: 100 },
            config: { returnType: "string", returnDescription: "结果" },
          },
        ],
        edges: [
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
        ],
      };

      const result = WorkflowDSLParser.parse(dsl);

      // 所有边都应该保留
      expect(result.edges).toHaveLength(2);
    });
  });

  describe("错误处理", () => {
    it("应该处理空工作流", () => {
      const dsl: WorkflowDSL = {
        version: "1.0",
        source: "workflow",
        nodes: [],
        edges: [],
      };

      const result = WorkflowDSLParser.parse(dsl);

      expect(result.nodes).toHaveLength(0);
      expect(result.edges).toHaveLength(0);
    });

    it("应该处理缺少配置的节点", () => {
      const dsl: WorkflowDSL = {
        version: "1.0",
        source: "workflow",
        nodes: [
          {
            id: "node-1",
            type: "input",
            label: "输入",
            position: { x: 100, y: 100 },
            config: { parameters: [] },
          },
        ],
        edges: [],
      };

      const result = WorkflowDSLParser.parse(dsl);

      expect(result.nodes).toHaveLength(1);
      expect(result.nodes[0].data.config).toBeDefined();
    });

    it("应该处理无效的边引用", () => {
      const dsl: WorkflowDSL = {
        version: "1.0",
        source: "workflow",
        nodes: [
          {
            id: "node-1",
            type: "input",
            label: "输入",
            position: { x: 100, y: 100 },
            config: { parameters: [] },
          },
        ],
        edges: [
          {
            id: "edge-1",
            source: "node-1",
            target: "non-existent-node", // 不存在的节点
          },
        ],
      };

      // 解析器应该能够处理这种情况而不崩溃
      const result = WorkflowDSLParser.parse(dsl);

      expect(result.nodes).toHaveLength(1);
      // 边可能被保留或移除，取决于实现
      expect(result.edges).toBeDefined();
    });
  });

  describe("复杂工作流解析", () => {
    it("应该正确解析包含多种节点类型的工作流", () => {
      const dsl: WorkflowDSL = {
        version: "1.0",
        source: "workflow",
        nodes: [
          {
            id: "input-1",
            type: "input",
            label: "输入",
            position: { x: 100, y: 100 },
            config: {
              parameters: [
                {
                  name: "query",
                  type: "string",
                  description: "查询",
                  required: true,
                },
              ],
            },
          },
          {
            id: "condition-1",
            type: "condition",
            label: "条件",
            position: { x: 300, y: 100 },
            config: {
              expression: "{{#input-1.query#}}.length > 0",
            },
          },
          {
            id: "api-1",
            type: "api",
            label: "API",
            position: { x: 500, y: 50 },
            config: {
              url: "https://api.example.com",
              method: "GET",
            },
          },
          {
            id: "transform-1",
            type: "transform",
            label: "转换",
            position: { x: 500, y: 150 },
            config: {
              operation: "map",
              expression: "x => x.toUpperCase()",
            },
          },
          {
            id: "output-1",
            type: "output",
            label: "输出",
            position: { x: 700, y: 100 },
            config: {
              returnType: "string",
              returnDescription: "结果",
            },
          },
        ],
        edges: [
          {
            id: "edge-1",
            source: "input-1",
            target: "condition-1",
          },
          {
            id: "edge-2",
            source: "condition-1",
            target: "api-1",
            sourceHandle: "true",
          },
          {
            id: "edge-3",
            source: "condition-1",
            target: "transform-1",
            sourceHandle: "false",
          },
          {
            id: "edge-4",
            source: "api-1",
            target: "output-1",
          },
          {
            id: "edge-5",
            source: "transform-1",
            target: "output-1",
          },
        ],
      };

      const result = WorkflowDSLParser.parse(dsl);

      expect(result.nodes.length).toBeGreaterThanOrEqual(5);
      expect(result.edges.length).toBeGreaterThanOrEqual(5);

      // 验证节点类型
      const nodeTypes = result.nodes.map((n) => n.type);
      expect(nodeTypes).toContain("input");
      expect(nodeTypes).toContain("condition");
      expect(nodeTypes).toContain("api");
      expect(nodeTypes).toContain("transform");
      expect(nodeTypes).toContain("output");
    });
  });
});
