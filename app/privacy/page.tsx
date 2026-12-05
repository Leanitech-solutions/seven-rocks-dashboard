import type { Metadata } from 'next';
import { PrivacyNoticeView } from '../../components/PrivacyNoticeView';
import { LEGAL_ENTITY } from '../../lib/legalEntity';

export const metadata: Metadata = {
  title: `Privacy Notice (${LEGAL_ENTITY.privacyVersion}) | ${LEGAL_ENTITY.brandName}`,
  description: `GDPR Art. 13 and § 165(3) TKG 2021 privacy notice for ${LEGAL_ENTITY.legalName}, ${LEGAL_ENTITY.fullAddress}.`,
};

export default function PrivacyPage() {
  return <PrivacyNoticeView lang="en" />;
}
