import { useEffect, useRef } from 'react';
import { Link, Route, Routes, useLocation, useNavigate } from 'react-router';
import { Badge, Caption1, Subtitle1, Tab, TabList, Toolbar } from '@fluentui/react-components';
import { BookOpenRegular, DocumentRegular, GridRegular, SearchRegular } from '@fluentui/react-icons';
import { PageHeading } from './components/PageHeading';
import { StateSwitcher } from './components/StateSwitcher';
import { DraftPage } from './pages/DraftPage';
import { EvidencePage } from './pages/EvidencePage';
import { GuidePage } from './pages/GuidePage';
import { WorkbenchPage } from './pages/WorkbenchPage';

const pages = [
  { path: '/', title: 'Workbench', icon: <GridRegular /> },
  { path: '/evidence', title: 'Evidence', icon: <DocumentRegular /> },
  { path: '/guide', title: 'Source Guide', icon: <SearchRegular /> },
  { path: '/draft', title: 'Blog Draft', icon: <BookOpenRegular /> },
];

export function App() {
  const { pathname } = useLocation();
  const navigate = useNavigate();
  const mainRef = useRef<HTMLElement>(null);
  const title = pages.find(page => page.path === pathname)?.title ?? 'Page not found';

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
          <Badge appearance="outline" color="informative">Local</Badge>
        </Toolbar>
      </header>
      <nav className="app-nav" aria-label="Primary">
        <TabList
          className="app-nav__tabs"
          aria-label="Primary pages"
          selectedValue={pathname}
          onTabSelect={(_event, data) => { void navigate(String(data.value)); }}
        >
          {pages.map(page => <Tab key={page.path} value={page.path} icon={page.icon}>{page.title}</Tab>)}
        </TabList>
      </nav>
      <main className="app-main" id="main-content" ref={mainRef} tabIndex={-1}>
        <div className="page" key={pathname}>
          <Routes>
            <Route path="/" element={<WorkbenchPage />} />
            <Route path="/evidence" element={<EvidencePage />} />
            <Route path="/guide" element={<GuidePage />} />
            <Route path="/draft" element={<DraftPage />} />
            <Route path="*" element={<><PageHeading title="Page not found" /><Link to="/">Return to Workbench</Link></>} />
          </Routes>
        </div>
      </main>
      <StateSwitcher />
      <footer className="app-footer">
        <Caption1>Original draft as of <time dateTime="2026-12-01">December 1, 2026</time></Caption1>
        <Caption1>Local gateway / Live execution off by default</Caption1>
      </footer>
    </div>
  );
}