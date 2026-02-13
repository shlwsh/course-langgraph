<template>
  <div class="http-request-node-config">
    <el-form :model="config" label-width="100px" label-position="top">
      <!-- HTTP 方法选择 -->
      <el-form-item label="HTTP 方法">
        <el-select v-model="config.method" placeholder="选择方法">
          <el-option label="GET" value="get" />
          <el-option label="POST" value="post" />
          <el-option label="PUT" value="put" />
          <el-option label="DELETE" value="delete" />
          <el-option label="PATCH" value="patch" />
          <el-option label="HEAD" value="head" />
        </el-select>
      </el-form-item>

      <!-- URL 输入 -->
      <el-form-item label="请求 URL">
        <el-input
          v-model="config.url"
          placeholder="https://api.example.com/endpoint"
        />
      </el-form-item>

      <!-- 认证配置 -->
      <el-form-item label="认证方式">
        <el-select
          v-model="config.authorization!.type"
          placeholder="选择认证方式"
        >
          <el-option label="无认证" value="no-auth" />
          <el-option label="API Key" value="api-key" />
          <el-option label="Bearer Token" value="bearer" />
        </el-select>
      </el-form-item>

      <!-- API Key 配置 -->
      <el-form-item
        v-if="config.authorization!.type === 'api-key'"
        label="API Key"
      >
        <el-card shadow="never">
          <el-form-item label="类型">
            <el-select
              v-model="config.authorization!.config!.type"
              placeholder="选择类型"
            >
              <el-option label="Header" value="header" />
              <el-option label="Query Parameter" value="query" />
            </el-select>
          </el-form-item>
          <el-form-item label="API Key">
            <el-input
              v-model="config.authorization!.config!.api_key"
              placeholder="输入 API Key"
              type="password"
              show-password
            />
          </el-form-item>
        </el-card>
      </el-form-item>

      <!-- Bearer Token 配置 -->
      <el-form-item
        v-if="config.authorization!.type === 'bearer'"
        label="Bearer Token"
      >
        <el-input
          v-model="config.authorization!.config!.api_key"
          placeholder="输入 Bearer Token"
          type="password"
          show-password
        />
      </el-form-item>

      <!-- 请求头配置 -->
      <el-form-item label="请求头">
        <el-input
          v-model="config.headers"
          type="textarea"
          :rows="4"
          placeholder='{"Content-Type": "application/json"}'
        />
      </el-form-item>

      <!-- 查询参数配置 -->
      <el-form-item label="查询参数">
        <el-input
          v-model="config.params"
          type="textarea"
          :rows="3"
          placeholder='{"key": "value"}'
        />
      </el-form-item>

      <!-- 请求体配置 -->
      <el-form-item label="请求体">
        <el-card shadow="never">
          <el-form-item label="类型">
            <el-select v-model="config.body!.type" placeholder="选择请求体类型">
              <el-option label="无" value="none" />
              <el-option label="Form Data" value="form-data" />
              <el-option
                label="x-www-form-urlencoded"
                value="x-www-form-urlencoded"
              />
              <el-option label="Raw Text" value="raw-text" />
              <el-option label="JSON" value="json" />
            </el-select>
          </el-form-item>
          <el-form-item v-if="config.body!.type !== 'none'" label="数据">
            <el-input
              v-model="config.body!.data"
              type="textarea"
              :rows="6"
              placeholder="输入请求体数据"
            />
          </el-form-item>
        </el-card>
      </el-form-item>

      <!-- 超时配置 -->
      <el-form-item label="超时设置（秒）">
        <el-card shadow="never">
          <el-form-item label="连接超时">
            <el-input-number
              v-model="config.timeout!.connect"
              :min="1"
              :max="300"
            />
          </el-form-item>
          <el-form-item label="读取超时">
            <el-input-number
              v-model="config.timeout!.read"
              :min="1"
              :max="300"
            />
          </el-form-item>
          <el-form-item label="写入超时">
            <el-input-number
              v-model="config.timeout!.write"
              :min="1"
              :max="300"
            />
          </el-form-item>
        </el-card>
      </el-form-item>
    </el-form>
  </div>
</template>

<script setup lang="ts">
import { reactive, watch } from "vue";
import type { HttpRequestNodeConfig } from "../../types/workflow-dsl-enhanced";

/**
 * HttpRequest 节点配置组件
 *
 * 用于配置 HTTP 请求节点的方法、URL、认证、请求头和请求体
 */

const props = defineProps<{
  modelValue: Partial<HttpRequestNodeConfig>;
}>();

const emit = defineEmits<{
  (e: "update:modelValue", value: Partial<HttpRequestNodeConfig>): void;
}>();

// 初始化配置
const config = reactive<Partial<HttpRequestNodeConfig>>({
  method: props.modelValue.method || "get",
  url: props.modelValue.url || "",
  authorization: {
    type: props.modelValue.authorization?.type || "no-auth",
    config: {
      type: props.modelValue.authorization?.config?.type || "header",
      api_key: props.modelValue.authorization?.config?.api_key || "",
    },
  },
  headers: props.modelValue.headers || "",
  params: props.modelValue.params || "",
  body: {
    type: props.modelValue.body?.type || "none",
    data: props.modelValue.body?.data || "",
  },
  timeout: {
    connect: props.modelValue.timeout?.connect || 10,
    read: props.modelValue.timeout?.read || 30,
    write: props.modelValue.timeout?.write || 30,
  },
});

// 监听配置变化，向父组件发送更新
watch(
  config,
  (newConfig) => {
    emit("update:modelValue", newConfig);
  },
  { deep: true },
);
</script>

<style scoped>
.http-request-node-config {
  padding: 16px;
}
</style>
