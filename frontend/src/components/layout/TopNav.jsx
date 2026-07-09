import { motion } from 'framer-motion';
import { Search } from 'lucide-react';

export default function TopNav() {
  return (
    <motion.header
      className="flex items-center justify-end mb-6 gap-4"
      initial={{ opacity: 0, y: -10 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.4, ease: 'easeOut' }}
    >
      {/* Search — only thing left in the TopNav */}
      <div className="relative w-[320px]">
        <input
          type="text"
          placeholder="Search nodes, accounts, devices…"
          className="w-full bg-black text-white text-[14px] font-sans placeholder:text-dim rounded-full px-5 py-3 outline-none focus:ring-1 focus:ring-accent/60 transition-all duration-300 border border-white/10"
        />
        <Search
          size={17}
          className="absolute right-5 top-1/2 -translate-y-1/2 text-muted"
          strokeWidth={2}
        />
      </div>
    </motion.header>
  );
}
