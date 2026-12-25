import React from 'react';
import { Link, useLocation } from 'react-router-dom';
import { ArrowRight, Leaf, ShieldCheck, Activity, Globe2 } from 'lucide-react';
import logoImage from '../assets/ethertrack-logo.png';
import globeImage from '../assets/ethertrack-globe.png';
import './LegalPageLayout.css';

const FEATURES = [
  { icon: ShieldCheck, title: "Enterprise Grade", subtitle: "Security & Compliance" },
  { icon: Activity,    title: "Real-time Analytics", subtitle: "Actionable Insights" },
  { icon: Globe2,      title: "Global Marketplace", subtitle: "Trusted & Transparent" },
];

const LegalPageLayout = ({ children, title }) => {
  const location = useLocation();
  const isLegalRoute = location.pathname.startsWith('/legal');

  return (
    <div className="legal-layout">
      <style>{`
        .legal-layout { height: 100vh; height: 100dvh; }
        .no-scrollbar { scrollbar-width: thin; scrollbar-color: #22c55e33 transparent; -ms-overflow-style: none; }
        .no-scrollbar::-webkit-scrollbar { width: 6px; }
        .no-scrollbar::-webkit-scrollbar-track { background: transparent; }
        .no-scrollbar::-webkit-scrollbar-thumb { background: #22c55e44; border-radius: 3px; }
        .no-scrollbar::-webkit-scrollbar-thumb:hover { background: #22c55e66; }
        @keyframes float-particle {
          0%, 100% { transform: translateY(0) translateX(0); opacity: 0.2; }
          50% { transform: translateY(-14px) translateX(6px); opacity: 0.8; }
        }
        @media (prefers-reduced-motion: reduce) {
          *, *::before, *::after { animation-duration: 0.01ms !important; animation-iteration-count: 1 !important; }
        }
      `}</style>

      <div className="pointer-events-none absolute inset-x-0 top-0 h-[500px] bg-[radial-gradient(ellipse_at_50%_-10%,rgba(34,197,94,0.08),transparent_60%)]" />

      <div className="relative mx-auto flex w-full max-w-[1600px] h-full min-h-0 flex-col items-stretch px-6 lg:flex-row lg:items-stretch lg:px-10 lg:py-4">

        {/* LEFT PANEL - Brand/Marketing (fixed, no scroll) */}
        <div className="relative flex min-h-0 w-full flex-col lg:w-[55%] lg:h-full lg:py-3 lg:pr-14 shrink-0">
          <div className="flex-1 flex flex-col">
            {/* Logo */}
            <div className="mb-4 flex items-center gap-2.5 flex-shrink-0">
              <img src={logoImage} alt="EtherTrack Technologies" className="h-8 w-8 shrink-0 object-contain sm:h-9 sm:w-9" />
              <div className="leading-none">
                <div className="text-[17px] font-extrabold tracking-tight sm:text-[19px]">
                  <span className="text-white">ETHER</span>
                  <span className="text-[#22C55E]">TRACK</span>
                </div>
                <div className="mt-1 text-[10px] text-white/55">Track. Tokenize. Trade.</div>
              </div>
            </div>

            {/* Hero - Context-aware */}
            <div className="mb-6 flex-shrink-0">
              <h1 className="text-[22px] font-bold leading-[1.15] tracking-tight sm:text-[26px] lg:text-[29px] xl:text-[32px]">
                <span className="text-white">Legal & Compliance</span>
              </h1>
              <p className="mt-3 max-w-[420px] text-[12px] leading-relaxed text-white/55">
                {isLegalRoute ? 'Our policies, terms, and disclosures — transparent by design.' : 'EtherTrack\'s legal framework for carbon infrastructure.'}
              </p>
            </div>

            {/* Feature row */}
            <div className="grid grid-cols-3 gap-3 flex-shrink-0">
              {FEATURES.map(({ icon: Icon, title, subtitle }) => (
                <div key={title} className="flex flex-col gap-1">
                  <Icon className="h-4 w-4 text-[#22C55E]" strokeWidth={1.75} />
                  <div className="text-[11.5px] font-semibold text-white/90">{title}</div>
                  <div className="text-[10px] text-white/55">{subtitle}</div>
                </div>
              ))}
            </div>

            {/* Globe visual at bottom */}
            <div className="relative mt-auto min-h-[180px] flex-1 w-full flex flex-col justify-end flex-shrink-0">
              <div className="absolute inset-0 overflow-hidden">
                <div className="absolute left-1/2 top-0 h-[160%] w-[160%] -translate-x-1/2 rounded-full bg-[radial-gradient(circle_at_50%_15%,rgba(34,197,94,0.16),transparent_55%)]" />
                <img
                  src={globeImage}
                  alt=""
                  className="absolute inset-0 h-full w-full object-cover"
                  style={{ objectPosition: "50% 70%", transform: "scaleX(1.18)", transformOrigin: "center" }}
                />
                <div className="absolute inset-0" style={{ background: "radial-gradient(ellipse 75% 70% at 50% 45%, transparent 45%, #050807 92%)" }} />
                <div className="absolute inset-x-0 top-0 h-[32%] bg-gradient-to-b from-[#050807] via-[#050807]/70 to-transparent" />
                <div className="absolute inset-x-0 bottom-0 h-[18%] bg-gradient-to-t from-[#050807] to-transparent" />
                <div className="absolute inset-y-0 left-0 w-[16%] bg-gradient-to-r from-[#050807] to-transparent" />
                <div className="absolute inset-y-0 right-0 w-[16%] bg-gradient-to-l from-[#050807] to-transparent" />
                {Array.from({ length: 14 }).map((_, i) => (
                  <span key={`p-${i}`} className="absolute h-[2px] w-[2px] rounded-full bg-[#22C55E]/70" style={{ left: `${(i * 53) % 100}%`, top: `${(i * 37) % 90}%`, animation: `float-particle ${6 + (i % 5)}s ease-in-out ${i * 0.3}s infinite` }} />
                ))}
              </div>
              <div className="relative flex items-center gap-2 text-[11px] text-white/50">
                <Leaf className="h-3 w-3 text-[#22C55E]/80" />
                Building a sustainable future, <span className="text-[#22C55E]">together.</span>
              </div>
            </div>
          </div>
        </div>

        {/* RIGHT PANEL - Content Card (fixed height, internal scroll) */}
        <div className="flex w-full min-h-0 items-stretch justify-center py-3 lg:w-[45%] lg:py-2 shrink-0">
          <div className="legal-card relative w-full max-w-[720px] h-full flex flex-col rounded-3xl border border-white/[0.08] bg-[#0F1313]/90 shadow-[0_30px_80px_rgba(0,0,0,0.45)] backdrop-blur-sm">
            {/* Fixed Header Area */}
            <div className="flex-shrink-0 p-5 sm:p-6 lg:p-8 border-b border-white/[0.06]">
              <div className="flex items-start justify-between gap-4 mb-4">
                <div className="flex-1">
                  <div className="inline-flex items-center gap-1.5 rounded-full border border-[#22C55E]/25 bg-[#22C55E]/10 px-2.5 py-1 text-[10px] font-medium text-[#4ADE80]">
                    <ShieldCheck className="h-3 w-3" />
                    Policy Document
                  </div>
                </div>
                <Link to="/" className="inline-flex items-center gap-1.5 text-[12px] font-medium text-white/60 hover:text-[#22C55E] transition-colors shrink-0">
                  <ArrowRight className="h-3 w-3 -rotate-180" />
                  Back to App
                </Link>
              </div>
              <h2 className="text-[18px] font-bold tracking-tight text-white sm:text-[20px] lg:text-[22px]">
                {title}
              </h2>
            </div>

            {/* Scrollable Content Area */}
            <div className="legal-content-scroll flex-1 min-h-0 overflow-y-auto overflow-x-hidden no-scrollbar p-5 sm:p-6 lg:p-8 pb-10">
              <div className="legal-content-wrapper">
                {children}
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Footer */}
      <div className="relative mx-auto w-full max-w-[1600px] shrink-0 border-t border-white/10 px-6 py-2.5 text-center text-[11px] text-white/50 lg:px-10">
        © 2026 EtherTrack Technologies Private Limited. All rights reserved.
      </div>
    </div>
  );
};

export default LegalPageLayout;