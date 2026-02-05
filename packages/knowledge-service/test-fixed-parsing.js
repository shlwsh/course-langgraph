const fs = require('fs');

// 读取 content.md 文件
const mdPath = 'data/uploads/00000000-0000-0000-0000-000000000000/2d4978d5-d3cc-4de6-835e-72422c493d5f/2026-02-05/f01865cd-72a9-4727-afba-09443ce3ce0d/content.md';
const content = fs.readFileSync(mdPath, 'utf-8');

// 跳过元数据
const metadataEnd = content.indexOf('---\n', 10);
let actualContent = metadataEnd > 0 ? content.substring(metadataEnd + 4) : content;

console.log('修复前:');
console.log('  第2行:', JSON.stringify(actualContent.split('\n')[1]));

// 修复换行符
actualContent = actualContent.replace(/\r\n/g, '\n').replace(/\r/g, '\n');

console.log('\n修复后:');
console.log('  第2行:', JSON.stringify(actualContent.split('\n')[1]));

// 测试标题匹配
const lines = actualContent.split('\n');
let headingCount = 0;
let paragraphCount = 0;

console.log('\n前20行解析结果:');
lines.slice(0, 20).forEach((line, i) => {
  const headingMatch = line.match(/^(#{1,6})\s+(.+)$/);
  if (headingMatch) {
    headingCount++;
    console.log(`行${i+1} [标题 H${headingMatch[1].length}]: ${headingMatch[2]}`);
  } else if (line.trim().length > 20 && !line.match(/^[>#\-*+`|]/)) {
    paragraphCount++;
    console.log(`行${i+1} [段落]: ${line.substring(0, 40)}...`);
  }
});

console.log(`\n统计: 标题 ${headingCount}, 段落 ${paragraphCount}`);
