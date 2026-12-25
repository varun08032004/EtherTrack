import React from 'react';
import LegalMarkdown from '../components/LegalMarkdown';
import LegalPageLayout from '../components/LegalPageLayout';

const PrivacyPolicy = () => {
  return (
    <LegalPageLayout title="Privacy Policy">
      <LegalMarkdown docId="privacy-policy" title="Privacy Policy" />
    </LegalPageLayout>
  );
};

export default PrivacyPolicy;