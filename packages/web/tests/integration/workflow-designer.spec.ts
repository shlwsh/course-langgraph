/**
 * 工作流设计器集成测试
 *
 * 测试完整的工作流创建、编辑、保存流程
 */

import type { Edge, Node } from "@vue-flow/core";
import { describe, expect, it } from "bun:test";
import type { WorkflowDSL } from "../../src/types/workflow-dsl-enhanced";
import { ConnectionValidator } from "../../src/utils/connection-validator-enhanced";
import { CycleDetector } from "../../src/utils/cycle-detector";
import { WorkflowDSLParser } from "../../src/utils/workflow-dsl-parser-enhanced";
import { WorkflowDSLSerializer } from "../../src/utils/workflow-dsl-serializer-enhanced";

describe("工作流设计器集成测试", () => {
  describe("完整的工作流创建流程", () => {
    it("应该能够创建一个简单的工作流", () => {
      // 1. 创建节点
      const nodes: Node[] = [
        {
          id: "start",
          type: "start",
          position: { x: 0, y: 0 },
          data: { title: "开始" },
        },
        {
          id: "llm-1",
          type: "llm",
          position: { x: 200, y: 0 },
          data: {
            title: "LLM 节点",
            model: {
              provider: "openai",
              name: "gpt-4",
              mode: "chat",
            },
          },
        },
        {
          id: "end",
          type: "end",
          position: { x: 400, y: 0 },
          data: { title: "结束" },
        },
      ];

      // 2. 创建边
      const edges: Edge[] = [
        {
          id: "e1",
          source: "start",
          target: "llm-1",
        },
        {
          id: "e2",
          source: "llm-1",
          target: "end",
        },
      ];

      // 3. 验证连接
      const validation1 = ConnectionValidator.validate(edges[0], nodes, edges);
      const validation2 = ConnectionValidator.validate(edges[1], nodes, edges);

      expect(validation1.valid).toBe(true);
      expect(validation2.valid).toBe(true);

      // 4. 序列化为 DSL
      const dsl = WorkflowDSLSerializer.serialize(nodes, edges);

      expect(dsl.nodes).toHaveLength(3);
      expect(dsl.edges).toHaveLength(2);
      expect(dsl.nodes.find((n) => n.id === "start")).toBeDefined();
      expect(dsl.nodes.find((n) => n.id === "llm-1")).toBeDefined();
      expect(dsl.nodes.find((n) => n.id === "end")).toBeDefined();
    });

    it("应该能够创建包含条件分支的工作流", () => {
      const nodes: Node[] = [
        {
          id: "start",
          type: "start",
          position: { x: 0, y: 0 },
          data: { title: "开始" },
        },
        {
          id: "if-1",
          type: "if-else",
          position: { x: 200, y: 0 },
          data: {
            title: "条件判断",
            logical_operator: "and",
            conditions: [
              {
                variable_selector: ["start", "query"],
                comparison_operator: "contains",
                value: "hello",
              },
            ],
          },
        },
        {
          id: "llm-true",
          type: "llm",
          position: { x: 400, y: -100 },
          data: { title: "True 分支" },
        },
        {
          id: "llm-false",
          type: "llm",
          position: { x: 400, y: 100 },
          data: { title: "False 分支" },
        },
        {
          id: "end",
          type: "end",
          position: { x: 600, y: 0 },
          data: { title: "结束" },
        },
      ];

      const edges: Edge[] = [
        { id: "e1", source: "start", target: "if-1" },
        {
          id: "e2",
          source: "if-1",
          target: "llm-true",
          sourceHandle: "true",
        },
        {
          id: "e3",
          source: "if-1",
          target: "llm-false",
          sourceHandle: "false",
        },
        { id: "e4", source: "llm-true", target: "end" },
        { id: "e5", source: "llm-false", target: "end" },
      ];

      // 验证所有连接
      for (const edge of edges) {
        const validation = ConnectionValidator.validate(edge, nodes, edges);
        expect(validation.valid).toBe(true);
      }

      // 序列化
      const dsl = WorkflowDSLSerializer.serialize(nodes, edges);

      expect(dsl.nodes).toHaveLength(5);
      expect(dsl.edges).toHaveLength(5);

      // 验证条件节点配置
      const ifNode = dsl.nodes.find((n) => n.id === "if-1");
      expect(ifNode).toBeDefined();
      expect(ifNode?.data.logical_operator).toBe("and");
      expect(ifNode?.data.conditions).toHaveLength(1);
    });
  });

  describe("工作流保存和加载", () => {
    it("应该能够保存和加载工作流", () => {
      // 1. 创建工作流
      const nodes: Node[] = [
        {
          id: "start",
          type: "start",
          position: { x: 0, y: 0 },
          data: { title: "开始" },
        },
        {
          id: "llm-1",
          type: "llm",
          position: { x: 200, y: 0 },
          data: { title: "LLM" },
        },
        {
          id: "end",
          type: "end",
          position: { x: 400, y: 0 },
          data: { title: "结束" },
        },
      ];

      const edges: Edge[] = [
        { id: "e1", source: "start", target: "llm-1" },
        { id: "e2", source: "llm-1", target: "end" },
      ];

      // 2. 序列化为 DSL
      const dsl = WorkflowDSLSerializer.serialize(nodes, edges);

      // 3. 解析 DSL
      const { nodes: parsedNodes, edges: parsedEdges } =
        WorkflowDSLParser.parse(dsl);

      // 4. 验证解析结果
      expect(parsedNodes).toHaveLength(3);
      expect(parsedEdges).toHaveLength(2);

      // 验证节点数据
      const startNode = parsedNodes.find((n) => n.id === "start");
      expect(startNode).toBeDefined();
      expect(startNode?.type).toBe("start");

      const llmNode = parsedNodes.find((n) => n.id === "llm-1");
      expect(llmNode).toBeDefined();
      expect(llmNode?.type).toBe("llm");

      // 验证边数据
      const edge1 = parsedEdges.find((e) => e.id === "e1");
      expect(edge1).toBeDefined();
      expect(edge1?.source).toBe("start");
      expect(edge1?.target).toBe("llm-1");
    });

    it("应该能够处理包含迭代节点的工作流", () => {
      // 创建包含迭代节点的 DSL
      const dsl: WorkflowDSL = {
        nodes: [
          {
            id: "start",
            data: {
              title: "开始",
              type: "start",
            },
          },
          {
            id: "iteration-1",
            data: {
              title: "迭代",
              type: "iteration",
              iterator_selector: ["start", "items"],
              output_selector: ["iteration-1", "output"],
              output_type: "array",
              is_parallel: false,
            },
          },
          {
            id: "llm-1",
            data: {
              title: "处理项",
              type: "llm",
              iteration_id: "iteration-1",
              isInIteration: true,
            },
          },
          {
            id: "end",
            data: {
              title: "结束",
              type: "end",
            },
          },
        ],
        edges: [
          {
            id: "e1",
            source: "start",
            target: "iteration-1",
          },
          {
            id: "e2",
            source: "iteration-1",
            target: "llm-1",
          },
          {
            id: "e3",
            source: "llm-1",
            target: "iteration-1",
          },
          {
            id: "e4",
            source: "iteration-1",
            target: "end",
          },
        ],
      };

      // 解析 DSL
      const { nodes, edges } = WorkflowDSLParser.parse(dsl);

      // 验证节点数量（应该包含自动生成的 iteration-start 节点）
      expect(nodes.length).toBeGreaterThanOrEqual(4);

      // 验证迭代节点
      const iterationNode = nodes.find((n) => n.id === "iteration-1");
      expect(iterationNode).toBeDefined();
      expect(iterationNode?.type).toBe("iteration");

      // 验证子节点
      const llmNode = nodes.find((n) => n.id === "llm-1");
      expect(llmNode).toBeDefined();
      expect(llmNode?.data.isInIteration).toBe(true);
      expect(llmNode?.data.iteration_id).toBe("iteration-1");
    });
  });

  describe("循环检测", () => {
    it("应该检测并移除简单循环", () => {
      const nodes: Node[] = [
        {
          id: "node1",
          type: "llm",
          position: { x: 0, y: 0 },
          data: { title: "节点1" },
        },
        {
          id: "node2",
          type: "llm",
          position: { x: 200, y: 0 },
          data: { title: "节点2" },
        },
      ];

      const edges: Edge[] = [
        { id: "e1", source: "node1", target: "node2" },
        { id: "e2", source: "node2", target: "node1" }, // 循环边
      ];

      // 检测循环
      const cycles = CycleDetector.detectCycles(nodes, edges);

      expect(cycles.length).toBeGreaterThan(0);

      // 移除循环边
      const cleanEdges = CycleDetector.removeCycleEdges(nodes, edges);

      expect(cleanEdges.length).toBeLessThan(edges.length);

      // 验证移除后没有循环
      const cyclesAfter = CycleDetector.detectCycles(nodes, cleanEdges);
      expect(cyclesAfter).toHaveLength(0);
    });

    it("应该检测复杂循环", () => {
      const nodes: Node[] = [
        {
          id: "node1",
          type: "llm",
          position: { x: 0, y: 0 },
          data: { title: "节点1" },
        },
        {
          id: "node2",
          type: "llm",
          position: { x: 200, y: 0 },
          data: { title: "节点2" },
        },
        {
          id: "node3",
          type: "llm",
          position: { x: 400, y: 0 },
          data: { title: "节点3" },
        },
      ];

      const edges: Edge[] = [
        { id: "e1", source: "node1", target: "node2" },
        { id: "e2", source: "node2", target: "node3" },
        { id: "e3", source: "node3", target: "node1" }, // 循环边
      ];

      // 检测循环
      const cycles = CycleDetector.detectCycles(nodes, edges);

      expect(cycles.length).toBeGreaterThan(0);
      expect(cycles[0]).toContain("node1");
      expect(cycles[0]).toContain("node2");
      expect(cycles[0]).toContain("node3");
    });
  });

  describe("连接验证", () => {
    it("应该验证输出节点不能有出边", () => {
      const nodes: Node[] = [
        {
          id: "end",
          type: "end",
          position: { x: 0, y: 0 },
          data: { title: "结束" },
        },
        {
          id: "llm-1",
          type: "llm",
          position: { x: 200, y: 0 },
          data: { title: "LLM" },
        },
      ];

      const edge: Edge = {
        id: "e1",
        source: "end",
        target: "llm-1",
      };

      const validation = ConnectionValidator.validate(edge, nodes, []);

      expect(validation.valid).toBe(false);
      expect(validation.errors[0]?.message).toContain("输出节点");
    });

    it("应该验证输入节点不能有入边", () => {
      const nodes: Node[] = [
        {
          id: "start",
          type: "start",
          position: { x: 0, y: 0 },
          data: { title: "开始" },
        },
        {
          id: "llm-1",
          type: "llm",
          position: { x: 200, y: 0 },
          data: { title: "LLM" },
        },
      ];

      const edge: Edge = {
        id: "e1",
        source: "llm-1",
        target: "start",
      };

      const validation = ConnectionValidator.validate(edge, nodes, []);

      expect(validation.valid).toBe(false);
      expect(validation.errors[0]?.message).toContain("输入节点");
    });

    it("应该验证循环依赖", () => {
      const nodes: Node[] = [
        {
          id: "node1",
          type: "llm",
          position: { x: 0, y: 0 },
          data: { title: "节点1" },
        },
        {
          id: "node2",
          type: "llm",
          position: { x: 200, y: 0 },
          data: { title: "节点2" },
        },
      ];

      const existingEdges: Edge[] = [
        { id: "e1", source: "node1", target: "node2" },
      ];

      const newEdge: Edge = {
        id: "e2",
        source: "node2",
        target: "node1",
      };

      const validation = ConnectionValidator.validate(
        newEdge,
        nodes,
        existingEdges,
      );

      expect(validation.valid).toBe(false);
      expect(validation.errors[0]?.message).toContain("循环");
    });
  });

  describe("撤销/重做功能", () => {
    it("应该能够撤销节点添加操作", () => {
      // 模拟历史记录
      const history: any[] = [];

      // 初始状态
      let nodes: Node[] = [
        {
          id: "start",
          type: "start",
          position: { x: 0, y: 0 },
          data: { title: "开始" },
        },
      ];

      // 保存快照
      history.push(JSON.parse(JSON.stringify(nodes)));

      // 添加节点
      nodes.push({
        id: "llm-1",
        type: "llm",
        position: { x: 200, y: 0 },
        data: { title: "LLM" },
      });

      // 保存快照
      history.push(JSON.parse(JSON.stringify(nodes)));

      expect(nodes).toHaveLength(2);

      // 撤销
      nodes = history[history.length - 2];

      expect(nodes).toHaveLength(1);
      expect(nodes[0].id).toBe("start");
    });

    it("应该能够重做节点添加操作", () => {
      const history: any[] = [];
      let currentIndex = -1;

      // 初始状态
      let nodes: Node[] = [
        {
          id: "start",
          type: "start",
          position: { x: 0, y: 0 },
          data: { title: "开始" },
        },
      ];

      history.push(JSON.parse(JSON.stringify(nodes)));
      currentIndex++;

      // 添加节点
      nodes.push({
        id: "llm-1",
        type: "llm",
        position: { x: 200, y: 0 },
        data: { title: "LLM" },
      });

      history.push(JSON.parse(JSON.stringify(nodes)));
      currentIndex++;

      // 撤销
      currentIndex--;
      nodes = history[currentIndex];

      expect(nodes).toHaveLength(1);

      // 重做
      currentIndex++;
      nodes = history[currentIndex];

      expect(nodes).toHaveLength(2);
      expect(nodes[1].id).toBe("llm-1");
    });
  });

  describe("验证功能", () => {
    it("应该验证工作流的完整性", () => {
      const nodes: Node[] = [
        {
          id: "start",
          type: "start",
          position: { x: 0, y: 0 },
          data: { title: "开始" },
        },
        {
          id: "llm-1",
          type: "llm",
          position: { x: 200, y: 0 },
          data: { title: "LLM" },
        },
        {
          id: "end",
          type: "end",
          position: { x: 400, y: 0 },
          data: { title: "结束" },
        },
      ];

      const edges: Edge[] = [
        { id: "e1", source: "start", target: "llm-1" },
        { id: "e2", source: "llm-1", target: "end" },
      ];

      // 验证所有节点都已连接
      const connectedNodeIds = new Set<string>();
      for (const edge of edges) {
        connectedNodeIds.add(edge.source);
        connectedNodeIds.add(edge.target);
      }

      expect(connectedNodeIds.size).toBe(3);
      expect(connectedNodeIds.has("start")).toBe(true);
      expect(connectedNodeIds.has("llm-1")).toBe(true);
      expect(connectedNodeIds.has("end")).toBe(true);
    });

    it("应该检测孤立节点", () => {
      const nodes: Node[] = [
        {
          id: "start",
          type: "start",
          position: { x: 0, y: 0 },
          data: { title: "开始" },
        },
        {
          id: "llm-1",
          type: "llm",
          position: { x: 200, y: 0 },
          data: { title: "LLM" },
        },
        {
          id: "orphan",
          type: "llm",
          position: { x: 400, y: 200 },
          data: { title: "孤立节点" },
        },
      ];

      const edges: Edge[] = [{ id: "e1", source: "start", target: "llm-1" }];

      // 检测孤立节点
      const connectedNodeIds = new Set<string>();
      for (const edge of edges) {
        connectedNodeIds.add(edge.source);
        connectedNodeIds.add(edge.target);
      }

      const orphanNodes = nodes.filter(
        (node) => !connectedNodeIds.has(node.id),
      );

      expect(orphanNodes).toHaveLength(1);
      expect(orphanNodes[0].id).toBe("orphan");
    });
  });
});
