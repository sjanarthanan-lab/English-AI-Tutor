import { useEffect, useState } from 'react';
import { Navigation } from './components/Navigation';
import { HomeView } from './components/HomeView';
import { TalkView } from './components/TalkView';
import { PracticeView } from './components/PracticeView';
import { LearningView } from './components/LearningView';
import {
  acknowledgeParentNotice,
  clearAllLocalProgress,
  loadProgress,
  recordCompletedSession,
  updateVoicePreference,
} from './lib/storage';
import type {
  AppTab,
  BuddyVoice,
  ConversationMode,
  HealthInfo,
  LearningProgress,
  SessionAnalysisResult,
} from './types';

export default function App() {
  const [activeTab, setActiveTab] = useState<AppTab>('home');
  const [activeMode, setActiveMode] = useState<ConversationMode>('free_talk');
  const [progress, setProgress] = useState<LearningProgress>(() => loadProgress());
  const [health, setHealth] = useState<HealthInfo | null>(null);

  useEffect(() => {
    fetch('/api/health')
      .then((res) => res.json())
      .then((data: HealthInfo) => setHealth(data))
      .catch(() => setHealth(null));
  }, []);

  const handleStartMode = (mode: ConversationMode = 'free_talk') => {
    setActiveMode(mode);
    setActiveTab('talk');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleSelectTab = (tab: AppTab) => {
    setActiveTab(tab);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleSessionCompleted = (payload: {
    mode: ConversationMode;
    durationSeconds: number;
    turnCount: number;
    analysis: SessionAnalysisResult | null;
  }) => {
    setProgress((prev) => recordCompletedSession(prev, payload));
  };

  const handleVoiceChange = (voice: BuddyVoice) => {
    setProgress((prev) => updateVoicePreference(prev, voice));
  };

  const handleToggleParentNotice = (ack: boolean) => {
    setProgress((prev) => acknowledgeParentNotice(prev, ack));
  };

  const handleResetProgress = () => {
    setProgress(clearAllLocalProgress());
  };

  return (
    <div className="min-h-screen bg-canvas text-ink pb-20 md:pb-10">
      <Navigation
        activeTab={activeTab}
        onSelectTab={handleSelectTab}
        onStartTalking={() => handleStartMode(activeMode)}
      />

      <main>
        {activeTab === 'home' && (
          <HomeView
            progress={progress}
            onStartMode={handleStartMode}
            onOpenLearning={() => handleSelectTab('learning')}
          />
        )}

        {activeTab === 'talk' && (
          <TalkView
            mode={activeMode}
            onChangeMode={setActiveMode}
            preferredVoice={progress.preferredVoice}
            onChangeVoice={handleVoiceChange}
            health={health}
            onSessionCompleted={handleSessionCompleted}
            onOpenLearning={() => handleSelectTab('learning')}
          />
        )}

        {activeTab === 'practice' && (
          <PracticeView
            vocabulary={progress.vocabulary}
            preferredVoice={progress.preferredVoice}
            onStartMode={handleStartMode}
          />
        )}

        {activeTab === 'learning' && (
          <LearningView
            progress={progress}
            onStartTalking={handleStartMode}
            onChangeVoice={handleVoiceChange}
            onToggleParentNotice={handleToggleParentNotice}
            onResetProgress={handleResetProgress}
          />
        )}
      </main>
    </div>
  );
}
