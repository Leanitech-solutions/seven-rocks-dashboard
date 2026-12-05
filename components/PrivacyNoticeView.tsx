import React from 'react';
import Link from 'next/link';
import { LEGAL_ENTITY } from '../lib/legalEntity';
import { SevenRocksLogo } from './SevenRocksLogo';
import { LegalFooter } from './LegalFooter';

interface PrivacyNoticeSection {
  id: string;
  title: string;
  paragraphs: string[];
  bullets?: string[];
}

interface NoticeCopy {
  badge: string;
  title: string;
  subtitle: string;
  versionLabel: string;
  effectiveLabel: string;
  otherLangLabel: string;
  otherLangHref: string;
  impressumLabel: string;
  portalLabel: string;
  sections: PrivacyNoticeSection[];
  rightsTitle: string;
  rightsIntro: string;
  rightsList: string[];
  dsbTitle: string;
  dsbIntro: string;
}

const COPY: Record<'en' | 'de', NoticeCopy> = {
  en: {
    badge: 'GDPR Art. 13 & § 165(3) TKG 2021',
    title: 'Privacy Notice & Data Protection Information',
    subtitle: `Transparency notice for the ${LEGAL_ENTITY.brandName} Resident & Management Portal operated by ${LEGAL_ENTITY.legalName}.`,
    versionLabel: 'Notice Version',
    effectiveLabel: 'Effective Date',
    otherLangLabel: 'Deutsche Fassung (/datenschutz)',
    otherLangHref: '/datenschutz',
    impressumLabel: 'Impressum (§ 5 ECG)',
    portalLabel: 'Resident & Admin Portal',
    sections: [
      {
        id: 'controller',
        title: '1. Controller Identity & Privacy Contact (Art. 13(1)(a)–(b) GDPR)',
        paragraphs: [
          `The controller responsible for data processing within the meaning of the General Data Protection Regulation (GDPR) and the Austrian Data Protection Act (DSG) is ${LEGAL_ENTITY.legalName}, ${LEGAL_ENTITY.fullAddress} (UID-Nr.: ${LEGAL_ENTITY.uidNr}).`,
          `For all data protection inquiries, subject access requests, or objections, please reach our ${LEGAL_ENTITY.privacyContactLabel} at ${LEGAL_ENTITY.privacyEmail} (general inquiries: ${LEGAL_ENTITY.generalEmail}). Note: ${LEGAL_ENTITY.legalName} has not appointed a statutory Data Protection Officer under Art. 37 GDPR where not legally required; privacy inquiries are handled directly by the dedicated Privacy Contact / Management Compliance function.`,
        ],
      },
      {
        id: 'data-categories',
        title: '2. Categories of Personal Data Processed',
        paragraphs: [
          'Depending on your role (resident applicant, active resident, or authorized staff member), we process only the categories strictly needed for residential lease operations:',
        ],
        bullets: [
          'Identity & Contact Data: Full name, email address, phone number, nationality, date/age eligibility confirmation (14+), billing/home address, and emergency contact details.',
          'Tenancy & Financial Data: Assigned unit/room, lease start and move-out dates, monthly rent, deposits, add-on service selections, extension requests, and statutory invoices.',
          'Verification & Lease Documents: Signed lease agreements and identity/passport or visa documents uploaded during onboarding, stored privately and served only via authenticated authorization checks.',
          'Portal & Service Activity: Maintenance tickets, housekeeping requests, inspection checklists, resident portal notifications, and read-receipt timestamps.',
          'Suite Handover & Inspection Photography (§§ 12–13 DSG): Check-in and check-out condition photographs of apartment fixtures processed strictly for property handover and deposit settlement (excluding personal papers or unrelated individuals), accessible solely via authenticated proxy checks.',
          'Physical Facility Access / Building Security (§§ 12–13 DSG): Any on-site common-area or parking observation/RFID barrier systems operated at the premises are governed separately with visible physical signage and subject to Austrian DSG §§ 12–13 compliance.',
          'Technical Security & Access Audit Logs (§ 50 DSG): Authentication session tokens, role identifiers, and read/export audit logs of sensitive resident files.',
          'Important Notice Regarding Art. 9 GDPR Special Category Data: Please do NOT submit health information, medical records, biometric data, religious beliefs, or other Art. 9 special-category data in maintenance, housekeeping, or free-text support forms.',
        ],
      },
      {
        id: 'purposes-legal-bases',
        title: '3. Purposes, Legal Bases & Legitimate Interest Balancing (Art. 6 GDPR)',
        paragraphs: [
          'Every processing operation is tied to a documented legal basis under Art. 6(1) GDPR:',
        ],
        bullets: [
          'Contract Performance & Pre-Contractual Onboarding (Art. 6(1)(b) GDPR): Account registration, identity verification, digital lease onboarding, rent/service invoicing, housekeeping and maintenance ticket fulfillment, and contract extensions.',
          'Compliance with Legal Obligations (Art. 6(1)(c) GDPR): Statutory fiscal and accounting retention under the Austrian Federal Fiscal Code (§ 132 BAO) and Commercial Code (§§ 190, 212 UGB), tenancy registration compliance (Meldegesetz), and lawful GDPR/DSG rights responses.',
          'Legitimate Interests (Art. 6(1)(f) GDPR): Protecting resident accounts and uploaded ID files against unauthorized access, enforcing role-based access control (RBAC), maintaining tamper-evident § 50 DSG PII access logs, and defending legal claims. Balancing Test: Processing is limited to non-invasive server-side authorization checks and minimal log metadata (timestamp, actor identifier, action) with no behavioral profiling, cross-site tracking, or marketing.',
          'Consent (Art. 6(1)(a) GDPR): Where explicit consent is requested (for optional post-tenancy communication preferences), you may withdraw consent at any time under Art. 7(3) GDPR without affecting prior lawful processing.',
        ],
      },
      {
        id: 'cookies-storage',
        title: '4. Cookies, Local Storage & Terminal Equipment (§ 165(3) TKG 2021)',
        paragraphs: [
          'Under § 165(3) of the Austrian Telecommunications Act (TKG 2021) and the ePrivacy rules, we minimize terminal storage strictly to technical necessity:',
        ],
        bullets: [
          'Strictly Necessary Authentication Cookie (seven_rocks_session): Issued exclusively upon sign-in as an encrypted/signed HttpOnly cookie with SameSite=Lax and Path=/. Required solely to authenticate your active portal session and prevent cross-site request forgery. Because it is strictly necessary for the service explicitly requested by you, it is exempt from consent requirements under § 165(3) TKG 2021.',
          'No Analytics, Advertising, or Third-Party Tracking Cookies: We do not set advertising, retargeting, or behavioral analytics cookies.',
          'No Browser Profile Persistence & Zero Third-Party Font/CDN Fetches: We do not persist user profile JSON or PII in browser localStorage, and typography/UI assets are self-hosted directly from our application origin with zero calls to external Google Fonts or CDN trackers.',
        ],
      },
      {
        id: 'recipients-transfers',
        title: '5. Recipients, Sub-Processors & International Transfers (Chapter V GDPR)',
        paragraphs: [
          'We do not sell personal data. Personal data is shared strictly with authorized internal staff on a need-to-know RBAC basis, competent Austrian authorities where legally required, and vetted technical processors governed by Data Processing Agreements (Art. 28 GDPR):',
        ],
        bullets: [
          'Neon (Lakebase Postgres): Primary relational database hosting in EU region AWS Frankfurt (eu-central-1) with US corporate parent; governed by Art. 28 DPA and EU Standard Contractual Clauses (SCCs) for any support/corporate access.',
          'Cloudinary: Private cloud document storage for uploaded lease PDFs and identity verification files, accessed solely via authenticated server-side proxy routes; governed by DPA and Chapter V safeguards (EU SCCs / EU-US DPF where certified).',
          'Google Workspace (sevenrocksvienna.com): Corporate email correspondence with residents and vendors; governed by Google Cloud Data Processing Addendum and Chapter V EU SCCs / EU-US DPF.',
          'Vercel: Application hosting, serverless execution, and deployment infrastructure; governed by Vercel DPA and Chapter V EU SCCs / EU-US DPF.',
        ],
      },
      {
        id: 'retention',
        title: '6. Retention Periods & Deletion Schedule (Art. 13(2)(a) GDPR)',
        paragraphs: [
          'Personal data is retained no longer than strictly necessary for the purposes collected or statutory Austrian retention mandates:',
        ],
        bullets: [
          'Passport & Identity Verification Media: Automated purge within 48 hours after residency verification completion (or upon earlier administrative clearance/erasure).',
          'Operational Residency, Handover Photos & Portal Records (Maintenance, Housekeeping, Add-Ons, Inspection Photos, Notifications): Retained during active occupancy and scheduled for anonymization/erasure 30 to 90 days after verified check-out.',
          'Data Retention & Post-Checkout Anonymization Links: Cryptographic preference tokens expire automatically 100 days after check-out and are restricted to checked-out tenancies.',
          'Accounting Invoices & Payment Records (§ 132 BAO / §§ 190, 212 UGB; Art. 17(3)(b) GDPR): Retained for the mandatory Austrian statutory period of 7 years following the end of the respective calendar year. Settled fiscal invoices cannot be deleted before expiry of this 7-year retention period; upon resident erasure, portal credentials and operational PII are anonymized/erased while statutory invoice ledgers remain archived strictly as required by tax law.',
          'Security & § 50 DSG Access Logs: Retained solely for statutory accountability and security forensics and anonymized when legal retention obligations end.',
        ],
      },
      {
        id: 'statutory-adm',
        title: '7. Statutory/Contractual Requirement & Automated Decision-Making (Art. 13(2)(e)–(f) & Art. 22 GDPR)',
        paragraphs: [
          'Providing name, contact details, legal age confirmation (14+), identity verification, and billing details is required to enter into and perform a residential accommodation contract and fulfill Austrian tax and Meldegesetz obligations. Without these data points, digital onboarding and unit assignment cannot be completed.',
          'No Automated Decision-Making (Art. 22 GDPR): SEVEN ROCKS GmbH does NOT use automated individual decision-making, automated credit scoring, or profiling that produces legal or similarly significant effects within the meaning of Art. 22 GDPR.',
        ],
      },
    ],
    rightsTitle: '8. Your Data Subject Rights & Self-Service Portability (Art. 15–22, 7(3), 77 GDPR)',
    rightsIntro: `You may exercise any of the following statutory rights free of charge by writing to ${LEGAL_ENTITY.privacyEmail}. Active residents can also export their structured personal data in JSON format directly inside the Resident Portal:`,
    rightsList: [
      'Right of Access (Art. 15 GDPR): Obtain confirmation and a copy of personal data processed (also available self-service via the Portal "Download My Data (GDPR Art. 15/20)" button).',
      'Right to Rectification (Art. 16 GDPR): Correct inaccurate or incomplete personal information.',
      'Right to Erasure (Art. 17 GDPR): Request deletion of personal data where no overriding statutory retention obligation (such as § 132 BAO invoices) applies.',
      'Right to Restriction of Processing (Art. 18 GDPR): Request restricted processing during accuracy or objection verification.',
      'Right to Data Portability (Art. 20 GDPR): Receive contractually provided data in a structured, commonly used, machine-readable JSON format.',
      'Right to Object (Art. 21 GDPR): Object at any time to processing based on legitimate interests (Art. 6(1)(f) GDPR).',
      'Right to Withdraw Consent (Art. 7(3) GDPR): Withdraw previously granted consent at any time with future effect.',
      'Right to Lodge a Complaint (Art. 77 GDPR): File a complaint with the competent data protection supervisory authority listed below.',
    ],
    dsbTitle: 'Competent Supervisory Authority (Austria)',
    dsbIntro: 'If you believe the processing of your personal data violates applicable data protection law, you may contact our Privacy Contact or lodge a complaint directly with:',
  },
  de: {
    badge: 'DSGVO Art. 13 & § 165 Abs. 3 TKG 2021',
    title: 'Datenschutzerklärung & Informationspflichten',
    subtitle: `Datenschutzinformation für das ${LEGAL_ENTITY.brandName} Bewohner- und Verwaltungsportal der ${LEGAL_ENTITY.legalName}.`,
    versionLabel: 'Version',
    effectiveLabel: 'Stand',
    otherLangLabel: 'English Version (/privacy)',
    otherLangHref: '/privacy',
    impressumLabel: 'Impressum (§ 5 ECG)',
    portalLabel: 'Zum Portal / Login',
    sections: [
      {
        id: 'controller',
        title: '1. Verantwortlicher & Datenschutz-Kontakt (Art. 13 Abs. 1 lit. a–b DSGVO)',
        paragraphs: [
          `Verantwortlicher im Sinne der Datenschutz-Grundverordnung (DSGVO) sowie des österreichischen Datenschutzgesetzes (DSG) ist die ${LEGAL_ENTITY.legalName}, ${LEGAL_ENTITY.fullAddress} (UID-Nr.: ${LEGAL_ENTITY.uidNr}).`,
          `Für sämtliche Datenschutzanfragen, Auskunftsbegehren oder Widersprüche erreichen Sie unser ${LEGAL_ENTITY.privacyContactLabel} unter ${LEGAL_ENTITY.privacyEmail} (allgemeiner Kontakt: ${LEGAL_ENTITY.generalEmail}). Hinweis: Sofern gesetzlich nach Art. 37 DSGVO nicht verpflichtend vorgeschrieben, hat die ${LEGAL_ENTITY.legalName} keinen externen bzw. gesetzlichen Datenschutzbeauftragten bestellt; Anfragen werden direkt vom internen Datenschutz-Kontakt bearbeitet.`,
        ],
      },
      {
        id: 'data-categories',
        title: '2. Kategorien verarbeiteter personenbezogener Daten',
        paragraphs: [
          'Je nach Rolle (Bewerber:in, aktive Bewohner:innen oder berechtigte Mitarbeiter:innen) verarbeiten wir ausschließlich jene Daten, die für das Miet- und Wohnungsmanagement erforderlich sind:',
        ],
        bullets: [
          'Stamm- & Kontaktdaten: Vor- und Nachname, E-Mail-Adresse, Telefonnummer, Staatsangehörigkeit, Bestätigung der Altersvoraussetzung (14+), Melde-/Rechnungsadresse sowie Notfallkontakt.',
          'Mietvertrags- & Abrechnungsdaten: Zugewiesene Wohneinheit, Einzugs- und Auszugsdatum, Mietentgelt, Kautionen, gebuchte Zusatzleistungen, Vertragsverlängerungen und gesetzliche Rechnungen.',
          'Verifikations- & Vertragsdokumente: Unterzeichnete Mietverträge sowie hochgeladene Ausweis-/Reisepass- oder Visadokumente (privat gespeichert und ausschließlich über authentifizierte Zugriffsrouten bereitgestellt).',
          'Portal- & Servicevorgänge: Wartungs- und Reparaturtickets, Reinigungsanfragen, Übergabeprotokolle, Portal-Benachrichtigungen sowie Lesebestätigungen.',
          'Übergabe- & Wohnungsinspektionsfotos (§§ 12–13 DSG): Einzugs- und Auszugsfotos von Räumen und Inventar ausschließlich zur Zustandssicherung und Kautionsabrechnung (ohne Abbildung privater Dokumente oder unbeteiligter Personen), geschützt über authentifizierte Proxy-Abfragen.',
          'Physischer Gebäude- & Parkplatzzugang (§§ 12–13 DSG): Etwaige vor Ort eingesetzte Kamera- oder RFID-Zugangssysteme in Allgemeinbereichen unterliegen einer gesonderten Beschilderung sowie der Prüfung nach §§ 12–13 DSG.',
          'Technische Sicherheits- & Protokolldaten (§ 50 DSG): Verschlüsselte Sitzungs-Cookies, Rollenzugehörigkeit und Protokollierung von Zugriffen und Datenexporten.',
          'Wichtiger Hinweis zu besonderen Datenkategorien (Art. 9 DSGVO): Bitte geben Sie in Wartungs-, Reinigungs- oder sonstigen Freitextfeldern KEINE Gesundheitsdaten, medizinischen Diagnosen, biometrischen Daten oder sonstigen sensiblen Daten nach Art. 9 DSGVO an.',
        ],
      },
      {
        id: 'purposes-legal-bases',
        title: '3. Zwecke, Rechtsgrundlagen & Interessenabwägung (Art. 6 DSGVO)',
        paragraphs: [
          'Jede Datenverarbeitung stützt sich auf eine eindeutige Rechtsgrundlage nach Art. 6 Abs. 1 DSGVO:',
        ],
        bullets: [
          'Vertragserfüllung & vorvertragliche Maßnahmen (Art. 6 Abs. 1 lit. b DSGVO): Registrierung, Identitätsprüfung, digitales Miet-Onboarding, Abrechnung von Miete und Zusatzleistungen, Bearbeitung von Service- und Wartungsanfragen sowie Vertragsverlängerungen.',
          'Erfüllung rechtlicher Verpflichtungen (Art. 6 Abs. 1 lit. c DSGVO): Gesetzliche steuer- und unternehmensrechtliche Aufbewahrungspflichten (§ 132 BAO, §§ 190, 212 UGB), melderechtliche Pflichten (Meldegesetz) sowie Beantwortung von Betroffenenrechten.',
          'Berechtigte Interessen (Art. 6 Abs. 1 lit. f DSGVO): Schutz von Bewohnerkonten und privaten Ausweisdokumenten vor unbefugtem Zugriff, Durchsetzung rollenbasierter Zugriffskontrollen (RBAC), revisionssichere Zugriffsprotokollierung (§ 50 DSG) und Rechtsdurchsetzung. Interessenabwägung: Es werden ausschließlich minimalinvasive technische Metadaten (Zeitstempel, Benutzerrolle, Vorgang) ohne Verhaltens-Profiling oder Werbe-Tracking verarbeitet; gegen diese Verarbeitung besteht jederzeit ein Widerspruchsrecht gemäß Art. 21 DSGVO.',
          'Einwilligung (Art. 6 Abs. 1 lit. a DSGVO): Sofern freiwillige Einwilligungen eingeholt werden, sind diese jederzeit mit Wirkung für die Zukunft gemäß Art. 7 Abs. 3 DSGVO widerrufbar.',
        ],
      },
      {
        id: 'cookies-storage',
        title: '4. Cookies, lokaler Speicher & Endgerätezugriff (§ 165 Abs. 3 TKG 2021)',
        paragraphs: [
          'Gemäß § 165 Abs. 3 Telekommunikationsgesetz (TKG 2021) beschränken wir Speicherzugriffe auf das technisch unbedingt erforderliche Maß:',
        ],
        bullets: [
          'Unbedingt erforderliches Authentifizierungs-Cookie (seven_rocks_session): Wird ausschließlich bei erfolgreicher Anmeldung als HttpOnly-Cookie mit SameSite=Lax und Path=/ gesetzt. Es dient einzig der Sitzungsauthentifizierung sowie dem Schutz vor Cross-Site-Request-Forgery und ist gemäß § 165 Abs. 3 TKG 2021 als technisch zwingend erforderlicher Dienst einwilligungsfrei.',
          'Keine Werbe-, Analyse- oder Tracking-Cookies: Wir setzen keinerlei Marketing-, Retargeting- oder Drittanbieter-Analyse-Cookies ein.',
          'Keine Personenprofile im LocalStorage & keine externen Schriftarten-CDNs: Es werden keine Bewohnerprofile im Browser-localStorage gespeichert; Schriftarten und Assets werden selbst gehostet ohne Abruf externer Google-Fonts- oder CDN-Tracker.',
        ],
      },
      {
        id: 'recipients-transfers',
        title: '5. Empfänger, Auftragsverarbeiter & Drittlandübermittlungen (Kapitel V DSGVO)',
        paragraphs: [
          'Personenbezogene Daten werden nicht verkauft. Eine Weitergabe erfolgt ausschließlich an berechtigte interne Mitarbeiter nach dem Need-to-know-Prinzip, an österreichische Behörden bei gesetzlicher Verpflichtung sowie an vertraglich gebundene Auftragsverarbeiter gemäß Art. 28 DSGVO:',
        ],
        bullets: [
          'Neon (Lakebase Postgres): Datenbank-Hosting in der EU-Region AWS Frankfurt (eu-central-1) mit US-Muttergesellschaft; abgesichert durch Auftragsverarbeitungsvertrag (DPA) und EU-Standardvertragsklauseln (SCC).',
          'Cloudinary: Geschützte Dateispeicherung für hochgeladene Mietverträge und Ausweisdokumente mit ausschließlich serverseitig geprüfter Auslieferung; abgesichert durch DPA und Kapitel-V-Garantien (SCC / EU-US DPF soweit zertifiziert).',
          'Google Workspace (sevenrocksvienna.com): Betriebliche E-Mail-Kommunikation; abgesichert durch Google Cloud DPA, EU-Standardvertragsklauseln und EU-US DPF.',
          'Vercel: Anwendungs-Hosting und serverseitige Ausführung; abgesichert durch Vercel DPA, EU-Standardvertragsklauseln und EU-US DPF.',
        ],
      },
      {
        id: 'retention',
        title: '6. Speicherdauer & Löschfristen (Art. 13 Abs. 2 lit. a DSGVO)',
        paragraphs: [
          'Personenbezogene Daten werden nur so lange gespeichert, wie dies für den jeweiligen Verarbeitungszweck oder aufgrund gesetzlicher Aufbewahrungspflichten erforderlich ist:',
        ],
        bullets: [
          'Ausweis- & Reisepass-Kopien: Automatisierte bzw. gezielte Löschung innerhalb von 48 Stunden nach abgeschlossener Identitätsprüfung bzw. auf vorheriges Löschbegehren.',
          'Laufende Bewohner-, Übergabefoto- & Portaldaten (Wartungs-, Reinigungs-, Zusatzleistungs-, Inspektionsfoto- und Benachrichtigungsdaten): Speicherung während des laufenden Mietverhältnisses sowie Anonymisierung bzw. Löschung innerhalb von 30 bis 90 Tagen nach verifiziertem Auszug.',
          'Aufbewahrungs-Präferenz-Links nach Auszug: Kryptografische Token verfallen automatisch 100 Tage nach Auszug und sind strikt auf ausgezogene Mietverhältnisse (checked_out) beschränkt.',
          'Rechnungen & steuerliche Buchhaltungsbelege (§ 132 BAO / §§ 190, 212 UGB; Art. 17 Abs. 3 lit. b DSGVO): Gesetzliche Aufbewahrungsfrist von 7 Jahren ab Ende des jeweiligen Kalenderjahres. Bezahlte steuerrelevante Rechnungen sind vor Ablauf dieser 7-Jahres-Frist gegen Löschung gesperrt; bei vorzeitiger Portal-Löschung werden Zugangs- und Profildaten entfernt bzw. anonymisiert, während gesetzliche Buchhaltungsbelege ausschließlich zur Fristwahrung archiviert bleiben.',
          'Zugriffsprotokolle (§ 50 DSG): Werden für Sicherheits- und Rechenschaftszwecke aufbewahrt und nach Wegfall der rechtlichen Erforderlichkeit bereinigt.',
        ],
      },
      {
        id: 'statutory-adm',
        title: '7. Pflicht zur Bereitstellung & keine automatisierte Entscheidungsfindung (Art. 13 Abs. 2 lit. e–f & Art. 22 DSGVO)',
        paragraphs: [
          'Die Bereitstellung Ihrer Stamm-, Kontakt-, Alters- (14+), Ausweis- und Rechnungsdaten ist für den Abschluss und die Abwicklung des Mietvertrages sowie zur Erfüllung gesetzlicher Steuer- und Meldepflichten erforderlich. Ohne diese Angaben kann kein digitales Onboarding erfolgen.',
          'Keine automatisierte Entscheidungsfindung (Art. 22 DSGVO): Die SEVEN ROCKS GmbH setzt KEINE automatisierte Einzelfallentscheidung oder Profiling mit rechtlicher oder ähnlich erheblicher Wirkung im Sinne des Art. 22 DSGVO ein.',
        ],
      },
    ],
    rightsTitle: '8. Ihre Betroffenenrechte & Selbstbedienungs-Datenexport (Art. 15–22, 7 Abs. 3, 77 DSGVO)',
    rightsIntro: `Sie können folgende Rechte jederzeit unentgeltlich über ${LEGAL_ENTITY.privacyEmail} geltend machen. Angemeldete Bewohner:innen können ihre strukturierten Daten zudem direkt im Portal als JSON-Datei herunterladen:`,
    rightsList: [
      'Auskunftsrecht (Art. 15 DSGVO): Auskunft über verarbeitete Daten inkl. Datenkopie (auch direkt im Bewohnerportal über „Download My Data (GDPR Art. 15/20)“).',
      'Recht auf Berichtigung (Art. 16 DSGVO): Korrektur unrichtiger oder unvollständiger Stammdaten.',
      'Recht auf Löschung (Art. 17 DSGVO): Löschung personenbezogener Daten, sofern keine gesetzlichen Aufbewahrungspflichten (z. B. § 132 BAO) entgegenstehen.',
      'Recht auf Einschränkung der Verarbeitung (Art. 18 DSGVO): Einschränkung der Verarbeitung bei strittiger Richtigkeit oder während einer Widerspruchsprüfung.',
      'Recht auf Datenübertragbarkeit (Art. 20 DSGVO): Bereitstellung vertraglicher Daten in einem strukturierten, gängigen und maschinenlesbaren JSON-Format.',
      'Widerspruchsrecht (Art. 21 DSGVO): Jederzeitiger Widerspruch gegen Verarbeitungen auf Grundlage berechtigter Interessen (Art. 6 Abs. 1 lit. f DSGVO).',
      'Recht auf Widerruf der Einwilligung (Art. 7 Abs. 3 DSGVO): Jederzeitiger Widerruf erteilter Einwilligungen ohne Berührung der bisherigen Rechtmäßigkeit.',
      'Beschwerderecht (Art. 77 DSGVO): Beschwerde bei der zuständigen Datenschutz-Aufsichtsbehörde.',
    ],
    dsbTitle: 'Zuständige Aufsichtsbehörde (Österreich)',
    dsbIntro: 'Wenn Sie der Ansicht sind, dass die Verarbeitung Ihrer Daten gegen das Datenschutzrecht verstößt, können Sie sich jederzeit an unseren Datenschutz-Kontakt wenden oder Beschwerde bei der Aufsichtsbehörde einreichen:',
  },
};

