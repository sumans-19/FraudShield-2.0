import { motion } from 'framer-motion';
import Card from '../ui/Card';
import { ChevronDown } from 'lucide-react';
import {
  BarChart,
  Bar,
  XAxis,
  ResponsiveContainer,
  Cell,
  LabelList,
} from 'recharts';

const data = [
  { name: 'Algorithms\nstructures', value: 85.3 },
  { name: 'Object\nprogram.', value: 84.7 },
  { name: 'Database\nprogram.', value: 94.2 },
  { name: 'Web\ndevelop.', value: 45.6 },
  { name: 'Mobile\napplicat.', value: 43.5 },
  { name: 'Machine\nlearning', value: 74.4 },
];

function MultiLineTick({ x, y, payload }) {
  const lines = payload.value.split('\n');
  return (
    <text x={x} y={y + 12} textAnchor="middle" fill="#8D96B4" fontSize={11} fontFamily="Manrope" fontWeight={500}>
      {lines.map((line, i) => (
        <tspan key={i} x={x} dy={i === 0 ? 0 : 14}>
          {line}
        </tspan>
      ))}
    </text>
  );
}

export default function PerformanceCard() {
  return (
    <Card delay={0.2} hover={false} className="h-full">
      {/* Header */}
      <div className="flex items-center justify-between mb-8">
        <h3 className="text-[18px] font-bold text-primary">Performance</h3>
        <button className="flex items-center gap-2 px-4 py-2 rounded-full bg-white/5 text-[13px] text-primary font-semibold border-none cursor-pointer hover:bg-white/10 transition-colors font-sans">
          December <ChevronDown size={14} />
        </button>
      </div>

      {/* Best lessons section */}
      <div className="mb-6">
        <p className="text-[13px] text-white font-bold mb-3">The best lessons:</p>
        <div className="flex items-end gap-5">
          <motion.span
            className="text-[44px] font-bold text-primary leading-none"
            style={{ textShadow: '0 0 15px rgba(5, 150, 105, 0.5)' }}
            initial={{ opacity: 0, scale: 0.9 }}
            animate={{ opacity: 1, scale: 1 }}
            transition={{ delay: 0.3, duration: 0.4 }}
          >
            95.4
          </motion.span>
          <div className="pb-1">
            <p className="text-[11px] text-muted font-medium leading-tight">Introduction</p>
            <p className="text-[11px] text-muted font-medium leading-tight">to programming</p>
          </div>
          <button className="ml-auto px-5 py-2 rounded-full border border-divider text-[13px] text-primary font-semibold bg-transparent cursor-pointer hover:bg-white/5 transition-colors font-sans mb-1">
            All lessons
          </button>
        </div>
      </div>

      {/* Bar chart */}
      <div className="h-[190px] mt-8">
        <ResponsiveContainer width="100%" height="100%">
          <BarChart data={data} barSize={24} barGap={4} margin={{ bottom: 20 }}>
            <XAxis
              dataKey="name"
              axisLine={false}
              tickLine={false}
              tick={<MultiLineTick />}
              interval={0}
            />
            <Bar dataKey="value" radius={[6, 6, 0, 0]} animationDuration={1000} animationBegin={400}>
              {data.map((_, index) => (
                <Cell
                  key={index}
                  fill="#059669"
                />
              ))}
              <LabelList
                dataKey="value"
                position="top"
                style={{
                  fill: '#8D96B4',
                  fontSize: 11,
                  fontFamily: 'Manrope',
                  fontWeight: 600,
                }}
                offset={10}
              />
            </Bar>
          </BarChart>
        </ResponsiveContainer>
      </div>
    </Card>
  );
}
