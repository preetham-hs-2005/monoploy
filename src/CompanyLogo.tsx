import type { CSSProperties } from "react";
import { COMPANY_LOGOS } from "./companyLogos";
import companyLogoSprite from "./assets/company-logos.svg?raw";

export function CompanyLogoDefinitions() {
  return <div className="company-logo-definitions" dangerouslySetInnerHTML={{ __html: companyLogoSprite }} />;
}

export function CompanyLogo({ name }: { name: string }) {
  const logo = COMPANY_LOGOS[name];
  if (!logo) return null;
  const [slug, color] = logo;
  return (
    <svg className="company-logo" aria-hidden="true" focusable="false"
      style={{ "--brand-ink": color } as CSSProperties}>
      <use href={`#${slug}`} width="100%" height="100%" />
    </svg>
  );
}
