import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'

import { BookingSection, monthGrid } from './BookingSection'

const services = [
  { id: 's1', title: 'Baden & Föhnen' },
  { id: 's2', title: 'Schneiden' },
]

const days = [
  {
    date: '2027-01-05',
    slots: [
      { time: '09:00', available: false },
      { time: '14:00', available: true },
    ],
  },
  {
    date: '2027-01-07',
    slots: [
      { time: '09:00', available: true },
      { time: '14:00', available: true },
    ],
  },
]

const ok = (body: unknown, status = 200) => ({
  ok: status < 300,
  status,
  json: async () => body,
})

describe('monthGrid', () => {
  it('starts weeks on Monday', () => {
    const grid = monthGrid('2027-01') // 1 January 2027 is a Friday
    expect(grid.slice(0, 5)).toEqual([null, null, null, null, '2027-01-01'])
    expect(grid.at(-1)).toBe('2027-01-31')
  })
})

describe('BookingSection', () => {
  const fetchMock = vi.fn()

  beforeEach(() => {
    fetchMock.mockReset()
    vi.stubGlobal('fetch', fetchMock)
  })
  afterEach(() => vi.unstubAllGlobals())

  async function chooseSlot(user: ReturnType<typeof userEvent.setup>) {
    await user.click(await screen.findByRole('button', { name: 'Dienstag, 5. Januar 2027' }))
    const times = screen.getByRole('group', { name: 'Uhrzeit' })
    expect(within(times).getByRole('button', { name: /09:00/ })).toBeDisabled()
    // The only free time is preselected
    expect(within(times).getByRole('button', { name: /14:00/ })).toHaveAttribute(
      'aria-pressed',
      'true',
    )
  }

  async function fill(user: ReturnType<typeof userEvent.setup>) {
    await user.type(screen.getByLabelText(/^Name/), 'Anna')
    await user.type(screen.getByLabelText(/^Rasse/), 'Pudel')
    await user.type(screen.getByLabelText(/^E-Mail/), 'anna@example.de')
    await user.type(screen.getByLabelText(/^Telefon/), '0171 1234567')
    await user.click(screen.getByRole('checkbox', { name: 'Schneiden' }))
  }

  it('shows free days and books a slot', async () => {
    fetchMock.mockResolvedValueOnce(ok({ enabled: true, days }))
    fetchMock.mockResolvedValueOnce(ok({ ok: true }, 201))
    const user = userEvent.setup()
    render(<BookingSection heading="Termin buchen" services={services} />)

    expect(await screen.findByText('Januar 2027')).toBeInTheDocument()
    expect(
      screen.getByRole('button', { name: 'Mittwoch, 6. Januar 2027, nicht verfügbar' }),
    ).toBeDisabled()
    await chooseSlot(user)
    await fill(user)
    await user.click(screen.getByRole('button', { name: /Termin anfragen/ }))

    expect(await screen.findByText('Vielen Dank für deine Anfrage!')).toBeInTheDocument()
    expect(screen.getByText('Dienstag, 5. Januar 2027 um 14:00 Uhr')).toBeInTheDocument()
    const [url, init] = fetchMock.mock.calls[1]
    expect(url).toBe('/api/appointments/book')
    expect(JSON.parse(init.body)).toMatchObject({
      date: '2027-01-05',
      time: '14:00',
      name: 'Anna',
      breed: 'Pudel',
      services: ['s2'],
    })
  })

  it('validates before sending', async () => {
    fetchMock.mockResolvedValueOnce(ok({ enabled: true, days }))
    const user = userEvent.setup()
    render(<BookingSection services={services} />)
    await user.click(await screen.findByRole('button', { name: /Termin anfragen/ }))
    expect(screen.getByText('Bitte einen Termin wählen.')).toBeInTheDocument()
    expect(screen.getByText('Bitte mindestens eine Leistung wählen.')).toBeInTheDocument()
    expect(fetchMock).toHaveBeenCalledTimes(1)
  })

  it('reloads the calendar when the slot was taken meanwhile', async () => {
    fetchMock.mockResolvedValueOnce(ok({ enabled: true, days }))
    fetchMock.mockResolvedValueOnce(
      ok({ message: 'Dieser Termin ist leider schon vergeben.' }, 409),
    )
    fetchMock.mockResolvedValueOnce(ok({ enabled: true, days }))
    const user = userEvent.setup()
    render(<BookingSection services={services} />)
    await chooseSlot(user)
    await fill(user)
    await user.click(screen.getByRole('button', { name: /Termin anfragen/ }))

    expect(await screen.findByRole('alert')).toHaveTextContent('schon vergeben')
    expect(fetchMock).toHaveBeenCalledTimes(3)
  })

  it('falls back to the phone number without free slots', async () => {
    fetchMock.mockResolvedValueOnce(ok({ enabled: false, days: [] }))
    render(<BookingSection services={services} phone="+49 171 1234567" />)
    expect(await screen.findByText(/Onlinebuchung ist gerade nicht verfügbar/)).toBeInTheDocument()
    expect(screen.getByRole('link', { name: '+49 171 1234567' })).toHaveAttribute(
      'href',
      'tel:+491711234567',
    )
  })
})
