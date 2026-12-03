import { useEffect, useRef } from 'react';
import { Link, Route, Routes, useLocation } from 'react-router';
import { Caption1, Subtitle1, Toolbar } from '@fluentui/react-components';
import { SearchRegular } from '@fluentui/react-icons';
import { PageHeading } from './components/PageHeading';
import { StateSwitcher } from './components/StateSwitcher';
import { WorkbenchPage } from './pages/WorkbenchPage';

export function App() {
  const { pathname } = useLocation();
  const mainRef = useRef<HTMLElement>(null);
  const title = pathname === '/' || pathname === '/evidence' ? 'Workbench' : 'Page not found';

  useEffect(() => {
    document.title = `${title} | Web Grounding Workbench`;
    mainRef.current?.querySelector<HTMLElement>('[data-page-title]')?.focus({ preventScroll: true });
    window.scrollTo(0, 0);
  }, [pathname, title]);

  return (
    <div className="app-shell">
      <a className="skip-link" href="#main-content">Skip to content</a>
      <header className="app-header">
        <Toolbar aria-label="Application" className="app-header__inner">
          <Link className="brand-link" to="/">
            <span className="brand-mark" aria-hidden="true"><SearchRegular /></span>
            <Subtitle1>Web Grounding Workbench</Subtitle1>
          </Link>
        </Toolbar>
      </header>
      <main className="app-main" id="main-content" ref={mainRef} tabIndex={-1}>
        <div className="page" key={pathname}>
          <Routes>
            <Route path="/" element={<WorkbenchPage />} />
            <Route path="/evidence" element={<WorkbenchPage />} />
            <Route path="*" element={<><PageHeading title="Page not found" /><Link to="/">Return to Workbench</Link></>} />
          </Routes>
        </div>
      </main>
      <StateSwitcher />
      <footer className="app-footer">
        <Caption1>Original draft as of <time dateTime="2026-12-01">December 1, 2026</time></Caption1>
      </footer>
    </div>
  );
}