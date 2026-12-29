import { formatSlot } from './dates'

export type AppointmentMail = {
  date: string
  time: string
  name: string
  email: string
  phone: string
  breed: string
  services: string[]
  message?: string | null
}

export type SalonMail = {
  name: string
  phone?: string | null
  email?: string | null
  address?: string | null
}

export type Mail = { subject: string; text: string; html: string }

const escape = (value: string) =>
  value.replace(
    /[&<>"']/g,
    (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!,
  )

/** Paragraphs separated by blank lines; single newlines become <br> */
function toMail(subject: string, paragraphs: (string | null | false | undefined)[]): Mail {
  const parts = paragraphs.filter((p): p is string => Boolean(p))
  const text = parts.join('\n\n')
  const html = parts.map((p) => `<p>${escape(p).replace(/\n/g, '<br>')}</p>`).join('\n')
  return {
    subject,
    text,
    html: `<div style="font-family:Arial,sans-serif;font-size:15px;line-height:1.5;color:#2a1638">${html}</div>`,
  }
}

function details(a: AppointmentMail): string {
  return [
    `Termin: ${formatSlot(a.date, a.time)}`,
    `Leistungen: ${a.services.join(', ') || '–'}`,
    `Rasse: ${a.breed}`,
    `Name: ${a.name}`,
    `Telefon: ${a.phone}`,
    `E-Mail: ${a.email}`,
    a.message ? `Nachricht: ${a.message}` : null,
  ]
    .filter(Boolean)
    .join('\n')
}

function signature(salon: SalonMail): string {
  return [
    'Liebe Grüße',
    salon.name,
    salon.address,
    salon.phone ? `Telefon: ${salon.phone}` : null,
    salon.email ? `E-Mail: ${salon.email}` : null,
  ]
    .filter(Boolean)
    .join('\n')
}

const contactHint = (salon: SalonMail) =>
  salon.phone
    ? `Falls du Fragen hast oder den Termin nicht wahrnehmen kannst, ruf uns bitte an: ${salon.phone}.`
    : 'Falls du Fragen hast oder den Termin nicht wahrnehmen kannst, antworte einfach auf diese E-Mail.'

/** To the salon when a customer requests a slot */
export function salonNotification(a: AppointmentMail, adminUrl: string): Mail {
  return toMail(`Neue Terminanfrage: ${formatSlot(a.date, a.time)}`, [
    `${a.name} hat einen Termin angefragt. Bitte bestätige oder lehne die Anfrage im Backend ab.`,
    details(a),
    `Zur Anfrage: ${adminUrl}`,
  ])
}

/** To the customer right after the request */
export function requestReceived(a: AppointmentMail, salon: SalonMail): Mail {
  return toMail(`Deine Terminanfrage bei ${salon.name}`, [
    `Hallo ${a.name},`,
    'vielen Dank für deine Terminanfrage! Wir prüfen sie und schicken dir so schnell wie möglich eine Bestätigung. Erst mit dieser Bestätigung ist der Termin verbindlich gebucht.',
    details(a),
    contactHint(salon),
    signature(salon),
  ])
}

/** To the customer when the salon confirms */
export function appointmentConfirmed(a: AppointmentMail, salon: SalonMail): Mail {
  return toMail(`Termin bestätigt: ${formatSlot(a.date, a.time)}`, [
    `Hallo ${a.name},`,
    `wir freuen uns auf dich und deinen Hund! Dein Termin am ${formatSlot(a.date, a.time)} ist hiermit bestätigt.`,
    salon.address ? `Adresse: ${salon.address}` : null,
    details(a),
    contactHint(salon),
    signature(salon),
  ])
}

/** To the customer when the salon rejects a request */
export function appointmentRejected(a: AppointmentMail, salon: SalonMail): Mail {
  return toMail(`Deine Terminanfrage bei ${salon.name}`, [
    `Hallo ${a.name},`,
    `leider können wir deinen Wunschtermin am ${formatSlot(a.date, a.time)} nicht anbieten. Wähle gern einen anderen Termin auf unserer Website oder melde dich bei uns, dann finden wir gemeinsam einen passenden.`,
    signature(salon),
  ])
}

/** To the customer when a confirmed appointment is cancelled */
export function appointmentCancelled(a: AppointmentMail, salon: SalonMail): Mail {
  return toMail(`Termin abgesagt: ${formatSlot(a.date, a.time)}`, [
    `Hallo ${a.name},`,
    `dein Termin am ${formatSlot(a.date, a.time)} wurde abgesagt. Wenn du einen neuen Termin möchtest, buche gern online oder melde dich bei uns.`,
    signature(salon),
  ])
}
