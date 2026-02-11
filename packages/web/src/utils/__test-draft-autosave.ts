/**
 * 草稿自动保存功能测试
 * 
 * 这个文件用于手动测试草稿自动保存和恢复功能
 */

import { saveDraft, loadDraft, clearDraft, cleanupExpiredDrafts } from './mode-switcher';

/**
 * 测试文本模式草稿保存和恢复
 */
export function testTextModeDraft() {
  console.log('=== 测试文本模式草稿 ===');
  
  const skillId = 'test-skill-001';
  const mode = 'text';
  
  // 模拟文本模式草稿数据
  const draftData = {
    fileContents: {
      'SKILL.md': {
        path: 'SKILL.md',
        content: '---\nname: 测试技能\n---\n\n这是测试内容',
        modified: true
      },
      'scripts/process.ts': {
        path: 'scripts/process.ts',
        content: 'export function process() { return "test"; }',
        modified: true
      }
    },
    currentFile: 'SKILL.md',
    timestamp: Date.now()
  };
  
  // 保存草稿
  console.log('1. 保存草稿...');
  saveDraft(skillId, mode, draftData);
  
  // 恢复草稿
  console.log('2. 恢复草稿...');
  const recovered = loadDraft(skillId, mode);
  
  if (recovered) {
    console.log('✓ 草稿恢复成功');
    console.log('  - 文件数量:', Object.keys(recovered.fileContents).length);
    console.log('  - 当前文件:', recovered.currentFile);
  } else {
    console.error('✗ 草稿恢复失败');
  }
  
  // 清除草稿
  console.log('3. 清除草稿...');
  clearDraft(skillId, mode);
  
  // 验证已清除
  const afterClear = loadDraft(skillId, mode);
  if (!afterClear) {
    console.log('✓ 草稿已成功清除');
  } else {
    console.error('✗ 草稿清除失败');
  }
  
  console.log('');
}

/**
 * 测试工作流模式草稿保存和恢复
 */
export function testWorkflowModeDraft() {
  console.log('=== 测试工作流模式草稿 ===');
  
  const skillId = 'test-skill-002';
  const mode = 'workflow';
  
  // 模拟工作流模式草稿数据
  const draftData = {
    workflowData: {
      nodes: [
        {
          id: 'node_1',
          type: 'input',
          position: { x: 100, y: 100 },
          data: { label: '输入节点' }
        },
        {
          id: 'node_2',
          type: 'output',
          position: { x: 100, y: 300 },
          data: { label: '输出节点' }
        }
      ],
      edges: [
        {
          id: 'edge_1',
          source: 'node_1',
          target: 'node_2'
        }
      ],
      metadata: {
        version: '1.0',
        description: '测试工作流'
      }
    },
    timestamp: Date.now()
  };
  
  // 保存草稿
  console.log('1. 保存草稿...');
  saveDraft(skillId, mode, draftData);
  
  // 恢复草稿
  console.log('2. 恢复草稿...');
  const recovered = loadDraft(skillId, mode);
  
  if (recovered && recovered.workflowData) {
    console.log('✓ 草稿恢复成功');
    console.log('  - 节点数量:', recovered.workflowData.nodes.length);
    console.log('  - 边数量:', recovered.workflowData.edges.length);
  } else {
    console.error('✗ 草稿恢复失败');
  }
  
  // 清除草稿
  console.log('3. 清除草稿...');
  clearDraft(skillId, mode);
  
  // 验证已清除
  const afterClear = loadDraft(skillId, mode);
  if (!afterClear) {
    console.log('✓ 草稿已成功清除');
  } else {
    console.error('✗ 草稿清除失败');
  }
  
  console.log('');
}

/**
 * 测试过期草稿清理
 */
export function testExpiredDraftCleanup() {
  console.log('=== 测试过期草稿清理 ===');
  
  const skillId = 'test-skill-003';
  
  // 创建一个过期的草稿（手动设置过期时间戳）
  const expiredDraft = {
    content: { test: 'data' },
    timestamp: Date.now() - (25 * 60 * 60 * 1000) // 25小时前
  };
  
  const key = `skill_draft_${skillId}_text`;
  localStorage.setItem(key, JSON.stringify(expiredDraft));
  console.log('1. 创建过期草稿（25小时前）');
  
  // 尝试恢复（应该自动删除）
  console.log('2. 尝试恢复过期草稿...');
  const recovered = loadDraft(skillId, 'text');
  
  if (!recovered) {
    console.log('✓ 过期草稿已自动删除');
  } else {
    console.error('✗ 过期草稿未被删除');
  }
  
  // 测试批量清理
  console.log('3. 测试批量清理...');
  
  // 创建多个草稿（部分过期）
  for (let i = 0; i < 3; i++) {
    const draft = {
      content: { test: `data-${i}` },
      timestamp: Date.now() - (i * 12 * 60 * 60 * 1000) // 0h, 12h, 24h前
    };
    localStorage.setItem(`skill_draft_test-${i}_text`, JSON.stringify(draft));
  }
  
  console.log('  - 创建了3个草稿（0h, 12h, 24h前）');
  
  // 执行清理
  cleanupExpiredDrafts();
  
  // 检查结果
  const draft0 = localStorage.getItem('skill_draft_test-0_text');
  const draft1 = localStorage.getItem('skill_draft_test-1_text');
  const draft2 = localStorage.getItem('skill_draft_test-2_text');
  
  if (draft0 && draft1 && !draft2) {
    console.log('✓ 批量清理成功（保留了未过期的草稿）');
  } else {
    console.error('✗ 批量清理失败');
  }
  
  // 清理测试数据
  localStorage.removeItem('skill_draft_test-0_text');
  localStorage.removeItem('skill_draft_test-1_text');
  
  console.log('');
}

/**
 * 运行所有测试
 */
export function runAllDraftTests() {
  console.log('\n========================================');
  console.log('草稿自动保存功能测试');
  console.log('========================================\n');
  
  testTextModeDraft();
  testWorkflowModeDraft();
  testExpiredDraftCleanup();
  
  console.log('========================================');
  console.log('所有测试完成');
  console.log('========================================\n');
}

// 如果直接运行此文件，执行所有测试
if (typeof window !== 'undefined') {
  (window as any).testDraftAutosave = {
    runAll: runAllDraftTests,
    testText: testTextModeDraft,
    testWorkflow: testWorkflowModeDraft,
    testExpired: testExpiredDraftCleanup
  };
  
  console.log('草稿测试工具已加载，可在控制台使用：');
  console.log('  - window.testDraftAutosave.runAll()     // 运行所有测试');
  console.log('  - window.testDraftAutosave.testText()   // 测试文本模式');
  console.log('  - window.testDraftAutosave.testWorkflow() // 测试工作流模式');
  console.log('  - window.testDraftAutosave.testExpired() // 测试过期清理');
}
