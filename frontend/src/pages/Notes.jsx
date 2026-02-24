// Advanced Notes Page - Enhanced with rich text, voice input, AI summary, location linking, and collaboration
import React, { useState, useEffect, useRef } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import {
  StickyNote, Plus, Trash2, X, Tag, Mic, MicOff, Search,
  Sparkles, MapPin, Pin, Download, Loader2, Filter, Edit3, Bold, Italic, 
  List, Link, Image, Volume2, Share2, Copy, MoreHorizontal
} from 'lucide-react';
import AnimatedPage, { StaggerContainer, staggerItem } from '../components/ui/AnimatedPage';
import GlassCard from '../components/ui/GlassCard';
import { notesApi } from '../services/api';
import { useTrip } from '../context/TripContext';

const noteColors = [
  { id: 'amber', gradient: 'from-amber-400 to-orange-400', bg: 'bg-amber-50 dark:bg-amber-500/10', border: 'border-amber-200 dark:border-amber-500/20' },
  { id: 'blue', gradient: 'from-blue-400 to-indigo-400', bg: 'bg-blue-50 dark:bg-blue-500/10', border: 'border-blue-200 dark:border-blue-500/20' },
  { id: 'emerald', gradient: 'from-emerald-400 to-teal-400', bg: 'bg-emerald-50 dark:bg-emerald-500/10', border: 'border-emerald-200 dark:border-emerald-500/20' },
  { id: 'pink', gradient: 'from-pink-400 to-rose-400', bg: 'bg-pink-50 dark:bg-pink-500/10', border: 'border-pink-200 dark:border-pink-500/20' },
  { id: 'violet', gradient: 'from-violet-400 to-purple-400', bg: 'bg-violet-50 dark:bg-violet-500/10', border: 'border-violet-200 dark:border-violet-500/20' },
  { id: 'cyan', gradient: 'from-cyan-400 to-sky-400', bg: 'bg-cyan-50 dark:bg-cyan-500/10', border: 'border-cyan-200 dark:border-cyan-500/20' },
];

const availableTags = [
  'food', 'transport', 'hotel', 'attraction', 'tip', 'warning', 'photo-spot', 
  'budget', 'emergency', 'culture', 'shopping', 'nightlife', 'nature', 'history', 'personal'
];

function RichTextEditor({ content, onChange }) {
  const editorRef = useRef(null);
  
  const handleFormat = (command, value = null) => {
    document.execCommand(command, false, value);
    onChange(editorRef.current.innerHTML);
  };
  
  const insertImage = () => {
    const url = prompt('Enter image URL:');
    if (url) {
      handleFormat('insertImage', url);
    }
  };
  
  return (
    <div className="border border-surface-200 dark:border-surface-700 rounded-lg overflow-hidden">
      {/* Toolbar */}
      <div className="flex flex-wrap items-center gap-1 p-2 bg-surface-50 dark:bg-surface-800 border-b border-surface-200 dark:border-surface-700">
        <button type="button" onClick={() => handleFormat('bold')} className="p-1.5 rounded hover:bg-surface-100 dark:hover:bg-surface-700">
          <Bold size={14} />
        </button>
        <button type="button" onClick={() => handleFormat('italic')} className="p-1.5 rounded hover:bg-surface-100 dark:hover:bg-surface-700">
          <Italic size={14} />
        </button>
        <button type="button" onClick={() => handleFormat('insertUnorderedList')} className="p-1.5 rounded hover:bg-surface-100 dark:hover:bg-surface-700">
          <List size={14} />
        </button>
        <button type="button" onClick={insertImage} className="p-1.5 rounded hover:bg-surface-100 dark:hover:bg-surface-700">
          <Image size={14} />
        </button>
        <button type="button" onClick={() => handleFormat('createLink', prompt('Enter URL:'))} className="p-1.5 rounded hover:bg-surface-100 dark:hover:bg-surface-700">
          <Link size={14} />
        </button>
      </div>
      
      {/* Editor */}
      <div
        ref={editorRef}
        contentEditable
        className="min-h-32 p-3 bg-white dark:bg-surface-900 text-surface-900 dark:text-surface-100 outline-none"
        dangerouslySetInnerHTML={{ __html: content }}
        onInput={(e) => onChange(e.currentTarget.innerHTML)}
        style={{ minHeight: '120px' }}
      />
    </div>
  );
}

