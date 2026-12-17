import { defineConfig } from "vite"
export default defineConfig({base:'./',server:{allowedHosts:['.preview.chatgpt.site'],hmr:false},build:{chunkSizeWarningLimit:1050}})
