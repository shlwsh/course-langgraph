# OCR 配置指南

## 概述

Kreuzberg 已集成到知识服务中，用于智能文档提取。对于扫描版 PDF（无文本层），需要配置 OCR 后端。

## 当前状态

- ✅ Kreuzberg 已安装并集成
- ✅ 可以处理有文本层的 PDF
- ⚠️ 扫描版 PDF 需要配置 Tesseract OCR

## 安装 Tesseract OCR

### Windows

#### 方法 1：使用 Chocolatey（推荐）

```powershell
# 安装 Chocolatey（如果未安装）
Set-ExecutionPolicy Bypass -Scope Process -Force
[System.Net.ServicePointManager]::SecurityProtocol = [System.Net.ServicePointManager]::SecurityProtocol -bor 3072
iex ((New-Object System.Net.WebClient).DownloadString('https://community.chocolatey.org/install.ps1'))

# 安装 Tesseract
choco install tesseract

# 安装中文语言包
choco install tesseract-language-chi-sim
```

#### 方法 2：手动安装

1. **下载安装包**：
   - 访问：https://github.com/UB-Mannheim/tesseract/wiki
   - 下载最新版本的 `.exe` 安装包（推荐 5.x 版本）

2. **安装时选择语言包**：
   - ✅ English (eng)
   - ✅ Chinese - Simplified (chi_sim)
   - ✅ Chinese - Traditional (chi_tra) - 可选

3. **设置环境变量**：
   ```powershell
   # 临时设置（当前会话）
   $env:Path += ";C:\Program Files\Tesseract-OCR"
   $env:TESSDATA_PREFIX = "C:\Program Files\Tesseract-OCR\tessdata"
   
   # 永久设置（需要管理员权限）
   [System.Environment]::SetEnvironmentVariable('Path', $env:Path + ';C:\Program Files\Tesseract-OCR', 'Machine')
   [System.Environment]::SetEnvironmentVariable('TESSDATA_PREFIX', 'C:\Program Files\Tesseract-OCR\tessdata', 'Machine')
   ```

4. **验证安装**：
   ```powershell
   # 重启终端后执行
   tesseract --version
   tesseract --list-langs
   ```

### macOS

#### 方法 1：使用 Homebrew（推荐）

```bash
# 安装 Homebrew（如果未安装）
/bin/bash -c "$(curl -fsSL https://raw.githubusercontent.com/Homebrew/install/HEAD/install.sh)"

# 安装 Tesseract
brew install tesseract

# 安装中文语言包
brew install tesseract-lang
```

#### 方法 2：使用 MacPorts

```bash
# 安装 Tesseract
sudo port install tesseract

# 安装中文语言包
sudo port install tesseract-chi-sim
sudo port install tesseract-chi-tra
```

#### 配置环境变量

```bash
# 添加到 ~/.zshrc 或 ~/.bash_profile
export TESSDATA_PREFIX=/opt/homebrew/share/tessdata  # Apple Silicon
# 或
export TESSDATA_PREFIX=/usr/local/share/tessdata     # Intel Mac

# 使配置生效
source ~/.zshrc  # 或 source ~/.bash_profile
```

#### 验证安装

```bash
tesseract --version
tesseract --list-langs
```

### Linux

#### Ubuntu / Debian

```bash
# 更新包列表
sudo apt update

# 安装 Tesseract
sudo apt install tesseract-ocr

# 安装中文语言包
sudo apt install tesseract-ocr-chi-sim
sudo apt install tesseract-ocr-chi-tra

# 安装所有语言包（可选）
sudo apt install tesseract-ocr-all
```

#### CentOS / RHEL / Fedora

```bash
# CentOS/RHEL 需要先启用 EPEL 仓库
sudo yum install epel-release

# 安装 Tesseract
sudo yum install tesseract

# 或使用 dnf（Fedora）
sudo dnf install tesseract

# 安装中文语言包
sudo yum install tesseract-langpack-chi-sim
sudo yum install tesseract-langpack-chi-tra
```

#### Arch Linux

```bash
# 安装 Tesseract
sudo pacman -S tesseract

# 安装中文语言包
sudo pacman -S tesseract-data-chi_sim
sudo pacman -S tesseract-data-chi_tra
```

#### 从源码编译（所有 Linux 发行版）

```bash
# 安装依赖
sudo apt install -y automake ca-certificates g++ git libtool libleptonica-dev make pkg-config

# 克隆仓库
git clone https://github.com/tesseract-ocr/tesseract.git
cd tesseract

# 编译安装
./autogen.sh
./configure
make
sudo make install
sudo ldconfig

# 下载语言包
cd /usr/local/share/tessdata
sudo wget https://github.com/tesseract-ocr/tessdata/raw/main/eng.traineddata
sudo wget https://github.com/tesseract-ocr/tessdata/raw/main/chi_sim.traineddata
```

