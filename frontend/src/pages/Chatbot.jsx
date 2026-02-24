// Chatbot Page - AI Travel Assistant with typing animation, regenerate, and context awareness
import React, { useState, useRef, useEffect, useCallback } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { Send, Bot, User, Sparkles, Loader2, Trash2, RefreshCw, ChevronDown } from 'lucide-react';
import { chatApi, plansApi } from '../services/api';
import AnimatedPage from '../components/ui/AnimatedPage';

const suggestions = [
  '🗼 Best time to visit Paris?',
  '💰 Budget tips for Tokyo',
  '🏖️ Hidden beaches in Thailand',
  '🧘 Wellness retreats in Bali',
  '🍜 Best street food cities',
  '🏔️ Solo trekking guide for Nepal',
];

// Typing animation component
function TypingText({ text, onComplete }) {
  const [displayText, setDisplayText] = useState('');
  const [isComplete, setIsComplete] = useState(false);
  const indexRef = useRef(0);

  useEffect(() => {
    if (!text) return;
    setDisplayText('');
    indexRef.current = 0;
    setIsComplete(false);

    const interval = setInterval(() => {
      indexRef.current += 1;
      const chunk = Math.min(indexRef.current * 3, text.length); // 3 chars at a time for speed
      setDisplayText(text.slice(0, chunk));
      if (chunk >= text.length) {
        clearInterval(interval);
        setIsComplete(true);
        onComplete?.();
      }
    }, 15);

    return () => clearInterval(interval);
  }, [text]);

  return (
    <span>
      {displayText}
      {!isComplete && <span className="inline-block w-1.5 h-4 bg-primary-400 animate-pulse ml-0.5 align-text-bottom rounded-full" />}
    </span>
  );
}

