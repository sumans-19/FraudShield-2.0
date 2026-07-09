const colorMap = {
  success: 'bg-success/15 text-success',
  warning: 'bg-warning/15 text-warning',
  error: 'bg-error/15 text-error',
  info: 'bg-accent/15 text-accent-light',
  default: 'bg-white/5 text-secondary',
};

export default function Badge({ children, color = 'default', className = '' }) {
  return (
    <span
      className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-[11px] font-semibold tracking-wide ${colorMap[color] || colorMap.default} ${className}`}
    >
      {children}
    </span>
  );
}
