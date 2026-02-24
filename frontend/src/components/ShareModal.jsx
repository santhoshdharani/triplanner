// ShareModal.jsx — Share, export, and duplicate trip actions
// Features:
//   • Shareable public link (copy to clipboard)
//   • One-click WhatsApp / Twitter deep links
//   • "Export as PDF" — opens a print-ready window the browser can save as PDF
//   • "Duplicate trip" callback for the parent to handle
import React, { useState, useCallback } from "react";
import { motion, AnimatePresence } from "framer-motion";
import {
  X,
  Copy,
  CheckCheck,
  Share2,
  FileText,
  Layers,
  ExternalLink,
  Link2,
  Smartphone,
  Twitter,
  MessageCircle,
  Download,
  QrCode,
} from "lucide-react";

// ── Helpers ───────────────────────────────────────────────────────────────────

function buildShareUrl(tripId) {
  if (!tripId) return window.location.href;
  return `${window.location.origin}/shared/${tripId}`;
}

function encodeTextForUrl(text) {
  return encodeURIComponent(text);
}

// ── PDF print window ─────────────────────────────────────────────────────────

function buildPrintHtml(itinerary) {
  if (!itinerary) return "<p>No itinerary data.</p>";

  const {
    destination = "Trip",
    duration = 0,
    days = [],
    budget,
    safety_info,
    cultural_etiquette,
    hidden_gems = [],
    instagram_spots = [],
  } = itinerary;

  const esc = (str = "") =>
    String(str)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");

  const dayHtml = days
    .map((day) => {
      const placesHtml = (day.places || [])
        .map(
          (p, idx) => `
        <div class="place">
          <div class="place-header">
            <span class="place-num">${idx + 1}</span>
            <div class="place-info">
              <strong>${esc(p.name)}</strong>
              <span class="place-category">${esc(p.category || "")}</span>
              ${p.time_period ? `<span class="period-tag ${p.time_period}">${p.time_period}</span>` : ""}
            </div>
            <div class="place-meta">
              ${p.recommended_time ? `<span>🕐 ${esc(p.recommended_time)}</span>` : ""}
              ${p.cost_estimate != null ? `<span>💰 $${Number(p.cost_estimate).toFixed(0)}</span>` : ""}
              ${p.rating != null ? `<span>⭐ ${Number(p.rating).toFixed(1)}</span>` : ""}
            </div>
          </div>
          ${p.address ? `<p class="address">📍 ${esc(p.address)}</p>` : ""}
          ${p.opening_hours ? `<p class="hours">🕑 ${esc(p.opening_hours)}</p>` : ""}
          ${p.best_visiting_time ? `<p class="best-time">💡 Best time: ${esc(p.best_visiting_time)}</p>` : ""}
          <p class="desc">${esc(p.description || "")}</p>
          ${
            p.transport_to_next
              ? `<div class="transport">
              ➜ ${esc(p.transport_to_next.mode || "")}
              · ${p.transport_to_next.duration || 0} min
              ${p.transport_to_next.distance ? `· ${esc(p.transport_to_next.distance)}` : ""}
              ${p.transport_to_next.cost > 0 ? `· $${p.transport_to_next.cost}` : ""}
            </div>`
              : ""
          }
        </div>`,
        )
        .join("");

      const insiderTipsHtml =
        day.insider_tips && day.insider_tips.length > 0
          ? `<div class="tips-box insider">
          <h4>💡 Insider Tips</h4>
          <ul>${day.insider_tips.map((t) => `<li>${esc(t)}</li>`).join("")}</ul>
        </div>`
          : "";

      const localTipsHtml =
        day.local_tips && day.local_tips.length > 0
          ? `<div class="tips-box local">
          <h4>🗺️ Local Tips</h4>
          <ul>${day.local_tips.map((t) => `<li>${esc(t)}</li>`).join("")}</ul>
        </div>`
          : "";

      const weatherHtml = day.weather_backup
        ? `<div class="weather-backup">☔ Rainy day: ${esc(day.weather_backup)}</div>`
        : "";

      return `
      <div class="day-block">
        <div class="day-header">
          <div class="day-number">Day ${day.day_number}</div>
          <div class="day-info">
            <h2>${esc(day.theme)}</h2>
            <div class="day-stats">
              ${day.total_walking_distance != null ? `🚶 ${Number(day.total_walking_distance).toFixed(1)} km` : ""}
              ${day.total_cost != null ? `· 💰 $${Number(day.total_cost).toFixed(0)}` : ""}
              ${day.energy_level ? `· ⚡ ${esc(day.energy_level)} energy` : ""}
            </div>
          </div>
        </div>
        <div class="places-list">${placesHtml}</div>
        ${insiderTipsHtml}
        ${localTipsHtml}
        ${weatherHtml}
      </div>`;
    })
    .join("");

  const budgetHtml = budget
    ? `<div class="section">
      <h2>💰 Budget Breakdown</h2>
      <table class="budget-table">
        <thead><tr><th>Category</th><th>Estimated Cost (USD)</th></tr></thead>
        <tbody>
          ${budget.accommodation != null ? `<tr><td>🏨 Accommodation</td><td>$${Number(budget.accommodation).toFixed(0)}</td></tr>` : ""}
          ${budget.food != null ? `<tr><td>🍽️ Food</td><td>$${Number(budget.food).toFixed(0)}</td></tr>` : ""}
          ${budget.transport != null ? `<tr><td>🚌 Transport</td><td>$${Number(budget.transport).toFixed(0)}</td></tr>` : ""}
          ${budget.activities != null ? `<tr><td>🎭 Activities</td><td>$${Number(budget.activities).toFixed(0)}</td></tr>` : ""}
          ${budget.miscellaneous != null ? `<tr><td>🛍️ Miscellaneous</td><td>$${Number(budget.miscellaneous).toFixed(0)}</td></tr>` : ""}
          ${budget.total != null ? `<tr class="total-row"><td><strong>Total</strong></td><td><strong>$${Number(budget.total).toFixed(0)}</strong></td></tr>` : ""}
        </tbody>
      </table>
      ${
        budget.budget_tips && budget.budget_tips.length > 0
          ? `<div class="tips-box insider"><h4>💡 Money-saving Tips</h4><ul>${budget.budget_tips.map((t) => `<li>${esc(t)}</li>`).join("")}</ul></div>`
          : ""
      }
    </div>`
    : "";

  const safetyHtml = safety_info
    ? `<div class="section">
      <h2>🛡️ Safety Information</h2>
      <p><strong>Safety Score:</strong> ${safety_info.overall_safety_score || "N/A"} / 10</p>
      ${
        safety_info.general_tips && safety_info.general_tips.length > 0
          ? `<div class="tips-box local"><h4>General Tips</h4><ul>${safety_info.general_tips.map((t) => `<li>${esc(t)}</li>`).join("")}</ul></div>`
          : ""
      }
      ${
        safety_info.emergency_numbers
          ? `<p><strong>Emergency:</strong> Police ${esc(safety_info.emergency_numbers.police || "")}, Ambulance ${esc(safety_info.emergency_numbers.ambulance || "")}</p>`
          : ""
      }
    </div>`
    : "";

  const etiquetteHtml = cultural_etiquette
    ? `<div class="section">
      <h2>🌏 Cultural Etiquette</h2>
      ${
        cultural_etiquette.dress_code &&
        cultural_etiquette.dress_code.length > 0
          ? `<p><strong>Dress Code:</strong> ${cultural_etiquette.dress_code.join("; ")}</p>`
          : ""
      }
      ${cultural_etiquette.tipping_culture ? `<p><strong>Tipping:</strong> ${esc(cultural_etiquette.tipping_culture)}</p>` : ""}
      ${
        cultural_etiquette.common_phrases
          ? `<p><strong>Useful phrases:</strong> ${Object.entries(
              cultural_etiquette.common_phrases,
            )
              .map(([k, v]) => `${k}: "${esc(v)}"`)
              .join(", ")}</p>`
          : ""
      }
    </div>`
    : "";

  const hiddenGemsHtml =
    hidden_gems && hidden_gems.length > 0
      ? `<div class="section">
      <h2>💎 Hidden Gems</h2>
      ${hidden_gems
        .map(
          (g) =>
            `<div class="place"><div class="place-header"><div class="place-info"><strong>${esc(g.name)}</strong></div></div>
            <p class="desc">${esc(g.description || "")}</p>
            ${g.best_visiting_time ? `<p class="best-time">💡 Best time: ${esc(g.best_visiting_time)}</p>` : ""}</div>`,
        )
        .join("")}
    </div>`
      : "";

  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <title>${esc(destination)} — ${duration}-Day Itinerary | TriPlanner</title>
  <style>
    * { box-sizing: border-box; margin: 0; padding: 0; }
    body { font-family: 'Segoe UI', system-ui, sans-serif; color: #1a1a2e; background: #fff; padding: 32px; max-width: 900px; margin: 0 auto; }
    .cover { text-align: center; padding: 48px 0 32px; border-bottom: 3px solid #6366f1; margin-bottom: 40px; }
    .cover h1 { font-size: 2.4rem; font-weight: 800; color: #4f46e5; margin-bottom: 8px; }
    .cover p { font-size: 1.1rem; color: #666; }
    .cover .meta { display: flex; justify-content: center; gap: 24px; margin-top: 16px; font-size: 0.9rem; color: #888; }
    .section { margin-bottom: 40px; padding-top: 24px; border-top: 2px solid #f0f0f5; }
    .section h2 { font-size: 1.4rem; font-weight: 700; color: #1a1a2e; margin-bottom: 16px; }
    .day-block { margin-bottom: 48px; page-break-inside: avoid; }
    .day-header { display: flex; align-items: flex-start; gap: 16px; margin-bottom: 20px; padding: 16px; background: linear-gradient(135deg, #4f46e5 0%, #7c3aed 100%); border-radius: 12px; color: white; }
    .day-number { width: 52px; height: 52px; border-radius: 50%; background: rgba(255,255,255,0.25); display: flex; align-items: center; justify-content: center; font-size: 1.4rem; font-weight: 800; flex-shrink: 0; }
    .day-info h2 { color: white; font-size: 1.15rem; margin-bottom: 4px; }
    .day-stats { font-size: 0.82rem; opacity: 0.85; }
    .places-list { padding-left: 8px; }
    .place { margin-bottom: 20px; padding: 14px 16px; border: 1.5px solid #e5e7eb; border-radius: 10px; background: #fafafa; }
    .place-header { display: flex; align-items: flex-start; gap: 10px; margin-bottom: 6px; }
    .place-num { width: 28px; height: 28px; border-radius: 50%; background: #4f46e5; color: white; display: flex; align-items: center; justify-content: center; font-size: 0.75rem; font-weight: 700; flex-shrink: 0; }
    .place-info { flex: 1; }
    .place-info strong { font-size: 0.95rem; display: block; color: #1a1a2e; }
    .place-category { font-size: 0.7rem; text-transform: uppercase; letter-spacing: 0.05em; color: #888; }
    .period-tag { display: inline-block; padding: 1px 6px; border-radius: 4px; font-size: 0.68rem; font-weight: 600; margin-left: 6px; text-transform: capitalize; }
    .period-tag.morning { background: #fef3c7; color: #92400e; }
    .period-tag.afternoon { background: #dbeafe; color: #1e40af; }
    .period-tag.evening { background: #ede9fe; color: #5b21b6; }
    .period-tag.night { background: #e0e7ff; color: #3730a3; }
    .place-meta { display: flex; gap: 10px; font-size: 0.78rem; color: #555; flex-shrink: 0; }
    .address, .hours { font-size: 0.78rem; color: #666; margin: 3px 0; }
    .best-time { font-size: 0.78rem; color: #92400e; background: #fef3c7; padding: 4px 8px; border-radius: 6px; margin: 4px 0; }
    .desc { font-size: 0.82rem; color: #555; line-height: 1.55; margin-top: 6px; }
    .transport { font-size: 0.75rem; color: #888; margin-top: 8px; padding: 6px 10px; background: #f3f4f6; border-radius: 6px; border-left: 3px solid #6366f1; }
    .tips-box { padding: 12px 14px; border-radius: 8px; margin-top: 14px; }
    .tips-box.insider { background: #fffbeb; border: 1px solid #fcd34d; }
    .tips-box.local { background: #f0fdfa; border: 1px solid #6ee7b7; }
    .tips-box h4 { font-size: 0.82rem; font-weight: 700; margin-bottom: 8px; }
    .tips-box.insider h4 { color: #92400e; }
    .tips-box.local h4 { color: #065f46; }
    .tips-box ul { padding-left: 14px; }
    .tips-box li { font-size: 0.78rem; color: #555; margin-bottom: 4px; line-height: 1.5; }
    .weather-backup { margin-top: 12px; padding: 8px 12px; background: #eff6ff; border: 1px solid #bfdbfe; border-radius: 8px; font-size: 0.78rem; color: #1e40af; }
    .budget-table { width: 100%; border-collapse: collapse; margin: 12px 0; font-size: 0.85rem; }
    .budget-table th, .budget-table td { text-align: left; padding: 8px 12px; border-bottom: 1px solid #e5e7eb; }
    .budget-table th { background: #f3f4f6; font-weight: 600; color: #374151; }
    .total-row td { font-weight: 700; background: #f0fdf4; color: #065f46; }
    .footer { text-align: center; margin-top: 48px; padding-top: 20px; border-top: 1px solid #e5e7eb; font-size: 0.75rem; color: #aaa; }
    @media print {
      body { padding: 16px; }
      .day-block { page-break-inside: avoid; }
      .section { page-break-inside: avoid; }
    }
  </style>
</head>
<body>
  <div class="cover">
    <h1>${esc(destination)}</h1>
    <p>${duration}-Day Solo Travel Itinerary</p>
    <div class="meta">
      <span>📅 ${duration} days</span>
      <span>🗺️ ${days.length} days planned</span>
      ${budget ? `<span>💰 Total est. $${Number(budget.total || 0).toFixed(0)}</span>` : ""}
      <span>Generated by TriPlanner</span>
    </div>
  </div>

  ${dayHtml}
  ${budgetHtml}
  ${safetyHtml}
  ${etiquetteHtml}
  ${hiddenGemsHtml}

  <div class="footer">
    Generated by TriPlanner — AI-powered solo travel planning · ${new Date().toLocaleDateString()}
  </div>
</body>
</html>`;
}

// ── ShareModal ────────────────────────────────────────────────────────────────

export default function ShareModal({
  isOpen,
  onClose,
  itinerary,
  onDuplicate,
}) {
  const [copied, setCopied] = useState(false);
  const [duplicating, setDuplicating] = useState(false);

  const tripId = itinerary?.trip_id;
  const destination = itinerary?.destination || "your trip";
  const shareUrl = buildShareUrl(tripId);

  const handleCopy = useCallback(async () => {
    try {
      await navigator.clipboard.writeText(shareUrl);
      setCopied(true);
      setTimeout(() => setCopied(false), 2500);
    } catch {
      // Fallback for older browsers
      const el = document.createElement("textarea");
      el.value = shareUrl;
      el.style.position = "fixed";
      el.style.opacity = "0";
      document.body.appendChild(el);
      el.select();
      document.execCommand("copy");
      document.body.removeChild(el);
      setCopied(true);
      setTimeout(() => setCopied(false), 2500);
    }
  }, [shareUrl]);

  const handleWhatsApp = useCallback(() => {
    const text = `Check out my ${destination} itinerary I planned on TriPlanner! 🗺️✈️\n${shareUrl}`;
    window.open(
      `https://wa.me/?text=${encodeTextForUrl(text)}`,
      "_blank",
      "noopener",
    );
  }, [destination, shareUrl]);

  const handleTwitter = useCallback(() => {
    const text = `Just planned my trip to ${destination} with @TriPlanner AI! ✈️🗺️`;
    window.open(
      `https://twitter.com/intent/tweet?text=${encodeTextForUrl(text)}&url=${encodeTextForUrl(shareUrl)}`,
      "_blank",
      "noopener",
    );
  }, [destination, shareUrl]);

  const handleExportPDF = useCallback(() => {
    const html = buildPrintHtml(itinerary);
    const win = window.open("", "_blank", "width=900,height=700");
    if (!win) {
      alert("Please allow pop-ups for PDF export.");
      return;
    }
    win.document.write(html);
    win.document.close();
    // Slight delay to let the browser paint before triggering print
    setTimeout(() => {
      win.focus();
      win.print();
    }, 600);
  }, [itinerary]);

  const handleDuplicate = useCallback(async () => {
    if (!onDuplicate) return;
    setDuplicating(true);
    try {
      await onDuplicate(itinerary);
    } finally {
      setDuplicating(false);
    }
  }, [itinerary, onDuplicate]);

  return (
    <AnimatePresence>
      {isOpen && (
        <>
          {/* Backdrop */}
          <motion.div
            key="backdrop"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.18 }}
            className="fixed inset-0 z-50 bg-black/40 backdrop-blur-sm"
            onClick={onClose}
          />

          {/* Panel */}
          <motion.div
            key="panel"
            initial={{ opacity: 0, scale: 0.94, y: 24 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.94, y: 24 }}
            transition={{ type: "spring", stiffness: 340, damping: 28 }}
            className="fixed inset-x-4 top-1/2 -translate-y-1/2 z-50 max-w-md mx-auto"
          >
            <div className="bg-white dark:bg-surface-900 rounded-2xl shadow-2xl shadow-black/20 border border-surface-200 dark:border-surface-700 overflow-hidden">
              {/* Header */}
              <div className="flex items-center justify-between px-6 py-4 border-b border-surface-100 dark:border-surface-700">
                <div className="flex items-center gap-3">
                  <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-primary-500 to-accent-500 flex items-center justify-center shadow-md shadow-primary-500/20">
                    <Share2 size={17} className="text-white" />
                  </div>
                  <div>
                    <h3 className="font-bold text-surface-900 dark:text-surface-100 text-base leading-none">
                      Share & Export
                    </h3>
                    <p className="text-xs text-surface-400 dark:text-surface-500 mt-0.5">
                      {destination}
                    </p>
                  </div>
                </div>
                <button
                  onClick={onClose}
                  className="p-2 rounded-xl hover:bg-surface-100 dark:hover:bg-surface-800 transition-colors text-surface-400 dark:text-surface-500"
                >
                  <X size={18} />
                </button>
              </div>

              <div className="p-6 space-y-5">
                {/* Shareable link */}
                <div>
                  <p className="text-xs font-semibold text-surface-600 dark:text-surface-400 uppercase tracking-wide mb-2">
                    Shareable Link
                  </p>
                  <div className="flex items-center gap-2 p-3 bg-surface-50 dark:bg-surface-800 rounded-xl border border-surface-200 dark:border-surface-700">
                    <Link2
                      size={15}
                      className="text-primary-400 flex-shrink-0"
                    />
                    <span className="flex-1 text-xs text-surface-500 dark:text-surface-400 truncate font-mono">
                      {shareUrl}
                    </span>
                    <button
                      onClick={handleCopy}
                      className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold transition-all flex-shrink-0 ${
                        copied
                          ? "bg-emerald-100 dark:bg-emerald-900/40 text-emerald-600 dark:text-emerald-400"
                          : "bg-primary-100 dark:bg-primary-900/40 text-primary-600 dark:text-primary-400 hover:bg-primary-200 dark:hover:bg-primary-900/60"
                      }`}
                    >
                      {copied ? (
                        <>
                          <CheckCheck size={13} />
                          Copied!
                        </>
                      ) : (
                        <>
                          <Copy size={13} />
                          Copy
                        </>
                      )}
                    </button>
                  </div>
                </div>

                {/* Social share */}
                <div>
                  <p className="text-xs font-semibold text-surface-600 dark:text-surface-400 uppercase tracking-wide mb-2">
                    Share via
                  </p>
                  <div className="grid grid-cols-2 gap-3">
                    <button
                      onClick={handleWhatsApp}
                      className="flex items-center gap-2.5 px-4 py-3 rounded-xl bg-[#25d366]/10 hover:bg-[#25d366]/20 border border-[#25d366]/30 transition-all group"
                    >
                      <MessageCircle
                        size={18}
                        className="text-[#25d366] flex-shrink-0"
                      />
                      <div className="text-left min-w-0">
                        <p className="text-sm font-semibold text-surface-800 dark:text-surface-200 truncate">
                          WhatsApp
                        </p>
                        <p className="text-[10px] text-surface-400 truncate">
                          Share with friends
                        </p>
                      </div>
                      <ExternalLink
                        size={12}
                        className="text-surface-400 ml-auto flex-shrink-0 opacity-0 group-hover:opacity-100 transition-opacity"
                      />
                    </button>

                    <button
                      onClick={handleTwitter}
                      className="flex items-center gap-2.5 px-4 py-3 rounded-xl bg-[#1da1f2]/10 hover:bg-[#1da1f2]/20 border border-[#1da1f2]/30 transition-all group"
                    >
                      <Twitter
                        size={18}
                        className="text-[#1da1f2] flex-shrink-0"
                      />
                      <div className="text-left min-w-0">
                        <p className="text-sm font-semibold text-surface-800 dark:text-surface-200 truncate">
                          Twitter / X
                        </p>
                        <p className="text-[10px] text-surface-400 truncate">
                          Post your trip
                        </p>
                      </div>
                      <ExternalLink
                        size={12}
                        className="text-surface-400 ml-auto flex-shrink-0 opacity-0 group-hover:opacity-100 transition-opacity"
                      />
                    </button>
                  </div>
                </div>

                {/* Divider */}
                <div className="border-t border-surface-100 dark:border-surface-700" />

                {/* Export + Duplicate */}
                <div className="space-y-2.5">
                  <p className="text-xs font-semibold text-surface-600 dark:text-surface-400 uppercase tracking-wide">
                    Other Actions
                  </p>

                  {/* Export PDF */}
                  <button
                    onClick={handleExportPDF}
                    className="w-full flex items-center gap-3 px-4 py-3.5 rounded-xl bg-surface-50 dark:bg-surface-800 hover:bg-surface-100 dark:hover:bg-surface-700 border border-surface-200 dark:border-surface-700 transition-all text-left group"
                  >
                    <div className="w-9 h-9 rounded-lg bg-rose-100 dark:bg-rose-900/40 flex items-center justify-center flex-shrink-0">
                      <FileText size={17} className="text-rose-500" />
                    </div>
                    <div className="flex-1 min-w-0">
                      <p className="text-sm font-semibold text-surface-900 dark:text-surface-100">
                        Export as PDF
                      </p>
                      <p className="text-xs text-surface-400 dark:text-surface-500">
                        Print-ready full itinerary document
                      </p>
                    </div>
                    <Download
                      size={15}
                      className="text-surface-400 flex-shrink-0 group-hover:text-rose-500 transition-colors"
                    />
                  </button>

                  {/* Duplicate trip */}
                  {onDuplicate && (
                    <button
                      onClick={handleDuplicate}
                      disabled={duplicating}
                      className="w-full flex items-center gap-3 px-4 py-3.5 rounded-xl bg-surface-50 dark:bg-surface-800 hover:bg-surface-100 dark:hover:bg-surface-700 border border-surface-200 dark:border-surface-700 transition-all text-left group disabled:opacity-60 disabled:cursor-not-allowed"
                    >
                      <div className="w-9 h-9 rounded-lg bg-violet-100 dark:bg-violet-900/40 flex items-center justify-center flex-shrink-0">
                        <Layers size={17} className="text-violet-500" />
                      </div>
                      <div className="flex-1 min-w-0">
                        <p className="text-sm font-semibold text-surface-900 dark:text-surface-100">
                          {duplicating ? "Duplicating…" : "Duplicate Trip"}
                        </p>
                        <p className="text-xs text-surface-400 dark:text-surface-500">
                          Save a copy to edit independently
                        </p>
                      </div>
                      <Layers
                        size={15}
                        className="text-surface-400 flex-shrink-0 group-hover:text-violet-500 transition-colors"
                      />
                    </button>
                  )}
                </div>
              </div>
            </div>
          </motion.div>
        </>
      )}
    </AnimatePresence>
  );
}
