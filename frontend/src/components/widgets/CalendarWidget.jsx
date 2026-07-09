import { motion } from 'framer-motion';
import Card from '../ui/Card';
import { ChevronDown, Clock } from 'lucide-react';

const events = [
  {
    title: 'Electronics lesson',
    time: '9:45 - 10:30, 21 lesson',
    type: 'green',
    startSlot: 0,
    heightSlots: 1.8,
  },
  {
    title: 'Electronics lesson',
    time: '11:00 - 11:40, 23 lesson',
    type: 'white',
    startSlot: 2,
    heightSlots: 1.8,
  },
  {
    title: 'Robotics lesson',
    time: '12:00 - 12:45, 23 lesson',
    type: 'white',
    startSlot: 4,
    heightSlots: 1.8,
  },
  {
    title: 'C++ lesson',
    time: '13:45 - 14:30, 21 lesson',
    type: 'white',
    startSlot: 7,
    heightSlots: 1.8,
  },
];

const timeLabels = [
  '10:00', '', '11:00', '11:30', '12:00', '12:30', '13:00', '13:30', '14:00', '14:30'
];

const SLOT_HEIGHT = 48;

export default function CalendarWidget() {
  return (
    <Card className="h-full" delay={0.15} hover={false}>
      {/* Header */}
      <div className="flex items-center justify-between mb-2">
        <h3 className="text-[18px] font-bold text-primary">Calendar</h3>
        <button className="flex items-center gap-2 px-4 py-1.5 rounded-full bg-white text-[#2A2E3F] text-[12px] font-bold border-none cursor-pointer font-sans shadow-sm">
          Today <ChevronDown size={14} strokeWidth={2.5} />
        </button>
      </div>
      <p className="text-[13px] text-muted font-medium mb-8">6 events today</p>

      {/* Timeline */}
      <div className="relative flex gap-4" style={{ height: timeLabels.length * SLOT_HEIGHT }}>
        {/* Time labels column */}
        <div className="shrink-0 w-[40px] relative">
          {timeLabels.map((label, i) =>
            label ? (
              <span
                key={i}
                className="absolute text-[11px] text-muted font-medium leading-none"
                style={{ top: i * SLOT_HEIGHT - 6 }}
              >
                {label}
              </span>
            ) : null
          )}
        </div>

        {/* Dashed line */}
        <div
          className="shrink-0 w-0 self-stretch mt-1.5"
          style={{
            borderLeft: '2px dashed rgba(141, 150, 180, 0.3)',
          }}
        />

        {/* Events column */}
        <div className="flex-1 relative">
          {events.map((event, i) => {
            const isGreen = event.type === 'green';
            return (
              <motion.div
                key={i}
                className="absolute left-0 right-0 rounded-[20px] px-5 py-4 cursor-pointer shadow-sm"
                style={{
                  top: event.startSlot * SLOT_HEIGHT,
                  height: event.heightSlots * SLOT_HEIGHT,
                  backgroundColor: isGreen ? '#059669' : '#FFFFFF',
                  boxShadow: isGreen ? '0 4px 15px rgba(5, 150, 105, 0.4)' : 'none',
                }}
                initial={{ opacity: 0, x: 16 }}
                animate={{ opacity: 1, x: 0 }}
                transition={{ delay: 0.25 + i * 0.1, ease: 'easeOut' }}
                whileHover={{ scale: 1.02, transition: { duration: 0.2 } }}
              >
                <div className="flex items-start gap-3">
                  <div className={`mt-1 w-7 h-7 rounded-full flex items-center justify-center shrink-0 ${isGreen ? 'bg-white/20' : 'bg-[#F1F5F9]'}`}>
                     <div className={`w-3 h-3 rounded-full ${isGreen ? 'bg-white' : 'bg-[#E2E8F0]'}`} />
                  </div>
                  <div>
                    <p className={`text-[15px] font-bold leading-tight mb-2 ${isGreen ? 'text-white' : 'text-[#1E293B]'}`}>
                      {event.title}
                    </p>
                    <div className={`flex items-center gap-1.5 ${isGreen ? 'text-white/90' : 'text-[#64748B]'}`}>
                      <Clock size={12} strokeWidth={2.5} />
                      <span className="text-[11px] font-medium">{event.time}</span>
                    </div>
                  </div>
                </div>
              </motion.div>
            );
          })}
        </div>
      </div>
    </Card>
  );
}
