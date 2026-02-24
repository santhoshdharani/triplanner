// HiddenGems Page - Dynamic API-driven discovery with AI summaries, reviews & upvoting
import React, { useState, useEffect } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import {
  Search, Heart, Star, MapPin, Filter, Loader2, ThumbsUp,
  MessageSquare, Sparkles, TrendingUp, PlusCircle, X
} from 'lucide-react';
import AnimatedPage, { StaggerContainer, staggerItem } from '../components/ui/AnimatedPage';
import GlassCard from '../components/ui/GlassCard';
import { hiddenGemsApi } from '../services/api';
import useAuthStore from '../store/useAuthStore';

const categories = ['All', 'Cafés', 'Viewpoints', 'Streets', 'Beaches', 'Markets', 'Parks', 'Temples', 'Food', 'Art'];

function HiddenGems() {
  const { user } = useAuthStore();
  const [activeCategory, setActiveCategory] = useState('All');
  const [searchQuery, setSearchQuery] = useState('');
  const [gems, setGems] = useState([]);
  const [likedGems, setLikedGems] = useState(new Set());
  const [showReviewModal, setShowReviewModal] = useState(null);
  const [reviewText, setReviewText] = useState('');
  const [reviewRating, setReviewRating] = useState(5);
  const [sortBy, setSortBy] = useState('rating');
  const [loading, setLoading] = useState(true);

  // Load featured gems on mount
  useEffect(() => {
    loadFeaturedGems();
  }, []);

  const loadFeaturedGems = async () => {
    setLoading(true);
    try {
      const data = await hiddenGemsApi.getFeatured();
      setGems(data);
    } catch (err) {
      console.error('Failed to load hidden gems', err);
    } finally {
      setLoading(false);
    }
  };

  // Search city for hidden gems
  const searchGems = async (city) => {
    if (!city.trim()) return;
    setLoading(true);
    try {
      const data = await hiddenGemsApi.getByCity(city);
      setGems(data);
    } catch (err) {
      console.error('Failed to search gems', err);
    } finally {
      setLoading(false);
    }
  };

  const toggleLike = async (id) => {
    if (!user) return alert('Please login to vote');

    // Optimistic UI update
    setLikedGems(prev => {
      const next = new Set(prev);
      if (next.has(id)) { next.delete(id); } else { next.add(id); }
      return next;
    });

    setGems(prev => prev.map(g => {
      if (g.id === id || g.gemId === id) {
        return { ...g, likes: likedGems.has(id) ? (g.likes || 0) - 1 : (g.likes || 0) + 1 };
      }
      return g;
    }));

    try {
      await hiddenGemsApi.vote(id, user.uid);
    } catch (err) {
      console.error('Vote failed', err);
      // Revert if failed (omitted for brevity)
    }
  };

  const handleReviewSubmit = async (gemId) => {
    if (!user) return alert('Please login to review');
    if (!reviewText.trim()) return;

    try {
      await hiddenGemsApi.review(gemId, {
        user_id: user.uid,
        rating: reviewRating,
        comment: reviewText
      });
      setShowReviewModal(null);
      setReviewText('');
      setReviewRating(5);
      alert('Review submitted successfully!');
    } catch (err) {
      console.error('Review submission failed', err);
      alert('Failed to submit review');
    }
  };

  const filtered = gems
    .filter(g => activeCategory === 'All' || g.category?.toLowerCase() === activeCategory.toLowerCase())
    .filter(g => !searchQuery || g.name.toLowerCase().includes(searchQuery.toLowerCase()) || g.city?.toLowerCase().includes(searchQuery.toLowerCase()))
    .sort((a, b) => sortBy === 'rating' ? (b.rating || 0) - (a.rating || 0) : (b.likes || 0) - (a.likes || 0));

  return (
    <AnimatedPage className="max-w-6xl mx-auto px-4 py-8">
      {/* Header */}
      <div className="text-center mb-8">
        <div className="w-16 h-16 rounded-2xl bg-gradient-to-br from-amber-500 to-orange-600 flex items-center justify-center mx-auto mb-4 shadow-lg shadow-amber-500/20">
          <Star size={28} className="text-white" />
        </div>
        <h1 className="text-3xl font-bold text-surface-900 dark:text-surface-100 mb-2">Hidden Gems</h1>
        <p className="text-surface-500 dark:text-surface-400">Discover places the guidebooks don't tell you about</p>
      </div>

      {/* Search & Filter */}
      <div className="flex flex-col sm:flex-row gap-3 mb-6">
        <div className="relative flex-1">
          <Search size={18} className="absolute left-3 top-1/2 -translate-y-1/2 text-surface-400" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            onKeyPress={(e) => e.key === 'Enter' && searchGems(searchQuery)}
            placeholder="Search gems or search a city..."
            className="input-field pl-10 w-full"
          />
        </div>
        <div className="flex gap-2">
          <button onClick={() => setSortBy(sortBy === 'rating' ? 'likes' : 'rating')}
            className="flex items-center gap-1 px-3 py-2 rounded-xl bg-surface-100 dark:bg-surface-800 text-surface-600 dark:text-surface-300 text-xs font-medium hover:bg-surface-200 dark:hover:bg-surface-700 transition-colors">
            <TrendingUp size={14} />
            {sortBy === 'rating' ? 'By Rating' : 'By Likes'}
          </button>
        </div>
      </div>

      {/* Categories */}
      <div className="flex gap-2 overflow-x-auto pb-2 mb-6 scrollbar-hide">
        {categories.map(cat => (
          <button key={cat} onClick={() => setActiveCategory(cat)}
            className={`px-4 py-2 rounded-full text-sm font-medium whitespace-nowrap transition-all ${activeCategory === cat
              ? 'bg-gradient-to-r from-amber-500 to-orange-500 text-white shadow-md shadow-amber-500/20'
              : 'bg-surface-100 dark:bg-surface-800 text-surface-600 dark:text-surface-300 hover:bg-surface-200 dark:hover:bg-surface-700'
              }`}>
            {cat}
          </button>
        ))}
      </div>

      {/* Gems Grid */}
      {loading ? (
        <div className="flex items-center justify-center py-20">
          <Loader2 size={32} className="animate-spin text-primary-500" />
        </div>
      ) : (
        <StaggerContainer className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
          {filtered.map((gem) => (
            <motion.div key={gem.id || gem.gemId} variants={staggerItem}>
              <GlassCard className="overflow-hidden group hover:shadow-xl transition-shadow duration-300">
                {/* Card header with emoji/image */}
                <div className="h-32 bg-gradient-to-br from-surface-100 to-surface-200 dark:from-surface-800 dark:to-surface-700 flex items-center justify-center text-5xl relative">
                  {gem.image || '📍'}
                  <div className="absolute top-3 right-3">
                    <span className="px-2 py-0.5 rounded-full bg-black/20 backdrop-blur-sm text-white text-[10px] font-semibold">
                      {gem.category}
                    </span>
                  </div>
                </div>

                <div className="p-4 space-y-3">
                  <div>
                    <h3 className="font-semibold text-surface-900 dark:text-surface-100">{gem.name}</h3>
                    <div className="flex items-center gap-1 text-xs text-surface-400">
                      <MapPin size={12} />
                      {gem.city || gem.location}
                    </div>
                  </div>

                  <p className="text-xs text-surface-600 dark:text-surface-300 leading-relaxed line-clamp-3">{gem.description}</p>

                  {/* AI Summary */}
                  {(gem.aiSummary || gem.localTip) && (
                    <div className="px-3 py-2 rounded-lg bg-violet-50 dark:bg-violet-500/10 border border-violet-200 dark:border-violet-500/20">
                      <div className="flex items-center gap-1 text-[10px] text-violet-600 dark:text-violet-400 font-semibold mb-1">
                        <Sparkles size={10} />
                        AI Insight
                      </div>
                      <p className="text-[11px] text-violet-700 dark:text-violet-300 line-clamp-2">{gem.aiSummary || gem.localTip}</p>
                    </div>
                  )}

                  {/* Actions */}
                  <div className="flex items-center justify-between pt-2 border-t border-surface-100 dark:border-surface-700">
                    <div className="flex items-center gap-3">
                      <button onClick={() => toggleLike(gem.id || gem.gemId)} className="flex items-center gap-1 text-xs font-medium transition-colors">
                        <ThumbsUp size={14} className={likedGems.has(gem.id || gem.gemId) ? 'text-primary-500 fill-primary-500' : 'text-surface-400'} />
                        <span className={likedGems.has(gem.id || gem.gemId) ? 'text-primary-500' : 'text-surface-400'}>{gem.likes || gem.upvotes || 0}</span>
                      </button>
                      <button onClick={() => setShowReviewModal(gem.id || gem.gemId)} className="flex items-center gap-1 text-xs text-surface-400 hover:text-surface-600 dark:hover:text-surface-300 transition-colors">
                        <MessageSquare size={14} />
                        Review
                      </button>
                    </div>
                    <div className="flex items-center gap-1">
                      <Star size={14} className="text-amber-400 fill-amber-400" />
                      <span className="text-sm font-semibold text-surface-700 dark:text-surface-200">{gem.rating || 4.5}</span>
                    </div>
                  </div>
                </div>
              </GlassCard>
            </motion.div>
          ))}
        </StaggerContainer>
      )}

      {filtered.length === 0 && !loading && (
        <div className="text-center py-20">
          <p className="text-surface-400 text-lg">No gems found matching your search 😢</p>
          <p className="text-surface-400 text-sm mt-1">Try a different category or search term</p>
        </div>
      )}

      {/* Review Modal */}
      <AnimatePresence>
        {showReviewModal && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-sm p-4"
          >
            <motion.div initial={{ scale: 0.9 }} animate={{ scale: 1 }} exit={{ scale: 0.9 }}>
              <GlassCard className="p-6 max-w-md w-full">
                <div className="flex items-center justify-between mb-4">
                  <h3 className="font-semibold text-surface-900 dark:text-surface-100">Write a Review</h3>
                  <button onClick={() => setShowReviewModal(null)} className="p-1 rounded-lg hover:bg-surface-100 dark:hover:bg-surface-800">
                    <X size={18} className="text-surface-400" />
                  </button>
                </div>
                <div className="flex gap-1 mb-4">
                  {[1, 2, 3, 4, 5].map(star => (
                    <button key={star} onClick={() => setReviewRating(star)} className="transition-transform hover:scale-110">
                      <Star size={24} className={star <= reviewRating ? 'text-amber-400 fill-amber-400' : 'text-surface-300 dark:text-surface-600'} />
                    </button>
                  ))}
                </div>
                <textarea
                  value={reviewText}
                  onChange={(e) => setReviewText(e.target.value)}
                  placeholder="Share your experience..."
                  rows={4}
                  className="input-field w-full mb-4 resize-none"
                />
                <button
                  onClick={() => handleReviewSubmit(showReviewModal)}
                  className="w-full py-2.5 rounded-xl bg-gradient-to-r from-amber-500 to-orange-500 text-white font-medium text-sm hover:shadow-lg transition-all"
                >
                  Submit Review
                </button>
              </GlassCard>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </AnimatedPage>
  );
}

export default HiddenGems;
