/**
 * Canonical Legal Entity & Data Controller Metadata for SEVEN ROCKS GmbH.
 *
 * Single source of truth across /privacy, /datenschutz, /impressum,
 * LoginView compliance modals, /retention, and DocumentGeneratorView.
 *
 * Registry fields marked with [TO BE INSERTED: ...] could not be verified
 * from repository records and must be completed by Legal / Management before
 * public launch under § 5 ECG and § 14 UGB.
 */
export const LEGAL_ENTITY = {
  legalName: 'SEVEN ROCKS GmbH',
  brandName: 'Seven Rocks Vienna',
  streetAddress: 'Laaer Berg Straße 47A',
  postalCode: '1100',
  city: 'Wien',
  country: 'Austria',
  fullAddress: 'Laaer Berg Straße 47A, 1100 Wien, Austria',
  uidNr: 'ATU83575105',
  firmenbuchnummer: '[TO BE INSERTED: Firmenbuchnummer / Commercial Register No.]',
  firmenbuchgericht: '[TO BE INSERTED: Handelsgericht Wien]',
  businessPurpose: 'Furnished Residential Co-Living & Serviced Apartment Operations',
  chamberMembership: '[TO BE INSERTED: Wirtschaftskammer Wien (WKO) / Trade Authority]',
  phone: '[TO BE INSERTED: Verified Austrian Contact Phone]',
  generalEmail: 'info@sevenrocksvienna.com',
  salesEmail: 'sales@sevenrocksvienna.com',
  privacyEmail: 'privacy@sevenrocksvienna.com',
  privacyContactLabel: 'Privacy Contact / Data Protection Team',
  privacyVersion: 'v1.1',
  privacyEffectiveDate: '2026-12-05',
  lastUpdatedDisplay: 'December 5, 2026',
  lastUpdatedDisplayDe: '5. Dezember 2026',
  dsb: {
    name: 'Österreichische Datenschutzbehörde (DSB)',
    address: 'Barichgasse 40–42, 1030 Wien, Austria',
    email: 'dsb@dsb.gv.at',
    web: 'https://www.dsb.gv.at',
  },
  bank: {
    name: 'ERSTE BANK DER OESTERREICHISCHEN SPARKASSEN AG',
    accountName: 'SEVEN ROCKS GmbH',
    iban: 'AT552011185792653900',
    bic: 'GIBAATWWXXX',
  },
} as const;
