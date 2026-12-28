// Левая часть страницы входа в стиле главного экрана:
// крупный двухцветный заголовок, точечный узор и «пластинка» с настроениями.

import { LanguageSelect } from "./LanguageSelect";
import { LinerLogo } from "./LinerLogo";

export function AuthLeftPanel() {
  return (
    <aside className="auth-left">
      <span className="auth-left__dots" aria-hidden="true" />

      <div className="auth-left__top">
        <LinerLogo />
        <LanguageSelect />
      </div>

      <div className="auth-left__copy">
        <h1 className="auth-left__title">
          <span>Your music,</span> <span className="auth-accent">your way</span>
        </h1>
        <p className="auth-left__subtitle">
          Mixes, Wave and friends — all in one player.
        </p>
      </div>

      <div className="auth-left__art" aria-hidden="true">
        <div className="auth-orbit auth-orbit--lg" />
        <div className="auth-orbit auth-orbit--md" />
        <div className="auth-orbit auth-orbit--sm" />
        <div className="auth-disc">
          <span className="auth-disc__ring" />
          <span className="auth-disc__core">Liner</span>
        </div>
        <span className="auth-wave auth-wave--left" />
        <span className="auth-wave auth-wave--right" />
        <span className="auth-pill auth-pill--a">FOCUS</span>
        <span className="auth-pill auth-pill--b">CHILL</span>
        <span className="auth-pill auth-pill--c">LIVE</span>
        <span className="auth-pill auth-pill--d">ALBUMS</span>
      </div>
    </aside>
  );
}
