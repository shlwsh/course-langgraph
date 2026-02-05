const fs = require('fs');

// 读取 content.md 文件
const mdPath = 'data/uploads/00000000-0000-0000-0000-000000000000/2d4978d5-d3cc-4de6-835e-72422c493d5f/2026-02-05/f01865cd-72a9-4727-afba-09443ce3ce0d/content.md';
const content = fs.readFileSync(mdPath, 'utf-8');

// 跳过元数据
const metadataEnd = content.indexOf('---\n', 10);
const actualContent = metadataEnd > 0 ? content.substring(metadataEnd + 4) : content;

const lines = actualContent.split('\n');

// 检查第2行（应该是 "# 技术基座白皮书"）
const line2 = lines[1];
console.log('第2行内容:');
console.log('  文本:', JSON.stringify(line2));
console.log('  长度:', line2.length);
console.log('  字符码:', [...line2].map(c => c.charCodeAt(0)).join(','));

// 测试匹配
const headingMatch = line2.match(/^(#{1,6})\s+(.+)$/);
console.log('  匹配结果:', headingMatch ? 'YES' : 'NO');

if (headingMatch) {
  console.log('  级别:', headingMatch[1].length);
  console.log('  标题:', headingMatch[2]);
}

// 检查是否以 # 开头
console.log('  以 # 开头?', line2.startsWith('#'));
console.log('  第一个字符:', JSON.stringify(line2[0]));
console.log('  第一个字符码:', line2.charCodeAt(0));
