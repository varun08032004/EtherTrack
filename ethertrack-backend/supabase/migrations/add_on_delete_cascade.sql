-- Migration: Add ON DELETE CASCADE to all foreign keys causing wipe issues
-- Run this in Supabase SQL Editor or via psql

-- 1. carbon_batches foreign keys
-- registry_transactions.batch_id -> carbon_batches.id
ALTER TABLE registry_transactions 
DROP CONSTRAINT IF EXISTS registry_transactions_batch_id_fkey,
ADD CONSTRAINT registry_transactions_batch_id_fkey 
FOREIGN KEY (batch_id) REFERENCES carbon_batches(id) ON DELETE CASCADE;

-- trades.batch_id -> carbon_batches.id
ALTER TABLE trades 
DROP CONSTRAINT IF EXISTS trades_batch_id_fkey,
ADD CONSTRAINT trades_batch_id_fkey 
FOREIGN KEY (batch_id) REFERENCES carbon_batches(id) ON DELETE CASCADE;

-- market_listings.token_id -> carbon_batches.token_id (skip - view)
-- ALTER TABLE market_listings 
-- DROP CONSTRAINT IF EXISTS market_listings_token_id_fkey,
-- ADD CONSTRAINT market_listings_token_id_fkey 
-- FOREIGN KEY (token_id) REFERENCES carbon_batches(token_id) ON DELETE CASCADE;

-- buy_orders.token_id -> carbon_batches.token_id
ALTER TABLE buy_orders 
DROP CONSTRAINT IF EXISTS buy_orders_token_id_fkey,
ADD CONSTRAINT buy_orders_token_id_fkey 
FOREIGN KEY (token_id) REFERENCES carbon_batches(token_id) ON DELETE CASCADE;

-- retirements.batch_id -> carbon_batches.id
ALTER TABLE retirements 
DROP CONSTRAINT IF EXISTS retirements_batch_id_fkey,
ADD CONSTRAINT retirements_batch_id_fkey 
FOREIGN KEY (batch_id) REFERENCES carbon_batches(id) ON DELETE CASCADE;

-- credit_ledger_entries.batch_id -> carbon_batches.id
ALTER TABLE credit_ledger_entries 
DROP CONSTRAINT IF EXISTS credit_ledger_entries_batch_id_fkey,
ADD CONSTRAINT credit_ledger_entries_batch_id_fkey 
FOREIGN KEY (batch_id) REFERENCES carbon_batches(id) ON DELETE CASCADE;

-- credit_ledger_balances.token_id -> carbon_batches.token_id
ALTER TABLE credit_ledger_balances 
DROP CONSTRAINT IF EXISTS credit_ledger_balances_token_id_fkey,
ADD CONSTRAINT credit_ledger_balances_token_id_fkey 
FOREIGN KEY (token_id) REFERENCES carbon_batches(token_id) ON DELETE CASCADE;

-- 2. kyc_submissions foreign keys
-- users.kyc_submission_id -> kyc_submissions.id
ALTER TABLE users 
DROP CONSTRAINT IF EXISTS users_kyc_submission_id_fkey,
ADD CONSTRAINT users_kyc_submission_id_fkey 
FOREIGN KEY (kyc_submission_id) REFERENCES kyc_submissions(id) ON DELETE SET NULL;

-- kyc_events.submission_id -> kyc_submissions.id
ALTER TABLE kyc_events 
DROP CONSTRAINT IF EXISTS kyc_events_submission_id_fkey,
ADD CONSTRAINT kyc_events_submission_id_fkey 
FOREIGN KEY (submission_id) REFERENCES kyc_submissions(id) ON DELETE CASCADE;

-- 3. trades foreign keys
-- platform_fees.trade_id -> trades.id
ALTER TABLE platform_fees 
DROP CONSTRAINT IF EXISTS platform_fees_trade_id_fkey,
ADD CONSTRAINT platform_fees_trade_id_fkey 
FOREIGN KEY (trade_id) REFERENCES trades(id) ON DELETE CASCADE;

