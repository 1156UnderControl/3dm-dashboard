import { fireEvent, render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router'
import { describe, expect, it, vi } from 'vitest'

vi.mock('../../firebase', () => ({ auth: {}, db: {} }))
vi.mock('firebase/auth', () => ({ signOut: vi.fn() }))

import Sidebar from './Sidebar'
import AppShell from './AppShell'

const seasons = [{ id: 's1', name: 'REBUILT', year: 2027, status: 'active' as const, createdAt: 1 }]
const steps = [{ stepId: '1.2', status: 'concluido' as const, conclusion: '' }]
const renderSidebar = (extra: Partial<React.ComponentProps<typeof Sidebar>> = {}) => render(
  <MemoryRouter><Sidebar sid="s1" seasons={seasons} steps={steps} current="/s/s1/step/1.2" isAdmin={false} email="a@b.c" {...extra} /></MemoryRouter>)

describe('Sidebar', () => {
  it('lists stages and steps with status and marks the current one', () => {
    renderSidebar()
    const link = screen.getByRole('link', { name: /1\.2 Decomposição do jogo/ })
    expect(link).toHaveTextContent('(Concluído)')
    expect(link).toHaveAttribute('aria-current', 'page')
    expect(screen.getByRole('link', { name: /1\.4 Habilidades do robô/ })).not.toHaveAttribute('aria-current')
    expect(screen.getByText('1 · Análise do jogo')).toBeInTheDocument()
    expect(screen.queryByRole('link', { name: 'Membros' })).toBeNull()
  })
  it('admins see the admin links', () => {
    renderSidebar({ isAdmin: true })
    expect(screen.getByRole('link', { name: 'Membros' })).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Temporadas' })).toBeInTheDocument()
  })
  it('shows the emblem and the season', () => {
    renderSidebar()
    expect(document.querySelector('img[src="/emblem.svg"]')).not.toBeNull()
    expect(screen.getByLabelText('Temporada')).toHaveValue('s1')
  })
})

describe('AppShell', () => {
  it('menu sheet closes on navigation and Esc', async () => {
    render(<MemoryRouter initialEntries={['/s/s1']}>
      <AppShell sid="s1" seasons={seasons} steps={steps} isAdmin={false} email="a@b.c" title="Pipeline"><p>conteúdo</p></AppShell>
    </MemoryRouter>)
    await userEvent.click(screen.getByRole('button', { name: 'Abrir menu' }))
    const sheet = screen.getByRole('dialog', { name: 'Menu' })
    await userEvent.click(within(sheet).getByRole('link', { name: /1\.4 Habilidades do robô/ }))
    expect(screen.queryByRole('dialog', { name: 'Menu' })).toBeNull()
    await userEvent.click(screen.getByRole('button', { name: 'Abrir menu' }))
    fireEvent.keyDown(screen.getByRole('dialog', { name: 'Menu' }), { key: 'Escape' })
    expect(screen.queryByRole('dialog', { name: 'Menu' })).toBeNull()
    expect(screen.getByText('conteúdo')).toBeInTheDocument()
  })
})
