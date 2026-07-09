import { motion } from 'framer-motion';

export default function Card({ children, className = '', hover = true, delay = 0, ...props }) {
  return (
    <motion.div
      className={`bg-card rounded-card p-6 ${className}`}
      initial={{ opacity: 0, y: 20, scale: 0.98 }}
      animate={{ opacity: 1, y: 0, scale: 1 }}
      transition={{ duration: 0.4, delay, ease: [0.25, 0.46, 0.45, 0.94] }}
      whileHover={
        hover
          ? {
              y: -4,
              scale: 1.01,
              boxShadow: '0 16px 45px rgba(0,0,0,0.20)',
              transition: { duration: 0.25 },
            }
          : undefined
      }
      style={{ boxShadow: '0 8px 30px rgba(0,0,0,0.12)' }}
      {...props}
    >
      {children}
    </motion.div>
  );
}
