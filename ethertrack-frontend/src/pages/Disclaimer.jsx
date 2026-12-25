import React from 'react';
import LegalMarkdown from '../components/LegalMarkdown';
import LegalPageLayout from '../components/LegalPageLayout';

const Disclaimer = () => {
  return (
    <LegalPageLayout title="Disclaimer">
      <LegalMarkdown docId="disclaimer" title="Disclaimer" />
    </LegalPageLayout>
  );
};

export default Disclaimer;