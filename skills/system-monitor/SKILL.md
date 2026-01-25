---
name: "系统监控"
description: "提供系统状态查询和网络检测功能，如网络连通性(ping/curl), 进程查看(ps), 磁盘空间(df)."
version: "1.0.0"
---

## 功能说明

帮助 Agent 了解运行环境状态。

## 使用场景

- "检查 google.com 能否访问" (ping/curl)
- "查看系统负载" (uptime)
- "查看磁盘空间" (df)
- "列出占用 CPU 前几名的进程" (ps)

## 参数说明

- `action`: 操作类型 (必填)，可选值：
    - `ping`: ICMP Ping 检测
    - `curl`: HTTP 连通性检测
    - `ps`: 进程列表
    - `df`: 磁盘空间
    - `sysinfo`: 系统基本信息 (uptime, os info)
- `target`: 目标地址 (仅 `ping` / `curl` 需要)
