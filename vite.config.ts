import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

// BASE_PATH is "/braindump/" for GitHub Pages; "./" works for Capacitor and local dev.
export default defineConfig({
  base: process.env.BASE_PATH ?? './',
  plugins: [react()],
})
