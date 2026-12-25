import React, { useEffect, useRef, useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { X, FileText, CheckCircle2 } from 'lucide-react';
import LegalMarkdown from './LegalMarkdown';
import './LegalDocumentModal.css';

const LegalDocumentModal = ({
  isOpen,
  onClose,
  docId,
  title,
  onReadComplete,
  readStatus,
  preloadedContent
}) => {
  const contentRef = useRef(null);
  const [hasScrolledToBottom, setHasScrolledToBottom] = useState(false);

  useEffect(() => {
    if (isOpen) {
      setHasScrolledToBottom(readStatus || false);
    }
  }, [isOpen, readStatus]);

  const handleScroll = (e) => {
    const { scrollTop, scrollHeight, clientHeight } = e.target;
    const threshold = 50;
    if (scrollTop + clientHeight >= scrollHeight - threshold) {
      setHasScrolledToBottom(true);
      if (onReadComplete) onReadComplete(docId);
    }
  };

  if (!isOpen) return null;

  // Map docId to preloaded content key
  const contentKey = docId === 'terms-of-service' ? 'tos' :
                     docId === 'privacy-policy' ? 'pp' : 'disclaimer';
  const content = preloadedContent?.[contentKey] || '';

  return (
    <AnimatePresence>
      <motion.div
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        exit={{ opacity: 0 }}
        className="legal-modal-overlay"
        onClick={onClose}
        role="dialog"
        aria-modal="true"
        aria-labelledby="legal-modal-title"
      >
        <motion.div
          initial={{ opacity: 0, y: 20, scale: 0.98 }}
          animate={{ opacity: 1, y: 0, scale: 1 }}
          exit={{ opacity: 0, y: 20, scale: 0.98 }}
          transition={{ duration: 0.2, ease: 'easeOut' }}
          className="legal-modal"
          onClick={(e) => e.stopPropagation()}
        >
          {/* Header */}
          <div className="legal-modal-header">
            <div className="flex items-center gap-3">
              <FileText className="h-5 w-5 text-[#22C55E]" />
              <h2 id="legal-modal-title" className="text-[16px] font-bold text-white">
                {title}
              </h2>
            </div>
            <button
              onClick={onClose}
              className="p-2 rounded-lg text-white/50 hover:text-white hover:bg-white/10 transition-colors"
              aria-label="Close document"
            >
              <X className="h-5 w-5" />
            </button>
          </div>

          {/* Progress indicator */}
          <div className="legal-modal-progress">
            <div className="flex items-center justify-between text-[11px] text-white/50 mb-1.5">
              <span>Document Progress</span>
              <span className={hasScrolledToBottom ? 'text-[#22C55E] font-medium' : 'text-white/40'}>
                {hasScrolledToBottom ? (
                  <>
                    <CheckCircle2 className="inline h-3 w-3 mr-1" /> Read Complete
                  </>
                ) : (
                  'Scroll to bottom to enable checkbox'
                )}
              </span>
            </div>
            <div className="h-1.5 bg-white/10 rounded-full overflow-hidden">
              <motion.div
                className="h-full bg-[#22C55E] rounded-full transition-all duration-300"
                style={{ width: hasScrolledToBottom ? '100%' : '0%' }}
              />
            </div>
          </div>

          {/* Content - instant render from preloaded markdown */}
          <div
            ref={contentRef}
            className="legal-modal-content"
            onScroll={handleScroll}
          >
            {content ? (
              <LegalMarkdown docId={docId} title={title} preloadedContent={content} />
            ) : (
              <LegalMarkdown docId={docId} title={title} />
            )}
          </div>

          {/* Footer with confirmation */}
          <div className="legal-modal-footer">
            <button
              onClick={onClose}
              disabled={!hasScrolledToBottom}
              className={`w-full py-3 rounded-xl font-semibold text-[13px] transition-all ${
                hasScrolledToBottom
                  ? 'bg-[#22C55E] text-black hover:bg-[#4ADE80]'
                  : 'bg-white/10 text-white/40 cursor-not-allowed'
              }`}
            >
              {hasScrolledToBottom ? (
                <>
                  <CheckCircle2 className="inline h-4 w-4 mr-2" />
                  I've read this document
                </>
              ) : (
                'Scroll to bottom to confirm'
              )}
            </button>
          </div>
        </motion.div>
      </motion.div>
    </AnimatePresence>
  );
};

export default LegalDocumentModal;