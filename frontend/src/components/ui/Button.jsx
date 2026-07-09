import { motion } from 'framer-motion';

const variants = {
  primary:
    'bg-accent text-white shadow-card hover:shadow-hover',
  secondary:
    'bg-transparent text-accent-light border border-accent-secondary/30 hover:bg-accent/10',
  ghost:
    'bg-transparent text-secondary hover:bg-white/5',
};

export default function Button({
  children,
  variant = 'primary',
  className = '',
  ...props
}) {
  return (
    <motion.button
      className={`inline-flex items-center justify-center rounded-btn px-[22px] py-[14px] text-[14px] font-semibold tracking-wide cursor-pointer transition-colors duration-200 border-none ${variants[variant]} ${className}`}
      whileHover={{ scale: 1.03 }}
      whileTap={{ scale: 0.97 }}
      {...props}
    >
      {children}
    </motion.button>
  );
}