#### 配置环境变量（Linux）

```bash
# 添加到 ~/.bashrc 或 ~/.zshrc
export TESSDATA_PREFIX=/usr/share/tesseract-ocr/5/tessdata  # Ubuntu/Debian
# 或
export TESSDATA_PREFIX=/usr/local/share/tessdata            # 从源码编译

# 使配置生效
source ~/.bashrc
```

#### 验证安装（Linux）

```bash
tesseract --version
tesseract --list-langs
```

## Docker 部署

如果使用 Docker 部署，可以使用包含 Tesseract 的镜像：

### Dockerfile 示例

```dockerfile
FROM oven/bun:latest

# 安装 Tesseract OCR
RUN apt-get update && apt-get install -y \
    tesseract-ocr \
    tesseract-ocr-chi-sim \
    tesseract-ocr-chi-tra \
    && rm -rf /var/lib/apt/lists/*

# 设置环境变量
ENV TESSDATA_PREFIX=/usr/share/tesseract-ocr/5/tessdata

# 复制应用代码
WORKDIR /app
COPY . .

# 安装依赖
RUN bun install

# 启动服务
CMD ["bun", "run", "start"]
```

### docker-compose.yml 示例

```yaml
version: '3.8'

services:
  knowledge-service:
    build: .
    environment:
      - TESSDATA_PREFIX=/usr/share/tesseract-ocr/5/tessdata
      - OCR_LANGUAGE=eng+chi_sim
      - OCR_DPI=300
    volumes:
      - ./data:/app/data
    ports:
      - "8912:8912"
```

## 验证安装

运行测试脚本验证 OCR 功能：

```bash
# 测试 Kreuzberg 解析
bun run test-kreuzberg-parsing.ts
```

成功输出示例：
```
✅ 解析成功！

基本信息:
- 内容长度: 5234 字符
- 页数: 14
- 字数: 1823
- 章节数: 14
```

## 配置选项

在项目根目录的 `.env` 文件中添加（可选）：

```env
# OCR 配置
TESSDATA_PREFIX=/usr/share/tesseract-ocr/5/tessdata  # Linux
# TESSDATA_PREFIX=/opt/homebrew/share/tessdata       # macOS (Apple Silicon)
# TESSDATA_PREFIX=C:/Program Files/Tesseract-OCR/tessdata  # Windows

# OCR 语言（多语言用 + 连接）
OCR_LANGUAGE=eng+chi_sim

# OCR DPI（影响质量和速度）
OCR_DPI=300

# 启用 OCR（默认自动检测）
ENABLE_OCR=true
```

## 性能优化

### DPI 设置

| DPI | 质量 | 速度 | 适用场景 |
|-----|------|------|----------|
| 150 | 低 | 快 | 预览、草稿 |
| 300 | 中 | 中 | 标准文档（推荐） |
| 600 | 高 | 慢 | 高质量扫描、小字体 |

### 语言选择

| 配置 | 说明 | 适用场景 |
|------|------|----------|
| `eng` | 仅英文 | 英文文档 |
| `chi_sim` | 仅简体中文 | 中文文档 |
| `chi_tra` | 仅繁体中文 | 繁体中文文档 |
| `eng+chi_sim` | 中英混合 | 中英文混合文档（推荐） |

### 批量处理

对于大量文档，建议：
1. 使用批量上传接口
2. 设置合理的并发数（建议 2-4）
3. 监控系统资源使用

## 故障排除

### 问题 1：找不到 Tesseract

**错误信息**：
```
Error opening data file /usr/share/tessdata/eng.traineddata
Please make sure the TESSDATA_PREFIX environment variable is set
```

**解决方案**：

1. **确认 Tesseract 已安装**：
   ```bash
   which tesseract  # Linux/macOS
   where tesseract  # Windows
   ```

2. **查找 tessdata 目录**：
   ```bash
   # Linux
   find /usr -name tessdata 2>/dev/null
   
   # macOS
   find /opt /usr/local -name tessdata 2>/dev/null
   
   # Windows
   dir "C:\Program Files\Tesseract-OCR\tessdata" /s
   ```

3. **设置正确的环境变量**：
   ```bash
   export TESSDATA_PREFIX=/path/to/tessdata
   ```

### 问题 2：语言包缺失

**错误信息**：
```
Failed loading language 'chi_sim'
Tesseract couldn't load any languages!
```

**解决方案**：

1. **检查已安装的语言**：
   ```bash
   tesseract --list-langs
   ```

