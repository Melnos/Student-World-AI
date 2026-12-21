export function SocialAuthButtons({
  onProviderClick,
}: {
  onProviderClick: (provider: string) => void;
}) {
  return (
    <div className="social-auth-grid">
      <button type="button" className="btn-social" onClick={() => onProviderClick("Google")}>
        <span>Continuer avec Google</span>
      </button>
      <button type="button" className="btn-social" onClick={() => onProviderClick("GitHub")}>
        <span>Continuer avec GitHub</span>
      </button>
      <button type="button" className="btn-social" onClick={() => onProviderClick("Microsoft")}>
        <span>Continuer avec Microsoft</span>
      </button>
      <button type="button" className="btn-social" onClick={() => onProviderClick("LinkedIn")}>
        <span>Continuer avec LinkedIn</span>
      </button>
    </div>
  );
}
