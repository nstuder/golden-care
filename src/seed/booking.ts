/** Booking section of the contact page (seed and migration) */
export const bookingBlock = {
  blockType: 'booking' as const,
  eyebrow: 'Online buchen',
  heading: 'Termin buchen',
  intro:
    'Wähle einen freien Termin und erzähl uns kurz von deinem Hund. Wir bestätigen dir den Termin per E-Mail.',
}

/** Texts of the general contact form below the booking (seed and migration) */
export const contactFormBlock = {
  blockType: 'formBlock' as const,
  eyebrow: 'Schreib uns',
  heading: 'Fragen? Schreib uns',
  intro:
    'Du hast eine Frage zu unseren Leistungen oder findest keinen passenden Termin? Schreib uns – wir melden uns schnell bei dir.',
}

/** Sample texts of the contact form section before the booking existed */
export const oldContactFormTexts = {
  heading: 'Termin anfragen',
  intro: 'Erzähl uns kurz von deinem Hund. Wir melden uns mit einem Terminvorschlag.',
}

/** Sample texts that mentioned the old contact form, with their replacements */
export const bookingTextUpdates: [string, string][] = [
  [
    'Ruf an, schreib uns auf WhatsApp oder nutze das Formular – wir finden gemeinsam einen passenden Termin.',
    'Buch deinen Termin direkt online, ruf an oder schreib uns auf WhatsApp – wir freuen uns auf dich und deinen Hund.',
  ],
  [
    'Am einfachsten telefonisch, per WhatsApp oder über das Kontaktformular. Bitte sag Termine mindestens 24 Stunden im Voraus ab.',
    'Am einfachsten online über unseren Buchungskalender – wir bestätigen dir den Termin per E-Mail. Natürlich geht es auch telefonisch, per WhatsApp oder über das Kontaktformular. Bitte sag Termine mindestens 24 Stunden im Voraus ab.',
  ],
]
