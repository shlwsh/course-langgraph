#!/usr/bin/env bun
/**
 * 修复日志集成后的类型错误
 */

import * as fs from 'fs';
import * as path from 'path';

console.log('开始修复类型错误...\n');

// 1. 修复 pdf-parser.ts 缺少导入
const pdfParserPath = path.join(process.cwd(), 'packages/agent-service/src/knowledge/parsers/pdf-parser.ts');
let pdfContent = fs.readFileSync(pdfParserPath, 'utf-8');

if (!pdfContent.includes("import { getKnowledgeLogger }")) {
    console.log('✓ 修复 pdf-parser.ts 导入...');
    pdfContent = pdfContent.replace(
        "import * as fs from 'fs';",
        "import * as fs from 'fs';\nimport { getKnowledgeLogger } from '../utils/knowledge-logger';"
    );
    fs.writeFileSync(pdfParserPath, pdfContent, 'utf-8');
    console.log('  已添加 getKnowledgeLogger 导入\n');
} else {
    console.log('✓ pdf-parser.ts 导入已存在\n');
}

// 2. 修复 search-service.ts 中的 datasetIds 类型错误
// 需要将 datasetIds 改为 metadata 或者更新 LogContext 类型
const searchServicePath = path.join(process.cwd(), 'packages/agent-service/src/knowledge/search-service.ts');
let searchContent = fs.readFileSync(searchServicePath, 'utf-8');

if (searchContent.includes("datasetIds: query.datasetIds?.join(',')")) {
    console.log('✓ 修复 search-service.ts datasetIds 类型错误...');
    searchContent = searchContent.replace(
        "datasetIds: query.datasetIds?.join(',')",
        "metadata: { datasetIds: query.datasetIds?.join(',') }"
    );
    fs.writeFileSync(searchServicePath, searchContent, 'utf-8');
    console.log('  已将 datasetIds 移至 metadata\n');
} else {
    console.log('✓ search-service.ts 类型已正确\n');
}

// 3. 修复 performance.ts 中的循环导入问题
const performancePath = path.join(process.cwd(), 'packages/agent-service/src/knowledge/utils/performance.ts');
let performanceContent = fs.readFileSync(performancePath, 'utf-8');

if (performanceContent.includes("import { getKnowledgeLogger }")) {
    console.log('✓ 修复 performance.ts 循环导入...');
    // 移除 knowledge-logger 导入，使用基础 logger
    performanceContent = performanceContent.replace(
        /import.*getKnowledgeLogger.*from.*knowledge-logger.*;\n/g,
        ''
    );
    // 如果使用了 getKnowledgeLogger，替换为 baseLogger
    performanceContent = performanceContent.replace(
        /getKnowledgeLogger\(\)/g,
        'baseLogger'
    );
    // 确保有 baseLogger 导入
    if (!performanceContent.includes("import { logger as baseLogger }")) {
        performanceContent = performanceContent.replace(
            "/**\n * 性能监控工具",
            "import { logger as baseLogger } from '../../utils/logger';\n\n/**\n * 性能监控工具"
        );
    }
    fs.writeFileSync(performancePath, performanceContent, 'utf-8');
    console.log('  已移除循环导入\n');
} else {
    console.log('✓ performance.ts 无循环导入\n');
}

console.log('='.repeat(60));
console.log('✅ 类型错误修复完成！');
console.log('='.repeat(60));
