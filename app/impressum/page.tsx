import type { Metadata } from 'next';
import Link from 'next/link';
import { LEGAL_ENTITY } from '../../lib/legalEntity';
import { SevenRocksLogo } from '../../components/SevenRocksLogo';
import { LegalFooter } from '../../components/LegalFooter';

export const metadata: Metadata = {
  title: `Impressum (§ 5 ECG) | ${LEGAL_ENTITY.brandName}`,
  description: `Mandatory corporate & operator disclosure under § 5 ECG and § 14 UGB for ${LEGAL_ENTITY.legalName}.`,
};

const isPlaceholder = (value: string) => value.includes('[TO BE INSERTED');

export default function ImpressumPage() {
  const fields: Array<{ label: string; value: string; pending?: boolean }> = [
    { label: 'Company Name & Legal Form / Firma', value: LEGAL_ENTITY.legalName },
    { label: 'Brand / Portal Name', value: LEGAL_ENTITY.brandName },
    { label: 'Registered Business Address / Sitz', value: LEGAL_ENTITY.fullAddress },
    { label: 'VAT Identification Number / UID-Nr.', value: LEGAL_ENTITY.uidNr },
    {
      label: 'Commercial Register Number / Firmenbuchnummer',
      value: LEGAL_ENTITY.firmenbuchnummer,
      pending: isPlaceholder(LEGAL_ENTITY.firmenbuchnummer),
    },
    {
      label: 'Commercial Register Court / Firmenbuchgericht',
      value: LEGAL_ENTITY.firmenbuchgericht,
      pending: isPlaceholder(LEGAL_ENTITY.firmenbuchgericht),
    },
    { label: 'Corporate Purpose / Unternehmensgegenstand', value: LEGAL_ENTITY.businessPurpose },
    {
      label: 'Chamber & Trade Supervision / Kammer & Aufsichtsbehörde',
      value: LEGAL_ENTITY.chamberMembership,
      pending: isPlaceholder(LEGAL_ENTITY.chamberMembership),
    },
    {
      label: 'Telephone / Telefon',
      value: LEGAL_ENTITY.phone,
      pending: isPlaceholder(LEGAL_ENTITY.phone),
    },
    { label: 'General Inquiries / E-Mail', value: LEGAL_ENTITY.generalEmail },
    { label: 'Leasing & Sales / Vermietung', value: LEGAL_ENTITY.salesEmail },
    {
      label: `Privacy Contact (${LEGAL_ENTITY.privacyContactLabel})`,
      value: LEGAL_ENTITY.privacyEmail,
    },
  ];

  return (
    <div className="min-h-screen flex flex-col bg-[#FAF9F6] text-stone-900">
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
              href="/privacy"
              className="px-3 py-1.5 rounded-lg border border-stone-200 bg-stone-50 hover:bg-stone-100 text-stone-700 transition-colors"
            >
              Privacy Notice (EN)
            </Link>
            <Link
              href="/datenschutz"
              className="px-3 py-1.5 rounded-lg border border-stone-200 bg-stone-50 hover:bg-stone-100 text-stone-700 transition-colors"
            >
              Datenschutz (DE)
            </Link>
            <Link
              href="/"
              className="px-3 py-1.5 rounded-lg bg-[#1C232B] hover:bg-slate-800 text-white transition-colors"
            >
              Portal Sign-In
            </Link>
          </div>
        </div>
      </header>

      <main className="flex-1 max-w-4xl w-full mx-auto px-4 sm:px-8 py-10 space-y-6">
        <section className="bg-white rounded-2xl border border-stone-200 p-6 sm:p-8 shadow-sm space-y-3">
          <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-stone-100 border border-stone-200 text-stone-700 text-xs font-semibold">
            &sect; 5 ECG &middot; &sect; 14 UGB &middot; &sect; 25 MedienG
          </div>
          <h1 className="font-serif text-2xl sm:text-3xl font-bold text-stone-900">
            Impressum &amp; Legal Disclosure
          </h1>
          <p className="text-sm text-stone-600 leading-relaxed">
            Statutory operator and service-provider disclosure pursuant to &sect; 5 of the Austrian
            E-Commerce Act (ECG), &sect; 14 of the Austrian Commercial Code (UGB), and &sect; 25
            MedienG for {LEGAL_ENTITY.legalName}.
          </p>
        </section>

        <section className="bg-white rounded-2xl border border-stone-200 p-6 sm:p-8 shadow-sm">
          <dl className="divide-y divide-stone-100">
            {fields.map((field) => (
              <div
                key={field.label}
                className="py-3.5 grid grid-cols-1 sm:grid-cols-3 gap-2 items-baseline text-sm"
              >
                <dt className="font-medium text-stone-500">{field.label}</dt>
                <dd className="sm:col-span-2 text-stone-900 font-medium">
                  {field.pending ? (
                    <span className="inline-block px-2.5 py-0.5 rounded bg-amber-50 border border-amber-200 text-amber-900 text-xs font-mono">
                      {field.value}
                    </span>
                  ) : (
                    field.value
                  )}
                </dd>
              </div>
            ))}
          </dl>
        </section>

        <section className="bg-white rounded-2xl border border-stone-200 p-6 sm:p-8 shadow-sm space-y-4 text-sm text-stone-700 leading-relaxed">
          <h2 className="font-serif text-lg font-semibold text-stone-900">
            Bank Account &amp; Regulatory Information
          </h2>
          <p>
            <strong>Settlement Bank:</strong> {LEGAL_ENTITY.bank.name} &middot; Account Holder:{' '}
            {LEGAL_ENTITY.bank.accountName} &middot; IBAN:{' '}
            <code className="font-mono text-xs bg-stone-100 px-1.5 py-0.5 rounded">
              {LEGAL_ENTITY.bank.iban}
            </code>{' '}
            &middot; BIC:{' '}
            <code className="font-mono text-xs bg-stone-100 px-1.5 py-0.5 rounded">
              {LEGAL_ENTITY.bank.bic}
            </code>
          </p>
          <p>
            <strong>Applicable Professional &amp; Trade Law:</strong> Austrian Trade Regulation Act
            (Gewerbeordnung 1994, GewO), E-Commerce Act (ECG), Federal Fiscal Code (BAO), and GDPR
            / DSG, accessible via the Austrian Federal Legal Information System (
            <a
              href="https://www.ris.bka.gv.at"
              target="_blank"
              rel="noopener noreferrer"
              className="underline hover:text-amber-700"
            >
              ris.bka.gv.at
            </a>
            ).
          </p>
          <p>
            <strong>Dispute Resolution &amp; Data Protection Supervision:</strong> Consumers may
            raise data protection complaints with the Austrian Data Protection Authority (
            {LEGAL_ENTITY.dsb.name}, {LEGAL_ENTITY.dsb.address}, {LEGAL_ENTITY.dsb.email}) or review
            our full{' '}
            <Link href="/privacy" className="underline font-medium hover:text-amber-700">
              Privacy Notice
            </Link>{' '}
            and{' '}
            <Link href="/datenschutz" className="underline font-medium hover:text-amber-700">
              Datenschutzerkl&auml;rung
            </Link>
            .
          </p>
        </section>
      </main>

      <LegalFooter variant="light" />
    </div>
  );
}
