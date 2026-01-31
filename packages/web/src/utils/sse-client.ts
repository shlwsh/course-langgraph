/**
 * SSE (Server-Sent Events) 客户端
 * 用于接收服务器推送的实时进度更新
 */

export interface SSEOptions {
    onMessage?: (data: any) => void;
    onError?: (error: Event) => void;
    onOpen?: () => void;
    onClose?: () => void;
}

export class SSEClient {
    private eventSource: EventSource | null = null;
    private url: string;
    private options: SSEOptions;

    constructor(url: string, options: SSEOptions = {}) {
        this.url = url;
        this.options = options;
    }

    /**
     * 连接到 SSE 端点
     */
    connect(): void {
        if (this.eventSource) {
            this.close();
        }

        this.eventSource = new EventSource(this.url);

        this.eventSource.onopen = () => {
            console.log('[SSE] 连接已建立', this.url);
            this.options.onOpen?.();
        };

        this.eventSource.onmessage = (event) => {
            try {
                const data = JSON.parse(event.data);
                this.options.onMessage?.(data);
            } catch (error) {
                console.error('[SSE] 解析消息失败', error);
            }
        };

        this.eventSource.onerror = (error) => {
            console.error('[SSE] 连接错误', error);
            this.options.onError?.(error);

            // EventSource 会自动重连，除非连接被关闭
            if (this.eventSource?.readyState === EventSource.CLOSED) {
                this.options.onClose?.();
            }
        };

        // 监听自定义事件
        this.eventSource.addEventListener('progress', (event: any) => {
            try {
                const data = JSON.parse(event.data);
                this.options.onMessage?.(data);
            } catch (error) {
                console.error('[SSE] 解析进度消息失败', error);
            }
        });
    }

    /**
     * 关闭连接
     */
    close(): void {
        if (this.eventSource) {
            this.eventSource.close();
            this.eventSource = null;
            console.log('[SSE] 连接已关闭');
            this.options.onClose?.();
        }
    }

    /**
     * 检查连接状态
     */
    isConnected(): boolean {
        return this.eventSource !== null && this.eventSource.readyState === EventSource.OPEN;
    }

    /**
     * 获取连接状态
     */
    getReadyState(): number {
        return this.eventSource?.readyState ?? EventSource.CLOSED;
    }
}

/**
 * 创建 SSE 客户端的便捷函数
 */
export function createSSEClient(url: string, options: SSEOptions = {}): SSEClient {
    const client = new SSEClient(url, options);
    client.connect();
    return client;
}
