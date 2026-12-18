import React, { useState } from 'react';
import { HelpCircle } from 'lucide-react';
import { GLOSSARY_ITEMS } from '../utils/plainEnglish';

export const GlossaryStrip: React.FC = () => {
  const [activeTerm, setActiveTerm] = useState<string | null>(null);
  const selected = GLOSSARY_ITEMS.find((g) => g.term === activeTerm) ?? null;

  return (
    <div className="glossary-strip" aria-label="Plain-English genomics glossary">
      <div className="glossary-row">
        <span className="glossary-label">
          <HelpCircle size={13} />
          New to genomics? Tap any term:
        </span>
        <div className="glossary-pills">
          {GLOSSARY_ITEMS.map((item) => {
            const active = activeTerm === item.term;
            return (
              <button
                key={item.term}
                type="button"
                className={`glossary-pill ${active ? 'active' : ''}`}
                aria-expanded={active}
                onClick={() => setActiveTerm(active ? null : item.term)}
              >
                <span>{item.term}</span>
              </button>
            );
          })}
        </div>
      </div>

      {selected && (
        <div className="glossary-card">
          <div>
            <strong>{selected.term}</strong>{' '}
            <span className="badge badge-carrier" style={{ marginLeft: 4 }}>
              {selected.plainTitle}
            </span>
          </div>
          <p style={{ margin: '4px 0 0', fontSize: 13, color: 'var(--ink-secondary)' }}>
            {selected.body}
          </p>
        </div>
      )}
    </div>
  );
};
