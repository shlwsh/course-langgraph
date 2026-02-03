/**
 * 会话管理模块
 * 支持多轮对话上下文记忆
 */

import { logger } from "./config/index";
import { HumanMessage, AIMessage, BaseMessage } from "@langchain/core/messages";

interface Session {
    id: string;
    messages: BaseMessage[];
    createdAt: Date;
    lastActiveAt: Date;
}

// 会话存储（内存）
const sessions = new Map<string, Session>();

// 会话过期时间（30分钟）
const SESSION_TIMEOUT_MS = 30 * 60 * 1000;

/**
 * 生成会话 ID
 */
export function generateSessionId(): string {
    return `session_${Date.now()}_${Math.random().toString(36).substring(2, 9)}`;
}

/**
 * 获取或创建会话
 */
export function getOrCreateSession(sessionId: string): Session {
    if (!sessions.has(sessionId)) {
        const newSession: Session = {
            id: sessionId,
            messages: [],
            createdAt: new Date(),
            lastActiveAt: new Date(),
        };
        sessions.set(sessionId, newSession);
        logger.debug("创建新会话", { sessionId });
    }

    const session = sessions.get(sessionId)!;
    session.lastActiveAt = new Date();
    return session;
}

/**
 * 获取会话消息历史
 */
export function getSessionMessages(sessionId: string): BaseMessage[] {
    const session = sessions.get(sessionId);
    return session ? [...session.messages] : [];
}

/**
 * 追加消息到会话
 */
export function appendToSession(sessionId: string, messages: BaseMessage[]): void {
    const session = getOrCreateSession(sessionId);
    session.messages.push(...messages);
    session.lastActiveAt = new Date();
    logger.debug("追加消息到会话", {
        sessionId,
        newMessageCount: messages.length,
        totalMessages: session.messages.length
    });
}

/**
 * 设置会话消息历史（用于导入）
 */
export function setSessionMessages(sessionId: string, messages: BaseMessage[]): void {
    const session = getOrCreateSession(sessionId);
    session.messages = messages;
    session.lastActiveAt = new Date();
    logger.info("导入会话消息历史", {
        sessionId,
        messageCount: messages.length,
    });
}

/**
 * 清理过期会话
 */
export function cleanupExpiredSessions(): number {
    const now = Date.now();
    let cleanedCount = 0;

    for (const [sessionId, session] of sessions.entries()) {
        if (now - session.lastActiveAt.getTime() > SESSION_TIMEOUT_MS) {
            sessions.delete(sessionId);
            cleanedCount++;
        }
    }

    if (cleanedCount > 0) {
        logger.info("清理过期会话", { cleanedCount });
    }

    return cleanedCount;
}

/**
 * 获取会话统计信息
 */
export function getSessionStats() {
    return {
        activeSessions: sessions.size,
        sessions: Array.from(sessions.values()).map((s) => ({
            id: s.id,
            messageCount: s.messages.length,
            createdAt: s.createdAt.toISOString(),
            lastActiveAt: s.lastActiveAt.toISOString(),
        })),
    };
}

// 定期清理过期会话（每5分钟）
setInterval(cleanupExpiredSessions, 5 * 60 * 1000);