export interface PrivacyNoticeViewProps {
  lang: 'en' | 'de';
}

export function PrivacyNoticeView({ lang }: PrivacyNoticeViewProps) {
  const c = COPY[lang];

  return (
    <div className="min-h-screen flex flex-col bg-[#FAF9F6] text-stone-900">
      {/* Header */}
      <header className="border-b border-stone-200 bg-white/90 backdrop-blur sticky top-0 z-20">
        <div className="max-w-4xl mx-auto px-4 sm:px-8 py-4 flex flex-wrap items-center justify-between gap-4">
          <Link href="/" className="flex items-center gap-3 text-stone-900 hover:opacity-80 transition-opacity">
            <div className="h-9 w-9 rounded-lg bg-[#1C232B] text-white flex items-center justify-center">
              <SevenRocksLogo className="h-5 w-5" />
            </div>
            <div>
              <span className="font-serif font-semibold tracking-wide text-sm block leading-tight">
                {LEGAL_ENTITY.brandName}
              </span>
              <span className="text-[11px] text-stone-500 block leading-tight">
                {LEGAL_ENTITY.legalName}
              </span>
            </div>
          </Link>

          <div className="flex flex-wrap items-center gap-2 sm:gap-3 text-xs font-medium">
            <Link
              href={c.otherLangHref}
              className="px-3 py-1.5 rounded-lg border border-stone-300 bg-white hover:bg-stone-50 text-stone-800 transition-colors"
            >
              {c.otherLangLabel}
            </Link>
            <Link
              href="/impressum"
              className="px-3 py-1.5 rounded-lg border border-stone-200 bg-stone-50 hover:bg-stone-100 text-stone-700 transition-colors"
            >
              {c.impressumLabel}
            </Link>
            <Link
              href="/"
              className="px-3 py-1.5 rounded-lg bg-[#1C232B] hover:bg-slate-800 text-white transition-colors"
            >
              {c.portalLabel}
            </Link>
          </div>
        </div>
      </header>

      {/* Main Content */}
      <main className="flex-1 max-w-4xl w-full mx-auto px-4 sm:px-8 py-10 space-y-8">
        <div className="bg-white rounded-2xl border border-stone-200 p-6 sm:p-8 shadow-sm space-y-4">
          <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-amber-50 border border-amber-200 text-amber-900 text-xs font-semibold">
            {c.badge}
          </div>
          <h1 className="font-serif text-2xl sm:text-3xl font-bold text-stone-900">
            {c.title}
          </h1>
          <p className="text-sm text-stone-600 leading-relaxed">{c.subtitle}</p>
          <div className="flex flex-wrap gap-4 pt-2 border-t border-stone-100 text-xs text-stone-500">
            <span>
              <strong className="text-stone-700">{c.versionLabel}:</strong>{' '}
              {LEGAL_ENTITY.privacyVersion}
            </span>
            <span>
              <strong className="text-stone-700">{c.effectiveLabel}:</strong>{' '}
              {lang === 'de' ? LEGAL_ENTITY.lastUpdatedDisplayDe : LEGAL_ENTITY.lastUpdatedDisplay}{' '}
              ({LEGAL_ENTITY.privacyEffectiveDate})
            </span>
            <span>
              <strong className="text-stone-700">Privacy Contact:</strong>{' '}
              <a
                href={`mailto:${LEGAL_ENTITY.privacyEmail}`}
                className="text-stone-800 underline hover:text-amber-700"
              >
                {LEGAL_ENTITY.privacyEmail}
              </a>
            </span>
          </div>
        </div>

        {/* Numbered Art. 13 Sections */}
        <div className="space-y-5">
          {c.sections.map((section) => (
            <section
              key={section.id}
              id={section.id}
              className="bg-white rounded-2xl border border-stone-200 p-6 sm:p-7 shadow-sm space-y-3 scroll-mt-24"
            >
              <h2 className="font-serif text-lg sm:text-xl font-semibold text-stone-900">
                {section.title}
              </h2>
              {section.paragraphs.map((p, idx) => (
                <p key={idx} className="text-sm text-stone-700 leading-relaxed">
                  {p}
                </p>
              ))}
              {section.bullets && (
                <ul className="space-y-2 pt-1 text-sm text-stone-700 leading-relaxed list-disc pl-5">
                  {section.bullets.map((b, idx) => (
                    <li key={idx}>{b}</li>
                  ))}
                </ul>
              )}
            </section>
          ))}

          {/* Rights Section */}
          <section
            id="rights"
            className="bg-white rounded-2xl border border-stone-200 p-6 sm:p-7 shadow-sm space-y-3 scroll-mt-24"
          >
            <h2 className="font-serif text-lg sm:text-xl font-semibold text-stone-900">
              {c.rightsTitle}
            </h2>
            <p className="text-sm text-stone-700 leading-relaxed">{c.rightsIntro}</p>
            <ul className="space-y-2 pt-1 text-sm text-stone-700 leading-relaxed list-disc pl-5">
              {c.rightsList.map((item, idx) => (
                <li key={idx}>{item}</li>
              ))}
            </ul>

            <div className="mt-4 rounded-xl bg-stone-50 border border-stone-200 p-4 space-y-1.5 text-sm">
              <h3 className="font-semibold text-stone-900">{c.dsbTitle}</h3>
              <p className="text-xs text-stone-600">{c.dsbIntro}</p>
              <p className="font-medium text-stone-900">{LEGAL_ENTITY.dsb.name}</p>
              <p className="text-stone-700 text-xs">{LEGAL_ENTITY.dsb.address}</p>
              <p className="text-xs text-stone-700">
                Email:{' '}
                <a
                  href={`mailto:${LEGAL_ENTITY.dsb.email}`}
                  className="underline hover:text-amber-700"
                >
                  {LEGAL_ENTITY.dsb.email}
                </a>{' '}
                &middot; Web:{' '}
                <a
                  href={LEGAL_ENTITY.dsb.web}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="underline hover:text-amber-700"
                >
                  {LEGAL_ENTITY.dsb.web}
                </a>
              </p>
            </div>
          </section>
        </div>
      </main>

      <LegalFooter variant="light" />
    </div>
  );
}

export default PrivacyNoticeView;
