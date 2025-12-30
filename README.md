# ShareAI - Family AI Subscription Sharing Platform

ShareAI is a decentralized platform that allows "family managers" to subdivide their AI subscriptions and charge family members using stablecoins (USDC) on the Solana blockchain. The platform implements the HTTP 402 (Payment Required) protocol for micropayments, ensuring family members pay only for what they use.

## Features

### For Family Managers
- Create a family manager profile with custom pricing
- Invite family members via email
- Set token limits per family member
- Monitor usage and revenue in real-time
- Suspend or activate family member accounts
- Receive USDC payments for AI usage

### For Family Members
- Prepay with USDC stablecoins on Solana
- Make AI API calls (OpenAI, Anthropic, etc.)
- Pay per token usage based on manager's pricing
- Track usage and spending in real-time
- Top up balance via Solana wallet integration
- **Advanced Analytics Dashboard** (inspired by ccusage):
  - Live usage monitoring with real-time updates
  - Daily usage reports with token and cost breakdowns
  - Session-based analysis (5-hour billing windows)
  - Monthly aggregated reports
  - Model-specific usage breakdown
  - Export usage data to JSON
  - Cache token tracking for Claude models

### Technical Features
- **Solana Blockchain Integration**: USDC stablecoin payments on Solana devnet/mainnet
- **HTTP 402 Protocol**: Payment-required responses for insufficient balance
- **Advanced Usage Analytics**: ccusage-inspired analytics dashboard
  - Daily, monthly, and session-based reports
  - Live monitoring with auto-refresh
  - Model breakdown and cost analysis
  - Cache token tracking (Claude models)
  - JSON export for external analysis
- **Secure Authentication**: JWT-based authentication
- **Wallet Integration**: Phantom, Solflare wallet support
- **Real-time Balance Updates**: Automatic balance deduction after AI requests

## Architecture

```
shareai/
├── packages/
│   ├── backend/          # Node.js/TypeScript API server
│   │   ├── src/
│   │   │   ├── routes/   # API endpoints (auth, family, ai, payment, analytics)
│   │   │   ├── services/ # Solana, x402, analytics services
│   │   │   ├── middleware/ # Auth, error handling
│   │   │   └── utils/    # Logger, helpers
│   │   └── prisma/       # Database schema
│   │
│   └── frontend/         # React/TypeScript SPA
│       └── src/
│           ├── pages/    # Login, Register, Dashboards, AIChat, Analytics
│           ├── providers/ # Auth, Wallet providers
│           └── components/ # Reusable UI components
```

## Tech Stack

### Backend
- **Node.js** + **TypeScript**
- **Express** - Web framework
- **Prisma** - Database ORM
- **PostgreSQL** - Database
- **@solana/web3.js** - Solana blockchain integration
- **@solana/spl-token** - USDC token operations
- **JWT** - Authentication

### Frontend
- **React** + **TypeScript**
- **Vite** - Build tool
- **TailwindCSS** - Styling
- **@solana/wallet-adapter-react** - Wallet integration
- **React Router** - Routing
- **Axios** - HTTP client

### Blockchain
- **Solana** - High-performance blockchain
- **USDC** - USD stablecoin (SPL token)
- **Phantom/Solflare** - Wallet providers

## Prerequisites

- Node.js >= 18.0.0
- PostgreSQL database
- Solana wallet with USDC (devnet for testing)
- OpenAI API key or other AI provider

## Installation

### 1. Clone and Install Dependencies

```bash
# Clone the repository
git clone <repository-url>
cd shareai

# Install dependencies
npm install
```

### 2. Database Setup

```bash
# Create PostgreSQL database
createdb shareai

# Navigate to backend
cd packages/backend

# Copy environment file
cp .env.example .env

# Edit .env with your database credentials
# DATABASE_URL="postgresql://user:password@localhost:5432/shareai"

# Run migrations
npm run db:migrate

# Generate Prisma client
npm run db:generate
```

