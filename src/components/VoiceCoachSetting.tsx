import React, { useState } from 'react';
import { Volume2 } from 'lucide-react';
import {
  VoiceCoach,
  VOICE_SAMPLE_TEXT,
  audioQueue,
  voiceFileForCue,
} from '../lib/audioQueue';
import { Language, speechLocale } from '../lib/i18n';

interface VoiceCoachSettingProps {
  voiceCoach: VoiceCoach;
  language?: Language;
  onChangeVoiceCoach: (voice: VoiceCoach) => void;
}

const OPTIONS: { value: VoiceCoach; label: string }[] = [
  { value: 'female', label: 'Female' },
  { value: 'male', label: 'Male' },
];

export const VoiceCoachSetting: React.FC<VoiceCoachSettingProps> = ({
  voiceCoach,
  language = 'en',
  onChangeVoiceCoach,
}) => {
  const [playingSample, setPlayingSample] = useState(false);

  const handleSelect = (next: VoiceCoach) => {
    if (next === voiceCoach) return;
    audioQueue.stop();
    setPlayingSample(false);
    onChangeVoiceCoach(next);
  };

  const handlePlaySample = () => {
    setPlayingSample(true);
    audioQueue.playNow({
      file: voiceFileForCue('sample', language),
      text: VOICE_SAMPLE_TEXT[language],
      locale: speechLocale(language),
      rate: 1.05,
      voice: voiceCoach,
      onEnd: () => setPlayingSample(false),
    });
  };

  return (
    <div
      data-testid="voice-coach-setting"
      style={{
        backgroundColor: '#ffffff',
        border: '1px solid #eceff5',
        borderRadius: '18px',
        padding: '12px 14px',
        marginBottom: '12px',
        boxShadow: '0 6px 18px rgba(15, 23, 42, 0.04)',
      }}
    >
      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: '8px',
          flexWrap: 'wrap',
        }}
      >
        <span
          style={{
            fontSize: '11px',
            fontWeight: 900,
            color: '#64748b',
            letterSpacing: '0.04em',
            whiteSpace: 'nowrap',
          }}
        >
          VOICE COACH
        </span>

        <div style={{ display: 'flex', alignItems: 'center', gap: '6px', flexWrap: 'wrap' }}>
          <div role="group" aria-label="Voice coach" style={{ display: 'flex', gap: '5px' }}>
            {OPTIONS.map((opt) => {
              const active = voiceCoach === opt.value;
              return (
                <button
                  key={opt.value}
                  type="button"
                  onClick={() => handleSelect(opt.value)}
                  aria-pressed={active}
                  data-testid={`voice-coach-${opt.value}`}
                  style={{
                    minHeight: '38px',
                    padding: '4px 12px',
                    borderRadius: '10px',
                    border: active ? '1.5px solid #2557ff' : '1px solid #e2e8f0',
                    backgroundColor: active ? '#eef2ff' : '#f8fafc',
                    color: active ? '#2557ff' : '#64748b',
                    fontSize: '12px',
                    fontWeight: 800,
                    cursor: 'pointer',
                  }}
                >
                  {opt.label}
                </button>
              );
            })}
          </div>

          <button
            type="button"
            onClick={handlePlaySample}
            data-testid="voice-play-sample"
            aria-label={`Play ${voiceCoach} voice sample`}
            style={{
              minHeight: '38px',
              padding: '4px 12px',
              borderRadius: '10px',
              border: playingSample ? '1.5px solid #2557ff' : '1px solid #e2e8f0',
              backgroundColor: playingSample ? '#2557ff' : '#111318',
              color: '#ffffff',
              fontSize: '12px',
              fontWeight: 800,
              cursor: 'pointer',
              display: 'inline-flex',
              alignItems: 'center',
              gap: '6px',
              whiteSpace: 'nowrap',
            }}
          >
            <Volume2 size={14} />
            {playingSample ? 'Playing...' : 'Play sample'}
          </button>
        </div>
      </div>
    </div>
  );
};
