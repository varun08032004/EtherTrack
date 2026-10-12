-- ─────────────────────────────────────────────────────────────────────────────
-- Migration 056: Knowledge Base Table for AI-powered KB Suggestions
-- ─────────────────────────────────────────────────────────────────────────────

CREATE TABLE IF NOT EXISTS knowledge_base (
  id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  module_id       VARCHAR(100) NOT NULL,
  module_label    VARCHAR(200) NOT NULL,
  module_icon     VARCHAR(10) NOT NULL,
  question        TEXT NOT NULL,
  answer          TEXT NOT NULL,
  steps           TEXT[],
  keywords        TEXT[],
  follow_ups      TEXT[],
  tags            TEXT[],
  escalate        BOOLEAN DEFAULT FALSE,
  created_at      TIMESTAMP DEFAULT NOW(),
  updated_at      TIMESTAMP DEFAULT NOW()
);

CREATE INDEX idx_kb_module ON knowledge_base(module_id);
CREATE INDEX idx_kb_question ON knowledge_base USING gin(to_tsvector('english', question));
CREATE INDEX idx_kb_keywords ON knowledge_base USING gin(keywords);
CREATE INDEX idx_kb_tags ON knowledge_base USING gin(tags);

-- Trigger for updated_at
CREATE TRIGGER trg_knowledge_base_updated_at
  BEFORE UPDATE ON knowledge_base
  FOR EACH ROW EXECUTE FUNCTION update_updated_at();

-- Insert initial knowledge base from frontend
INSERT INTO knowledge_base (module_id, module_label, module_icon, question, answer, steps, keywords, follow_ups, tags, escalate) VALUES
('getting-started', 'Getting Started', '🚀', 'What is EtherTrack?', 
 'EtherTrack is a blockchain-powered platform for carbon credit trading and emissions tracking. Organizations use it to log GHG emissions, buy/sell/retire carbon credits, achieve regulatory compliance, and generate on-chain verified certificates.',
 ARRAY['Go to the EtherTrack homepage and click ''Sign Up''', 'Choose your method — Email/Password, Google, or Facebook', 'Complete KYC verification (required for trading features)', 'Join or create your organization', 'Select a plan — you can start with the Free tier']::text[],
 ARRAY['what is', 'ethertrack', 'about', 'platform', 'overview', 'intro', 'explain'],
 ARRAY['how do i get started', 'how do i sign up', 'what plans does ethertrack offer'],
 ARRAY[]::text[], false),

('getting-started', 'Getting Started', '🚀', 'How do I sign up?',
 'Signing up takes less than 2 minutes! Here''s how:',
 ARRAY['Go to the EtherTrack homepage and click ''Sign Up'' (or GET STARTED in the top-right header)', 'Choose your method — Email/Password, Google, or Facebook', 'If using Email: enter your full name, email, and a password of 8+ characters (needs uppercase, number, special character)', 'Click ''Create Account'' — a 6-digit OTP is emailed to you (expires in 10 minutes)', 'Enter the OTP and click ''Verify & Sign In'' — you are taken to the Dashboard automatically', 'If using Google/Facebook: click the social button, complete the popup, and you''re in immediately', 'Complete KYC verification (required for trading features)', 'Join or create your organization', 'Select a plan — you can start with the Free tier']::text[],
 ARRAY['sign up', 'signup', 'register', 'create account', 'new user', 'get started', 'join'],
 ARRAY['i didn''t receive my verification otp / email', 'what is kyc and why do i need it', 'how do i join an existing organization'],
 ARRAY['account'], false),

('kyc', 'KYC Verification', '🪪', 'What is KYC and why do I need it?',
 'KYC (Know Your Customer) is a one-time identity verification required to trade carbon credits, access your wallet, and use advanced features. It keeps the platform secure and compliant with DPDP Act 2023, IT Act 2000, and UIDAI guidelines.',
 ARRAY[]::text[],
 ARRAY['kyc', 'what is kyc', 'why kyc', 'identity', 'verification', 'why verify', 'kyc needed'],
 ARRAY['how do i complete kyc', 'what documents are accepted for kyc', 'how long does kyc approval take'],
 ARRAY['kyc'], false),

