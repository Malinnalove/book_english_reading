# DeepSeek 句子翻译配置说明

这个项目已经接入了 DeepSeek API，用于“存句子”时自动翻译英文句子并保存到句子备注（`note`）。

## 1. 填写配置

在项目根目录的 `local.env` 中填写以下内容（你自己填 key 和模型名）：

```env
VITE_DEEPSEEK_API_KEY=请填写你的DeepSeek_API_Key
VITE_DEEPSEEK_MODEL=请填写模型名(例如 deepseek-chat)
VITE_DEEPSEEK_BASE_URL=https://api.deepseek.com
```

说明：
- `VITE_DEEPSEEK_API_KEY`：必填。
- `VITE_DEEPSEEK_MODEL`：必填，常用为 `deepseek-chat`。
- `VITE_DEEPSEEK_BASE_URL`：一般保持默认 `https://api.deepseek.com`。

## 2. 重启开发服务

保存 `local.env` 后，重启前端：

```bash
npm run dev
```

## 3. 使用方式

在 PDF/EPUB 阅读页中：
1. 选中句子（或点击单词后弹出气泡）。
2. 点击 `💬 存句子`。
3. 系统会先调用 DeepSeek 翻译，再保存句子。
4. 在右侧 `Sentences` 面板中可看到原句和译文。

## 4. 常见问题

- 报错 `Missing VITE_DEEPSEEK_API_KEY`：
  - 说明 `local.env` 没填或变量名写错。
- 报错 `DeepSeek API request failed`：
  - 检查 key 是否有效、网络是否可访问、`VITE_DEEPSEEK_BASE_URL` 是否正确。
- 点击“存句子”后没有译文：
  - 查看气泡中的错误提示（会显示 API 返回错误）。

## 5. 安全提示

当前是前端直连 API，Key 会出现在浏览器请求中。  
生产环境建议改为后端代理转发（前端只请求你自己的后端）。