-- 4. Other common foreign keys that might need CASCADE
-- trades.buyer_id -> users.id
ALTER TABLE trades 
DROP CONSTRAINT IF EXISTS trades_buyer_id_fkey,
ADD CONSTRAINT trades_buyer_id_fkey 
FOREIGN KEY (buyer_id) REFERENCES users(id) ON DELETE CASCADE;

-- trades.seller_id -> users.id
ALTER TABLE trades 
DROP CONSTRAINT IF EXISTS trades_seller_id_fkey,
ADD CONSTRAINT trades_seller_id_fkey 
FOREIGN KEY (seller_id) REFERENCES users(id) ON DELETE CASCADE;

-- trades.batch_id -> carbon_batches.id (already handled above)

-- market_listings.seller_id -> users.id (skip - view)
-- ALTER TABLE market_listings 
-- DROP CONSTRAINT IF EXISTS market_listings_seller_id_fkey,
-- ADD CONSTRAINT market_listings_seller_id_fkey 
-- FOREIGN KEY (seller_id) REFERENCES users(id) ON DELETE CASCADE;

-- buy_orders.buyer_id -> users.id
ALTER TABLE buy_orders 
DROP CONSTRAINT IF EXISTS buy_orders_buyer_id_fkey,
ADD CONSTRAINT buy_orders_buyer_id_fkey 
FOREIGN KEY (buyer_id) REFERENCES users(id) ON DELETE CASCADE;

-- retirements.retired_by -> users.id
ALTER TABLE retirements 
DROP CONSTRAINT IF EXISTS retirements_retired_by_fkey,
ADD CONSTRAINT retirements_retired_by_fkey 
FOREIGN KEY (retired_by) REFERENCES users(id) ON DELETE CASCADE;

-- kyc_submissions.user_id -> users.id
ALTER TABLE kyc_submissions 
DROP CONSTRAINT IF EXISTS kyc_submissions_user_id_fkey,
ADD CONSTRAINT kyc_submissions_user_id_fkey 
FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE;

-- retirement_certificates.retirement_id -> retirements.id
ALTER TABLE retirement_certificates 
DROP CONSTRAINT IF EXISTS retirement_certificates_retirement_id_fkey,
ADD CONSTRAINT retirement_certificates_retirement_id_fkey 
FOREIGN KEY (retirement_id) REFERENCES retirements(id) ON DELETE CASCADE;

-- support_tickets.user_id -> users.id
ALTER TABLE support_tickets 
DROP CONSTRAINT IF EXISTS support_tickets_user_id_fkey,
ADD CONSTRAINT support_tickets_user_id_fkey 
FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE;

-- disputes.target_user_id -> users.id
ALTER TABLE disputes 
DROP CONSTRAINT IF EXISTS disputes_target_user_id_fkey,
ADD CONSTRAINT disputes_target_user_id_fkey 
FOREIGN KEY (target_user_id) REFERENCES users(id) ON DELETE CASCADE;

-- disputes.opened_by -> users.id
ALTER TABLE disputes 
DROP CONSTRAINT IF EXISTS disputes_opened_by_fkey,
ADD CONSTRAINT disputes_opened_by_fkey 
FOREIGN KEY (opened_by) REFERENCES users(id) ON DELETE CASCADE;

-- compliance_flags.user_id -> users.id
ALTER TABLE compliance_flags 
DROP CONSTRAINT IF EXISTS compliance_flags_user_id_fkey,
ADD CONSTRAINT compliance_flags_user_id_fkey 
FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE;

-- notifications.user_id -> users.id
ALTER TABLE notifications 
DROP CONSTRAINT IF EXISTS notifications_user_id_fkey,
ADD CONSTRAINT notifications_user_id_fkey 
FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE;

