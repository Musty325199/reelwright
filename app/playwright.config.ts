import { defineConfig, devices } from '@playwright/test'
export default defineConfig({
  testDir: 'tests', reporter: 'line', workers: 4,
  use: { baseURL: 'http://localhost:4173', ...devices['iPhone 13'], viewport: { width: 390, height: 800 } },
  projects: [{ name: 'webkit', use: { browserName: 'webkit' } }],
  webServer: { command: 'npm run build && npx vite preview --port 4173', url: 'http://localhost:4173', reuseExistingServer: true, timeout: 120000 },
})
