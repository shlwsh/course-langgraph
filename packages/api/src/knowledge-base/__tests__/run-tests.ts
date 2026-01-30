/**
 * 测试运行脚本
 * 运行所有知识库模块的单元测试
 */

import { spawn } from 'bun';

console.log('🧪 开始运行知识库管理模块单元测试...\n');

const testFiles = [
  'DatasetService.test.ts',
  'ChunkingService.test.ts',
  'DocumentParser.test.ts',
  'SearchService.test.ts'
];

async function runTests() {
  let totalPassed = 0;
  let totalFailed = 0;

  for (const testFile of testFiles) {
    console.log(`\n📝 运行测试: ${testFile}`);
    console.log('='.repeat(60));

    try {
      const proc = spawn({
        cmd: ['bun', 'test', `packages/api/src/knowledge-base/__tests__/${testFile}`],
        stdout: 'inherit',
        stderr: 'inherit'
      });

      const exitCode = await proc.exited;

      if (exitCode === 0) {
        console.log(`✅ ${testFile} 通过`);
        totalPassed++;
      } else {
        console.log(`❌ ${testFile} 失败`);
        totalFailed++;
      }
    } catch (error) {
      console.error(`❌ ${testFile} 运行出错:`, error);
      totalFailed++;
    }
  }

  console.log('\n' + '='.repeat(60));
  console.log('📊 测试总结:');
  console.log(`   通过: ${totalPassed}/${testFiles.length}`);
  console.log(`   失败: ${totalFailed}/${testFiles.length}`);
  console.log('='.repeat(60));

  if (totalFailed > 0) {
    console.log('\n❌ 部分测试失败');
    process.exit(1);
  } else {
    console.log('\n✅ 所有测试通过！');
    process.exit(0);
  }
}

runTests().catch(error => {
  console.error('测试运行失败:', error);
  process.exit(1);
});
