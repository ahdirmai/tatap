import { existsSync, readFileSync } from 'node:fs'
import { join } from 'node:path'

// Contract agreed with BE in DEVELOPER_GUIDE.md ("Inertia mount contract").
// The Blade root, Vite entries, and page glob must stay in sync across the
// separate FE and BE branches, or the merged app silently breaks at runtime.
// Vitest runs from the repository root.
describe('Laravel mount contract', () => {
  it('keeps the Blade root on the agreed Vite and Inertia directives', () => {
    const blade = readFileSync(join(process.cwd(), 'resources/views/app.blade.php'), 'utf8')

    expect(blade).toContain('@viteReactRefresh')
    expect(blade).toContain("@vite(['resources/css/app.css', 'resources/js/app.tsx'])")
    expect(blade).toContain('@inertiaHead')
    expect(blade).toContain('@inertia')
  })

  it('resolves pages from resources/js/pages and fails loudly for unknown names', () => {
    const entry = readFileSync(join(process.cwd(), 'resources/js/app.tsx'), 'utf8')

    expect(entry).toContain("import.meta.glob('./pages/**/*.tsx')")
    expect(entry).toContain('is not implemented')
  })

  it('has no registered page until SPEC-02 accepts the route map', () => {
    expect(existsSync(join(process.cwd(), 'resources/js/pages'))).toBe(false)
  })
})
