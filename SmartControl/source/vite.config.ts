import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import { viteSingleFile } from 'vite-plugin-singlefile'

// npm run dev   → 本地开发服务器，自动打开浏览器
// npm run build → dist/index.html：脚本和样式全部内联的单个文件，双击即可打开
export default defineConfig({
  base: './',
  plugins: [react(), tailwindcss(), viteSingleFile()],
  server: { port: 5173, open: true },
})
