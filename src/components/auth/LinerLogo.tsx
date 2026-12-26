// Логотип как в боковой панели приложения: тёмный квадрат «L» и название.
export function LinerLogo() {
  return (
    <div className="auth-logo" aria-label="Liner">
      <span className="auth-logo__mark" aria-hidden="true">
        L
      </span>
      <span className="auth-logo__word">Liner</span>
    </div>
  );
}
