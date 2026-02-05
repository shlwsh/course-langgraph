const fs = require('fs');

// 读取 content.md 文件
const mdPath = 'data/uploads/00000000-0000-0000-0000-000000000000/2d4978d5-d3cc-4de6-835e-72422c493d5f/2026-02-05/f01865cd-72a9-4727-afba-09443ce3ce0d/content.md';
const content = fs.readFileSync(mdPath, 'utf-8');

console.log('文件长度:', content.length);

// 跳过元数据
const metadataEnd = content.indexOf('---\n', 10);
console.log('元数据结束位置:', metadataEnd);

const actualContent = metadataEnd > 0 ? content.substring(metadataEnd + 4) : content;
console.log('实际内容长度:', actualContent.length);

// 测试标题匹配
const lines = actualContent.split('\n');
console.log('总行数:', lines.length);

let headingCount = 0;
let paragraphCount = 0;

console.log('\n前20行内容:');
lines.slice(0, 20).forEach((line, i) => {
  const headingMatch = line.match(/^(#{1,6})\s+(.+)$/);
  if (headingMatch) {
    headingCount++;
    console.log(`行${i+1} [标题]: ${line}`);
  } else if (line.trim().length > 20 && !line.match(/^[>#\-*+`|]/)) {
    paragraphCount++;
    console.log(`行${i+1} [段落]: ${line.substring(0, 50)}...`);
  } else {
    console.log(`行${i+1} [其他]: ${line.substring(0, 50)}`);
  }
});

console.log(`\n统计: 标题 ${headingCount}, 段落 ${paragraphCount}`);
