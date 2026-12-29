import { appointmentConfirmed, requestReceived, salonNotification } from './emails'

const appointment = {
  date: '2027-01-09',
  time: '09:00',
  name: 'Anna <Muster>',
  email: 'anna@example.de',
  phone: '0171 1',
  breed: 'Pudel',
  services: ['Baden', 'Schneiden'],
}
const salon = { name: 'Golden Care', phone: '+49 171 1234567', address: 'Marktplatz 1, 77933 Lahr' }

describe('booking e-mails', () => {
  it('tells the customer the request is not yet binding', () => {
    const mail = requestReceived(appointment, salon)
    expect(mail.subject).toBe('Deine Terminanfrage bei Golden Care')
    expect(mail.text).toContain('Samstag, 9. Januar 2027 um 09:00 Uhr')
    expect(mail.text).toContain('Erst mit dieser Bestätigung')
    expect(mail.html).toContain('Anna &lt;Muster&gt;')
    expect(mail.html).not.toContain('<Muster>')
  })

  it('links the salon to the request', () => {
    const mail = salonNotification(appointment, 'https://x.de/admin/collections/appointments/1')
    expect(mail.text).toContain('Leistungen: Baden, Schneiden')
    expect(mail.text).toContain('https://x.de/admin/collections/appointments/1')
  })

  it('confirms with the address', () => {
    expect(appointmentConfirmed(appointment, salon).text).toContain('Adresse: Marktplatz 1')
  })
})
