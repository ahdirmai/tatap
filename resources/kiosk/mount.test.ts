import { readFileSync } from 'node:fs'
import { join } from 'node:path'

describe('kiosk mount contract', () => {
  it('builds a separate Vite entry outside the Inertia app entry', () => {
    const vite = readFileSync(join(process.cwd(), 'vite.config.ts'), 'utf8')
    expect(vite).toContain("'resources/css/kiosk.css'")
    expect(vite).toContain("'resources/kiosk/main.tsx'")
  })

  it('serves a standalone kiosk blade without Inertia or CSRF', () => {
    const blade = readFileSync(join(process.cwd(), 'resources/views/kiosk.blade.php'), 'utf8')
    expect(blade).toContain('id="kiosk-root"')
    expect(blade).toContain("@vite(['resources/css/kiosk.css', 'resources/kiosk/main.tsx'])")
    expect(blade).not.toContain('@inertia')
    expect(blade).not.toContain('csrf-token')
    expect(blade).not.toContain('resources/js/app.tsx')
  })

  it('registers /kiosk outside the web middleware group', () => {
    const bootstrap = readFileSync(join(process.cwd(), 'bootstrap/app.php'), 'utf8')
    const thenBlock = bootstrap.slice(bootstrap.indexOf('then: function'))
    expect(thenBlock).toContain("Route::get('/kiosk', KioskPageController::class)")
  })
})
