import * as structuredOpeningHours from './20261123_structured_opening_hours'
import * as privacyPolicy from './20261124_privacy_policy'
import * as germany from './20261125_germany'
import * as booking from './20261229_booking'

/** Run automatically on start in production (mongooseAdapter prodMigrations). */
export const migrations = [
  { name: '20261123_structured_opening_hours', ...structuredOpeningHours },
  { name: '20261124_privacy_policy', ...privacyPolicy },
  { name: '20261125_germany', ...germany },
  { name: '20261229_booking', ...booking },
]
