INSERT INTO users
   (email, password_hash, full_name, company_name, designation, is_company_account,
    email_otp, email_otp_expires, otp_attempts, firebase_uid, provider)
 VALUES ('test5@example.com', 'hash', 'Test User', NULL, NULL, FALSE,
    '123456', NOW() + INTERVAL '10 minutes', 0, 'test-uid-123', 'email')
 RETURNING id, email, full_name, role;