### 3. Configure Environment Variables

#### Backend (`packages/backend/.env`)

```env
# Database
DATABASE_URL="postgresql://user:password@localhost:5432/shareai"

# Server
PORT=3001
NODE_ENV=development

# JWT
JWT_SECRET=your-secure-random-secret-key
JWT_EXPIRES_IN=7d

# Solana
SOLANA_RPC_URL=https://api.devnet.solana.com
SOLANA_NETWORK=devnet
TREASURY_WALLET_PRIVATE_KEY=[1,2,3,...]  # Your Solana wallet private key as JSON array

# USDC Token (Devnet)
USDC_MINT_ADDRESS=4zMMC9srt5Ri5X14GAgXhaHii3GnPAEERYPJgZJDncDU

# AI API
AI_API_KEY=your-openai-api-key
AI_API_BASE_URL=https://api.openai.com/v1

# Pricing
DEFAULT_COST_PER_1K_TOKENS=0.001
```

#### Frontend (`packages/frontend/.env`)

```env
VITE_SOLANA_NETWORK=devnet
VITE_API_URL=http://localhost:3001
```

### 4. Generate Solana Treasury Wallet

```bash
# Install Solana CLI
sh -c "$(curl -sSfL https://release.solana.com/stable/install)"

# Generate new wallet
solana-keygen new --outfile ~/treasury-wallet.json

# Get the private key as JSON array
cat ~/treasury-wallet.json

# Copy the array and paste into TREASURY_WALLET_PRIVATE_KEY in .env
```

### 5. Fund Treasury Wallet (Devnet)

```bash
# Set to devnet
solana config set --url https://api.devnet.solana.com

# Get wallet address
solana address -k ~/treasury-wallet.json

# Airdrop SOL for transaction fees
solana airdrop 2 $(solana address -k ~/treasury-wallet.json)
```

## Running the Application

### Development Mode

```bash
# From root directory, run both frontend and backend
npm run dev

# Or run separately:

# Backend (Terminal 1)
cd packages/backend
npm run dev

# Frontend (Terminal 2)
cd packages/frontend
npm run dev
```

The application will be available at:
- Frontend: http://localhost:3000
- Backend API: http://localhost:3001

## Usage Flow

### 1. Family Manager Setup

1. Register an account at http://localhost:3000/register
2. Connect your Solana wallet (Phantom or Solflare)
3. Create a family manager profile:
   - Set subscription tier
   - Define max family members
   - Set cost per token (e.g., $0.000001 per token)
   - Set total tokens per month

### 2. Invite Family Members

1. Go to Manager Dashboard
2. Click "Invite Member"
3. Enter member's email
4. Set optional token limits
5. Member must register with the same email

### 3. Family Member Usage

1. Register/login with invited email
2. Connect Solana wallet
3. Top up balance with USDC:
   - Click "Top Up Balance"
   - Enter amount (e.g., 10 USDC)
   - Confirm transaction in wallet
4. Use AI Chat:
   - Navigate to "AI Chat"
   - Select AI model
   - Start chatting
   - Tokens automatically deducted from balance

### 4. Payment Flow (HTTP 402)

When a family member makes an AI request:

1. **Sufficient Balance**: Request proceeds, tokens deducted
2. **Insufficient Balance**:
   - Receives HTTP 402 Payment Required
   - Response includes payment details (amount, recipient address)
   - Member tops up balance
   - Retries request with payment signature
   - Request succeeds

### 5. Analytics Dashboard (ccusage-inspired)

Track your AI usage with comprehensive analytics:

1. **Live View** (auto-refreshes every 10 seconds):
   - Current session tracking
   - Today's token usage and cost
   - Weekly and monthly totals
   - Model-specific breakdown with percentages
   - Active session indicators

2. **Daily View**:
   - Token usage per day
   - Cost breakdown by date
   - Request counts
   - Models used each day

