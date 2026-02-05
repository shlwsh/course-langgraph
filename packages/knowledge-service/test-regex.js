// 测试标题匹配正则表达式
const testLines = [
  '# 技术基座白皮书',
  '## 第一章 引言',
  '### 1.1 背景与痛点',
  '当前企业数字化转型面临以下核心挑战：',
  '- **系统孤岛**：各业务系统独立建设，数据无法互通',
  '1. 数据统一汇聚和治理'
];

console.log('测试标题匹配正则表达式:\n');

testLines.forEach((line, i) => {
  const headingMatch = line.match(/^(#{1,6})\s+(.+)$/);
  console.log(`行${i+1}: "${line}"`);
  console.log(`  匹配结果: ${headingMatch ? 'YES' : 'NO'}`);
  if (headingMatch) {
    console.log(`  级别: ${headingMatch[1].length}, 标题: ${headingMatch[2]}`);
  }
  console.log();
});
