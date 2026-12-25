import React from 'react';
import LegalMarkdown from '../components/LegalMarkdown';
import LegalPageLayout from '../components/LegalPageLayout';

const TermsOfService = () => {
  return (
    <LegalPageLayout title="Terms of Service">
      <LegalMarkdown docId="terms-of-service" title="Terms of Service" />
    </LegalPageLayout>
  );
};

export default TermsOfService;