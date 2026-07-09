import { motion } from 'framer-motion';
import Card from '../ui/Card';
import { Clock, MoreVertical } from 'lucide-react';

const events = [
  {
    title: 'The main event in your life "Robot Fest" will coming soon in...',
    date: '14 December 2023',
    time: '12:00 pm',
    image: '/images/robot-fest.png',
  },
  {
    title: 'Webinar of new tools in Minecraft',
    date: '21 December 2023',
    time: '11:00 pm',
    image: '/images/minecraft.png',
  },
];

export default function UpcomingEvents() {
  return (
    <Card delay={0.4} hover={false} className="h-full">
      {/* Header */}
      <div className="flex items-center justify-between mb-6">
        <h3 className="text-[18px] font-bold text-primary">Upcoming events</h3>
        <span className="text-[13px] text-white underline underline-offset-4 cursor-pointer hover:text-white/80 transition-colors">
          See all
        </span>
      </div>

      {/* Events */}
      <div className="flex flex-col gap-4">
        {events.map((event, i) => (
          <motion.div
            key={i}
            className="flex gap-4 py-3 px-4 rounded-[20px] bg-[#111811] hover:bg-[#1A221A] transition-colors cursor-pointer"
            initial={{ opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: 0.5 + i * 0.1 }}
          >
            {/* Thumbnail */}
            <div className="w-[64px] h-[64px] rounded-2xl overflow-hidden shrink-0">
              <img
                src={event.image}
                alt={event.title}
                className="w-full h-full object-cover"
              />
            </div>

            {/* Info */}
            <div className="flex-1 min-w-0 flex flex-col justify-center">
              <p className="text-[14px] font-bold text-primary leading-snug line-clamp-2 mb-2 pr-2">
                {event.title}
              </p>
              <div className="flex items-center gap-4 text-muted font-medium">
                <div className="flex items-center gap-1.5">
                  <Clock size={12} strokeWidth={2.5} />
                  <span className="text-[11px]">{event.date}</span>
                </div>
                <span className="text-[11px]">{event.time}</span>
              </div>
            </div>

            {/* Menu */}
            <button className="self-center p-2 rounded-full text-white hover:bg-white/10 transition-colors bg-transparent border-none cursor-pointer shrink-0">
              <MoreVertical size={18} strokeWidth={2.5} />
            </button>
          </motion.div>
        ))}
      </div>
    </Card>
  );
}
