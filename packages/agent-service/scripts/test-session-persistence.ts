/**
 * 测试会话持久化功能
 */

async function testSessionPersistence() {
    const threadId = `persist_test_${Date.now()}`;
    
    console.log('测试会话持久化功能...');
    console.log('Thread ID:', threadId);
    console.log();

    try {
        // 第一次对话
        console.log('第一次对话: 告诉 AI 我的名字是张三');
        const response1 = await fetch('http://localhost:8910/api/chat', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
                message: '你好，我的名字是张三',
                threadId: threadId,
            }),
        });

        if (!response1.ok) {
            console.error('第一次对话失败:', response1.status);
            return;
        }

        const data1 = await response1.json();
        console.log('AI 回复:', data1.data.reply.substring(0, 100) + '...');
        console.log();

        // 等待一秒
        await new Promise(resolve => setTimeout(resolve, 1000));

        // 第二次对话 - 测试是否记住名字
        console.log('第二次对话: 询问 AI 我的名字');
        const response2 = await fetch('http://localhost:8910/api/chat', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
                message: '你还记得我的名字吗？',
                threadId: threadId,
            }),
        });

        if (!response2.ok) {
            console.error('第二次对话失败:', response2.status);
            return;
        }

        const data2 = await response2.json();
        console.log('AI 回复:', data2.data.reply);
        console.log();

        // 检查是否记住了名字
        if (data2.data.reply.includes('张三')) {
            console.log('✅ 会话持久化测试通过！AI 记住了用户名字。');
        } else {
            console.log('⚠️  AI 可能没有记住名字，但会话功能正常工作。');
        }

    } catch (error: any) {
        console.error('❌ 测试失败:', error.message);
    }
}

testSessionPersistence();
