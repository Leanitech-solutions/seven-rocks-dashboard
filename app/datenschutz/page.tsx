import type { Metadata } from 'next';
import { PrivacyNoticeView } from '../../components/PrivacyNoticeView';
import { LEGAL_ENTITY } from '../../lib/legalEntity';

export const metadata: Metadata = {
  title: `Datenschutzerklärung (${LEGAL_ENTITY.privacyVersion}) | ${LEGAL_ENTITY.brandName}`,
  description: `Datenschutzinformation gemäß Art. 13 DSGVO und § 165 Abs. 3 TKG 2021 der ${LEGAL_ENTITY.legalName}, ${LEGAL_ENTITY.fullAddress}.`,
};

export default function DatenschutzPage() {
  return <PrivacyNoticeView lang="de" />;
}
