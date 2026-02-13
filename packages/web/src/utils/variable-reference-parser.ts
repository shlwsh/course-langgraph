/**
 * 变量引用解析器
 *
 * 解析和替换文本中的变量引用
 * 支持两种格式：
 * 1. ValueSelector 数组格式：['nodeId', 'variableName', ...path]
 * 2. VariableReference 文本格式：{{#nodeId.variableName#}}
 */

import type {
    ValueSelector,
    VariableReference,
} from "../types/workflow-dsl-enhanced";

/**
 * 变量引用解析器
 */
export class VariableReferenceParser {
  /**
   * 解析文本中的变量引用
   * @param text 包含变量引用的文本
   * @returns 解析后的变量引用列表
   */
  static parse(text: string): VariableReference[] {
    console.log("[VariableReferenceParser] 开始解析变量引用", {
      textLength: text.length,
    });

    const regex = /\{\{#([^#]+)#\}\}/g;
    const references: VariableReference[] = [];
    let match;

    while ((match = regex.exec(text)) !== null) {
      const path = match[1].split(".");
      const reference: VariableReference = {
        raw: match[0],
        selector: path,
        start: match.index,
        end: match.index + match[0].length,
      };

      references.push(reference);

      console.log("[VariableReferenceParser] 找到变量引用", {
        raw: reference.raw,
        selector: reference.selector,
        position: `${reference.start}-${reference.end}`,
      });
    }

    console.log("[VariableReferenceParser] 解析完成", {
      referencesCount: references.length,
    });

    return references;
  }

  /**
   * 替换文本中的变量引用
   * @param text 原始文本
   * @param values 变量值映射（key 为变量路径，如 "nodeId.variableName"）
   * @returns 替换后的文本
   */
  static replace(text: string, values: Map<string, any>): string {
    console.log("[VariableReferenceParser] 开始替换变量引用", {
      textLength: text.length,
      valuesCount: values.size,
    });

    let replacedCount = 0;

    const result = text.replace(/\{\{#([^#]+)#\}\}/g, (match, path) => {
      const value = values.get(path);
      if (value !== undefined) {
        replacedCount++;
        console.log("[VariableReferenceParser] 替换变量", {
          path,
          value: typeof value === "object" ? JSON.stringify(value) : value,
        });
        return String(value);
      }
      console.warn("[VariableReferenceParser] 变量未找到", { path });
      return match;
    });

    console.log("[VariableReferenceParser] 替换完成", {
      replacedCount,
    });

    return result;
  }

  /**
   * ValueSelector 转换为文本引用格式
   * @param selector 变量选择器数组
   * @returns 文本引用格式
   *
   * @example
   * selectorToReference(['start', 'query']) // => '{{#start.query#}}'
   * selectorToReference(['code-1', 'result', 'data']) // => '{{#code-1.result.data#}}'
   */
  static selectorToReference(selector: ValueSelector): string {
    if (!selector || selector.length === 0) {
      console.warn("[VariableReferenceParser] 空的变量选择器");
      return "";
    }

    const path = selector.join(".");
    const reference = `{{#${path}#}}`;

    console.log("[VariableReferenceParser] 选择器转引用", {
      selector,
      reference,
    });

    return reference;
  }

  /**
   * 文本引用格式转换为 ValueSelector
   * @param reference 文本引用格式
   * @returns 变量选择器数组
   *
   * @example
   * referenceToSelector('{{#start.query#}}') // => ['start', 'query']
   * referenceToSelector('{{#code-1.result.data#}}') // => ['code-1', 'result', 'data']
   */
  static referenceToSelector(reference: string): ValueSelector {
    const match = reference.match(/\{\{#([^#]+)#\}\}/);
    if (!match) {
      console.warn("[VariableReferenceParser] 无效的变量引用格式", {
        reference,
      });
      return [];
    }

    const selector = match[1].split(".");

    console.log("[VariableReferenceParser] 引用转选择器", {
      reference,
      selector,
    });

    return selector;
  }

  /**
   * 验证变量引用格式是否正确
   * @param reference 变量引用字符串
   * @returns 是否有效
   */
  static isValidReference(reference: string): boolean {
    const regex = /^\{\{#[^#]+#\}\}$/;
    const valid = regex.test(reference);

    if (!valid) {
      console.warn("[VariableReferenceParser] 无效的变量引用格式", {
        reference,
      });
    }

    return valid;
  }

  /**
   * 验证变量选择器是否有效
   * @param selector 变量选择器
   * @returns 是否有效
   */
  static isValidSelector(selector: ValueSelector): boolean {
    if (!Array.isArray(selector) || selector.length === 0) {
      console.warn("[VariableReferenceParser] 无效的变量选择器", {
        selector,
      });
      return false;
    }

    // 检查每个部分是否为非空字符串
    const valid = selector.every(
      (part) => typeof part === "string" && part.length > 0,
    );

    if (!valid) {
      console.warn("[VariableReferenceParser] 变量选择器包含无效部分", {
        selector,
      });
    }

    return valid;
  }

  /**
   * 从文本中提取所有变量路径
   * @param text 文本内容
   * @returns 变量路径数组
   */
  static extractVariablePaths(text: string): string[] {
    const references = this.parse(text);
    const paths = references.map((ref) => ref.selector.join("."));

    console.log("[VariableReferenceParser] 提取变量路径", {
      pathsCount: paths.length,
      paths,
    });

    return paths;
  }

  /**
   * 检查文本中是否包含变量引用
   * @param text 文本内容
   * @returns 是否包含变量引用
   */
  static hasVariableReferences(text: string): boolean {
    const regex = /\{\{#[^#]+#\}\}/;
    return regex.test(text);
  }
}