('kyc', 'KYC Verification', '🪪', 'How do I complete KYC?',
 'KYC has 4 steps and takes under 5 minutes. Here''s the full process:',
 ARRAY['Step 1 — Identity Details: Go to KYC section (or click VERIFY NOW on dashboard). Enter your full legal name, select ID type, and enter your ID number. Your actual ID number is never stored — only a cryptographic hash.', 'Step 2 — Upload Document: Upload a clear photo of your government ID (JPG, PNG, or PDF, max 5MB). A preview appears after upload. Document is stored securely on IPFS.', 'Step 3 — Verify Phone: Enter your 10-digit Indian mobile number. Click ''Send OTP'', enter the 6-digit SMS code within 60 seconds, and click ''Verify OTP''.', 'Step 4 — Review & Submit: Review all your details. Aadhaar is masked to last 4 digits. Click ''Submit For Review''.', 'After submission: you''ll see an ''Under Review'' screen. Wait 1–2 business days for approval — you''ll get an email notification.']::text[],
 ARRAY['complete kyc', 'submit kyc', 'kyc form', 'how to kyc', 'kyc process', 'kyc steps', 'do kyc', 'kyc verification steps'],
 ARRAY['what documents are accepted for kyc', 'how long does kyc approval take', 'my kyc was rejected. what do i do'],
 ARRAY['kyc'], false),

('wallet', 'Wallet & Blockchain', '👛', 'How do I connect my wallet?',
 'Here''s how to connect your Web3 wallet to EtherTrack:',
 ARRAY['Make sure MetaMask is installed in your browser', 'Click the MetaMask pill in the header (top right), or go to Settings → Wallet Bind', 'Click ''Connect Wallet'' — MetaMask pops up', 'Approve the connection request in MetaMask', 'EtherTrack signs a challenge message to link your wallet — this is a free off-chain signature, no ETH is spent', 'Your wallet address is now linked. The header pill shows your address.']::text[],
 ARRAY['connect wallet', 'wallet connect', 'metamask', 'web3', 'bind wallet', 'link wallet', 'setup wallet', 'add wallet'],
 ARRAY['metamask is showing the wrong network', 'i see a wallet mismatch warning', 'my metamask shows ''not linked''. what does that mean'],
 ARRAY['wallet'], false),

('carbon-credits', 'Carbon Credits', '🌿', 'How do I buy carbon credits?',
 'Buying carbon credits is fully on-chain. Here''s how:',
 ARRAY['Make sure your KYC is approved and wallet is connected', 'Go to ''Market'' from the header', 'Browse listings — filter by project type, vintage year, price, registry standard', 'Select a listing and enter the quantity', 'Choose payment: INR Wallet (instant, no MetaMask needed) or MetaMask (ETH, on-chain)', 'Review: subtotal + vintage adjustment + platform fee (0.5%) = total', 'Click ''Buy'' and confirm — INR: instant; ETH: confirm in MetaMask', 'Credits appear in your Portfolio (Bought tab) once confirmed']::text[],
 ARRAY['buy credits', 'purchase credits', 'buy carbon', 'marketplace', 'get credits', 'acquire credits', 'how to buy'],
 ARRAY['what are the different order types', 'what payment methods can i use to buy credits', 'how do i check my portfolio'],
 ARRAY[]::text[], false),

('carbon-credits', 'Carbon Credits', '🌿', 'How do I retire carbon credits?',
 'Retiring credits permanently removes them from circulation. Admin role is required. Here''s how:',
 ARRAY['Go to Portfolio → Held tab and select credits to retire', 'Click ''Retire'' — set quantity with the slider', 'Select Offset Scope: Scope 1, 2, or 3 — shown on certificate', 'Optionally add Corporate Beneficiary: name, company, and GSTIN', 'Select Purpose: Voluntary offset, Regulatory compliance, Net zero, or Supply chain', 'Select Reporting Framework: GHG Protocol, CDP, SEBI BRSR, TCFD, or ISO 14064-3', 'Click ''Retire'' and confirm in MetaMask — this is IRREVERSIBLE (tokens burned on-chain)', 'Retirement Certificate is generated automatically once confirmed']::text[],
 ARRAY['retire credits', 'retirement', 'offset', 'cancel credits', 'burn credits', 'neutralize', 'how to retire'],
 ARRAY['how do i get my retirement certificate', 'the retire button is greyed out. why', 'how do i bulk list or retire credits'],
 ARRAY[]::text[], false),

