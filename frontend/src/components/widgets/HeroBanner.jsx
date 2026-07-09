import { motion } from 'framer-motion';

export default function HeroBanner() {
  return (
    <motion.div
      className="rounded-[24px] overflow-hidden relative"
      style={{
        background: 'linear-gradient(90deg, #064E3B 0%, #059669 100%)',
        minHeight: '210px',
        boxShadow: '0 10px 25px -5px rgba(5, 150, 105, 0.3)'
      }}
      initial={{ opacity: 0, y: 16 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.5, ease: 'easeOut' }}
    >
      <div className="flex items-center justify-between h-full">
        {/* Left text content */}
        <div className="py-10 pl-10 pr-6 flex-1 max-w-[420px]">
          <motion.h2
            className="text-[32px] font-bold text-white leading-tight tracking-tight mb-3"
            style={{ textShadow: '0 2px 10px rgba(255,255,255,0.3)' }}
            initial={{ opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: 0.15 }}
          >
            Hello Grace!
          </motion.h2>
          <motion.p
            className="text-[15px] text-white/90 leading-relaxed mb-4 font-medium"
            initial={{ opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: 0.25 }}
          >
            You have 3 new tasks&amp; It is a lot of work for today! So let &apos;s srart
            <br />
            <a
              href="#"
              className="text-white underline underline-offset-4 hover:text-white/80 transition-colors inline-block mt-2"
            >
              review it!
            </a>
          </motion.p>
        </div>

        {/* Right illustration */}
        <motion.div
          className="relative h-full flex items-end pr-8"
          initial={{ opacity: 0, x: 20 }}
          animate={{ opacity: 1, x: 0 }}
          transition={{ delay: 0.2, duration: 0.5 }}
        >
          <img
            src="/images/hero-character.png"
            alt="Student at desk"
            className="h-[200px] w-auto object-contain object-bottom"
            style={{ marginBottom: '-8px' }}
          />
        </motion.div>
      </div>
    </motion.div>
  );
}
