/** Explains in the page editor where the booking block gets its data from */
export function BookingBlockHint() {
  return (
    <p style={{ margin: 0, color: 'var(--theme-elevation-600)' }}>
      Zeigt den Buchungskalender mit Formular. Wochentage, Uhrzeiten und Sperrtage stellst du unter
      „Terminbuchung → Buchungseinstellungen“ ein, die auswählbaren Leistungen kommen aus
      „Leistungen“. Anfragen findest du unter „Terminbuchung → Termine“.
    </p>
  )
}
