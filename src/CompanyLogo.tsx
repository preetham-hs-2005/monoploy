import type { CSSProperties } from "react";
import { COMPANY_LOGOS } from "./companyLogos";

export function CompanyLogo({ name }: { name: string }) {
  const logo = COMPANY_LOGOS[name];
  if (!logo) return null;
  const [slug, color] = logo;
  return (
    <svg className="company-logo" aria-hidden="true" focusable="false"
      style={{ "--brand-ink": color } as CSSProperties}>
      <use href={`${import.meta.env.BASE_URL}company-logos.svg#${slug}`} width="100%" height="100%" />
    </svg>
  );
}
