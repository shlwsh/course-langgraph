/**
 * 测试聊天 API
 */

async function testChat() {
    const threadId = `test_${Date.now()}`;
    
    console.log('测试聊天 API...');
    console.log('Thread ID:', threadId);
    console.log();

    try {
        const response = await fetch('http://localhost:8910/api/chat', {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
            },
            body: JSON.stringify({
                message: '你好，请介绍一下你自己',
                thread_id: threadId,
            }),
        });

        if (!response.ok) {
            const error = await response.text();
            console.error('请求失败:', response.status, error);
            return;
        }

        const data = await response.json();
        console.log('响应:', JSON.stringify(data, null, 2));
        
    } catch (error: any) {
        console.error('测试失败:', error.message);
    }
}

testChat();
