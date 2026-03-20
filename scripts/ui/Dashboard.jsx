import React, { useState } from 'react';
import './Dashboard.css';

const panels = [
  { key: 'overview', label: 'Overview' },
  { key: 'pipeline', label: 'Pipeline' },
  { key: 'web', label: 'Web Tests' },
  { key: 'api', label: 'Public API' },
  { key: 'auth', label: 'Auth API' },
  { key: 'routes', label: 'Routes' },
  { key: 'summary', label: 'Summary' },
  { key: 'artifacts', label: 'Artifacts' },
];

export default function Dashboard({ data }) {
  const [activePanel, setActivePanel] = useState('overview');

  return (
    <div className="shell">
      <aside className="sidebar">
        <h1>QA Control Panel</h1>
        <p>One place for pipeline state, API probe coverage, authenticated checks, web suite output, raw artifacts, and the generated summary.</p>
        <div className="meta">Generated: {data.generatedAt}</div>
        <div className="meta" style={{ marginTop: 10 }}>Pipeline finished: {data.pipeline.finishedAt}</div>
        <nav className="nav" aria-label="Dashboard sections">
          {panels.map(panel => (
            <button
              key={panel.key}
              className={activePanel === panel.key ? 'active' : ''}
              onClick={() => setActivePanel(panel.key)}
            >
              {panel.label}
            </button>
          ))}
        </nav>
      </aside>
      <main className="main">
        {panels.map(panel => (
          <section
            key={panel.key}
            id={`panel-${panel.key}`}
            className={`panel${activePanel === panel.key ? ' active' : ''}`}
            style={{ display: activePanel === panel.key ? 'block' : 'none' }}
          >
            <h3>{panel.label}</h3>
            {/* Panel content goes here. You can render each panel's data based on panel.key */}
          </section>
        ))}
      </main>
    </div>
  );
}