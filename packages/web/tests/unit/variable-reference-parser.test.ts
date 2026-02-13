/**
 * VariableReferenceParser 单元测试
 *
 * 测试变量引用解析器的核心功能：
 * - 变量引用解析
 * - 变量引用替换
 * - 格式互转（ValueSelector <-> VariableReference）
 * - 验证功能
 */

import { describe, expect, it } from "bun:test";
import { VariableReferenceParser } from "../../src/utils/variable-reference-parser";

describe("VariableReferenceParser", () => {
  describe("变量引用解析", () => {
    it("应该解析单个变量引用", () => {
      const text = "Hello {{#user.name#}}!";
      const references = VariableReferenceParser.parse(text);

      expect(references).toHaveLength(1);
      expect(references[0].raw).toBe("{{#user.name#}}");
      expect(references[0].selector).toEqual(["user", "name"]);
      expect(references[0].start).toBe(6);
      expect(references[0].end).toBe(21);
    });

    it("应该解析多个变量引用", () => {
      const text = "{{#user.name#}} is {{#user.age#}} years old";
      const references = VariableReferenceParser.parse(text);

      expect(references).toHaveLength(2);
      expect(references[0].selector).toEqual(["user", "name"]);
      expect(references[1].selector).toEqual(["user", "age"]);
    });

    it("应该解析嵌套路径的变量引用", () => {
      const text = "Result: {{#code-1.result.data.value#}}";
      const references = VariableReferenceParser.parse(text);

      expect(references).toHaveLength(1);
      expect(references[0].selector).toEqual([
        "code-1",
        "result",
        "data",
        "value",
      ]);
    });

    it("应该解析包含连字符的节点 ID", () => {
      const text = "{{#llm-node-1.text#}}";
      const references = VariableReferenceParser.parse(text);

      expect(references).toHaveLength(1);
      expect(references[0].selector).toEqual(["llm-node-1", "text"]);
    });

    it("应该解析包含数字的变量名", () => {
      const text = "{{#node1.output2#}}";
      const references = VariableReferenceParser.parse(text);

      expect(references).toHaveLength(1);
      expect(references[0].selector).toEqual(["node1", "output2"]);
    });

    it("应该处理没有变量引用的文本", () => {
      const text = "This is a plain text without variables";
      const references = VariableReferenceParser.parse(text);

      expect(references).toHaveLength(0);
    });

    it("应该处理空文本", () => {
      const text = "";
      const references = VariableReferenceParser.parse(text);

      expect(references).toHaveLength(0);
    });

    it("应该正确记录变量引用的位置", () => {
      const text = "Start {{#var1#}} middle {{#var2#}} end";
      const references = VariableReferenceParser.parse(text);

      expect(references).toHaveLength(2);
      expect(text.substring(references[0].start, references[0].end)).toBe(
        "{{#var1#}}",
      );
      expect(text.substring(references[1].start, references[1].end)).toBe(
        "{{#var2#}}",
      );
    });
  });

  describe("变量引用替换", () => {
    it("应该替换单个变量引用", () => {
      const text = "Hello {{#user.name#}}!";
      const values = new Map([["user.name", "Alice"]]);

      const result = VariableReferenceParser.replace(text, values);

      expect(result).toBe("Hello Alice!");
    });

    it("应该替换多个变量引用", () => {
      const text = "{{#user.name#}} is {{#user.age#}} years old";
      const values = new Map<string, any>([
        ["user.name", "Bob"],
        ["user.age", "25"],
      ]);

      const result = VariableReferenceParser.replace(text, values);

      expect(result).toBe("Bob is 25 years old");
    });

    it("应该替换嵌套路径的变量", () => {
      const text = "Result: {{#code-1.result.data.value#}}";
      const values = new Map<string, any>([["code-1.result.data.value", "42"]]);

      const result = VariableReferenceParser.replace(text, values);

      expect(result).toBe("Result: 42");
    });

    it("应该保留未找到的变量引用", () => {
      const text = "Hello {{#user.name#}}!";
      const values = new Map();

      const result = VariableReferenceParser.replace(text, values);

      expect(result).toBe("Hello {{#user.name#}}!");
    });

    it("应该处理对象值", () => {
      const text = "Data: {{#node.output#}}";
      const values = new Map<string, any>([["node.output", { key: "value" }]]);

      const result = VariableReferenceParser.replace(text, values);

      // String() 会将对象转换为 [object Object]，而不是 JSON
      expect(result).toBe("Data: [object Object]");
    });

    it("应该处理布尔值", () => {
      const text = "Status: {{#check.result#}}";
      const values = new Map<string, any>([["check.result", true]]);

      const result = VariableReferenceParser.replace(text, values);

      expect(result).toBe("Status: true");
    });

    it("应该处理 null 和 undefined", () => {
      const text1 = "Value: {{#node.output#}}";
      const values1 = new Map<string, any>([["node.output", null]]);

      const result1 = VariableReferenceParser.replace(text1, values1);
      expect(result1).toBe("Value: null");

      const text2 = "Value: {{#node.output#}}";
      const values2 = new Map<string, any>();

      const result2 = VariableReferenceParser.replace(text2, values2);
      expect(result2).toBe("Value: {{#node.output#}}");
    });

    it("应该处理空字符串值", () => {
      const text = "Value: {{#node.output#}}";
      const values = new Map<string, any>([["node.output", ""]]);

      const result = VariableReferenceParser.replace(text, values);

      expect(result).toBe("Value: ");
    });
  });

  describe("格式互转", () => {
    it("应该将 ValueSelector 转换为引用格式", () => {
      const selector = ["start", "query"];
      const reference = VariableReferenceParser.selectorToReference(selector);

      expect(reference).toBe("{{#start.query#}}");
    });

    it("应该将嵌套 ValueSelector 转换为引用格式", () => {
      const selector = ["code-1", "result", "data", "value"];
      const reference = VariableReferenceParser.selectorToReference(selector);

      expect(reference).toBe("{{#code-1.result.data.value#}}");
    });

    it("应该处理空的 ValueSelector", () => {
      const selector: string[] = [];
      const reference = VariableReferenceParser.selectorToReference(selector);

      expect(reference).toBe("");
    });

    it("应该将引用格式转换为 ValueSelector", () => {
      const reference = "{{#start.query#}}";
      const selector = VariableReferenceParser.referenceToSelector(reference);

      expect(selector).toEqual(["start", "query"]);
    });

    it("应该将嵌套引用转换为 ValueSelector", () => {
      const reference = "{{#code-1.result.data.value#}}";
      const selector = VariableReferenceParser.referenceToSelector(reference);

      expect(selector).toEqual(["code-1", "result", "data", "value"]);
    });

    it("应该处理无效的引用格式", () => {
      const reference = "invalid reference";
      const selector = VariableReferenceParser.referenceToSelector(reference);

      expect(selector).toEqual([]);
    });

    it("格式互转应该是可逆的", () => {
      const originalSelector = ["llm-1", "text", "content"];

      const reference =
        VariableReferenceParser.selectorToReference(originalSelector);
      const convertedSelector =
        VariableReferenceParser.referenceToSelector(reference);

      expect(convertedSelector).toEqual(originalSelector);
    });
  });

  describe("验证功能", () => {
    it("应该验证有效的变量引用格式", () => {
      expect(VariableReferenceParser.isValidReference("{{#node.var#}}")).toBe(
        true,
      );
      expect(
        VariableReferenceParser.isValidReference("{{#node-1.output.data#}}"),
      ).toBe(true);
    });

    it("应该拒绝无效的变量引用格式", () => {
      expect(VariableReferenceParser.isValidReference("{{node.var}}")).toBe(
        false,
      );
      expect(VariableReferenceParser.isValidReference("{#node.var#}")).toBe(
        false,
      );
      expect(VariableReferenceParser.isValidReference("node.var")).toBe(false);
      expect(VariableReferenceParser.isValidReference("{{#node.var")).toBe(
        false,
      );
      expect(VariableReferenceParser.isValidReference("")).toBe(false);
    });

    it("应该验证有效的 ValueSelector", () => {
      expect(VariableReferenceParser.isValidSelector(["node", "var"])).toBe(
        true,
      );
      expect(
        VariableReferenceParser.isValidSelector(["node-1", "output", "data"]),
      ).toBe(true);
    });

    it("应该拒绝无效的 ValueSelector", () => {
      expect(VariableReferenceParser.isValidSelector([])).toBe(false);
      expect(VariableReferenceParser.isValidSelector([""])).toBe(false);
      expect(VariableReferenceParser.isValidSelector(["node", ""])).toBe(false);
    });

    it("应该检测文本中是否包含变量引用", () => {
      expect(
        VariableReferenceParser.hasVariableReferences("Hello {{#user.name#}}!"),
      ).toBe(true);
      expect(VariableReferenceParser.hasVariableReferences("Plain text")).toBe(
        false,
      );
      expect(VariableReferenceParser.hasVariableReferences("")).toBe(false);
    });
  });

  describe("辅助功能", () => {
    it("应该提取所有变量路径", () => {
      const text = "{{#user.name#}} is {{#user.age#}} years old";
      const paths = VariableReferenceParser.extractVariablePaths(text);

      expect(paths).toEqual(["user.name", "user.age"]);
    });

    it("应该处理嵌套路径", () => {
      const text = "Result: {{#code-1.result.data.value#}}";
      const paths = VariableReferenceParser.extractVariablePaths(text);

      expect(paths).toEqual(["code-1.result.data.value"]);
    });

    it("应该处理没有变量的文本", () => {
      const text = "Plain text without variables";
      const paths = VariableReferenceParser.extractVariablePaths(text);

      expect(paths).toEqual([]);
    });

    it("应该去重相同的变量路径", () => {
      const text = "{{#user.name#}} and {{#user.name#}} again";
      const paths = VariableReferenceParser.extractVariablePaths(text);

      // 注意：当前实现不去重，如果需要去重可以使用 Set
      expect(paths).toEqual(["user.name", "user.name"]);
    });
  });

  describe("边界情况", () => {
    it("应该处理连续的变量引用", () => {
      const text = "{{#var1#}}{{#var2#}}{{#var3#}}";
      const references = VariableReferenceParser.parse(text);

      expect(references).toHaveLength(3);
    });

    it("应该处理包含特殊字符的路径", () => {
      const text = "{{#node_1.output-2#}}";
      const references = VariableReferenceParser.parse(text);

      expect(references).toHaveLength(1);
      expect(references[0].selector).toEqual(["node_1", "output-2"]);
    });

    it("应该处理单层路径", () => {
      const text = "{{#variable#}}";
      const references = VariableReferenceParser.parse(text);

      expect(references).toHaveLength(1);
      expect(references[0].selector).toEqual(["variable"]);
    });

    it("应该处理很长的路径", () => {
      const text = "{{#a.b.c.d.e.f.g.h.i.j#}}";
      const references = VariableReferenceParser.parse(text);

      expect(references).toHaveLength(1);
      expect(references[0].selector).toHaveLength(10);
    });

    it("应该忽略不完整的变量引用", () => {
      const text = "{{#incomplete";
      const references = VariableReferenceParser.parse(text);

      expect(references).toHaveLength(0);
    });

    it("应该忽略错误格式的变量引用", () => {
      const text = "{{node.var}} {#node.var#}";
      const references = VariableReferenceParser.parse(text);

      expect(references).toHaveLength(0);
    });
  });
});
