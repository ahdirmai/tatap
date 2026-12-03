import { createInertiaApp } from '@inertiajs/react'
import { createRoot } from 'react-dom/client'

const pages = import.meta.glob('./pages/**/*.tsx')

createInertiaApp({
  title: (title) => (title ? `${title} · TATAP` : 'TATAP'),
  resolve: (name) => {
    const page = pages[`./pages/${name}.tsx`]
    if (!page) {
      // Screen routes stay unregistered until SPEC-02 is accepted; fail loudly
      // instead of rendering an invented page.
      throw new Error(`Inertia page "${name}" is not implemented.`)
    }
    return page()
  },
  setup({ el, App, props }) {
    createRoot(el).render(<App {...props} />)
  },
})