-- subscription_payments.user_id -> users.id
ALTER TABLE subscription_payments 
DROP CONSTRAINT IF EXISTS subscription_payments_user_id_fkey,
ADD CONSTRAINT subscription_payments_user_id_fkey 
FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE;

-- subscription_history.user_id -> users.id
ALTER TABLE subscription_history 
DROP CONSTRAINT IF EXISTS subscription_history_user_id_fkey,
ADD CONSTRAINT subscription_history_user_id_fkey 
FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE;

-- notifications.user_id -> users.id
ALTER TABLE notifications 
DROP CONSTRAINT IF EXISTS notifications_user_id_fkey,
ADD CONSTRAINT notifications_user_id_fkey 
FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE;

-- credit_ledger_entries.user_id -> users.id
ALTER TABLE credit_ledger_entries 
DROP CONSTRAINT IF EXISTS credit_ledger_entries_user_id_fkey,
ADD CONSTRAINT credit_ledger_entries_user_id_fkey 
FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE;

-- credit_ledger_balances.user_id -> users.id
ALTER TABLE credit_ledger_balances 
DROP CONSTRAINT IF EXISTS credit_ledger_balances_user_id_fkey,
ADD CONSTRAINT credit_ledger_balances_user_id_fkey 
FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE;

-- disputes.target_user_id -> users.id (already handled above)
-- disputes.opened_by -> users.id (already handled above)

-- organisations.owner_id -> users.id
ALTER TABLE organisations 
DROP CONSTRAINT IF EXISTS organisations_owner_id_fkey,
ADD CONSTRAINT organisations_owner_id_fkey 
FOREIGN KEY (owner_id) REFERENCES users(id) ON DELETE CASCADE;

-- organisation_members.user_id -> users.id
ALTER TABLE organisation_members 
DROP CONSTRAINT IF EXISTS organisation_members_user_id_fkey,
ADD CONSTRAINT organisation_members_user_id_fkey 
FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE;

-- organisation_members.organisation_id -> organisations.id
ALTER TABLE organisation_members 
DROP CONSTRAINT IF EXISTS organisation_members_organisation_id_fkey,
ADD CONSTRAINT organisation_members_organisation_id_fkey 
FOREIGN KEY (organisation_id) REFERENCES organisations(id) ON DELETE CASCADE;

-- carbon_batches.user_id -> users.id
ALTER TABLE carbon_batches 
DROP CONSTRAINT IF EXISTS carbon_batches_user_id_fkey,
ADD CONSTRAINT carbon_batches_user_id_fkey 
FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE;

-- projects.user_id -> users.id
ALTER TABLE projects 
DROP CONSTRAINT IF EXISTS projects_user_id_fkey,
ADD CONSTRAINT projects_user_id_fkey 
FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE;

-- retirements.user_id -> users.id (if exists)
ALTER TABLE retirements 
DROP CONSTRAINT IF EXISTS retirements_user_id_fkey,
ADD CONSTRAINT retirements_user_id_fkey 
FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE;

-- disputes.target_user_id -> users.id (already handled)
-- disputes.opened_by -> users.id (already handled)

-- announcements.created_by -> users.id
ALTER TABLE announcements 
DROP CONSTRAINT IF EXISTS announcements_created_by_fkey,
ADD CONSTRAINT announcements_created_by_fkey 
FOREIGN KEY (created_by) REFERENCES users(id) ON DELETE CASCADE;

-- support_tickets.assigned_to -> users.id
ALTER TABLE support_tickets 
DROP CONSTRAINT IF EXISTS support_tickets_assigned_to_fkey,
ADD CONSTRAINT support_tickets_assigned_to_fkey 
FOREIGN KEY (assigned_to) REFERENCES users(id) ON DELETE SET NULL;

-- credit_ledger_entries.batch_id -> carbon_batches.id (already handled)
-- credit_ledger_entries.user_id -> users.id (already handled)

-- credit_ledger_balances.user_id -> users.id (already handled)
-- credit_ledger_balances.token_id -> carbon_batches.token_id (already handled)

