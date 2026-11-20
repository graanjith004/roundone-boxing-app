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
        backgroundColor: '#121217',
        border: '1px solid #23232c',
        borderRadius: '12px',
        padding: '10px 12px',
        marginBottom: '12px',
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
            fontSize: '12px',
            fontWeight: 800,
            color: '#a1a1aa',
            letterSpacing: '0.04em',
            whiteSpace: 'nowrap',
          }}
        >
          VOICE COACH
        </span>

        <div style={{ display: 'flex', alignItems: 'center', gap: '6px', flexWrap: 'wrap' }}>
          <div role="group" aria-label="Voice coach" style={{ display: 'flex', gap: '6px' }}>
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
                    minHeight: '44px',
                    padding: '4px 12px',
                    borderRadius: '8px',
                    border: active ? '1px solid #ff3b30' : '1px solid #2e2e3a',
                    backgroundColor: active ? '#2c1414' : '#181822',
                    color: active ? '#fff' : '#8e8e93',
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
              minHeight: '44px',
              padding: '4px 12px',
              borderRadius: '8px',
              border: playingSample ? '1px solid #ff9500' : '1px solid #323242',
              backgroundColor: playingSample ? '#2a1f0d' : '#1c1c26',
              color: playingSample ? '#ffb800' : '#e4e4e7',
              fontSize: '12px',
              fontWeight: 700,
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
