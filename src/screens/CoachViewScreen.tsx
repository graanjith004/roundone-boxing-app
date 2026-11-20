import React, { useEffect, useState } from 'react';
import { Users, Search, MessageSquare, Terminal, ChevronRight, BarChart2 } from 'lucide-react';
import { Boxer } from '../types';
import { dataService } from '../data';

export const CoachViewScreen: React.FC = () => {
  const [boxers, setBoxers] = useState<Boxer[]>([]);
  const [question, setQuestion] = useState('');
  const [isAsking, setIsAsking] = useState(false);
  const [askResult, setAskResult] = useState<{
    answer: string;
    sql: string;
    rows: Record<string, unknown>[];
  } | null>(null);

  const sampleQuestions = [
    'Most common mistake this week and in which gym',
    'Top 5 boxers by guard improvement',
    'Which gym needs the most stance work',
    'Average score by level',
    'Average total score per week for the last 8 weeks',
  ];

  useEffect(() => {
    dataService.getBoxers().then(setBoxers);
  }, []);

  const handleAsk = async (queryText: string) => {
    const q = queryText || question;
    if (!q.trim()) return;
    setQuestion(q);
    setIsAsking(true);
    const result = await dataService.askData(q);
    setAskResult(result);
    setIsAsking(false);
  };

  return (
    <div style={{ padding: '20px 16px 90px 16px', maxWidth: '480px', margin: '0 auto' }}>
      {/* Header */}
      <div style={{ marginBottom: '18px' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '8px', marginBottom: '4px' }}>
          <Users size={20} color="#ff3b30" />
          <h1 style={{ fontSize: '24px', fontWeight: 800, margin: 0 }}>GYM COACH HQ</h1>
        </div>
        <p style={{ margin: 0, fontSize: '13px', color: '#8e8e93' }}>
          Chennai Boxers Fleet Telemetry &bull; Natural Language Analytics
        </p>
      </div>

      {/* Ask Your Data Card */}
      <div
        style={{
          backgroundColor: '#16161e',
          border: '1px solid #2b2b3a',
          borderRadius: '16px',
          padding: '16px',
          marginBottom: '20px',
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: '8px', marginBottom: '10px' }}>
          <MessageSquare size={16} color="#ff3b30" />
          <span style={{ fontSize: '14px', fontWeight: 800, color: '#fff' }}>ASK YOUR DATA</span>
        </div>

        {/* Input box */}
        <div style={{ display: 'flex', gap: '8px', marginBottom: '10px' }}>
          <input
            type="text"
            placeholder="e.g. Which gym needs the most stance work?"
            value={question}
            onChange={(e) => setQuestion(e.target.value)}
            onKeyDown={(e) => e.key === 'Enter' && handleAsk(question)}
            style={{
              flex: 1,
              backgroundColor: '#0d0d12',
              border: '1px solid #282834',
              borderRadius: '10px',
              padding: '10px 12px',
              color: '#fff',
              fontSize: '13px',
              outline: 'none',
            }}
          />
          <button
            onClick={() => handleAsk(question)}
            disabled={isAsking}
            className="touch-target"
            style={{
              backgroundColor: '#ff3b30',
              border: 'none',
              borderRadius: '10px',
              padding: '0 16px',
              color: '#fff',
              fontWeight: 800,
              fontSize: '13px',
              cursor: isAsking ? 'not-allowed' : 'pointer',
            }}
          >
            {isAsking ? '...' : 'ASK'}
          </button>
        </div>

        {/* Sample Question Pills */}
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: '6px' }}>
          {sampleQuestions.map((sq, i) => (
            <button
              key={i}
              onClick={() => handleAsk(sq)}
              style={{
                backgroundColor: '#1e1e28',
                border: '1px solid #333346',
                borderRadius: '14px',
                padding: '4px 10px',
                fontSize: '11px',
                color: '#d1d1d6',
                cursor: 'pointer',
                textAlign: 'left',
              }}
            >
              {sq}
            </button>
          ))}
        </div>

        {/* Answer Output */}
        {askResult && (
          <div
            style={{
              marginTop: '16px',
              padding: '14px',
              backgroundColor: '#0c0c10',
              border: '1px solid #232330',
              borderRadius: '12px',
            }}
          >
            <div style={{ fontSize: '12px', fontWeight: 700, color: '#34c759', marginBottom: '6px' }}>
              GEMINI DATA INSIGHT
            </div>
            <div style={{ fontSize: '13px', color: '#e4e4e7', lineHeight: 1.5, marginBottom: '12px' }}>
              {askResult.answer}
            </div>

            {/* Generated SQL Dropdown / Display */}
            {askResult.sql && (
              <div style={{ marginBottom: '12px' }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: '4px', fontSize: '11px', color: '#8e8e93', marginBottom: '4px' }}>
                  <Terminal size={12} /> Generated BigQuery SQL:
                </div>
                <pre
                  style={{
                    backgroundColor: '#15151c',
                    padding: '8px 10px',
                    borderRadius: '6px',
                    fontSize: '11px',
                    color: '#ffb800',
                    margin: 0,
                    overflowX: 'auto',
                    whiteSpace: 'pre-wrap',
                  }}
                >
                  {askResult.sql}
                </pre>
              </div>
            )}

            {/* Rows Table */}
            {askResult.rows && askResult.rows.length > 0 && (
              <div>
                <div style={{ display: 'flex', alignItems: 'center', gap: '4px', fontSize: '11px', color: '#8e8e93', marginBottom: '6px' }}>
                  <BarChart2 size={12} /> BigQuery Rows ({askResult.rows.length}):
                </div>
                <div style={{ overflowX: 'auto' }}>
                  <table style={{ width: '100%', fontSize: '11px', borderCollapse: 'collapse', textAlign: 'left' }}>
                    <thead>
                      <tr style={{ borderBottom: '1px solid #282834', color: '#a1a1aa' }}>
                        {Object.keys(askResult.rows[0]).map((key) => (
                          <th key={key} style={{ padding: '6px 4px' }}>{key}</th>
                        ))}
                      </tr>
                    </thead>
                    <tbody>
                      {askResult.rows.slice(0, 5).map((row, idx) => (
                        <tr key={idx} style={{ borderBottom: '1px solid #1a1a24', color: '#d1d1d6' }}>
                          {Object.values(row).map((val, cIdx) => (
                            <td key={cIdx} style={{ padding: '6px 4px' }}>{String(val)}</td>
                          ))}
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            )}
          </div>
        )}
      </div>

      {/* Boxers Roster Table */}
      <div
        style={{
          backgroundColor: '#131317',
          border: '1px solid #23232c',
          borderRadius: '14px',
          padding: '16px',
        }}
      >
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '14px' }}>
          <h2 style={{ fontSize: '14px', fontWeight: 800, margin: 0, color: '#fff' }}>
            REGISTERED BOXERS ({boxers.length})
          </h2>
          <span style={{ fontSize: '11px', color: '#8e8e93' }}>Chennai Region</span>
        </div>

        <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
          {boxers.map((b) => (
            <div
              key={b.id}
              style={{
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                padding: '10px 12px',
                backgroundColor: '#181820',
                border: '1px solid #262634',
                borderRadius: '10px',
              }}
            >
              <div>
                <div style={{ fontSize: '14px', fontWeight: 700, color: '#fff' }}>{b.name}</div>
                <div style={{ fontSize: '11px', color: '#8e8e93' }}>
                  {b.gym_name || 'Madras Boxing Club'} &bull; <span style={{ color: '#ffb800' }}>{b.level}</span>
                </div>
              </div>

              <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                <div style={{ textAlign: 'right' }}>
                  <div style={{ fontSize: '16px', fontWeight: 900, color: '#fff' }}>{b.latest_score || 78}</div>
                  <div style={{ fontSize: '10px', color: '#71717a' }}>SCORE</div>
                </div>
                <ChevronRight size={16} color="#71717a" />
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
};
