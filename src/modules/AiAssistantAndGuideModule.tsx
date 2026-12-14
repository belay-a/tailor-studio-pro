import { useState } from 'react';
import { BookOpen, Check, Crown, Lock, Send, Undo2 } from 'lucide-react';
import { useTailor } from '../context/TailorContext';
import { canUseFeature } from '../engines/subscriptionEngine';
import { TRANSLATIONS } from '../lib/i18n';
import type { PatternParameters, SewingGuideResult } from '../types/tailor';

interface ChatMsg {
  role: 'user' | 'assistant';
  text: string;
}

interface PendingDesignPatch {
  summary: string;
  paramUpdates: Partial<PatternParameters>;
  suggestedFabricColor?: string;
}

export function AiAssistantAndGuideModule() {
  const {
    user,
    language,
    activeParams,
    setActiveParams,
    activePieces,
    activeFabric,
    activeFabricColor,
    setActiveFabricColor,
    undoDesign,
    canUndo,
    getAuthToken,
    signInGoogle,
    subscription,
    requireFeatureAccess,
    consumeAiCredit,
    openUpgradeModal,
  } = useTailor();

  const t = TRANSLATIONS[language];

  // Design Assistant Chat State
  const [messages, setMessages] = useState<ChatMsg[]>([
    {
      role: 'assistant',
      text: 'ሰላም! እኔ "ናሆም የልብስ ሱቅ" ረዳት ነኝ። ስለ ሱቃችን ዕቃዎች (የወንድ ጫማ 3,500 ብር፣ ጂንስ ሱሪ 2,000 ብር፣ ቲሸርት 1,200 ብር)፣ አድራሻ (ቦሌ መድኃኒዓለም፣ ከኤድናሞል ጀርባ፣ ህንፃ ቁጥር 2)፣ ስልክ (0911121314)፣ የስራ ሰዓት (ከጠዋት 2፡30 እስከ ማታ 2፡00 - እሁድ ዝግ ነው) እና በአዲስ አበባ ውስጥ ነፃ ዴሊቨሪ ልረዳዎ ዝግጁ ነኝ። በምን ልረዳዎ?',
    },
  ]);
  const [input, setInput] = useState('');
  const [sending, setSending] = useState(false);
  const [pendingPatch, setPendingPatch] = useState<PendingDesignPatch | null>(null);
  const [errorMsg, setErrorMsg] = useState('');

  // Sewing Guide State
  const [level, setLevel] = useState<'beginner' | 'professional'>('professional');
  const [guide, setGuide] = useState<SewingGuideResult | null>(null);
  const [loadingGuide, setLoadingGuide] = useState(false);

  const sendDesignPrompt = async (promptText?: string) => {
    const text = (promptText ?? input).trim();
    if (!text) return;
    if (!requireFeatureAccess('ai_design_assistant')) return;
    setMessages((prev) => [...prev, { role: 'user', text }]);
    if (!promptText) setInput('');
    setSending(true);
    setErrorMsg('');

    try {
      const token = await getAuthToken();
      const resp = await fetch('/api/ai/design-assistant', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          message: text,
          currentDesign: {
            params: activeParams,
            fabricName: activeFabric?.name,
            fabricColor: activeFabricColor,
          },
          language,
        }),
      });
      const rawText = await resp.text();
      let data: {
        reply?: string;
        summary?: string;
        paramUpdates?: Partial<PatternParameters>;
        suggestedFabricColor?: string;
        error?: string;
      };
      try {
        data = JSON.parse(rawText);
      } catch {
        throw new Error(resp.ok ? 'Invalid response from AI server.' : `Server returned status ${resp.status}. Please retry.`);
      }
      if (!resp.ok) throw new Error(data.error || 'Assistant request failed');
      await consumeAiCredit();

      setMessages((prev) => [...prev, { role: 'assistant', text: data.reply || 'Updated proposal ready.' }]);
      if (data.paramUpdates && Object.keys(data.paramUpdates).length > 0) {
        setPendingPatch({
          summary: data.summary || 'Proposed garment parameter updates',
          paramUpdates: data.paramUpdates,
          suggestedFabricColor: data.suggestedFabricColor,
        });
      }
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Request failed');
    } finally {
      setSending(false);
    }
  };

  const applyPendingPatch = () => {
    if (!pendingPatch) return;
    const nextParams: PatternParameters = {
      ...activeParams,
      ...pendingPatch.paramUpdates,
    };
    setActiveParams(nextParams, true);
    if (pendingPatch.suggestedFabricColor && /^#[0-9a-fA-F]{6}$/.test(pendingPatch.suggestedFabricColor)) {
      setActiveFabricColor(pendingPatch.suggestedFabricColor);
    }
    setPendingPatch(null);
  };

  const generateSewingGuide = async () => {
    if (!requireFeatureAccess('ai_sewing_guide')) return;
    setLoadingGuide(true);
    setErrorMsg('');
    try {
      const token = await getAuthToken();
      const resp = await fetch('/api/ai/sewing-guide', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          garmentType: activeParams.garmentCategory,
          patternParams: activeParams,
          pieceNames: activePieces.map((p) => `${p.name} (Cut ${p.cutQty})`),
          fabricName: activeFabric?.name || 'Cotton',
          fabricCategory: activeFabric?.category || 'Cotton',
          level,
          language,
        }),
      });
      const rawText = await resp.text();
      let data: SewingGuideResult & { error?: string };
      try {
        data = JSON.parse(rawText) as SewingGuideResult & { error?: string };
      } catch {
        throw new Error(resp.ok ? 'Invalid response from AI server.' : `Server returned status ${resp.status}. Please retry.`);
      }
      if (!resp.ok) throw new Error(data.error || 'Guide generation failed');
      await consumeAiCredit();
      setGuide(data);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Failed to generate sewing guide');
    } finally {
      setLoadingGuide(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-xl font-bold text-zinc-900 dark:text-zinc-100">
            {t.modules['ai-guide']}
          </h1>
          <p className="text-xs text-zinc-500 mt-1">
            Conversational garment modification with preview-before-apply and AI construction sequencing.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => openUpgradeModal()}
            className="px-3 py-1.5 text-xs font-semibold rounded border border-teal-500/30 bg-teal-500/10 text-teal-600 dark:text-teal-300 hover:bg-teal-500/20 cursor-pointer"
          >
            {subscription.isPaidActive
              ? 'Unlimited Pro AI'
              : subscription.isTrialActive
              ? `${subscription.aiCredits} AI Credits Left`
              : 'Upgrade to Unlock AI'}
          </button>
          {canUndo && (
            <button
              type="button"
              onClick={undoDesign}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded bg-zinc-800 text-zinc-200 hover:bg-zinc-700 cursor-pointer"
            >
              <Undo2 className="w-3.5 h-3.5" /> Undo Last Design Change
            </button>
          )}
        </div>
      </div>

      {user && !canUseFeature(subscription, 'ai_design_assistant', true).allowed && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-amber-500/40 bg-amber-500/10 px-4 py-3 text-xs">
          <div className="flex items-center gap-2.5 text-amber-800 dark:text-amber-200">
            <Lock className="h-4 w-4 shrink-0 text-amber-500" />
            <span>{canUseFeature(subscription, 'ai_design_assistant', true).message}</span>
          </div>
          <button
            type="button"
            onClick={() => openUpgradeModal(canUseFeature(subscription, 'ai_design_assistant', true).message)}
            className="inline-flex items-center gap-1.5 rounded-md bg-teal-600 px-3 py-1.5 font-semibold text-white hover:bg-teal-500 cursor-pointer"
          >
            <Crown className="h-3.5 w-3.5" />
            Upgrade to Pro
          </button>
        </div>
      )}

      {errorMsg && (
        <div className="rounded border border-rose-500/40 bg-rose-500/10 p-3 text-xs text-rose-300">
          {errorMsg}
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Left: Conversational AI Design Assistant */}
        <div className="lg:col-span-5 rounded-lg border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 p-5 flex flex-col justify-between gap-4 min-h-[540px]">
          <div className="space-y-3">
            <h2 className="text-sm font-semibold">AI Design Assistant</h2>
            <div className="flex flex-wrap gap-1.5">
              {[
                'Make sleeves longer',
                'Change neckline to V-neck',
                'Make waist tighter',
                'Add side pockets',
                'Increase skirt flare',
              ].map((quick) => (
                <button
                  key={quick}
                  type="button"
                  disabled={!user || sending}
                  onClick={() => void sendDesignPrompt(quick)}
                  className="px-2.5 py-1 text-[11px] rounded bg-zinc-100 dark:bg-zinc-800 text-zinc-700 dark:text-zinc-300 hover:border-teal-500 border border-transparent cursor-pointer"
                >
                  {quick}
                </button>
              ))}
            </div>

            <div className="space-y-3 max-h-[300px] overflow-y-auto pr-1 pt-2">
              {messages.map((m, idx) => (
                <div
                  key={idx}
                  className={`rounded-lg p-3 text-xs leading-relaxed ${
                    m.role === 'user'
                      ? 'bg-teal-600/15 border border-teal-500/30 text-zinc-100 ml-6'
                      : 'bg-zinc-100 dark:bg-zinc-950 text-zinc-800 dark:text-zinc-200 mr-4'
                  }`}
                >
                  {m.text}
                </div>
              ))}
            </div>

            {pendingPatch && (
              <div className="rounded-lg border border-teal-500/40 bg-teal-500/10 p-3 space-y-2">
                <div className="text-xs font-semibold text-teal-300">
                  Preview Proposed Parameter Changes
                </div>
                <p className="text-xs text-zinc-300">{pendingPatch.summary}</p>
                <div className="text-[11px] font-mono text-zinc-300 space-y-0.5">
                  {Object.entries(pendingPatch.paramUpdates).map(([k, v]) => (
                    <div key={k}>
                      {k}: <span className="text-teal-300">{String(v)}</span>
                    </div>
                  ))}
                </div>
                <div className="flex items-center gap-2 pt-1">
                  <button
                    type="button"
                    onClick={applyPendingPatch}
                    className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-medium rounded bg-teal-600 text-white hover:bg-teal-500 cursor-pointer"
                  >
                    <Check className="w-3.5 h-3.5" /> Apply to 2D &amp; 3D
                  </button>
                  <button
                    type="button"
                    onClick={() => setPendingPatch(null)}
                    className="px-3 py-1.5 text-xs rounded bg-zinc-800 text-zinc-300 cursor-pointer"
                  >
                    Discard
                  </button>
                </div>
              </div>
            )}
          </div>

          {!user ? (
            <button
              type="button"
              onClick={() => void signInGoogle()}
              className="w-full py-2 text-xs font-medium rounded bg-teal-600 text-white cursor-pointer"
            >
              {t.signInGoogle} to Use AI Assistant
            </button>
          ) : (
            <form
              onSubmit={(e) => {
                e.preventDefault();
                void sendDesignPrompt();
              }}
              className="flex items-center gap-2 pt-2 border-t border-zinc-800"
            >
              <input
                type="text"
                value={input}
                onChange={(e) => setInput(e.target.value)}
                placeholder="Ask for sleeve, neckline, fit, or fabric edits..."
                className="flex-1 px-3 py-2 text-xs rounded border border-zinc-300 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-950"
              />
              <button
                type="submit"
                disabled={sending || !input.trim()}
                className="p-2 rounded bg-teal-600 text-white hover:bg-teal-500 disabled:opacity-40 cursor-pointer"
                aria-label="Send"
              >
                <Send className="w-4 h-4" />
              </button>
            </form>
          )}
        </div>

        {/* Right: AI Sewing & Construction Guide */}
        <div className="lg:col-span-7 rounded-lg border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-zinc-200 dark:border-zinc-800 pb-4">
            <div className="flex items-center gap-2">
              <BookOpen className="w-4 h-4 text-teal-500" />
              <h2 className="text-sm font-semibold">AI Sewing &amp; Construction Guide</h2>
            </div>

            <div className="flex items-center gap-2">
              <div className="flex items-center p-1 rounded bg-zinc-200 dark:bg-zinc-800">
                {(['beginner', 'professional'] as const).map((lv) => (
                  <button
                    key={lv}
                    type="button"
                    onClick={() => setLevel(lv)}
                    className={`px-2.5 py-1 text-xs rounded capitalize cursor-pointer ${
                      level === lv ? 'bg-zinc-950 text-teal-400' : 'text-zinc-400'
                    }`}
                  >
                    {lv}
                  </button>
                ))}
              </div>
              <button
                type="button"
                disabled={!user || loadingGuide}
                onClick={() => void generateSewingGuide()}
                className="px-3.5 py-1.5 text-xs font-medium rounded bg-teal-600 text-white hover:bg-teal-500 disabled:opacity-40 cursor-pointer"
              >
                {loadingGuide ? 'Generating...' : 'Generate Guide'}
              </button>
            </div>
          </div>

          {!guide ? (
            <div className="py-12 text-center text-xs text-zinc-500">
              Click Generate Guide to produce tailored cutting, fabric prep, seam allowance, and step-by-step assembly instructions for the active {activeParams.garmentCategory.replace('_', ' ')} pattern.
            </div>
          ) : (
            <div className="space-y-5 text-xs">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="rounded bg-zinc-50 dark:bg-zinc-950 p-3 space-y-1.5">
                  <div className="font-semibold text-zinc-900 dark:text-zinc-100">
                    Pattern Piece Checklist
                  </div>
                  {guide.patternPieceChecklist.map((item, i) => (
                    <div key={i} className="text-zinc-400">· {item}</div>
                  ))}
                </div>
                <div className="rounded bg-zinc-50 dark:bg-zinc-950 p-3 space-y-1.5">
                  <div className="font-semibold text-zinc-900 dark:text-zinc-100">
                    Tools &amp; Estimated Time ({guide.estimatedTimeMinutes} min)
                  </div>
                  {guide.requiredTools.map((tool, i) => (
                    <div key={i} className="text-zinc-400">· {tool}</div>
                  ))}
                </div>
              </div>

              <div className="space-y-2">
                <div className="font-semibold text-zinc-900 dark:text-zinc-100">
                  Sequenced Construction Steps
                </div>
                <div className="space-y-2">
                  {guide.sewingSequence.map((step) => (
                    <div
                      key={step.stepNumber}
                      className="rounded border border-zinc-200 dark:border-zinc-800 p-3 space-y-1"
                    >
                      <div className="flex items-center justify-between font-semibold">
                        <span>
                          {step.stepNumber}. {step.title}
                        </span>
                        <span className="font-mono text-teal-400">
                          SA {step.seamAllowanceCm} cm · {step.stitchType}
                        </span>
                      </div>
                      <p className="text-zinc-400 leading-relaxed">{step.instruction}</p>
                      {step.tip && <p className="text-[11px] text-amber-400/90">Tip: {step.tip}</p>}
                    </div>
                  ))}
                </div>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
