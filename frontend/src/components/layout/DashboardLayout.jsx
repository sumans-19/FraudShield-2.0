import Sidebar from './Sidebar';
import TopNav from './TopNav';
import MatrixRain from '../ui/MatrixRain';
import { motion, AnimatePresence } from 'framer-motion';

export default function DashboardLayout({ activeView, setActiveView, activeSection, setActiveSection, user, onSignOut, children }) {
  const transitionKey = `${activeView}-${activeSection}`;

  return (
    <div className="min-h-screen relative p-6 flex items-stretch justify-center overflow-hidden bg-black">
      {/* Background Cyber Animation */}
      <MatrixRain />

      {/* Main App Container simulating a window frame */}
      <motion.div
        initial={{ opacity: 0, scale: 0.98, y: 20 }}
        animate={{ opacity: 1, scale: 1, y: 0 }}
        transition={{ duration: 0.6, ease: [0.16, 1, 0.3, 1] }}
        className="w-full max-w-[1400px] bg-black rounded-[32px] overflow-hidden flex relative z-10 border-[2px] border-white/15"
        style={{
          minHeight: '92vh',
          boxShadow:
            '0 0 40px -10px rgba(16,185,129,0.40), inset 0 0 20px rgba(16,185,129,0.06)',
        }}
      >
        {/* Sidebar */}
        <Sidebar activeView={activeView} setActiveView={setActiveView} activeSection={activeSection} setActiveSection={setActiveSection} user={user} onSignOut={onSignOut} />

        {/* Main content — single full-height column */}
        <main className="flex-1 p-8 pr-10 overflow-hidden relative bg-dashboard flex flex-col">
          <TopNav />
          <div className="flex-1 min-h-0 relative">
            <AnimatePresence mode="wait">
              <motion.div
                key={transitionKey}
                initial={{ opacity: 0, y: 15, filter: 'blur(4px)' }}
                animate={{ opacity: 1, y: 0, filter: 'blur(0px)' }}
                exit={{ opacity: 0, y: -15, filter: 'blur(4px)' }}
                transition={{ duration: 0.3, ease: 'easeOut' }}
                className="absolute inset-0 overflow-y-auto"
              >
                {children}
              </motion.div>
            </AnimatePresence>
          </div>
        </main>
      </motion.div>
    </div>
  );
}
