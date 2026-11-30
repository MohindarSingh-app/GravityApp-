-- Remove only synthetic rows explicitly marked as demo data.
DELETE FROM company_invoices
 WHERE is_demo = TRUE;

DELETE FROM devices
 WHERE is_demo = TRUE;

DELETE FROM amc_contracts
 WHERE is_demo = TRUE;

DELETE FROM sites
 WHERE is_demo = TRUE;

DELETE FROM customers
 WHERE user_id IN (SELECT id FROM users WHERE is_demo = TRUE)
    OR company_id IN (SELECT id FROM companies WHERE is_demo = TRUE);

DELETE FROM companies
 WHERE is_demo = TRUE;

DELETE FROM users
 WHERE is_demo = TRUE;

DELETE FROM company_accounts
 WHERE is_demo = TRUE;
