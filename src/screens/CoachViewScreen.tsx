import React from 'react';
import { Users } from 'lucide-react';

export const CoachViewScreen: React.FC = () => {
  return (
    <div style={{ padding: '20px 16px 96px 16px', maxWidth: '480px', margin: '0 auto', color: '#ffffff' }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: '8px', marginBottom: '8px' }}>
        <Users size={20} color="#ff3b30" />
        <h1 style={{ fontSize: '22px', fontWeight: 900, margin: 0 }}>COACH VIEW</h1>
      </div>
      <p style={{ margin: 0, fontSize: '13px', color: '#a1a1aa', lineHeight: 1.5 }}>
        Student progress appears here once club members share their training summaries.
      </p>
    </div>
  );
};
