import { useState } from 'react';
import { Badge, MessageBar, MessageBarBody, Tab, TabList } from '@fluentui/react-components';
import { Link } from 'react-router';
import { api } from '../api';
import { DataState } from '../components/DataState';
import { DraftDocument } from '../components/DraftDocument';
import { PageHeading } from '../components/PageHeading';
import { useWorkbench } from '../workbenchContext';

export function DraftPage() {
  const { fixture, setFixture } = useWorkbench();
  const [markdown] = useState(() => api.getDraft());
  const [view, setView] = useState<'article' | 'markdown'>('article');

  return (
    <>
      <PageHeading title="Blog Draft"><Badge appearance="outline" color="warning">Original / Unverified</Badge></PageHeading>
      <MessageBar intent="warning"><MessageBarBody>Complete preserved source. Claims and code samples remain unverified; examples are article content, not executed operations. <Link to="/guide">Guide clarifications and claim review</Link> remain separate from the original. Verification date: Unknown.</MessageBarBody></MessageBar>
      <DataState state={fixture} onReset={() => setFixture('data')}>
        <TabList aria-label="Draft format" selectedValue={view} onTabSelect={(_event, data) => {
          if (data.value === 'article' || data.value === 'markdown') setView(data.value);
        }}>
          <Tab value="article" id="draft-article-tab" aria-controls="draft-panel">Article</Tab>
          <Tab value="markdown" id="draft-markdown-tab" aria-controls="draft-panel">Original Markdown</Tab>
        </TabList>
        <div id="draft-panel" role="tabpanel" aria-labelledby={`draft-${view}-tab`} tabIndex={0}>
          {view === 'article' ? <DraftDocument markdown={markdown} /> : <pre className="draft-source" tabIndex={0} aria-label="Complete original Markdown source"><code>{markdown}</code></pre>}
        </div>
      </DataState>
    </>
  );
}