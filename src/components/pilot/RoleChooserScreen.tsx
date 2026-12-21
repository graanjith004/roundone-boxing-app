import React from 'react';
import { ShieldCheck, Users } from 'lucide-react';
import type { AccountRole } from '../../lib/firestoreStore';

interface RoleChooserScreenProps {
  userName?: string;
  onChoose: (role: AccountRole) => void | Promise<void>;
}

/**
 * Part 12 & Part 15: Shown once after Google sign-in ("I am a student" / "I am a coach").
 * Never shown before sign-in so the first screen stays simple with "Continue with Google".
 */
export const RoleChooserScreen: React.FC<RoleChooserScreenProps> = ({ userName, onChoose }) => (
  <div
    data-testid="role-chooser-screen"
    style={{
      minHeight: '100vh',
      backgroundColor: '#f5f7fb',
      padding: '28px 18px',
      display: 'flex',
      alignItems: 'center',
      justifyContent: 'center',
    }}
  >
    <div
      style={{
        width: '100%',
        maxWidth: '420px',
        backgroundColor: '#ffffff',
        border: '1px solid #eceff5',
        borderRadius: '24px',
        padding: '24px 20px',
        display: 'flex',
        flexDirection: 'column',
        gap: '14px',
        textAlign: 'center',
      }}
    >
      <h1 style={{ margin: 0, fontSize: '22px', fontWeight: 900, color: '#111318' }}>
        {userName ? `Welcome, ${userName}` : 'Welcome to RoundOne'}
      </h1>
      <p style={{ margin: 0, fontSize: '13px', color: '#475569' }}>
        How will you use RoundOne? You can change this later in Profile.
      </p>

      <button
        type="button"
        data-testid="choose-role-student"
        onClick={() => void onChoose('boxer')}
        style={{
          minHeight: '56px',
          borderRadius: '14px',
          border: 'none',
          backgroundColor: '#2557ff',
          color: '#ffffff',
          fontSize: '15px',
          fontWeight: 900,
          cursor: 'pointer',
          display: 'inline-flex',
          alignItems: 'center',
          justifyContent: 'center',
          gap: '8px',
        }}
      >
        <Users size={18} /> I am a student
      </button>

      <button
        type="button"
        data-testid="choose-role-coach"
        onClick={() => void onChoose('coach')}
        style={{
          minHeight: '56px',
          borderRadius: '14px',
          border: '1.5px solid #cbd5e1',
          backgroundColor: '#ffffff',
          color: '#111318',
          fontSize: '15px',
          fontWeight: 900,
          cursor: 'pointer',
          display: 'inline-flex',
          alignItems: 'center',
          justifyContent: 'center',
          gap: '8px',
        }}
      >
        <ShieldCheck size={18} color="#2557ff" /> I am a coach
      </button>
    </div>
  </div>
);
