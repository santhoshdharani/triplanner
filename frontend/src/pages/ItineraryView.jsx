// ItineraryView Page - Drag & Drop itinerary management with Map integration
import React, { useState, useEffect } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import { DragDropContext, Droppable, Draggable } from "react-beautiful-dnd";
import { motion, AnimatePresence } from "framer-motion";
import {
  Map as MapIcon,
  List,
  Download,
  Share2,
  RefreshCw,
  Save,
  ChevronLeft,
  ChevronRight,
  Calendar,
  Navigation,
  Bus,
  Car,
  Bike,
  Footprints,
  Clock,
  DollarSign,
  GripVertical,
  Trash2,
  Plus,
  Sparkles,
  WifiOff,
  AlertTriangle,
} from "lucide-react";
import MapView from "../components/MapView";
import ChatWidget from "../components/ChatWidget";
import GlassCard from "../components/ui/GlassCard";
import AnimatedPage from "../components/ui/AnimatedPage";
import { useTrip } from "../context/TripContext";
import { plansApi, itineraryApi, chatApi } from "../services/api";

const travelModes = [
  { id: "walking", icon: Footprints, label: "Walk" },
  { id: "driving", icon: Car, label: "Drive" },
  { id: "transit", icon: Bus, label: "Transit" },
  { id: "bicycling", icon: Bike, label: "Bike" },
];

