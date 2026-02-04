# 文档处理性能优化

## 优化内容

### 1. 文件服务快速失败
**问题**：文件服务未启动时，每次上传都会重试 3 次，浪费约 6 秒
**优化**：检测到连接失败时立即跳过重试，快速降级到本地存储
**效果**：节省 6 秒处理时间

### 2. 智能 OCR 模式
**问题**：OCR 默认启用导致所有 PDF 都尝试 OCR，即使有文本层也很慢
**优化**：实现智能 OCR 检测，自动判断是否需要 OCR
**效果**：有文本层的 PDF 处理速度提升 10-100 倍

#### 智能 OCR 工作原理
1. **首次尝试**：不启用 OCR，快速提取文本（适用于有文本层的 PDF）
2. **自动检测**：如果提取内容少于 50 字符，判定为扫描版 PDF
3. **自动重试**：自动启用 OCR 重新提取（适用于扫描版 PDF）
4. **无需配置**：完全自动化，无需用户干预

## 使用说明

### OCR 配置模式

在 `.env` 文件中配置 `ENABLE_OCR`：

```bash
# auto（推荐）：智能模式，自动判断是否需要 OCR
ENABLE_OCR=auto

# always/true：始终启用 OCR（慢但准确，适用于全是扫描版 PDF 的场景）
ENABLE_OCR=always

# never/false：禁用 OCR（快速但无法处理扫描版 PDF）
ENABLE_OCR=never
```

**推荐使用 `auto` 模式**，适合生产环境，兼顾性能和准确性。

### 处理不同类型的 PDF

#### 有文本层的 PDF
- 自动快速提取，无需 OCR
- 处理时间：1-3 秒

#### 扫描版 PDF（图片 PDF）
- 自动检测并启用 OCR
- 处理时间：根据页数和 DPI，通常 5-60 秒

#### 混合 PDF（部分页面有文本层）
- 首次快速提取有文本层的部分
- 如果内容过少，自动启用 OCR 重新提取全部

## 性能对比

### DOCX 文件（14.33 KB）
- 优化前：约 8 秒（包含 6 秒文件服务重试）
- 优化后：约 2 秒
- 提升：75%

### 有文本层的 PDF
- 优化前：10-30 秒（OCR 处理）
- 优化后：1-3 秒（快速提取）
- 提升：80-90%

### 扫描版 PDF（需要 OCR）
- 智能模式：首次尝试 < 1 秒，OCR 重试 5-60 秒
- 始终启用：直接 OCR 5-60 秒
- 优势：对于有文本层的 PDF 节省大量时间

## OCR 要求

### Tesseract 安装
```bash
# macOS
brew install tesseract tesseract-lang

# Ubuntu/Debian
sudo apt-get install tesseract-ocr tesseract-ocr-chi-sim tesseract-ocr-eng

# 验证安装
tesseract --version
tesseract --list-langs
```

### 环境变量配置（可选）
```bash
# 如果 Tesseract 数据目录不在默认位置
export TESSDATA_PREFIX=/opt/homebrew/share/tessdata

# OCR 语言（默认：英文+简体中文）
OCR_LANGUAGE=eng+chi_sim

# OCR DPI（默认：300）
OCR_DPI=300
```

## 注意事项

1. **智能模式是默认推荐**，适合生产环境
2. **OCR 需要 Tesseract**，确保已安装并配置语言包
3. **文件服务可选**，未启动时自动降级到本地存储
4. **某些特殊 PDF** 可能即使启用 OCR 也无法提取文本（如加密、损坏的 PDF）

## 故障排查

### PDF 处理失败：未生成任何分块
**可能原因**：
1. PDF 是扫描版且 OCR 未正确配置
2. PDF 文件损坏或加密
3. Tesseract 未安装或语言包缺失

**解决方法**：
1. 检查 Tesseract 安装：`tesseract --version`
2. 检查语言包：`tesseract --list-langs | grep -E "(eng|chi_sim)"`
3. 查看日志中的详细错误信息
4. 尝试用其他 PDF 文件测试

### OCR 提取失败或内容为空
**可能原因**：
1. PDF 图片质量太低
2. PDF 使用了不支持的字体或编码
3. Tesseract 配置不正确

**解决方法**：
1. 提高 OCR DPI：`OCR_DPI=600`
2. 检查 TESSDATA_PREFIX 环境变量
3. 尝试其他 OCR 语言配置

### 文件服务连接失败
**原因**：文件服务未启动
**影响**：无影响，自动降级到本地存储（节省 6 秒重试时间）
**解决**：如需使用文件服务，启动 file-service
