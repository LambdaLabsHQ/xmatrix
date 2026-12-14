import { AuthProvider } from "@/lib/auth-context";
import { LiquidGlassFilter } from "@/components/ui/liquid-glass-filter";
import { LiquidGlassLensDefs } from "@/components/ui/liquid-glass-lens";
import { OverlayScrollbars } from "@/components/ui/overlay-scrollbars";
import { LegacyDomainSiteBanner } from "@/components/shared/legacy-domain-site-banner";

export default function SiteFrame({ children }: { children: React.ReactNode }) {
  return (
    <>
      <LiquidGlassFilter />
      <LiquidGlassLensDefs />
      <OverlayScrollbars />
      <LegacyDomainSiteBanner />
      <AuthProvider>{children}</AuthProvider>
    </>
  );
}
