import React, { useEffect, useState } from 'react';
import {
  Users,
  MessageSquare,
  Terminal,
  ChevronRight,
  BarChart2,
  TrendingUp,
  ShieldAlert,
  Database,
} from 'lucide-react';
import { Boxer } from '../types';
import { dataService } from '../data';
import { detectMode, AppMode } from '../data/mode';

export const CoachViewScreen: React.FC = () => {
  const [boxers, setBoxers] = useState<Boxer[]>([]);
  const [loadingBoxers, setLoadingBoxers] = useState(true);
  const [boxersError, setBoxersError] = useState<string | null>(null);
  const [mode, setMode] = useState<AppMode>('static');
  const [question, setQuestion] = useState('');
  const [isAsking, setIsAsking] = useState(false);
  const [askResult, setAskResult] = useState<{
    answer: string;
    sql: string;
    rows: Record<string, unknown>[];
    notice?: string;
    fromSavedRun?: boolean;
  } | null>(null);

  const sampleQuestions = [
    'Most common mistake this week and in which gym',
    'Top 5 boxers by guard improvement',
    'Which gym needs the most stance work',
    'Average score by level',
    'Average total score per week for the last 8 weeks',
  ];

  useEffect(() => {
    detectMode().then(setMode);
    setLoadingBoxers(true);
    dataService
      .getBoxers()
      .then((list) => {
        setBoxers(list);
        setBoxersError(null);
      })
      .catch(() => setBoxersError('Could not load roster data.'))
      .finally(() => setLoadingBoxers(false));
  }, []);

  const handleAsk = async (queryText: string) => {
    const q = queryText || question;
    if (!q.trim()) return;
    setQuestion(q);
    setIsAsking(true);
    try {
      const result = await dataService.askData(q);
      const isSavedRun = mode !== 'cloud' && result.rows && result.rows.length > 0;
      setAskResult({ ...result, fromSavedRun: isSavedRun });
    } catch {
      setAskResult({
        answer: 'Could not run query right now. Try one of the saved questions below.',
        sql: '',
        rows: [],
      });
    } finally {
      setIsAsking(false);
    }
  };

  // Highlight boxers who need guard attention (lowest latest scores in sample data)
  const needsGuardWork = [...boxers]
    .filter((b) => typeof b.latest_score === 'number')
    .sort((a, b) => (a.latest_score ?? 100) - (b.latest_score ?? 100))
    .slice(0, 3);

  return (
    <div style={{ padding: '12px 16px 96px 16px', maxWidth: '480px', margin: '0 auto' }}>
      {/* Header */}
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: '14px', gap: '8px' }}>
        <div>
          <div style={{ display: 'flex', alignItems: 'center', gap: '8px', marginBottom: '4px' }}>
            <Users size={20} color="#ff3b30" />
            <h1 style={{ fontSize: '24px', fontWeight: 900, margin: 0 }}>GYM COACH HQ</h1>
          </div>
          <p style={{ margin: 0, fontSize: '12px', color: '#8e8e93' }}>
            3 Chennai Gyms &bull; 40 Boxers &bull; Coach Analytics
          </p>
        </div>
        <span
          data-testid="sample-data-badge"
          style={{
            backgroundColor: '#2a1f0d',
            border: '1px solid #5a4318',
            color: '#ffb340',
            borderRadius: '8px',
            padding: '4px 8px',
            fontSize: '10px',
            fontWeight: 800,
            letterSpacing: '0.04em',
            whiteSpace: 'nowrap',
          }}
        >
          SAMPLE DATA
        </span>
      </div>

      {/* Gym-Owner Value Spotlight Cards */}
      <div
        data-testid="gym-owner-highlights"
        style={{
          display: 'grid',
          gridTemplateColumns: '1fr 1fr',
          gap: '10px',
          marginBottom: '16px',
        }}
      >
        {/* Most Improved This Month */}
        <div
          style={{
            backgroundColor: '#101a14',
            border: '1px solid #1e422b',
            borderRadius: '14px',
            padding: '12px',
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: '6px', marginBottom: '6px' }}>
            <TrendingUp size={14} color="#34c759" />
            <span style={{ fontSize: '10px', fontWeight: 800, color: '#34c759', letterSpacing: '0.04em' }}>
              MOST IMPROVED
            </span>
          </div>
          <div style={{ fontSize: '15px', fontWeight: 900, color: '#fff' }}>Karthik Raja</div>
          <div style={{ fontSize: '12px', color: '#a7f3d0', marginTop: '2px' }}>+3.6 guard pts</div>
          <div style={{ fontSize: '10px', color: '#8e8e93', marginTop: '6px' }}>
            Also rising: Keerthi (+3.4), Manoj (+3.3) &bull; Sample data
          </div>
        </div>

        {/* Keeps Dropping Guard */}
        <div
          style={{
            backgroundColor: '#1d1213',
            border: '1px solid #4a2022',
            borderRadius: '14px',
            padding: '12px',
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: '6px', marginBottom: '6px' }}>
            <ShieldAlert size={14} color="#ff453a" />
            <span style={{ fontSize: '10px', fontWeight: 800, color: '#ff453a', letterSpacing: '0.04em' }}>
              DROPPING GUARD
            </span>
          </div>
          <div style={{ fontSize: '15px', fontWeight: 900, color: '#fff' }}>
            {needsGuardWork[0]?.name ?? 'Madras Boxing Club'}
          </div>
          <div style={{ fontSize: '12px', color: '#ff9995', marginTop: '2px' }}>
            {needsGuardWork[0]?.latest_score ? `Score ${needsGuardWork[0].latest_score}/100` : '166 guard drops/wk'}
          </div>
          <div style={{ fontSize: '10px', color: '#8e8e93', marginTop: '6px' }}>
            {needsGuardWork.slice(1).map((b) => b.name.split(' ')[0]).join(', ') || 'Needs guard drills'} &bull; Sample data
          </div>
        </div>
      </div>

      {/* Ask Your Data Card */}
      <div
        style={{
          backgroundColor: '#16161e',
          border: '1px solid #2b2b3a',
          borderRadius: '16px',
          padding: '16px',
          marginBottom: '18px',
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '10px', gap: '8px' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
            <MessageSquare size={16} color="#ff3b30" />
            <span style={{ fontSize: '14px', fontWeight: 800, color: '#fff' }}>ASK YOUR DATA</span>
          </div>
          {mode !== 'cloud' && (
            <span style={{ fontSize: '10px', fontWeight: 700, color: '#ffb340' }}>
              Saved BigQuery answers
            </span>
          )}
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
              minWidth: 0,
              minHeight: '44px',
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
              minHeight: '44px',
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

        {/* 5 Saved Demo Question Chips */}
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: '6px' }}>
          {sampleQuestions.map((sq, i) => (
            <button
              key={i}
              onClick={() => handleAsk(sq)}
              data-testid={`saved-q-${i}`}
              style={{
                minHeight: '36px',
                backgroundColor: '#1e1e28',
                border: '1px solid #333346',
                borderRadius: '14px',
                padding: '6px 12px',
                fontSize: '11px',
                color: '#e4e4e7',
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
            data-testid="ask-result"
            style={{
              marginTop: '14px',
              padding: '14px',
              backgroundColor: '#0c0c10',
              border: '1px solid #232330',
              borderRadius: '12px',
            }}
          >
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '6px', gap: '6px', flexWrap: 'wrap' }}>
              <span style={{ fontSize: '12px', fontWeight: 700, color: '#34c759' }}>
                GEMINI DATA INSIGHT
              </span>
              {askResult.fromSavedRun && (
                <span
                  data-testid="saved-bq-label"
                  style={{
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: '4px',
                    fontSize: '10px',
                    fontWeight: 700,
                    color: '#ffb340',
                    backgroundColor: '#2a1f0d',
                    border: '1px solid #5a4318',
                    padding: '2px 8px',
                    borderRadius: '6px',
                  }}
                >
                  <Database size={10} />
                  Answer from a saved BigQuery run
                </span>
              )}
            </div>

            <div style={{ fontSize: '13px', color: '#e4e4e7', lineHeight: 1.5, marginBottom: askResult.sql || askResult.rows.length ? '12px' : 0 }}>
              {askResult.answer}
            </div>

            {askResult.sql && (
              <div style={{ marginBottom: '12px' }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: '4px', fontSize: '11px', color: '#8e8e93', marginBottom: '4px' }}>
                  <Terminal size={12} /> BigQuery SQL:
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

            {askResult.rows && askResult.rows.length > 0 && (
              <div>
                <div style={{ display: 'flex', alignItems: 'center', gap: '4px', fontSize: '11px', color: '#8e8e93', marginBottom: '6px' }}>
                  <BarChart2 size={12} /> Rows ({askResult.rows.length}) &bull; Sample data:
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
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '14px', gap: '8px' }}>
          <h2 style={{ fontSize: '14px', fontWeight: 800, margin: 0, color: '#fff' }}>
            REGISTERED BOXERS ({boxers.length})
          </h2>
          <span style={{ fontSize: '11px', color: '#ffb340', fontWeight: 700 }}>Sample data &bull; Chennai</span>
        </div>

        {loadingBoxers && (
          <div style={{ textAlign: 'center', padding: '16px', fontSize: '13px', color: '#8e8e93' }}>
            Loading roster...
          </div>
        )}

        {boxersError && (
          <div style={{ padding: '12px', backgroundColor: '#2b1414', borderRadius: '8px', fontSize: '12px', color: '#ff9995' }}>
            {boxersError}
          </div>
        )}

        {!loadingBoxers && !boxersError && (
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
                <div style={{ minWidth: 0 }}>
                  <div style={{ fontSize: '14px', fontWeight: 700, color: '#fff' }}>{b.name}</div>
                  <div style={{ fontSize: '11px', color: '#8e8e93' }}>
                    {b.gym_name || 'Madras Boxing Club'} &bull; <span style={{ color: '#ffb800' }}>{b.level}</span>
                  </div>
                </div>

                <div style={{ display: 'flex', alignItems: 'center', gap: '10px', flexShrink: 0 }}>
                  <div style={{ textAlign: 'right' }}>
                    <div style={{ fontSize: '16px', fontWeight: 900, color: '#fff' }}>{b.latest_score ?? 78}</div>
                    <div style={{ fontSize: '10px', color: '#71717a' }}>SCORE</div>
                  </div>
                  <ChevronRight size={16} color="#71717a" />
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
};
