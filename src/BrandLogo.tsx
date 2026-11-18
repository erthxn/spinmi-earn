/** SpinMi logo (Majek's logo, public/spinmi-logo.png; source file public/spinmi-logo.jpg). */
export const LOGO_URL = '/spinmi-logo.png';

export function BrandLogo() {
  return <img className="brand-logo" src={LOGO_URL} alt="SpinMi logo" width={84} height={84} />;
}
