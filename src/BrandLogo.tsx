/** SpinMi logo. Uses /spinmi-logo.jpg (Majek's logo) when it is in public/, otherwise the spinmi.xyz logo. */
const LOGO_LOCAL = '/spinmi-logo.jpg';
const LOGO_FALLBACK = 'https://spinmi.xyz/assets/SpinMiLogo-B_L_TX7M.png';

export function BrandLogo() {
  return (
    <img
      className="brand-logo"
      src={LOGO_LOCAL}
      alt="SpinMi logo"
      width={84}
      height={84}
      onError={(event) => {
        const img = event.currentTarget;
        if (!img.src.endsWith(LOGO_FALLBACK)) img.src = LOGO_FALLBACK;
      }}
    />
  );
}
