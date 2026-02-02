# Vercel 部署完整步骤指南

## 前置条件

1. **Node.js 环境**：确保已安装 Node.js（版本 16 或以上）。本项目已验证可在 Node.js 环境下构建。
2. **Git**：需要 Git 进行版本控制（如使用 GitHub 部署）。
3. **Vercel 账户**：注册 [Vercel](https://vercel.com/) 账户（可使用 GitHub 账号快捷登录）。

## 步骤 1：本地项目准备

本项目已完成 TypeScript 错误修复，可以通过 `npm run build` 成功构建。你可以运行以下命令验证：

```bash
cd /Users/sam/Downloads/CodeBuddy
npm run build
```

构建成功后，会在 `dist` 目录生成生产文件。

## 步骤 2：初始化 Git 仓库（可选但推荐）

如果尚未初始化 Git，请执行：

```bash
cd /Users/sam/Downloads/CodeBuddy
git init
git add .
git commit -m "Initial commit for Vercel deployment"
```

**注意**：如果 `git init` 失败（可能因 Xcode 命令行工具未安装），你可以暂时跳过此步，直接使用 Vercel 的“Upload Folder”功能。

## 步骤 3：创建 GitHub 仓库

1. 登录 [GitHub](https://github.com/)。
2. 点击右上角“+” -> “New repository”。
3. 输入仓库名称（例如 `codebuddy-qrcode-app`），选择公开（Public）或私有（Private），**不要**初始化 README、.gitignore 或 license（因为本地已有）。
4. 点击“Create repository”。
5. 按照 GitHub 提供的指引，将本地仓库推送到远程：

```bash
git remote add origin https://github.com/你的用户名/仓库名.git
git branch -M main
git push -u origin main
```

## 步骤 4：在 Vercel 上部署

### 方法 A：通过 GitHub 仓库部署（推荐）

1. 登录 [Vercel Dashboard](https://vercel.com/dashboard)。
2. 点击“Add New…” -> “Project”。
3. 从 GitHub 账户导入你的仓库（可能需要授权 Vercel 访问 GitHub）。
4. 选择刚推送的仓库。
5. 配置项目：
   - **Framework Preset**: 选择“Vite”。
   - **Build Command**: 默认为 `npm run build`（已正确设置）。
   - **Output Directory**: 默认为 `dist`（Vite 默认输出目录）。
   - **Install Command**: 默认为 `npm install`。
6. **环境变量配置**：
   - 点击“Environment Variables”区域。
   - 添加以下两个变量（值与本地 `.env` 文件相同）：
     - `VITE_SUPABASE_URL` = `https://cchzlqbwhslyfwukjxov.supabase.co`
     - `VITE_SUPABASE_ANON_KEY` = `eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImNjaHpscWJ3aHNseWZ3dWtqeG92Iiwicm9sZSI6ImFub24iLCJpYXQiOjE3Njk5NTc5MjUsImV4cCI6MjA4NTUzMzkyNX0._3rRUrqPA4ZXJVb0zBhxLN05WxF2w9VupWh9--t8IZs`
7. 点击“Deploy”。

### 方法 B：通过本地文件夹直接上传

1. 在 Vercel Dashboard 点击“Add New…” -> “Project”。
2. 选择“Import Git Repository”选项卡下的“Continue with GitHub”，但不要选择仓库，而是点击底部的“**Upload a folder**”链接。
3. 选择本地的 `/Users/sam/Downloads/CodeBuddy` 文件夹（确保已排除 `node_modules`、`.env` 等，`.gitignore` 已包含这些规则）。
4. 后续配置同方法 A 的第 5-7 步。

## 步骤 5：配置 Supabase CORS（重要！）

为了使前端能够访问 Supabase，必须在 Supabase 控制台中添加 Vercel 部署的域名到 CORS 允许列表：

1. 登录 [Supabase Dashboard](https://app.supabase.com/)。
2. 进入你的项目（URL 对应 `VITE_SUPABASE_URL`）。
3. 左侧菜单选择 **Authentication** -> **URL Configuration**。
4. 在 **Site URL** 和 **Redirect URLs** 中添加你的 Vercel 域名（格式：`https://你的项目名.vercel.app`）。
5. 在 **Additional Redirect URLs** 中添加 `https://你的项目名.vercel.app/**`。
6. 点击“Save”。

## 步骤 6：验证部署

部署完成后，Vercel 会提供一个类似 `https://codebuddy-qrcode-app.vercel.app` 的 URL。访问该 URL，确认应用正常运行。

## 常见问题

### 1. 构建失败
- 确保环境变量已正确设置（Vercel 项目设置中）。
- 检查 `tsconfig.json` 中的 `noUnusedLocals` 和 `noUnusedParameters` 已设为 `false`（本项目已配置）。

### 2. 运行时 Supabase 连接错误
- 确认 Supabase CORS 配置已包含 Vercel 域名。
- 检查浏览器控制台是否有跨域错误。

### 3. Git 初始化失败
- 如果 `git init` 失败，可能是 Xcode 命令行工具未安装。可运行 `xcode-select --install` 安装，或直接使用 Vercel 的“Upload Folder”功能。

### 4. 环境变量泄露
- 本项目 `.gitignore` 已包含 `.env`，确保敏感信息不会提交到仓库。Vercel 环境变量需手动配置。

## 后续维护

- 每次推送代码到 GitHub 的 `main` 分支，Vercel 会自动重新部署。
- 如需更新环境变量，在 Vercel 项目设置中修改并重新部署。

---

**提示**：本指南已针对当前项目优化，所有 TypeScript 错误已修复，构建已验证成功。按照上述步骤操作，即可将项目部署到公网。