3. **Sessions View**:
   - 5-hour billing windows (similar to Claude's billing)
   - Session duration tracking
   - Cost per session
   - Models used in each session

4. **Export Data**:
   - Download complete usage history as JSON
   - Import into spreadsheets or analytics tools
   - Includes all usage metrics and metadata

## API Endpoints

### Authentication
- `POST /api/auth/register` - Register new user
- `POST /api/auth/login` - Login user

### Family Management
- `POST /api/family/manager/create` - Create family manager profile
- `GET /api/family/manager/dashboard` - Get manager dashboard
- `POST /api/family/manager/invite` - Invite family member
- `PATCH /api/family/manager/member/:memberId` - Update member settings
- `GET /api/family/member/dashboard` - Get member dashboard

### AI Services
- `POST /api/ai/chat/completions` - AI chat completions (with x402 protocol)
- `GET /api/ai/usage` - Get usage statistics

### Payments
- `GET /api/payment/info` - Get payment information
- `POST /api/payment/submit` - Submit payment transaction
- `GET /api/payment/balance` - Check balance
- `GET /api/payment/history` - Get payment history

### Analytics (ccusage-inspired)
- `GET /api/analytics/daily` - Get daily usage report
- `GET /api/analytics/monthly` - Get monthly usage report
- `GET /api/analytics/sessions` - Get session-based usage (5-hour windows)
- `GET /api/analytics/stats` - Get overall usage statistics
- `GET /api/analytics/live` - Get live usage dashboard (auto-refresh)
- `GET /api/analytics/statusline` - Get compact statusline info
- `GET /api/analytics/export` - Export usage data as JSON
- `GET /api/analytics/breakdown` - Get model-specific breakdown

## HTTP 402 Protocol Implementation

The x402 service implements the Payment Required protocol:

```typescript
// When balance is insufficient
{
  "error": "Payment Required",
  "statusCode": 402,
  "payment": {
    "amount": 0.05,
    "currency": "USDC",
    "recipient": "Treasury_Wallet_Address",
    "blockchain": "solana",
    "network": "devnet",
    "tokenMint": "USDC_Mint_Address",
    "estimatedTokens": 50000
  },
  "instructions": {
    "message": "Insufficient balance. Please send USDC to continue.",
    "steps": [...]
  }
}
```

## Database Schema

- **User**: Basic user account
- **FamilyManager**: Manager profile with pricing settings
- **FamilyMember**: Member profile with balance and limits
- **UsageRecord**: Detailed AI usage tracking
- **Payment**: Solana payment transactions
- **ApiKey**: API keys for programmatic access

## Security Considerations

- JWT tokens for authentication
- Wallet signature verification for payments
- Transaction confirmation on Solana blockchain
- Rate limiting (recommended for production)
- Input validation with Zod schemas
- SQL injection protection via Prisma ORM

## Testing on Devnet

1. Use Solana devnet for testing
2. Get devnet USDC from faucets or mint your own
3. Use Phantom wallet in devnet mode
4. Airdrop SOL for transaction fees

## Production Deployment

1. Switch to Solana mainnet-beta
2. Use production USDC mint: `EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v`
3. Set up proper database backups
4. Enable rate limiting
5. Use environment-specific secrets
6. Configure CORS properly
7. Set up monitoring and logging

## Troubleshooting

### Wallet Connection Issues
- Ensure wallet is on correct network (devnet/mainnet)
- Check wallet has SOL for transaction fees

### Payment Failures
- Verify USDC balance in wallet
- Check treasury wallet address is correct
- Ensure transaction has sufficient SOL for fees

### Database Issues
- Run `npm run db:migrate` to sync schema
- Check PostgreSQL is running
- Verify DATABASE_URL is correct

## License

MIT

## Contributing

Pull requests welcome! Please ensure:
- Code follows TypeScript best practices
- Tests pass
- Documentation is updated

## Support

For issues and questions:
- GitHub Issues: [repository-url]/issues
- Email: support@shareai.example
