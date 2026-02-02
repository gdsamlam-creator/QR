# 二维码生成器工具集

基于 Vite + React + TypeScript + Tailwind CSS 构建的二维码生成器工具集。

## 功能模块

1. **派工二维码生成器** - 生成工作派工二维码，支持语音输入
2. **员工二维码生成器** - 批量导入员工信息生成二维码
3. **批量导入生成器** - 从 Excel 批量导入派工信息生成二维码
4. **实际任务工时计算器** - 计算实际任务工时

## 安装依赖

首先确保已安装 [Node.js](https://nodejs.org/) (推荐 18.x 或更高版本)。

```bash
npm install
```

## 运行开发服务器

```bash
npm run dev
```

然后在浏览器中打开 http://localhost:5173

## 构建生产版本

```bash
npm run build
```

构建后的文件将输出到 `dist` 目录。

## 预览生产构建

```bash
npm run preview
```

## 依赖说明

- **react** - React 框架
- **xlsx** - Excel 文件读写
- **jszip** - ZIP 文件生成
- **file-saver** - 文件下载
- **tailwindcss** - CSS 框架
- **typescript** - TypeScript 支持
- **vite** - 构建工具
