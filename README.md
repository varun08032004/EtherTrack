# EtherTrack

**India's blockchain-native carbon infrastructure platform** — Track emissions, trade credits on a live order book, retire on-chain, generate BRSR/CDP/TCFD/GRI/GHG reports.

[![Website](https://img.shields.io/badge/Website-ethertrack.in-22c55e?style=for-the-badge)](https://ethertrack.in)
[![License](https://img.shields.io/badge/License-Private-6b7280?style=for-the-badge)](#license)
[![Status](https://img.shields.io/badge/Phase_0-Complete-22c55e?style=for-the-badge)](#phase-0-foundational-fixes-complete)
[![Status](https://img.shields.io/badge/Phase_1-Complete-22c55e?style=for-the-badge)](#phase-1-carbon-intelligence-complete)
[![Status](https://img.shields.io/badge/Phase_2-Planning-3b82f6?style=for-the-badge)](#phase-2-vcm-marketplace-planning)
[![Status](https://img.shields.io/badge/Phase_3-Planning-f97316?style=for-the-badge)](#phase-3-advanced-analytics--defi-planning)

---

## Overview

EtherTrack is India's first **blockchain-native carbon platform** designed for the Voluntary Carbon Market (VCM) and India's upcoming Carbon Credit Trading Scheme (CCTS). Built on Polygon with a React/TypeScript frontend, it provides:

| Capability | Description |
|------------|-------------|
| **Emission Intelligence** | Server-side, tamper-proof GHG calculations with 20+ India-specific emission factors (CEA V20.0, IPCC 2006, BEE PAT) |
| **MRV Workflow** | Plan → Collect → Verify → Approve with IPFS evidence anchoring and on-chain verification |
| **Carbon Marketplace** | Hybrid order book (retail) + RFQ (institutional) + OTC (structured) with real-time settlement |
| **Compliance Reporting** | Auto-populated BRSR Core, CDP, TCFD, GHG Protocol, ISO 14064-1, GEI, PAT, CCTS, SBTi |
| **Double-Entry Ledgers** | Financial + Carbon double-entry accounting with hourly reconciliation |
| **Smart Contracts** | ERC-1155 carbon credits, KYC-gated marketplace, multi-sig retirement, UUPS upgradeable |

---

## Architecture

```
┌─────────────────────────────────────────────────────────────────────────────┐
│                           ETHERTRACK PLATFORM                                 │
├─────────────────────────────────────────────────────────────────────────────┤
│                                                                             │
│  ┌──────────────┐  ┌──────────────┐  ┌──────────────┐  ┌──────────────┐   │
│  │   Frontend   │  │   Backend    │  │  Smart       │  │  Monitoring  │   │
│  │  (React 18,  │◄─►│  (Node.js,   │◄─►│  Contracts   │  │  (Prometheus,│   │
│  │   TypeScript,│  │   Express,   │  │  (Solidity,  │  │   Grafana,   │   │
│  │   MUI,       │  │   PostgreSQL,│  │   Hardhat,   │  │   Loki,      │   │
│  │   Vite)      │  │   Redis)     │  │   Polygon)   │  │   Alertmanager)│   │
│  └──────────────┘  └──────────────┘  └──────────────┘  └──────────────┘   │
│         │                │                │                │               │
│         ▼                ▼                ▼                ▼               │
│  ┌──────────────────────────────────────────────────────────────────────┐  │
│  │                    INFRASTRUCTURE LAYER                               │  │
│  │  Docker Compose  │  Vercel (Frontend)  │  Render/Railway (Backend)  │  │
│  │  PostgreSQL 16   │  Redis 7            │  IPFS (Pinata)             │  │
│  │  Alchemy RPC     │  Razorpay           │  Sentry                    │  │
│  └──────────────────────────────────────────────────────────────────────┘  │
│                                                                             │
└─────────────────────────────────────────────────────────────────────────────┘
```

### Tech Stack

| Layer | Technology |
|-------|------------|
| **Frontend** | React 18, TypeScript, MUI v6, React Router v7, Vite, Tailwind CSS |
| **Backend** | Node.js, Express, PostgreSQL 16, Redis 7, Prisma/Raw SQL |
| **Blockchain** | Solidity 0.8.24, Hardhat, OpenZeppelin, ERC-1155, UUPS Proxy, Polygon PoS |
| **Testing** | Vitest, Playwright (E2E), Hardhat (contract invariants), Adversarial test suite |
| **Monitoring** | Prometheus, Grafana, Loki, Alertmanager, Sentry |
| **CI/CD** | GitHub Actions, Docker, Vercel, Render |
| **Payments** | Razorpay (INR), MetaMask (Wallet), UPI |

---

## Project Structure

```
EtherTrack/
├── ethertrack-frontend/          # React + TypeScript SPA
│   ├── src/
│   │   ├── components/           # 80+ UI components (Dashboard, Portfolio, MRV, etc.)
│   │   ├── pages/                # Legal pages (Terms, Privacy, Disclaimer)
│   │   ├── services/             # API client, PDF generation, emission validation
│   │   ├── context/              # React Context (Auth, Portfolio, Notifications)
│   │   ├── hooks/                # Custom React hooks
│   │   ├── utils/                # Trading logic, emission calculations, pricing
│   │   ├── e2e/                  # Playwright E2E tests (25+ test files)
│   │   └── config/               # Contract addresses, ABIs
│   ├── Dockerfile                # Multi-stage Nginx production build
│   └── package.json
│
├── ethertrack-contracts/         # Solidity Smart Contracts
│   ├── contracts/
│   │   ├── CarbonCreditToken.sol     # ERC-1155 carbon credits
│   │   ├── CreditLedger.sol          # Double-entry carbon ledger
│   │   ├── MarketplaceUpgradeable.sol # Order book + RFQ + OTC (UUPS)
│   │   ├── KYCRegistry.sol           # KYC verification per wallet
│   │   ├── EmissionRegistry.sol      # Emission logging + calculation
│   │   └── Treasury.sol              # Platform fee collection (0.5%)
│   ├── scripts/                    # Deployment, verification, gas analysis
│   ├── test/                       # Unit + invariant + adversarial tests
│   ├── subgraph/                   # The Graph indexing (7 mappings)
│   └── package.json
│
├── ethertrack-backend/             # Node.js/Express API (referenced in docker-compose)
│   ├── routes/                     # 20+ route modules (trades, emissions, mrv, etc.)
│   ├── services/                   # Business logic (ledgers, settlement, reconciliation)
│   ├── db/migrations/              # 20+ SQL migrations
│   └── middleware/                 # Auth, rate limiting, plan gating, CSRF
│
├── monitoring/                     # Observability stack
│   ├── prometheus/                 # Rules, alerts, config
│   ├── grafana/                    # Dashboards, datasources
│   ├── alertmanager/               # Alert routing
│   ├── loki/                       # Log aggregation
│   └── promtail/                   # Log shipping
│
├── docker-compose.yml              # Full local dev stack (8 services)
├── vercel.json                     # Frontend SPA rewrites
├── PHASE0_AUDIT_AND_IMPLEMENTATION_PLAN.md
├── PHASE1_CARBON_INTELLIGENCE_PLAN.md
├── PHASE2_VCM_MARKETPLACE_PLAN.md
├── PHASE3_ADVANCED_AI_DEFI_PLAN.md
└── README.md
```

---

## Core Features (Implemented)

### Phase 0: Foundational Fixes ✅ **COMPLETE**
*All 11 P0 tasks implemented, tested, and deployed (2025-08-22)*

| Task | Status | Key Deliverables |
|------|--------|------------------|
| **P0.1 Legacy Settlement Removal** | ✅ | Removed `/trades/record`, `/wallet/trade-deduct`, `/wallet/trade-refund` |
| **P0.2 Carbon Reservation Fix** | ✅ | `CreditLedger.sol` v2 with `userTokenReserved` mapping, LIST/DELIST/SELL/BUY deltas |
| **P0.3 KYC Bypass Fix** | ✅ | Removed contract-level bypass in `safeTransferFrom`, added `approvedReceivers` |
| **P0.4 Operator Security** | ✅ | `RETIREMENT_ADMIN_ROLE`, `EMERGENCY_ROLE`, multi-sig for `retireCreditFor` |
| **P0.5 DB/Chain Consistency** | ✅ | Synchronous saga pattern in `SettlementEngine`, 2-confirmation chain logging |
| **P0.6 Financial Double-Entry** | ✅ | Journal entries (accounts, journal_entries, journal_lines, account_balances) |
| **P0.7 Carbon Double-Entry** | ✅ | Carbon journal for MINT/LIST/DELIST/TRADE/RETIRE/TRANSFER |
| **P0.8 Reconciliation** | ✅ | Hourly conservation checks (financial + carbon) |
| **P0.9 State Machines** | ✅ | `CarbonStateMachineService`, lifecycle tables, 6-state settlement |
| **P0.10 Adversarial Tests** | ✅ | 11 test suites: concurrent, double-spend, KYC bypass, operator compromise, etc. |

**Acceptance Criteria Met:**
- Financial: Σ debit = Σ credit (1000 random entries)
- Carbon: owned = available + reserved + pending (zero mismatches)
- Asset: No double-spend (100 concurrent buys → exactly 10 succeed)
- Settlement: One terminal state per trade (500 random failures)
- KYC: 50 bypass attempts → all reverted
- Retirement: Immutable (retire → transfer/list all reverted)

### Phase 1: Carbon Intelligence ✅ **COMPLETE**
*Full Carbon Intelligence Layer delivered (2025-08-22)*

| Component | Status | Key Capability |
|-----------|--------|----------------|
| **Emission Factor Library** | ✅ | 20+ India factors (CEA V20.0, IPCC 2006, BEE PAT), versioned, auditable |
| **Calculation Engine** | ✅ | Server-side, tamper-proof, <100ms latency, 1000 calc/min bulk throughput |
| **Methodology Templates** | ✅ | 5 standards: GHG Protocol, ISO 14064-1, BRSR Core, PAT, CCTS |
| **Guidance Wizard** | ✅ | 4-step UX: methodology → category → data → auto-calculate |
| **MRV Workflow** | ✅ | Plan→Collect→Verify→Approve with IPFS + on-chain anchoring |
| **Evidence Management** | ✅ | IPFS upload, SHA256 on-chain anchoring, OCR extraction |
| **Report Auto-Populate** | ✅ | BRSR, CDP, TCFD, GHG Protocol, ISO 14064 PDF generation |
| **ECS Quality Engine** | ✅ | 11-dimension scoring, transparent weights, percentile ranks |

**Emission Factors Seeded (India-specific):**
| Factor Code | Name | Scope | Source | Value |
|-------------|------|-------|--------|-------|
| `ELEC_GRID_IN_CEA_2024` | India Grid Electricity | 2 | CEA_V20_0 | 0.000727 tCO₂/kWh |
| `FUEL_DIESEL_IPCC_2006` | Diesel | 1 | IPCC_2006 | 2.68 tCO₂/L |
| `FUEL_NATURAL_GAS_IPCC_2006` | Natural Gas | 1 | IPCC_2006 | 2.02 tCO₂/m³ |
| `BEE_PAT_CEMENT_CLINKER` | Cement Clinker | 1 | BEE_PAT | 0.54 tCO₂/tonne |
| `BEE_PAT_IRON_STEEL` | Iron & Steel | 1 | BEE_PAT | 1.8 tCO₂/tonne |

---

## Planned Phases

### Phase 2: VCM Asset Infrastructure & Marketplace 🔄 **PLANNING**
*Transform into a two-sided carbon marketplace ("Zerodha for carbon credits")*

| Component | Weeks | Key Deliverables |
|-----------|-------|------------------|
| **2.1 Asset Passport** | 1-3 | Full provenance chain, eligibility matrix (VCM/CCTS/Article 6/CORSIA), price indices |
| **2.2 Registry Sync** | 3-5 | Verra, Gold Standard, CDM, ACR, ICM adapters; incremental sync, conflict resolution |
| **2.3 Hybrid Marketplace** | 5-8 | Order book (retail) + RFQ (institutional) + OTC (structured); real-time market data |
| **2.4 Seller Onboarding** | 8-10 | KYC → Project submission → Verification → Minting → Listing workflow |
| **2.5 Institutional API** | 10-12 | Procurement API, Market Data API, Compliance API, White-label marketplace |

**Target Metrics:** ₹10Cr+ GMV/month by month 6, >95% order fill rate, <30 min RFQ response

### Phase 3: Advanced Analytics, Mobile, AI/DeFi 🔄 **PLANNING**
*Carbon finance super-app: "Bloomberg + Robinhood + Uniswap for carbon"*

| Component | Weeks | Key Deliverables |
|-----------|-------|------------------|
| **3.1 Advanced Analytics** | 1-4 | VaR/CVaR, Monte Carlo scenarios, Brinson attribution, correlation matrices |
| **3.2 Mobile App (React Native)** | 4-8 | Offline-first field logging (GPS, photos, voice), MRV companion, biometric auth |
| **3.3 AI-Powered Insights** | 5-10 | Price forecaster (TFT), anomaly detector, liquidity scorer, additionality classifier |
| **3.4 Cross-Chain Bridge** | 8-12 | Polygon ↔ Ethereum ↔ CCTS Registry (Axelar/Wormhole), ERC-1155 ↔ ERC-20 |
| **3.5 DeFi Integration** | 10-16 | ERC-4626 Carbon Pool, Aave-style lending, futures, options, concentrated AMM, CTI index |

---

## Smart Contracts (Deployed on Polygon)

| Contract | Address (Mainnet) | Purpose |
|----------|-------------------|---------|
| `KYCRegistry` | `0x...` | KYC verification per wallet |
| `CarbonCreditToken` (ERC-1155) | `0x...` | Semi-fungible carbon credits (batch-level) |
| `MarketplaceUpgradeable` (UUPS) | `0x...` | Order book, RFQ, OTC, limit orders |
| `EmissionRegistry` | `0x...` | Emission logging + on-chain calculation |
| `Treasury` | `0x...` | Platform fee collection (0.5%) |
| `CreditLedger` | `0x...` | Double-entry carbon ownership ledger |

**Contract Architecture:**
```
KYCRegistry
    ↑ checks KYC
    |
CarbonCreditToken (ERC-1155)
    ↑ holds credits
    |
Marketplace ──── Treasury (0.5% fee)
    ↑ trades
    |
EmissionRegistry (logs emissions)
```

---

## Subscription Tiers

| Plan | Price | Key Features |
|------|-------|--------------|
| **Free** | ₹0 | Basic dashboard, emission logging (manual), portfolio view |
| **Starter** | ₹1,000/mo | Portfolio management, list/sell credits, retirement, export, 3 seats |
| **Growth** | ₹10,000/mo | Scope 1/2/3 logging, GHG inventory, analytics, carbon intensity, 10 seats |
| **Corporate** | Contact Sales | BRSR/CDP/TCFD reports, audit trail, CCTS/PAT/GEI compliance, multi-entity, custom seats |

---

## API Endpoints (Selected)

### Emissions & Calculation
```
POST   /api/emissions/calculate        # Single calculation
POST   /api/emissions/calculate/bulk   # Bulk (≤100)
GET    /api/emissions/factors          # List/resolve factors
GET    /api/emissions/methodologies/:code  # Template + categories
POST   /api/emissions/validate         # Validate activity data
```

### MRV Workflow
```
POST   /api/mrv/plans                  # Create annual MRV plan
POST   /api/mrv/plans/:id/evidence     # Upload evidence (IPFS)
POST   /api/mrv/plans/:id/verify       # Verifier review
GET    /api/mrv/plans/:id/status       # Plan status dashboard
```

### Marketplace
```
GET    /api/market/listings            # Public listings with filters
POST   /api/market/listings            # Create listing (seller)
POST   /api/market/orders              # Place order (market/limit)
POST   /api/market/rfq                 # Create RFQ (institutional)
GET    /api/market/depth               # Order book depth
```

### Institutional API
```
POST   /api/institutional/procurement/quote   # Bulk quote
POST   /api/institutional/procurement/order   # Bulk order
GET    /api/institutional/market/data         # Real-time market data
GET    /api/institutional/compliance/position # CCTS position
```

---

## Local Development

### Prerequisites
- Node.js 20+
- Docker & Docker Compose
- PostgreSQL 16 (or use Docker)
- Redis 7 (or use Docker)
- Polygon RPC (Alchemy/Infura)
- Pinata API keys (IPFS)
- Razorpay keys (payments)

### Quick Start

```bash
# 1. Clone and install
git clone https://github.com/your-org/ethertrack.git
cd ethertrack

# 2. Start infrastructure
docker-compose up -d postgres redis

# 3. Configure environment
cp ethertrack-frontend/.env.example ethertrack-frontend/.env
cp ethertrack-contracts/.env.example ethertrack-contracts/.env
# Fill in all required values

# 4. Install dependencies
cd ethertrack-frontend && npm install
cd ../ethertrack-contracts && npm install

# 5. Run database migrations (backend)
# See backend README for migration commands

# 6. Deploy contracts locally
cd ethertrack-contracts
npx hardhat node
npm run deploy:local

# 7. Start frontend
cd ../ethertrack-frontend
npm start  # Runs on http://localhost:3000
```

### Full Stack with Docker Compose
```bash
docker-compose up -d  # Starts: postgres, redis, backend, frontend, prometheus, grafana, loki, promtail
```

Access points:
- Frontend: http://localhost:3000
- Backend API: http://localhost:5000
- Grafana: http://localhost:3001 (admin/admin)
- Prometheus: http://localhost:9090
- Alertmanager: http://localhost:9093

---

## Testing

### Frontend
```bash
cd ethertrack-frontend
npm test              # Unit tests (Vitest)
npm run test:e2e      # E2E tests (Playwright - 25+ test files)
npm run test:coverage # Coverage report
```

### Smart Contracts
```bash
cd ethertrack-contracts
npx hardhat test                    # Unit tests
npx hardhat test test/invariant/    # Invariant tests (Echidna/Foundry)
npx hardhat test test/adversarial/  # Adversarial tests (11 P0 scenarios)
npx hardhat coverage                # Solidity coverage
```

### Adversarial Test Suite (Phase 0)
| Test | Scenario |
|------|----------|
| `ConcurrentSettlement.test.ts` | 100 concurrent buys, no double-spend |
| `DoubleSpend.test.ts` | Double-spend prevention |
| `KYCBypass.test.ts` | All contract KYC bypass attempts blocked |
| `OperatorCompromise.test.ts` | Single key insufficient for retirement |
| `ChainFailureMidSettlement.test.ts` | Failure at each state compensated |
| `NegativeBalance.test.ts` | All negative balance attempts rejected |
| `ReservationConflict.test.ts` | Listing + transfer race handled |
| `RetirementImmutability.test.ts` | Retired credits never transferable |
| `IdempotencyReplay.test.ts` | Duplicate requests = exactly-once |
| `ReconciliationMismatch.test.ts` | DB/chain divergence surfaced |

---

## Deployment

### Frontend (Vercel)
```bash
cd ethertrack-frontend
vercel --prod
```
Configured via `vercel.json` for SPA routing.

### Backend (Render/Railway)
- Build: `npm install && npm run build`
- Start: `npm start`
- Health check: `GET /health`
- Environment variables: See `docker-compose.yml` for required vars

### Smart Contracts (Polygon Mainnet)
```bash
cd ethertrack-contracts
npm run deploy:mainnet
npm run verify:mainnet
```

### Database Migrations
```bash
# Run in order (001-020+)
psql -d ethertrack -f db/migrations/001_financial_accounts.sql
psql -d ethertrack -f db/migrations/002_financial_opening_balances.sql
# ... continue sequentially
```

---

## Security

- **Authentication**: JWT (httpOnly cookies) + Firebase Auth + TOTP 2FA
- **Authorization**: Role-based (user/admin/superadmin) + Plan-gated features + KYC gates
- **CSRF Protection**: Double-submit cookie pattern with per-request tokens
- **Rate Limiting**: Express-rate-limit (tiered by plan)
- **Input Validation**: Server-side validation on all endpoints
- **Smart Contract Security**: 
  - OpenZeppelin contracts (Ownable, AccessControl, ReentrancyGuard, Pausable)
  - UUPS upgradeable with timelock governance
  - Multi-sig required for retirement admin functions
  - KYC enforcement at contract level
- **Secrets Management**: Environment variables only, no hardcoded secrets
- **Audit**: Phase 0 adversarial test suite covers top 10 risks

---

## Monitoring & Observability

| Tool | Purpose | Access |
|------|---------|--------|
| **Prometheus** | Metrics collection | `:9090` |
| **Grafana** | Dashboards & visualization | `:3001` |
| **Alertmanager** | Alert routing & deduplication | `:9093` |
| **Loki** | Log aggregation | `:3100` |
| **Promtail** | Log shipping | - |
| **Sentry** | Error tracking | DSN in env |

**Key Dashboards:**
- Settlement success/failure rates
- Carbon ledger conservation checks
- Financial ledger balance validation
- KYC approval/rejection rates
- API latency (p50, p95, p99)
- Database connection pool
- Redis memory/hit ratio

---

## Compliance & Standards

| Standard | Implementation |
|----------|----------------|
| **GHG Protocol Corporate** | Full Scope 1/2/3 calculation engine |
| **ISO 14064-1** | Methodology template + verification workflow |
| **SEBI BRSR Core** | Auto-populated Principle 6 (Energy, Water, Waste, Emissions) |
| **CDP Climate Change** | All scopes + targets + governance modules |
| **TCFD** | Governance, Strategy, Risk, Metrics reporting |
| **BEE PAT** | Sector-specific factors + compliance tracking |
| **CCTS (India)** | Profile, monthly data, ACVA, registry submission |
| **SBTi** | Target setting + progress tracking |
| **GRI** | Emissions + energy + environmental indicators |

---

## Contributing

1. Fork the repository
2. Create a feature branch (`git checkout -b feature/amazing-feature`)
3. Run tests: `npm test && npm run test:e2e`
4. Run linting: `npm run lint` (ESLint + Prettier)
5. Commit changes: `git commit -m 'Add amazing feature'`
6. Push to branch: `git push origin feature/amazing-feature`
7. Open a Pull Request

**Code Style:** ESLint (Airbnb) + Prettier + TypeScript strict mode
**Commit Convention:** Conventional Commits (`feat:`, `fix:`, `docs:`, `refactor:`, `test:`)

---

## License

**Private / Proprietary** — EtherTrack Technologies Private Limited. All rights reserved.

Unauthorized copying, distribution, or modification of this codebase is strictly prohibited.

---

## Support & Contact

| Channel | Details |
|---------|---------|
| **Website** | https://ethertrack.in |
| **Email** | support@ethertrack.in |
| **Sales** | sales@ethertrack.in |
| **Documentation** | See `/docs` (planned) |
| **API Docs** | OpenAPI spec at `/api/docs` (planned) |

---

## Roadmap Summary

```
2025 Q3  ████████████████████  Phase 0: Foundational Fixes      ✅ COMPLETE
2025 Q3  ████████████████████  Phase 1: Carbon Intelligence     ✅ COMPLETE
2025 Q4  ████████░░░░░░░░░░░░  Phase 2: VCM Marketplace         🔄 PLANNING
2026 Q1  ░░░░░░░░░░░░░░░░░░░░░  Phase 3: Analytics + Mobile      🔄 PLANNING
2026 Q2  ░░░░░░░░░░░░░░░░░░░░░  Phase 3: AI + DeFi               🔄 PLANNING
2026 H2  ░░░░░░░░░░░░░░░░░░░░░  Phase 4: Global Expansion        📋 FUTURE
```

---

**Built with ❤️ for India's carbon transition** — *EtherTrack Technologies Private Limited*