function ItineraryView() {
  const location = useLocation();
  const navigate = useNavigate();

  // Safe context access — if TripProvider is somehow not in the tree
  // (e.g. HMR module identity mismatch in dev), useTrip() now returns a
  // sentinel with isContextMissing:true instead of throwing, so hooks always
  // run in the same order (Rules of Hooks compliance).
  const tripContext = useTrip();
  const { state, actions } = tripContext;

  // Redirect to /plan when context is missing OR there is no trip data
  useEffect(() => {
    if (tripContext.isContextMissing) {
      navigate("/plan", { replace: true });
    }
  }, [tripContext.isContextMissing, navigate]);

  const [viewMode, setViewMode] = useState("split"); // 'list', 'map', 'split'
  const [selectedDay, setSelectedDay] = useState(0);
  const [isReplanning, setIsReplanning] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [travelMode, setTravelMode] = useState("walking");
  const [localItinerary, setLocalItinerary] = useState(null);

  const itinerary = localItinerary || state.currentTrip;

  // Redirect to /plan if there is no trip data at all
  useEffect(() => {
    if (
      !tripContext.isContextMissing &&
      !itinerary &&
      !location.state?.tripId
    ) {
      navigate("/plan", { replace: true });
    }
  }, [
    tripContext.isContextMissing,
    itinerary,
    location.state?.tripId,
    navigate,
  ]);

  useEffect(() => {
    if (state.currentTrip) {
      setLocalItinerary(JSON.parse(JSON.stringify(state.currentTrip)));
    }
  }, [state.currentTrip]);

  useEffect(() => {
    const tripId = location.state?.tripId;
    if (tripId && !state.currentTrip) {
      loadTrip(tripId);
    }
  }, [location.state]);

  const loadTrip = async (tripId) => {
    try {
      const trip = await plansApi.get(tripId);
      const data = trip.itinerary || trip;
      actions.setCurrentTrip(data);
      setLocalItinerary(data);
    } catch (error) {
      console.error("Failed to load trip:", error);
    }
  };

  const currentDayPlaces = itinerary?.days?.[selectedDay]?.places || [];

  const handleDragEnd = (result) => {
    if (!result.destination) return;

    const items = Array.from(currentDayPlaces);
    const [reorderedItem] = items.splice(result.source.index, 1);
    items.splice(result.destination.index, 0, reorderedItem);

    const updatedItinerary = { ...itinerary };
    updatedItinerary.days[selectedDay].places = items;
    setLocalItinerary(updatedItinerary);

    // In a real app, we would recalculate routes/times here
    // actions.updateTrip(updatedItinerary);
  };

  const handleRemovePlace = (index) => {
    const items = Array.from(currentDayPlaces);
    items.splice(index, 1);

    const updatedItinerary = { ...itinerary };
    updatedItinerary.days[selectedDay].places = items;
    setLocalItinerary(updatedItinerary);
  };

  const handleSave = async () => {
    setIsSaving(true);
    try {
      if (state.isOnline) {
        await plansApi.save({
          user_id: state.user?.uid || "anonymous",
          itinerary: localItinerary,
          destination: localItinerary.destination,
          duration: localItinerary.duration,
        });
        // Update the trip in context
        actions.updateTrip(localItinerary);
        // Show success toast
      } else {
        // If offline, just update local storage and queue for sync
        actions.updateTrip(localItinerary);
        alert("Saved locally. Changes will sync when online.");
      }
    } catch (error) {
      console.error("Failed to save trip:", error);
      if (!state.isOnline) {
        // Even if API fails, we can still save locally
        actions.updateTrip(localItinerary);
        alert("Saved locally. Changes will sync when online.");
      }
    } finally {
      setIsSaving(false);
    }
  };

  if (!itinerary)
    return (
      <div className="min-h-screen flex items-center justify-center bg-surface-50">
        <div className="flex flex-col items-center gap-3">
          <RefreshCw size={32} className="animate-spin text-primary-500" />
          <p className="text-surface-500">Loading your adventure...</p>
        </div>
      </div>
    );

  return (
    <div className="h-screen bg-surface-50 dark:bg-surface-950 flex flex-col overflow-hidden">
      {/* Header */}
      <header className="bg-white dark:bg-surface-900 border-b border-surface-200 dark:border-surface-800 z-20">
        <div className="max-w-7xl mx-auto px-4 py-3">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-3">
              <button
                onClick={() => navigate("/dashboard")}
                className="p-2 hover:bg-surface-100 dark:hover:bg-surface-800 rounded-lg"
              >
                <ChevronLeft
                  size={20}
                  className="text-surface-600 dark:text-surface-300"
                />
              </button>
              <div>
                <h1 className="text-lg font-bold text-surface-900 dark:text-surface-100 leading-tight">
                  {itinerary.destination}
                </h1>
                <p className="text-xs text-surface-500 dark:text-surface-400">
                  {itinerary.duration} days • {itinerary.mood || "Explorer"}
                </p>
              </div>

              {/* Online/Offline indicator */}
              {!state.isOnline && (
                <div className="ml-4 flex items-center gap-2 px-3 py-1.5 bg-yellow-500 text-white rounded-full text-xs font-medium">
                  <WifiOff size={12} />
                  Offline
                </div>
              )}
            </div>

            <div className="flex items-center gap-2">
              <div className="hidden md:flex bg-surface-100 dark:bg-surface-800 rounded-lg p-1">
                {["list", "split", "map"].map((mode) => (
                  <button
                    key={mode}
                    onClick={() => setViewMode(mode)}
                    className={`px-3 py-1.5 rounded-md text-xs font-medium capitalize transition-all ${
                      viewMode === mode
                        ? "bg-white dark:bg-surface-700 shadow-sm text-surface-900 dark:text-surface-100"
                        : "text-surface-500 hover:text-surface-900 dark:hover:text-surface-200"
                    }`}
                  >
                    {mode}
                  </button>
                ))}
              </div>

              <button
                onClick={handleSave}
                disabled={isSaving}
                className="flex items-center gap-2 px-4 py-2 bg-primary-500 hover:bg-primary-600 text-white rounded-lg text-sm font-medium transition-colors"
              >
                {isSaving ? (
                  <RefreshCw size={16} className="animate-spin" />
                ) : (
                  <Save size={16} />
                )}
                <span className="hidden sm:inline">Save</span>
              </button>
            </div>
          </div>

          {!state.isOnline && (
            <div className="mt-2 p-2 bg-yellow-50 dark:bg-yellow-50 rounded-lg flex items-center gap-2 text-sm text-yellow-800 border border-yellow-200">
              <AlertTriangle size={16} />
              <span>
                You are currently offline. Changes will sync when connection is
                restored.
              </span>
            </div>
          )}
        </div>
      </header>

      {/* Main Content */}
      <div className="flex-1 flex overflow-hidden">
        {/* Sidebar / List View */}
        <div
          className={`flex-1 flex flex-col min-w-0 bg-surface-50 dark:bg-surface-950 transition-all duration-300 ${
            viewMode === "map" ? "hidden" : "block"
          } ${viewMode === "split" ? "max-w-md border-r border-surface-200 dark:border-surface-800" : ""}`}
        >
          {/* Day Selector */}
          <div className="px-4 py-3 bg-white dark:bg-surface-900 shadow-sm z-10">
            <div className="flex items-center justify-between mb-3">
              <h2 className="text-sm font-semibold text-surface-900 dark:text-surface-100">
                Day {selectedDay + 1}:{" "}
                <span className="text-primary-600 dark:text-primary-400">
                  {itinerary.days?.[selectedDay]?.theme}
                </span>
              </h2>
              <div className="flex gap-1">
                {travelModes.map((mode) => {
                  const Icon = mode.icon;
                  return (
                    <button
                      key={mode.id}
                      onClick={() => setTravelMode(mode.id)}
                      className={`p-1.5 rounded-lg transition-colors ${
                        travelMode === mode.id
                          ? "bg-primary-100 dark:bg-primary-900/30 text-primary-600"
                          : "hover:bg-surface-100 dark:hover:bg-surface-800 text-surface-400"
                      }`}
                      title={mode.label}
                    >
                      <Icon size={14} />
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="flex gap-2 overflow-x-auto pb-1 scrollbar-hide">
              {itinerary.days?.map((day, idx) => (
                <button
                  key={idx}
                  onClick={() => setSelectedDay(idx)}
                  className={`flex-shrink-0 px-4 py-2 rounded-xl text-xs font-medium transition-all ${
                    selectedDay === idx
                      ? "bg-surface-900 dark:bg-surface-100 text-white dark:text-surface-900 shadow-md"
                      : "bg-surface-100 dark:bg-surface-800 text-surface-600 dark:text-surface-400 hover:bg-surface-200"
                  }`}
                >
                  Day {day.day_number}
                </button>
              ))}
              <div className="w-4" /> {/* Spacer */}
            </div>
          </div>

          {/* Places List */}
          <div className="flex-1 overflow-y-auto p-4 space-y-3">
            <DragDropContext onDragEnd={handleDragEnd}>
              <Droppable droppableId="day-places">
                {(provided) => (
                  <div
                    {...provided.droppableProps}
                    ref={provided.innerRef}
                    className="space-y-3"
                  >
                    {currentDayPlaces.map((place, index) => (
                      <Draggable
                        key={place.id || `place-${index}`}
                        draggableId={String(place.id || index)}
                        index={index}
                      >
                        {(provided, snapshot) => (
                          <div
                            ref={provided.innerRef}
                            {...provided.draggableProps}
                            className={`group relative bg-white dark:bg-surface-800 rounded-xl p-3 border transition-shadow ${
                              snapshot.isDragging
                                ? "shadow-xl ring-2 ring-primary-500 border-transparent z-50"
                                : "shadow-sm border-surface-200 dark:border-surface-700 hover:shadow-md"
                            }`}
                          >
                            <div className="flex gap-3">
                              <div
                                {...provided.dragHandleProps}
                                className="flex flex-col justify-center text-surface-400 hover:text-surface-600 cursor-grab active:cursor-grabbing"
                              >
                                <GripVertical size={16} />
                              </div>

                              <div className="w-16 h-16 rounded-lg bg-surface-100 dark:bg-surface-700 flex-shrink-0 overflow-hidden">
                                {place.image ? (
                                  <img
                                    src={place.image}
                                    alt={place.name}
                                    className="w-full h-full object-cover"
                                  />
                                ) : (
                                  <div className="w-full h-full flex items-center justify-center text-surface-400">
                                    <MapIcon size={20} />
                                  </div>
                                )}
                              </div>

                              <div className="flex-1 min-w-0">
                                <div className="flex justify-between items-start">
                                  <h3 className="font-semibold text-surface-900 dark:text-surface-100 text-sm truncate pr-4">
                                    {place.name}
                                  </h3>
                                  <button
                                    onClick={() => handleRemovePlace(index)}
                                    className="opacity-0 group-hover:opacity-100 p-1 text-surface-400 hover:text-red-500 transition-opacity"
                                  >
                                    <Trash2 size={14} />
                                  </button>
                                </div>
                                <p className="text-xs text-surface-500 line-clamp-1 mt-0.5">
                                  {place.description}
                                </p>

                                <div className="flex items-center gap-3 mt-2 text-[10px] text-surface-400">
                                  <span className="flex items-center gap-1 bg-surface-50 dark:bg-surface-900 px-1.5 py-0.5 rounded">
                                    <Clock size={10} />{" "}
                                    {place.recommended_time || "1h"}
                                  </span>
                                  {place.cost_estimate > 0 && (
                                    <span className="flex items-center gap-1 bg-surface-50 dark:bg-surface-900 px-1.5 py-0.5 rounded">
                                      <DollarSign size={10} /> $
                                      {place.cost_estimate}
                                    </span>
                                  )}
                                </div>
                              </div>
                            </div>

                            {/* Connection Line */}
                            {index < currentDayPlaces.length - 1 && (
                              <div className="absolute left-[21px] -bottom-4 w-0.5 h-4 bg-surface-200 dark:bg-surface-700 -z-10" />
                            )}
                          </div>
                        )}
                      </Draggable>
                    ))}
                    {provided.placeholder}

                    <button className="w-full py-3 rounded-xl border-2 border-dashed border-surface-200 dark:border-surface-700 text-surface-400 hover:text-primary-500 hover:border-primary-500 hover:bg-primary-50 dark:hover:bg-primary-900/10 transition-all flex items-center justify-center gap-2 text-sm font-medium">
                      <Plus size={16} /> Add Place
                    </button>
                  </div>
                )}
              </Droppable>
            </DragDropContext>
          </div>
        </div>

        {/* Map View */}
        <div
          className={`flex-1 relative ${viewMode === "list" ? "hidden" : "block"}`}
        >
          <MapView
            places={currentDayPlaces}
            selectedDay={selectedDay}
            allDays={viewMode === "map" ? itinerary.days : []} // Show all days in full map mode
            isOnline={state.isOnline}
          />
        </div>
      </div>

      <ChatWidget tripId={itinerary.trip_id} />
    </div>
  );
}

export default ItineraryView;
