import { motion } from 'framer-motion';
import Card from '../ui/Card';
import Avatar from '../ui/Avatar';
import { Mail, Phone } from 'lucide-react';

const teachers = [
  {
    name: 'Mary Johnson',
    role: '(mentor)',
    subject: 'Science',
  },
  {
    name: 'James Brown',
    role: '',
    subject: 'Foreign language (Chinese)',
  },
];

export default function LinkedTeachers() {
  return (
    <Card delay={0.35} hover={false}>
      {/* Header */}
      <div className="flex items-center justify-between mb-6">
        <h3 className="text-[18px] font-bold text-primary">Linked Teachers</h3>
        <span className="text-[13px] text-white underline underline-offset-4 cursor-pointer hover:text-white/80 transition-colors">
          See all
        </span>
      </div>

      {/* Teacher list */}
      <div className="flex flex-col gap-5">
        {teachers.map((teacher, i) => (
          <motion.div
            key={teacher.name}
            className="flex items-center gap-4 py-3 px-4 rounded-[20px] bg-[#111811] hover:bg-[#1A221A] transition-colors cursor-pointer"
            initial={{ opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: 0.45 + i * 0.1 }}
          >
            {/* Avatar */}
            <Avatar name={teacher.name} size={48} />

            {/* Info */}
            <div className="flex-1 min-w-0">
              <p className="text-[15px] font-bold text-primary leading-tight">
                {teacher.name}{' '}
                {teacher.role && (
                  <span className="font-medium opacity-90">{teacher.role}</span>
                )}
              </p>
              <p className="text-[13px] text-muted font-medium mt-1">{teacher.subject}</p>
            </div>

            {/* Actions */}
            <div className="flex items-center gap-2 shrink-0">
              <motion.button
                className="w-9 h-9 rounded-full flex items-center justify-center text-white bg-white/10 hover:bg-white/20 transition-colors border-none cursor-pointer"
                whileHover={{ scale: 1.05 }}
              >
                <Mail size={16} strokeWidth={2.5} />
              </motion.button>
              <motion.button
                className="w-9 h-9 rounded-full flex items-center justify-center text-white bg-white/10 hover:bg-white/20 transition-colors border-none cursor-pointer"
                whileHover={{ scale: 1.05 }}
              >
                <Phone size={16} strokeWidth={2.5} />
              </motion.button>
            </div>
          </motion.div>
        ))}
      </div>
    </Card>
  );
}
