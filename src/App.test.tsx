import { render, screen } from '@testing-library/react'
import { vi } from 'vitest'

vi.mock('./firebase', () => ({ auth: {}, db: {}, rtdb: {} }))
vi.mock('firebase/auth', () => ({
  GoogleAuthProvider: class {},
  signInWithPopup: vi.fn(),
  signOut: vi.fn(),
  onAuthStateChanged: (_a: unknown, cb: (u: unknown) => void) => { cb(null); return () => {} },
}))

import App from './App'

describe('App', () => {
  it('signed out: the login card with the team emblem', () => {
    render(<App />)
    expect(screen.getByRole('img', { name: 'Under Control 1156' })).toHaveAttribute('src', '/emblem.svg')
    expect(screen.getByRole('button', { name: 'Entrar com Google' })).toBeInTheDocument()
  })
})
