import React from 'react';
import {
  FileText,
  Calendar,
  AlertTriangle,
  Building2,
  Phone,
  Link,
  ShieldCheck,
} from 'lucide-react';

export default function ReportPreview({ report }) {
  if (!report) return null;

  const { report_id, generated_at, incident, financial, evidence } = report;

  const formatDate = (iso) => {
    try {
      return new Date(iso).toLocaleString('en-IN');
    } catch {
      return iso;
    }
  };

  return (
    <div className="bg-[#0A0A0A] text-white p-6 rounded-2xl border border-white/10 space-y-6 max-h-[500px] overflow-y-auto font-mono text-[13px]">
      {/* Header */}
      <div className="border-b border-white/15 pb-4 flex justify-between items-start">
        <div>
          <h2 className="text-[16px] font-bold text-accent-light flex items-center gap-2">
            <FileText size={18} className="text-accent-light" />
            NCRP INCIDENT REPORT PREVIEW
          </h2>
          <p className="text-[11px] text-muted mt-1">Reference ID: {report_id}</p>
        </div>
        <div className="text-right">
          <p className="text-[11px] text-muted">Generated At</p>
          <p className="text-[12px] text-primary">{formatDate(generated_at)}</p>
        </div>
      </div>

      {/* Grid details */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
        {/* Incident Info */}
        <div className="space-y-3">
          <h3 className="text-accent-light font-bold border-b border-white/5 pb-1 flex items-center gap-1.5 uppercase text-[11px] tracking-wider">
            <Calendar size={13} />
            1. Incident Details
          </h3>
          <div className="space-y-2 text-muted">
            <div className="flex justify-between">
              <span>Mode of Contact:</span>
              <span className="text-white font-semibold">{incident?.mode_of_contact}</span>
            </div>
            <div className="flex justify-between">
              <span>Claimed Agency:</span>
              <span className="text-white font-semibold">{incident?.impersonated_agency}</span>
            </div>
            <div>
              <span>Scammer Numbers:</span>
              <div className="text-white font-mono mt-1 text-right">
                {incident?.scammer_numbers?.length > 0 ? (
                  incident.scammer_numbers.map((num, i) => (
                    <div key={i} className="flex items-center gap-1 justify-end">
                      <Phone size={12} className="text-accent-light" />
                      {num}
                    </div>
                  ))
                ) : (
                  <span className="text-muted">None Extracted</span>
                )}
              </div>
            </div>
          </div>
        </div>

        {/* Financial Info */}
        <div className="space-y-3">
          <h3 className="text-accent-light font-bold border-b border-white/5 pb-1 flex items-center gap-1.5 uppercase text-[11px] tracking-wider">
            <Building2 size={13} />
            2. Financial Infrastructure
          </h3>
          <div className="space-y-2 text-muted">
            <div className="flex justify-between">
              <span>Payment Mode:</span>
              <span className="text-white font-semibold">{financial?.payment_mode}</span>
            </div>
            <div className="flex justify-between">
              <span>Amount Demanded:</span>
              <span className="text-white font-semibold">
                ₹{financial?.amount_demanded_inr?.toLocaleString('en-IN') || '0.00'}
              </span>
            </div>
            <div className="flex justify-between">
              <span>Amount Lost/Paid:</span>
              <span className="text-white font-semibold">
                ₹{financial?.amount_paid_inr?.toLocaleString('en-IN') || '0.00'}
              </span>
            </div>
            {financial?.upi_ids?.length > 0 && (
              <div>
                <span>UPI ID(s):</span>
                <div className="text-white font-mono mt-1 text-right">
                  {financial.upi_ids.map((id, i) => (
                    <div key={i} className="flex items-center gap-1 justify-end">
                      <Link size={12} className="text-accent-light" />
                      {id}
                    </div>
                  ))}
                </div>
              </div>
            )}
            {financial?.bank_accounts?.length > 0 && (
              <div>
                <span>Bank Accounts:</span>
                <div className="text-white font-mono mt-1 text-right">
                  {financial.bank_accounts.map((acc, i) => (
                    <div key={i} className="flex items-center gap-1 justify-end">
                      <Building2 size={12} className="text-accent-light" />
                      {acc}
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Red Flags & Evidence */}
      <div className="space-y-3">
        <h3 className="text-accent-light font-bold border-b border-white/5 pb-1 flex items-center gap-1.5 uppercase text-[11px] tracking-wider">
          <AlertTriangle size={13} />
          3. Evidence & Red Flags
        </h3>
        <ul className="space-y-1.5">
          {evidence?.red_flags?.length > 0 ? (
            evidence.red_flags.map((flag, idx) => (
              <li key={idx} className="flex items-start gap-2 text-muted">
                <span className="text-accent-light shrink-0">⚠️</span>
                <span>{flag}</span>
              </li>
            ))
          ) : (
            <li className="text-muted">No specific red flags identified</li>
          )}
        </ul>
      </div>

      {/* Narrative */}
      <div className="space-y-3">
        <h3 className="text-accent-light font-bold border-b border-white/5 pb-1 flex items-center gap-1.5 uppercase text-[11px] tracking-wider">
          <ShieldCheck size={13} />
          4. Narrative Evidence Summary
        </h3>
        <p className="text-muted leading-relaxed whitespace-pre-line p-3 rounded-xl border border-white/5 bg-white/5">
          {evidence?.narrative || 'No summary narrative generated.'}
        </p>
      </div>
    </div>
  );
}