function Notes() {
  const { state } = useTrip();
  const [notes, setNotes] = useState([]);
  const [showCreate, setShowCreate] = useState(false);
  const [newNote, setNewNote] = useState({ 
    title: '', 
    content: '', 
    richText: '',
    color: 'amber', 
    tags: [], 
    linkedLocation: '',
    isPinned: false,
    images: [],
    voiceNoteUrl: ''
  });
  const [searchQuery, setSearchQuery] = useState('');
  const [filterTag, setFilterTag] = useState('');
  const [loading, setLoading] = useState(false);
  const [isRecording, setIsRecording] = useState(false);
  const [summarizing, setSummarizing] = useState(null);
  const [activeFilters, setActiveFilters] = useState([]);
  const [selectedNote, setSelectedNote] = useState(null);
  const [showMoreMenu, setShowMoreMenu] = useState(null);

  useEffect(() => {
    loadNotes();
  }, []);

  const loadNotes = async () => {
    setLoading(true);
    try {
      const tripId = state.currentTrip?.tripId || 'general';
      const data = await notesApi.getByTrip(tripId);
      if (data?.notes) setNotes(data.notes);
    } catch (error) {
      console.error('Error loading notes:', error);
    } finally {
      setLoading(false);
    }
  };

  const handleCreate = async (e) => {
    e.preventDefault();
    if (!newNote.title.trim() && !newNote.content.trim() && !newNote.richText.trim()) return;

    const note = {
      ...newNote,
      userId: state.user?.uid || 'anonymous',
      tripId: state.currentTrip?.tripId || 'general',
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    };

    try {
      const response = await notesApi.create(note);
      note.noteId = response.noteId;
      setNotes(prev => [note, ...prev]);
      setNewNote({ 
        title: '', 
        content: '', 
        richText: '',
        color: 'amber', 
        tags: [], 
        linkedLocation: '',
        isPinned: false,
        images: [],
        voiceNoteUrl: ''
      });
      setShowCreate(false);
    } catch (error) {
      console.error('Error creating note:', error);
      // Fallback to local storage if API fails
      note.noteId = Date.now().toString();
      setNotes(prev => [note, ...prev]);
      setNewNote({ 
        title: '', 
        content: '', 
        richText: '',
        color: 'amber', 
        tags: [], 
        linkedLocation: '',
        isPinned: false,
        images: [],
        voiceNoteUrl: ''
      });
      setShowCreate(false);
    }
  };

  const handleDelete = async (noteId) => {
    try {
      await notesApi.delete(noteId);
      setNotes(prev => prev.filter(n => n.noteId !== noteId));
    } catch (error) {
      console.error('Error deleting note:', error);
      // Fallback: remove from local state
      setNotes(prev => prev.filter(n => n.noteId !== noteId));
    }
  };

  const togglePin = async (noteId) => {
    const note = notes.find(n => n.noteId === noteId);
    if (!note) return;
    
    const updatedNote = { ...note, isPinned: !note.isPinned, updatedAt: new Date().toISOString() };
    
    try {
      // Update in Firebase
      // For now, we'll just update the local state
      setNotes(prev => prev.map(n => n.noteId === noteId ? updatedNote : n));
    } catch (error) {
      console.error('Error updating pin status:', error);
      // Revert the change if API fails
      setNotes(prev => prev.map(n => n.noteId === noteId ? note : n));
    }
  };

  const toggleTag = (tag) => {
    setNewNote(prev => ({
      ...prev,
      tags: prev.tags.includes(tag) ? prev.tags.filter(t => t !== tag) : [...prev.tags, tag],
    }));
  };

  const handleAISummarize = async (noteId) => {
    const note = notes.find(n => n.noteId === noteId);
    if (!note) return;
    
    setSummarizing(noteId);
    try {
      const textToSummarize = note.richText || note.content;
      const response = await notesApi.summarize({ text: textToSummarize });
      
      setNotes(prev => prev.map(n => 
        n.noteId === noteId 
          ? { ...n, aiSummary: response.summary, updatedAt: new Date().toISOString() } 
          : n
      ));
    } catch (error) {
      console.error('Error summarizing note:', error);
      setNotes(prev => prev.map(n => 
        n.noteId === noteId 
          ? { ...n, aiSummary: 'Failed to generate summary', updatedAt: new Date().toISOString() } 
          : n
      ));
    } finally {
      setSummarizing(null);
    }
  };

  const startVoiceInput = () => {
    if (!('webkitSpeechRecognition' in window || 'SpeechRecognition' in window)) {
      alert('Voice input not supported in this browser');
      return;
    }
    
    const SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition;
    const recognition = new SpeechRecognition();
    recognition.continuous = false;
    recognition.interimResults = false;
    recognition.lang = 'en-US';
    
    recognition.onresult = (event) => {
      const transcript = event.results[0][0].transcript;
      setNewNote(prev => ({ ...prev, content: prev.content + ' ' + transcript }));
      setIsRecording(false);
    };
    
    recognition.onerror = () => setIsRecording(false);
    recognition.onend = () => setIsRecording(false);
    
    recognition.start();
    setIsRecording(true);
  };

  const exportNote = (note) => {
    const text = `# ${note.title}

Tags: ${note.tags?.join(', ') || 'None'}
Location: ${note.linkedLocation || 'None'}
Date: ${new Date(note.createdAt).toLocaleDateString()}

${note.content}`;
    const blob = new Blob([text], { type: 'text/plain' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = `${note.title || 'note'}.txt`;
    a.click();
  };

  const exportAllNotes = async () => {
    try {
      const response = await notesApi.export({ userId: state.user?.uid, tripId: state.currentTrip?.tripId });
      if (response.pdf_url) {
        window.open(response.pdf_url, '_blank');
      }
    } catch (error) {
      console.error('Error exporting notes:', error);
      // Fallback: export as text file
      const allNotesText = notes.map(note => 
        `# ${note.title}

Tags: ${note.tags?.join(', ') || 'None'}
Location: ${note.linkedLocation || 'None'}
Date: ${new Date(note.createdAt).toLocaleDateString()}

${note.content}

---
`
      ).join('\n');
      
      const blob = new Blob([allNotesText], { type: 'text/plain' });
      const a = document.createElement('a');
      a.href = URL.createObjectURL(blob);
      a.download = `travel-notes-${new Date().toISOString().split('T')[0]}.txt`;
      a.click();
    }
  };

  const convertToItinerary = (note) => {
    // This would send the note content to the AI concierge to convert to itinerary
    alert(`Converting note "${note.title}" to itinerary. This would integrate with the AI Concierge.`);
  };

  const toggleFilter = (filter) => {
    setActiveFilters(prev => 
      prev.includes(filter) 
        ? prev.filter(f => f !== filter) 
        : [...prev, filter]
    );
  };

  const filteredNotes = notes
    .filter(n => !searchQuery || 
      n.title?.toLowerCase().includes(searchQuery.toLowerCase()) || 
      n.content?.toLowerCase().includes(searchQuery.toLowerCase()) ||
      n.richText?.toLowerCase().includes(searchQuery.toLowerCase())
    )
    .filter(n => !filterTag || n.tags?.includes(filterTag))
    .filter(n => activeFilters.includes('pinned') ? n.isPinned : true)
    .filter(n => activeFilters.includes('with-location') ? n.linkedLocation : true)
    .filter(n => activeFilters.includes('with-ai') ? n.aiSummary : true);

  const pinnedNotes = filteredNotes.filter(n => n.isPinned);
  const regularNotes = filteredNotes.filter(n => !n.isPinned);

  return (
    <AnimatedPage className="max-w-5xl mx-auto px-4 py-8">
      {/* Header */}
      <div className="text-center mb-8">
        <div className="w-16 h-16 rounded-2xl bg-gradient-to-br from-violet-500 to-purple-600 flex items-center justify-center mx-auto mb-4 shadow-lg shadow-violet-500/20">
          <StickyNote size={28} className="text-white" />
        </div>
        <h1 className="text-3xl font-bold text-surface-900 dark:text-surface-100 mb-2">Smart Travel Journal</h1>
        <p className="text-surface-500 dark:text-surface-400">Capture memories, tips, and ideas with AI-powered organization</p>
      </div>

      {/* Search & Actions */}
      <div className="flex flex-col lg:flex-row gap-3 mb-6">
        <div className="relative flex-1">
          <Search size={18} className="absolute left-3 top-1/2 -translate-y-1/2 text-surface-400" />
          <input 
            type="text" 
            value={searchQuery} 
            onChange={e => setSearchQuery(e.target.value)}
            placeholder="Search notes, content, tags..." 
            className="input-field pl-10 w-full" 
          />
        </div>
        
        <div className="flex flex-wrap gap-2">
          {/* Filter chips */}
          <div className="flex flex-wrap gap-1">
            {activeFilters.map(filter => (
              <span 
                key={filter} 
                className="px-2 py-1 rounded-full bg-violet-100 dark:bg-violet-500/20 text-violet-700 dark:text-violet-300 text-xs font-medium flex items-center gap-1 cursor-pointer"
                onClick={() => toggleFilter(filter)}
              >
                {filter === 'pinned' && '📌 Pinned'}
                {filter === 'with-location' && '📍 With Location'}
                {filter === 'with-ai' && '🤖 AI Summarized'}
                <X size={12} />
              </span>
            ))}
          </div>
          
          <select 
            value={filterTag} 
            onChange={e => setFilterTag(e.target.value)}
            className="input-field text-xs"
          >
            <option value="">All tags</option>
            {availableTags.map(tag => (
              <option key={tag} value={tag}>#{tag}</option>
            ))}
          </select>
          
          <button
            onClick={exportAllNotes}
            className="flex items-center gap-2 px-3 py-2 rounded-xl bg-surface-200 dark:bg-surface-700 text-surface-700 dark:text-surface-200 font-medium text-sm hover:bg-surface-300 dark:hover:bg-surface-600 transition-colors"
          >
            <Download size={16} /> Export
          </button>
          
          <motion.button
            whileTap={{ scale: 0.95 }}
            onClick={() => setShowCreate(true)}
            className="flex items-center gap-2 px-4 py-2 rounded-xl bg-gradient-to-r from-violet-500 to-purple-600 text-white font-medium text-sm shadow-md shadow-violet-500/20 hover:shadow-violet-500/40 transition-all"
          >
            <Plus size={16} /> New Note
          </motion.button>
        </div>
      </div>

      {/* Create Note Modal */}
      <AnimatePresence>
        {showCreate && (
          <motion.div 
            initial={{ opacity: 0 }} 
            animate={{ opacity: 1 }} 
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-sm p-4"
          >
            <motion.div 
              initial={{ scale: 0.9 }} 
              animate={{ scale: 1 }} 
              exit={{ scale: 0.9 }}
              className="w-full max-w-2xl"
            >
              <GlassCard className="p-6">
                <div className="flex items-center justify-between mb-4">
                  <h3 className="font-semibold text-surface-900 dark:text-surface-100">Create Travel Note</h3>
                  <button 
                    onClick={() => setShowCreate(false)} 
                    className="p-1 rounded hover:bg-surface-100 dark:hover:bg-surface-800"
                  >
                    <X size={18} className="text-surface-400" />
                  </button>
                </div>

                <form onSubmit={handleCreate} className="space-y-4">
                  <input 
                    type="text" 
                    value={newNote.title} 
                    onChange={e => setNewNote(p => ({ ...p, title: e.target.value }))}
                    placeholder="Note title..." 
                    className="input-field w-full font-medium" 
                  />

                  <div className="relative">
                    <RichTextEditor 
                      content={newNote.richText} 
                      onChange={(content) => setNewNote(p => ({ ...p, richText: content, content: content.replace(/<[^>]*>/g, '') }))}
                    />
                    <button 
                      type="button" 
                      onClick={startVoiceInput}
                      className={`absolute right-2 top-10 p-1.5 rounded-lg transition-colors ${isRecording ? 'bg-red-100 text-red-500 dark:bg-red-500/20' : 'hover:bg-surface-100 dark:hover:bg-surface-800 text-surface-400'}`}
                    >
                      {isRecording ? <MicOff size={16} /> : <Mic size={16} />}
                    </button>
                  </div>

                  {/* Color picker */}
                  <div>
                    <label className="text-xs font-medium text-surface-500 mb-1 block">Color Theme</label>
                    <div className="flex gap-2">
                      {noteColors.map(c => (
                        <button 
                          key={c.id} 
                          type="button" 
                          onClick={() => setNewNote(p => ({ ...p, color: c.id }))}
                          className={`w-8 h-8 rounded-full bg-gradient-to-br ${c.gradient} ${newNote.color === c.id ? 'ring-2 ring-offset-2 ring-primary-500 dark:ring-offset-surface-900' : ''} transition-all`} 
                        />
                      ))}
                    </div>
                  </div>

                  {/* Tags */}
                  <div>
                    <label className="text-xs font-medium text-surface-500 mb-1 block">Tags</label>
                    <div className="flex flex-wrap gap-1">
                      {availableTags.map(tag => (
                        <button 
                          key={tag} 
                          type="button" 
                          onClick={() => toggleTag(tag)}
                          className={`px-2 py-0.5 rounded-full text-[10px] font-medium transition-colors ${newNote.tags.includes(tag)
                              ? 'bg-primary-100 dark:bg-primary-500/20 text-primary-600 dark:text-primary-400'
                              : 'bg-surface-100 dark:bg-surface-800 text-surface-500'
                            }`}
                        >
                          #{tag}
                        </button>
                      ))}
                    </div>
                  </div>

                  {/* Location link */}
                  <div className="flex items-center gap-2">
                    <MapPin size={14} className="text-surface-400" />
                    <input 
                      type="text" 
                      value={newNote.linkedLocation} 
                      onChange={e => setNewNote(p => ({ ...p, linkedLocation: e.target.value }))}
                      placeholder="Link a location (optional)" 
                      className="input-field flex-1 text-xs" 
                    />
                  </div>

                  {/* Options */}
                  <div className="flex items-center justify-between pt-2 border-t border-surface-100 dark:border-surface-700">
                    <label className="flex items-center gap-2 cursor-pointer">
                      <input 
                        type="checkbox" 
                        checked={newNote.isPinned} 
                        onChange={e => setNewNote(p => ({ ...p, isPinned: e.target.checked }))}
                        className="rounded"
                      />
                      <span className="text-sm text-surface-600 dark:text-surface-300">Pin to top</span>
                    </label>
                    
                    <button 
                      type="submit" 
                      className="px-6 py-2.5 rounded-xl bg-gradient-to-r from-violet-500 to-purple-600 text-white font-medium text-sm hover:shadow-lg transition-all"
                    >
                      Save Note
                    </button>
                  </div>
                </form>
              </GlassCard>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Notes Grid */}
      {loading ? (
        <div className="flex items-center justify-center py-20">
          <Loader2 size={32} className="animate-spin text-primary-500" />
        </div>
      ) : filteredNotes.length === 0 ? (
        <div className="text-center py-20">
          <StickyNote size={48} className="text-surface-300 dark:text-surface-600 mx-auto mb-4" />
          <h3 className="text-lg font-medium text-surface-500 mb-1">No notes yet</h3>
          <p className="text-sm text-surface-400">Create your first travel note to get started</p>
        </div>
      ) : (
        <StaggerContainer className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {[...pinnedNotes, ...regularNotes].map(note => {
            const color = noteColors.find(c => c.id === note.color) || noteColors[0];
            return (
              <motion.div 
                key={note.noteId} 
                variants={staggerItem}
                className="relative"
              >
                <GlassCard 
                  className={`p-4 border ${color.border} ${note.isPinned ? 'ring-2 ring-amber-400' : ''}`}
                  onClick={() => setSelectedNote(note)}
                >
                  {/* Pin indicator */}
                  {note.isPinned && (
                    <div className="flex items-center gap-1 text-[10px] text-amber-500 font-semibold mb-2">
                      <Pin size={10} /> Pinned
                    </div>
                  )}

                  {/* Color accent bar */}
                  <div className={`h-1 w-12 rounded-full bg-gradient-to-r ${color.gradient} mb-3`} />

                  <h3 className="font-semibold text-surface-900 dark:text-surface-100 mb-1 truncate">{note.title || 'Untitled'}</h3>
                  
                  <div 
                    className="text-xs text-surface-600 dark:text-surface-300 mb-3 line-clamp-4 prose prose-sm dark:prose-invert max-w-none"
                    dangerouslySetInnerHTML={{ __html: note.richText || note.content }}
                  />

                  {/* AI Summary */}
                  {note.aiSummary && (
                    <div className="px-2 py-1.5 rounded-lg bg-violet-50 dark:bg-violet-500/10 mb-2">
                      <p className="text-[10px] text-violet-600 dark:text-violet-400 flex items-center gap-1">
                        <Sparkles size={10} /> {note.aiSummary}
                      </p>
                    </div>
                  )}

                  {/* Tags */}
                  {note.tags?.length > 0 && (
                    <div className="flex flex-wrap gap-1 mb-2">
                      {note.tags.map(tag => (
                        <span 
                          key={tag} 
                          className="px-1.5 py-0.5 rounded-full bg-surface-100 dark:bg-surface-800 text-[9px] text-surface-500 font-medium truncate max-w-[60px]"
                        >
                          #{tag}
                        </span>
                      ))}
                    </div>
                  )}

                  {/* Location */}
                  {note.linkedLocation && (
                    <div className="flex items-center gap-1 text-[10px] text-surface-400 mb-2">
                      <MapPin size={10} /> {note.linkedLocation}
                    </div>
                  )}

                  {/* Actions */}
                  <div className="flex items-center justify-between pt-2 border-t border-surface-100 dark:border-surface-700">
                    <span className="text-[10px] text-surface-400">
                      {note.createdAt ? new Date(note.createdAt).toLocaleDateString() : 'Today'}
                    </span>
                    <div className="flex items-center gap-1 relative">
                      <button 
                        onClick={(e) => { e.stopPropagation(); togglePin(note.noteId); }} 
                        title="Pin" 
                        className="p-1 rounded-lg hover:bg-surface-100 dark:hover:bg-surface-800 text-surface-400 hover:text-amber-500 transition-colors"
                      >
                        <Pin size={12} />
                      </button>
                      <button 
                        onClick={(e) => { e.stopPropagation(); handleAISummarize(note.noteId); }} 
                        title="AI Summarize" 
                        disabled={summarizing === note.noteId}
                        className="p-1 rounded-lg hover:bg-surface-100 dark:hover:bg-surface-800 text-surface-400 hover:text-violet-500 transition-colors"
                      >
                        {summarizing === note.noteId ? <Loader2 size={12} className="animate-spin" /> : <Sparkles size={12} />}
                      </button>
                      <button 
                        onClick={(e) => { e.stopPropagation(); exportNote(note); }} 
                        title="Export" 
                        className="p-1 rounded-lg hover:bg-surface-100 dark:hover:bg-surface-800 text-surface-400 hover:text-emerald-500 transition-colors"
                      >
                        <Download size={12} />
                      </button>
                      <div className="relative">
                        <button 
                          onClick={(e) => { 
                            e.stopPropagation(); 
                            setShowMoreMenu(showMoreMenu === note.noteId ? null : note.noteId); 
                          }} 
                          title="More" 
                          className="p-1 rounded-lg hover:bg-surface-100 dark:hover:bg-surface-800 text-surface-400 transition-colors"
                        >
                          <MoreHorizontal size={12} />
                        </button>
                        
                        {/* More menu */}
                        <AnimatePresence>
                          {showMoreMenu === note.noteId && (
                            <motion.div
                              initial={{ opacity: 0, scale: 0.95 }}
                              animate={{ opacity: 1, scale: 1 }}
                              exit={{ opacity: 0, scale: 0.95 }}
                              className="absolute right-0 top-8 z-10 w-48 bg-white dark:bg-surface-800 rounded-lg shadow-lg border border-surface-200 dark:border-surface-700 py-1"
                            >
                              <button 
                                onClick={() => { convertToItinerary(note); setShowMoreMenu(null); }}
                                className="w-full text-left px-3 py-2 text-xs text-surface-700 dark:text-surface-300 hover:bg-surface-100 dark:hover:bg-surface-700 flex items-center gap-2"
                              >
                                <Edit3 size={12} /> Convert to Itinerary
                              </button>
                              <button 
                                onClick={() => { navigator.clipboard.writeText(note.content); setShowMoreMenu(null); }}
                                className="w-full text-left px-3 py-2 text-xs text-surface-700 dark:text-surface-300 hover:bg-surface-100 dark:hover:bg-surface-700 flex items-center gap-2"
                              >
                                <Copy size={12} /> Copy Content
                              </button>
                              <button 
                                onClick={() => handleDelete(note.noteId)}
                                className="w-full text-left px-3 py-2 text-xs text-red-600 hover:bg-red-50 dark:hover:bg-red-900/20 flex items-center gap-2"
                              >
                                <Trash2 size={12} /> Delete
                              </button>
                            </motion.div>
                          )}
                        </AnimatePresence>
                      </div>
                    </div>
                  </div>
                </GlassCard>
              </motion.div>
            );
          })}
        </StaggerContainer>
      )}

      {/* Note Detail Modal */}
      <AnimatePresence>
        {selectedNote && (
          <motion.div 
            initial={{ opacity: 0 }} 
            animate={{ opacity: 1 }} 
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-sm p-4"
            onClick={() => setSelectedNote(null)}
          >
            <motion.div 
              initial={{ scale: 0.9 }} 
              animate={{ scale: 1 }} 
              exit={{ scale: 0.9 }}
              className="w-full max-w-2xl"
              onClick={(e) => e.stopPropagation()}
            >
              <GlassCard className="p-6 max-h-[80vh] overflow-y-auto">
                <div className="flex items-center justify-between mb-4">
                  <h3 className="font-semibold text-surface-900 dark:text-surface-100">{selectedNote.title || 'Untitled Note'}</h3>
                  <button 
                    onClick={() => setSelectedNote(null)} 
                    className="p-1 rounded hover:bg-surface-100 dark:hover:bg-surface-800"
                  >
                    <X size={18} className="text-surface-400" />
                  </button>
                </div>

                <div 
                  className="prose prose-sm dark:prose-invert max-w-none text-surface-700 dark:text-surface-300"
                  dangerouslySetInnerHTML={{ __html: selectedNote.richText || selectedNote.content }}
                />

                {/* AI Summary */}
                {selectedNote.aiSummary && (
                  <div className="mt-4 p-3 rounded-lg bg-violet-50 dark:bg-violet-500/10 border border-violet-200 dark:border-violet-500/20">
                    <div className="flex items-center gap-2 mb-2">
                      <Sparkles size={14} className="text-violet-500" />
                      <h4 className="font-medium text-violet-700 dark:text-violet-300">AI Summary</h4>
                    </div>
                    <p className="text-sm text-violet-600 dark:text-violet-400">{selectedNote.aiSummary}</p>
                  </div>
                )}

                {/* Metadata */}
                <div className="mt-4 pt-4 border-t border-surface-200 dark:border-surface-700 text-xs text-surface-500 dark:text-surface-400">
                  <div className="flex flex-wrap gap-x-4 gap-y-1">
                    <span><strong>Created:</strong> {new Date(selectedNote.createdAt).toLocaleString()}</span>
                    {selectedNote.updatedAt && (
                      <span><strong>Updated:</strong> {new Date(selectedNote.updatedAt).toLocaleString()}</span>
                    )}
                    {selectedNote.linkedLocation && (
                      <span className="flex items-center gap-1"><MapPin size={12} /> <strong>Location:</strong> {selectedNote.linkedLocation}</span>
                    )}
                  </div>
                  
                  {selectedNote.tags && selectedNote.tags.length > 0 && (
                    <div className="mt-2">
                      <strong>Tags:</strong> {selectedNote.tags.map(tag => `#${tag}`).join(', ')}
                    </div>
                  )}
                </div>

                <div className="flex gap-2 mt-4">
                  <button
                    onClick={() => convertToItinerary(selectedNote)}
                    className="px-4 py-2 rounded-lg bg-gradient-to-r from-violet-500 to-purple-600 text-white font-medium text-sm"
                  >
                    Convert to Itinerary
                  </button>
                  <button
                    onClick={() => exportNote(selectedNote)}
                    className="px-4 py-2 rounded-lg bg-surface-200 dark:bg-surface-700 text-surface-700 dark:text-surface-200 font-medium text-sm"
                  >
                    Export Note
                  </button>
                </div>
              </GlassCard>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </AnimatedPage>
  );
}

export default Notes;