function Chatbot() {
  const [messages, setMessages] = useState([
    {
      id: 'welcome',
      role: 'assistant',
      content: "Hey there! 👋 I'm your AI travel assistant powered by advanced AI. Ask me anything about destinations, planning tips, safety advice, or local recommendations. Where are you thinking of going?",
      isTyped: true,
    },
  ]);
  const [input, setInput] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const [selectedTrip, setSelectedTrip] = useState(null);
  const [userTrips, setUserTrips] = useState([]);
  const [showTripSelector, setShowTripSelector] = useState(false);
  const chatEndRef = useRef(null);
  const inputRef = useRef(null);

  useEffect(() => {
    chatEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages]);

  // Load user trips for context selector
  useEffect(() => {
    const userId = localStorage.getItem('userId');
    if (userId) {
      plansApi.getUserPlans(userId).then(data => {
        if (data?.plans) setUserTrips(data.plans);
      }).catch(() => { });
    }
  }, []);

  const sendMessage = async (text) => {
    if (!text.trim() || isLoading) return;

    const userMsg = { id: Date.now(), role: 'user', content: text.trim(), isTyped: true };
    setMessages(prev => [...prev, userMsg]);
    setInput('');
    setIsLoading(true);

    try {
      // Build conversation history from recent messages
      const history = messages
        .filter(m => m.id !== 'welcome')
        .slice(-10)
        .map(m => ({ role: m.role, content: m.content }));

      const response = await chatApi.send({
        message: text.trim(),
        trip_id: selectedTrip?.tripId || null,
        conversation_history: history,
      });

      const aiContent = response?.response || response?.data?.response || response?.message || 'I can help you plan your trip!';

      setMessages(prev => [
        ...prev,
        {
          id: Date.now() + 1,
          role: 'assistant',
          content: aiContent,
          isTyped: false, // Will use typing animation
          originalMessage: text.trim(),
          suggestedActions: response?.suggested_actions || [],
        },
      ]);
    } catch (err) {
      console.error('Chat error:', err);
      setMessages(prev => [
        ...prev,
        {
          id: Date.now() + 1,
          role: 'assistant',
          content: "I'm sorry, I'm having trouble connecting right now. Please try again in a moment.",
          isTyped: true,
        },
      ]);
    } finally {
      setIsLoading(false);
      inputRef.current?.focus();
    }
  };

  const handleRegenerate = useCallback(async (msgIndex) => {
    const msg = messages[msgIndex];
    if (!msg || msg.role !== 'assistant' || isLoading) return;

    // Find the user message that triggered this response
    const userMsg = messages[msgIndex - 1];
    if (!userMsg || userMsg.role !== 'user') return;

    setIsLoading(true);

    try {
      const history = messages
        .slice(0, msgIndex - 1)
        .filter(m => m.id !== 'welcome')
        .slice(-10)
        .map(m => ({ role: m.role, content: m.content }));

      const response = await chatApi.send({
        message: userMsg.content + '\n\n(Please provide a different perspective or alternative answer.)',
        trip_id: selectedTrip?.tripId || null,
        conversation_history: history,
      });

      const aiContent = response?.response || response?.data?.response || 'Here is another perspective...';

      setMessages(prev => {
        const updated = [...prev];
        updated[msgIndex] = {
          ...updated[msgIndex],
          content: aiContent,
          isTyped: false,
          regenerated: true,
        };
        return updated;
      });
    } catch {
      // Keep old message on failure
    } finally {
      setIsLoading(false);
    }
  }, [messages, isLoading, selectedTrip]);

  const handleSubmit = (e) => {
    e.preventDefault();
    sendMessage(input);
  };

  const clearChat = () => {
    setMessages([messages[0]]);
  };

  return (
    <AnimatedPage className="flex flex-col h-[calc(100vh-4rem)] max-w-3xl mx-auto">
      {/* Header */}
      <div className="flex items-center justify-between px-4 py-4 border-b border-surface-200 dark:border-surface-700">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-violet-500 to-purple-600 flex items-center justify-center shadow-md shadow-violet-500/20">
            <Bot size={20} className="text-white" />
          </div>
          <div>
            <h1 className="font-semibold text-surface-900 dark:text-surface-100">AI Travel Assistant</h1>
            <p className="text-xs text-emerald-500 flex items-center gap-1">
              <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse" />
              Online • Powered by AI
            </p>
          </div>
        </div>
        <div className="flex items-center gap-2">
          {/* Trip context selector */}
          {userTrips.length > 0 && (
            <div className="relative">
              <button
                onClick={() => setShowTripSelector(!showTripSelector)}
                className="px-3 py-1.5 rounded-lg bg-surface-100 dark:bg-surface-800 text-surface-600 dark:text-surface-300 text-xs font-medium hover:bg-surface-200 dark:hover:bg-surface-700 transition-colors flex items-center gap-1"
              >
                {selectedTrip ? `📍 ${selectedTrip.destination}` : '🌍 No trip context'}
                <ChevronDown size={12} />
              </button>
              {showTripSelector && (
                <motion.div
                  initial={{ opacity: 0, y: -5 }}
                  animate={{ opacity: 1, y: 0 }}
                  className="absolute right-0 top-full mt-1 z-50 bg-white dark:bg-surface-800 rounded-xl shadow-xl border border-surface-200 dark:border-surface-700 py-1 min-w-[200px]"
                >
                  <button
                    onClick={() => { setSelectedTrip(null); setShowTripSelector(false); }}
                    className="w-full px-3 py-2 text-left text-xs hover:bg-surface-100 dark:hover:bg-surface-700 text-surface-600 dark:text-surface-300"
                  >
                    🌍 No trip context
                  </button>
                  {userTrips.map(trip => (
                    <button
                      key={trip.tripId}
                      onClick={() => { setSelectedTrip(trip); setShowTripSelector(false); }}
                      className="w-full px-3 py-2 text-left text-xs hover:bg-surface-100 dark:hover:bg-surface-700 text-surface-600 dark:text-surface-300"
                    >
                      📍 {trip.destination} ({trip.duration} days)
                    </button>
                  ))}
                </motion.div>
              )}
            </div>
          )}
          <button onClick={clearChat} title="Clear chat"
            className="p-2 rounded-xl hover:bg-surface-100 dark:hover:bg-surface-800 text-surface-400 hover:text-surface-600 dark:hover:text-surface-300 transition-colors">
            <Trash2 size={18} />
          </button>
        </div>
      </div>

      {/* Messages */}
      <div className="flex-1 overflow-y-auto px-4 py-6 space-y-4">
        <AnimatePresence>
          {messages.map((msg, idx) => (
            <motion.div
              key={msg.id}
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              className={`flex gap-3 ${msg.role === 'user' ? 'justify-end' : ''}`}
            >
              {msg.role === 'assistant' && (
                <div className="w-8 h-8 rounded-lg bg-gradient-to-br from-violet-500 to-purple-600 flex items-center justify-center flex-shrink-0 shadow-sm">
                  <Bot size={16} className="text-white" />
                </div>
              )}
              <div className="max-w-[80%]">
                <div className={`px-4 py-3 rounded-2xl text-sm leading-relaxed ${msg.role === 'user'
                  ? 'bg-primary-500 text-white rounded-br-md'
                  : 'glass-card rounded-bl-md'
                  }`}>
                  <p className={msg.role === 'user' ? 'text-white' : 'text-surface-700 dark:text-surface-200'}>
                    {msg.role === 'assistant' && !msg.isTyped ? (
                      <TypingText
                        text={msg.content}
                        onComplete={() => {
                          setMessages(prev => {
                            const updated = [...prev];
                            if (updated[idx]) updated[idx] = { ...updated[idx], isTyped: true };
                            return updated;
                          });
                        }}
                      />
                    ) : (
                      msg.content
                    )}
                  </p>
                </div>

                {/* Regenerate button for AI messages */}
                {msg.role === 'assistant' && msg.isTyped && msg.id !== 'welcome' && (
                  <motion.div
                    initial={{ opacity: 0 }}
                    animate={{ opacity: 1 }}
                    className="flex items-center gap-2 mt-1.5 ml-1"
                  >
                    <button
                      onClick={() => handleRegenerate(idx)}
                      disabled={isLoading}
                      className="flex items-center gap-1 px-2 py-1 rounded-lg text-[10px] font-medium text-surface-400 hover:text-surface-600 dark:hover:text-surface-300 hover:bg-surface-100 dark:hover:bg-surface-800 transition-colors disabled:opacity-40"
                    >
                      <RefreshCw size={10} />
                      Regenerate
                    </button>
                    {msg.regenerated && (
                      <span className="text-[10px] text-amber-500 font-medium">✨ Regenerated</span>
                    )}
                  </motion.div>
                )}

                {/* Suggested actions */}
                {msg.suggestedActions?.length > 0 && msg.isTyped && (
                  <div className="flex flex-wrap gap-1 mt-2 ml-1">
                    {msg.suggestedActions.map((action, i) => (
                      <button
                        key={i}
                        onClick={() => sendMessage(action)}
                        className="px-2 py-1 rounded-lg bg-surface-100 dark:bg-surface-800 text-surface-600 dark:text-surface-300 text-[10px] font-medium hover:bg-surface-200 dark:hover:bg-surface-700 transition-colors"
                      >
                        {action}
                      </button>
                    ))}
                  </div>
                )}
              </div>
              {msg.role === 'user' && (
                <div className="w-8 h-8 rounded-lg bg-primary-100 dark:bg-primary-500/20 flex items-center justify-center flex-shrink-0">
                  <User size={16} className="text-primary-600 dark:text-primary-400" />
                </div>
              )}
            </motion.div>
          ))}
        </AnimatePresence>

        {isLoading && (
          <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} className="flex gap-3">
            <div className="w-8 h-8 rounded-lg bg-gradient-to-br from-violet-500 to-purple-600 flex items-center justify-center flex-shrink-0">
              <Bot size={16} className="text-white" />
            </div>
            <div className="glass-card px-5 py-3 rounded-2xl rounded-bl-md">
              <div className="flex items-center gap-1.5">
                <div className="w-2 h-2 rounded-full bg-primary-400 animate-bounce" style={{ animationDelay: '0ms' }} />
                <div className="w-2 h-2 rounded-full bg-primary-400 animate-bounce" style={{ animationDelay: '150ms' }} />
                <div className="w-2 h-2 rounded-full bg-primary-400 animate-bounce" style={{ animationDelay: '300ms' }} />
              </div>
            </div>
          </motion.div>
        )}
        <div ref={chatEndRef} />
      </div>

      {/* Suggestions */}
      {messages.length <= 1 && (
        <div className="px-4 pb-3">
          <p className="text-xs text-surface-400 mb-2 font-medium">Quick suggestions:</p>
          <div className="flex flex-wrap gap-2">
            {suggestions.map((s, i) => (
              <motion.button key={i} whileTap={{ scale: 0.95 }}
                onClick={() => sendMessage(s.replace(/^[^\s]+\s/, ''))}
                className="px-3 py-1.5 rounded-full bg-surface-100 dark:bg-surface-800 text-surface-600 dark:text-surface-300 text-xs font-medium hover:bg-surface-200 dark:hover:bg-surface-700 transition-colors"
              >
                {s}
              </motion.button>
            ))}
          </div>
        </div>
      )}

      {/* Trip context indicator */}
      {selectedTrip && (
        <div className="px-4 pb-2">
          <div className="flex items-center gap-2 px-3 py-1.5 rounded-lg bg-violet-50 dark:bg-violet-500/10 border border-violet-200 dark:border-violet-500/20">
            <Sparkles size={12} className="text-violet-500" />
            <span className="text-[11px] text-violet-600 dark:text-violet-400 font-medium">
              Context: {selectedTrip.destination} trip ({selectedTrip.duration} days)
            </span>
          </div>
        </div>
      )}

      {/* Input */}
      <form onSubmit={handleSubmit} className="p-4 border-t border-surface-200 dark:border-surface-700">
        <div className="flex items-center gap-3">
          <input
            ref={inputRef}
            type="text"
            value={input}
            onChange={e => setInput(e.target.value)}
            className="input-field flex-1"
            placeholder={selectedTrip ? `Ask about your ${selectedTrip.destination} trip...` : "Ask me anything about travel..."}
            disabled={isLoading}
          />
          <button type="submit" disabled={!input.trim() || isLoading}
            className="p-3 rounded-xl bg-primary-500 text-white hover:bg-primary-600 transition-colors disabled:opacity-40 shadow-md shadow-primary-500/20"
          >
            <Send size={18} />
          </button>
        </div>
      </form>
    </AnimatedPage>
  );
}

export default Chatbot;
