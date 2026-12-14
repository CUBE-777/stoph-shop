import { Component } from 'react';

// Last line of defence: a rendering bug shows a friendly screen with a way out instead of a blank page.
// Strings are plain (not from the dictionary) on purpose: the settings provider itself may be what failed.
export default class ErrorBoundary extends Component {
  state = { failed: false };
  static getDerivedStateFromError() { return { failed: true }; }
  componentDidCatch(error) { if (import.meta.env.DEV) console.error(error); }
  componentDidUpdate(prev) { if (this.state.failed && prev.resetKey !== this.props.resetKey) this.setState({ failed: false }); }
  render() {
    if (!this.state.failed) return this.props.children;
    const ar = document.documentElement.lang !== 'fr';
    return (
      <section className="state state-error" role="alert">
        <span className="state-ico" aria-hidden="true">!</span>
        <h1 className="state-title">{ar ? 'حدث خطأ غير متوقع' : 'Une erreur est survenue'}</h1>
        <div className="state-body"><p>{ar ? 'تعذّر عرض هذه الصفحة. جرّب إعادة التحميل أو العودة للرئيسية.' : 'Cette page n’a pas pu s’afficher. Rechargez-la ou revenez à l’accueil.'}</p></div>
        <div className="state-actions">
          <button type="button" className="btn btn-primary" onClick={() => window.location.reload()}>{ar ? 'إعادة التحميل' : 'Recharger'}</button>
          <a className="btn" href="/">{ar ? 'الرئيسية' : 'Accueil'}</a>
        </div>
      </section>
    );
  }
}
