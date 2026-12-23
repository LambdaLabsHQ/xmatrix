import { sitePageMetadata } from "@/lib/site-metadata";

import { LegalDocument } from "@/components/legal/legal-document";
import { PrivacyPolicyContent } from "@/content/legal/privacy-policy";

export const metadata = sitePageMetadata(
  "/privacy",
  "Privacy Policy — xMatrix",
  "How MadeByRobot, LLC processes Customer Data, Agent data, and personal information in xMatrix.",
);

export default function PrivacyPolicyPage() {
  return (
    <LegalDocument
      title="Privacy Policy"
      description="How MadeByRobot, LLC processes Customer Data, Agent activity, and personal information across xMatrix."
      href="/privacy"
      version="2026-11-25"
      effectiveDate="25 November 2026"
    >
      <PrivacyPolicyContent />
    </LegalDocument>
  );
}