('market', 'Carbon Credit Market', '📈', 'What are the different order types?',
 'EtherTrack supports three order types in the Trade tab:',
 ARRAY['Market Order — buy immediately at the current listing price. Choose quantity, select payment (INR Wallet or MetaMask), review fees, confirm.', 'Limit Order — set a maximum price you''re willing to pay. Executes only if a seller lists at or below your limit price.', 'Bid (On-Chain Escrow) — place a buy bid at your desired price. ETH is locked in smart contract escrow. When a seller lists at your price, the trade auto-executes. Bids expire in 7, 14, or 30 days.']::text[],
 ARRAY['market order', 'limit order', 'bid', 'order type', 'how to trade', 'buy order', 'order types'],
 ARRAY['how do i cancel a bid? where does my eth go when a bid expires', 'what payment methods can i use to buy credits'],
 ARRAY['market'], false),

('inr-wallet', 'INR Wallet & Payments', '💰', 'How do I deposit INR / add funds?',
 'Deposits are processed securely via Razorpay. Here''s how:',
 ARRAY['Go to the Wallet page and click ''Deposit''', 'Enter the amount (min ₹100, max ₹1,00,000). Use quick-select: ₹500, ₹1000, ₹2000, ₹5000, ₹10000', 'Click Next and choose: UPI, Scan QR, or Net Banking', 'Click ''Pay Now'' — Razorpay checkout opens. Do NOT close the window while processing.', 'On success, you''ll see ''FUNDS ADDED!'' with reference number and GST invoice number (also emailed)', 'Click Done — your balance updates immediately']::text[],
 ARRAY['deposit', 'add funds', 'deposit inr', 'top up', 'add money', 'upi', 'net banking', 'razorpay', 'fund wallet', 'add inr', 'load wallet'],
 ARRAY['my deposit went through on razorpay but my balance didn''t update', 'what is tds and why is it charged on my withdrawal'],
 ARRAY['inr', 'billing'], false),

('portfolio', 'Portfolio', '📂', 'What are the different tabs in my Portfolio?',
 'Your Portfolio has 7 tabs:',
 ARRAY['All — every credit you own, bought, or have pending', 'Held — approved credits not yet listed on the market', 'Listed — credits currently listed for sale', 'Bought — credits purchased from other sellers', 'Retired — credits permanently burned on-chain. Shows retirement certificates.', 'Pending — credits submitted for admin verification. Cannot be traded until approved.', 'Rejected — credits whose submission was rejected by admin.']::text[],
 ARRAY['portfolio tabs', 'held tab', 'listed tab', 'bought tab', 'retired tab', 'pending tab', 'rejected tab', 'portfolio sections'],
 ARRAY['my credit shows ''minting'' — what does that mean', 'i submitted a credit but it''s not showing in pending'],
 ARRAY['portfolio'], false),

('trading-history', 'Trading History', '📋', 'How do I view my trading history?',
 'The Trading History page shows a complete record of all your buy and sell transactions. Navigate to HISTORY in the header.',
 ARRAY['Summary cards: Total Volume, Total Bought, Total Sold, Total Trades', 'Table columns: TXN ID, Project, Type (Buy/Sell), Size, Price, Total (INR), ETH, Status', 'Status types: Confirmed (green), Pending (yellow), Failed (red), AMM (green)', '10 transactions per page — use Prev/Next or page numbers', 'Search by TXN ID or project name', 'Filter by Type (All/Buy/Sell) and Status (All/Confirmed/Pending/Failed/AMM Swap)', 'Click ''Export CSV'' to download all trades — exports full history regardless of filters']::text[],
 ARRAY['trading history', 'trade history', 'past trades', 'transaction history', 'history page', 'my trades', 'trade records'],
 ARRAY['a trade shows ''pending''. does that mean it failed', 'how do i download my trade history'],
 ARRAY[]::text[], false);

-- Add more entries as needed