2. **手动下载语言包**：
   ```bash
   # 下载到 tessdata 目录
   cd $TESSDATA_PREFIX
   
   # 简体中文
   sudo wget https://github.com/tesseract-ocr/tessdata/raw/main/chi_sim.traineddata
   
   # 繁体中文
   sudo wget https://github.com/tesseract-ocr/tessdata/raw/main/chi_tra.traineddata
   
   # 英文
   sudo wget https://github.com/tesseract-ocr/tessdata/raw/main/eng.traineddata
   ```

3. **验证语言包**：
   ```bash
   ls -lh $TESSDATA_PREFIX/*.traineddata
   ```

### 问题 3：OCR 准确率低

**现象**：提取的文本有很多错误

**解决方案**：

1. **提高 DPI**：
   ```env
   OCR_DPI=600
   ```

2. **指定正确的语言**：
   ```env
   OCR_LANGUAGE=chi_sim  # 纯中文文档
   ```

3. **检查原始文档质量**：
   - 确保扫描清晰
   - 避免倾斜或模糊
   - 使用高分辨率扫描

### 问题 4：OCR 速度慢

**现象**：处理一个文档需要很长时间

**解决方案**：

1. **降低 DPI**：
   ```env
   OCR_DPI=150
   ```

2. **使用 GPU 加速**（需要 Python 环境）：
   - 安装 PaddleOCR 或 EasyOCR
   - 配置 GPU 支持
   - 速度可提升 5-10 倍

3. **优化系统资源**：
   - 增加内存分配
   - 使用 SSD 存储
   - 减少并发处理数

### 问题 5：内存不足

**错误信息**：
```
Out of memory when processing large PDF
```

**解决方案**：

1. **降低 DPI**：
   ```env
   OCR_DPI=150
   ```

2. **分页处理**：
   - 系统会自动按页处理
   - 避免一次加载整个文档

3. **增加系统内存**：
   - OCR 是内存密集型操作
   - 建议至少 4GB 可用内存

### 问题 6：权限问题（Linux/macOS）

**错误信息**：
```
Permission denied: /usr/share/tessdata
```

**解决方案**：

```bash
# 修复 tessdata 目录权限
sudo chmod -R 755 /usr/share/tesseract-ocr
sudo chown -R $USER:$USER ~/.tesseract  # 如果使用用户目录
```

## 替代方案

如果无法安装 Tesseract，可以考虑：

### 1. 云 OCR 服务

| 服务 | 优点 | 缺点 |
|------|------|------|
| Azure Computer Vision | 准确率高，支持多语言 | 需要付费，有网络延迟 |
| Google Cloud Vision | 功能强大，API 友好 | 需要付费，数据上传到云端 |
| AWS Textract | 支持表格提取 | 需要付费，配置复杂 |
| 百度 OCR | 中文识别好，有免费额度 | 需要注册，有调用限制 |

### 2. Python OCR 服务

部署独立的 Python OCR 服务：

```python
# ocr_service.py
from fastapi import FastAPI, File, UploadFile
from paddleocr import PaddleOCR
import uvicorn

app = FastAPI()
ocr = PaddleOCR(use_angle_cls=True, lang='ch')

@app.post("/ocr")
async def extract_text(file: UploadFile = File(...)):
    content = await file.read()
    result = ocr.ocr(content, cls=True)
    return {"text": result}

if __name__ == "__main__":
    uvicorn.run(app, host="0.0.0.0", port=8000)
```

### 3. 预处理文档

- 使用 Adobe Acrobat 添加文本层
- 使用在线工具转换（如 OCR.space）
- 重新扫描文档并启用 OCR

## 生产环境建议

### 1. 容器化部署

使用 Docker 确保环境一致性：
```bash
docker build -t knowledge-service .
docker run -p 8912:8912 knowledge-service
```

### 2. 监控和日志

- 监控 OCR 处理时间
- 记录失败的文档
- 设置告警阈值

### 3. 负载均衡

- 使用多个 OCR 实例
- 配置任务队列
- 实现重试机制

### 4. 缓存策略

- 缓存已处理的文档
- 使用内容哈希避免重复处理
- 定期清理缓存

## 下一步

配置完成后，系统将自动：

1. ✅ 检测 PDF 是否有文本层
2. ✅ 有文本层：直接提取（快速，< 1秒）
3. ✅ 无文本层：使用 OCR 提取（较慢，10-30秒/页）
4. ✅ 生成文档分块
5. ✅ 创建向量嵌入
6. ✅ 支持语义搜索

所有文档都会被正确处理并可用于 RAG 检索。

## 参考资源

- Tesseract 官方文档：https://tesseract-ocr.github.io/
- Kreuzberg 文档：https://docs.kreuzberg.dev/
- 语言包下载：https://github.com/tesseract-ocr/tessdata
- Docker 镜像：https://hub.docker.com/r/tesseractshadow/tesseract4re
