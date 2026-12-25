import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'

vi.mock('../../firebase', () => ({ db: {} }))
vi.mock('../../data/members', () => ({ addMember: vi.fn(async () => {}), removeMember: vi.fn() }))
vi.mock('../../data/hooks', () => ({ useMembers: () => ({ data: [], loading: false, error: null }) }))
vi.mock('../../auth/context', () => ({ useCurrentMember: () => ({ user: { email: 'a@b.c' } }) }))

import { addMember } from '../../data/members'
import Members from './Members'

describe('Members', () => {
  it('an e-mail without @ shows an error and is not added', async () => {
    render(<Members />)
    await userEvent.type(screen.getByLabelText('E-mail'), 'fulano')
    await userEvent.click(screen.getByRole('button', { name: 'Adicionar membro' }))
    expect(screen.getByRole('alert')).toHaveTextContent('E-mail inválido')
    expect(screen.getByLabelText('E-mail')).toHaveAttribute('aria-invalid', 'true')
    expect(addMember).not.toHaveBeenCalled()
  })
  it('a valid e-mail is added', async () => {
    render(<Members />)
    await userEvent.type(screen.getByLabelText('E-mail'), 'fulano@gmail.com')
    await userEvent.click(screen.getByRole('button', { name: 'Adicionar membro' }))
    expect(addMember).toHaveBeenCalledWith({}, 'fulano@gmail.com', 'member')
  })
})
