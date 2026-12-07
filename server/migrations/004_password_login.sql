UPDATE users SET account_status='ACTIVE', updated_at=now()
WHERE role='CITIZEN' AND account_status='PENDING_VERIFICATION';
