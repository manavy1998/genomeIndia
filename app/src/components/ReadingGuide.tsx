import React from 'react';
import { BookOpen, Microscope } from 'lucide-react';
import type { ReadingMode } from '../utils/plainEnglish';

interface ReadingGuideProps {
  mode: ReadingMode;
  plain: React.ReactNode;
  clinical: React.ReactNode;
}

export const ReadingGuide: React.FC<ReadingGuideProps> = ({ mode, plain, clinical }) => {
  const isPlain = mode === 'plain';
  return (
    <div className={`reading-guide ${isPlain ? 'guide-plain' : 'guide-clinical'}`}>
      <span className="guide-pill">
        {isPlain ? <BookOpen size={12} /> : <Microscope size={12} />}
        {isPlain ? 'How to read this' : 'Method & encoding'}
      </span>
      <div className="guide-text">{isPlain ? plain : clinical}</div>
    </div>
  );
};
