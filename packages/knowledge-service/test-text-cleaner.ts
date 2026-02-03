#!/usr/bin/env bun

/**
 * 测试文本清理功能
 */

import { cleanText } from './src/core/utils/text-cleaner';

console.log('🧪 测试文本清理功能\n');

// 测试用例
const testCases = [
    {
        name: '正常文本',
        input: 'Hello World 你好世界',
        expected: 'Hello World 你好世界'
    },
    {
        name: '包含 NULL 字符',
        input: 'Hello\u0000World',
        expected: 'HelloWorld'
    },
    {
        name: '包含孤立代理对',
        input: 'Test\uD800Text',
        expected: 'TestText'
    },
    {
        name: '包含控制字符',
        input: 'Line1\u0001Line2',
        expected: 'Line1Line2'
    },
    {
        name: '保留换行和制表符',
        input: 'Line1\nLine2\tTab',
        expected: 'Line1\nLine2\tTab'
    }
];

let passed = 0;
let failed = 0;

testCases.forEach(test => {
    const result = cleanText(test.input);
    const success = result === test.expected;
    
    if (success) {
        console.log(`✅ ${test.name}`);
        passed++;
    } else {
        console.log(`❌ ${test.name}`);
        console.log(`   期望: "${test.expected}"`);
        console.log(`   实际: "${result}"`);
        failed++;
    }
});

console.log(`\n📊 测试结果: ${passed} 通过, ${failed} 失败`);

if (failed === 0) {
    console.log('✨ 所有测试通过！');
    process.exit(0);
} else {
    console.log('⚠️  部分测试失败');
    process.exit(1);
}
