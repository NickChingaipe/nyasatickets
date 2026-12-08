import React, { useEffect, useState } from 'react';
import { 
  Landmark, 
  MapPin, 
  Calendar, 
  ArrowRight, 
  Music, 
  Theater, 
  Wine, 
  Trophy, 
  Briefcase, 
  Ticket,
  ChevronRight
} from 'lucide-react';
import { EventItem, EventCategory } from '../types';
import { EVENT_CATEGORIES } from '../data/categories';
import { EventCard } from '../components/events/EventCard';
import { SectionHeader } from '../components/common/SectionHeader';
import { Button } from '../components/common/Button';

const HERO_BACKGROUNDS = [
  '/discover/1.webp',
  '/discover/2.webp',
  '/discover/4.webp'
];

interface OverviewViewProps {
  events: EventItem[];
  onSelectEvent: (event: EventItem) => void;
  onNavigateToDiscover: (category?: EventCategory, city?: string) => void;
  savedEventIds: string[];
  onToggleSaveEvent: (eventId: string, e: React.MouseEvent) => void;
}

export const OverviewView: React.FC<OverviewViewProps> = ({
  events,
  onSelectEvent,
  onNavigateToDiscover,
  savedEventIds,
  onToggleSaveEvent
}) => {
  const [activeCategoryFilter, setActiveCategoryFilter] = useState<string>('all');
  const [selectedCityQuick, setSelectedCityQuick] = useState<string>('all');
  const [heroSlide, setHeroSlide] = useState(0);

  useEffect(() => {
    const intervalId = window.setInterval(() => {
      setHeroSlide(current => (current + 1) % HERO_BACKGROUNDS.length);
    }, 5600);

    return () => window.clearInterval(intervalId);
  }, [heroSlide]);

  const featuredEvent = events.find(e => e.featured) || events[0];

  const categoryIcons: Record<string, React.ReactNode> = {
    Music: <Music className="w-5 h-5" />,
    Landmark: <Landmark className="w-5 h-5" />,
    Theater: <Theater className="w-5 h-5" />,
    Wine: <Wine className="w-5 h-5" />,
    Trophy: <Trophy className="w-5 h-5" />,
    Briefcase: <Briefcase className="w-5 h-5" />
  };

  const regions = [
    { id: 'all', label: 'All' },
    { id: 'Lilongwe', label: 'Lilongwe' },
    { id: 'Blantyre', label: 'Blantyre' },
    { id: 'Mzuzu', label: 'Mzuzu' }
  ];

  // Filtered upcoming events
  const filteredEvents = events.filter(e => {
    const matchCategory = activeCategoryFilter === 'all' || e.category === activeCategoryFilter;
    const matchCity = selectedCityQuick === 'all' || e.city === selectedCityQuick;
    return matchCategory && matchCity;
  });

  return (
    <div className="space-y-8 max-w-7xl mx-auto">
      {/* 1. Welcome Section & Regional Quick Filter */}
      <section className="relative isolate min-h-[260px] sm:min-h-[280px] lg:min-h-[300px] rounded-3xl border border-white/10 overflow-hidden shadow-xl shadow-[#12051e]/40">
        <div className="absolute inset-0" aria-hidden="true">
          {HERO_BACKGROUNDS.map((image, index) => {
            const isActive = index === heroSlide;
            return (
              <img
                key={image}
                src={image}
                alt=""
                className="absolute inset-0 h-full w-full object-cover"
                style={{
                  opacity: isActive ? 1 : 0,
                  transform: isActive ? 'scale(1.05)' : 'scale(1)',
                  transition: 'opacity 1200ms ease-in-out, transform 5600ms ease-out'
                }}
              />
            );
          })}
        </div>
        <div
          className="absolute inset-0"
          aria-hidden="true"
          style={{
            background: 'linear-gradient(90deg, rgba(15, 10, 31, 0.92) 0%, rgba(25, 16, 52, 0.72) 55%, rgba(15, 10, 31, 0.35) 100%)'
          }}
        />
        <div
          className="absolute inset-0 pointer-events-none"
          aria-hidden="true"
          style={{
            background: 'radial-gradient(ellipse at 18% 115%, rgba(232, 121, 249, 0.16), transparent 58%)'
          }}
        />

        <div className="relative z-10 flex min-h-[260px] flex-col justify-center p-6 pb-14 sm:min-h-[280px] sm:p-8 sm:pb-14 lg:min-h-[300px] lg:p-10 lg:pb-14">
          <div className="max-w-3xl">
            <p className="mb-3 text-[10px] font-bold uppercase tracking-[0.24em] text-fuchsia-100/80 sm:text-xs">
              Live across Malawi
            </p>
            <h1 className="text-2xl sm:text-4xl font-display font-extrabold text-white tracking-tight leading-tight">
              Discover Malawi's Most <span className="bg-gradient-to-r from-[#c4b5fd] via-[#8b7bff] to-[#c084fc] bg-clip-text text-transparent">Exciting Live Experiences</span>
            </h1>

            <div className="mt-6 flex flex-wrap items-center gap-2">
              <span className="mr-1 text-xs font-semibold text-white/75">Region:</span>
              {regions.map((region) => {
                const isSelected = selectedCityQuick === region.id;
                return (
                  <button
                    key={region.id}
                    type="button"
                    aria-pressed={isSelected}
                    onClick={() => setSelectedCityQuick(region.id)}
                    className={`rounded-xl border px-3 py-1.5 text-xs font-medium backdrop-blur-md transition-all duration-200 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/70 ${
                      isSelected
                        ? 'border-white/40 bg-white/25 text-white shadow-lg shadow-black/20'
                        : 'border-white/15 bg-white/10 text-white/85 hover:border-white/30 hover:bg-white/20 hover:text-white'
                    }`}
                  >
                    {region.label}
                  </button>
                );
              })}
            </div>
          </div>
        </div>

        <div className="absolute bottom-5 right-5 z-20 flex items-center gap-1.5" role="group" aria-label="Hero background images">
          {HERO_BACKGROUNDS.map((image, index) => (
            <button
              key={image}
              type="button"
              onClick={() => setHeroSlide(index)}
              aria-label={`Show background image ${index + 1}`}
              aria-pressed={heroSlide === index}
              className={`h-1.5 rounded-full transition-all duration-300 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/80 ${
                heroSlide === index
                  ? 'w-6 bg-white shadow-[0_0_10px_rgba(255,255,255,0.65)]'
                  : 'w-1.5 bg-white/55 hover:bg-white/85'
              }`}
            />
          ))}
        </div>
      </section>

      {/* 2. Featured Event Spotlight Hero */}
      {featuredEvent && (
        <section>
          <div className="flex items-center justify-between mb-4">
            <div className="flex items-center gap-2">
              <span className="w-2.5 h-2.5 rounded-full bg-[#8b7bff]" />
              <h2 className="text-lg sm:text-xl font-display font-bold text-white tracking-tight">
                Featured Spotlight
              </h2>
            </div>
            <button
              onClick={() => onNavigateToDiscover()}
              className="text-xs font-semibold text-[#a78bfa] hover:text-[#c4b5fd] transition-colors cursor-pointer flex items-center gap-1"
            >
              <span>Explore all</span>
              <ChevronRight className="w-3.5 h-3.5" />
            </button>
          </div>

          <div 
            onClick={() => onSelectEvent(featuredEvent)}
            className="group relative rounded-3xl bg-[#19091f] border border-[#3b1747] hover:border-[#68247d] overflow-hidden transition-all duration-300 cursor-pointer shadow-xl hover:shadow-[#2a0b33]/60 grid grid-cols-1 lg:grid-cols-12 gap-0"
          >
            {/* Left 7 Columns: Big Hero Image */}
            <div className="lg:col-span-7 relative aspect-[16/9] lg:aspect-auto lg:h-[400px] overflow-hidden bg-[#240e2b]">
              <img
                src={featuredEvent.image}
                alt={featuredEvent.title}
                className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-500"
              />
              <div className="absolute inset-0 bg-gradient-to-t lg:bg-gradient-to-r from-transparent via-[#19091f]/40 to-[#19091f]" />

              <div className="absolute top-4 left-4">
                <span className="px-3 py-1 rounded-lg text-xs font-bold uppercase tracking-wider bg-[#3e347d]/90 text-white border border-[#8b7bff]/40 shadow-lg">
                  Headliner Event
                </span>
              </div>
            </div>

            {/* Right 5 Columns: Event Info & Action */}
            <div className="lg:col-span-5 p-6 sm:p-8 flex flex-col justify-between">
              <div className="space-y-4">
                {/* Clean Unboxed Metadata */}
                <div className="flex items-center gap-2 text-xs font-semibold text-[#a78bfa]">
                  <span>{featuredEvent.categoryLabel}</span>
                  <span aria-hidden="true" className="text-[#5b4465]">·</span>
                  <span className="text-[#d8c3e4]">{featuredEvent.city}, Malawi</span>
                </div>

                <h3 className="text-xl sm:text-2xl font-display font-extrabold text-white leading-tight group-hover:text-[#fce7f3] transition-colors">
                  {featuredEvent.title}
                </h3>

                <p className="text-xs sm:text-sm text-[#ab97b4] leading-relaxed line-clamp-3">
                  {featuredEvent.description}
                </p>

                {/* Key Event Details */}
                <div className="space-y-2 pt-2 text-xs text-[#cfbee0]">
                  <div className="flex items-center gap-2.5">
                    <Calendar className="w-4 h-4 text-[#8b7bff] shrink-0" />
                    <span>{featuredEvent.dateDisplay} ({featuredEvent.timeDisplay})</span>
                  </div>
                  <div className="flex items-center gap-2.5">
                    <MapPin className="w-4 h-4 text-[#8b7bff] shrink-0" />
                    <span className="truncate">{featuredEvent.venue}</span>
                  </div>
                </div>
              </div>

              {/* Price & Booking Trigger */}
              <div className="mt-6 pt-5 border-t border-[#2d1236] flex items-center justify-between">
                <div>
                  <span className="text-[10px] uppercase font-semibold text-[#8a7696] block">
                    Tickets starting from
                  </span>
                  <span className="text-lg sm:text-xl font-mono font-bold text-white tabular-nums">
                    {featuredEvent.priceDisplay}
                  </span>
                </div>

                <Button
                  variant="primary"
                  size="md"
                  rightIcon={<ArrowRight className="w-4 h-4" />}
                >
                  Book Tickets
                </Button>
              </div>
            </div>
          </div>
        </section>
      )}

      {/* 3. Event Discovery Categories */}
      <section>
        <SectionHeader
          title="Browse by Category"
        />

        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3 sm:gap-4">
          {EVENT_CATEGORIES.map((cat) => (
            <button
              key={cat.id}
              onClick={() => onNavigateToDiscover(cat.id)}
              className="p-4 rounded-2xl bg-[#170a1c] hover:bg-[#250e2d] border border-[#2e1335] hover:border-[#602374] text-left transition-all duration-200 cursor-pointer group flex flex-col justify-between h-32 shadow-sm hover:shadow-lg hover:-translate-y-0.5"
            >
              <div className="w-10 h-10 rounded-xl bg-[#270f2f] group-hover:bg-[#3e347d] border border-[#481c56] flex items-center justify-center text-[#d7bfe4] group-hover:text-white transition-colors">
                {categoryIcons[cat.iconName] || <Ticket className="w-5 h-5" />}
              </div>

              <div>
                <p className="text-xs sm:text-sm font-semibold text-white group-hover:text-[#fbcfe8] transition-colors leading-snug">
                  {cat.name}
                </p>
                <span className="text-[11px] text-[#8e7a98] font-mono tabular-nums">
                  {events.filter(event => event.category === cat.id).length} events
                </span>
              </div>
            </button>
          ))}
        </div>
      </section>

      {/* 4. Upcoming Events Section with Filter Bar */}
      <section>
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 mb-6">
          <div>
            <h2 className="text-xl sm:text-2xl font-display font-bold text-white tracking-tight">
              Upcoming Live Events
            </h2>
          </div>

          {/* Category Filter Buttons */}
          <div className="flex items-center gap-1.5 p-1 rounded-xl bg-[#19091e] border border-[#301337] overflow-x-auto max-w-full">
            <button
              onClick={() => setActiveCategoryFilter('all')}
              className={`px-3 py-1.5 text-xs font-medium rounded-lg transition-colors whitespace-nowrap cursor-pointer ${
                activeCategoryFilter === 'all'
                  ? 'bg-[#3e347d] text-white shadow-sm'
                  : 'text-[#a28fa9] hover:text-white'
              }`}
            >
              All Types
            </button>
            <button
              onClick={() => setActiveCategoryFilter('music')}
              className={`px-3 py-1.5 text-xs font-medium rounded-lg transition-colors whitespace-nowrap cursor-pointer ${
                activeCategoryFilter === 'music'
                  ? 'bg-[#3e347d] text-white shadow-sm'
                  : 'text-[#a28fa9] hover:text-white'
              }`}
            >
              Concerts
            </button>
            <button
              onClick={() => setActiveCategoryFilter('cultural')}
              className={`px-3 py-1.5 text-xs font-medium rounded-lg transition-colors whitespace-nowrap cursor-pointer ${
                activeCategoryFilter === 'cultural'
                  ? 'bg-[#3e347d] text-white shadow-sm'
                  : 'text-[#a28fa9] hover:text-white'
              }`}
            >
              Festivals
            </button>
            <button
              onClick={() => setActiveCategoryFilter('theatre')}
              className={`px-3 py-1.5 text-xs font-medium rounded-lg transition-colors whitespace-nowrap cursor-pointer ${
                activeCategoryFilter === 'theatre'
                  ? 'bg-[#3e347d] text-white shadow-sm'
                  : 'text-[#a28fa9] hover:text-white'
              }`}
            >
              Theatre
            </button>
            <button
              onClick={() => setActiveCategoryFilter('sports')}
              className={`px-3 py-1.5 text-xs font-medium rounded-lg transition-colors whitespace-nowrap cursor-pointer ${
                activeCategoryFilter === 'sports'
                  ? 'bg-[#3e347d] text-white shadow-sm'
                  : 'text-[#a28fa9] hover:text-white'
              }`}
            >
              Sports
            </button>
          </div>
        </div>

        {filteredEvents.length > 0 ? (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5">
            {filteredEvents.map((event) => (
              <EventCard
                key={event.id}
                event={event}
                onSelect={onSelectEvent}
                isSaved={savedEventIds.includes(event.id)}
                onToggleSave={onToggleSaveEvent}
              />
            ))}
          </div>
        ) : (
          <div className="p-8 text-center rounded-2xl bg-[#16081b] border border-[#2d1235]">
            <p className="text-sm text-[#9f8ba8]">No events found in this category for {selectedCityQuick === 'all' ? 'Malawi' : selectedCityQuick}.</p>
            <button 
              onClick={() => { setActiveCategoryFilter('all'); setSelectedCityQuick('all'); }}
              className="mt-3 text-xs font-semibold text-[#8b7bff] hover:underline cursor-pointer"
            >
              Reset filters
            </button>
          </div>
        )}
      </section>

    </div>
  );
};
