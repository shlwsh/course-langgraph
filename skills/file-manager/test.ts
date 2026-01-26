#!/usr/bin/env bun
import { execute } from './scripts/process';

async function test() {
    console.log('=== 测试 1: 树形展示当前目录 ===');
    const result1 = await execute({
        action: 'tree',
        path: '.',
        maxDepth: 2
    });
    console.log('Success:', result1.success);
    if (result1.success) {
        console.log(result1.data);
    } else {
        console.error('Error:', result1.error);
    }

    console.log('\n=== 测试 2: 列出目录（详细模式） ===');
    const result2 = await execute({
        action: 'ls',
        path: '.',
        detailed: true
    });
    console.log('Success:', result2.success);
    if (result2.success) {
        console.log(JSON.stringify(result2.data, null, 2));
    } else {
        console.error('Error:', result2.error);
    }

    console.log('\n=== 测试 3: 递归列出所有文件 ===');
    const result3 = await execute({
        action: 'ls',
        path: '.',
        recursive: true,
        maxDepth: 3
    });
    console.log('Success:', result3.success);
    if (result3.success) {
        console.log('Total files:', result3.data.length);
        console.log('First 10 files:', result3.data.slice(0, 10));
    } else {
        console.error('Error:', result3.error);
    }
}

test().catch(console.error);
