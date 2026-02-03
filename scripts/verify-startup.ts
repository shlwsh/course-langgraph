#!/usr/bin/env bun

/**
 * 验证所有服务启动配置
 */

console.log('🔍 验证服务启动配置...\n');

// 检查前端 package.json
const webPackage = await Bun.file('packages/web/package.json').json();
const devScript = webPackage.scripts.dev;

console.log('📦 前端服务配置：');
console.log(`  启动脚本: ${devScript}`);

if (devScript.includes('--env-file=../../.env')) {
    console.log('  ✅ 正确加载根目录 .env 文件');
} else {
    console.log('  ❌ 未加载根目录 .env 文件');
}

// 检查 Vite 配置
const viteConfig = await Bun.file('packages/web/vite.config.ts').text();
if (viteConfig.includes('WEB_PORT')) {
    console.log('  ✅ Vite 配置读取 WEB_PORT 环境变量');
} else {
    console.log('  ⚠️  Vite 配置未读取 WEB_PORT 环境变量');
}

// 检查根目录 dev 脚本
const rootPackage = await Bun.file('package.json').json();
const rootDevScript = rootPackage.scripts.dev;

console.log('\n📦 根目录 dev 脚本：');
console.log(`  ${rootDevScript}`);

const services = ['知识库', 'MCP', 'API', '前端'];
const allServicesIncluded = services.every(s => rootDevScript.includes(s));

if (allServicesIncluded) {
    console.log('  ✅ 包含所有服务：知识库、MCP、API、前端');
} else {
    console.log('  ❌ 缺少某些服务');
}

console.log('\n✨ 验证完成！');
console.log('\n💡 提示：运行 "bun run dev" 启动所有服务');