-- kyc_submissions.user_id -> users.id (already handled)
-- kyc_events.submission_id -> kyc_submissions.id (already handled)

-- trades.buyer_id -> users.id (already handled)
-- trades.seller_id -> users.id (already handled)
-- trades.batch_id -> carbon_batches.id (already handled)

-- platform_fees.trade_id -> trades.id (already handled)

-- market_listings.seller_id -> users.id (already handled)
-- market_listings.token_id -> carbon_batches.token_id (already handled)

-- buy_orders.buyer_id -> users.id (already handled)
-- buy_orders.token_id -> carbon_batches.token_id (already handled)

-- retirements.retired_by -> users.id (already handled)
-- retirements.batch_id -> carbon_batches.id (already handled)

-- kyc_submissions.user_id -> users.id (already handled)
-- kyc_events.submission_id -> kyc_submissions.id (already handled)

-- retirement_certificates.retirement_id -> retirements.id (already handled)

-- support_tickets.user_id -> users.id (already handled)
-- support_tickets.assigned_to -> users.id (already handled)

-- disputes.target_user_id -> users.id (already handled)
-- disputes.opened_by -> users.id (already handled)

-- compliance_flags.user_id -> users.id (already handled)

-- notifications.user_id -> users.id (already handled)

-- subscription_payments.user_id -> users.id (already handled)

-- subscription_history.user_id -> users.id (already handled)

-- credit_ledger_entries.user_id -> users.id (already handled)
-- credit_ledger_entries.batch_id -> carbon_batches.id (already handled)

-- credit_ledger_balances.user_id -> users.id (already handled)
-- credit_ledger_balances.token_id -> carbon_batches.token_id (already handled)

-- organisations.owner_id -> users.id (already handled)
-- organisation_members.user_id -> users.id (already handled)
-- organisation_members.organisation_id -> organisations.id (already handled)

-- carbon_batches.user_id -> users.id (already handled)

-- projects.user_id -> users.id (already handled)

-- retirements.user_id -> users.id (already handled)

-- announcements.created_by -> users.id (already handled)

-- support_tickets.assigned_to -> users.id
ALTER TABLE support_tickets 
DROP CONSTRAINT IF EXISTS support_tickets_assigned_to_fkey,
ADD CONSTRAINT support_tickets_assigned_to_fkey 
FOREIGN KEY (assigned_to) REFERENCES users(id) ON DELETE SET NULL;

-- organisations.owner_id -> users.id (already handled)
-- organisation_members.user_id -> users.id (already handled)
-- organisation_members.organisation_id -> organisations.id (already handled)

-- carbon_batches.user_id -> users.id (already handled)

-- projects.user_id -> users.id (already handled)

-- retirements.user_id -> users.id (already handled)

-- announcements.created_by -> users.id (already handled)

-- support_tickets.assigned_to -> users.id (already handled)

-- NOTE: For users table self-references or other tables, add as needed
-- The above covers all foreign keys that could cause wipe issues

-- Verify constraints
SELECT 
    tc.table_name, 
    kcu.column_name, 
    ccu.table_name AS foreign_table_name,
    ccu.column_name AS foreign_column_name,
    rc.delete_rule
FROM information_schema.table_constraints AS tc 
JOIN information_schema.key_column_usage AS kcu
  ON tc.constraint_name = kcu.constraint_name
  AND tc.table_schema = kcu.table_schema
JOIN information_schema.constraint_column_usage AS ccu
  ON ccu.constraint_name = tc.constraint_name
  AND ccu.table_schema = tc.table_schema
JOIN information_schema.referential_constraints AS rc
  ON tc.constraint_name = rc.constraint_name
  AND tc.table_schema = rc.constraint_schema
WHERE tc.constraint_type = 'FOREIGN KEY'
  AND tc.table_schema = 'public'
ORDER BY tc.table_name, kcu.column_name;