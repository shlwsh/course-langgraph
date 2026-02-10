/**
 * 工作流补全和片段集成测试
 * 
 * 这个文件用于手动验证 SkillEditor 中的补全和片段注册功能
 * 
 * 测试步骤：
 * 1. 启动开发服务器：bun run dev
 * 2. 打开技能编辑器
 * 3. 在 SKILL.md 编辑器中测试以下功能：
 * 
 * 补全测试：
 * - 输入 "type:" 后应该看到 7 种节点类型的补全提示
 * - 输入 "source:" 或 "target:" 后应该看到节点 ID 的补全提示
 * - 在 api 节点的 config 下输入应该看到 url、method 等字段的补全
 * - 输入 "${" 后应该看到变量引用的补全提示
 * 
 * 片段测试：
 * - 输入 "wf-node-input" 然后按 Tab 应该插入输入节点模板
 * - 输入 "wf-node-api" 然后按 Tab 应该插入 API 节点模板
 * - 输入 "wf-full" 然后按 Tab 应该插入完整工作流骨架
 * 
 * 预期结果：
 * - 所有补全提示应该正确显示
 * - 所有代码片段应该正确插入
 * - Tab Stop 应该正常工作
 * - 仅在编辑 SKILL.md 文件时激活（process.ts 中不应该有这些补全）
 */

export const testInstructions = {
  title: '工作流补全和片段集成测试',
  
  completionTests: [
    {
      name: '节点类型补全',
      input: 'type:',
      expected: ['input', 'output', 'condition', 'transform', 'api', 'loop', 'parallel']
    },
    {
      name: '节点 ID 补全',
      input: 'source:',
      expected: '已定义的节点 ID 列表'
    },
    {
      name: 'API 配置字段补全',
      context: 'api 节点的 config 下',
      expected: ['url', 'method', 'headers', 'body', 'timeout', 'retry']
    },
    {
      name: '变量引用补全',
      input: '${',
      expected: '全局变量和上游节点输出'
    }
  ],
  
  snippetTests: [
    {
      name: '输入节点片段',
      trigger: 'wf-node-input',
      expected: '完整的 input 节点 YAML 模板'
    },
    {
      name: 'API 节点片段',
      trigger: 'wf-node-api',
      expected: '完整的 api 节点 YAML 模板'
    },
    {
      name: '完整工作流片段',
      trigger: 'wf-full',
      expected: 'input → output 的完整工作流骨架'
    }
  ],
  
  scopeTests: [
    {
      name: 'SKILL.md 中应该激活',
      file: 'SKILL.md',
      expected: '补全和片段功能正常工作'
    },
    {
      name: 'process.ts 中不应该激活',
      file: 'process.ts',
      expected: '不显示工作流相关的补全和片段'
    }
  ]
};

console.log('工作流补全和片段集成测试说明已加载');
console.log('请按照上述步骤进行手动测试');
