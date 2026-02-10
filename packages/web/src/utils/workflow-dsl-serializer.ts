/**
 * Workflow DSL 序列化器
 * 
 * 负责将 WorkflowDSL 对象序列化为 YAML 格式文本，
 * 并提供将 workflow 合并到 SKILL.md frontmatter 的功能。
 */

import * as yaml from 'js-yaml';
import type { WorkflowDSL } from '../types/workflow-dsl';

/**
 * 将 WorkflowDSL 对象序列化为格式化的 YAML 文本
 * 
 * @param dsl - WorkflowDSL 对象
 * @returns 格式化的 YAML 文本
 */
export function serializeWorkflowDSL(dsl: WorkflowDSL): string {
  try {
    // 1. 按 ID 排序节点，保持稳定输出
    const sortedNodes = [...dsl.nodes].sort((a, b) => a.id.localeCompare(b.id));

    // 2. 按 ID 排序连接
    const sortedEdges = [...dsl.edges].sort((a, b) => a.id.localeCompare(b.id));

    // 3. 构建序列化对象
    const serializable = {
      version: dsl.version,
      source: dsl.source,
      ...(dsl.variables && Object.keys(dsl.variables).length > 0 && { variables: dsl.variables }),
      nodes: sortedNodes,
      edges: sortedEdges
    };

    // 4. 使用 js-yaml 序列化，配置多行字符串使用块标量语法
    const yamlStr = yaml.dump(serializable, {
      indent: 2,
      lineWidth: 120,
      noRefs: true,
      sortKeys: false,
      quotingType: '"',
      forceQuotes: false
    });

    return yamlStr;
  } catch (error: any) {
    console.error('序列化 WorkflowDSL 失败:', error);
    throw new Error(`序列化失败: ${error.message}`);
  }
}

/**
 * 将 WorkflowDSL 合并到 SKILL.md 的 frontmatter 中
 * 
 * @param existingFrontmatter - 现有的 frontmatter 文本（包含 --- 标记）
 * @param dsl - 要合并的 WorkflowDSL 对象
 * @returns 合并后的 frontmatter 文本
 */
export function mergeWorkflowToFrontmatter(
  existingFrontmatter: string,
  dsl: WorkflowDSL
): string {
  try {
    // 1. 解析现有 frontmatter
    let content = existingFrontmatter.trim();
    
    // 移除 --- 标记
    if (content.startsWith('---')) {
      content = content.substring(3);
    }
    if (content.endsWith('---')) {
      content = content.substring(0, content.length - 3);
    }

    // 2. 解析 YAML
    let existing: any = {};
    if (content.trim()) {
      try {
        existing = yaml.load(content) || {};
      } catch (error) {
        console.warn('解析现有 frontmatter 失败，将创建新的:', error);
        existing = {};
      }
    }

    // 3. 序列化 workflow
    const workflowYaml = serializeWorkflowDSL(dsl);

    // 4. 解析 workflow YAML 为对象
    const workflowObj = yaml.load(workflowYaml);

    // 5. 合并到现有对象中
    existing.workflow = workflowObj;

    // 6. 同步更新 params 字段（从 input 节点生成）
    const inputNode = dsl.nodes.find(n => n.type === 'input');
    if (inputNode && inputNode.config && 'parameters' in inputNode.config) {
      const parameters = inputNode.config.parameters;
      
      // 生成 params schema
      const properties: Record<string, any> = {};
      const required: string[] = [];

      parameters.forEach((param: any) => {
        properties[param.name] = {
          type: param.type,
          description: param.description || ''
        };

        if (param.default !== undefined) {
          properties[param.name].default = param.default;
        }

        if (param.validation) {
          Object.assign(properties[param.name], param.validation);
        }

        if (param.required) {
          required.push(param.name);
        }
      });

      existing.params = {
        type: 'object',
        properties,
        ...(required.length > 0 && { required })
      };
    }

    // 7. 序列化完整的 frontmatter
    const fullYaml = yaml.dump(existing, {
      indent: 2,
      lineWidth: 120,
      noRefs: true,
      sortKeys: false
    });

    // 8. 添加 --- 标记
    return `---\n${fullYaml}---\n`;
  } catch (error: any) {
    console.error('合并 workflow 到 frontmatter 失败:', error);
    throw new Error(`合并失败: ${error.message}`);
  }
}

/**
 * 从完整的 SKILL.md 内容中提取 frontmatter
 * 
 * @param content - SKILL.md 完整内容
 * @returns frontmatter 文本（包含 --- 标记）
 */
export function extractFrontmatter(content: string): string {
  const lines = content.split('\n');
  
  if (lines[0] !== '---') {
    return '';
  }

  const endIndex = lines.findIndex((line, index) => index > 0 && line === '---');
  
  if (endIndex === -1) {
    return '';
  }

  return lines.slice(0, endIndex + 1).join('\n');
}

/**
 * 从完整的 SKILL.md 内容中提取正文（不含 frontmatter）
 * 
 * @param content - SKILL.md 完整内容
 * @returns 正文内容
 */
export function extractBody(content: string): string {
  const lines = content.split('\n');
  
  if (lines[0] !== '---') {
    return content;
  }

  const endIndex = lines.findIndex((line, index) => index > 0 && line === '---');
  
  if (endIndex === -1) {
    return content;
  }

  return lines.slice(endIndex + 1).join('\n');
}

/**
 * 合并 frontmatter 和正文为完整的 SKILL.md 内容
 * 
 * @param frontmatter - frontmatter 文本（包含 --- 标记）
 * @param body - 正文内容
 * @returns 完整的 SKILL.md 内容
 */
export function mergeFrontmatterAndBody(frontmatter: string, body: string): string {
  // 确保 frontmatter 以换行结束
  let fm = frontmatter.trim();
  if (!fm.endsWith('\n')) {
    fm += '\n';
  }

  // 确保正文前有空行
  let bd = body.trim();
  if (bd && !fm.endsWith('\n\n')) {
    fm += '\n';
  }

  return fm + bd;
}
