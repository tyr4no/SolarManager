import { defineConfig } from '@playwright/test'
export default defineConfig({
  testDir: './tests',
  testMatch: '**/*.spec.ts',
  workers: 1,
  timeout: 90000,
  use: {
    baseURL: 'http://127.0.0.1:3180',
    channel: process.env.PW_BROWSER || 'chrome',
    screenshot: 'only-on-failure',
  },
  webServer: [
    { command: 'node --import tsx tests/api.ts', url: 'http://127.0.0.1:54329/ready' },
    {
      command: 'node node_modules/next/dist/bin/next start -H 127.0.0.1 -p 3180',
      url: 'http://127.0.0.1:3180/login',
      env: { SHOP_SUPABASE_URL: 'http://127.0.0.1:54329', SHOP_SUPABASE_PUBLISHABLE_KEY: 'local-test' },
    },
  ],
})
