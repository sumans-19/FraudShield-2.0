import { motion } from 'framer-motion';
import Card from '../ui/Card';
import { ChevronDown } from 'lucide-react';

const subjects = [
  { name: 'Algorithms\nstructures', value: 92 },
  { name: 'Object\nprogram.', value: 83 },
  { name: 'Database\nprogram.', value: 78 },
  { name: 'Web\ndevelop.', value: 97 },
  { name: 'Mobile\napplication', value: 96 },
  { name: 'Machine\nlearning', value: 89 },
];

function CircularProgress({ value, size = 80, strokeWidth = 6, delay = 0 }) {
  const radius = (size - strokeWidth * 2) / 2;
  const circumference = 2 * Math.PI * radius;
  const offset = circumference - (value / 100) * circumference;

  return (
    <div className="relative" style={{ width: size, height: size }}>
      <svg className="w-full h-full -rotate-90" viewBox={`0 0 ${size} ${size}`}>
        {/* Background ring */}
        <circle
          cx={size / 2}
          cy={size / 2}
          r={radius}
          fill="none"
          stroke="#064E3B"
          strokeWidth={strokeWidth}
        />
        {/* Progress ring */}
        <motion.circle
          cx={size / 2}
          cy={size / 2}
          r={radius}
          fill="none"
          stroke="#059669"
          strokeWidth={strokeWidth}
          strokeLinecap="round"
          strokeDasharray={circumference}
          initial={{ strokeDashoffset: circumference }}
          animate={{ strokeDashoffset: offset }}
          transition={{ duration: 1.2, ease: 'easeOut', delay: delay + 0.3 }}
          style={{ filter: 'drop-shadow(0 0 6px rgba(5, 150, 105, 0.6))' }}
        />
      </svg>
      <div className="absolute inset-0 flex items-center justify-center">
        <span className="text-[17px] font-bold text-primary" style={{ textShadow: '0 0 10px rgba(5, 150, 105, 0.4)' }}>{value}%</span>
      </div>
    </div>
  );
}

export default function MyVisitCard() {
  return (
    <Card delay={0.25} hover={false} className="h-full flex flex-col">
      {/* Header */}
      <div className="flex items-center justify-between mb-8">
        <h3 className="text-[18px] font-bold text-primary">My visit</h3>
        <button className="flex items-center gap-2 px-4 py-2 rounded-full bg-white/5 text-[13px] text-primary font-semibold border-none cursor-pointer hover:bg-white/10 transition-colors font-sans">
          December <ChevronDown size={14} />
        </button>
      </div>

      {/* Circular progress grid */}
      <div className="flex-1 grid grid-cols-2 gap-y-8 gap-x-4 place-items-center mt-4">
        {subjects.map((subject, i) => (
          <motion.div
            key={subject.name}
            className="flex flex-col items-center gap-3"
            initial={{ opacity: 0, scale: 0.9 }}
            animate={{ opacity: 1, scale: 1 }}
            transition={{ delay: 0.3 + i * 0.08 }}
          >
            <CircularProgress value={subject.value} delay={i * 0.1} />
            <p className="text-[12px] text-muted font-medium text-center leading-tight whitespace-pre-line">
              {subject.name}
            </p>
          </motion.div>
        ))}
      </div>
    </Card>
  );
}
